// Cogentia #124: immutable published Git objects, independent of worktrees.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {loadWeeklyRegistry} from "../registry-context.js";
import {filterReposForView, repoVisibility} from "../privacy-views.js";
import {observeWipSignals,summarizeWipSignals} from "../wip-inventory.js";
import {operatorShellEnvironment} from "../unix-process-provider.js";

const sha = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
// Diagnostic projection: classify Git's stderr at the failure boundary. Never
// forward arbitrary remote text, URLs, paths or credentials to public receipts.
function gitDiagnostic(result, operation, elapsedMs, timeoutMs) {
  const stderr=Buffer.from(result.stderr||[]), text=stderr.toString('utf8');
  const causes=[
    [/no space left on device/i,'no_space_left_on_device'],
    [/dubious ownership/i,'dubious_ownership'],
    [/permission denied \(publickey\)|authentication failed|could not read (?:username|password)|terminal prompts disabled|http.*(?:401|403)/i,'authentication_failed'],
    [/could not resolve host|temporary failure in name resolution|name or service not known/i,'dns_resolution_failed'],
    [/connection (?:timed out|reset|refused)|failed to connect|network is unreachable/i,'network_connection_failed'],
    [/ssl certificate|certificate verification|tls handshake/i,'tls_failed'],
    [/couldn.t find remote ref/i,'remote_ref_missing'],
    [/cannot lock ref|unable to create .*lock|could not lock/i,'ref_lock_failed'],
    [/not a git repository|does not appear to be a git repository|does not exist/i,'repository_missing_or_invalid'],
    [/repository not found/i,'repository_not_found'],
    [/permission denied/i,'permission_denied'],
    [/early eof|index-pack failed|invalid index-pack|remote end hung up/i,'pack_or_transport_failed'],
    [/rate limit|too many requests|http.*429/i,'rate_limited'],
  ];
  const code=result.error?.code;
  const cause=code==='ETIMEDOUT'?'execution_timeout':code==='ENOBUFS'?'output_limit':code?'spawn_failed':causes.find(([pattern])=>pattern.test(text))?.[1]||'git_failure_unclassified';
  return {operation,cause,spawn_code:code||null,exit_status:result.status??null,signal:result.signal??null,elapsed_ms:elapsedMs,timeout_ms:timeoutMs,stderr_bytes:stderr.length,stderr_sha256:createHash('sha256').update(stderr).digest('hex'),stderr_detail:'classified_only_sensitive_text_omitted'};
}
function git(repo,args,{deadline=Infinity,input,maxBuffer=64*1024*1024,noLazy=false,localOnly=false}={}) {
  const started=Date.now(),remaining=deadline-started;
  if(remaining<=0) throw Object.assign(Error("published_corpus_deadline"),{code:"AUDIT_DEADLINE",diagnostic:{operation:args[0],cause:"budget_exhausted_before_execution",elapsed_ms:0,timeout_ms:0}});
  const timeout=Number.isFinite(remaining)?Math.max(1,remaining):60000;
  const result=spawnSync("git",["-C",repo.path,...args],{
    input,maxBuffer,timeout,
    // Git uses the local operator transport, not the unrelated service proxy.
    env:{...operatorShellEnvironment(),GIT_OPTIONAL_LOCKS:"0",GIT_TERMINAL_PROMPT:"0",...(localOnly?{GIT_NO_REPLACE_OBJECTS:"1",GIT_ALLOW_PROTOCOL:""}:{}),...(noLazy?{GIT_NO_LAZY_FETCH:"1"}:{})}
  });
  if(result.status!==0 || result.error) {
    const diagnostic=gitDiagnostic(result,args[0],Date.now()-started,timeout);
    if(result.error?.code==="ETIMEDOUT" && Date.now()>=deadline)
      throw Object.assign(Error("published_corpus_deadline"),{code:"AUDIT_DEADLINE",diagnostic});
    throw Object.assign(Error(`published_git_${args[0]}_failed:${repo.name}`),{code:result.error?.code||"PUBLISHED_GIT_FAILED",diagnostic});
  }
  return result.stdout;
}
export function publishedRepos({root,registryPath,view="public",scope="all",cacheRoot,cacheOnly=false}) {
  const repos=filterReposForView(loadWeeklyRegistry(root,registryPath).repos,view);
  const selected=repos.filter(r=>scope==="all"||scope===r.name);
  if(!selected.length) throw Error("published_corpus_scope_empty");
  return selected.map(repo=>{
    const fullName=repo.github_full_name||`JeanHuguesRobert/${repo.name}`;
    if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(fullName))throw Error("published_remote_invalid");
    const remote=`https://github.com/${fullName}.git`;
    if(!cacheRoot || (!cacheOnly && fs.existsSync(path.join(repo.path,".git"))))return {...repo,remote};
    const key=createHash("sha256").update(remote+"\0"+repo.branch).digest("hex");
    return {...repo,path:path.resolve(cacheRoot,key),cache:true,remote};
  });
}
function remoteRef(repo){return `refs/remotes/origin/${repo.branch}`;}
export function refreshPublishedCorpus(options={}) {
  const deadline=Date.now()+(options.timeoutMs??600000);
  const results=[],wip=[],seen=new Set();
  let cacheExcluded=0,unobserved=0;
  for(const repo of publishedRepos(options)){
    try {
      if(repo.cache && !fs.existsSync(repo.path)){
        fs.mkdirSync(path.dirname(repo.path),{recursive:true,mode:0o700});
        const staging=fs.mkdtempSync(path.join(path.dirname(repo.path),".clone-"));
        try {
          git({...repo,path:staging},["clone","--depth=1","--single-branch","--branch",repo.branch,"--filter=blob:none","--no-checkout","--no-tags",repo.remote,"."],{deadline});
          fs.renameSync(staging,repo.path);
        } finally {fs.rmSync(staging,{recursive:true,force:true});}
      } else {
      if(repo.cache && git(repo,["remote","get-url","origin"],{deadline}).toString().trim()!==repo.remote)throw Error("published_cache_remote_mismatch");
      git(repo,["fetch",...(repo.cache?["--depth=1","--filter=blob:none"]:[]),"--no-tags","--no-recurse-submodules","origin",
        `+refs/heads/${repo.branch}:${remoteRef(repo)}`],{deadline});
      }
      git(repo,["rev-parse","--verify",remoteRef(repo)+"^{commit}"],{deadline});
      results.push({repo:repo.name,action:"published_fetched",ok:true});
      // Observation is additive: a local scan failure cannot invalidate a successful fetch.
      try {
        if(repo.cache)cacheExcluded++;
        else {
          const physical=fs.realpathSync(repo.path);
          if(!seen.has(physical)){
            seen.add(physical);
            wip.push(observeWipSignals(repo.path,{canonicalBranch:repo.branch,deadline:Math.min(deadline,Date.now()+5000)}));
          }
        }
      } catch {unobserved++;}
    } catch(e) {unobserved++;results.push({repo:repo.name,action:"published_fetch_failed",ok:false,error:e.code||e.message,...(e.diagnostic?{diagnostic:e.diagnostic}:{})});}
  }
  const blocked=results.filter(r=>!r.ok).map(r=>({repo:r.repo,status:r.action,ahead:null,behind:null,...(r.diagnostic?{diagnostic:r.diagnostic}:{})}));
  return {status:blocked.length?"completed_with_errors":"completed",error:null,evidence:{
    repos:results,wip:summarizeWipSignals(wip,{scope:"published_declared",unobserved,cache_excluded:cacheExcluded}),summary:{repos:results.length,ok:results.length-blocked.length,failed:blocked.length},
    health:{status:blocked.length?"attention_required":"ok",blocked_count:blocked.length,blocked}
  }};
}
export function pinPublishedCorpus(options={}) {
  const repos=publishedRepos(options);
  const saved=options.snapshot;
  const deadline=options.deadlineMs ?? Infinity;
  if(saved != null && (!Array.isArray(saved)||!saved.length||saved.some(s=>!s||typeof s.repo!=="string"||typeof s.branch!=="string"||typeof s.revision!=="string"||!sha.test(s.revision))||new Set(saved.map(s=>s.repo)).size!==saved.length))
    throw Error("published_snapshot_invalid");
  if(saved && saved.some(s=>!repos.some(r=>r.name===s.repo&&r.branch===s.branch)))throw Error("published_snapshot_not_admissible");
  const entries=saved? saved.map(s=>{
    const repo=repos.find(r=>r.name===s.repo&&r.branch===s.branch);
    if(!repo||!sha.test(s.revision)) throw Error("published_snapshot_not_admissible");
    // A resumed commit may be older than today's tip; never substitute it.
    if (repo.cache && git(repo,["remote","get-url","origin"],{deadline}).toString().trim()!==repo.remote) throw Error("published_cache_remote_mismatch");
    // Git 2.43 can lazily fetch during rev-parse; enumerate local objects first.
    const present=git(repo,["cat-file","--batch-all-objects","--batch-check=%(objectname) %(objecttype)"],{deadline,noLazy:true}).toString().split("\n").includes(s.revision+" commit");
    if(!present){
      git(repo,["fetch",...(repo.cache?["--depth=1","--filter=blob:none"]:[]),"--no-tags","--no-recurse-submodules","--no-write-fetch-head","origin",s.revision],{deadline});
    }
    const actual=git(repo,["rev-parse","--verify",s.revision+"^{commit}"],{deadline,noLazy:true}).toString().trim();
    if(actual!==s.revision)throw Error("published_snapshot_unavailable");
    return {repo:s.repo,branch:s.branch,revision:s.revision,visibility:repoVisibility(repo),path:repo.path};
  }):repos.map(repo=>{
    if(repo.cache && git(repo,["remote","get-url","origin"],{deadline}).toString().trim()!==repo.remote)throw Error("published_cache_remote_mismatch");
    const revision=git(repo,["rev-parse","--verify",remoteRef(repo)+"^{commit}"],{deadline,noLazy:true}).toString().trim();
    if(!sha.test(revision))throw Error("published_revision_invalid");
    return {repo:repo.name,branch:repo.branch,revision,visibility:repoVisibility(repo),path:repo.path};
  });
  return entries;
}
export const snapshotIdentity=entries=>entries.map(({repo,branch,revision})=>({repo,branch,revision}));
const gitRepo=entry=>({name:entry.repo,path:entry.path});
const treeCache=new WeakMap();
export function publishedTree(entry,deadline){
  const cached=treeCache.get(entry);
  if(cached?.revision===entry.revision)return cached.tree;
  const raw=git(gitRepo(entry),["ls-tree","-rz",entry.revision],{deadline});
  const tree=raw.toString("utf8").split("\0").filter(Boolean).map(line=>{
    const tab=line.indexOf("\t"), [mode,type,blob]=line.slice(0,tab).split(/\s+/);
    return {mode,type,blob,file:line.slice(tab+1)};
  }).filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&sha.test(x.blob));
  treeCache.set(entry,{revision:entry.revision,tree,ids:new Set(tree.map(x=>x.blob))});
  return tree;
}
// rev-list --missing=print explicitly avoids lazy fetching, including Git 2.43.
export function prefetchPublishedBlobs(entry,objects,deadline=Infinity){
  const ids=[...new Set(objects.map(x=>x.blob))];
  if(ids.some(id=>!sha.test(id)))throw Error("published_blob_id_invalid");
  if(!ids.length)return {requested:0,fetched:0};
  publishedTree(entry,deadline);
  const members=treeCache.get(entry).ids;
  if(ids.some(id=>!members.has(id)))throw Error("published_blob_not_in_snapshot");
  const repo=gitRepo(entry);
  // Missing blob OIDs cannot themselves be revision roots on Git 2.43.
  // Walk the pinned commit's tree (not its history), then intersect with
  // requested OIDs. This observes absence without triggering lazy fetching.
  const slot=treeCache.get(entry);
  if(!slot.missing)slot.missing=new Set(git(repo,["rev-list","--objects","--no-object-names","--missing=print","--max-count=1",entry.revision],{
    deadline,noLazy:true
  }).toString().split(/\r?\n/).filter(x=>x.startsWith("?")).map(x=>x.slice(1)));
  const missing=ids.filter(id=>slot.missing.has(id));
  if(missing.length){
    git(repo,["-c","fetch.negotiationAlgorithm=noop","fetch","--no-tags","--no-recurse-submodules","--no-write-fetch-head","origin","--stdin"],{
      deadline,input:missing.join("\n")+"\n"
    });
    for(const id of missing)slot.missing.delete(id);
  }
  return {requested:ids.length,fetched:missing.length};
}
export function readPublishedBlobs(entry,objects,deadline=Infinity){
  if(!objects.length)return [];
  prefetchPublishedBlobs(entry,objects,deadline);
  const raw=git(gitRepo(entry),["cat-file","--batch"],{
    deadline,input:objects.map(x=>x.blob).join("\n")+"\n",noLazy:true
  });
  let offset=0;
  return objects.map(obj=>{
    const end=raw.indexOf(10,offset);
    const [oid,type,len]=raw.subarray(offset,end).toString().split(" ");
    const size=Number(len);
    if(end<0||oid!==obj.blob||type!=="blob"||!Number.isSafeInteger(size)||size<0||(obj.size!=null&&size!==obj.size))throw Error("published_blob_mismatch");
    offset=end+1;
    const body=raw.subarray(offset,offset+size);
    offset+=size+1;
    if(body.length!==size||raw[offset-1]!==10)throw Error("published_blob_truncated");
    return body;
  });
}
export function readAuditDocument(doc,deadline=Infinity){
  if(!doc.gitSource)return null;
  const {entry,blob,size}=doc.gitSource;
  return readPublishedBlobs(entry,[{blob,size}],deadline)[0];
}

// Bounded interactive reader. Unlike audit prefetch this never fetches a
// caller-selected object; a local origin branch must already attest ancestry.
// The caller applies repository and document visibility before returning bytes.
export function readPublishedFileAtRevision(repo,revision,file,{deadline=Date.now()+4000,maxBytes=1024*1024}={}){
  if(typeof revision!=="string"||!sha.test(revision)||
     typeof file!=="string"||file.split("/").some(part=>!part||part==="."||part==="..")||
     /[\\\x00-\x1f\x7f]/.test(file))throw Error("published_file_ref_invalid");
  const opts={deadline,noLazy:true,localOnly:true,maxBuffer:maxBytes+4096};
  if(git(repo,["cat-file","-t",revision],opts).toString().trim()!=="commit")
    throw Error("published_revision_not_commit");
  git(repo,["merge-base","--is-ancestor",revision,remoteRef(repo)],opts);
  const tree=git(repo,["--literal-pathspecs","ls-tree","-z",revision,"--",file],opts).toString("utf8");
  const entries=tree.split("\0").filter(Boolean);
  if(entries.length!==1)throw Error("published_file_not_found");
  const tab=entries[0].indexOf("\t");
  const [mode,type,blob]=entries[0].slice(0,tab).split(" ");
  if(entries[0].slice(tab+1)!==file||type!=="blob"||!/^100(644|755)$/.test(mode)||!sha.test(blob))
    throw Error("published_file_not_regular");
  const size=Number(git(repo,["cat-file","-s",blob],opts).toString().trim());
  if(!Number.isSafeInteger(size)||size<0||size>maxBytes)throw Error("published_file_too_large");
  const bytes=git(repo,["cat-file","blob",blob],opts);
  if(bytes.length!==size)throw Error("published_file_size_mismatch");
  const format=blob.length===40?"sha1":"sha256";
  if(createHash(format).update("blob "+size+"\0").update(bytes).digest("hex")!==blob)
    throw Error("published_file_digest_mismatch");
  return {bytes,blob,revision};
}

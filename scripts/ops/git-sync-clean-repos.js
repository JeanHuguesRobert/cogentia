#!/usr/bin/env node
// Incremental replication of existing Git repositories; optional safe fast-forward. No clone/checkout/stash/commit/push.
import {readdir,stat,rm} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdir,rename,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {cleanSyncHealth} from '../lib/repo-sync-health.js';
import {wipSweep} from '../lib/wip-inventory.js';

// A durable diagnostic must not reproduce arbitrary remote stderr (which
// can contain credentials, private URLs or paths). Keep the observed cause,
// command, exit status and OS error instead of the raw string.
export function gitFailure(args,p){
  const err=p.error?.code, stderr=String(p.stderr||'');
  const http=stderr.match(/(?:returned error:|HTTP(?:\/\d(?:\.\d)?)?\s+(?:code\s+)?|status code[: ]+)\s*([45]\d\d)\b/i)?.[1];
  const kind=err==='ETIMEDOUT'?'timeout':err==='ENOENT'?'git_executable_missing':err==='ENOBUFS'?'output_limit':
    /could not resolve (host|proxy|hostname)/i.test(stderr)?'dns_failure':
    /authentication failed|could not read (username|password)|terminal prompts disabled|permission denied \(publickey\)|invalid username or token/i.test(stderr)||http==='401'||http==='403'?'authentication_or_access':
    /certificate|SSL connect error|TLS handshake/i.test(stderr)?'tls_failure':
    /connection timed out|operation timed out/i.test(stderr)?'timeout':
    /failed to connect|connection refused|connection reset|network is unreachable|unexpected disconnect|early EOF|RPC failed/i.test(stderr)?'transport_failure':
    /cannot lock ref|unable to create .*\.lock|another git process|index\.lock|could not lock/i.test(stderr)?'git_lock':
    /no space left|disk full/i.test(stderr)?'disk_full':
    /dubious ownership|unsafe repository/i.test(stderr)?'repository_ownership':
    /permission denied|access is denied/i.test(stderr)||err==='EACCES'||err==='EPERM'?'filesystem_access':
    /repository not found|does not appear to be a git repository|couldn.t find remote ref/i.test(stderr)?'remote_unavailable':
    /not possible to fast-forward|non-fast-forward/i.test(stderr)?'non_fast_forward':
    http?'http_failure':'unclassified_git_failure';
  return {operation:args[0],kind,exit_code:Number.isInteger(p.status)?p.status:null,...(typeof err==='string'&&/^[A-Z0-9_]+$/.test(err)?{system_code:err}:{}),...(p.signal?{signal:p.signal}:{}),...(http?{http_status:Number(http)}:{})};
}

export function runGit(repo,args,{optional=false,timeout=20000,input,raw=false}={}) {
  const p=spawnSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:4*1024*1024,timeout,input,env:{...process.env,LC_ALL:'C',GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never",GIT_OPTIONAL_LOCKS:"0"}});
  if(p.error||p.status!==0) {
    if(optional)return null;
    throw Object.assign(Error((p.error?.message||p.stderr?.trim()||'Git exit '+p.status).slice(0,450)),{nonFastForward:!p.error&&/\(non-fast-forward\)/.test(p.stderr||''),git_failure:gitFailure(args,p)});
  }
  return raw?p.stdout:p.stdout.trim();
}

// All advertised branch and tag references, without deleting local references.
// This is an incremental replica, not an immutable historical backup.
export function fetchExistingOrigin(repo) {
  const fetch=forceBranches=>runGit(repo,['fetch','--atomic','--no-prune','--no-prune-tags','--no-tags',
    '--no-auto-gc','--no-recurse-submodules','--no-write-fetch-head','--refmap=',
    'origin',(forceBranches?'+':'')+'refs/heads/*:refs/remotes/origin/*','refs/tags/*:refs/tags/*'],{timeout:120000});
  try {fetch(false);return 0;} catch(e){if(!e.nonFastForward)throw e;}
  // An upstream rewrite is legitimate, but the previously observed history is
  // not disposable. Pin the old tracking tips by object identity before retry.
  // Only tracking refs may be force-updated; tags and local branches never are.
  const tips=[...new Set(runGit(repo,['for-each-ref','--format=%(objectname)','refs/remotes/origin/']).split(/\s+/).filter(Boolean))];
  const creates=[];
  for(const oid of tips){
    if(!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(oid))throw Error('Invalid tracking tip');
    const ref='refs/cognitive-backup/retained/'+oid;
    const old=runGit(repo,['rev-parse','--verify',ref],{optional:true});
    if(old&&old!==oid)throw Error('Retention reference identity mismatch');
    if(!old)creates.push('create '+ref+' '+oid);
  }
  if(creates.length)runGit(repo,['update-ref','--stdin'],{input:creates.join('\n')+'\n'});
  fetch(true);
  return creates.length;
}

export function syncExistingRepo(repo,{apply=false,beforeMerge,fetchOnly=false,refreshAll=false}={}) {
  const result={repo:path.basename(repo),status:'UNKNOWN',before:null,after:null,ahead:null,behind:null,phase:'preflight'};
  try {
    const origin=runGit(repo,['remote','get-url','origin'],{optional:true});
    if(!origin)return {...result,status:'SKIP_NO_ORIGIN',fetch_status:'NO_ORIGIN'};
    if(fetchOnly||refreshAll){
      if(apply){
        result.phase='fetch';
        result.retained_tips=fetchExistingOrigin(repo);
        result.fetch_status='FETCHED';
        result.fetched_at=new Date().toISOString();
      } else result.fetch_status='DRY_RUN';
      if(fetchOnly)return {...result,status:apply?'FETCHED':'DRY_RUN'};
    }
    result.phase='preflight';
    const name=runGit(repo,['branch','--show-current']);
    const initial=runGit(repo,['rev-parse','HEAD']);
    result.before=initial;
    if(!['main','master'].includes(name))return {...result,status:'SKIP_NONCANONICAL_BRANCH',branch:name};
    if(runGit(repo,['status','--porcelain','--untracked-files=normal']))return {...result,status:'SKIP_DIRTY'};
    if(!apply)return {...result,status:'DRY_RUN',branch:name};
    // A named fetch also proves the canonical branch still exists remotely.
    // The all-ref pass deliberately retains references deleted upstream.
    result.phase='fetch';
    runGit(repo,['fetch','--no-tags','--no-prune','--no-prune-tags','--no-auto-gc','--no-recurse-submodules','origin',name]);
    result.fetch_status='FETCHED';result.fetched_at=new Date().toISOString();result.phase='compare';
    const remote=runGit(repo,['rev-parse','refs/remotes/origin/'+name],{optional:true});
    if(!remote)return {...result,status:'SKIP_NO_REMOTE_BRANCH'};
    result.desired_revision=remote;
    const [ahead,behind]=runGit(repo,['rev-list','--left-right','--count','HEAD...refs/remotes/origin/'+name]).split(/\s+/).map(Number);
    result.ahead=ahead;result.behind=behind;
    if(ahead>0)return {...result,status:behind?'SKIP_DIVERGED':'SKIP_LOCAL_COMMITS'};
    result.phase='revalidate';
    // A second preflight avoids trampling edits made while fetch was running.
    if(runGit(repo,['branch','--show-current'])!==name||runGit(repo,['rev-parse','HEAD'])!==initial||
       runGit(repo,['status','--porcelain','--untracked-files=normal']))
      return {...result,status:'SKIP_CHANGED_DURING_FETCH'};
    if(behind===0)return {...result,status:'CURRENT',after:initial,phase:'complete'};
    result.phase='protected_paths';
    if(beforeMerge&&!beforeMerge({repo,initial,remote}))return {...result,status:'SKIP_PROTECTED_PATH_CHANGED'};
    // Merge the exact object checked above, not a concurrently moving ref.
    result.phase='merge';
    runGit(repo,['merge','--ff-only',remote]);
    result.phase='verify';
    const after=runGit(repo,['rev-parse','HEAD']);
    result.after=after;
    if(after!==remote)throw Error('Post-merge commit differs from fetched remote');
    if(runGit(repo,['status','--porcelain','--untracked-files=normal']))throw Error('Unexpected post-merge worktree changes');
    return {...result,status:'FAST_FORWARDED',after,phase:'complete'};
  } catch(e) {
    return {...result,status:'ERROR',fetch_status:result.phase==='fetch'?'FAILED':result.fetch_status||'NOT_ATTEMPTED',error:String(e.message).slice(0,300),...(e.git_failure?{git_failure:e.git_failure}:{})};
  }
}

export async function syncExistingRoot(root,{apply=false,fetchOnly=false}={}) {
  const candidates=await readdir(root,{withFileTypes:true});
  const results=[];
  for(const entry of candidates.sort((a,b)=>a.name.localeCompare(b.name))) {
    // Existing checkout aliases on Fracta2 (e.g. barons-Mariani and
    // suicide-corse) are directory symlinks into /home/ubuntu. Scanning only
    // Dirent.isDirectory() silently omitted them from every freshness report.
    if((!entry.isDirectory()&&!entry.isSymbolicLink())||(entry.name.startsWith('.')&&entry.name!=='.github'))continue;
    const p=path.join(root,entry.name);
    try {await stat(path.join(p,'.git'))}catch{continue}
    results.push(syncExistingRepo(p,{apply,fetchOnly,refreshAll:true}));
  }
  return {schema:'cogentia.git_clean_repo_sync.v1',root,apply,fetchOnly,results,
    replication:{inspected:results.length,fetched:results.filter(x=>x.fetch_status==='FETCHED').length,repos:results.map(({repo,fetch_status,fetched_at,retained_tips})=>({repo,...(retained_tips?{retained_tips}:{}),status:fetch_status||'UNKNOWN',...(fetched_at?{fetched_at}:{})}))},
    health:cleanSyncHealth(results),
    summary:Object.fromEntries([...new Set(results.map(x=>x.status))].sort().map(k=>[k,results.filter(x=>x.status===k).length]))};
}

const invoked=process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(invoked) {
  const args=process.argv.slice(2),ix=args.indexOf('--root');
  const root=path.resolve(ix<0?process.cwd():args[ix+1]);
  const receiptIx=args.indexOf('--receipt');
  const receipt=receiptIx>=0?args[receiptIx+1]:null;
  try {
    const r=await syncExistingRoot(root,{apply:args.includes('--apply'),fetchOnly:args.includes('--fetch-only')});
    if(receipt){
      if(!receipt || receipt.startsWith('--'))throw Error('--receipt requires a filename');
      const target=path.resolve(receipt);
      const wip=wipSweep({root}).summary;
      await mkdir(path.dirname(target),{recursive:true});
      const temporary=target+'.'+randomUUID()+'.tmp';
      try {
        await writeFile(temporary,JSON.stringify({schema:'cogentia.repo_sync_receipt.v1',checked_at:new Date().toISOString(),root:r.root,apply:r.apply,summary:r.summary,health:r.health,fetch_only:r.fetchOnly,replication:r.replication,wip},null,2)+'\n',{mode:0o600,flag:'wx'});
        await rename(temporary,target);
      } finally {await rm(temporary,{force:true});}
    }
    if(args.includes('--json'))console.log(JSON.stringify(r,null,2));
    else {for(const v of r.results)console.log(v.repo+': '+v.status+(v.error?' — '+v.error:''));console.log('Summary:',JSON.stringify(r.summary))}
    if(r.results.some(x=>x.status==='ERROR'))process.exitCode=1;
  }catch(e){console.error('git-sync-clean-repos:',e.message);process.exitCode=2}
}

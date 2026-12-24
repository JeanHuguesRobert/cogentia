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

export function runGit(repo,args,{optional=false,timeout=20000,input,raw=false}={}) {
  const p=spawnSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:4*1024*1024,timeout,input,env:{...process.env,LC_ALL:'C',GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never",GIT_OPTIONAL_LOCKS:"0"}});
  if(p.error||p.status!==0) {
    if(optional)return null;
    throw Object.assign(Error((p.error?.message||p.stderr?.trim()||'Git exit '+p.status).slice(0,450)),{nonFastForward:!p.error&&/\(non-fast-forward\)/.test(p.stderr||'')});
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
  const result={repo:path.basename(repo),status:'UNKNOWN',before:null,after:null,ahead:null,behind:null};
  try {
    const origin=runGit(repo,['remote','get-url','origin'],{optional:true});
    if(!origin)return {...result,status:'SKIP_NO_ORIGIN',fetch_status:'NO_ORIGIN'};
    if(fetchOnly||refreshAll){
      if(apply){
        result.retained_tips=fetchExistingOrigin(repo);
        result.fetch_status='FETCHED';
        result.fetched_at=new Date().toISOString();
      } else result.fetch_status='DRY_RUN';
      if(fetchOnly)return {...result,status:apply?'FETCHED':'DRY_RUN'};
    }
    const name=runGit(repo,['branch','--show-current']);
    const initial=runGit(repo,['rev-parse','HEAD']);
    result.before=initial;
    if(!['main','master'].includes(name))return {...result,status:'SKIP_NONCANONICAL_BRANCH',branch:name};
    if(runGit(repo,['status','--porcelain','--untracked-files=normal']))return {...result,status:'SKIP_DIRTY'};
    if(!apply)return {...result,status:'DRY_RUN',branch:name};
    // A named fetch also proves the canonical branch still exists remotely.
    // The all-ref pass deliberately retains references deleted upstream.
    runGit(repo,['fetch','--no-tags','--no-prune','--no-prune-tags','--no-auto-gc','--no-recurse-submodules','origin',name]);
    const remote=runGit(repo,['rev-parse','refs/remotes/origin/'+name],{optional:true});
    if(!remote)return {...result,status:'SKIP_NO_REMOTE_BRANCH'};
    const [ahead,behind]=runGit(repo,['rev-list','--left-right','--count','HEAD...refs/remotes/origin/'+name]).split(/\s+/).map(Number);
    result.ahead=ahead;result.behind=behind;
    if(ahead>0)return {...result,status:behind?'SKIP_DIVERGED':'SKIP_LOCAL_COMMITS'};
    // A second preflight avoids trampling edits made while fetch was running.
    if(runGit(repo,['branch','--show-current'])!==name||runGit(repo,['rev-parse','HEAD'])!==initial||
       runGit(repo,['status','--porcelain','--untracked-files=normal']))
      return {...result,status:'SKIP_CHANGED_DURING_FETCH'};
    if(behind===0)return {...result,status:'CURRENT',after:initial};
    if(beforeMerge&&!beforeMerge({repo,initial,remote}))return {...result,status:'SKIP_PROTECTED_PATH_CHANGED'};
    // Merge the exact object checked above, not a concurrently moving ref.
    runGit(repo,['merge','--ff-only',remote]);
    const after=runGit(repo,['rev-parse','HEAD']);
    if(after!==remote)throw Error('Post-merge commit differs from fetched remote');
    if(runGit(repo,['status','--porcelain','--untracked-files=normal']))throw Error('Unexpected post-merge worktree changes');
    return {...result,status:'FAST_FORWARDED',after};
  } catch(e) {
    return {...result,status:'ERROR',fetch_status:result.fetch_status||'FAILED',error:String(e.message).slice(0,300)};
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

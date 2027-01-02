#!/usr/bin/env node
/** An extension loaded directly from an existing owner checkout.
 * Reuse clean Git sync, rather than installing over a tracked worktree.
 */
import {isAbsolute,join,resolve} from 'node:path';
import {writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {runGit,syncExistingRepo} from './git-sync-clean-repos.js';
import {reconcileNavigationExtension} from './reconcile-navigation-extension.mjs';

export function preservesEndpoint({repo,initial,remote}){
 return runGit(repo,['diff','--name-only',initial,remote,'--','browser-extension/endpoint.json'])==='';
}
export async function reconcileCheckout({repo,observe=reconcileNavigationExtension,sync=syncExistingRepo}={}){
 if(!isAbsolute(repo||''))throw Error('explicit_checkout_required');
 if(!['https://github.com/JeanHuguesRobert/cogentia.git','git@github.com:JeanHuguesRobert/cogentia.git'].includes(runGit(repo,['remote','get-url','origin'])))throw Error('unexpected_canonical_origin');
 if(runGit(repo,['branch','--show-current'])!=='main')throw Error('main_checkout_required');
 const result=sync(repo,{apply:true,beforeMerge:preservesEndpoint});
 const base={sync_state:result.status,installed_revision:result.after||result.before,
  sync_phase:result.phase??'unknown',fetch_status:result.fetch_status??'NOT_ATTEMPTED',
  ...(result.desired_revision?{desired_revision:result.desired_revision}:{}),
  ...(Number.isInteger(result.ahead)?{ahead:result.ahead}:{}),...(Number.isInteger(result.behind)?{behind:result.behind}:{}),
  ...(result.git_failure?{git_failure:result.git_failure}:{})};
 if(!['CURRENT','FAST_FORWARDED'].includes(result.status))return {...base,state:'source_sync_blocked',reason:result.git_failure?.kind??(result.status==='ERROR'?'unclassified_sync_failure':result.status),converged:false};
 const desired=runGit(repo,['rev-parse','refs/remotes/origin/main']);
 if(desired!==result.after)return {...base,desired_revision:desired,state:'source_advanced',reason:'remote_ref_changed_after_sync',converged:false};
 // A dirty checkout is not a trusted published release.
 if(runGit(repo,['status','--porcelain','--untracked-files=normal']))return {...base,state:'source_sync_blocked',sync_phase:'verify',reason:'checkout_changed_after_sync',converged:false};
 const installedDir=join(repo,'browser-extension');
 const observation=await observe({installedDir,desiredManifest:join(installedDir,'manifest.json')});
 return {...base,desired_revision:desired,...observation,converged:observation.state==='current'};
}
export async function runScheduledHeartbeat({args=[],reconcile=reconcileCheckout}={}){
 if(args.length!==2||!isAbsolute(args[1]))throw Error('usage: reconcile-navigation-checkout.mjs ABS_REPO ABS_RECEIPT');
 const [repo,receipt]=args;
 let detail;
 try{detail=await reconcile({repo});}
 catch(e){detail={state:'observation_failed',converged:false,...(e.git_failure?{reason:e.git_failure.kind,git_failure:e.git_failure}:{error:/^[a-z][a-z0-9_]{0,199}$/.test(e.message)?e.message:'unclassified_observation_failure'})};}
 detail.observed_at=new Date().toISOString();
 // A known deferral is not a failed observation. An actual Git error is.
 const ok=detail.state!=='observation_failed'&&detail.sync_state!=='ERROR';
 const result={ok,exitCode:ok?0:1,event:'operium.convergence.observed.v1',detail};
 await mkdir(dirname(receipt),{recursive:true});
 const tmp=receipt+'.'+randomUUID()+'.tmp';
 try{await writeFile(tmp,JSON.stringify(result)+'\n',{flag:'wx',mode:0o600});await rename(tmp,receipt);}
 finally{await unlink(tmp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
 return result;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const r=await runScheduledHeartbeat({args:process.argv.slice(2)});console.log(JSON.stringify(r));process.exitCode=r.exitCode;}
 catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
}

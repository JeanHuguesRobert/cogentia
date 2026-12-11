#!/usr/bin/env node
/** Owner-local distribution of the unpacked extension from published Git.
 * No browser profile writes, code from a gateway, or implicit rollback.
 */
import {execFileSync} from 'node:child_process';
import {readFile,lstat,writeFile,rename,unlink,realpath} from 'node:fs/promises';
import {isAbsolute,join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {reconcileNavigationExtension} from './reconcile-navigation-extension.mjs';

export const runtimeFiles=Object.freeze(['background.js','form-field-focus.js','owned-chatgpt-tabs.js','page-observe.js','reconnect-policy.js','tab-target.js','manifest.json']);
const marker='.cogentia-extension-revision.json';
const sha=/^[a-f0-9]{40}$/;
const version=/^[0-9]{1,5}(?:\.[0-9]{1,5}){0,3}$/;
const git=(repo,args)=>execFileSync('git',['-C',repo,...args],{timeout:30000,maxBuffer:2*1024*1024,windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
function ver(b){
 const m=JSON.parse(b);
 if(m.name!=='Cogentia Navigation Assistant'||m.manifest_version!==3||!version.test(m.version||''))throw Error('invalid_manifest');
 return m.version;
}
function newer(a,b){
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<4;i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0;}
 return false;
}
async function regular(p){
 const s=await lstat(p);
 if(!s.isFile()||s.isSymbolicLink())throw Error('unexpected_install_file');
 return readFile(p);
}
async function atomic(p,data){
 const temp=p+'.'+randomUUID()+'.tmp';
 try{await writeFile(temp,data,{flag:'wx',mode:0o644});await rename(temp,p);}
 finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}
function files(repo,revision){
 if(!sha.test(revision))throw Error('invalid_revision');
 return Object.fromEntries(runtimeFiles.map(f=>{
  const p='browser-extension/'+f;
  const line=git(repo,['ls-tree',revision,'--',p]).toString().trim();
  if(!/^100644 blob [a-f0-9]{40}\t/.test(line))throw Error('unexpected_release_tree');
  return [f,git(repo,['show',revision+':'+p])];
 }));
}
const sameText=(a,b)=>a.equals(b)||a.equals(Buffer.from(a.toString('utf8')))&&b.equals(Buffer.from(b.toString('utf8')))&&a.toString('utf8').replace(/\r\n/g,'\n')===b.toString('utf8').replace(/\r\n/g,'\n');
function stateValid(s){return s&&sha.test(s.installed_revision)&&
 (s.pending_revision===null||sha.test(s.pending_revision))&&s.schema==='cogentia.extension-install/v1';}
export async function installNavigationExtension({repo,installedDir,baseline,fetchMain=true}={}){
 if(!isAbsolute(repo||'')||!isAbsolute(installedDir||'')||!sha.test(baseline||''))throw Error('absolute_paths_and_baseline_required');
 if(resolve(await realpath(installedDir))!==resolve(installedDir))throw Error('installation_path_not_canonical');
 const origin=git(repo,['remote','get-url','origin']).toString().trim();
 if(!['https://github.com/JeanHuguesRobert/cogentia.git','git@github.com:JeanHuguesRobert/cogentia.git'].includes(origin))throw Error('unexpected_canonical_origin');
 if(fetchMain)git(repo,['fetch','--no-tags','--no-write-fetch-head','origin','refs/heads/main:refs/remotes/origin/main']);
 const desired=git(repo,['rev-parse','refs/remotes/origin/main']).toString().trim();
 if(!sha.test(desired))throw Error('invalid_desired_revision');
 const mp=join(installedDir,marker),lock=mp+'.lock';
 // The lock spans all changes, including the durable forward-repair marker.
 // A crashed process leaves its lock visible for local owner reconciliation.
 await writeFile(lock,String(process.pid)+'\n',{flag:'wx',mode:0o600});
 try{
  let state;
  try{state=JSON.parse(await regular(mp));}
  catch(e){if(e.code!=='ENOENT')throw e;state={schema:'cogentia.extension-install/v1',installed_revision:baseline,pending_revision:null};}
  if(!stateValid(state))throw Error('invalid_install_state');
  const current=files(repo,state.installed_revision);
  const target=files(repo,desired);
  git(repo,['merge-base','--is-ancestor',state.installed_revision,desired]);
  const pending=state.pending_revision?files(repo,state.pending_revision):null;
  if(pending)git(repo,['merge-base','--is-ancestor',state.pending_revision,desired]);
  const oldVersion=ver(current['manifest.json']),targetVersion=ver(target['manifest.json']);
  const changed=runtimeFiles.some(f=>!current[f].equals(target[f]));
  if(changed&&!newer(targetVersion,oldVersion))throw Error('extension_change_requires_version_increment');
  // Preflight every file before any mutation. A local modification never
  // becomes the new baseline merely because the owner asked for an update.
  for(const f of runtimeFiles){
   const b=await regular(join(installedDir,f));
   if(!sameText(b,current[f])&&!(pending&&sameText(b,pending[f])))throw Error('local_extension_change:'+f);
  }
  if(changed||pending){
   // Finish the exact recorded pending transition first, then converge on
   // the newest published revision. This bounds the accepted mixed state.
   const next=pending||target,nextRev=state.pending_revision||desired;
   if(!pending){
    state.pending_revision=nextRev;
    await atomic(mp,JSON.stringify(state)+'\n');
   }
   for(const f of runtimeFiles){
    const p=join(installedDir,f),b=await regular(p);
    if(!sameText(b,current[f])&&!sameText(b,next[f]))throw Error('concurrent_extension_change:'+f);
    if(!b.equals(next[f]))await atomic(p,next[f]);
   }
   for(const f of runtimeFiles)if(!(await regular(join(installedDir,f))).equals(next[f]))throw Error('install_verification_failed:'+f);
   state={schema:state.schema,installed_revision:nextRev,pending_revision:null};
   await atomic(mp,JSON.stringify(state)+'\n');
   return {ok:true,state:nextRev===desired?'files_installed':'forward_repair_completed',desired_revision:desired,installed_revision:nextRev,installed_version:ver(next['manifest.json']),desired_version:targetVersion};
  }
  // No code change: record the published source without rewriting files.
  if(state.installed_revision!==desired||!(await lstat(mp).catch(()=>null))){
   state.installed_revision=desired;await atomic(mp,JSON.stringify(state)+'\n');
  }
  return {ok:true,state:'files_current',desired_revision:desired,installed_revision:desired,installed_version:targetVersion,desired_version:targetVersion};
 }finally{await unlink(lock);}
}
export async function runScheduledHeartbeat({args=[]}={}){
 if(args.length!==3)throw Error('usage: install-navigation-extension.mjs ABS_REPO ABS_INSTALLED_DIR BASELINE_SHA');
 const [repo,installedDir,baseline]=args;
 const installed=await installNavigationExtension({repo,installedDir,baseline});
 // Desired manifest must represent the exact verified installed content,
 // not a possibly dirty development checkout.
 const observation=installed.installed_revision===installed.desired_revision
   ?await reconcileNavigationExtension({installedDir,desiredManifest:join(installedDir,'manifest.json')})
   :{state:'forward_repair_completed',installed_version:installed.installed_version,desired_version:installed.desired_version};
 const detail={...installed,...observation,files_state:installed.state,converged:observation.state==='current',observed_at:new Date().toISOString()};
 return {ok:true,exitCode:0,event:'operium.convergence.observed.v1',detail};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{console.log(JSON.stringify(await runScheduledHeartbeat({args:process.argv.slice(2)})));}
 catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
}

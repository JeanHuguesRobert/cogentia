#!/usr/bin/env node
/** Owner-local distribution of the unpacked extension from published Git.
 * No browser profile writes, code from a gateway, or implicit rollback.
 */
import {execFileSync,spawnSync} from 'node:child_process';
import {constants} from 'node:fs';
import {uptime} from 'node:os';
import {readFile,lstat,writeFile,rename,unlink,realpath,open} from 'node:fs/promises';
import {isAbsolute,join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {reconcileNavigationExtension} from './reconcile-navigation-extension.mjs';

// Legacy v1 distributor's exact coverage, retained for migration and historical fixtures.
export const runtimeFiles=Object.freeze(['background.js','form-field-focus.js','owned-chatgpt-tabs.js','page-observe.js','reconnect-policy.js','tab-target.js','title-projection.js','manifest.json']);
const marker='.cogentia-extension-revision.json';
const V1='cogentia.extension-install/v1',V2='cogentia.extension-install/v2';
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
/** Complete flat packaged runtime tree at an exact published revision.
 * Local endpoint configuration and tests are never distribution inputs. */
export function releaseFiles(repo,revision,{validateEntrypoints=true}={}){
 if(!sha.test(revision))throw Error('invalid_revision');
 const prefix='browser-extension/';
 const rows=git(repo,['ls-tree','-r','-z',revision,'--',prefix]).toString().split('\0').filter(Boolean);
 const entries=[];
 for(const row of rows){
  const match=/^(100644) blob ([a-f0-9]{40})\t(browser-extension\/(.*))$/.exec(row);
  if(!match)throw Error('unexpected_release_tree');
  const [,mode,hash,p,f]=match;
  if(/^endpoint(?:\.[A-Za-z0-9_-]+)*\.json$/.test(f)||/\.test\.(?:js|mjs)$/.test(f))continue;
  if(!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|mjs|html|css|json|svg|png|ico|woff2?)$/.test(f))throw Error('unexpected_runtime_path:'+f);
  entries.push([f,git(repo,['show',revision+':'+p])]);
 }
 const files=Object.fromEntries(entries);ver(files['manifest.json']);
 const m=JSON.parse(files['manifest.json']);
 for(const name of [m.background?.service_worker,m.action?.default_popup,m.side_panel?.default_path,...(m.content_scripts||[]).flatMap(x=>[...(x.js||[]),...(x.css||[])])].filter(Boolean)){
  if(validateEntrypoints&&!Object.hasOwn(files,name))throw Error('missing_manifest_runtime:'+name);
 }
 // Always publish the manifest last; an incomplete installation is never certified.
 return files;
}
const sameText=(a,b)=>!!a&&!!b&&(a.equals(b)||a.equals(Buffer.from(a.toString('utf8')))&&b.equals(Buffer.from(b.toString('utf8')))&&a.toString('utf8').replace(/\r\n/g,'\n')===b.toString('utf8').replace(/\r\n/g,'\n'));
const same=(a,b)=>a===null&&b===null||sameText(a,b);
const ordered=files=>Object.keys(files).sort((a,b)=>(a==='manifest.json')-(b==='manifest.json')||a.localeCompare(b));
const keys=(...sets)=>[...new Set(sets.flatMap(x=>Object.keys(x||{})))];
async function maybeRegular(p){try{return await regular(p)}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function stateValid(s){return s&&sha.test(s.installed_revision)&&
 (s.pending_revision===null||sha.test(s.pending_revision))&&[V1,V2].includes(s.schema);}
// V1 never verified newly added resources. Recover missing resources or exact
// previously published bytes, but never silently overwrite an owner's edits.
function historicalMatch(repo,baseline,revision,f,b){
 if(!b)return true;
 const p='browser-extension/'+f;
 const revisions=git(repo,['log','--format=%H',baseline+'..'+revision,'--',p]).toString().trim().split('\n').filter(Boolean);
 for(const rev of [revision,...revisions,baseline]){
  const entry=git(repo,['ls-tree',rev,'--',p]).toString().trim();
  if(/^100644 blob [a-f0-9]{40}\t/.test(entry)&&sameText(b,git(repo,['show',rev+':'+p])))return true;
 }
 return false;
}
/** Linux owner-local distributor: kernel lifetime, not a persistent PID sentinel.
 * Keep one inode across invocations; unlinking a flock file permits two owners.
 * Quiesce legacy writers at deployment. Migrate their PID-only record only
 * when its process is absent or the record demonstrably predates this boot.
 */
export async function acquireInstallationLock(lock){
 if(process.platform!=='linux')throw Error('extension_install_lock_requires_linux');
 const handle=await open(lock,constants.O_CREAT|constants.O_RDWR|constants.O_NOFOLLOW,0o600);
 try{
  const st=await handle.stat();
  if(!st.isFile()||st.size>64)throw Error('unexpected_install_lock');
  // The child inherits the open file description; the parent retains the
  // kernel lock when flock exits. Closing the descriptor (or dying) releases it.
  const r=spawnSync('flock',['-n','-E','75','3'],{stdio:['ignore','ignore','pipe',handle.fd],timeout:3000});
  if(r.status===75)throw Error('extension_install_busy');
  if(r.error||r.status!==0)throw Error('extension_install_lock_unavailable');
  const current=await lstat(lock);
  if(current.dev!==st.dev||current.ino!==st.ino)throw Error('extension_install_lock_changed');
  const legacy=(await handle.readFile('utf8')).trim();
  if(legacy){
   if(!/^[1-9][0-9]{0,9}$/.test(legacy))throw Error('unexpected_legacy_install_lock');
   if(st.mtimeMs>=Date.now()-uptime()*1000-2000){
    let alive=true;
    try{process.kill(Number(legacy),0);}catch(e){if(e.code==='ESRCH')alive=false;else if(e.code!=='EPERM')throw e;}
    if(alive)throw Error('legacy_extension_install_busy');
   }
   await handle.truncate(0);
  }
  return handle;
 }catch(e){await handle.close();throw e;}
}
export async function installNavigationExtension({repo,installedDir,baseline,fetchMain=true}={}){
 if(!isAbsolute(repo||'')||!isAbsolute(installedDir||'')||!sha.test(baseline||''))throw Error('absolute_paths_and_baseline_required');
 if(resolve(await realpath(installedDir))!==resolve(installedDir))throw Error('installation_path_not_canonical');
 const origin=git(repo,['remote','get-url','origin']).toString().trim();
 if(!['https://github.com/JeanHuguesRobert/cogentia.git','git@github.com:JeanHuguesRobert/cogentia.git'].includes(origin))throw Error('unexpected_canonical_origin');
 if(fetchMain)git(repo,['-c','gc.auto=0','-c','maintenance.auto=false','fetch','--no-tags','--no-write-fetch-head','origin','refs/heads/main:refs/remotes/origin/main']);
 const desired=git(repo,['rev-parse','refs/remotes/origin/main']).toString().trim();
 if(!sha.test(desired))throw Error('invalid_desired_revision');
 const mp=join(installedDir,marker),lock=mp+'.lock';
 // Keep the ephemeral kernel lock across all durable forward-repair changes.
 const held=await acquireInstallationLock(lock);
 try{
  let state;
  try{state=JSON.parse(await regular(mp));}
  catch(e){if(e.code!=='ENOENT')throw e;state={schema:V1,installed_revision:baseline,pending_revision:null};}
  if(!stateValid(state))throw Error('invalid_install_state');
  git(repo,['merge-base','--is-ancestor',baseline,state.installed_revision]);
  git(repo,['merge-base','--is-ancestor',state.installed_revision,desired]);
  const current=releaseFiles(repo,state.installed_revision,{validateEntrypoints:false}),target=releaseFiles(repo,desired);
  const pending=state.pending_revision?releaseFiles(repo,state.pending_revision):null;
  if(pending)git(repo,['merge-base','--is-ancestor',state.pending_revision,desired]);
  const oldVersion=ver(current['manifest.json']),targetVersion=ver(target['manifest.json']);
  const changed=keys(current,target).some(f=>!same(current[f]??null,target[f]??null));
  if(changed&&!newer(targetVersion,oldVersion))throw Error('extension_change_requires_version_increment');
  const next=pending||target,nextRev=state.pending_revision||desired;
  const legacy=state.schema===V1;
  const names=keys(current,next);
  const permitted=(f,b)=>{
   if(same(b,current[f]??null)||pending&&same(b,next[f]??null))return true;
   if(!current[f]&&same(b,next[f]??null))return true;
   return legacy&&!runtimeFiles.includes(f)&&historicalMatch(repo,baseline,nextRev,f,b);
  };
  const observed=new Map();
  // Preflight all managed files before changing even one of them.
  for(const f of names){const b=await maybeRegular(join(installedDir,f));if(!permitted(f,b))throw Error('local_extension_change:'+f);observed.set(f,b);}
  const repair=names.some(f=>!same(observed.get(f),current[f]??null));
  if(changed||pending||repair){
   if(!pending){state.pending_revision=nextRev;await atomic(mp,JSON.stringify(state)+'\n');}
   for(const f of ordered(next)){
    const p=join(installedDir,f),b=await maybeRegular(p);
    if(!same(b,observed.get(f))&&!same(b,next[f]))throw Error('concurrent_extension_change:'+f);
    if(!b?.equals(next[f]))await atomic(p,next[f]);
   }
   for(const f of names.filter(f=>!next[f])){
    const p=join(installedDir,f),b=await maybeRegular(p);if(!same(b,observed.get(f))&&b!==null)throw Error('concurrent_extension_change:'+f);if(b)await unlink(p);
   }
   for(const f of names){const b=await maybeRegular(join(installedDir,f));if(next[f]?!b?.equals(next[f]):b!==null)throw Error('install_verification_failed:'+f);}
   await atomic(mp,JSON.stringify({schema:V2,installed_revision:nextRev,pending_revision:null})+'\n');
   return {ok:true,state:nextRev!==desired?'forward_repair_completed':repair&&!changed?'files_repaired':'files_installed',desired_revision:desired,installed_revision:nextRev,installed_version:ver(next['manifest.json']),desired_version:targetVersion,verified_runtime_files:Object.keys(next).length};
  }
  if(legacy||state.installed_revision!==desired||!(await lstat(mp).catch(()=>null)))await atomic(mp,JSON.stringify({schema:V2,installed_revision:desired,pending_revision:null})+'\n');
  return {ok:true,state:'files_current',desired_revision:desired,installed_revision:desired,installed_version:targetVersion,desired_version:targetVersion,verified_runtime_files:Object.keys(target).length};
 }finally{await held.close();}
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

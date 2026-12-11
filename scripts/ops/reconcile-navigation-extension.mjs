#!/usr/bin/env node
/** Operium scheduled job: converge the loaded extension to a locally
 * installed, already synchronized release. File publication/installation
 * remains the local owner's deployment operation, not a browser RPC.
 */
import {readFile} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createGatewaySession} from '../lib/navigation-assistant/gateway-session.js';

const versionPattern=/^[0-9]{1,5}(?:\.[0-9]{1,5}){0,3}$/;
const status=(state,extra={})=>({ok:true,state,...extra});
function validVersion(v){return typeof v==='string'&&versionPattern.test(v);}
function compare(a,b){
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<4;i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d);}
 return 0;
}
function gatewayAddress(raw){
 const url=new URL(raw);
 const host=url.hostname;
 if(!['ws:','wss:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||
   !['/extension','/ws'].includes(url.pathname)||
   !(host==='127.0.0.1'||host==='localhost'||host==='[::1]'||
     /^100\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.\d{1,3}\.\d{1,3}$/.test(host)))
   throw Error('local_or_mesh_gateway_required');
 url.pathname='/assistant';return url.href;
}
async function manifest(file){
 const m=JSON.parse(await readFile(file,'utf8'));
 if(m.name!=='Cogentia Navigation Assistant'||m.manifest_version!==3||!validVersion(m.version))
   throw Error('invalid_extension_manifest');
 return m.version;
}
export async function reconcileNavigationExtension({installedDir,desiredManifest,connect=createGatewaySession}={}){
 if(!isAbsolute(installedDir||'')||!isAbsolute(desiredManifest||''))
   throw Error('explicit_local_installation_and_release_required');
 const desired=await manifest(desiredManifest);
 const installed=await manifest(join(installedDir,'manifest.json'));
 const base={desired_version:desired,installed_version:installed};
 // Never relabel a file deployment as complete or fetch remote code into
 // the browser. The existing local release/sync mechanism owns this step.
 if(installed!==desired)return status('files_update_required',base);
 const config=JSON.parse(await readFile(join(installedDir,'endpoint.json'),'utf8'));
 const id=config.browser_instance_id;
 if(typeof id!=='string'||!id||id.length>128)throw Error('explicit_browser_instance_required');
 const address=gatewayAddress(config.endpoint);
 let session;
 try{session=await connect(address,{timeoutMs:3000});}
 catch{return status('gateway_unavailable',base);}
 try{
  const inventory=await session.call('browser.instances');
  if(!Array.isArray(inventory?.browsers))throw Error('invalid_browser_inventory');
  const matches=inventory.browsers.filter(b=>b.registered&&b.browser_instance_id===id);
  if(!matches.length)return status('awaiting_browser_connection',base);
  if(matches.length!==1)throw Error('ambiguous_browser_instance');
  const peer=matches[0],loaded=peer.extension_version;
  if(peer.provider||!validVersion(loaded))return status('version_observation_unavailable',base);
  const observed={...base,loaded_version:loaded};
  if(peer.reload_pending)return status('awaiting_reload_verification',observed);
  if(loaded===desired)return status('current',observed);
  if(compare(loaded,desired)>0)return status('downgrade_not_automatic',observed);
  if(peer.reload_outcome==='version_mismatch'&&peer.reload_expected_version===desired)
    return status('reload_mismatch_requires_reconciliation',observed);
  if(!peer.reload_supported)return status('bootstrap_required',observed);
  if(peer.busy)return status('deferred_busy',observed);
  let result;
  try{result=await session.call('extension.reload',{browser_instance_id:id,expected_version:desired});}
  catch(e){
   if(e.code===-32026)return status('deferred_busy',observed);
   if(e.code===-32029)return status('awaiting_reload_verification',observed);
   throw e;
  }
  if(result?.status==='reload_requested'&&result.expected_version===desired)
    return status('reload_requested',observed);
  if(result?.status==='current'&&result.extension_version===desired)
    return status('current',{...base,loaded_version:desired});
  throw Error('reload_outcome_unknown');
 }finally{session.close();}
}
export async function runScheduledHeartbeat({args=[]}={}){
 if(args.length!==2)throw Error('usage: reconcile-navigation-extension.mjs ABS_INSTALLED_DIR ABS_DESIRED_MANIFEST');
 const observation=await reconcileNavigationExtension({installedDir:args[0],desiredManifest:args[1]});
 // ONA persists detail in its existing event journal. Job execution success
 // is not deployment completion: a pending/blocked observation stays visible.
 const detail={...observation,converged:observation.state==='current',observed_at:new Date().toISOString()};
 return {...observation,exitCode:0,event:'operium.convergence.observed.v1',detail};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{console.log(JSON.stringify(await runScheduledHeartbeat({args:process.argv.slice(2)})));}
 catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1;}
}

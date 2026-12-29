/** Fixed-function owner-delegated deployment. Never interpret client shell,
 * accept client paths or change the execution identity of the service. */
import fs from 'node:fs';
import {request as httpRequest} from 'node:http';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

export const SERVICE='mcp-cogentia.service';
export const ONA_SERVICE='operium-node-agent.service';
export const CONSENT_SERVICE='cogentia-jhn-consent.service';
export const DAEMON_SERVICE='cogentia.service';
export const CIVIC_SERVICE='pertitellu-fracta-preview.service';
// Fixed, code-reviewed descriptors. A request selects a service, never supplies
// an executable, config path, health URL, Unix identity or privilege policy.
const descriptors=Object.freeze({
  [CIVIC_SERVICE]:Object.freeze({
    repo:'inseme',restartOnly:true,workingDirectory:'/srv/cogentia/repos/inseme/apps/platform/fracta',
    drop:'/etc/systemd/system/pertitellu-fracta-preview.service.d/zz-delegated-restart.conf',
    policy:'/var/lib/cogentia-super/service-deploy-civic-policy.json',
    entry:'apps/platform/fracta/pertitellu-server.ts',health:'http://127.0.0.1:8893/health',
    healthHost:'pertitellu.baronsmariani.org',healthy:body=>body?.ok===true&&body?.service==='pertitellu-corte'&&body?.identity_ready===true&&(/^[a-f0-9]{40}$/.test(body?.source_at_startup?.inseme?.revision||'')&&body.source_at_startup.inseme.branch==='main'&&body.source_at_startup.inseme.dirty===false),
    secondaryHealth:'http://127.0.0.1:8893/health',secondaryHost:'lepp.baronsmariani.org',
    secondaryHealthy:body=>body?.ok===true&&body?.service==='lepp-national'&&body?.identity_ready===true&&(/^[a-f0-9]{40}$/.test(body?.source_at_startup?.inseme?.revision||'')&&body.source_at_startup.inseme.branch==='main'&&body.source_at_startup.inseme.dirty===false),requireHardenedBaseline:true}),
  [DAEMON_SERVICE]:Object.freeze({
    repo:'cogentia',restartOnly:true,workingDirectory:'/var/lib/cogentia',
    args:' daemon --host 127.0.0.1 --port 8790',
    drop:'/etc/systemd/system/cogentia.service.d/zz-delegated-restart.conf',
    policy:'/var/lib/cogentia-super/service-deploy-daemon-policy.json',
    entry:'scripts/cogentia.js',health:'http://127.0.0.1:8790/api/status',
    healthy:body=>body?.ok===true&&body?.service==='cogentia-local',requireHardenedBaseline:true}),
  [SERVICE]:Object.freeze({
    base:'/srv/cogentia/releases/mcp-cogentia',repo:'cogentia',
    drop:'/etc/systemd/system/mcp-cogentia.service.d/zz-release-330.conf',
    policy:'/var/lib/cogentia-super/service-deploy-policy.json',
    entry:'scripts/cogentia-mcp-http.js',health:'http://127.0.0.1:8791/health',
    healthy:body=>body?.ok===true&&body?.mcp==='cogentia-mcp',requireHardenedBaseline:false}),
  [CONSENT_SERVICE]:Object.freeze({
    base:'/srv/cogentia/releases/mcp-cogentia',repo:'cogentia',
    drop:'/etc/systemd/system/cogentia-jhn-consent.service.d/99-cpkt011-upload.conf',
    policy:'/var/lib/cogentia-super/service-deploy-consent-policy.json',
    entry:'scripts/ops/jhn-consent-local-server.js',health:'http://127.0.0.1:8796/health',
    healthy:body=>body?.ok===true&&body?.service==='cogentia-jhn-consent',requireHardenedBaseline:false}),
  [ONA_SERVICE]:Object.freeze({
    base:'/srv/cogentia/releases/operium-node-agent',repo:'operium',
    drop:'/etc/systemd/system/operium-node-agent.service.d/zz-release.conf',
    policy:'/var/lib/cogentia-super/service-deploy-ona-policy.json',
    entry:'bin/operium-node-agent.js',health:'http://127.0.0.1:8794/health',
    healthy:body=>body?.ok===true&&body?.service==='operium-node-agent'&&body?.node_id==='resource://fracta2',
    secondaryHealth:'http://127.0.0.1:8765/health',secondaryHealthy:body=>body?.ok===true&&body?.instance==='fracta2',
    requireHardenedBaseline:true})
});
export function serviceDescriptor(service){return typeof service==='string'&&Object.hasOwn(descriptors,service)?descriptors[service]:null;}
const RECEIPTS='/var/lib/cogentia-super/service-deploy-receipts';
const NODE='/usr/local/bin/node';
const SOCKET='/run/cogentia-super/broker.sock';
const SHA=/^[0-9a-f]{40}$/;
const ID=/^[a-zA-Z0-9_-]{8,100}$/;
const hooks=['ExecCondition','ExecStartPre','ExecStartPost','ExecReload','ExecStop','ExecStopPost'];
const properties=['User','Group','SupplementaryGroups','NoNewPrivileges','CapabilityBoundingSet','AmbientCapabilities','WorkingDirectory','ExecStart','ExecStartEx','MainPID','ActiveState',...hooks,...hooks.map(k=>k+'Ex')];
const fail=error=>({ok:false,error,executed:false});
// The owner, not an incoming request, selects the fixed canonical root.
const canonicalRoot=d=>'/srv/cogentia/repos/'+d.repo;
const sourceRoot=(revision,d)=>revision==='main'?canonicalRoot(d):d.base+'/'+revision+'/'+d.repo;
const cwd=(revision,d)=>revision==='main'?(d.workingDirectory||canonicalRoot(d)):sourceRoot(revision,d);
const command=(revision,d)=>NODE+' '+sourceRoot(revision,d)+'/'+d.entry+(d.args||'');
const livingDirectory=d=>cwd('main',d);
const legacyConfig=(revision,d)=>{
  if(d.restartOnly&&revision!=='main')throw Error('restart_only_service');
  return '[Service]\nWorkingDirectory='+cwd(revision,d)+'\nExecStart=\nExecStart='+command(revision,d)+'\n';
};
export const deploymentConfig=(revision,service=SERVICE)=>legacyConfig(revision,serviceDescriptor(service))+'NoNewPrivileges=yes\nCapabilityBoundingSet=\nAmbientCapabilities=\n';

// Explicit restart is independent of Git. The owner must explicitly enable
// restart on the existing per-service protected policy before use.
export function validateRestartRequest(r){
  return !!r&&typeof r==='object'&&!Array.isArray(r)&&r.op==='service.restart'&&
    Object.keys(r).every(k=>['op','service','request_id'].includes(k))&&
    !!serviceDescriptor(r.service)&&typeof r.request_id==='string'&&ID.test(r.request_id);
}
export function restartUnitIdentity(state,service){
  const d=serviceDescriptor(service);if(!d)return null;
  const dir=state?.WorkingDirectory;
  const revision=dir===livingDirectory(d)?'main':revisionOf(dir,d);
  if(revision&&safeUnit(state,revision,{hardened:true,service}))return dir;
  return null;
}
export async function executeServiceRestart(r,a){
  if(!validateRestartRequest(r))return fail('invalid_restart_request');
  if(!await a.authorized())return fail('owner_restart_delegation_required');
  const match=p=>p?.schema==='cogentia.service-restart.receipt/v1'&&p.service===r.service;
  const prior=await a.readReceipt(r.request_id);
  if(prior)return match(prior)?{...prior,duplicate:true}:fail('restart_request_id_conflict');
  if(!await a.lock(r.request_id))return fail('deployment_busy_or_reconciliation_required');
  let retain=false,dispatched=false;
  let receipt={schema:'cogentia.service-restart.receipt/v1',request_id:r.request_id,service:r.service,
    authority:'node-owner-local-role',at:new Date().toISOString(),state:'prepared',ok:false,executed:false};
  try{
    const existing=await a.readReceipt(r.request_id);
    if(existing)return match(existing)?{...existing,duplicate:true}:fail('restart_request_id_conflict');
    const before=await a.inspect(),directory=restartUnitIdentity(before,r.service);
    if(!directory)return fail('unexpected_service_configuration');
    const d=serviceDescriptor(r.service),living=directory===livingDirectory(d);
    const revision=living?'main':revisionOf(directory,d);
    if(living?!await a.canonicalValid():!await a.releaseValid(revision))
      return fail(living?'canonical_runtime_not_prepared':'release_not_prepared');
    if(await a.readConfig()!==deploymentConfig(revision,r.service))return fail('unexpected_release_dropin');
    if(!await a.authorized())return fail('owner_restart_delegation_required');
    receipt={...receipt,directory,...(living?{runtime_mode:'living_code'}:{}),previous_pid:before.MainPID,state:'executing',executed:true};
    await a.saveReceipt(receipt);dispatched=true;
    await a.restart();
    const verified=await a.verify(directory);
    const observed=await a.inspect();
    if(restartUnitIdentity(observed,r.service)!==directory||
       await a.readConfig()!==deploymentConfig(revision,r.service)||
       !await a.failureStateKnown(observed,revision))throw Error('restart_state_uncertain');
    if(verified&&(observed.ActiveState!=='active'||!(Number(observed.MainPID)>0)||
       observed.MainPID===before.MainPID))throw Error('restart_state_uncertain');
    receipt={...receipt,new_pid:observed.MainPID,observed_active_state:observed.ActiveState,
      state:verified?'verified':'forward_repair_required',ok:verified};
    await a.saveReceipt(receipt);return receipt;
  }catch{
    retain=dispatched;
    receipt={...receipt,executed:dispatched,state:dispatched?'attention_required':'failed_before_change',error:'restart_failed',effect_state:dispatched?'uncertain':'not_dispatched'};
    await a.saveReceipt(receipt);return receipt;
  }finally{if(!retain)await a.unlock(r.request_id);}
}

// Collection is owner-local maintenance, not a generic root delete API.
export function validateCollectionRequest(r){
 return !!r&&typeof r==='object'&&!Array.isArray(r)&&r.op==='service.collect'&&[SERVICE,ONA_SERVICE].includes(r.service)&&
  Object.keys(r).every(k=>['op','service','request_id'].includes(k))&&
  typeof r.request_id==='string'&&(r.service===ONA_SERVICE?/^ona-self-gc-(?:main|[a-f0-9]{40})-[0-9]{13}$/:/^ona-gc-(?:main|[a-f0-9]{40})-[0-9]{13}$/).test(r.request_id);
}
export async function executeReleaseCollection(r,a){
 if(!validateCollectionRequest(r))return fail('invalid_collection_request');
 if(!await a.authorized())return fail('owner_collection_delegation_required');
 const match=p=>p?.schema==='cogentia.release-collection.receipt/v1'&&p.request_id===r.request_id&&p.service===r.service;
 const prior=await a.readReceipt(r.request_id);
 if(prior)return match(prior)?{...prior,duplicate:true}:fail('collection_request_id_conflict');
 if(!await a.lock(r.request_id))return fail('deployment_busy_or_reconciliation_required');
 let retain=false,dispatched=false,ready=false,effectGranted=false;
 const prefix=r.service===ONA_SERVICE?'ona-self-gc-':'ona-gc-';
 const revision=r.request_id.slice(prefix.length,-14);
 const receiptPattern=r.service===ONA_SERVICE?/^\/srv\/cogentia\/state\/maintenance\/ona-self-gc-[0-9TZ-]+\.jsonl$/:/^\/srv\/cogentia\/state\/maintenance\/mcp-gc-[0-9TZ-]+\.jsonl$/;
 let receipt={schema:'cogentia.release-collection.receipt/v1',request_id:r.request_id,service:r.service,revision,
  authority:'node-owner-local-role',at:new Date().toISOString(),state:'prepared',ok:false,executed:false};
 try{
  const existing=await a.readReceipt(r.request_id);
  if(existing)return match(existing)?{...existing,duplicate:true}:fail('collection_request_id_conflict');
  const before=await a.inspect();
  if(!safeUnit(before,revision,{hardened:true,service:r.service})||before.ActiveState!=='active'||
   !(revision==='main'?await a.canonicalValid():await a.releaseValid(revision))||
   (revision==='main'&&await a.readConfig()!==deploymentConfig('main',r.service))||!await a.failureStateKnown(before,revision))
   return fail('collection_active_revision_changed');
  if(!await a.authorized())return fail('owner_collection_delegation_required');
  receipt={...receipt,state:'executing',executed:true,phase:'awaiting_ready',protocol:'atomic-retirement/v1',previous_pid:before.MainPID};
  await a.saveReceipt(receipt);
  dispatched=true;
  const outcome=await a.collect(r.request_id,{
   onReady:async()=>{
    if(ready||effectGranted)throw Error('unexpected_collection_ready');
    ready=true;receipt={...receipt,phase:'qualification'};
    await a.saveReceipt(receipt);
   },
   onIntent:async hash=>{
    if(!ready||effectGranted||!/^([a-f0-9]{64})$/.test(hash))throw Error('unexpected_collection_intent');
    if(!await a.authorized())throw Error('owner_collection_delegation_required');
    if(revision==='main'){
     const observed=await a.inspect();
     if(!safeUnit(observed,revision,{hardened:true,service:r.service})||
        observed.MainPID!==before.MainPID||!await a.canonicalValid()||
        await a.readConfig()!==deploymentConfig('main',r.service)||
        !await a.failureStateKnown(observed,revision))throw Error('collection_active_root_changed');
    }
    // Set the uncertainty boundary before persisting, and never acknowledge
    // deletion until the protected receipt is durable.
    effectGranted=true;
    receipt={...receipt,phase:'deletion_authorized',plan_sha256:hash};
    await a.saveReceipt(receipt);
   }});
  const diagnostics=outcome?.diagnostics;
  receipt={...receipt,worker:diagnostics??null};
  if(outcome?.gone!==true)throw Error('collection_exit_uncertain');
  const after=await a.inspect();
  if(!safeUnit(after,revision,{hardened:true,service:r.service})||after.MainPID!==before.MainPID||
   !await a.failureStateKnown(after,revision))throw Error('collection_runtime_uncertain');
  const result=outcome.result;
  if(!ready)throw Error('collection_protocol_unconfirmed');
  // The actual child and its descendants are gone, the application identity
  // is unchanged and no protected deletion acknowledgement was issued.
  if(!effectGranted&&(outcome.terminated!==true||outcome.code!==0)){
   receipt={...receipt,executed:true,ok:false,state:'deferred_interrupted',
    phase:'reconciled_before_deletion',removed:0,complete:false,
    error:'collection_interrupted_before_deletion'};
   await a.saveReceipt(receipt);return receipt;
  }
  if(outcome.terminated!==true||outcome.code!==0)throw Error('collection_exit_uncertain');
  const verified=outcome.code===0&&result?.ok===true&&result.active===revision&&
   ['verified','current'].includes(result.state)&&typeof result.complete==='boolean'&&
   Number.isSafeInteger(result.removed)&&result.removed>=0&&result.removed<=4&&
   (result.removed>0?effectGranted&&result.state==='verified'&&result.complete===false&&typeof result.receipt==='string'&&receiptPattern.test(result.receipt):!effectGranted&&result.state==='current'&&result.complete===true);
  const blocked=!effectGranted&&outcome.code===0&&result?.ok===false&&['busy','preparation_present'].includes(result.state)&&result.removed===0;
  if(!verified&&!blocked)throw Error('collection_result_uncertain');
  receipt={...receipt,executed:true,ok:verified,state:verified?result.state:blocked?result.state:'collection_failed',
   phase:effectGranted?'deletion_verified':'reconciled_before_deletion',removed:verified?result.removed:0,complete:verified&&result.complete,
   reason:blocked&&result.reason==='scan_budget_exhausted'?'scan_budget_exhausted':null,
   reclaimed_bytes:verified&&Number.isSafeInteger(result.reclaimed_bytes)?result.reclaimed_bytes:null,
   receipt:verified&&typeof result.receipt==='string'&&receiptPattern.test(result.receipt)?result.receipt:null,
   error:verified||blocked?null:'collection_worker_failed'};
  await a.saveReceipt(receipt);return receipt;
 }catch(error){
  retain=dispatched;
  receipt={...receipt,executed:dispatched,state:dispatched?'attention_required':'failed_before_change',
   error:'collection_outcome_uncertain',cause:['collection_exit_uncertain','collection_runtime_uncertain','collection_protocol_unconfirmed','collection_result_uncertain'].includes(error?.message)?error.message:'collection_supervision_failed'};
  await a.saveReceipt(receipt);return receipt;
 }finally{if(!retain)await a.unlock(r.request_id);}
}

export function validateDeployRequest(r){
  if(!r||typeof r!=='object'||Array.isArray(r)||r.op!=='service.deploy'||
     Object.keys(r).some(k=>!['op','service','revision','request_id'].includes(k))||
     !serviceDescriptor(r.service)||serviceDescriptor(r.service).restartOnly||typeof r.revision!=='string'||!SHA.test(r.revision)||
     typeof r.request_id!=='string'||!ID.test(r.request_id))return false;
  return true;
}
export function validateOwnerPolicy(p,gid,service=SERVICE){
  return p?.schema==='cogentia.service-deploy.owner-policy/v1'&&p.enabled===true&&
    p.service===service&&Boolean(serviceDescriptor(service))&&p.target==='node:fracta2'&&p.authority==='node-owner-local-role'&&
    Number.isSafeInteger(gid)&&gid>0&&p.socket_gid===gid;
}
function revisionOf(dir,d){
  if(d.restartOnly||typeof dir!=='string'||!dir.startsWith(d.base+'/')||!dir.endsWith('/'+d.repo))return null;
  const r=dir.slice(d.base.length+1,-('/'+d.repo).length);
  return SHA.test(r)?r:null;
}
export function safeUnit(state,revision,{hardened=false,service=SERVICE}={}){
  const d=serviceDescriptor(service);if(!d||(d.restartOnly&&revision!=='main'))return false;
  return (!hardened||(state?.NoNewPrivileges==='yes'&&state.CapabilityBoundingSet===''))&& state?.User==='ubuntu'&&(!state.Group||state.Group==='ubuntu')&&!state.SupplementaryGroups&&state.AmbientCapabilities===''&&
    hooks.every(k=>!state[k]&&!state[k+'Ex'])&&state.WorkingDirectory===cwd(revision,d)&&
    typeof state.ExecStart==='string'&&
    state.ExecStart.startsWith('{ path='+NODE+' ; argv[]='+command(revision,d)+' ; ')&&
    !state.ExecStart.includes(' ; {')&&typeof state.ExecStartEx==='string'&&
    state.ExecStartEx.startsWith('{ path='+NODE+' ; argv[]='+command(revision,d)+' ; flags= ; ')&&
    !state.ExecStartEx.includes(' ; {');
}

export function runtimeHardened(status,uid){
  if(!Number.isSafeInteger(uid)||uid<=0)return false;
  const fields=Object.fromEntries(String(status).split('\n').filter(l=>l.includes(':')).map(l=>[l.slice(0,l.indexOf(':')),l.slice(l.indexOf(':')+1).trim()]));
  return Boolean(fields.Uid?.split(/\s+/).length===4&&fields.Uid.split(/\s+/).every(v=>v===String(uid))&&
    fields.NoNewPrivs==='1'&&/^0+$/.test(fields.CapEff||'')&&/^0+$/.test(fields.CapBnd||''));
}

export async function executeServiceDeploy(r,a){
  if(!validateDeployRequest(r))return fail('invalid_deployment_request');
  const service=r.service,d=serviceDescriptor(service);
  if(!await a.authorized())return fail('owner_delegation_required');
  const prior=await a.readReceipt(r.request_id);
  if(prior)return prior.revision===r.revision&&prior.service===r.service
    ? {...prior,duplicate:true}:fail('deployment_request_id_conflict');
  if(!await a.lock(r.request_id))return fail('deployment_busy_or_reconciliation_required');
  let receipt={schema:'cogentia.service-deploy.receipt/v1',request_id:r.request_id,service,
    revision:r.revision,authority:'node-owner-local-role',at:new Date().toISOString(),
    authority_scope:'local-broker-socket-role',recovery_mode:'forward_only',state:'prepared',ok:false,executed:false};
  let saved=null,previous=null,changed=false,retainLock=false;
  try{
    if(!await a.authorized())return fail('owner_delegation_required');
    // Recheck after acquiring the lock: a concurrent caller may have committed
    // a receipt between our initial lookup and lock acquisition.
    const committed=await a.readReceipt(r.request_id);
    if(committed)return committed.revision===r.revision&&committed.service===r.service
      ? {...committed,duplicate:true}:fail('deployment_request_id_conflict');
    const before=await a.inspect();
    if(canonicalRoot(d)&&before.WorkingDirectory===canonicalRoot(d))
      return fail('living_code_uses_restart');
    previous=revisionOf(before.WorkingDirectory,d);
    if(!previous||!safeUnit(before,previous,{service,hardened:d.requireHardenedBaseline}))return fail('unexpected_service_configuration');
    if(!await a.releaseValid(previous)||!await a.releaseValid(r.revision))return fail('release_not_prepared');
    saved=await a.readConfig();
    if(saved!==deploymentConfig(previous,service)&&(d.requireHardenedBaseline||saved!==legacyConfig(previous,d)))return fail('unexpected_release_dropin');
    receipt={...receipt,previous_revision:previous,previous_pid:before.MainPID};
    await a.saveReceipt(receipt);
    if(previous===r.revision&&saved===deploymentConfig(previous,service)&&safeUnit(before,previous,{hardened:true,service})){
      const verified=await a.verify(r.revision);
      receipt={...receipt,state:verified?'verified':'attention_required',ok:verified,unchanged:true};
      await a.saveReceipt(receipt);
      return receipt;
    }
    if(!await a.authorized()){
      receipt={...receipt,state:'denied',error:'owner_delegation_required'};
      await a.saveReceipt(receipt);return receipt;
    }
    receipt={...receipt,state:'executing',executed:true};
    await a.saveReceipt(receipt);
    changed=true;
    await a.writeConfig(deploymentConfig(r.revision,service));
    await a.reload();
    if(!safeUnit(await a.inspect(),r.revision,{hardened:true,service}))throw Error('new_configuration_not_effective');
    await a.restart();
    if(!await a.verify(r.revision))throw Error('new_release_health_failed');
    receipt={...receipt,state:'verified',ok:true,new_pid:(await a.inspect()).MainPID};
    await a.saveReceipt(receipt);
    return receipt;
  }catch(error){
    receipt={...receipt,error:['new_configuration_not_effective','new_release_health_failed'].includes(error.message)?error.message:'deployment_failed'};
    if(changed){
      // Super Agile: do not restore the previous code or configuration.
      // A known failed deployment is repairable by the next prepared revision.
      // An ambiguous effect must not unlock the broker for a subsequent change.
      try{
        const observed=await a.inspect();
        const known=await a.readConfig()===deploymentConfig(r.revision,service)&&
          safeUnit(observed,r.revision,{hardened:true,service})&&
          await a.failureStateKnown(observed,r.revision);
        if(!known)throw Error('deployment_state_uncertain');
        receipt={...receipt,state:'forward_repair_required',observed_revision:r.revision,
          observed_active_state:observed.ActiveState,observed_pid:observed.MainPID};
      }catch{
        retainLock=true;
        receipt={...receipt,state:'attention_required',effect_state:'uncertain'};
      }
    }else receipt={...receipt,state:'failed_before_change'};
    try{await a.saveReceipt(receipt);}catch(e){if(changed)retainLock=true;throw e;}
    return receipt;
  }finally{if(!retainLock)await a.unlock(r.request_id);}
}

function protectedFile(file){
  try{
    const s=fs.lstatSync(file),p=fs.lstatSync(path.dirname(file));
    return s.isFile()&&s.uid===0&&(s.mode&0o022)===0&&p.isDirectory()&&p.uid===0&&(p.mode&0o022)===0;
  }catch{return false;}
}
function protectedDir(dir){
  try{const s=fs.lstatSync(dir);return s.isDirectory()&&s.uid===0&&(s.mode&0o077)===0;}
  catch{return false;}
}
function atomic(file,text,mode=0o600){
  const temp=file+'.'+process.pid+'.tmp';
  const fd=fs.openSync(temp,'wx',mode);
  try{
    try{fs.writeFileSync(fd,text);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temp,file);
    const dir=fs.openSync(path.dirname(file),'r');
    try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
  }finally{try{fs.unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
// Node fetch replaces Host with the URL authority; the civic service requires
// the exact situated Host. Use the fixed loopback HTTP request, not redirects.
export async function readServiceHealth(url,host){
  if(!host){const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(1500)});return r.ok?await r.json():null;}
  return new Promise((resolve,reject)=>{
    const req=httpRequest(url,{headers:{Host:host},signal:AbortSignal.timeout(3000)},res=>{
      if(res.statusCode!==200){res.resume();resolve(null);return;}
      let body='';res.setEncoding('utf8');res.on('data',chunk=>{body+=chunk;if(body.length>65536)req.destroy(Error('health_too_large'));});
      res.on('end',()=>{try{resolve(JSON.parse(body));}catch(e){reject(e);}});res.on('error',reject);
    });req.on('error',reject);req.end();
  });
}
const runFile=promisify(execFile);
const systemctl=async (...args)=>(await runFile('/usr/bin/systemctl',args,{encoding:'utf8',timeout:45000,maxBuffer:65536})).stdout;
async function inspect(service){
  const output=await systemctl('show',service,'--all',...properties.flatMap(k=>['-p',k]));
  return Object.fromEntries(output.trim().split('\n').map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
}
export function releaseValid(revision,d){
  if(d.restartOnly||!SHA.test(revision))return false;
  try{
    const directory=cwd(revision,d);
    // Source is agent-owned, and is ONLY executed under the existing ubuntu
    // service identity. Root never imports it or executes Git in that tree.
    if(fs.realpathSync(directory)!==directory||fs.realpathSync(directory+'/'+d.entry)!==directory+'/'+d.entry)return false;
    const fd=fs.openSync(directory+'/REVISION',fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
    try{
      const s=fs.fstatSync(fd);
      if(!s.isFile()||s.size!==41)return false;
      const b=Buffer.alloc(41);return fs.readSync(fd,b,0,41,0)===41&&b.toString()===revision+'\n';
    }finally{fs.closeSync(fd);}
  }catch{return false;}
}
// Root never executes Git or imports checkout code. The owner-approved unit
// must be exact; source convergence and dependency qualification are the
// unprivileged worker's responsibility. No path is accepted from a caller.
export function canonicalRuntimeValid(d){
  const directory=canonicalRoot(d);if(!directory)return false;
  try{
    const entry=directory+'/'+d.entry;
    return fs.realpathSync(directory)===directory&&fs.lstatSync(directory).isDirectory()&&
      fs.realpathSync(entry)===entry&&fs.lstatSync(entry).isFile()&&
      (!d.workingDirectory||(fs.realpathSync(d.workingDirectory)===d.workingDirectory&&fs.lstatSync(d.workingDirectory).isDirectory()));
  }catch{return false;}
}
function authorized(d,service,restart=false,collection=false){
  try{
    if(!protectedFile(d.policy))return false;
    const socket=fs.lstatSync(SOCKET);
    const parent=fs.lstatSync(path.dirname(SOCKET));
    if(!socket.isSocket()||socket.uid!==0||(socket.mode&0o777)!==0o660||
       !parent.isDirectory()||parent.uid!==0||parent.gid!==socket.gid||(parent.mode&0o777)!==0o750)return false;
    const p=JSON.parse(fs.readFileSync(d.policy,'utf8'));
    return validateOwnerPolicy(p,socket.gid,service)&&(!restart||p.restart_enabled===true)&&(!collection||p.collection_enabled===true);
  }catch{return false;}
}
// The protected broker only lends its lock while running fixed, ordinary
// owner code. No client command, path, plan, uid or arbitrary args.
// A detached process group contains the fixed unprivileged worker and its
// subprocesses. Only an observed empty group and broker cgroup can support
// automatic recovery; a mere timeout or a returned exit code cannot.
function collectionProcessesGone(pid){
 try{
  if(pid){
   try{process.kill(-pid,0);return false;}catch(e){if(e.code!=='ESRCH')return false;}
  }
  const group='/sys/fs/cgroup/system.slice/cogentia-super.service';
  const members=fs.readFileSync(group+'/cgroup.procs','utf8').trim().split(/\s+/);
  return members.length===1&&members[0]===String(process.pid)&&
   !fs.readdirSync(group,{withFileTypes:true}).some(x=>x.isDirectory());
 }catch{return false;}
}
export function superviseCollectionChild(child,id,hooks,{timeoutMs=125000,observeGone=collectionProcessesGone}={}){
 return new Promise(resolve=>{
  let pending='',received=0,result=null,ready=false,intent=false,failure=null,closed=false;
  let chain=Promise.resolve();
  const terminate=reason=>{
   failure??=reason;
   if(child.pid&&child.exitCode===null&&child.signalCode===null){
    try{process.kill(-child.pid,'SIGKILL');}catch{}
   }
   child.stdin.destroy();
   child.stdout.destroy();
  };
  const timer=setTimeout(()=>terminate('timeout'),timeoutMs);
  const handle=async line=>{
   if(failure)return;
   let frame;try{frame=JSON.parse(line);}catch{throw Error('invalid_frame');}
   if(!frame||typeof frame!=='object'||Array.isArray(frame)||result)throw Error('unexpected_frame');
   if(frame.phase==='ready'){
    if(ready||intent||frame.request_id!==id||Object.keys(frame).length!==2)throw Error('invalid_ready');
    await hooks.onReady();ready=true;return;
   }
   if(frame.phase==='delete'){
    if(!ready||intent||frame.request_id!==id||Object.keys(frame).length!==3||
       !/^[a-f0-9]{64}$/.test(frame.plan_sha256||''))throw Error('invalid_intent');
    intent=true;
    await hooks.onIntent(frame.plan_sha256);
    if(failure||closed)return;
    child.stdin.write('DELETE '+frame.plan_sha256+'\n');
    return;
   }
   if(!ready||Object.hasOwn(frame,'phase'))throw Error('invalid_result');
   result=frame;
  };
  child.stdout.on('data',b=>{
   received+=b.length;
   if(received>65536){terminate('output_limit');return;}
   pending+=b.toString('utf8');
   let n;
   while((n=pending.indexOf('\n'))>=0){
    const line=pending.slice(0,n);pending=pending.slice(n+1);
    chain=chain.then(()=>handle(line)).catch(()=>terminate('protocol_error'));
   }
  });
  child.stdin.on('error',()=>{if(!closed)terminate('pipe_error');});
  child.on('error',()=>terminate('spawn_error'));
  child.on('close',async(code,signal)=>{
   closed=true;
   clearTimeout(timer);
   await chain;
   child.stdin.destroy();
   if(pending.trim())failure??='incomplete_frame';
   let gone=false;try{gone=await observeGone(child.pid);}catch{}
   const diagnostics={cause:failure??(signal?'signal':code===0?'exit':'nonzero_exit'),
    exit_code:Number.isInteger(code)?code:null,signal:typeof signal==='string'&&/^SIG[A-Z0-9]+$/.test(signal)?signal:null,
    process_group_gone:gone};
   resolve({terminated:!failure&&!signal&&Number.isInteger(code),gone,code,result,diagnostics});
  });
 });
}
function runCollectionWorker(lock,id,service,hooks,observePlan=null){
 const fd=fs.openSync(lock,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  if(fs.fstatSync(fd).uid!==0||fs.readFileSync(lock,'utf8')!==id+'\n')throw Error('collection_lock_missing');
  const child=spawn('/usr/bin/setpriv',['--reuid=ubuntu','--regid=ubuntu','--clear-groups',
   '--bounding-set=-all','--inh-caps=-all','--ambient-caps=-all','--no-new-privs','--reset-env',
   '/usr/bin/python3','-B','/srv/cogentia/repos/operium/scripts/ops/mcp-release-gc.py','--collect-request',id,
   '--target',service===ONA_SERVICE?'operium-node-agent':'mcp-cogentia',...(observePlan?['--observe-interrupted-plan',observePlan]:['--phase-protocol-v2'])],
   {cwd:'/',detached:true,env:{PATH:'/usr/bin:/bin',HOME:'/home/ubuntu',GIT_TERMINAL_PROMPT:'0'},stdio:['pipe','pipe','ignore',fd]});
  return superviseCollectionChild(child,id,hooks);
 }finally{fs.closeSync(fd);}
}
// A protected receipt is the authority for recovery, not a caller's path
// or a mutable journal alone. The observer never executes as root.
export function validRetirementObservation(value,receipt){
 const target=receipt.service===ONA_SERVICE?'operium-node-agent':'mcp-cogentia';
 const counts=value?.counts;
 return value?.schema==='operium.atomic-retirement-observation/v1'&&
  value.request_id===receipt.request_id&&value.plan_sha256===receipt.plan_sha256&&value.target===target&&
  counts&&Object.keys(counts).length===3&&['intact','detached','absent'].every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0)&&
  counts.intact+counts.detached+counts.absent<=4&&
  value.health&&['8765','8791','8794','8796'].every(k=>value.health[k]===true);
}
export async function reconcileInterruptedCollection(receipt,a){
 const service=receipt?.service,id=receipt?.request_id;
 if(receipt?.schema!=='cogentia.release-collection.receipt/v1'||receipt.protocol!=='atomic-retirement/v1'||
    !validateCollectionRequest({op:'service.collect',service,request_id:id})||
    receipt.revision!==id.slice(service===ONA_SERVICE?12:7,-14)||
    !['executing','attention_required','verified','current','busy','preparation_present','deferred_interrupted','reconciled_interrupted'].includes(receipt.state)||
    !await a.authorized()||!await a.idle())return false;
 const post=['deletion_authorized','deletion_verified','retirement_reconciled'].includes(receipt.phase);
 if(!post&&!['awaiting_ready','qualification','reconciled_before_deletion'].includes(receipt.phase))return false;
 if(post?!/^[a-f0-9]{64}$/.test(receipt.plan_sha256||''):Object.hasOwn(receipt,'plan_sha256'))return false;
 const revision=receipt.revision;
 const known=async()=>{
  const state=await a.inspect();
  return safeUnit(state,revision,{hardened:true,service})&&state.ActiveState==='active'&&
   state.MainPID===receipt.previous_pid&&(revision==='main'?await a.canonicalValid():await a.releaseValid(revision))&&
   (revision!=='main'||await a.readConfig()===deploymentConfig('main',service))&&
   await a.failureStateKnown(state,revision);
 };
 if(!await known())return false;
 let observation=null;
 if(post){
  observation=await a.observe(receipt.plan_sha256);
  if(!validRetirementObservation(observation,receipt))return false;
 }
 if(!await a.idle()||!await known()||!await a.authorized())return false;
 const terminal=['verified','current','busy','preparation_present','deferred_interrupted','reconciled_interrupted'].includes(receipt.state);
 const next={...receipt,...(terminal?{}:{ok:false,state:'reconciled_interrupted',removed:post?null:0,complete:false,
  phase:post?'retirement_reconciled':'reconciled_before_deletion',error:post?'collection_interrupted_after_authorization':'collection_interrupted_before_deletion'}),
  reconciliation:{at:new Date().toISOString(),previous_state:receipt.reconciliation?.previous_state??receipt.state,
   previous_phase:receipt.reconciliation?.previous_phase??receipt.phase,
   previous_error:receipt.reconciliation?receipt.reconciliation.previous_error:receipt.error??null,observation}};
 // If the broker dies after saving but before unlocking, the same receipt
 // can be reconciled again. It is not a successful deletion receipt.
 await a.saveReceipt(next);
 await a.unlock(id);
 return true;
}
let deploymentDispatchInProgress=false;
export async function deployFromProtectedBroker(r){
 if(deploymentDispatchInProgress)return fail('deployment_busy_or_reconciliation_required');
 deploymentDispatchInProgress=true;
 try{return await deployFromProtectedBrokerSerial(r);}
 finally{deploymentDispatchInProgress=false;}
}
async function deployFromProtectedBrokerSerial(r){
  if(process.geteuid?.()!==0||!protectedFile(fileURLToPath(import.meta.url)))return fail('protected_deploy_executor_required');
  const restart=r?.op==='service.restart',collection=r?.op==='service.collect';
  if(!(collection?validateCollectionRequest(r):restart?validateRestartRequest(r):validateDeployRequest(r)))return fail('invalid_deployment_request');
  const service=r.service,d=serviceDescriptor(service);
  if(!authorized(d,service,restart,collection))return fail(collection?'owner_collection_delegation_required':'owner_delegation_required');
  if(!protectedDir(RECEIPTS)||!protectedFile(d.drop))return fail('protected_deployment_state_required');
  const {stdout:uidText}=await runFile('/usr/bin/id',['-u','ubuntu'],{encoding:'utf8',timeout:2000});
  const uid=Number(uidText.trim());
  if(!Number.isSafeInteger(uid)||uid<=0)return fail('service_identity_unavailable');
  const receiptPath=id=>path.join(RECEIPTS,id+'.json');
  const lock=path.join(RECEIPTS,'active.lock');
  const adapter={
    authorized:()=>authorized(d,service,restart,collection),collect:(id,hooks)=>runCollectionWorker(lock,id,service,hooks),inspect:()=>inspect(service),releaseValid:revision=>releaseValid(revision,d),canonicalValid:()=>canonicalRuntimeValid(d),
    readConfig:()=>fs.readFileSync(d.drop,'utf8'),
    writeConfig:content=>atomic(d.drop,content,0o644),
    reload:()=>systemctl('daemon-reload'),restart:()=>systemctl('restart',service),
    failureStateKnown(state,revision){
      // Stable inactive/failed units can receive a corrected revision without
      // being healthy. A running process must still be the expected confined
      // process; transitions and mismatches need actual-state reconciliation.
      if(['inactive','failed'].includes(state.ActiveState))return state.MainPID==='0';
      if(state.ActiveState!=='active'||!Number.isSafeInteger(Number(state.MainPID))||Number(state.MainPID)<=0)return false;
      try{
        return fs.realpathSync('/proc/'+state.MainPID+'/cwd')===cwd(revision,d)&&
          runtimeHardened(fs.readFileSync('/proc/'+state.MainPID+'/status','utf8'),uid);
      }catch{return false;}
    },
    async verify(value){
      const revision=restart?(value===livingDirectory(d)?'main':revisionOf(value,d)):value;
      if(!revision)return false;
      for(let i=0;i<20;i++){
        try{
          const state=await inspect(service);
          if(safeUnit(state,revision,{hardened:true,service})&&state.ActiveState==='active'&&Number(state.MainPID)>0&&
             fs.realpathSync('/proc/'+state.MainPID+'/cwd')===cwd(revision,d)&&
             runtimeHardened(fs.readFileSync('/proc/'+state.MainPID+'/status','utf8'),uid)){
            const body=await readServiceHealth(d.health,d.healthHost);
            if(body&&d.healthy(body)){
              if(!d.secondaryHealth)return true;
              const secondary=await readServiceHealth(d.secondaryHealth,d.secondaryHost);
              if(secondary&&d.secondaryHealthy(secondary)&&(!d.healthHost||
                secondary.source_at_startup?.inseme?.revision===body.source_at_startup?.inseme?.revision))return true;
            }
          }
        }catch{}
        await delay(500);
      }
      return false;
    },
    readReceipt:id=>{try{return JSON.parse(fs.readFileSync(receiptPath(id),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}},
    saveReceipt:receipt=>atomic(receiptPath(receipt.request_id),JSON.stringify(receipt,null,2)+'\n'),
    lock:id=>{
      try{
        const fd=fs.openSync(lock,'wx',0o600);
        try{fs.writeFileSync(fd,id+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
        const dir=fs.openSync(RECEIPTS,'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
        return true;
      }catch(e){if(e.code==='EEXIST')return false;throw e;}
    },
    unlock:id=>{
      if(fs.readFileSync(lock,'utf8')!==id+'\n')throw Error('deployment_lock_identity_changed');
      fs.unlinkSync(lock);
      const dir=fs.openSync(RECEIPTS,'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}
    }
  };
  if(fs.existsSync(lock)){
    try{
      const st=fs.lstatSync(lock);
      if(st.isFile()&&st.uid===0&&(st.mode&0o777)===0o600&&st.nlink===1&&st.size<=100){
        const raw=fs.readFileSync(lock,'utf8'),id=raw.trim();
        const oldService=id.startsWith('ona-self-gc-')?ONA_SERVICE:SERVICE;
        if(raw===id+'\n'&&validateCollectionRequest({op:'service.collect',service:oldService,request_id:id})&&
           protectedFile(receiptPath(id))){
          const old=adapter.readReceipt(id),oldD=serviceDescriptor(oldService);
          const recovered=await reconcileInterruptedCollection(old,{
            authorized:()=>authorized(oldD,oldService,false,true),idle:()=>collectionProcessesGone(null),
            inspect:()=>inspect(oldService),releaseValid:rev=>releaseValid(rev,oldD),canonicalValid:()=>canonicalRuntimeValid(oldD),readConfig:()=>fs.readFileSync(oldD.drop,'utf8'),
            failureStateKnown:(state,rev)=>{
              try{return fs.realpathSync('/proc/'+state.MainPID+'/cwd')===cwd(rev,oldD)&&
                runtimeHardened(fs.readFileSync('/proc/'+state.MainPID+'/status','utf8'),uid);}
              catch{return false;}
            },
            observe:async hash=>{
              const outcome=await runCollectionWorker(lock,id,oldService,{onReady:()=>{},onIntent:()=>{throw Error('observation_requested_effect');}},hash);
              return outcome.gone&&outcome.terminated&&outcome.code===0?outcome.result:null;
            },
            saveReceipt:adapter.saveReceipt,unlock:adapter.unlock
          });
          // One bounded operation per request: recovery is not followed by
          // an additional 125-second worker or restart on the same socket.
          if(recovered)return r.request_id===id?{...adapter.readReceipt(id),duplicate:true}:
            {ok:false,executed:false,state:'deferred_busy',error:'previous_collection_reconciled_retry'};
        }
      }
    }catch{/* Unknown state remains locked; never replace it. */}
  }
  return collection?executeReleaseCollection(r,adapter):restart?executeServiceRestart(r,adapter):executeServiceDeploy(r,adapter);
}

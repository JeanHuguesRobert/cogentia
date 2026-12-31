/** Protected broker-only derivation of a single-use effect grant from the standing JHN mandate. */
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {canonical} from './principal-effect-issuer.mjs';
import {isProtectedFile} from './root-principal-effect-issue.mjs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {evaluateMandate,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {STANDING_MANDATE_REF,STANDING_ADMIN_PROFILE} from '../lib/john-standing-host-policy.js';
import {createHash} from 'node:crypto';

const sha=s=> 'sha256:'+createHash('sha256').update(s).digest('hex');
const deny=error=>({ok:false,error,grants_authority:false});
const MANDATE=STANDING_MANDATE_REF;
const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const GRANTS='/var/lib/cogentia-super/authorizations.json';

function effectPayload({command,timeout_ms=120000}){
 return {capability:'host.process.run',target:'node:fracta2',command,args:[],timeout_ms,execution_mode:'super',provider:'unix-process'};
}
function effectHash(effect){
 return sha(canonical(effect));
}
export function composeMandateDerivedGrant({mandate_version,reservation_id,payload_hash,authorization_id='sea_'+randomUUID(),recovery_ref,now=new Date(),expires_at=null}={}){
 if(!/^v[1-9]\d*$/.test(mandate_version||'')||Number(mandate_version.slice(1))<8||
    !reservation_id||!/^sha256:[a-f0-9]{64}$/.test(payload_hash||'')||
    typeof recovery_ref!=='string'||recovery_ref.trim().length<8)
   return deny('derived_grant_input_invalid');
 const expiry=expires_at??new Date(+new Date(now)+5*60000).toISOString();
 if(Date.parse(expiry)<=+new Date(now)||Date.parse(expiry)-+new Date(now)>600000)return deny('grant_expiration_invalid');
 return {ok:true,grant:{
   kind:'cogentia.side_effect_authorization/v1',authorization_id,
   principal:'principal:jhn',actor:'agent:jhn',mandate_ref:MANDATE,mandate_version,
   budget_reservation_id:reservation_id,authority_origin:'verified_mission',status:'granted',
   action_class:'host.process.run',target:{node:'node:fracta2',path:null},payload_hash,
   single_use:true,consumed_at:null,granted_at:new Date(+new Date(now)).toISOString(),expires_at:expiry,
   provenance:{kind:'mandate-derived-standing-administration',derived_from_mandate:MANDATE,
     recovery_ref,payload_hash,root_policy:'no_per_act_human_signature_within_scope'}
 }};
}

function writeGrant({file=GRANTS,grant}){
 if(!isProtectedFile(file,{mode:'private'}))throw Error('root_grant_store_unavailable');
 const original=fs.readFileSync(file);
 const state=JSON.parse(original.toString('utf8'));
 if(!state||typeof state.grants!=='object'||Array.isArray(state.grants))throw Error('grant_store_invalid');
 const nowMs=Date.now();
 if(Object.values(state.grants).some(g=>{
   const sameReservation=g.budget_reservation_id===grant.budget_reservation_id;
   const sameEffect=g.provenance?.derived_from_mandate===grant.mandate_ref && g.provenance?.payload_hash===grant.payload_hash;
   const active=g.status==='granted'&&!g.consumed_at&&(!g.expires_at||Date.parse(g.expires_at)>nowMs);
   return sameReservation || (sameEffect&&active);
 }))
   throw Error('grant_already_issued');
 state.grants[grant.authorization_id]=grant;
 const tmp=file+'.'+process.pid+'.'+randomUUID()+'.tmp';
 try{
  const fd=fs.openSync(tmp,'wx',0o600);
  try{fs.writeFileSync(fd,JSON.stringify(state,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  if(!fs.readFileSync(file).equals(original))throw Error('grant_store_changed_concurrently');
  fs.renameSync(tmp,file);
  const d=fs.openSync(file.slice(0,file.lastIndexOf('/')),'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}
 }finally{try{fs.unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}

export function reserveProposedSuperEffect({store,command,recovery_ref,now=new Date(),grantsPath=GRANTS,timeout_ms=120000}={}){
 if(!store?.listTopic||!store?.append||typeof command!=='string'||!command.trim()||
    Buffer.byteLength(command)>32768||typeof recovery_ref!=='string'||recovery_ref.trim().length<8||
    !Number.isSafeInteger(timeout_ms)||timeout_ms<1||timeout_ms>120000)return deny('proposal_input_invalid');
 const mandate=resolveMandate(store,MANDATE);
 const grant=evaluateMandate(store,{mandate_ref:MANDATE,expected_principal_ref:'principal:jhn',
   expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:now});
 if(!grant.granted||!mandate)return deny(grant.error||'standing_mandate_denied');
 const operation={...STANDING_ADMIN_PROFILE,capability:'host.process.run',target:'node:fracta2',
   provider:'unix-process',execution_mode:'super'};
 const request={...operation,mandate_version:mandate.version,command};
 const signedOperation=Array.isArray(mandate.scope?.standing_operations)&&mandate.scope.standing_operations.some(item=>
    item?.profile===STANDING_ADMIN_PROFILE.profile&&
    item?.capability==='host.process.run'&&
    item?.target==='node:fracta2'&&
    item?.provider==='unix-process'&&
    item?.execution_mode==='super');
 if(Number(mandate.version.slice(1))<8 || !signedOperation)
   return deny('administrative_scope_not_ratified');
 const budget_id='budget:'+MANDATE;
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const request_id=randomUUID();
 const effect={...effectPayload({command,timeout_ms}),payload_hash:''};
 effect.payload_hash=effectHash({...effectPayload({command,timeout_ms})});
 const reserved=ledger.reserve({idempotency_key:'standing-super:'+request_id,
   expected_version:ledger.snapshot().version,demand:{max_steps:1},forecasts:[{kind:'effect_intent',request_id}]});
 if(!reserved.ok||reserved.duplicate)return deny(reserved.error||'reservation_conflict');
 const derivedResult=composeMandateDerivedGrant({mandate_version:grant.mandate_version,
   reservation_id:reserved.reservation.reservation_id,payload_hash:effect.payload_hash,recovery_ref,now});
 if(!derivedResult.ok){
  try{ledger.release({reservation_id:reserved.reservation.reservation_id,expected_version:ledger.snapshot().version,
    idempotency_key:'release-invalid-grant:'+reserved.reservation.reservation_id});}catch{}
  return derivedResult;
 }
 const derived=derivedResult.grant;
 try{writeGrant({file:grantsPath,grant:derived});}
 catch(e){
  try{ledger.release({reservation_id:reserved.reservation.reservation_id,expected_version:ledger.snapshot().version,
    idempotency_key:'release-failed-grant:'+reserved.reservation.reservation_id});}catch{}
  return deny(e?.message||'root_grant_write_failed');
 }
 return {ok:true,phase:'ROOT_GRANT_ISSUED_NOT_EXECUTED',request_id,authorization_id:derived.authorization_id,
   reservation_id:reserved.reservation.reservation_id,mandate_ref:MANDATE,
   mandate_version:grant.mandate_version,payload_hash:effect.payload_hash,
   grant:derived,recovery_ref,grants_authority:true,signature_required:false};
}

export function prepareRootSuper({command,recovery_ref,now=new Date()}={}){
 if(process.geteuid?.()!==0)return deny('root_required');
 if(!isProtectedFile(fileURLToPath(import.meta.url)))return deny('root_authority_unavailable');
 try{
  const s=fs.lstatSync(DB);
  if(!s.isFile()||s.isSymbolicLink()||(s.mode&0o077)!==0)return deny('canonical_authority_store_unavailable');
 }catch{return deny('canonical_authority_store_unavailable');}
 let store;
 try{store=createSqliteCopEventStore(DB);return reserveProposedSuperEffect({store,command,recovery_ref,now});}
 catch(e){return deny('root_reservation_failed:'+String(e?.message||e).replace(/[^a-zA-Z0-9_.:-]/g,'_').slice(0,160));}
 finally{try{store?.close();}catch{}}
}

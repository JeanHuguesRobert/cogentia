/** Protected broker-only preparation of one privileged act under the standing JHN mandate.
 * The Mandat is the authority. The COP reservation is the execution state.
 * No per-act Grant, token or second authority is created here.
 */
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const canonical=value=>value===null?'null':typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
import {isProtectedFile} from './root-principal-effect-issue.mjs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {evaluateMandate,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {STANDING_MANDATE_REF,STANDING_ADMIN_PROFILE} from '../lib/john-standing-host-policy.js';

const sha=s=>'sha256:'+createHash('sha256').update(s).digest('hex');
const deny=error=>({ok:false,error});
const MANDATE=STANDING_MANDATE_REF;
const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';

function effectPayload({command,timeout_ms=120000}){
  return {capability:'host.process.run',target:'node:fracta2',command,args:[],timeout_ms,execution_mode:'super',provider:'unix-process'};
}
function effectHash(effect){ return sha(canonical(effect)); }

export function reserveProposedSuperEffect({store,command,recovery_ref,now=new Date(),timeout_ms=120000}={}){
  if(!store?.listTopic||!store?.append||typeof command!=='string'||!command.trim()||
     Buffer.byteLength(command)>32768||typeof recovery_ref!=='string'||recovery_ref.trim().length<8||
     !Number.isSafeInteger(timeout_ms)||timeout_ms<1||timeout_ms>120000)
    return deny('proposal_input_invalid');

  const mandate=resolveMandate(store,MANDATE);
  const assessment=evaluateMandate(store,{
    mandate_ref:MANDATE,expected_principal_ref:'principal:jhn',
    expected_actor_ref:'agent:jhn',capability:'host.process.run',at_time:now
  });
  if(!assessment.granted||!mandate)return deny(assessment.error||'standing_mandate_denied');

  const operation={...STANDING_ADMIN_PROFILE,capability:'host.process.run',
    target:'node:fracta2',provider:'unix-process',execution_mode:'super'};
  const signedOperation=Array.isArray(mandate.scope?.standing_operations)&&
    mandate.scope.standing_operations.some(item=>
      item?.profile===STANDING_ADMIN_PROFILE.profile&&
      item?.capability===operation.capability&&
      item?.target===operation.target&&
      item?.provider===operation.provider&&
      item?.execution_mode===operation.execution_mode);
  if(Number(String(mandate.version||'v0').replace(/^v/,''))<8||!signedOperation)
    return deny('administrative_scope_not_ratified');

  const payload=effectPayload({command,timeout_ms});
  const payload_hash=effectHash(payload);
  const budget_id='budget:'+MANDATE;
  const ledger=createEventSourcedExecutionBudgetLedger({
    store,budget_id,require_authority_grant:true
  });
  const idempotency_key='standing-super:'+recovery_ref+':'+payload_hash;
  const reserved=ledger.reserve({
    idempotency_key,
    expected_version:ledger.snapshot().version,
    demand:{max_steps:1},
    forecasts:[{kind:'effect_intent',payload_hash,timeout_ms,target:operation.target,provider:operation.provider,mandate_ref:MANDATE,mandate_version:mandate.version,principal_ref:'principal:jhn',actor_ref:'agent:jhn'}]
  });
  if(!reserved.ok)return deny(reserved.error||'reservation_conflict');
  return {
    ok:true,
    phase:'EXECUTION_ADMITTED_BY_MANDATE',
    duplicate:!!reserved.duplicate,
    reservation_id:reserved.reservation.reservation_id,
    mandate_ref:MANDATE,
    mandate_version:mandate.version,
    principal_ref:'principal:jhn',
    actor_ref:'agent:jhn',
    target:operation.target,
    provider:operation.provider,
    execution_mode:'super',
    command,
    timeout_ms,
    payload_hash,
    recovery_ref,
  };
}

export function prepareRootSuper({command,recovery_ref,now=new Date(),timeout_ms=120000}={}){
  if(process.geteuid?.()!==0)return deny('root_required');
  if(!isProtectedFile(fileURLToPath(import.meta.url)))return deny('root_authority_unavailable');
  try{
    const s=fs.lstatSync(DB);
    if(!s.isFile()||s.isSymbolicLink()||(s.mode&0o077)!==0)
      return deny('canonical_authority_store_unavailable');
  }catch{return deny('canonical_authority_store_unavailable');}
  let store;
  try{
    store=createSqliteCopEventStore(DB);
    return reserveProposedSuperEffect({store,command,recovery_ref,now,timeout_ms});
  }catch(e){
    return deny('root_reservation_failed:'+String(e?.message||e).replace(/[^a-zA-Z0-9_.:-]/g,'_').slice(0,160));
  }finally{try{store?.close()}catch{}}
}

/** Protected receipt projection and canonical COP accounting for completed acts.
 * The broker attests a prior outcome; the existing accounting owner settles it.
 * Historical grants are evidence only, never admission or replay authority.
 */
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {STANDING_MANDATE_REF} from '../lib/john-standing-host-policy.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {isProtectedFile} from './root-protected-file.mjs';

const COP='/var/lib/cogentia/cop/john-root-v1.sqlite';
const AUDIT='/var/lib/cogentia-super/audit.jsonl';
const deny=error=>({ok:false,error});
const SHA=/^sha256:[a-f0-9]{64}$/;

export function parseAuditEntries(text,reservation_id){
 return text.split('\n').filter(Boolean).map(line=>JSON.parse(line))
   .filter(e=>reservation_id===undefined||e.reservation_id===reservation_id);
}
function loadAudit(reservation_id){
 return parseAuditEntries(fs.readFileSync(AUDIT,'utf8'),reservation_id);
}

const RES=/^reservation:budget:mandate:jhn:john-root:standing-super:[a-zA-Z0-9._:-]+$/;
const LEGACY=/^sea_[0-9a-f-]{36}$/;
const validOutcome=r=>r&&SHA.test(r.payload_hash||'')&&typeof r.ok==='boolean'&&
 typeof r.timeout==='boolean'&&(Number.isInteger(r.exit_code)||r.exit_code===null)&&
 (!r.ok||(!r.timeout&&r.exit_code===0))&&Number.isFinite(Date.parse(r.at));

// The protected executor attests observations, not the state of the accounts.
// A historical consumed grant is only evidence linking a legacy reservation
// to the actual audit result. It cannot authorize or replay anything here.
export function projectAccountingReceipt({reservation_id,authorization_id,grant,logEntries=[]}={}){
 const legacy=authorization_id!==undefined;
 if(legacy){
  if(!LEGACY.test(authorization_id)||grant?.authorization_id!==authorization_id||
     !['principal','verified_mission'].includes(grant.authority_origin)||grant.single_use!==true||
     grant.action_class!=='host.process.run'||grant.mandate_ref!==STANDING_MANDATE_REF||
     grant.principal!=='principal:jhn'||grant.actor!=='agent:jhn'||grant.target?.node!=='node:fracta2'||
     !/^v[1-9]\d*$/.test(grant.mandate_version||'')||!SHA.test(grant.payload_hash||'')||
     !Number.isFinite(Date.parse(grant.consumed_at))||!RES.test(grant.budget_reservation_id||'')||
     (reservation_id&&reservation_id!==grant.budget_reservation_id))return deny('historical_receipt_binding_unverified');
  reservation_id=grant.budget_reservation_id;
 }
 if(!RES.test(reservation_id||''))return deny('reservation_id_invalid');
 const entries=logEntries.filter(e=>legacy?e.authorization_id===authorization_id:e.reservation_id===reservation_id);
 const outcomes=entries.filter(e=>e.event==='effect_result');
 if(outcomes.length!==1||!validOutcome(outcomes[0]))return deny('unambiguous_root_receipt_required');
 const observed=outcomes[0];
 if(legacy){
  const reserves=entries.filter(e=>e.event==='cop_reserve');
  if(reserves.length!==1||reserves[0].payload_hash!==grant.payload_hash||observed.payload_hash!==grant.payload_hash||
     !Number.isFinite(Date.parse(reserves[0].at))||Date.parse(reserves[0].at)<Date.parse(grant.consumed_at)||
     Date.parse(observed.at)<Date.parse(reserves[0].at))return deny('historical_receipt_order_or_hash_invalid');
 }
 const receipt={reservation_id,payload_hash:observed.payload_hash,ok:observed.ok,exit_code:observed.exit_code,
  timeout:observed.timeout,at:observed.at,...(legacy?{historical_authorization_id:authorization_id,
  mandate_version:grant.mandate_version,consumed_at:grant.consumed_at,
  claim_event_id:grant.provenance?.cop_claim_event_id??null,
  historical_kind:grant.provenance?.kind??null}: {})};
 return {ok:true,phase:'ROOT_RECEIPT_OBSERVED',accounting_complete:false,receipt};
}

// Consume a trusted executor observation in the *existing* COP accounting
// store. No new reservation, authorization, claim or execution is performed.
export function settleAccountingReceipt({store,receipt}={}){
 if(!store?.listTopic||!store?.append||!RES.test(receipt?.reservation_id||'')||!validOutcome(receipt))return deny('receipt_required');
 const reservation_id=receipt.reservation_id,budget_id='budget:'+STANDING_MANDATE_REF;
 const events=store.listTopic('execution-budget:'+budget_id);
 const reservations=events.filter(e=>e.event_type==='ExecutionBudgetReservation'&&e.payload?.reservation?.reservation_id===reservation_id);
 if(reservations.length!==1)return deny('canonical_reservation_missing');
 const reservation=reservations[0].payload.reservation;
 const forecasts=reservation.forecasts?.filter(f=>f?.kind==='effect_intent')||[];
 if(forecasts.length!==1||reservation.demand?.max_steps!==1)return deny('reservation_payload_invalid');
 const forecast=forecasts[0],claims=store.listTopic('privileged-issuer:'+reservation_id);
 let claim_event_id=null;
 if(SHA.test(forecast.payload_hash||'')){
  const claim=claims[0]?.payload;
  if(forecast.payload_hash!==receipt.payload_hash||claims.length!==1||claims[0].event_type!=='PrivilegedEffectClaim'||
     claim.effect_hash!==forecast.payload_hash||claim.budget_reservation_id!==reservation_id||
     claim.mandate_ref!==STANDING_MANDATE_REF||claim.verification!=='verified_standing_mandate'||
     (receipt.claim_event_id&&receipt.claim_event_id!==claims[0].event_id))return deny('canonical_effect_claim_invalid');
  claim_event_id=claims[0].event_id;
 }else{
  // The installed pre-migration prepare wrote only request_id, not a claim.
  // The protected consumed grant and matching audit entries are the original
  // evidence. Do not invent a retroactive claim or overwrite the forecast.
  if(!LEGACY.test(receipt.historical_authorization_id||'')||receipt.historical_kind!=='mandate-derived-standing-administration'||
     receipt.claim_event_id!==null||claims.length!==0||typeof forecast.request_id!=='string'||
     reservation_id!=='reservation:'+budget_id+':standing-super:'+forecast.request_id||
     reservation.idempotency_key!=='standing-super:'+forecast.request_id)return deny('historical_reservation_binding_invalid');
 }
 const evidence={issuer:'root_broker',reservation_id,payload_hash:receipt.payload_hash,result_observed_at:receipt.at,
  ok:receipt.ok,exit_code:receipt.exit_code,timeout:receipt.timeout,claim_event_id,
  ...(receipt.historical_authorization_id?{historical_authorization_id:receipt.historical_authorization_id,
    mandate_version:receipt.mandate_version,consumed_at:receipt.consumed_at}: {})};
 const prior=events.filter(e=>e.event_type==='ExecutionBudgetSettlement'&&e.payload?.reservation_id===reservation_id);
 if(prior.length>1||prior.length===1&&(prior[0].payload.usage?.max_steps!==1||hashPayload(prior[0].payload.evidence??null)!==hashPayload(evidence)))
  return deny('settlement_evidence_conflict');
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const result=ledger.settle({reservation_id,expected_version:ledger.snapshot().version,usage:{max_steps:1},
  idempotency_key:'root_receipt:'+reservation_id,evidence});
 if(!result.ok)return deny(result.error||'cop_settlement_failed');
 return {ok:true,phase:'COP_EFFECT_SETTLED',reservation_id,duplicate:!!result.duplicate,executed_ok:receipt.ok,
  accounting_complete:true,receipt_ref:'cop:node:fracta2:super:'+reservation_id+':'+hashPayload(evidence)};
}
export function reconcileCompletedEffect({store,reservation_id,logEntries}={}){
 const projected=projectAccountingReceipt({reservation_id,logEntries});
 return projected.ok?settleAccountingReceipt({store,receipt:projected.receipt}):projected;
}

// Existing broker reconcile operation now exports only a scoped observation.
// It never opens the agent-owned accounting DB as root. The historic grant
// file, if still present, is read only for already consumed historical acts.
export function reconcileRootEffect({reservation_id,authorization_id}={}){
 if(process.geteuid?.()!==0)return deny('root_required');
 if(!isProtectedFile(fileURLToPath(import.meta.url))||!isProtectedFile(AUDIT,{mode:'private'}))
  return deny('root_owned_receipts_required');
 if(authorization_id!==undefined&&!LEGACY.test(authorization_id)||
    reservation_id!==undefined&&!RES.test(reservation_id)||(!authorization_id&&!reservation_id))return deny('reservation_id_invalid');
 try{
  const entries=parseAuditEntries(fs.readFileSync(AUDIT,'utf8'));
  if(!authorization_id&&entries.some(e=>e.reservation_id===reservation_id&&e.event==='effect_result'))
   return projectAccountingReceipt({reservation_id,logEntries:entries});
  const historical='/var/lib/cogentia-super/authorizations.json';
  if(!isProtectedFile(historical,{mode:'private'}))return deny('historical_receipts_unavailable');
  const grants=Object.values(JSON.parse(fs.readFileSync(historical,'utf8')).grants||{});
  const matches=grants.filter(g=>authorization_id?g.authorization_id===authorization_id:g.budget_reservation_id===reservation_id);
  if(matches.length!==1)return deny('historical_receipt_binding_unverified');
  return projectAccountingReceipt({reservation_id,authorization_id:matches[0].authorization_id,grant:matches[0],logEntries:entries});
 }catch{return deny('trusted_reconciliation_unavailable');}
}

export function projectCompletedPacketEffect({store,reservation_id,logEntries}={}){
 if(!store?.listTopic||typeof reservation_id!=='string')return deny('reservation_required');
 const topic='execution-budget:'+'budget:'+STANDING_MANDATE_REF;
 const event=store.listTopic(topic).find(e=>e.event_type==='ExecutionBudgetReservation' &&
   e.payload?.reservation?.reservation_id===reservation_id);
 const claims=store.listTopic('privileged-issuer:'+reservation_id);
 const outcome=(logEntries||[]).filter(e=>e.event==='effect_result'&&e.reservation_id===reservation_id);
 const forecast=event?.payload?.reservation?.forecasts?.find(f=>f?.kind==='effect_intent');
 if(!event||claims.length!==1||!forecast||outcome.length!==1||!SHA.test(forecast.payload_hash||''))
   return deny('protected_effect_receipt_unverified');
 const receipt={schema:'cogentia.super.receipt/v3',reservation_id,mandate_ref:STANDING_MANDATE_REF,
   budget_id:'budget:'+STANDING_MANDATE_REF,payload_hash:forecast.payload_hash,claim_event_id:claims[0].event_id,
   attempted:true,ok:outcome[0].ok,exit_code:outcome[0].exit_code,timeout:outcome[0].timeout,observed_at:outcome[0].at};
 receipt.receipt_ref='cop:node:fracta2:super:'+reservation_id+':'+hashPayload(receipt);
 return {ok:true,verified:true,receipt,observation:null,observation_error:null,};
}

export function readRootPacketEffectReceipt({reservation_id}={}){
 if(process.geteuid?.()!==0)return deny('root_required');
 if(!isProtectedFile(fileURLToPath(import.meta.url))||
    !isProtectedFile(COP,{mode:'private'})||!isProtectedFile(AUDIT,{mode:'private'}))
   return deny('root_owned_receipts_required');
 let store;
 try{store=createSqliteCopEventStore(COP);return projectCompletedPacketEffect({store,reservation_id,logEntries:loadAudit(reservation_id)});}
 catch{return deny('trusted_packet_receipt_unavailable')}
 finally{try{store?.close()}catch{}}
}
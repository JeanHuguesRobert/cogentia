/** Root-only COP settlement for a completed privileged act.
 * The Mandat supplied authority; the COP reservation and claim bind execution.
 * No side-effect Grant or parallel authorization store exists here.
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
   .filter(e=>e.reservation_id===reservation_id);
}
function loadAudit(reservation_id){
 return parseAuditEntries(fs.readFileSync(AUDIT,'utf8'),reservation_id);
}

export function reconcileCompletedEffect({store,reservation_id,logEntries}={}){
 if(!store?.listTopic||!store?.append||typeof reservation_id!=='string'||!reservation_id)return deny('reservation_required');
 const budgetTopic='execution-budget:'+'budget:'+STANDING_MANDATE_REF;
 const events=store.listTopic(budgetTopic);
 const reservationEvent=events.find(e=>e.event_type==='ExecutionBudgetReservation' &&
   e.payload?.reservation?.reservation_id===reservation_id);
 if(!reservationEvent)return deny('canonical_reservation_missing');
 const reservation=reservationEvent.payload.reservation;
 const forecast=reservation.forecasts?.find(f=>f?.kind==='effect_intent');
 if(!SHA.test(forecast?.payload_hash||''))return deny('reservation_payload_invalid');
 const claims=store.listTopic('privileged-issuer:'+reservation_id);
 if(claims.length!==1||claims[0].event_type!=='PrivilegedEffectClaim')return deny('canonical_effect_claim_missing');
 const claim=claims[0].payload||{};
 if(claim.effect_hash!==forecast.payload_hash||claim.budget_reservation_id!==reservation_id||
    claim.mandate_ref!==STANDING_MANDATE_REF||claim.verification!=='verified_standing_mandate')
   return deny('canonical_effect_claim_invalid');
 const outcome=(logEntries||[]).filter(e=>e.event==='effect_result'&&
   e.reservation_id===reservation_id&&e.payload_hash===forecast.payload_hash);
 if(outcome.length!==1)return deny('unambiguous_root_receipt_required');
 const observed=outcome[0];
 if(!Number.isFinite(Date.parse(observed.at)))return deny('receipt_time_invalid');
 const budget_id='budget:'+STANDING_MANDATE_REF;
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const result=ledger.settle({
   reservation_id,expected_version:ledger.snapshot().version,usage:{max_steps:1},
   idempotency_key:'root_receipt:'+reservation_id,
   evidence:{issuer:'root_broker',reservation_id,payload_hash:forecast.payload_hash,
     result_observed_at:observed.at,ok:observed.ok,exit_code:observed.exit_code,timeout:observed.timeout,
     claim_event_id:claims[0].event_id}
 });
 if(!result.ok)return {...deny(result.error||'cop_settlement_failed'),budget_snapshot:result.snapshot||null};
 return {ok:true,phase:'COP_EFFECT_SETTLED',reservation_id,duplicate:!!result.duplicate,
   executed_ok:observed.ok,
   receipt_ref:'cop:node:fracta2:super:'+reservation_id+':'+hashPayload({
     reservation_id,payload_hash:forecast.payload_hash,claim_event_id:claims[0].event_id,observed_at:observed.at
   })
 };
}

export function reconcileRootEffect({reservation_id}={}){
 if(process.geteuid?.()!==0)return deny('root_required');
 if(!isProtectedFile(fileURLToPath(import.meta.url))||
    !isProtectedFile(COP,{mode:'private'})||!isProtectedFile(AUDIT,{mode:'private'}))
   return deny('root_owned_receipts_required');
 if(typeof reservation_id!=='string'||!/^reservation:budget:mandate:jhn:john-root:standing-super:/.test(reservation_id))
   return deny('reservation_id_invalid');
 let store;
 try{
   store=createSqliteCopEventStore(COP);
   return reconcileCompletedEffect({store,reservation_id,logEntries:loadAudit(reservation_id)});
 }catch{return deny('trusted_reconciliation_unavailable')}
 finally{try{store?.close()}catch{}}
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
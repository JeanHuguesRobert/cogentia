/**
 * Canonical, mandate-scoped ChatGPT turn execution, reusing the existing
 * independently signed John root, versioned COP scope and execution ledger.
 * This is NOT authorized by a model tool claim or by a browser session.
 */
import {readFileSync} from 'node:fs';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {sshFingerprint} from './john-sshsig-approval.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {validateChatgptTurnRequest,OWNED_TAB_REF} from './browser-chatgpt-turn.js';
import {buildCpsJohnBrowserRequest} from './chatgpt-cps-john-dispatch.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
const REF='mandate:jhn:john-root';
const KEY_FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const refuse=error=>({ok:false,executed:false,error});
const BUDGET='budget:'+REF;
const PROFILE='cop.john-browser-turn-terminal/v1';
const key=id=>'john:browser-turn:'+id+':terminal';
const topic=id=>'john-browser-turn:'+id;
const reservationId=id=>'reservation:'+BUDGET+':chatgpt-turn:'+id;
const settlementKey=id=>'execution-budget:settle:'+BUDGET+':settle:'+reservationId(id);
const validId=id=>typeof id==='string'&&/^[-\w:.]{1,120}$/.test(id);
function caller(auth){return isResolvedCallerAuth(auth)&&auth.auth==='jhn'&&auth.allowMutate===true&&auth.actor==='agent:jhn'&&auth.principal_ref==='principal:jhn'&&auth.mandate_ref==='mandate:chatgpt-corpus-coding';}
// Retain only the non-extractive protocol fields needed by the CPS sender.
// Never retain a prompt, model Output, URL, DOM, or general harness trace here.
function projectTerminalObservation(action,complete){
 if(!['ensure_tab','status','submit','send_draft','clear_owned_draft','close_owned_tab'].includes(action))return null;
 let v;try{v=JSON.parse(complete?.data?.result?.text||'null');}catch{return null;}
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const result={};
 if(Number.isSafeInteger(v.tab_id)&&v.tab_id>0)result.tab_id=v.tab_id;
 for(const field of ['created','reused','editor_ready_observed','stable_composer','composer_present','composer_blank','generating','submitted','cleared','originally_matched','closed'])
   if(typeof v[field]==='boolean')result[field]=v[field];
 if(v.delivery_state==='ui_click_dispatched_not_model_result')result.delivery_state=v.delivery_state;
 if(action==='ensure_tab'&&!result.tab_id)return null;
 if(action==='ensure_tab'&&v.created===true&&v.reused===false&&OWNED_TAB_REF.test(v.ownership_ref??''))
   result.ownership_ref=v.ownership_ref;
 if(action==='close_owned_tab'&&(!result.tab_id||result.closed!==true))return null;
 if(action==='status'&&['stable_composer','composer_blank','generating'].some(k=>typeof result[k]!=='boolean'))return null;
 if(['submit','send_draft'].includes(action)&&(result.submitted!==true||!result.delivery_state))return null;
 if(action==='clear_owned_draft'&&typeof result.cleared!=='boolean')return null;
 return result;
}
function terminalFailureCode(events){
 const failed=events?.find(x=>x.type==='john.run.failed');
 const raw=failed?.data?.data?.handler_error?.code||failed?.data?.data?.code||null;
 return typeof raw==='string'&&/^(?:[a-z][a-z0-9_]{1,79}|-32[0-6][0-9]{2}|-32700)$/.test(raw)?raw:null;
}
/** Host-only read. An exact authenticated request can recover its existing
 * terminal receipt without dispatching anything or reserving a Step.
 * A missing historical receipt never authorizes replay. */
export function inspectJohnCanonicalChatgptTurnReceipt({store,auth,request}={}){
 const id=request?.request_id;
 if(!caller(auth)||!validId(id)||request?.capability!=='browser.chatgpt.turn'||store?.kind!=='sqlite')return refuse('receipt_identity_unverified');
 const e=store.eventByIdempotency(key(id));
 if(!e)return {ok:false,executed:false,status:'receipt_not_available'};
 const p=e.payload,settlement=store.eventByIdempotency(settlementKey(id));
 const reservation=store.eventByIdempotency('execution-budget:reserve:'+BUDGET+':chatgpt-turn:'+id);
 if(e.topic?.id!==topic(id)||p?.profile!==PROFILE||p.request_id!==id||p.request_hash!==hashPayload(request)||
   p.actor_ref!==auth.actor||p.principal_ref!==auth.principal_ref||p.mandate_ref!==REF||p.action!==request.input?.arguments?.action||
   p.reservation_id!==reservationId(id)||!['completed','failed','unconfirmed'].includes(p.status)||
   !Number.isSafeInteger(p.settled_steps)||p.settled_steps<0||
   reservation?.event_type!=='ExecutionBudgetReservation'||reservation.topic?.id!=='execution-budget:'+BUDGET||
   reservation.payload?.reservation?.reservation_id!==p.reservation_id||
   !Number.isSafeInteger(reservation.payload?.reservation?.demand?.max_steps)||p.settled_steps>reservation.payload.reservation.demand.max_steps||
   settlement?.event_type!=='ExecutionBudgetSettlement'||settlement.topic?.id!=='execution-budget:'+BUDGET||
   settlement.payload?.reservation_id!==p.reservation_id||settlement.payload?.usage?.max_steps!==p.settled_steps||
   settlement.payload?.evidence?.receipt_ref!==key(id)||settlement.payload?.evidence?.request_hash!==p.request_hash||
   store.auditTopicCommitment(topic(id))?.ok!==true||store.auditTopicCommitment('execution-budget:'+BUDGET)?.ok!==true)
   return refuse('terminal_receipt_unverified');
 return {ok:true,verified:true,receipt_ref:'cop:event:'+e.event_id,status:p.status,action:p.action,
   observation:p.observation,settled_steps:p.settled_steps,failure_code:p.failure_code,mandate_version:p.mandate_version};
}


export async function executeJohnCanonicalChatgptTurn({
 store,authorizedKeysPath,auth,request,run,verifyIssuer:providedVerifier,maxElapsedMs=30000,
}={}){
 const b=request?.execution_budget;
 if(!request||!caller(auth)||request.capability!=='browser.chatgpt.turn'||
   request.exposure!=='bounded'||request.handler?.kind!=='governed_reasoner'||
   request.handler.allowed_capabilities?.length!==1||
   request.handler.allowed_capabilities[0]!=='browser.chatgpt.turn'||
   !Number.isInteger(b?.max_steps)||b.max_steps<1||b.max_steps>4||
   b.max_tool_calls!==1||(b.max_external_effects||0)!==0||
   b.max_internal_effects!==1||(b.max_subagents||0)!==0||
   ![30000,120000].includes(maxElapsedMs)||!Number.isInteger(b.max_elapsed_ms)||b.max_elapsed_ms<1||b.max_elapsed_ms>maxElapsedMs||
   typeof run!=='function'||!/^[-\w:.]{1,120}$/.test(request.request_id||''))
   return refuse('canonical_chatgpt_envelope_invalid');
 const args=request.input?.arguments;
 const v=validateChatgptTurnRequest(args);
 if(!v.ok)return refuse(v.error);
 let verifyIssuer=providedVerifier;
 if(!verifyIssuer){
   let key;
   try{key=readFileSync(authorizedKeysPath,'utf8').split('\n').find(x=>{
     try{return sshFingerprint(x)===KEY_FP;}catch{return false}
   });}catch{return refuse('trusted_issuer_key_unavailable')}
   if(!key)return refuse('trusted_issuer_key_unavailable');
   verifyIssuer=createOfflineJohnIssuerVerifier({trustedSshPublicKey:key,expectedSshFingerprint:KEY_FP});
 }
 const current=resolveMandate(store,REF);
 if(!current?.version)return refuse('canonical_chatgpt_mandate_missing');
 const policy=current.scope?.chatgpt_turn_policy;
 if(policy?.origin!=='https://chatgpt.com'||
   policy.browser_instance_id!=='fracta2-hosted'||
   !Array.isArray(policy.operations)||
   !policy.operations.includes(args.action==='observe'?'observe_result':
     args.action==='close_owned_tab'?'close_owned_tab':'submit_prompt')||
   policy.require_cop_result_receipt!==true)
   return refuse('canonical_chatgpt_policy_not_signed');
 const ledger=createEventSourcedExecutionBudgetLedger({
   store,budget_id:'budget:'+REF,require_authority_grant:true});
 const admission=assessJohnCopAuthority({
   store,auth,mandate_ref:REF,version_pin:current.version,
   capability:'browser.chatgpt.turn',ledger,verifyIssuer,
   transport_mandate_label:'mandate:chatgpt-corpus-coding'});
 if(!admission.preflight_ok)return refuse(admission.error||'chatgpt_authority_denied');
 if(args.ownership_ref){
   const continuation=args.expected_continuation_id;
   const source=buildCpsJohnBrowserRequest('ensure_tab',continuation,{action:'ensure_tab',fresh_only:true});
   const expected=buildCpsJohnBrowserRequest(args.action,continuation,args);
   if(request.request_id!==expected.request_id)
     return refuse('chatgpt_owned_request_identity_invalid');
   const created=inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:source});
   if(created?.verified!==true||created.status!=='completed'||
      created.observation?.created!==true||created.observation.reused!==false||
      created.observation.tab_id!==args.tab_id||created.observation.ownership_ref!==args.ownership_ref)
     return refuse('chatgpt_owned_creation_receipt_required');
 }

 const requestHash=hashPayload(request);
 const reserve=ledger.reserve({idempotency_key:'chatgpt-turn:'+request.request_id,
   expected_version:ledger.snapshot().version,demand:{max_steps:b.max_steps}});
 if(!reserve.ok||reserve.duplicate)return refuse(reserve.error||'chatgpt_duplicate_request');
 let events,error;
 try{events=await run()}catch(e){error=e}
 const accounting=Array.isArray(events)?events.find(x=>x.type==='john.accounting.settled')?.data:null;
 const observed=Number.isInteger(accounting?.observed_steps)&&accounting.observed_steps>=0
   ?Math.min(accounting.observed_steps,b.max_steps):b.max_steps;
 const complete=Array.isArray(events)?events.find(x=>x.type==='john.run.completed'):null;
 const failed=Array.isArray(events)?events.find(x=>x.type==='john.run.failed'):null;
 const terminalStatus=error||!accounting?'unconfirmed':complete?'completed':failed?'failed':'unconfirmed';
 const safe=terminalFailureCode(Array.isArray(events)?events:null);
 // The terminal outcome and accounting become visible together. A lost
 // HTTP response is now distinct from a missing canonical receipt.
 const committed=store.transaction(tx=>{
   const local=createEventSourcedExecutionBudgetLedger({store:tx,budget_id:BUDGET,require_authority_grant:true});
   const settlement=local.settle({reservation_id:reserve.reservation.reservation_id,
     expected_version:local.snapshot().version,usage:{max_steps:observed},
     evidence:{receipt_ref:key(request.request_id),request_hash:requestHash}});
   if(!settlement.ok||settlement.duplicate)throw Error('chatgpt_settlement_unconfirmed');
   const appended=tx.append({topic_id:topic(request.request_id),event_type:'cop.event/v1',
     actor_id:'cop:john-browser-turn',subject_ref:'john:turn:'+request.request_id,
     visibility:'restricted',epistemic_status:'observed',idempotency_key:key(request.request_id),
     payload:{profile:PROFILE,request_id:request.request_id,request_hash:requestHash,
       actor_ref:auth.actor,principal_ref:auth.principal_ref,mandate_ref:REF,mandate_version:current.version,
       action:args.action,reservation_id:reserve.reservation.reservation_id,settled_steps:observed,
       status:terminalStatus,observation:terminalStatus==='completed'?projectTerminalObservation(args.action,complete):null,
       failure_code:safe}});
   if(!appended.ok||appended.duplicate)throw Error('chatgpt_terminal_receipt_commit_failed');
   return 'cop:event:'+appended.event.event_id;
 });
 if(!committed.ok)return {ok:false,executed:true,error:'chatgpt_settlement_unconfirmed'};
 if(terminalStatus==='unconfirmed')return {ok:false,executed:true,error:'chatgpt_execution_receipt_unconfirmed',receipt_ref:committed.value};
 if(!complete)return {ok:false,executed:true,error:'chatgpt_turn_failed',
   ...(safe?{failure_code:safe}:{}),events,receipt_ref:committed.value};
 return {ok:true,executed:true,events,settled_steps:observed,
   canonical_mandate_ref:REF,receipt_ref:committed.value};
}

/** Shared admission and accounting for one recoverable capability.
 * Contracts, issuer verifiers and executors are supplied by trusted server
 * adapters, never by the MCP request. The mandate supplies authority.
 */
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const refuse=error=>({ok:false,executed:false,error});

export function validBoundedOnceEnvelope(request,capability){
 const b=request?.execution_budget,h=request?.handler;
 return typeof capability==='string'&&request?.capability===capability&&
  request.exposure==='bounded'&&h?.kind==='capability_once_bounded'&&
  h.allowed_capabilities?.length===1&&h.allowed_capabilities[0]===capability&&
  Number.isInteger(b?.max_steps)&&b.max_steps>=1&&b.max_steps<=8&&
  b.max_tool_calls===1&&b.max_internal_effects===1&&b.max_external_effects===0&&
  (b.max_subagents??0)===0&&typeof request.request_id==='string'&&
  /^[-\w:.]{1,120}$/.test(request.request_id);
}

export async function executeJohnCanonicalBounded({
 store,auth,request,capability,authorityCapability=capability,mandate_ref,version_pin,verifyIssuer,validateArguments,
 run,limits,receiptNamespace='john-bounded',errors={}
}={}){
 const b=request?.execution_budget;
 const err=(key,fallback)=>errors[key]||fallback;
 if(!validBoundedOnceEnvelope(request,capability)||
   typeof run!=='function'||typeof validateArguments!=='function'||
   validateArguments(request.input?.arguments)!==true)
   return refuse(err('envelope','canonical_bounded_envelope_invalid'));
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+mandate_ref,
  ...(limits?{limits}:{}),require_authority_grant:true});
 // Authority reference is a trusted adapter input, never a request field.
 const pre=assessJohnCopAuthority({store,auth,mandate_ref,version_pin,capability:authorityCapability,ledger,
  verifyIssuer,transport_mandate_label:'mandate:chatgpt-corpus-coding'});
 if(!pre.preflight_ok)return refuse(pre.error||err('preflight','canonical_bounded_preflight_denied'));
 const reserved=ledger.reserve({idempotency_key:receiptNamespace+':'+request.request_id,
  expected_version:ledger.snapshot().version,demand:{max_steps:b.max_steps}});
 if(!reserved.ok)return refuse(reserved.error||err('reservation','canonical_bounded_reservation_failed'));
 if(reserved.duplicate)return refuse(err('duplicate','canonical_bounded_request_duplicate'));
 let events,error;
 try{events=await run({approvedBoundedOnceCapability:capability,allowedCapabilities:[capability],maxInternalEffects:1})}
 catch(e){error=e}
 const settlement=Array.isArray(events)?events.find(e=>e.type==='john.accounting.settled')?.data:null;
 const stepsValid=Number.isInteger(settlement?.observed_steps)&&settlement.observed_steps>=0&&settlement.observed_steps<=b.max_steps;
 const steps=stepsValid?settlement.observed_steps:b.max_steps;
 const recorded=ledger.settle({reservation_id:reserved.reservation.reservation_id,
  expected_version:ledger.snapshot().version,usage:{max_steps:steps},
  ...(authorityCapability!==capability?{evidence:{semantic_authority_ref:authorityCapability,
    mandate_version:version_pin,technical_capability:capability,arguments_hash:hashPayload(request.input.arguments)}}:{})});
 if(!recorded.ok)return {ok:false,executed:true,error:err('settlement','canonical_bounded_settlement_unknown'),reservation_id:reserved.reservation.reservation_id};
 const receipts=Array.isArray(events)?events.filter(x=>x.type==='john.tool.receipt'): [];
 if(error||!stepsValid||settlement.internal_effects!==1||settlement.external_effects!==0||
   settlement.tool_calls_count!==1||!events.some(x=>x.type==='john.run.completed')||
   receipts.length!==1||receipts[0].data?.capability!==capability||receipts[0].data?.status!=='completed'){
  const code=Array.isArray(events)?events.find(e=>e.type==='john.run.failed')?.data?.data?.handler_error?.code:null;
  const diagnostic=typeof code==='string'&&/^BROWSER_[A-Z0-9_]{1,100}$/.test(code)?code:null;
  return {ok:false,executed:true,error:err('result','canonical_bounded_result_not_confirmed'),settled_steps:steps,
   ...(diagnostic?{diagnostic}:{})};
 }
 // Project the existing durable settlement into the returned trace.
 // Do not amend the original motor events or claim packet completion.
 const budget_id='budget:'+mandate_ref,reservation_id=reserved.reservation.reservation_id;
 const key='execution-budget:settle:'+budget_id+':settle:'+reservation_id;
 const durable=store.eventByIdempotency?.(key)??store.listTopic('execution-budget:'+budget_id)
   .find(e=>e.idempotency_key===key);
 if(durable?.event_type!=='ExecutionBudgetSettlement'||!durable.event_id||
    durable.payload?.budget_id!==budget_id||durable.payload?.reservation_id!==reservation_id||
    durable.payload?.usage?.max_steps!==steps||
    (authorityCapability!==capability&&
      (durable.payload.evidence?.semantic_authority_ref!==authorityCapability||
       durable.payload.evidence?.mandate_version!==version_pin||
       durable.payload.evidence?.technical_capability!==capability||
       durable.payload.evidence?.arguments_hash!==hashPayload(request.input.arguments))))
   return {ok:false,executed:true,error:err('settlement','canonical_bounded_settlement_unknown'),reservation_id};
 const receipt_ref='cop:event:'+durable.event_id;
 const cop_spend={ok:true,canonical_cop:true,budget_action:'settle',reservation_id,
   mandate_ref,mandate_version:version_pin,budget_id,receipt_ref,
   settled_steps:steps,accounting_complete:true,
   ...(authorityCapability!==capability?{semantic_authority_ref:authorityCapability,technical_capability:capability}:{})};
 const projected=events.map(e=>e===receipts[0]?{...e,data:{...e.data,
   authorization_id:reservation_id,accounting_complete:true,cop_spend}}:e);
 return {ok:true,executed:true,events:projected,settled_steps:steps,canonical_mandate_ref:mandate_ref,
   receipt_ref,...(authorityCapability!==capability?{canonical_authority_ref:authorityCapability}:{})};
}

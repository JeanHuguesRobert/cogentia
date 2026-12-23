/** #350: bridge one independently admitted inference attempt to the existing
 * COP invocation/Act/Trace/Imputation and execution-budget ledger.
 * The host supplies the canonical store, funded ledger, assigned identity,
 * attempt and independent authority check. This does not create authority.
 */
import {invokeGovernedCapability,resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {fromDecimal} from '../../../inseme/packages/cop-kernel/src/accounting/quantity.js';
import {runCloudflareFreeChat,CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';

import {createCloudflareNativePoolGate} from './cloudflare-native-pool.mjs';

const PROVIDER='cloudflare_workers_free';
// Technical execution under the existing generic route; the semantic
// Judgment remains identified by provider/model in the Act input.
const CAPABILITY='host.process.run';
const fail=(outcome,code)=>({ok:false,outcome,code});
const text=x=>typeof x==='string'&&x.trim().length>0;
const assessment=(name,unit,value)=>{
 const decimal=String(value);
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&/^\d+(?:\.\d{1,18})?$/.test(decimal)
   ?{status:'measured',resource_type:name,quantity:fromDecimal(decimal,unit),method:'provider_reported_usage'}
   :{status:'not_estimated',resource_type:name,reason:'provider_usage_unavailable',method:'provider_reported_usage'};
};

/** Shared native provider execution within an already admitted Judgment.
 * The enclosing caller owns the Step and the governed Act. This helper owns
 * neither: it reuses the verified native pool and actual usage receipt.
 */
export const cloudflareJudgmentResourceAssessments=result=>[
  {...assessment('compute/cloudflare_neurons','neurons',result?.usage?.neurons),
    ...(/^cop:event:[a-f0-9-]{36}$/.test(result?.native_receipt_ref||'')?{evidence_ref:result.native_receipt_ref}:{})},
  assessment('compute/llm_tokens','tokens',result?.usage?.total_tokens),
];
export async function runAdmittedCloudflareNativeJudgment({nativePool,packet_id,attempt_ref,request,vault,fetchImpl=fetch,signal,authority}={}){
 if(typeof authority!=='function'||!await authority()||signal?.aborted)return fail('refused','canonical_host_authority_unavailable');
 const gate=createCloudflareNativePoolGate({...nativePool,packet_ref:packet_id,attempt_ref,
   consumer:'judgment',fetchImpl,signal,verifyAdmission:async input=>
     !signal?.aborted&&await nativePool.verifyAdmission(input)===true&&!signal?.aborted&&await authority()===true});
 const result=gate.result(await runCloudflareFreeChat({vault,request,fetchImpl:gate.fetch,signal}));
 if(!result.ok)return result;
 const accounting=gate.accounting();
 if(!accounting?.ok)return fail('uncertain','native_receipt_missing');
 const budget_id=nativePool.ledger.snapshot().budget_id;
 const key=accounting.observation_id?'execution-budget:observe-record:'+budget_id+':'+accounting.observation_id:
   'execution-budget:settle:'+budget_id+':settle:'+accounting.reservation_id;
 const receipt=nativePool.store.eventByIdempotency(key);
 if(!receipt?.event_id||receipt.topic?.id!=='execution-budget:'+budget_id||
    (accounting.observation_id?receipt.payload?.observation_id!==accounting.observation_id:
      receipt.payload?.reservation_id!==accounting.reservation_id))return fail('uncertain','native_receipt_missing');
 return {...result,native_receipt_ref:'cop:event:'+receipt.event_id};
}

export function createCloudflareFreeCopOperation({
 store,authorityStore,ledger,identity,packet_id,attempt_ref,verifyAdmission,vault,nativePool,fetchImpl=fetch,signal,
}={}){
 if(store?.kind!=='sqlite'||typeof authorityStore?.listTopic!=='function'||typeof ledger?.snapshot!=='function'||
    typeof verifyAdmission!=='function'||(signal!==undefined&&!(signal instanceof AbortSignal))||nativePool?.store?.kind!=='sqlite'||!text(packet_id)||!text(attempt_ref)||
    !text(identity?.principal_ref)||!text(identity?.logical_agent_ref)||
    !text(identity?.mandate_ref)||!text(identity?.version_pin))
   throw TypeError('canonical_cloudflare_admission_context_required');
 const key='cloudflare-judgment:'+hashPayload({packet_id,attempt_ref}).slice(7);
 const actor={principal_ref:identity.principal_ref,logical_agent_ref:identity.logical_agent_ref,
   mandate_ref:identity.mandate_ref,version_pin:identity.version_pin};
 const authority=()=>{
   try{
     const m=resolveMandate(authorityStore,actor.mandate_ref);
     if(m?.version!==actor.version_pin||
        !m.scope?.standing_operations?.some(o=>o.profile==='host.process-general/v1'&&
          o.capability===CAPABILITY&&o.target==='node:fracta2'&&o.provider==='unix-process'&&
          o.execution_mode==='normal'))return null;
     return evaluateMandate(authorityStore,{mandate_ref:actor.mandate_ref,version_pin:actor.version_pin,
       expected_principal_ref:actor.principal_ref,expected_actor_ref:actor.logical_agent_ref,
       capability:CAPABILITY,demand:{max_steps:1}}).granted?m:null;
   }catch{return null}
 };
 return async request=>{
   if(signal?.aborted)return fail('refused','work_deadline_expired');
   let request_hash,approval;
   try{
     request_hash=hashPayload(request);
     approval=await verifyAdmission({packet_id,attempt_ref,identity:actor,request_hash,
       capability:CAPABILITY,target:'node:fracta2',execution_mode:'normal',
       provider:PROVIDER,model:CF_FREE_CHAT_MODEL,max_billable_usd:'0'});
   }catch{return fail('refused','admission_unverified')}
   if(approval!==true)return fail('refused','admission_unverified');
   const mandate=authority();if(!mandate)return fail('refused','canonical_host_authority_unavailable');
   const snap=ledger.snapshot();
   if(!snap.has_grant||snap.mandate_ref!==actor.mandate_ref||
      Object.keys(snap.limits).length!==1||!Number.isSafeInteger(snap.limits.max_steps))
     return fail('refused','funded_step_budget_required');
   // Existing ledger admission is atomic. A duplicate reservation is not
   // permission to repeat an inference with unknown prior outcome.
   const guardedLedger={snapshot:()=>ledger.snapshot(),release:x=>ledger.release(x),
     settle:x=>ledger.settle(x),reserve:x=>{
       const r=ledger.reserve(x);
       return r.duplicate?{ok:false,error:'attempt_already_reserved'}:r;
     }};
   let result;
   let recorded;
   try{
     recorded=await invokeGovernedCapability({
       store,ledger:guardedLedger,identity:{...actor,mandate},capability:CAPABILITY,packet_id,
       input:{provider:PROVIDER,model:CF_FREE_CHAT_MODEL,request_hash,attempt_ref,
         target:'node:fracta2',execution_mode:'normal',operation:'judgment'},
       demand:{max_steps:1},idempotency_key:key,
       handler:{id:'handler:cloudflare-workers-free',async invoke(){
         result=await runAdmittedCloudflareNativeJudgment({nativePool,packet_id,attempt_ref,request,vault,fetchImpl,signal,
           authority:()=>authority()!==null});
         const resources=cloudflareJudgmentResourceAssessments(result);
         if(!result.ok)throw Object.assign(new Error(result.outcome),{
           execution_usage:{max_steps:1},resource_assessments:resources});
         return {execution_usage:{max_steps:1},resource_assessments:resources,
           provider:PROVIDER,model:CF_FREE_CHAT_MODEL,usage:result.usage,
           result_hash:hashPayload(result.choice),free_plan_verified:true,native_receipt_ref:result.native_receipt_ref};
       }},
     });
   }catch{return fail('uncertain','cop_recording_unconfirmed')}
   if(!recorded.called_provider)
     return fail(recorded.error==='attempt_already_reserved'?'uncertain':'refused',recorded.error);
   const trace=recorded.events?.find(e=>e.payload?.kind==='Trace');
   if(!recorded.settlement?.ok||!trace?.event_id||
      recorded.execution_budget_settlement?.mode!=='observed')
     return fail('uncertain','cop_recording_unconfirmed');
   if(result?.ok!==true)return result??fail('uncertain','provider_outcome_unknown');
   if(!recorded.ok)return fail('uncertain','cop_recording_unconfirmed');
   return {...result,receipt_ref:'cop:event:'+trace.event_id};
 };
}

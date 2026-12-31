/** Trusted Magistral resident composition for the separately ratified Guide.
 * The existing COP parent ledger remains the sole physical pool. Daily
 * service usage is a projection of its tagged short delegated allocations.
 * No independent quota store, no new authority issuer, no raw query log.
 */
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {encodeNativeBudgetQuantity} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF,verifyGuideServiceMandate} from './guide-service-mandate.mjs';
import {GUIDE_ADMISSION_HEADER,createGuideAdmissionVerifier} from './guide-synthesis-admission.mjs';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {cloudflareQuantity} from './cloudflare-native-pool.mjs';
import {runAdmittedCloudflareNativeJudgment} from './cloudflare-free-judgment-cop.mjs';

const fail=(code,outcome='refused')=>({ok:false,code,outcome});
const root='mandate:jhn:john-root';
const prefix=(poolId,mandateRef=GUIDE_SYNTHESIS_REF)=>(mandateRef===CIVIC_SYNTHESIS_REF?'budget:civic-guide-synthesis:':'budget:guide-synthesis:')+poolId+':';
const amount=(d,n)=>encodeNativeBudgetQuantity(d,cloudflareQuantity(Number(n)));

// Project settled usage plus still reserved capacity from exactly the
// parent history version passed to its compare-and-append reservation.
// No releases or guesses about unknown provider usage.
export function guideDailyExposure({store,budget_id,dimension,version,mandateRef=GUIDE_SYNTHESIS_REF}){
 const events=store.listTopic('execution-budget:'+budget_id);
 if(events.at(-1)?.topic.seq!==version)return null;
 const tagged=new Map();
 for(const e of events){
  const p=e.payload;
  if(e.event_type==='ExecutionBudgetReservation'&&p.reservation?.idempotency_key?.startsWith('delegate:'+prefix(budget_id,mandateRef))){
   const r=p.reservation,qty=r.demand?.[dimension];
   if(!Number.isSafeInteger(qty)||qty<0||tagged.has(r.reservation_id))throw Error('guide_allocation_history_invalid');
   tagged.set(r.reservation_id,{qty,state:'reserved'});
  }
  const r=tagged.get(p.reservation_id);
  if(!r||r.state!=='reserved')continue;
  if(e.event_type==='ExecutionBudgetSettlement'){
   const qty=p.usage?.[dimension];if(!Number.isSafeInteger(qty)||qty<0||qty>r.qty)throw Error('guide_settlement_invalid');
   r.qty=qty;r.state='settled';
  }else if(e.event_type==='ExecutionBudgetRelease'){r.qty=0;r.state='released';}
 }
 const totals={settled:0,reserved:0,attempts:tagged.size};
 for(const r of tagged.values()){
  if(r.state==='settled')totals.settled+=r.qty;
  else if(r.state==='reserved')totals.reserved+=r.qty;
 }
 if(!Number.isSafeInteger(totals.settled+totals.reserved))throw Error('guide_usage_overflow');
 return totals;
}

export function createGuideResidentResolver({store,verifyIssuer,trustedSshPublicKey,expectedSshFingerprint,
 transportKey,getVault,fetchImpl=fetch,now=Date.now}={}){
 if(store?.kind!=='sqlite'||typeof verifyIssuer!=='function'||typeof getVault!=='function')
  throw TypeError('trusted_guide_resident_context_required');
 const verifiers=[GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF].map(mandateRef=>createGuideAdmissionVerifier({key:transportKey,now,mandateRef}));
 return async ({request,httpRequest}={})=>{
  const token=httpRequest?.headers.get(GUIDE_ADMISSION_HEADER);
  const verifyTransport=verifiers.find(verify=>verify({request,token}));
  if(!verifyTransport)return null;
  const admission=verifyTransport({request,token});
  if(!admission)return null;
  const mandateRef=admission.mandate_ref;
  const verifyService=()=>verifyGuideServiceMandate({store,verifyIssuer,trustedSshPublicKey,expectedSshFingerprint,
   mandate_ref:mandateRef,now:new Date(now())});
  const mandate=verifyService();
  if(!mandate.ok)return null;
  // The token never grants authority. The verified service scope is pinned,
  // and rechecked immediately before reservation and external dispatch.
  const live=()=>{
   const p=verifyTransport({request,token}),m=verifyService();
   return !!p&&m.ok&&m.proposal_hash===mandate.proposal_hash;
  };
  const expected=hashPayload(request);
  let used=false;
  return async input=>{
   if(used||hashPayload(input)!==expected||!live())return fail('guide_admission_changed');
   used=true;
   const signal=AbortSignal.timeout(Math.max(1,admission.expires_at-now()));
   const packet_id='service:'+mandateRef,attempt_ref=admission.attempt_id;
   // Match the native gate's refHash(options.body): the hash covers the
   // JSON encoding of the serialized HTTP body, not the semantic request.
   const wireBody=JSON.stringify({...request,model:CF_FREE_CHAT_MODEL,temperature:0,stream:false});
   const wireHash=createHash('sha256').update(JSON.stringify(wireBody)).digest('hex');
   let vault,pool;
   try{
    const original=await getVault();
    vault={withSecret:(ref,fn)=>{
     if(!['jhn-vault:cloudflare_api_key','jhn-vault:cloudflare_account_id'].includes(ref))throw Error('guide_vault_scope_refused');
     return original.withSecret(ref,fn);
    }};
    pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,now,
     verifyAdmission:async a=>!signal.aborted&&live()&&a.packet_ref===packet_id&&a.attempt_ref===attempt_ref&&
      a.consumer==='judgment'&&a.request_hash===wireHash&&a.max_billable_usd==='0'});
   }catch{return fail('guide_pool_unavailable');}
   if(!pool.ok||signal.aborted||!live())return fail(pool.error||pool.code||'guide_pool_unavailable');
   const {ledger:parent,dimension}=pool.context,budget_id=pool.budget_id;
   const {native_allocation:a}=mandate.scope;
   const perAttempt=amount(dimension,a.per_attempt_ceiling),daily=amount(dimension,a.ceiling),
    headroom=amount(dimension,a.minimum_parent_available_after_allocation);
   const child_id=prefix(budget_id,mandateRef)+attempt_ref;
   const key='delegate:'+child_id+':'+attempt_ref;
   const inputForPool={budget_id,dimension,packet_ref:packet_id,attempt_ref,consumer:'judgment',
     request_hash:wireHash,max_billable_usd:'0'};
   if(!await pool.context.verifyAdmission(inputForPool))return fail('guide_pool_admission_refused');
   // The delegated reservation and all competing service admissions share
   // the parent CAS. If the read projection races, reject/recompute rather
   // than incrementing a second local counter.
   const guardedParent={snapshot:()=>parent.snapshot(),settle:x=>parent.settle(x),reserve:x=>{
    const snap=parent.snapshot();
    if(x.expected_version!==snap.version)return {ok:false,error:'budget_version_conflict'};
    if(x.idempotency_key!==key||x.demand?.[dimension]!==perAttempt||
       !live()||snap.mandate_ref!==root||!snap.has_grant||signal.aborted)return {ok:false,error:'guide_allocation_refused'};
    if(store.eventByIdempotency('execution-budget:reserve:'+budget_id+':'+key))
     return {ok:false,error:'guide_attempt_already_reserved'};
    const usage=guideDailyExposure({store,budget_id,dimension,version:snap.version,mandateRef});
    if(!usage)return {ok:false,error:'budget_version_conflict'};
    if(usage.settled+usage.reserved+perAttempt>daily)return {ok:false,error:'guide_daily_ceiling'};
    if(snap.available[dimension]-perAttempt<headroom)return {ok:false,error:'guide_parent_headroom'};
    const r=parent.reserve(x);
    return r.duplicate?{ok:false,error:'guide_attempt_already_reserved'}:r;
   }};
   let child;
   try{
    child=reserveEventSourcedDelegatedBudget({store,parent_ledger:guardedParent,child_budget_id:child_id,
     child_mandate_ref:mandateRef,principal_ref:mandate.principal_ref,
     allocation:{[dimension]:perAttempt},idempotency_key:attempt_ref});
   }catch{return fail('guide_allocation_outcome_unknown','uncertain');}
   if(!child.ok)return {...fail(child.error,child.error==='guide_daily_ceiling'?'daily_quota_exhausted':
      child.error==='guide_attempt_already_reserved'?'uncertain':'refused'),failure_scope:'admission'};
   if(child.duplicate)return fail('guide_attempt_already_reserved','uncertain');
   let result;
   try{
    result=await runAdmittedCloudflareNativeJudgment({nativePool:{store,ledger:child.child_ledger,dimension,now,
      demand:perAttempt,verifyAdmission:async x=>x.budget_id===child_id&&x.dimension===dimension&&x.demand===perAttempt&&
       x.packet_ref===packet_id&&x.attempt_ref===attempt_ref&&x.consumer==='judgment'&&x.request_hash===wireHash&&
       x.max_billable_usd==='0'&&await pool.context.verifyAdmission(inputForPool)},
     packet_id,attempt_ref,request,vault,fetchImpl,signal,authority:live});
   }catch{return fail('guide_native_outcome_unknown','uncertain');}
   // Unknown provider usage keeps the child reservation and parent capacity.
   // Measured failed/invalid provider replies still settle their cost.
   let closed;
   try{closed=child.close();}catch{return fail('guide_parent_settlement_unconfirmed','uncertain');}
   if(!closed.ok)return {...result,ok:false,outcome:'uncertain',code:'guide_parent_settlement_unconfirmed'};
   if(!result.ok)return result;
   // The parent settlement is the durable resource receipt of this service
   // attempt. It binds the child summary; no invented host Step or Trace.
   const receipt=store.eventByIdempotency('execution-budget:settle:'+budget_id+':delegate:close:'+key);
   if(!receipt?.event_id||receipt.payload?.reservation_id!==child.reservation.reservation_id||
      receipt.payload?.evidence?.child_budget_id!==child_id)
    return fail('guide_parent_receipt_missing','uncertain');
   return {...result,receipt_ref:'cop:event:'+receipt.event_id};
  };
 };
}

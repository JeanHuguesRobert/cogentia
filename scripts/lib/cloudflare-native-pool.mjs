/** Shared native Cloudflare pool adapter for already admitted host operations.
 * Uses the existing durable COP budget ledger, never creates a grant.
 * Bind one attempt and one account scope. A ratified observation grant
 * records actual native usage; explicit allocations keep reserve/settle.
 */
import {createHash} from 'node:crypto';
import {nativeBudgetDimension,parseNativeBudgetDimension,encodeNativeBudgetQuantity} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {assessCloudflareUsage} from '../../../inseme/packages/magistral/src/router.js';
import {createProviderQueue} from '../../../inseme/packages/magistral/src/provider-queue.js';
import {OBSERVED_SERIAL} from '../../../inseme/packages/cop-core/src/native-observation.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';

export const cloudflarePoolScope=account=>'cf-'+createHash('sha256').update(account.toLowerCase()).digest('hex');
const refHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=(outcome,code)=>({ok:false,outcome,code});
const routes={judgment:'/ai/v1/chat/completions',embedding:'/ai/run/@cf/google/embeddinggemma-2'};
const DAY=86400000;
// One physical account resource, shared by Judgment and embedding gates
// within this executor process. COP's durable ledger remains authoritative
// across processes and restarts; this FIFO creates no additional authority.
const providerQueue=createProviderQueue();
export function cloudflarePoolDimension(account,start,scale=4){
 if(!/^[a-f0-9]{32}$/i.test(account)||!Number.isSafeInteger(start)||start%DAY!==0)
   throw TypeError('invalid_cloudflare_pool');
 return nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale,start,end:start+DAY});
}
export function cloudflareQuantity(value){
 const measured=assessCloudflareUsage({neurons:value});
 return measured.status==='measured'?measured.quantity:null;
}
/** Provider float32 observations can carry more digits than the signed pool.
 * Retain the observation unchanged; conservatively debit the smallest exact
 * grant-scale amount not less than it. Never round grants or forecasts.
 */
export function ceilCloudflareMeasuredQuantity(dimension,quantity){
 const spec=parseNativeBudgetDimension(dimension);
 if(!spec||spec.resource!=='neurons'||spec.unit!=='neurons'||quantity?.unit!==spec.unit||
    typeof quantity.coefficient!=='string'||!/^\d+$/.test(quantity.coefficient)||
    !Number.isInteger(quantity.scale)||quantity.scale<0||quantity.scale>18)
   throw TypeError('invalid_cloudflare_measured_quantity');
 if(quantity.scale<=spec.scale)return quantity;
 const divisor=10n**BigInt(quantity.scale-spec.scale);
 const n=BigInt(quantity.coefficient);
 return {coefficient:((n+divisor-1n)/divisor).toString(),scale:spec.scale,unit:spec.unit};
}
/**
 * One deterministic pool identifier per account and UTC day, resolved in
 * the existing canonical authority store. Resolution is read-only and
 * requires a separately verified grant. Never mint or roll over a grant.
 */
export function cloudflareDailyPoolRef(account,at=Date.now()){
 if(!Number.isSafeInteger(at)||at<0)throw TypeError('invalid_cloudflare_pool_time');
 const start=Math.floor(at/DAY)*DAY;
 const dimension=cloudflarePoolDimension(account,start);
 return {budget_id:'budget:cloudflare:'+cloudflarePoolScope(account)+':'+start,dimension};
}
export async function resolveCloudflareDailyPool({store,account,verifyGrant,verifyAdmission,now=Date.now}={}){
 if(store?.kind!=='sqlite'||typeof store.auditTopicCommitment!=='function'||
    typeof verifyGrant!=='function'||typeof verifyAdmission!=='function')
   return fail('refused','canonical_pool_resolver_unconfigured');
 try{
   const {budget_id,dimension}=cloudflareDailyPoolRef(account,now());
   const topic='execution-budget:'+budget_id;
   const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,
     require_authority_grant:true,now});
   // The fast path is available only on a store that has qualified its
   // historical prefix and installed persistent append-only guards.
   // Never turn a failed fast verification into successful fallback.
   const guarded=typeof store.verifyAppendOnlyBudgetHead==='function';
   const verifyHead=()=>guarded?store.verifyAppendOnlyBudgetHead(topic):store.auditTopicCommitment(topic);
   const latestGrant=()=>typeof store.lastBudgetGrant==='function'
     ?store.lastBudgetGrant(topic):store.listTopic(topic).findLast(e=>e.event_type==='ExecutionBudgetGrant');
   const inspect=async()=>{
     if(verifyHead()?.ok!==true)return null;
     const snapshot=ledger.snapshot();
     const grant=latestGrant();
     if(!grant||!snapshot.has_grant||grant.payload?.budget_id!==budget_id||
       grant.payload?.mandate_ref!==snapshot.mandate_ref||
       Object.keys(snapshot.limits).length!==1||!Number.isSafeInteger(snapshot.limits[dimension])||
       snapshot.limits[dimension]>encodeNativeBudgetQuantity(dimension,cloudflareQuantity(10000)))
       return null;
     if(await verifyGrant({grant,snapshot,budget_id,dimension})!==true)return null;
     if(guarded&&verifyHead()?.ok!==true)return null;
     const latest=latestGrant();
     if(latest?.event_id!==grant.event_id)return null;
     return grant.event_id;
   };
   const grant_ref=await inspect();
   if(!grant_ref)return fail('refused','canonical_daily_pool_not_funded_or_verified');
   return {ok:true,budget_id,dimension,grant_ref,
     context:{store,ledger,dimension,now,accountingMode:ledger.snapshot().accounting_mode,
       verifyAdmission:async input=>{
         if(input.budget_id!==budget_id||input.dimension!==dimension||
           cloudflareDailyPoolRef(account,now()).budget_id!==budget_id||
           await inspect()!==grant_ref)return false;
         return await verifyAdmission({...input,grant_ref})===true;
       }}};
 }catch{return fail('refused','canonical_daily_pool_unavailable')}
}
const fault=(message,code)=>Object.assign(Error(message),{code});
function update(ledger,method,input,headroom=null){
 for(let i=0;i<4;i++){
   const snapshot=ledger.snapshot();
   // Check the foreground reserve against the SAME version as the
   // reservation CAS. Recheck after every conflict with another consumer.
   if(headroom&&snapshot.limits[headroom.dimension]-(snapshot.settled[headroom.dimension]??0)-
      (snapshot.reserved[headroom.dimension]??0)-input.demand[headroom.dimension]<headroom.minimum)
     return {ok:false,error:'foreground_headroom'};
   const r=ledger[method]({...input,expected_version:snapshot.version});
   if(r.ok||r.error!=='budget_version_conflict')return r;
 }
 return {ok:false,error:'budget_version_conflict'};
}
export function createCloudflareNativePoolGate({store,ledger,dimension,demand,reserveQuantity,reserveAvailable=false,attempt_ref,packet_ref,consumer,verifyAdmission,fetchImpl=fetch,now=Date.now,minRemaining=0,signal,accountingMode}={}){
 const spec=parseNativeBudgetDimension(dimension);
 if(accountingMode!==undefined&&accountingMode!==OBSERVED_SERIAL)throw TypeError('invalid_native_pool_accounting_mode');
 // A deliberate foreground headroom is a genuine allocation, not an
 // estimated response ceiling. Preserve the existing background contract.
 const observed=accountingMode===OBSERVED_SERIAL&&minRemaining===0;
 // The independently admitted Free Judgment may use the available daily
 // allowance, not a fictional maximum-token forecast. Keep the reservation
 // exclusive until measured settlement; never authorize beyond the grant.
 if(typeof reserveAvailable!=='boolean'||(reserveAvailable&&(consumer!=='judgment'||demand!==undefined||reserveQuantity!==undefined)))
   throw TypeError('invalid_native_pool_reservation_mode');
 if(demand===undefined&&reserveQuantity)demand=encodeNativeBudgetQuantity(dimension,reserveQuantity);
 if(!spec||spec.resource!=='neurons'||spec.unit!=='neurons'||!spec.scope.startsWith('cf-')||
    spec.start%DAY!==0||spec.end-spec.start!==DAY||store?.kind!=='sqlite'||typeof store.eventByIdempotency!=='function'||
    typeof attempt_ref!=='string'||!attempt_ref||typeof packet_ref!=='string'||!packet_ref||
    !Object.hasOwn(routes,consumer)||(signal!==undefined&&!(signal instanceof AbortSignal))||typeof verifyAdmission!=='function'||typeof ledger?.markUsageUnknown!=='function'||
    (!observed&&!reserveAvailable&&(!Number.isSafeInteger(demand)||demand<=0))||typeof fetchImpl!=='function')
   throw TypeError('native_pool_context_required');
 const ceiling=encodeNativeBudgetQuantity(dimension,cloudflareQuantity(10000));
 if(demand>ceiling)throw TypeError('native_pool_demand_exceeds_free_ceiling');
 if(!Number.isSafeInteger(minRemaining)||minRemaining<0||minRemaining>ceiling)throw TypeError('invalid_native_pool_headroom');
 const key='cloudflare-native:'+refHash({packet_ref,attempt_ref,consumer});
 let disposition=null,started=false;
 const guardedFetch=async(url,options={})=>{
   // The work deadline includes the queue wait, not just HTTP execution.
   const signals=[...new Set([signal,options.signal].filter(Boolean))];
   if(signals.length)options={...options,signal:signals.length===1?signals[0]:AbortSignal.any(signals)};
   const expired=()=>{
     if(options.signal?.aborted){
       disposition=fail('refused','work_deadline_expired');
       throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
     }
   };
   const u=new URL(url);
   const m=/^\/client\/v4\/accounts\/([a-f0-9]{32})(\/.*)$/i.exec(u.pathname);
   if(u.origin!=='https://api.cloudflare.com'||u.username||u.password||u.search||u.hash||!m||
      cloudflarePoolScope(m[1])!==spec.scope||options.redirect!=='error'){
     disposition=fail('refused','native_pool_account_mismatch');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   if(options.method==='GET'&&['/tokens/verify','/subscriptions','/workers/account-settings'].includes(m[2])){
     expired();return fetchImpl(url,options);
   }
   if(options.method!=='POST'||m[2]!==routes[consumer]||started||typeof options.body!=='string'){
     disposition=fail('refused','native_pool_route_refused');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   started=true;
   // Acquire before taking a budget snapshot or reserving any Neurons.
   // Hold until the response usage is measured and reconciled, even on failure.
   let slot;
   try{slot=await providerQueue.acquire(spec.scope,{signal:options.signal});}
   catch(error){expired();throw error;}
   try{
     expired();
     const request_hash=refHash(options.body);
     let snapshot,r;
     // Recompute and re-admit the exact available amount on CAS conflict.
     // Fixed-size embedding and legacy reservations retain their semantics.
     for(let i=0;i<4;i++){
       expired();
       snapshot=ledger.snapshot();
       if(!snapshot.has_grant||Object.keys(snapshot.limits).length!==1||!Object.hasOwn(snapshot.limits,dimension)||
          snapshot.limits[dimension]>ceiling||snapshot.accounting_mode!==accountingMode||now()<spec.start||now()>=spec.end){
         disposition=fail('refused','native_pool_not_funded');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
       }
       const available=snapshot.limits[dimension]-(snapshot.settled[dimension]??0)-(snapshot.reserved[dimension]??0)-minRemaining;
       const amount=observed?undefined:reserveAvailable?available:demand;
       if(observed&&snapshot.pending_observation){
         disposition=fail('uncertain','native_observation_pending');throw fault(disposition.code,'COP_NATIVE_POOL_UNCERTAIN');
       }
       if(observed?snapshot.reserved[dimension]!==0||available<=0:!Number.isSafeInteger(amount)||amount<=0||amount>available){
         const code=minRemaining?'foreground_headroom':'budget_exhausted';
         disposition=fail(minRemaining?'refused':'daily_quota_exhausted',code);
         throw fault(code,minRemaining?'COP_NATIVE_POOL_REFUSED':'COP_NATIVE_POOL_EXHAUSTED');
       }
       let authorized=false;
       try{authorized=await verifyAdmission({budget_id:snapshot.budget_id,dimension,...(observed?{accounting_mode:OBSERVED_SERIAL}:{demand:amount}),packet_ref,attempt_ref,consumer,
         request_hash,max_billable_usd:'0'});}catch{}
       expired();
       if(authorized!==true){
         disposition=fail('refused','native_pool_admission_refused');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
       }
       r=observed?ledger.startObservation({idempotency_key:key,request_hash:'sha256:'+request_hash,expected_version:snapshot.version}):
         ledger.reserve({idempotency_key:key,demand:{[dimension]:amount},expected_version:snapshot.version});
       if(r.ok||r.error!=='budget_version_conflict')break;
     }
     if(!r.ok||r.duplicate){
       disposition=fail(r.duplicate?'uncertain':r.error==='budget_exhausted'?'daily_quota_exhausted':'refused',
         r.duplicate?(observed?'native_attempt_already_observed':'native_attempt_already_reserved'):r.error);
       throw fault(disposition.code,r.duplicate?'COP_NATIVE_POOL_UNCERTAIN':
         r.error==='budget_exhausted'?'COP_NATIVE_POOL_EXHAUSTED':'COP_NATIVE_POOL_REFUSED');
     }
     const reservation_id=r.reservation?.reservation_id;
     const observation_id=r.observation_id;
     const event=store.eventByIdempotency('execution-budget:'+(observed?'observe-start:':'reserve:')+snapshot.budget_id+':'+key);
     if(!event?.event_id){
       disposition=fail('uncertain','native_reservation_unconfirmed');throw fault(disposition.code,'COP_NATIVE_POOL_UNCERTAIN');
     }
     const evidence_ref='cop:event:'+event.event_id;
     // Mark unknown before dispatch, not after: a crash must not allow release
     // or replay of an in-flight external effect.
     const mark=observed?{ok:true}:update(ledger,'markUsageUnknown',{reservation_id,evidence_ref});
     if(!mark.ok){
       disposition=fail('uncertain','native_reconciliation_unconfirmed');throw fault(disposition.code,'COP_NATIVE_POOL_UNCERTAIN');
     }
     const unknown=()=>{disposition=fail('uncertain','native_usage_unknown');};
     let response;
     try{
       response=await fetchImpl(url,options);
       const body=await response.clone().json().catch(()=>null);
       const usage=body?.usage??body?.result?.usage;
       const measurement=assessCloudflareUsage(usage);
       if(measurement.status!=='measured'){unknown();if(response.ok)throw fault('native_usage_unknown','COP_NATIVE_POOL_UNCERTAIN');return response;}
       let amount, accounting_quantity;
       try{
         accounting_quantity=ceilCloudflareMeasuredQuantity(dimension,measurement.quantity);
         amount=encodeNativeBudgetQuantity(dimension,accounting_quantity);
       }catch{unknown();throw Error('native_usage_not_representable');}
       const settled=update(ledger,observed?'recordObservation':'settle',{...(observed?{observation_id}:{reservation_id}),usage:{[dimension]:amount},
         evidence:{evidence_ref,measurement,accounting_quantity,accounting_rounding:'ceiling_at_grant_scale',
           http_status:response.status,observation_hash:refHash({request_hash,measurement,accounting_quantity,status:response.status})}});
       if(!settled.ok){
         disposition={...fail('uncertain',settled.error==='usage_exceeds_reservation'?'native_usage_exceeds_reservation':'native_settlement_unconfirmed'),
           usage:Object.fromEntries(Object.entries(usage??{}).filter(([k,v])=>['neurons','total_tokens','prompt_tokens','completion_tokens'].includes(k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0))};
         throw Error(disposition.code);
       }
       if(observed&&settled.snapshot.available[dimension]<0){
         disposition={...fail('uncertain','native_budget_overrun_observed'),observation_id,measurement,
           usage:Object.fromEntries(Object.entries(usage??{}).filter(([k,v])=>['neurons','total_tokens','prompt_tokens','completion_tokens'].includes(k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0))};
         throw Error(disposition.code);
       }
       disposition={ok:true,...(observed?{observation_id}:{reservation_id}),measurement};
       return response;
     }catch(err){
       if(!disposition)unknown();
       throw err;
     }
   }finally{slot.release();}
 };
 return Object.freeze({
   fetch:guardedFetch,
   // Do not replace a provider's typed quota/refusal with a success. A
   // successful result requires a measured settlement, except cache-only work.
   result(result){
     if(disposition?.ok===false){
       if(result?.ok!==true&&disposition.code==='native_usage_unknown')return result;
       return disposition;
     }
     if(result?.ok===true&&!disposition&&started)return fail('uncertain','native_receipt_missing');
     return result;
   },
   accounting:()=>disposition,
 });
}

// Both existing consumers inject the same bounded transport.
export function createCloudflareNativePoolFetch(options){
 return createCloudflareNativePoolGate(options).fetch;
}

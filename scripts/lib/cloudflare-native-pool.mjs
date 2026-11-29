/** Shared native Cloudflare pool adapter for already admitted host operations.
 * Uses the existing durable COP budget ledger, never creates a grant.
 * Bind one attempt, one account scope, one exact pre-authorized upper bound.
 * Only the actual inference POST reserves capacity, not GET preflights.
 */
import {createHash} from 'node:crypto';
import {nativeBudgetDimension,parseNativeBudgetDimension,encodeNativeBudgetQuantity} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {assessCloudflareUsage} from '../../../inseme/packages/magistral/src/router.js';

export const cloudflarePoolScope=account=>'cf-'+createHash('sha256').update(account.toLowerCase()).digest('hex');
const refHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=(outcome,code)=>({ok:false,outcome,code});
const routes={judgment:'/ai/v1/chat/completions',embedding:'/ai/run/@cf/google/embeddinggemma-2'};
const DAY=86400000;
export function cloudflarePoolDimension(account,start,scale=4){
 if(!/^[a-f0-9]{32}$/i.test(account)||!Number.isSafeInteger(start)||start%DAY!==0)
   throw TypeError('invalid_cloudflare_pool');
 return nativeBudgetDimension({scope:cloudflarePoolScope(account),resource:'neurons',unit:'neurons',scale,start,end:start+DAY});
}
export function cloudflareQuantity(value){
 const measured=assessCloudflareUsage({neurons:value});
 return measured.status==='measured'?measured.quantity:null;
}
const fault=(message,code)=>Object.assign(Error(message),{code});
function update(ledger,method,input){
 for(let i=0;i<4;i++){
   const r=ledger[method]({...input,expected_version:ledger.snapshot().version});
   if(r.ok||r.error!=='budget_version_conflict')return r;
 }
 return {ok:false,error:'budget_version_conflict'};
}
export function createCloudflareNativePoolGate({store,ledger,dimension,demand,reserveQuantity,attempt_ref,packet_ref,consumer,verifyAdmission,fetchImpl=fetch,now=Date.now}={}){
 const spec=parseNativeBudgetDimension(dimension);
 if(demand===undefined&&reserveQuantity)demand=encodeNativeBudgetQuantity(dimension,reserveQuantity);
 if(!spec||spec.resource!=='neurons'||spec.unit!=='neurons'||!spec.scope.startsWith('cf-')||
    spec.start%DAY!==0||spec.end-spec.start!==DAY||store?.kind!=='sqlite'||typeof store.eventByIdempotency!=='function'||
    typeof attempt_ref!=='string'||!attempt_ref||typeof packet_ref!=='string'||!packet_ref||
    !Object.hasOwn(routes,consumer)||typeof verifyAdmission!=='function'||typeof ledger?.markUsageUnknown!=='function'||
    !Number.isSafeInteger(demand)||demand<=0||typeof fetchImpl!=='function')
   throw TypeError('native_pool_context_required');
 const ceiling=encodeNativeBudgetQuantity(dimension,cloudflareQuantity(10000));
 if(demand>ceiling)throw TypeError('native_pool_demand_exceeds_free_ceiling');
 const key='cloudflare-native:'+refHash({packet_ref,attempt_ref,consumer});
 let disposition=null,started=false;
 const guardedFetch=async(url,options={})=>{
   const u=new URL(url);
   const m=/^\/client\/v4\/accounts\/([a-f0-9]{32})(\/.*)$/i.exec(u.pathname);
   if(u.origin!=='https://api.cloudflare.com'||u.username||u.password||u.search||u.hash||!m||
      cloudflarePoolScope(m[1])!==spec.scope||options.redirect!=='error'){
     disposition=fail('refused','native_pool_account_mismatch');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   if(options.method==='GET'&&['/tokens/verify','/subscriptions','/workers/account-settings'].includes(m[2]))
     return fetchImpl(url,options);
   if(options.method!=='POST'||m[2]!==routes[consumer]||started||typeof options.body!=='string'){
     disposition=fail('refused','native_pool_route_refused');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   started=true;
   const snapshot=ledger.snapshot();
   if(!snapshot.has_grant||Object.keys(snapshot.limits).length!==1||!Object.hasOwn(snapshot.limits,dimension)||
      snapshot.limits[dimension]>ceiling||now()<spec.start||now()>=spec.end){
     disposition=fail('refused','native_pool_not_funded');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   const request_hash=refHash(options.body);
   let authorized=false;
   try{authorized=await verifyAdmission({budget_id:snapshot.budget_id,dimension,demand,packet_ref,attempt_ref,consumer,
     request_hash,max_billable_usd:'0'});}catch{}
   if(authorized!==true){
     disposition=fail('refused','native_pool_admission_refused');throw fault(disposition.code,'COP_NATIVE_POOL_REFUSED');
   }
   const r=update(ledger,'reserve',{idempotency_key:key,demand:{[dimension]:demand}});
   if(!r.ok||r.duplicate){
     disposition=fail(r.duplicate?'uncertain':r.error==='budget_exhausted'?'daily_quota_exhausted':'refused',
       r.duplicate?'native_attempt_already_reserved':r.error);
     throw fault(disposition.code,r.duplicate?'COP_NATIVE_POOL_UNCERTAIN':
       r.error==='budget_exhausted'?'COP_NATIVE_POOL_EXHAUSTED':'COP_NATIVE_POOL_REFUSED');
   }
   const reservation_id=r.reservation.reservation_id;
   const event=store.eventByIdempotency('execution-budget:reserve:'+snapshot.budget_id+':'+key);
   if(!event?.event_id){
     disposition=fail('uncertain','native_reservation_unconfirmed');throw fault(disposition.code,'COP_NATIVE_POOL_UNCERTAIN');
   }
   const evidence_ref='cop:event:'+event.event_id;
   // Mark unknown before dispatch, not after: a crash must not allow release
   // or replay of an in-flight external effect.
   const mark=update(ledger,'markUsageUnknown',{reservation_id,evidence_ref});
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
     let amount;
     try{amount=encodeNativeBudgetQuantity(dimension,measurement.quantity);}
     catch{unknown();throw Error('native_usage_not_representable');}
     const settled=update(ledger,'settle',{reservation_id,usage:{[dimension]:amount},
       evidence:{evidence_ref,measurement,http_status:response.status,observation_hash:refHash({request_hash,measurement,status:response.status})}});
     if(!settled.ok){unknown();throw Error('native_settlement_unconfirmed');}
     disposition={ok:true,reservation_id,measurement};
     return response;
   }catch(err){
     if(!disposition)unknown();
     throw err;
   }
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

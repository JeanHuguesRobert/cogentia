/** Internal adapter for an already admitted continuation pull. The trusted
 * composition supplies the operation and durable result writer, not the caller.
 * Neither admission nor budget reservation is issued here. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
export function createContinuationJudgmentHandler({loadRequest,invokeAdmitted,persistResult,requiredCapability='judgment'}={}) {
  if (![loadRequest,invokeAdmitted,persistResult].every(f=>typeof f==='function'))
    throw new TypeError('trusted_judgment_dependencies_required');
  return async function resolve(capability,continuation,context) {
    if(capability!==requiredCapability||context?.admission?.granted!==true||
       !context.admission.authorization_ref||!continuation?.packetRef||!continuation?.continuationId)
      return null;
    const binding=Object.freeze({packet_ref:continuation.packetRef,
      continuation_id:continuation.continuationId,version:String(continuation._version),
      authorization_ref:context.admission.authorization_ref});
    return async()=>{
      const request=await loadRequest(binding);
      if(!request)throw Error('judgment_request_unavailable');
      const result=await invokeAdmitted({binding,request});
      if(result?.ok!==true||!/^cop:event:[^\s]+$/.test(result.receipt_ref||''))
        throw Error('judgment_effect_unconfirmed');
      const result_hash=hashPayload(result.choice);
      const saved=await persistResult({binding,choice:result.choice,result_hash,receipt_ref:result.receipt_ref});
      if(saved?.ok!==true||saved.result_hash!==result_hash||saved.receipt_ref!==result.receipt_ref)
        throw Error('judgment_result_not_confirmed');
      return {ok:true,packet_status:'completed',receipt_ref:result.receipt_ref};
    };
  };
}

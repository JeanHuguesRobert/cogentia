// Local persistence only. Caller must establish authority before invoking.
// A stored proposal is not an assigned or runnable COP continuation.
import {prepareContinuationProduction} from './continuation-production-recipes.mjs';
import {deriveContinuationReturn} from './continuation-return.js';
export function materializeContinuationProposal(repository,proposal){
  const checked=prepareContinuationProduction(proposal);
  if(!checked.ok||checked.proposal.identity_ref!==proposal.identity_ref||
    checked.proposal.request_fingerprint!==proposal.request_fingerprint)
    return {ok:false,status:'invalid_proposal'};
  const p=checked.proposal;
  const id='ctn_proposal_'+p.identity_ref.split(':').at(-1);
  const replay=()=>{
    const existing=repository.load(id);
    if(!existing)return null;
    if(existing.context?.production_proposal?.request_fingerprint!==p.request_fingerprint)
      return {ok:false,status:'proposal_identity_conflict'};
    return {ok:true,status:'already_materialized',created:false,continuation:existing};
  };
  const previous=replay();if(previous)return previous;
  const now=new Date().toISOString();
  const record={type:'continuation',protocol:'cogentia.continuation.v2',id,continuation_id:id,
    status:'hibernating',kind:p.producer_class,title:p.producer_ref,
    question:p.class_input.question||p.producer_class,dedupe_key:p.identity_ref,
    subject:{packet_id:p.work_ref},context:{production_proposal:p},
    ...(p.return_contract?{return_contract:{
      ...deriveContinuationReturn({id,subject:{packet_id:p.work_ref}}),
      owner_ref:p.return_contract.owner_ref,result_slot_ref:p.return_contract.result_slot_ref,
      delivery:p.return_contract.delivery,after_delivery:p.return_contract.after_delivery
    }}:{}),
    expected_response:p.class_input.expected_response||{},
    created_at:now,updated_at:now,resolution:null,history:[{at:now,event:'prepared'}]};
  try{repository.save(record)}catch(error){const result=replay();if(result)return result;throw error;}
  return {ok:true,status:'materialized_unassigned',created:true,continuation:record};
}

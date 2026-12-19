// A materialized proposal is not executable. Bind it to a trusted host
// contract only after the existing authority/admission adapter approves it.
// No queue, provider, grant, budget, or scheduler is implemented here.
import {prepareContinuationProduction} from './continuation-production-recipes.mjs';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
const REV=Symbol.for('cogentia.continuation.sqlite_revision');
const fail=status=>({ok:false,status});
const ref=x=>typeof x==='string'&&x.length<=256&&/^[A-Za-z0-9_.:/@#-]+$/.test(x);
export function inspectProposalBinding(record,{repository,contracts=[]}={}){
  if(!record||record.status!=='hibernating')return fail('proposal_not_hibernating');
  const p=record.context?.production_proposal;
  if(!p)return fail('not_a_production_proposal');
  const check=prepareContinuationProduction(p);
  if(!check.ok||check.proposal.identity_ref!==p.identity_ref||
     check.proposal.request_fingerprint!==p.request_fingerprint||
     record.id!=='ctn_proposal_'+p.identity_ref.split(':').at(-1)||
     record.return_contract?.result_ref!=='continuation:'+record.id+'/resolution'||
     !p.return_contract||['owner_ref','result_slot_ref','delivery','after_delivery'].some(k=>record.return_contract[k]!==p.return_contract[k]))
    return fail('proposal_identity_invalid');
  if(!Number.isSafeInteger(record[REV])||record[REV]<0)return fail('durable_revision_required');
  if(!Array.isArray(contracts))return fail('host_contract_catalog_invalid');
  const matching=contracts.filter(c=>c?.producer_ref===p.producer_ref&&
    c.producer_class===p.producer_class&&c.privacy===p.privacy);
  if(matching.length!==1)return fail(matching.length?'ambiguous_handler_contract':'no_registered_proposal_handler');
  const c=matching[0];
  if(!ref(c.handler_ref)||!ref(c.capability)||typeof c.check!=='function')
    return fail('handler_contract_invalid');
  // The host-side check validates the referenced input and its locality.
  // Never take a handler, capability or grant from the browser payload.
  let checked;
  try{checked=c.check({record,repository});}catch{return fail('proposal_input_unavailable');}
  if(checked!==true)return fail('proposal_input_unavailable');
  const binding={continuation_id:record.id,request_fingerprint:p.request_fingerprint,
    revision:record[REV],packet_ref:'continuation:'+record.id,
    handler_ref:c.handler_ref,capability:c.capability,privacy:p.privacy,
    owner_ref:p.return_contract?.owner_ref};
  return {ok:true,status:'requires_admission',binding,binding_hash:hashPayload(binding),
    authorized_to_execute:false};
}
export async function bindAdmittedProposal({repository,id,contracts,expectedBindingHash,
  admission,verifyAdmission}={}){
  if(typeof verifyAdmission!=='function'||admission?.granted!==true||!ref(admission.authorization_ref))
    return fail('verified_admission_required');
  const record=repository.load(id);
  const plan=inspectProposalBinding(record,{repository,contracts});
  if(!plan.ok)return plan;
  if(plan.binding_hash!==expectedBindingHash)return fail('binding_changed');
  // An existing independently verified authorization, bound to this exact
  // request and version. The caller implements that verification; no
  // metadata flag or provider name substitutes for it.
  let verified=false;
  try{verified=await verifyAdmission({binding:plan.binding,binding_hash:plan.binding_hash,admission})===true;}catch{}
  if(!verified)
    return fail('admission_not_verified');
  const b=plan.binding;
  record.status='active';
  record.packet_ref=b.packet_ref;
  record.resumeTo=b.capability;
  record.required_capabilities=[b.capability];
  record.execution_binding={profile:'cogentia.proposal-binding/v1',
    binding_hash:plan.binding_hash,handler_ref:b.handler_ref,
    proposal_revision:b.revision,request_fingerprint:b.request_fingerprint,
    authorization_ref:admission.authorization_ref};
  record.updated_at=new Date().toISOString();
  record.history=[...(record.history||[]),{at:record.updated_at,event:'handler_bound',
    binding_hash:plan.binding_hash,authorization_ref:admission.authorization_ref}];
  try{repository.save(record,{allowUnversionedCreate:false,requireUnclaimed:true});}
  catch{return fail('binding_revision_conflict');}
  const confirmed=repository.load(id);
  if(confirmed?.status!=='active'||confirmed.execution_binding?.binding_hash!==plan.binding_hash)
    return fail('binding_readback_unconfirmed');
  // The existing pull still independently admits the actual effect and
  // acquires its PacketClaim. Activation is not a provider receipt.
  return {ok:true,status:'handler_bound',binding_hash:plan.binding_hash,
    continuation:confirmed,provider_dispatched:false};
}

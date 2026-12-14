// #375: transport-independent receiving side of the editorial outbox.
// The caller supplies its authenticated locality; nothing in the browser
// envelope confers rights. Reuse the primitive continuation repository.
import {createHash} from 'node:crypto';
import {prepareEditorialJudgment} from './editorial-judgment.mjs';
import {prepareContinuationProduction} from '../continuation-production-recipes.mjs';
import {materializeContinuationProposal} from '../continuation-proposal-materialization.mjs';

const profile='living-book.editorial-intake/v1';
const invalid=status=>({ok:false,profile,status,receipts:[]});
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function prepareBatch(batch,context){
  if(batch?.kind!=='editorial-intent-batch'||(batch.version!==undefined&&batch.version!==1)||
     batch.status!=='prepared'||!Array.isArray(batch.notes)||!batch.notes.length||batch.notes.length>100)
    return invalid('invalid_batch');
  const prepared=new Map();
  for(const note of batch.notes){
    const checked=prepareEditorialJudgment(note,context);
    if(!checked.ok)return {...invalid(checked.status),note_id:note?.id??null};
    const state=checked.proposal.resumption_context.state;
    const hash=digest(state);
    // Keep private editorial text in the existing attached-source table,
    // not in a continuation body which generic legacy Views can export.
    const sourceRef='editorial-intent:'+state.id+':sha256:'+hash;
    const reference=prepareContinuationProduction({...checked.proposal,
      resumption_context:{mode:'referential',state_ref:sourceRef}});
    if(!reference.ok)return invalid(reference.status);
    const p=reference.proposal,prior=prepared.get(p.identity_ref);
    if(prior&&prior.proposal.request_fingerprint!==p.request_fingerprint)
      return {...invalid('batch_identity_conflict'),note_id:note.id};
    prepared.set(p.identity_ref,{proposal:p,state,hash,sourceRef});
  }
  return {ok:true,items:[...prepared.values()]};
}
const continuationId=p=>'ctn_proposal_'+p.identity_ref.split(':').at(-1);
const sameProposal=(record,p)=>record?.context?.production_proposal?.request_fingerprint===p.request_fingerprint;
function attachment(repository,id,sourceRef,hash){
  const found=repository.sources(id).find(s=>s.source_ref===sourceRef);
  if(!found)return {status:'missing'};
  return found.source_hash===hash&&digest(found.payload)===hash
    ?{status:'present',state:found.payload}:{status:'conflict'};
}
function projectReceipt(record,item){
  const {proposal:p,state,hash}=item;
  if(!sameProposal(record,p))return null;
  return {note_id:state.id,continuation_id:record.id,
    request_fingerprint:p.request_fingerprint,intent_sha256:hash,source_revision:state.target.revision,
    received_at:record.created_at,stage:'received',continuation_status:record.status};
}
const validRepository=repo=>repo&&['load','save','attachSource','sources'].every(k=>typeof repo[k]==='function');
export function receiveEditorialBatch(batch,{repository,context}={}){
  if(!validRepository(repository))return invalid('continuation_repository_required');
  const plan=prepareBatch(batch,context);
  if(!plan.ok)return plan;
  // Preflight the entire batch before writing. A concurrent conflict can
  // still occur: each confirmed receipt is durable and replayable.
  for(const item of plan.items){
    const p=item.proposal,id=continuationId(p),prior=repository.load(id);
    if(prior&&(!sameProposal(prior,p)||attachment(repository,id,item.sourceRef,item.hash).status==='conflict'))
      return {...invalid('proposal_identity_conflict'),note_id:item.state.id};
  }
  const receipts=[];
  for(const item of plan.items){
    const p=item.proposal,id=continuationId(p),note_id=item.state.id;
    const fail=status=>({ok:false,profile,status,receipts,note_id});
    try{
      const result=materializeContinuationProposal(repository,p);
      if(!result.ok)return fail(result.status);
      const attached=repository.attachSource(id,item.sourceRef,item.hash,item.state);
      if(!attached.ok)return fail(attached.code||'source_attachment_failed');
      // Both the continuation reference AND its payload must be present
      // before acknowledging. Replaying a partial receipt repairs it.
      const readback=projectReceipt(repository.load(id),item);
      if(!readback||attachment(repository,id,item.sourceRef,item.hash).status!=='present')
        return fail('receipt_readback_failed');
      receipts.push(readback);
    }catch{return fail('receive_outcome_uncertain');}
  }
  return {ok:true,profile,status:'received',receipts,
    admission:'not_requested',provider_dispatched:false};
}
export function inspectEditorialBatch(batch,{repository,context}={}){
  if(!validRepository(repository))return invalid('continuation_repository_required');
  const plan=prepareBatch(batch,context);
  if(!plan.ok)return plan;
  const receipts=[];
  for(const item of plan.items){
    const p=item.proposal,id=continuationId(p),record=repository.load(id);
    if(!record)continue;
    const receipt=projectReceipt(record,item);
    if(!receipt)return {...invalid('proposal_identity_conflict'),note_id:item.state.id};
    const source=attachment(repository,id,item.sourceRef,item.hash);
    if(source.status==='conflict')return {...invalid('source_version_conflict'),note_id:item.state.id};
    if(source.status==='present')receipts.push(receipt);
  }
  return {ok:true,profile,status:receipts.length===plan.items.length?'received':'pending',
    receipts,admission:'not_asserted'};
}
// Only for an already authorized private handler. No public View/HTTP binding.
export function readEditorialPayload(repository,id){
  const record=repository.load(id),p=record?.context?.production_proposal;
  const ref=p?.resumption_context?.state_ref;
  if(p?.producer_ref!=='living-book.editorial-judgment'||p.privacy!=='private'||
     p.resumption_context?.mode!=='referential'||typeof ref!=='string')return null;
  const match=ref.match(/^editorial-intent:([a-f0-9-]+):sha256:([a-f0-9]{64})$/i);
  if(!match)return null;
  const source=attachment(repository,id,ref,match[2]);
  return source.status==='present'&&source.state?.id===match[1]?source.state:null;
}

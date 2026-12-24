/**
 * Project a durable wake request from an accepted ChatGPT browser MCP result.
 * This is an event for the EXISTING COP scheduler, never a second scheduler,
 * execution grant, or assertion that a new conversational turn was submitted.
 */
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {continuationContextFromRecords,observeContinuationResult} from '../../../inseme/packages/cop-core/src/continuation-result.js';

// Identify the existing atomic MCP receipt, not any event that happens to
// contain a candidate answer. The authoritative journal is the source;
// no credentials or new caller assertions are reconstructed from it.
export function isCommittedMcpObservation(event){
  const p=event?.payload,c=p?.candidate_result,id=c?.continuation_id;
  return p?.surface==='mcp'&&typeof id==='string'&&id&&
    event.topic?.id==='continuation:'+id&&
    typeof event.actor_ref==='string'&&/^agent:jhn(?:$|[:/])/.test(event.actor_ref)&&
    typeof p.attempt_id==='string'&&p.attempt_id&&
    typeof p.submission_idempotency_key==='string'&&p.submission_idempotency_key&&
    p.observation_id==='mcp:'+id+':'+p.attempt_id+':'+p.submission_idempotency_key&&
    event.idempotency_key===JSON.stringify(['mcp-result',event.actor_ref,id,p.attempt_id,p.submission_idempotency_key])&&
    p.result_digest===hashPayload(c);
}

// Shared receiver/resident seam. Only call under the already configured
// canonical result-processing authority. Recognition is serialized against
// competing observations; settlement and wake use their existing identities.
export function advanceCommittedChatgptReturn({store,observation_ref,budget_id}={}){
  const fail=error=>({ok:false,error});
  const initial=store.eventByIdempotency(observation_ref);
  if(!isCommittedMcpObservation(initial))return fail('canonical_mcp_observation_required');
  const topic=initial.topic.id,id=initial.payload.candidate_result.continuation_id;
  if(store.auditTopicCommitment(topic)?.ok!==true||
     store.auditTopicCommitment('execution-budget:'+budget_id)?.ok!==true)
    return fail('canonical_return_commitment_invalid');
  const recognized=store.transaction(tx=>{
    const observation=tx.eventByIdempotency(observation_ref);
    if(!isCommittedMcpObservation(observation)||observation.event_id!==initial.event_id)
      throw Error('canonical_mcp_observation_changed');
    const rows=tx.listTopic(topic);
    const declarations=rows.filter(e=>e.payload?.profile==='cop/continuation');
    const results=rows.filter(e=>e.payload?.profile==='cop.continuation-result/v1');
    const context=continuationContextFromRecords(declarations,results);
    const continuation=context.continuations[id];
    if(continuation?.provider!=='chatgpt'||continuation.channel!=='browser'||
       continuation.resumeTo!=='handler:chatgpt-browser-result-observer'||
       continuation.attempt_id!==observation.payload.attempt_id||
       continuation.execution_binding_ref!==observation.payload.execution_binding_ref||
       !continuation.budget_reservation_id)
      throw Error('canonical_browser_return_binding_required');
    const report=observeContinuationResult(observation,context);
    for(const event of report.proposed_events){
      const appended=tx.append(event);
      if(!appended.ok)throw Error(appended.error||'recognition_commit_failed');
    }
    const returned=tx.listTopic(topic).find(e=>e.payload?.profile==='cop.continuation-result/v1'&&
      e.payload.phase==='returned'&&e.payload.observation_key===report.observation_key);
    return {continuation,returned};
  });
  if(!recognized.ok)return fail(recognized.error);
  const {continuation,returned}=recognized.value;
  if(!returned)return {ok:true,status:'not_returned'};
  const settlementKey='chatgpt-browser:'+id+':settled';
  const previous=store.eventByIdempotency('execution-budget:settle:'+budget_id+':'+settlementKey);
  if(previous){
    if(previous.topic?.id!=='execution-budget:'+budget_id||
       previous.event_type!=='ExecutionBudgetSettlement'||
       previous.payload?.reservation_id!==continuation.budget_reservation_id||
       previous.payload?.usage?.max_steps!==1)
      return fail('canonical_return_settlement_mismatch');
  }else{
    const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
    const settled=ledger.settle({reservation_id:continuation.budget_reservation_id,
      expected_version:ledger.snapshot().version,idempotency_key:settlementKey,usage:{max_steps:1}});
    if(!settled.ok)return fail(settled.error||'chatgpt_result_budget_settlement_failed');
  }
  const wake=recordChatgptReturnWake({store,continuation,returned,budget_id});
  if(!wake.ok)return fail(wake.error||'chatgpt_scheduler_wake_failed');
  return {ok:true,status:'returned',continuation,returned,wake};
}

export function recordChatgptReturnWake({store,continuation,returned,budget_id}={}){
  const id=continuation?.continuation_id;
  if(!store||typeof store.append!=='function'||
      typeof store.eventByIdempotency!=='function'||
      !id||!budget_id||!continuation.budget_reservation_id||
      continuation.provider!=='chatgpt'||
      continuation.channel!=='browser'||
      returned?.payload?.profile!=='cop.continuation-result/v1'||
      returned.payload.phase!=='returned'||
      returned.payload.continuation_id!==id)
    return {ok:false,error:'canonical_return_required'};
  const settlement=store.listTopic('execution-budget:'+budget_id).find(e=>
    e.event_type==='ExecutionBudgetSettlement' &&
    e.payload?.reservation_id===continuation.budget_reservation_id);
  if(!settlement)return {ok:false,error:'settlement_required'};
  const key='chatgpt-browser:'+id+':scheduler-wake';
  const existing=store.eventByIdempotency(key);
  if(existing)return {ok:true,duplicate:true,receipt_ref:existing.idempotency_key};
  const recorded=store.append({
    topic_id:'continuation:'+id,
    event_type:'cop.event/v1',
    actor_id:'cop:chatgpt-result-observer',
    subject_ref:'continuation:'+id,
    visibility:'restricted',
    epistemic_status:'observed',
    idempotency_key:key,
    causal_refs:[returned.idempotency_key,settlement.idempotency_key].filter(Boolean),
    payload:{
      profile:'cop.continuation-scheduler-wake/v1',
      phase:'pending_scheduler_review',
      continuation_id:id,
      returned_receipt_ref:returned.idempotency_key,
      parent_packet_status:'open',
      requires_next_step_authority:true,
      dispatch_permitted:false,
    },
  });
  if(!recorded.ok)return {ok:false,error:recorded.error||'wake_commit_failed'};
  return {ok:true,duplicate:false,receipt_ref:key};
}

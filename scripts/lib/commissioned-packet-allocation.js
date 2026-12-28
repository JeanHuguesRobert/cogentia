/** Read-only validation of the existing commissioned work allocation.
 * The context must come from the trusted commissioned-work dispatcher, not
 * a packet or client. This is neither a mandate verifier nor a new grant.
 * The current claimed MCP Task phase is deliberately required; durable
 * continuation ownership outside that phase needs its own lifecycle proof.
 */
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {workAuthorityAllows} from './work-commissioning-contract.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {validNormalWorkRoute} from './commissioned-work-routes.js';
import {commissionedEffectiveVersion} from './commissioned-mandate-continuity.mjs';

// Optional provenance projection, never a new admission condition. The
// caller has already checked the packet, assignment, budget and route.
// Bind the purpose to the committed request rather than a new agent label.
// A technical target is not a semantic domain classification.
export function projectCommissionedMissionEvidence(creation,route){
 try{
  const request=creation?.args?.request,work=creation?.access_context;
  const evidence=work?.commissioning_evidence;
  if(!request||typeof request.purpose!=='string'||!request.purpose.trim()||
     typeof request.work_ref!=='string'||!request.work_ref||
     evidence?.scheme!=='supabase_authenticated_owner_work_intent/v1'||
     evidence.source_work_ref!==request.work_ref||
     evidence.source_issue_id!==request.source_issue_id||
     !/^sha256:[a-f0-9]{64}$/.test(evidence.plan_hash||'')||
     hashPayload(request)!==work.request_hash||
     !validNormalWorkRoute(route))return null;
  const {capability,target,provider,execution_mode}=request.first_act??{};
  const routes=request.routes??(request.route?[request.route]:[{capability,target,provider,execution_mode}]);
  if(!Array.isArray(routes)||!routes.some(r=>validNormalWorkRoute(r)&&hashPayload(r)===hashPayload(route)))return null;
  return {schema:'cogentia.commissioned-mission-evidence/v1',
   source_ref:request.work_ref,request_hash:work.request_hash,plan_hash:evidence.plan_hash,
   purpose_ref:'purpose:'+hashPayload({work_ref:request.work_ref,purpose:request.purpose}),
   target_ref:route.target,route_hash:hashPayload(route),
   semantic_effect_classification:'not_evaluated'};
 }catch{return null}
}

export function inspectCommissionedPacketAllocation({rootStore,context:c,packet_ref,actor_ref,principal_ref,mandate_ref,mandate_version,capability,target,provider,execution_mode,budget_id}={}){
 try{
  if(!c || c.budget_id===budget_id || c.budget_id!=="budget:"+packet_ref ||
     typeof c.primary_store_id!=="string" || !c.primary_store_id ||
     typeof c.store?.auditTopicCommitment!=="function")return null;
  const topic="packet:"+packet_ref;
  const history=c.store.listTopic(topic);
  const creation=history[0]?.payload;
  const created=creation?.packet;
  const work=creation?.access_context;
  const assignment=projectPacketWorkAssignment(c.store,{packet_ref:topic});
  const taskPhase=history.findLast(e=>e.payload?.profile==="cogentia.mcp-tasks-cop-pilot/v1"&&
    ["claimed","input_required","input_received","cancel_requested","completed","failed","cancelled",
     "reconciliation_required"].includes(e.payload.phase))?.payload.phase;
  const primary=created?.placements?.filter(p=>p.is_primary===true);
  if(created?.packet_id!==packet_ref || primary?.length!==1 ||
     primary[0].store_id!==c.primary_store_id ||
     c.store.auditTopicCommitment(topic)?.ok!==true ||
     c.store.auditTopicCommitment("execution-budget:"+c.budget_id)?.ok!==true)return null;
  // The canonical commissioning and responsibility, not the handler
  // name or the transport's owner string, identify this work.
  if(work?.schema!=="cogentia.work-commissioning/v1"||
     work.principal_ref!==principal_ref||
     work.authority?.mandate_ref!==mandate_ref||
     commissionedEffectiveVersion(rootStore,mandate_ref,work.authority?.version)!==mandate_version||
     !workAuthorityAllows(work.authority,capability)||
     work.funding?.parent_budget_ref!==budget_id||
     assignment.ok!==true||assignment.status!=="assigned"||
     assignment.responsible_agent_ref!==actor_ref||
     taskPhase!=="claimed")return null;
  const l=createEventSourcedExecutionBudgetLedger({store:c.store,budget_id:c.budget_id,require_authority_grant:true});
  const b=l.snapshot();
  const events=rootStore.listTopic("execution-budget:"+budget_id);
  const a=events.find(e=>e.event_type==="ExecutionBudgetReservation"&&
    e.payload?.reservation?.reservation_id===c.allocation_ref)?.payload?.reservation;
  if(!b.has_grant||b.mandate_ref!==mandate_ref||
     Object.keys(b.limits||{}).length!==1||!Number.isSafeInteger(b.limits.max_steps)||
     a?.idempotency_key!=="delegate:"+c.budget_id+":"+packet_ref||
     a.demand?.max_steps!==b.limits.max_steps||
     work.funding?.allocation?.max_steps!==b.limits.max_steps||
     events.some(e=>["ExecutionBudgetSettlement","ExecutionBudgetRelease"].includes(e.event_type)&&
       e.payload?.reservation_id===c.allocation_ref)||
     c.store.listTopic("execution-budget:"+c.budget_id).some(e=>e.event_type==="ExecutionBudgetSeal"))
    return null;
  const mission_evidence=projectCommissionedMissionEvidence(creation,{capability,target,provider,execution_mode});
  return {context:c,ledger:l,assignment_revision:assignment.revision,
    assignment_ref:assignment.receipt_ref,...(mission_evidence?{mission_evidence}:{})};
 }catch{return null}
}

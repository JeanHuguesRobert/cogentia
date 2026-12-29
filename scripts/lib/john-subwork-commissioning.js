/** First bounded recursive-work admission: John commissions an already
 * mandated member out of one of his funded works. No child mandate is
 * issued here; the independently verified child-issuer adapter is required.
 * No production surface is enabled by importing this module. */
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {projectLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {buildWorkCommissioningContract,workAuthorityAllows} from './work-commissioning-contract.js';
import {validNormalWorkRoute,routeInSignedScope,exactKeys} from './commissioned-work-routes.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {commissionedEffectiveVersion} from './commissioned-mandate-continuity.mjs';
import {createCopMcpTasksPilot,stableMcpWorkTaskId,packetRefForMcpTask} from './mcp-tasks-cop-pilot.mjs';

const ROOT='mandate:jhn:john-root',PRINCIPAL='principal:jhn',JOHN='agent:jhn';
const TOOL='cogentia_work_turn',NAMESPACE='cogentia_host_process_run';
const deny=(error,extra={})=>({ok:false,error,grants_authority:false,...extra});
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const brief=x=>typeof x==='string'&&x.trim()&&x.length<=2048;
const packet=x=>typeof x==='string'&&/^pkt-mcp-[0-9a-f-]{36}$/.test(x);
const agent=x=>typeof x==='string'&&/^agent:[A-Za-z0-9_.:/-]{1,200}$/.test(x);
const mandateRef=x=>typeof x==='string'&&/^mandate:[A-Za-z0-9_.:/-]{1,200}$/.test(x);

/** The signed v1 depth is historical authority, not mutable amendment
 * metadata. Verify both the root proof and the current entire lineage. */
export function verifiedJohnDelegationDepth({store,verifyIssuer}={}){
 try{
   const current=resolveMandate(store,ROOT);
   const initial=store.listTopic('mandate:'+ROOT).find(e=>e.payload?.kind==='MandateDeclaration'&&e.payload.version==='v1')?.payload;
   if(!current||!initial)return deny('delegation_root_missing');
   for(const m of [initial,current]){
     const p=verifyIssuer({store,mandate:m,mandate_ref:ROOT});
     if(p?.verified!==true||p.principal_ref!==PRINCIPAL||p.mandate_ref!==ROOT)
       return deny('delegation_root_issuer_unverified');
   }
   const depth=initial.metadata?.max_delegation_depth;
   if(!Number.isSafeInteger(depth)||depth<0)return deny('delegation_depth_unverified');
   return {ok:true,max_delegation_depth:depth,mandate_version:current.version};
 }catch{return deny('delegation_root_issuer_unverified')}
}

export function createJohnSubworkCommissioner({rootStore,packetStore,primaryStoreId,
 resolveParentContext,verifyIssuer,verifyChildIssuer,handler,now=()=>new Date()}={}){
 if(rootStore?.kind!=='sqlite'||packetStore?.kind!=='sqlite'||rootStore===packetStore||
    !/^sqlite:[A-Za-z0-9:._-]+$/.test(primaryStoreId||'')||
    [resolveParentContext,verifyIssuer,verifyChildIssuer,handler].some(f=>typeof f!=='function'))
   throw TypeError('trusted_subwork_dependencies_required');
 const ledger=id=>createEventSourcedExecutionBudgetLedger({store:packetStore,budget_id:id,require_authority_grant:true});
 function inspect({auth,request}={}){
   if(!isResolvedCallerAuth(auth)||auth.auth!=='jhn'||auth.allowMutate!==true||
      auth.actor!==JOHN||auth.principal_ref!==PRINCIPAL||auth.mandate_ref!=='mandate:chatgpt-corpus-coding')
     return deny('subwork_authenticated_commissioner_required');
   if(!exactKeys(request,['parent_packet_ref','order_id','responsible_agent_ref','mandate_ref',
      'mandate_version','purpose','completion','routes','valid_until','allocation'])||
      !packet(request.parent_packet_ref)||!agent(request.responsible_agent_ref)||
      request.responsible_agent_ref===JOHN||!mandateRef(request.mandate_ref)||request.mandate_ref===ROOT||
      !/^v[1-9]\d*$/.test(request.mandate_version||'')||!brief(request.purpose)||!brief(request.completion)||
      !/^[A-Za-z0-9_.:-]{1,80}$/.test(request.order_id||'')||!iso(request.valid_until)||
      !Array.isArray(request.routes)||!request.routes.length||request.routes.length>16||
      !request.routes.every(validNormalWorkRoute)||new Set(request.routes.map(hashPayload)).size!==request.routes.length||
      !exactKeys(request.allocation,['max_steps'])||!Number.isSafeInteger(request.allocation.max_steps)||
      request.allocation.max_steps<1)return deny('subwork_request_invalid');
   const at=now(),parentRef=request.parent_packet_ref,topic='packet:'+parentRef;
   const history=packetStore.listTopic(topic);
   const creation=history[0]?.payload,work=creation?.access_context;
   const phase=history.at(-1)?.payload?.phase;
   if(!['assigned','input_required'].includes(phase))
     return deny('subwork_parent_not_at_work_boundary');
   const root=resolveMandate(rootStore,ROOT),depth=verifiedJohnDelegationDepth({store:rootStore,verifyIssuer});
   if(!depth.ok||depth.max_delegation_depth<1)return deny(depth.error||'subdelegation_depth_exhausted');
   if(work?.parent_work_ref!==null||work?.principal_ref!==PRINCIPAL||
      work?.assignment?.responsible_agent_ref!==JOHN||work?.authority?.mandate_ref!==ROOT||
      !root?.version||commissionedEffectiveVersion(rootStore,ROOT,work?.authority?.version)!==root.version)
     return deny('subwork_root_parent_required');
   const context=resolveParentContext({packet_ref:parentRef,actor_ref:JOHN,principal_ref:PRINCIPAL,
       mandate_ref:ROOT,mandate_version:root.version});
   if(!context||context.store!==packetStore||context.budget_id!=='budget:'+parentRef||
      context.primary_store_id!==primaryStoreId)return deny('subwork_parent_unavailable');
   const parentRequest=creation.args?.request;
   const routes=parentRequest?.routes??(parentRequest?.route?[parentRequest.route]:[]);
   const parentDeadline=Math.min(Date.parse(parentRequest?.turn_policy?.valid_until??''),
     Date.parse(root.valid_until),parentRequest?.temporal_window?Date.parse(parentRequest.temporal_window.review_at):Infinity);
   if(!Number.isFinite(parentDeadline)||Date.parse(request.valid_until)>parentDeadline||
      Date.parse(request.valid_until)<=at.getTime())return deny('subwork_deadline_outside_parent');
   if(!request.routes.every(route=>workAuthorityAllows(work.authority,route.capability)&&
      routes.some(p=>hashPayload(p)===hashPayload(route))&&routeInSignedScope(root.scope,route)))
     return deny('subwork_route_outside_parent');
   const member=projectLogicalAgent(rootStore,{agent_ref:request.responsible_agent_ref});
   if(!member.ok||!member.exists||member.status!=='available'||member.reports_to!==JOHN||
      member.twin_root_ref!=='twin:jhn')return deny('subwork_member_unavailable');
   const child=resolveMandate(rootStore,request.mandate_ref);
   if(!child||child.version!==request.mandate_version||child.parent_mandate_ref!==ROOT||
      child.principal_ref!==PRINCIPAL||child.logical_agent_ref!==request.responsible_agent_ref)
     return deny('subwork_child_mandate_unavailable');
   let proof;try{proof=verifyChildIssuer({store:rootStore,mandate:child,mandate_ref:request.mandate_ref,
     parent_mandate:root});}catch{return deny('subwork_child_issuer_unverified')}
   if(proof?.verified!==true||proof.principal_ref!==PRINCIPAL||proof.mandate_ref!==child.mandate_id||
      proof.issuer_agent_ref!==JOHN||proof.parent_mandate_ref!==ROOT||proof.parent_mandate_version!==root.version||
      proof.delegation_depth!==1)return deny('subwork_child_issuer_unverified');
   const capabilities=[...new Set(request.routes.map(r=>r.capability))];
   const allowed=child.scope?.allowed_actions,forbidden=child.scope?.forbidden_actions;
   if(!Array.isArray(allowed)||!Array.isArray(forbidden)||!Array.isArray(root.scope?.forbidden_actions)||
      allowed.some(c=>!root.scope.allowed_actions.includes(c)||root.scope.forbidden_actions.includes(c))||
      root.scope.forbidden_actions.some(c=>!forbidden.includes(c))||
      !Number.isFinite(Date.parse(child.valid_from))||Date.parse(child.valid_from)<Date.parse(root.valid_from)||
      !Number.isFinite(Date.parse(child.valid_until))||Date.parse(child.valid_until)<Date.parse(request.valid_until)||
      Date.parse(child.valid_until)>Date.parse(root.valid_until)||
      !exactKeys(child.scope.budget_ceiling,['max_steps'])||
      !Number.isSafeInteger(child.scope.budget_ceiling.max_steps)||
      child.scope.budget_ceiling.max_steps<request.allocation.max_steps||
      child.scope.budget_ceiling.max_steps>root.scope.budget_ceiling.max_steps)
     return deny('subwork_child_scope_not_attenuated');
   for(const cap of capabilities){
     for(const [m,actor] of [[root,JOHN],[child,request.responsible_agent_ref]]){
       const v=evaluateMandate(rootStore,{mandate_ref:m.mandate_id,version_pin:m.version,
         expected_principal_ref:PRINCIPAL,expected_actor_ref:actor,capability:cap,demand:request.allocation,at_time:at});
       if(!v.granted)return deny(v.error||'subwork_mandate_denied');
     }
   }
   if(!request.routes.every(route=>routeInSignedScope(child.scope,route)))
     return deny('subwork_child_route_not_authorized');
   const parentBudget=ledger(context.budget_id),balance=parentBudget.snapshot();
   if(!balance.has_grant||balance.mandate_ref!==ROOT)return deny('subwork_parent_budget_unverified');
   const requestHash=hashPayload(request);
   const submission_key='subwork:'+hashPayload({parentRef,order_id:request.order_id,
     responsible_agent_ref:request.responsible_agent_ref}).slice(7);
   const built=buildWorkCommissioningContract({intent:{submission_key,request_hash:requestHash,
     principal_ref:PRINCIPAL,responsible_agent_ref:request.responsible_agent_ref,capabilities,
     mandate_ref:child.mandate_id,mandate_version:child.version,parent_budget_ref:context.budget_id,
     allocation:request.allocation},context:{verified:true,principal_ref:PRINCIPAL,request_hash:requestHash,
     requesting_agent_ref:JOHN,commissioned_by_agent_ref:JOHN,parent_work_ref:topic,
     commissioning_ref:topic,destination_ref:'destination:'+parentRef,recipient_ref:JOHN,
     twin_ref:'twin:jhn',result_visibility:'restricted'}});
   if(!built.ok)return built;
   const taskId=stableMcpWorkTaskId('jhn:'+request.responsible_agent_ref,NAMESPACE,submission_key);
   const childRef=packetRefForMcpTask(taskId),budgetId='budget:'+childRef;
   const prior=packetStore.listTopic('packet:'+childRef)[0]?.payload;
   // A retry preserves the original creation and allocation. Only the
   // historical parent version may differ from today's effective version;
   // every other field must still match the independently admitted order.
   const historicalParentVersion=prior?.access_context?.commissioning_evidence?.parent_mandate_version;
   if(prior&&(!historicalParentVersion||
      commissionedEffectiveVersion(rootStore,ROOT,historicalParentVersion)!==root.version||
      packetStore.auditTopicCommitment('packet:'+childRef)?.ok!==true))
     return deny('subwork_submission_conflict');
   const access_context={...built.contract,commissioning_evidence:{
     scheme:'verified_agent_subwork_intent/v1',parent_packet_ref:parentRef,parent_mandate_ref:ROOT,
     parent_mandate_version:prior?historicalParentVersion:root.version,delegation_depth:1,request_hash:requestHash}};
   if(prior&&hashPayload(prior.access_context)!==hashPayload(access_context))
     return deny('subwork_submission_conflict');
   const parentRows=packetStore.listTopic('execution-budget:'+context.budget_id);
   const reserved=parentRows.find(e=>e.event_type==='ExecutionBudgetReservation'&&
     e.payload?.reservation?.idempotency_key==='delegate:'+budgetId+':'+childRef)?.payload?.reservation;
   if(reserved&&parentRows.some(e=>['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type)&&
      e.payload?.reservation_id===reserved.reservation_id)||
      packetStore.listTopic('execution-budget:'+budgetId).some(e=>e.event_type==='ExecutionBudgetSeal'))
     return deny('subwork_allocation_already_closed');
   if(!reserved&&balance.available.max_steps<request.allocation.max_steps)return deny('subwork_parent_budget_unavailable');
   return {ok:true,taskId,childRef,budgetId,parentBudget,access_context,
     admission:{admitted:true,submission_key,assignment:built.assignment,access_context},grants_authority:false};
 }
 async function commission(input={}){
   const frozen={auth:input.auth,request:structuredClone(input.request)};
   const first=inspect(frozen);if(!first.ok)return first;
   const pilot=createCopMcpTasksPilot({store:packetStore,toolName:TOOL,submissionNamespace:NAMESPACE,
      primaryStoreId,ownerInstanceRef:'instance:jhn-subwork',handler,
      prepareCreation:()=>{throw Error('subwork_host_admission_required')}});
   let created;try{created=await pilot.createDelegatedCommissioned({
      args:{request:frozen.request},admission:first.admission});}
   catch(e){return deny(e.message||'subwork_creation_failed')}
   if(created.taskId!==first.taskId||created.status!=='working')return deny('subwork_not_open');
   const fresh=inspect(frozen);
   if(!fresh.ok)return {...fresh,packet_ref:first.childRef,created:true,funded:false};
   let funded;try{funded=reserveEventSourcedDelegatedBudget({store:packetStore,
     child_source_ref:primaryStoreId+'#'+fresh.childRef,parent_ledger:fresh.parentBudget,
     child_budget_id:fresh.budgetId,child_mandate_ref:frozen.request.mandate_ref,
     principal_ref:PRINCIPAL,allocation:frozen.request.allocation,idempotency_key:fresh.childRef});}
   catch{return deny('subwork_funding_requires_reconciliation',{packet_ref:fresh.childRef,created:true,funded:false})}
   if(!funded.ok)return deny(funded.error||'subwork_funding_failed',{packet_ref:fresh.childRef,created:true,funded:false});
   return {ok:true,packet_ref:fresh.childRef,task_id:fresh.taskId,budget_id:fresh.budgetId,
      parent_budget_ref:fresh.access_context.funding.parent_budget_ref,
      allocation_ref:funded.reservation.reservation_id,allocation:frozen.request.allocation,
      funded:true,duplicate:created.duplicate===true,grants_authority:false};
 }
 return Object.freeze({commission});
}

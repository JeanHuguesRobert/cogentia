/** Existing GitHub work -> canonical COP Task and delegated funding.
 * The host supplies the exact reviewed plan, separate live Principal session
 * verifier, branded agent identity and existing signed mandate verifier.
 * No new mandate, issuer, external execution surface or source registry.
 */
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {openExistingJohnCopStore} from './john-cop-existing-store.js';
import {isResolvedCallerAuth} from './cogentia-mcp-auth.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {buildManualJudgmentPrompt,inspectManualJudgmentReturn} from './conversational-judgment-text.js';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {projectEventCondition} from './continuation-event-wait.js';
import {buildWorkCommissioningContract,validWorkEventCondition} from './work-commissioning-contract.js';
import {projectNasaWork} from './nasa-work-projection.js';
import {splitWorkPlanCatalog} from './work-plan-catalog.js';
import {HOST_PROCESS,exactKeys,validNormalWorkRoute,routeInSignedScope,normalizeWorkAct} from './commissioned-work-routes.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {commissionedEffectiveVersion} from './commissioned-mandate-continuity.mjs';
import {createCopMcpTasksPilot,packetRefForMcpTask,stableMcpWorkTaskId,normalizeTemporalWindow,temporalWorkEligibility} from './mcp-tasks-cop-pilot.mjs';
import {STANDING_MANDATE_REF,STANDING_BUDGET_ID,STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';

const deny=(error,details={})=>({ok:false,error,grants_authority:false,...details});
const LEGACY_TOOL='cogentia_host_process_run';
// Preserve the original stable work identity namespace across surface migrations.
const toolNameFor=r=>r?.routes?'cogentia_work_turn':LEGACY_TOOL;
const source=/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[1-9][0-9]*$/;
const ref=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:/@-]{1,255}$/.test(x);
const TURN_POLICY='agent_selected_normal/v1';
const turnPolicy=p=>exactKeys(p,['kind','valid_until'])&&p.kind===TURN_POLICY&&
 typeof p.valid_until==='string'&&Number.isFinite(Date.parse(p.valid_until))&&
 new Date(p.valid_until).toISOString()===p.valid_until;
// Optional window is part of the reviewed request hash. Preserve old
// commissions byte-for-byte; do not invent a date for historical work.
function validReviewedRequest(r){
 if(!r||typeof r!=='object')return false;
 const {temporal_window,event_condition,wake_act,...base}=r;
 if(Object.hasOwn(r,'event_condition')&&(!validWorkEventCondition(event_condition)||
    Object.hasOwn(r,'temporal_window')||!wake_act||!turnPolicy(r.turn_policy)||
    Date.parse(event_condition.review_at)>Date.parse(r.turn_policy.valid_until)))return false;
 if(Object.hasOwn(r,'temporal_window')){
   try{if(!normalizeTemporalWindow(temporal_window))return false}catch{return false}
   // The legacy single-act path cannot close unspent funding after an
   // elapsed review. Only opt in through the existing multi-turn lifecycle.
   if(!turnPolicy(r.turn_policy)||Date.parse(temporal_window.review_at)>Date.parse(r.turn_policy.valid_until))return false;
 }
 if(Object.hasOwn(r,'wake_act')){
   if((!r.temporal_window&&!r.event_condition)||!exactKeys(wake_act,['capability','arguments'])||
      !routesOf(r).some(route=>route.capability===wake_act.capability&&normalizeWorkAct(route,wake_act.arguments)))
     return false;
 }
 return exactKeys(base,['work_ref','source_issue_id','purpose','first_act','completion'])||
   ((exactKeys(base,['work_ref','source_issue_id','purpose','route','completion','turn_policy'])||
     exactKeys(base,['work_ref','source_issue_id','purpose','routes','completion','turn_policy']))&&turnPolicy(r.turn_policy));
}
const WAKE_TURN_ID='scheduled-first-act';
const turnId=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
const routesOf=r=>{
 if(r.routes)return r.routes;
 if(r.route)return [r.route];
 const {capability,target,provider,execution_mode}=r.first_act??{};
 return [{capability,target,provider,execution_mode}];
};
const capabilitiesOf=i=>i.capabilities??[i.capability];
const authorityMatches=(a,i)=>hashPayload(a)===hashPayload({mandate_ref:i.mandate_ref,
 version:i.mandate_version,...(i.capabilities?{capabilities:i.capabilities}:{capability:i.capability})});
const validRoutes=(r,i)=>{
 if(r.routes!==undefined){
   return r.turn_policy&&Array.isArray(r.routes)&&r.routes.length>=1&&r.routes.length<=16&&
     r.routes.every(validNormalWorkRoute)&&new Set(r.routes.map(hashPayload)).size===r.routes.length&&
     Array.isArray(i?.capabilities)&&hashPayload(i.capabilities)===hashPayload([...new Set(r.routes.map(x=>x.capability))]);
 }
 if(r.route)return r.route.capability===HOST_PROCESS&&validNormalWorkRoute(r.route)&&i?.capability===HOST_PROCESS;
 const {capability,...act}=r.first_act??{};
 return capability===HOST_PROCESS&&i?.capability===HOST_PROCESS&&!!normalizeWorkAct(routesOf(r)[0],act);
};


// A host-owned plan is immutable for the lifetime of this adapter; no
// command, budget, actor or permission is taken from the confirmation body.
export function createWorkCommissioner({
 rootStore,packetStore,primaryStoreId,ownerInstanceRef,verifyIssuer,
 authenticatePrincipal,plan,sourceRef,handler,now=()=>new Date(),
}={}){
 if(rootStore?.kind!=='sqlite'||packetStore?.kind!=='sqlite'||rootStore===packetStore||
    typeof verifyIssuer!=='function'||typeof authenticatePrincipal!=='function'||
    typeof handler!=='function'||!ref(sourceRef))
   throw TypeError('trusted_work_commissioning_dependencies_required');
 const reviewed=structuredClone(plan),r=reviewed?.request,i=reviewed?.intent;
 if(!exactKeys(reviewed,['request','intent'])||
    !validReviewedRequest(r)||
    !source.test(r.work_ref)||sourceRef!==r.work_ref||typeof r.source_issue_id!=='string'||!r.source_issue_id||
    typeof r.purpose!=='string'||!r.purpose.trim()||typeof r.completion!=='string'||!r.completion.trim()||
    !validRoutes(r,i)||
    !exactKeys(i,['submission_key','request_hash','principal_ref','responsible_agent_ref',r.routes?'capabilities':'capability','mandate_ref','mandate_version','parent_budget_ref','allocation'])||
    i.request_hash!==hashPayload(r)||i.principal_ref!=='principal:jhn'||i.responsible_agent_ref!=='agent:jhn'||
    i.mandate_ref!==STANDING_MANDATE_REF||i.parent_budget_ref!==STANDING_BUDGET_ID||
    !exactKeys(i.allocation,['max_steps'])||!Number.isSafeInteger(i.allocation.max_steps)||i.allocation.max_steps<1)
   throw TypeError('reviewed_work_plan_invalid');
 const plan_hash=hashPayload(reviewed);
 const parent=()=>createEventSourcedExecutionBudgetLedger({store:rootStore,
   budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
 const budgetKey=packet=>'delegate:budget:'+packet+':'+packet;
 function inspectAuthority(auth,{directPrincipal=false}={}){
   const mandate=resolveMandate(rootStore,STANDING_MANDATE_REF);
   if((!directPrincipal&&auth?.actor!==i.responsible_agent_ref)||mandate?.version!==i.mandate_version)
     return deny('work_identity_or_mandate_changed');
   if(directPrincipal){
     // Commissioning is a human act. Verify the existing agent mandate
     // without pretending the human session is an agent bearer.
     const proof=verifyIssuer({mandate,mandate_ref:i.mandate_ref,store:rootStore});
     const grants=capabilitiesOf(i).map(capability=>evaluateMandate(rootStore,{mandate_ref:i.mandate_ref,
       version_pin:i.mandate_version,expected_principal_ref:i.principal_ref,
       expected_actor_ref:i.responsible_agent_ref,capability,at_time:now()}));
     const budget=parent().snapshot();
     if(proof?.verified!==true||proof.principal_ref!==i.principal_ref||
        proof.mandate_ref!==i.mandate_ref||grants.some(g=>g?.granted!==true)||
        budget.has_grant!==true||budget.mandate_ref!==i.mandate_ref||
        !Number.isSafeInteger(mandate.scope?.budget_ceiling?.max_steps)||
        budget.limits?.max_steps>mandate.scope.budget_ceiling.max_steps)
       return deny('work_mandate_denied');
   }else{
     for(const capability of capabilitiesOf(i)){
       const p=assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,ledger:parent(),
         mandate_ref:i.mandate_ref,version_pin:i.mandate_version,capability,
         transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()});
       if(!p.preflight_ok)return deny(p.error||'work_mandate_denied');
     }
   }
   // Reuse the already signed general normal profile. Diagnostic-only
   // mandates do not get upgraded by commissioning a general work order.
   if(!routesOf(r).every(route=>routeInSignedScope(mandate.scope,route)))
     return deny('work_general_normal_scope_missing');
   return {ok:true};
 }
 function allocationFor(packet){
   const rows=rootStore.listTopic('execution-budget:'+STANDING_BUDGET_ID);
   return rows.find(e=>e.event_type==='ExecutionBudgetReservation'&&
     e.payload?.reservation?.idempotency_key===budgetKey(packet))?.payload?.reservation??null;
 }
 function reserve(packet){
   return reserveEventSourcedDelegatedBudget({store:rootStore,child_store:packetStore,
     child_source_ref:primaryStoreId+'#'+packet,parent_ledger:parent(),
     child_budget_id:'budget:'+packet,child_mandate_ref:i.mandate_ref,
     principal_ref:i.principal_ref,allocation:i.allocation,idempotency_key:packet});
 }
 async function commission({session,auth,presented_plan_hash}={},directPrincipal=false){
     if(presented_plan_hash!==plan_hash)return deny('work_plan_hash_mismatch');
     if(r.turn_policy&&Date.parse(r.turn_policy.valid_until)<=now().getTime())return deny('work_turn_policy_expired');
     if(temporalWorkEligibility(r.temporal_window,now().getTime())==='temporal_review_required'||
        (r.event_condition&&Date.parse(r.event_condition.review_at)<=now().getTime()))
       return deny('work_temporal_review_required');
     let identity;
     try{identity=await authenticatePrincipal({session})}catch{return deny('principal_session_unverified')}
     if(identity?.ok!==true||identity.authenticated!==true||identity.principal_ref!==i.principal_ref)
       return deny('principal_session_unverified');
     const authority=inspectAuthority(auth,{directPrincipal});
     if(!authority.ok)return authority;
     const built=buildWorkCommissioningContract({intent:i,context:{
       verified:true,principal_ref:identity.principal_ref,request_hash:i.request_hash,
       ...(directPrincipal?{requesting_principal_ref:identity.principal_ref}:{requesting_agent_ref:auth.actor}),
       commissioned_by_principal_ref:identity.principal_ref,
       commissioning_ref:sourceRef,destination_ref:'destination:jhn:work',recipient_ref:i.principal_ref,
       result_visibility:'restricted',
       ...(r.temporal_window?{temporal_window:r.temporal_window}:{}),
       ...(r.event_condition?{event_condition:r.event_condition}:{}),
     }});
     if(!built.ok)return deny(built.error);
     // This is the authenticated decision recorded atomically with the
     // canonical creation and assignment. Never persist the session/token.
     const access_context={...built.contract,commissioning_evidence:{
       scheme:'supabase_authenticated_owner_work_intent/v1',plan_hash,
       source_work_ref:r.work_ref,source_issue_id:r.source_issue_id,source_ref:sourceRef,
     }};
     const pilot=createCopMcpTasksPilot({store:packetStore,toolName:toolNameFor(r),submissionNamespace:LEGACY_TOOL,
       primaryStoreId,ownerInstanceRef,handler,now:()=>now().getTime(),
       prepareCreation:()=>({admitted:true,submission_key:i.submission_key,
         assignment:built.assignment,access_context,
         ...(r.temporal_window?{temporal_window:r.temporal_window}:{})})});
     let task;
     try{
       task=directPrincipal?await pilot.createCommissioned({args:{request:r},admission:{
         admitted:true,submission_key:i.submission_key,assignment:built.assignment,access_context,
         ...(r.temporal_window?{temporal_window:r.temporal_window}:{})}})
         :await pilot.adapter.create({name:toolNameFor(r),args:{request:r},auth});
     }catch(e){return deny(e.message||'work_creation_failed')}
     const packet_ref=packetRefForMcpTask(task.taskId);
     const status=directPrincipal?task.status:(await pilot.adapter.get({taskId:task.taskId,auth})).status;
     if(status!=='working')return {ok:true,duplicate:true,task_id:task.taskId,packet_ref,
       status,grants_authority:false};
     if(temporalWorkEligibility(r.temporal_window,now().getTime())==='temporal_review_required'||
        (r.event_condition&&Date.parse(r.event_condition.review_at)<=now().getTime()))
       return deny('work_temporal_review_required',{packet_ref,created:true,funded:false});
     const fresh=inspectAuthority(auth,{directPrincipal});
     if(!fresh.ok)return deny(fresh.error,{packet_ref,created:true,funded:false});
     const existing=allocationFor(packet_ref);
     const childTopic='execution-budget:budget:'+packet_ref;
     if(packetStore.listTopic(childTopic).some(e=>e.event_type==='ExecutionBudgetSeal')||
        existing&&rootStore.listTopic('execution-budget:'+STANDING_BUDGET_ID).some(e=>
          ['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type)&&
          e.payload?.reservation_id===existing.reservation_id))
       return deny('work_allocation_already_closed',{packet_ref,created:true,funded:false});
     if(!existing&&parent().snapshot().available.max_steps<i.allocation.max_steps)
       return deny('work_budget_unavailable',{packet_ref,created:true,funded:false});
     let funding;
     try{funding=reserve(packet_ref)}
     catch{return deny('work_allocation_requires_reconciliation',{packet_ref,created:true,funded:false})}
     if(!funding.ok)return deny(funding.error||'work_allocation_failed',{packet_ref,created:true,funded:false});
     return {ok:true,task_id:task.taskId,packet_ref,plan_hash,duplicate:task.duplicate===true,
       funded:true,allocation_ref:funding.reservation.reservation_id,budget_id:'budget:'+packet_ref,
       allocation:{...i.allocation},grants_authority:false};
 }
 return Object.freeze({plan_hash,
   commission:input=>commission(input,false),
   // Only the trusted owner HTTP service calls this method. Agent auth
   // is checked separately at real Task dispatch, never synthesized here.
   commissionFromPrincipal:input=>commission(input,true),
 });
}

// Both existing services open the same explicit local source. Neither
// silently creates it, selects a path from client input or issues authority.
export function openConfiguredExistingWork(env=process.env){
 if(env.COGENTIA_JHN_WORK_COMMISSION_ENABLED!=='1')return null;
 const planPath=env.COGENTIA_JHN_WORK_COMMISSION_PLAN,localPath=env.COGENTIA_JHN_WORK_COMMISSION_STORE;
 const primaryStoreId=env.COGENTIA_JHN_WORK_COMMISSION_STORE_ID;
 if(!planPath||!localPath||!/^sqlite:[A-Za-z0-9:._-]+$/.test(primaryStoreId||''))
   throw Error('work_commission_configuration_missing');
 const path=realpathSync(localPath);
 if(path!==localPath||path==='/var/lib/cogentia/cop/john-root-v1.sqlite'||!statSync(path).isFile())
   throw Error('work_commission_distinct_store_required');
 const existing=openExistingJohnCopStore(path);
 if(!existing.ok)throw Error(existing.error);
 existing.close();
 // The consent service reads proposals at confirmation time. Replacing a
 // proposal file atomically does not restart either service or change an
 // already commissioned packet. The worker needs no proposal file at all.
 const getPlans=()=>{
   if(statSync(planPath).size>1024*1024)throw Error('work_plan_catalog_too_large');
   const raw=JSON.parse(readFileSync(planPath,'utf8'));
   return raw;
 };
 const packetStore=createSqliteCopEventStore(path);
 return {getPlans,packetStore,primaryStoreId,close(){packetStore.close()}};
}

/** Take charge of an already commissioned work through the existing agent
 * transport. The reference selects a work, not an authority. Dispatch
 * through the ordinary governed host router is exact for legacy plans and
 * bounded by the reviewed route and signed mandate for multi-turn plans.
 */
export function createCommissionedWorkRunner({rootStore,packetStore,primaryStoreId,
 plan,verifyIssuer,now=()=>new Date()}={}){
 const reviewed=structuredClone(plan),r=reviewed?.request,i=reviewed?.intent;
 // Reuse the plan validator with a verifier that cannot authenticate a human.
 // This construction is read-only; the worker never invokes commission().
 const validator=createWorkCommissioner({rootStore,packetStore,primaryStoreId,
   ownerInstanceRef:'instance:jhn-host-work',plan:reviewed,sourceRef:r?.work_ref,verifyIssuer,
   authenticatePrincipal:async()=>({ok:false}),handler:async()=>{throw Error('not_a_commissioner')},now});
 const taskId=stableMcpWorkTaskId('jhn:'+i.responsible_agent_ref,LEGACY_TOOL,i.submission_key);
 const packet_ref=packetRefForMcpTask(taskId),topic='packet:'+packet_ref,budget_id='budget:'+packet_ref;
 const parent=()=>createEventSourcedExecutionBudgetLedger({store:rootStore,
   budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
 const effectiveVersion=()=>commissionedEffectiveVersion(rootStore,i.mandate_ref,i.mandate_version);
 function verifiedWorkIdentity(){
   const first=packetStore.listTopic(topic)[0]?.payload;
   const c=first?.access_context,e=c?.commissioning_evidence;
   const assigned=projectPacketWorkAssignment(packetStore,{packet_ref:topic});
   if(first?.toolName!==toolNameFor(r)||first?.owner!=='jhn:'+i.responsible_agent_ref||
      hashPayload(first?.args?.request)!==i.request_hash||
      hashPayload(first?.temporal_window??null)!==hashPayload(r.temporal_window??null)||
      hashPayload(c?.temporal_window??null)!==hashPayload(r.temporal_window??null)||
      hashPayload(c?.event_condition??null)!==hashPayload(r.event_condition??null)||
      c?.request_hash!==i.request_hash||c?.authority?.mandate_ref!==i.mandate_ref||
      !authorityMatches(c?.authority,i)||
      c?.principal_ref!==i.principal_ref||c?.funding?.parent_budget_ref!==i.parent_budget_ref||
      hashPayload(c?.funding?.allocation)!==hashPayload(i.allocation)||
      c?.delivery?.recipient_ref!==i.principal_ref||c?.delivery?.visibility!=='restricted'||
      e?.scheme!=='supabase_authenticated_owner_work_intent/v1'||e?.plan_hash!==validator.plan_hash||
      e?.source_issue_id!==r.source_issue_id||e?.source_work_ref!==r.work_ref||
      assigned?.ok!==true||assigned.status!=='assigned'||
      assigned.responsible_agent_ref!==i.responsible_agent_ref||
      assigned?.commissioned_by_principal_ref!==i.principal_ref||
      packetStore.auditTopicCommitment(topic)?.ok!==true||
      packetStore.auditTopicCommitment('execution-budget:'+budget_id)?.ok!==true||
      rootStore.auditTopicCommitment('execution-budget:'+STANDING_BUDGET_ID)?.ok!==true)return false;
   return true;
 }
 function context(){
   if(!verifiedWorkIdentity())return null;
   const rows=rootStore.listTopic('execution-budget:'+STANDING_BUDGET_ID);
   const a=rows.find(e=>e.event_type==='ExecutionBudgetReservation'&&
     e.payload?.reservation?.idempotency_key==='delegate:'+budget_id+':'+packet_ref)?.payload?.reservation;
   if(!a||hashPayload(a.demand)!==hashPayload(i.allocation)||
      rows.some(e=>['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(e.event_type)&&
        e.payload?.reservation_id===a.reservation_id)||
      packetStore.listTopic('execution-budget:'+budget_id).some(e=>e.event_type==='ExecutionBudgetSeal'))return null;
   return {store:packetStore,primary_store_id:primaryStoreId,budget_id,allocation_ref:a.reservation_id};
 }
 const temporal=()=>temporalWorkEligibility(r.temporal_window,now().getTime());
 const eventObservation=(journal=packetStore)=>r.event_condition
   ?projectEventCondition(journal,r.event_condition,now().toISOString()):null;
 const cancelled=journal=>journal.listTopic(topic).some(e=>['cancel_requested','cancelled','failed','completed'].includes(e.payload?.phase));
 const wakeReceipt=journal=>journal.listTopic(topic).find(e=>e.payload?.checkpoint?.turn?.id===WAKE_TURN_ID&&e.payload.checkpoint.result?.ok===true);
 // Exact first act; after a verified wake receipt, normal agent-selected
 // turns may proceed. A finish is accounting and never dispatches an effect.
 function eventActAllowed(candidate,journal=packetStore){
   if(!r.event_condition)return true;
   if(candidate?.turn?.kind==='finish')return true;
   if(!candidate||cancelled(journal))return false;
   const observation=eventObservation(journal);
   if(observation.status!=='eligible'||Date.parse(r.event_condition.review_at)-now().getTime()<candidate.act?.timeout_ms)return false;
   if(candidate.turn.id!==WAKE_TURN_ID)return !!wakeReceipt(journal);
   return hashPayload(candidate.event_observation??null)===hashPayload(observation);
 }
 function claimedEventAct(){
   const rows=packetStore.listTopic(topic);
   const claim=rows.findLast(e=>e.payload?.phase==='claimed');
   return rows.find(e=>e.event_id===claim?.payload?.resume_from_event)?.payload?.inputResponses;
 }

 const actFitsWindow=act=>temporal()==='ready'&&(!r.temporal_window||
   Date.parse(r.temporal_window.review_at)-now().getTime()>=act.timeout_ms);
 function resolvePacketContext(q){
   // The standing resolver calls this again immediately before dispatch.
   if(temporal()!=='ready'||(r.event_condition&&!eventActAllowed(claimedEventAct())))return null;
   if(q.packet_ref!==packet_ref||q.actor_ref!==i.responsible_agent_ref||
      q.principal_ref!==i.principal_ref||q.mandate_ref!==i.mandate_ref||
      !q.mandate_version||q.mandate_version!==effectiveVersion()||
      (q.capability!==undefined&&!routesOf(r).some(route=>
       route.capability===q.capability&&route.target===q.target&&route.provider===q.provider&&
       route.execution_mode===q.execution_mode)))return null;
   return context();
 }
 // Multi-turn policy is part of the Principal-reviewed request hash.
 // All acts, including the first, are chosen by the responsible agent
 // within the reviewed routes, signed scope and local budget.
 // The final judgment is not a command and does not consume an execution Step.
 function normalizeTurn(args){
   const {work_ref,mandate,work_turn:t,...act}=args||{};
   if(work_ref!==r.work_ref||(mandate!=null&&mandate!==STANDING_TRANSPORT_LABEL)||!turnId(t?.id))return null;
   if(exactKeys(t,['id','kind','status','summary'])&&t.kind==='finish'&&
      ['completed','blocked'].includes(t.status)&&typeof t.summary==='string'&&t.summary.trim()&&t.summary.length<=2048&&
      Object.keys(act).length===0)return {turn:t};
   if(!exactKeys(t,['id','kind'])||t.kind!=='act')return null;
   if(r.wake_act&&t.id===WAKE_TURN_ID){
     const expected=r.routes?r.wake_act:r.wake_act.arguments;
     if(hashPayload(act)!==hashPayload(expected))return null;
   }
   let event_observation;
   if(r.event_condition&&t.id===WAKE_TURN_ID){
     const previous=packetStore.listTopic(topic).find(e=>e.payload?.phase==='input_received'&&e.payload.inputResponses?.turn?.id===t.id);
     event_observation=previous?.payload?.inputResponses?.event_observation??eventObservation();
     if(event_observation?.status!=='eligible')return null;
   }
   const evidence=event_observation?{event_observation}:{};
   if(r.routes){
     if(!exactKeys(act,['capability','arguments']))return null;
     const route=r.routes.find(x=>x.capability===act.capability&&normalizeWorkAct(x,act.arguments));
     const normalized=normalizeWorkAct(route,act.arguments);
     return normalized?{turn:t,capability:act.capability,act:normalized,...evidence}:null;
   }
   const normalized=normalizeWorkAct(r.route,act);
   return normalized?{turn:t,act:normalized,...evidence}:null;
 }
 // In-process port for reusable trusted execution adapters. The claim is
 // already durable; it is not a second reservation or a transferable grant.
 // Every adapter can use the same local ledger and recheck the exact claim
 // before its own accounted effect. Never serialize this port to the caller.
 async function invokeClaimed({candidate,auth,invoke,eligible}){
   const active=context();
   const rows=packetStore.listTopic(topic);
   const claim=rows.findLast(e=>e.payload?.phase==='claimed');
   const answer=claim?.payload?.resume_from_event
     ?rows.find(e=>e.event_id===claim.payload.resume_from_event):null;
   const capability=candidate.capability??i.capability??HOST_PROCESS;
   const act=structuredClone(candidate.act),act_hash=hashPayload(act);
   if(!active||!claim||rows.at(-1)?.event_id!==claim.event_id||
      (r.turn_policy?hashPayload(answer?.payload?.inputResponses)!==hashPayload(candidate)
       :claim.payload.resume_from_event!=null))throw Error('work_claim_binding_unverified');
   const ledger=createEventSourcedExecutionBudgetLedger({store:packetStore,budget_id,require_authority_grant:true});
   const version=effectiveVersion();
   if(!version)throw Error('work_claim_binding_unverified');
   const identity=Object.freeze({principal_ref:i.principal_ref,logical_agent_ref:i.responsible_agent_ref,
     mandate_ref:i.mandate_ref,version_pin:version});
   const binding=Object.freeze({packet_ref,attempt_ref:'cop:event:'+claim.event_id,act_hash,capability,
     budget_id,allocation_ref:active.allocation_ref});
   let open=true;
   const verify=expected=>{
     try{
       if(!open||hashPayload(expected)!==hashPayload(binding)||!eligible()||
          packetStore.listTopic(topic).at(-1)?.event_id!==claim.event_id)return false;
       const current=context();
       if(!current||current.allocation_ref!==active.allocation_ref)return false;
       const m=resolveMandate(rootStore,i.mandate_ref);
       if(m?.version!==identity.version_pin||effectiveVersion()!==identity.version_pin||
          !routesOf(r).some(route=>route.capability===capability&&normalizeWorkAct(route,act)&&
          routeInSignedScope(m?.scope,route)))return false;
       return assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,ledger,
         mandate_ref:i.mandate_ref,version_pin:identity.version_pin,capability,
         transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()}).preflight_ok===true;
     }catch{return false}
   };
   if(!verify(binding))throw Error('work_claim_binding_unverified');
   const port=Object.freeze({binding,identity,verify,ledger,store:packetStore,authorityStore:rootStore});
   try{return await invoke(act,{packet_ref,capability},port)}finally{open=false}
 }
 function storedTurn(rows,id){
   for(const e of rows){
     const p=e.payload;
     const receipt=p?.phase==='input_required'?p.checkpoint:p?.phase==='completed'?p.result:null;
     if(receipt?.turn?.id===id)return receipt;
   }
   return null;
 }
 function turnResponse(task,receipt,duplicate=false){
   return {ok:receipt?.result?.ok!==false,packet_ref,task,turn_receipt:receipt,
     ...(duplicate?{duplicate:true}:{}),grants_authority:false};
 }
 // Manual transport identity is a projection of the existing Task input
 // stage. It is not a second continuation declaration or a bearer grant.
 const currentStage=rows=>{
   const open=rows.findLast(e=>e.payload?.phase==='input_required');
   return open?.payload?.checkpoint?.kind==='work_start'||!open?rows[0]:open;
 };
 const closed=rows=>rows.some(e=>['completed','failed','cancelled','cancel_requested'].includes(e.payload?.phase));
 const stagePending=rows=>{
   const open=rows.findLast(e=>e.payload?.phase==='input_required');
   return !!open&&rows.some(e=>e.payload?.phase==='input_received'&&
     e.payload.suspension_event_ref===open.event_id);
 };
 const manualIdentity=stage=>{
   const binding=hashPayload({packet_ref,event_id:stage.event_id});
   return {continuation_id:'ctn_work_turn_'+binding.slice(7,39),
     version:stage.topic.seq,attempt_id:stage.event_id,
     execution_binding_ref:'binding:'+binding,correlation:{challenge:binding},
     lifecycle:'suspended',expected_result:{schema:'cogentia.step_result/v1'},
     state:{question:r.purpose+'\nAcceptance: '+r.completion}};
 };
 const authorizedAgent=auth=>isResolvedCallerAuth(auth)&&auth.actor===i.responsible_agent_ref&&
   auth.principal_ref===i.principal_ref&&auth.allowMutate===true&&auth.mandate_ref===STANDING_TRANSPORT_LABEL;
 const manualReadAllowed=auth=>authorizedAgent(auth)&&verifiedWorkIdentity()&&capabilitiesOf(i).every(capability=>
   assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,ledger:parent(),
     mandate_ref:i.mandate_ref,version_pin:effectiveVersion(),capability,
     transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()}).preflight_ok);
 async function manualPrompt({auth,projectFeedback}={}){
   if(!r.turn_policy||!manualReadAllowed(auth))return deny('manual_work_not_admitted');
   const rows=packetStore.listTopic(topic);
   if(closed(rows)){
     const terminal=rows.findLast(e=>['completed','failed','cancelled','cancel_requested'].includes(e.payload?.phase));
     const task_status=terminal.payload.phase;
     return {ok:true,status:'terminal',task_status,packet_ref,
       receipt_ref:'cop:event:'+terminal.event_id,
       ...(task_status==='completed'?{packet_status:terminal.payload.result?.packet_status??null}:
         {hint:'Inspect the canonical work receipt before deciding how to resume or reconcile.'}),
       grants_authority:false};
   }
   if(!context())return deny('work_context_or_allocation_unavailable');
   if(stagePending(rows))return deny('work_turn_result_pending_or_reconciliation_required');
   const stage=currentStage(rows);
   if(!stage?.event_id)return deny('work_stage_unavailable');
   let feedback=null;
   if(stage.payload?.checkpoint?.turn){
     // Only the trusted host may project restricted results for disclosure.
     if(typeof projectFeedback!=='function')return deny('manual_feedback_projection_required');
     let projected;
     try{projected=await projectFeedback({checkpoint:stage.payload.checkpoint,packet_ref});}
     catch{return deny('manual_feedback_projection_failed')}
     if(!projected||typeof projected!=='object'||Array.isArray(projected)||
        !Object.keys(projected).every(k=>['result','diagnostic'].includes(k)))
       return deny('manual_feedback_projection_invalid');
     feedback={...projected,status:stage.payload.checkpoint.result?.ok===false?'error':'success',
       receipt_ref:'cop:event:'+stage.event_id};
   }
   const projection=manualIdentity(stage);
   const prompt=buildManualJudgmentPrompt(projection,{feedback});
   return prompt.ok?{...prompt,status:'awaiting_text',packet_ref,stage_ref:stage.event_id,
     grants_authority:false}:prompt;
 }
 async function manualSubmit({auth,stage_ref,raw,mediate,invoke,projectFeedback}={}){
   if(!r.turn_policy||!manualReadAllowed(auth))return deny('manual_work_not_admitted');
   const rows=packetStore.listTopic(topic);
   const stage=rows.find(e=>e.event_id===stage_ref&&(e===rows[0]||
     e.payload?.phase==='input_required'&&e.payload?.checkpoint?.kind!=='work_start'));
   if(!stage)return deny('manual_stage_unknown',{hint:'Recover the current prompt for this work.'});
   const inspected=inspectManualJudgmentReturn({raw,continuation:manualIdentity(stage)});
   if(!inspected.ok)return inspected;
   const id='manual:'+hashPayload({stage_ref,candidate:inspected.candidate}).slice(7);
   const priorEvent=rows.find(e=>(e.payload?.phase==='input_required'?e.payload.checkpoint:
     e.payload?.phase==='completed'?e.payload.result:null)?.turn?.id===id);
   if(priorEvent){
     const prior=priorEvent.payload.checkpoint??priorEvent.payload.result;
     return {ok:prior.result?.ok!==false,duplicate:true,packet_ref,turn_id:id,
       receipt_ref:'cop:event:'+priorEvent.event_id,
       next:await manualPrompt({auth,projectFeedback}),grants_authority:false};
   }
   // An old prompt or already admitted turn cannot trigger another Judgment
   // or provider dispatch. The exact stage is checked again inside runTurns.
   if(closed(rows)||currentStage(rows)?.event_id!==stage_ref)
     return deny('manual_stage_changed',{hint:'Recover the current prompt; the work has advanced.'});
   if(stagePending(rows))return deny('work_turn_result_pending_or_reconciliation_required');
   if(!context())return deny('work_context_or_allocation_unavailable');
   if(typeof mediate!=='function'||typeof invoke!=='function')return deny('manual_work_mediator_unconfigured');
   let proposal;
   try{proposal=await mediate({candidate:inspected.candidate,packet_ref,
     reviewed_routes:structuredClone(routesOf(r))});}
   catch{return deny('manual_mediation_failed',{hint:'Correct or resume the capability request; no work act was submitted.'})}
   if(!proposal||typeof proposal!=='object')return deny('manual_mediation_no_act');
   if(proposal.kind==='unavailable'){
     const hints={daily_quota_exhausted:'Wait for the free quota to reset or select an admitted free provider.',
       capacity_unavailable:'Wait for provider capacity; do not start another work act.',
       rate_limited:'Respect the provider retry delay.',
       uncertain:'Reconcile inference accounting before retrying.',
       refused:'Correct the need or select an authorized reviewed route.',
       provider_unavailable:'Check the configured Judgment provider.',
       invalid_provider_result:'Correct the provider tool call against the live schema.',
       disclosure_denied:'Prepare a permitted projection of the need.',
       catalog_unavailable:'Check the live MultiMCP catalog.',
       needs_judgment:'Return to the responsible agent for clarification or judgment.'};
     const code=Object.hasOwn(hints,proposal.code)?proposal.code:'provider_unavailable';
     return deny('manual_mediation_'+code,{hint:hints[code],stage_ref,
       ...(Number.isSafeInteger(proposal.retry_after_seconds)&&proposal.retry_after_seconds>=0
         ?{retry_after_seconds:Math.min(86400,proposal.retry_after_seconds)}:{})});
   }
   // Only the trusted responsible agent/mediator proposes the actual act or
   // finish. Neither the pasted text nor this projection confers authority.
   let args;
   if(exactKeys(proposal,['kind','capability','arguments'])&&proposal.kind==='act')
     args={work_ref:r.work_ref,work_turn:{id,kind:'act'},...(r.routes?
       {capability:proposal.capability,arguments:proposal.arguments}:proposal.arguments)};
   else if(exactKeys(proposal,['kind','status','summary'])&&proposal.kind==='finish')
     args={work_ref:r.work_ref,work_turn:{id,...proposal}};
   else return deny('manual_mediation_invalid',{hint:'Select an exact reviewed act or a responsible agent finish judgment.'});
   if(proposal.kind==='act'&&!routesOf(r).some(route=>route.capability===proposal.capability&&
      normalizeWorkAct(route,proposal.arguments)))return deny('manual_mediation_route_denied');
   const result=await runTurns({args,auth,invoke,expectedStage:stage_ref});
   if(!result.turn_receipt)return {...result,hint:'Inspect the work receipt before retrying; do not issue a new turn for an uncertain outcome.'};
   const returned=packetStore.listTopic(topic).find(e=>(e.payload?.phase==='input_required'?e.payload.checkpoint:
     e.payload?.phase==='completed'?e.payload.result:null)?.turn?.id===id);
   if(!returned)return deny('manual_receipt_unconfirmed',{packet_ref,turn_id:id,
     hint:'Reconcile the canonical work before issuing another turn.'});
   return {ok:result.ok,packet_ref,turn_id:id,duplicate:result.duplicate===true,
     receipt_ref:'cop:event:'+returned.event_id,
     next:await manualPrompt({auth,projectFeedback}),grants_authority:false};
 }
 async function runTurns({args,auth,invoke,expectedStage=null,waitTimeoutMs=null}){
   const candidate=normalizeTurn(args);
   if(!candidate)return deny('work_turn_invalid');
   const digest=hashPayload(candidate),id=candidate.turn.id;
   const localLedger=()=>createEventSourcedExecutionBudgetLedger({store:packetStore,budget_id,require_authority_grant:true});
   const actWithinTime=v=>actFitsWindow(v.act)&&Date.parse(r.turn_policy.valid_until)-now().getTime()>=v.act.timeout_ms&&eventActAllowed(v);
   const check=(capability)=>assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,
     ledger:localLedger(),mandate_ref:i.mandate_ref,version_pin:effectiveVersion(),capability,
     transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()});
   const checkTurn=v=>v.turn.kind==='finish'
     ? capabilitiesOf(i).every(capability=>check(capability).preflight_ok)
     : check(v.capability??i.capability).preflight_ok;
   // Every actual act is admitted by the same standing COP resolver.
   // The host-input validator also binds the accepted turn to its suspension.
   const pilot=createCopMcpTasksPilot({store:packetStore,toolName:toolNameFor(r),submissionNamespace:LEGACY_TOOL,primaryStoreId,
     ownerInstanceRef:'instance:jhn-host-work',now:()=>now().getTime(),
     // A verified final judgment or previously admitted act at a boundary
     // can reconcile accounting/checkpoint, never dispatch a new effect.
     allowTemporalReconciliation:({input})=>input?.turn?.kind==='finish'||
       (input?.turn?.kind==='act'&&!actWithinTime(input)),
     verifyClaimInput:({store,input})=>eventActAllowed(input,store),
     verifyHostInput:({candidate:next})=>{
       const v=normalizeTurn({work_ref:r.work_ref,work_turn:next?.turn,
         ...(r.routes&&next?.act?{capability:next.capability,arguments:next.act}:next?.act)});
       if(!v||hashPayload(v)!==hashPayload(next)||!context())return {verified:false};
       if(!checkTurn(v))return {verified:false};
       if(v.turn.kind==='act'&&(!actWithinTime(v)||
          localLedger().snapshot().available.max_steps<1))return {verified:false};
       return {verified:true,value:v};
     },
     handler:async(_created,{resume,temporal_reconciliation})=>{
       const next=resume?.inputResponses;
       if(!next)throw Error("work_turn_input_not_admitted");
       const active=context();
       if(!active)throw Error('work_context_or_allocation_unavailable');
       if(next.turn.kind==='finish'){
         if(!checkTurn(next))throw Error('work_finish_authority_unverified');
         const allocation=reserveEventSourcedDelegatedBudget({store:rootStore,child_store:packetStore,
           child_source_ref:primaryStoreId+'#'+packet_ref,parent_ledger:parent(),
           child_budget_id:budget_id,child_mandate_ref:i.mandate_ref,principal_ref:i.principal_ref,
           allocation:i.allocation,idempotency_key:packet_ref});
         if(!allocation.ok||allocation.reservation.reservation_id!==active.allocation_ref)
           throw Error('work_allocation_reconciliation_required');
         const closed=allocation.close();
         if(!closed.ok)throw Error('work_budget_reconciliation_required');
         return {turn:next.turn,input_hash:hashPayload(next),packet_ref,parent_summary:closed.evidence,
           work_complete:next.turn.status==='completed',postcondition_status:'agent_assessed',
           packet_status:next.turn.status};
       }
       if(temporal_reconciliation||!actWithinTime(next)||!checkTurn(next)){
         // The provider has not been called. Keep the packet resumable so
         // a subsequent authorized judgment can reconcile its unused funds.
         return {type:'cop.task.host-input/v1',checkpoint:{turn:next.turn,input_hash:hashPayload(next),
           result:{ok:false,error:'work_turn_authority_or_time_expired',dispatched:false},packet_ref,
           remaining_steps:localLedger().snapshot().available.max_steps,work_complete:false},
           pending:{kind:'agent_work_turn'}};
       }
       const result=await invokeClaimed({candidate:next,auth,invoke,
         eligible:()=>actWithinTime(next)&&checkTurn(next)});
       const spend=result?.trace?.verification?.cop_spend;
       if(spend?.accounting_complete!==true||spend.accounting_locality!=='packet'||
          spend.packet_ref!==packet_ref||spend.budget_id!==budget_id||
          (r.routes&&result.trace.capability!==next.capability))
         throw Error('work_effect_accounting_requires_reconciliation');
       const checkpoint={turn:next.turn,...(next.event_observation?{event_observation:next.event_observation}:{}),...(next.capability?{capability:next.capability}:{}),
         input_hash:hashPayload(next),result,packet_ref,
         remaining_steps:localLedger().snapshot().available.max_steps,work_complete:false};
       return {type:'cop.task.host-input/v1',checkpoint,pending:{kind:'agent_work_turn'}};
     }});
   let task;
   try{task=await pilot.adapter.get({taskId,auth})}catch{return deny('commissioned_work_not_found')}
   let rows=packetStore.listTopic(topic);
   if(!verifiedWorkIdentity()||!checkTurn(candidate))return deny('work_history_or_authority_unverified');
   const receipt=storedTurn(rows,id);
   if(receipt)return receipt.input_hash===digest?turnResponse(task,receipt,true):deny('work_turn_id_conflict');
   if(expectedStage!==null&&currentStage(rows)?.event_id!==expectedStage)return deny('manual_stage_changed');
   if(['completed','failed','cancelled'].includes(task.status))return deny('work_turn_terminal');
   if(!context())return deny('work_context_or_allocation_unavailable');
   if(!checkTurn(candidate))return deny('work_turn_authority_unverified');
   if(candidate.turn.kind==='act'&&(!actWithinTime(candidate)||
       localLedger().snapshot().available.max_steps<1))return deny('work_turn_time_or_budget_exhausted');
   let open=rows.findLast(e=>e.payload?.phase==='input_required');
   if(!open){
     try{task=await pilot.requireInitialHostInput(taskId,auth)}catch(e){return deny(e.message||'work_turn_start_failed')}
     rows=packetStore.listTopic(topic);open=rows.findLast(e=>e.payload?.phase==='input_required');
     if(!open)return deny('work_turn_start_unavailable');
   }
   if(expectedStage!==null&&currentStage(rows)?.event_id!==expectedStage)return deny('manual_stage_changed');
   if(rows.some(e=>e.payload?.phase==='input_received'&&e.payload.inputResponses?.turn?.id===id&&
      e.payload.host_input_hash!==digest))return deny('work_turn_id_conflict');
   // Replays of an admitted but unfinished turn never bind to a later
   // suspension. They observe the old claim rather than redispatch it.
   const admitted=rows.find(e=>e.payload?.phase==='input_received'&&e.payload.inputResponses?.turn?.id===id);
   if(admitted&&admitted.payload.suspension_event_ref!==open.event_id)return deny('work_turn_outcome_unknown');
   try{await pilot.acceptHostInput(taskId,auth,candidate,open.event_id)}
   catch(e){return deny(e.message||'work_turn_not_admitted')}
   const execution=pilot.run(taskId,auth,{hostInput:{suspension_ref:open.event_id,input_hash:digest}});
   // Input and claim use the existing durable COP history. The client wait
   // policy is not hashed into the admitted act, nor does it cancel execution.
   const expired=Symbol('wait-expired');
   let timer,waitExpired=false;
   try{
     if(waitTimeoutMs===null)task=await execution;
     else{
       const outcome=await Promise.race([execution,new Promise(resolve=>{
         timer=setTimeout(()=>resolve(expired),waitTimeoutMs);
       })]);
       waitExpired=outcome===expired;
       task=waitExpired?await pilot.adapter.get({taskId,auth}):outcome;
     }
   }finally{clearTimeout(timer);}
   const done=storedTurn(packetStore.listTopic(topic),id);
   if(!done&&waitExpired)return deny('work_turn_result_pending_or_reconciliation_required',{
     status:'pending',wait_expired:true,packet_ref,turn_id:id,task
   });
   if(!done)return deny('work_turn_result_pending_or_reconciliation_required',{packet_ref,task});
   return turnResponse(task,done);
 }
 const api={
   resolvePacketContext,manualPrompt,manualSubmit,
   // Host-only projection of an independently commissioned exact act.
   // This does not claim, fund or invoke it; run() rechecks all controls.
   describeExactAct({auth,source_ref}={}){
     if(r.turn_policy||r.temporal_window||r.event_condition||source_ref!==r.work_ref||
        !authorizedAgent(auth)||!verifiedWorkIdentity()||
        !assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,ledger:parent(),
          mandate_ref:i.mandate_ref,version_pin:effectiveVersion(),capability:i.capability,
          transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()}).preflight_ok)return null;
     const {capability,...args}=r.first_act;
     return {packet_ref,work_ref:r.work_ref,purpose:r.purpose,completion:r.completion,capability,arguments:structuredClone(args)};
   },
   // A calendar projection contains no executable command or credential.
   describeWake(){
     if(!r.wake_act||!r.temporal_window||!context()||cancelled(packetStore)||wakeReceipt(packetStore)||
        temporal()==='temporal_review_required')return null;
     return {packet_ref,not_before:r.temporal_window.not_before,review_at:r.temporal_window.review_at};
   },
   describeEventWake(){
     if(!r.event_condition||!context()||cancelled(packetStore)||wakeReceipt(packetStore))return null;
     const observation=eventObservation();
     if(observation.status!=='eligible')return null;
     const rows=packetStore.listTopic(topic);
     if(rows.some(e=>e.payload?.phase==='claimed'||e.payload?.phase==='input_received'))return null;
     return {packet_ref,observation};
   },
   async wake({auth,invoke}={}){
     if(!r.wake_act||(!r.temporal_window&&!r.event_condition)||!verifiedWorkIdentity())
       return deny('work_wake_not_commissioned');
     const args={work_ref:r.work_ref,work_turn:{id:WAKE_TURN_ID,kind:'act'},
       ...(r.routes?r.wake_act:r.wake_act.arguments)};
     // Same signed mandate, claim, exact stored act and accounting as MCP.
     const result=await api.run({args,auth,invoke,semanticSurface:!!r.routes});
     const rows=packetStore.listTopic(topic);
     const receipt=rows.find(e=>e.payload?.checkpoint?.turn?.id===WAKE_TURN_ID);
     if(result.ok!==true||result.turn_receipt?.result?.ok!==true||!receipt)
       return deny(result.error||'work_wake_receipt_unverified',{packet_ref});
     return {ok:true,delivered:true,packet_ref,turn_id:WAKE_TURN_ID,
       receipt_ref:receipt.event_id,duplicate:result.duplicate===true,work_complete:false,
       grants_authority:false};
   },
   async run({args,auth,invoke,semanticSurface=false}={}){
     if(!isResolvedCallerAuth(auth)||auth.actor!==i.responsible_agent_ref||
        auth.principal_ref!==i.principal_ref||auth.allowMutate!==true||
        auth.mandate_ref!==STANDING_TRANSPORT_LABEL||typeof invoke!=='function')
       return deny('work_authenticated_agent_required');
     if(Boolean(r.routes)!==semanticSurface)return deny('work_turn_surface_mismatch');
     // A wait limit belongs to the transport, not the reviewed act or its
     // idempotency digest. Only durable commissioned acts may return early.
     const {wait_timeout_ms:waitTimeoutMs=null,...actArgs}=args||{};
     if(waitTimeoutMs!==null&&(!r.turn_policy||args?.work_turn?.kind!=='act'||
        !Number.isInteger(waitTimeoutMs)||waitTimeoutMs<1||waitTimeoutMs>120000))
       return deny('invalid_work_wait_timeout');
     if(r.turn_policy)return runTurns({args:actArgs,auth,invoke,waitTimeoutMs});
     // No independent effect grant or arbitrary substitutions in this path.
     const {work_ref,mandate,...given}=args||{};
     const {capability,...expected}=r.first_act;
     if(work_ref!==r.work_ref||(mandate!=null&&mandate!==STANDING_TRANSPORT_LABEL)||
        hashPayload(given)!==hashPayload(expected))return deny('work_exact_act_mismatch');
     const pilot=createCopMcpTasksPilot({store:packetStore,toolName:toolNameFor(r),submissionNamespace:LEGACY_TOOL,primaryStoreId,
       ownerInstanceRef:'instance:jhn-host-work',now:()=>now().getTime(),handler:async()=>{
         const active=context();
         if(!active)throw Error('work_context_or_allocation_unavailable');
         if(!actFitsWindow(expected))throw Error('work_temporal_boundary');
         const result=await invokeClaimed({candidate:{act:expected,capability},auth,invoke,
           eligible:()=>actFitsWindow(expected)});
         const spend=result?.trace?.verification?.cop_spend;
         if(spend?.accounting_complete!==true||spend.accounting_locality!=='packet'||
            spend.packet_ref!==packet_ref||spend.budget_id!==budget_id)
           throw Error('work_effect_accounting_requires_reconciliation');
         // Budget closure is an accounting operation, not a judgment that
         // the entire GitHub work is complete. Only close known local spend.
         const allocation=reserveEventSourcedDelegatedBudget({store:rootStore,child_store:packetStore,
           child_source_ref:primaryStoreId+'#'+packet_ref,parent_ledger:parent(),
           child_budget_id:budget_id,child_mandate_ref:i.mandate_ref,
           principal_ref:i.principal_ref,allocation:i.allocation,idempotency_key:packet_ref});
         if(!allocation.ok||allocation.reservation.reservation_id!==active.allocation_ref)
           throw Error('work_allocation_reconciliation_required');
         const closed=allocation.close();
         if(!closed.ok)throw Error('work_budget_reconciliation_required');
         return {result,packet_ref,parent_summary:closed.evidence,
           work_complete:false,postcondition_status:'unassessed'};
       }});
     const authority=assessJohnCopAuthority({store:rootStore,auth,verifyIssuer,
       ledger:parent(),mandate_ref:i.mandate_ref,version_pin:effectiveVersion(),
       capability:i.capability,transport_mandate_label:STANDING_TRANSPORT_LABEL,at_time:now()});
     if(!authority.preflight_ok)return deny(authority.error||'work_mandate_denied');
     let status;
     try{status=await pilot.adapter.get({taskId,auth})}catch{return deny('commissioned_work_not_found')}
     if(status.status==='completed'||status.status==='failed'||status.status==='cancelled')
       return {ok:status.status==='completed'&&status.result?.result?.ok===true,
         duplicate:true,packet_ref,task:status,grants_authority:false};
     if(!context())return deny('work_context_or_allocation_unavailable');
     if(!actFitsWindow(expected))return deny('work_temporal_boundary',{packet_ref,task:status});
     const done=await pilot.run(taskId,auth);
     return {ok:done.status==='completed'&&done.result?.result?.ok===true,
       packet_ref,task:done,grants_authority:false};
   },
 };
 return Object.freeze(api);
}

/** Resolve proposals by exact reviewed hash, and commissioned work by its
 * canonical packet. No per-issue service configuration or second ledger.
 * Reconstruct an already commissioned plan from the immutable creation;
 * the original plan hash and all authority/assignment/budget checks still
 * run in the existing runner. A removed proposal does not orphan work.
 */
function planFromCreation(c){
 const r=c?.args?.request,w=c?.access_context,e=w?.commissioning_evidence;
 if(c?.phase!=='created'||c?.toolName!==toolNameFor(r)||
    w?.schema!=='cogentia.work-commissioning/v1'||
    e?.scheme!=='supabase_authenticated_owner_work_intent/v1'||!r)return null;
 const plan={request:r,intent:{submission_key:w.submission_key,request_hash:w.request_hash,
   principal_ref:w.principal_ref,responsible_agent_ref:w.assignment?.responsible_agent_ref,
   ...(w.authority?.capabilities?{capabilities:w.authority.capabilities}:{capability:w.authority?.capability}),mandate_ref:w.authority?.mandate_ref,
   mandate_version:w.authority?.version,parent_budget_ref:w.funding?.parent_budget_ref,
   allocation:w.funding?.allocation}};
 return hashPayload(plan)===e.plan_hash?plan:null;
}
/** Host-side accounting maintenance, not a work executor or consent path.
 * Explicitly selected expired owner commissions only. First fence the
 * packet lifecycle; then close the existing delegated allocation using
 * the ordinary seal/settlement. A retry can finish an interrupted closure.
 */
export function reconcileExpiredOwnerCommission({rootStore,workStore,packet_ref,primaryStoreId,apply=false,now=()=>new Date()}={}){
 try{
   if(!/^pkt-mcp-[0-9a-f-]{36}$/.test(packet_ref||""))return deny("expired_work_reference_invalid");
   const topic="packet:"+packet_ref,rows=workStore.listTopic(topic),c=rows[0]?.payload,last=rows.at(-1);
   const p=planFromCreation(c),r=p?.request,i=p?.intent;
   const retired=last?.payload?.phase==="cancelled"&&last.payload.reason==="expired_commission_retired";
   if(!p||!validReviewedRequest(r)||!validRoutes(r,i)||!r.turn_policy||
     Date.parse(r.turn_policy.valid_until)>now().getTime()||
     i.principal_ref!=="principal:jhn"||i.responsible_agent_ref!=="agent:jhn"||
     i.mandate_ref!==STANDING_MANDATE_REF||i.parent_budget_ref!==STANDING_BUDGET_ID||
     c.access_context.parent_work_ref!=null||i.request_hash!==hashPayload(r)||
     !exactKeys(i.allocation,["max_steps"])||!Number.isSafeInteger(i.allocation.max_steps)||i.allocation.max_steps<1||
     (!retired&&!["assigned","input_required"].includes(last?.payload?.phase))||
     rows.some(e=>["completed","failed","cancel_requested","reconciliation_required"].includes(e.payload?.phase))||
     (last?.payload?.phase==="input_required"&&last.payload.verified_host_input_required!==true))
     return deny("expired_work_not_eligible");
   const taskId=stableMcpWorkTaskId("jhn:"+i.responsible_agent_ref,LEGACY_TOOL,i.submission_key);
   if(packetRefForMcpTask(taskId)!==packet_ref||c.packet?.placements?.[0]?.store_id!==primaryStoreId)
     return deny("expired_work_identity_unverified");
   const assignment=projectPacketWorkAssignment(workStore,{packet_ref:topic});
   if(!assignment.ok||assignment.responsible_agent_ref!==i.responsible_agent_ref||
      assignment.commissioned_by_principal_ref!==i.principal_ref)return deny("expired_work_assignment_unverified");
   const budget="budget:"+packet_ref,bt="execution-budget:"+budget,pt="execution-budget:"+STANDING_BUDGET_ID;
   if(!workStore.auditTopicCommitment(topic).ok||!workStore.auditTopicCommitment(bt).ok||
      !rootStore.auditTopicCommitment(pt).ok)return deny("expired_work_history_unverified");
   const parent=createEventSourcedExecutionBudgetLedger({store:rootStore,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
   const local=createEventSourcedExecutionBudgetLedger({store:workStore,budget_id:budget,require_authority_grant:true}).snapshot();
   const pr=rootStore.listTopic(pt),a=pr.find(e=>e.event_type==="ExecutionBudgetReservation"&&
      e.payload?.reservation?.idempotency_key==="delegate:"+budget+":"+packet_ref)?.payload?.reservation;
   if(!a||hashPayload(a.demand)!==hashPayload(i.allocation)||!local.has_grant||
      local.mandate_ref!==STANDING_MANDATE_REF||hashPayload(local.limits)!==hashPayload(i.allocation)||
      local.reserved.max_steps!==0)return deny("expired_work_allocation_unverified");
   const sealed=workStore.listTopic(bt).find(e=>e.event_type==="ExecutionBudgetSeal");
   const settled=pr.find(e=>e.event_type==="ExecutionBudgetSettlement"&&e.payload?.reservation_id===a.reservation_id);
   if(pr.some(e=>e.event_type==="ExecutionBudgetRelease"&&e.payload?.reservation_id===a.reservation_id)||
      (!retired&&(sealed||settled)))return deny("expired_work_allocation_unverified");
   const result={ok:true,packet_ref,source_ref:r.work_ref,original_version:i.mandate_version,
     allocated_steps:i.allocation.max_steps,used_steps:local.settled.max_steps,
     returned_steps:i.allocation.max_steps-local.settled.max_steps,work_complete:false,grants_authority:false};
   if(settled){
     if(!sealed||hashPayload(settled.payload.usage)!==hashPayload(local.settled))
       return deny("expired_work_settlement_unverified");
     return {...result,applied:true,duplicate:true,settlement_event_id:settled.event_id};
   }
   if(!apply)return {...result,applied:false,eligible:true};
   const pilot=createCopMcpTasksPilot({store:workStore,toolName:toolNameFor(r),submissionNamespace:LEGACY_TOOL,
     primaryStoreId,ownerInstanceRef:"instance:jhn-host-work",now:()=>now().getTime(),
     handler:async()=>{throw Error("retirement_must_not_execute")}});
   const terminal=pilot.retireExpiredCommission(taskId,last.event_id);
   const allocation=reserveEventSourcedDelegatedBudget({store:rootStore,child_store:workStore,
     child_source_ref:primaryStoreId+"#"+packet_ref,parent_ledger:parent,child_budget_id:budget,
     child_mandate_ref:i.mandate_ref,principal_ref:i.principal_ref,allocation:i.allocation,idempotency_key:packet_ref});
   if(!allocation.ok||allocation.reservation.reservation_id!==a.reservation_id)
     return deny("expired_work_allocation_reconciliation_required",{packet_ref,retired:true});
   const closed=allocation.close();
   if(!closed.ok)return deny("expired_work_settlement_requires_retry",{packet_ref,retired:true});
   const receipt=rootStore.listTopic(pt).find(e=>e.event_type==="ExecutionBudgetSettlement"&&e.payload?.reservation_id===a.reservation_id);
   if(!receipt)return deny("expired_work_settlement_unconfirmed",{packet_ref,retired:true});
   return {...result,applied:true,terminal_event_id:terminal.event_id,settlement_event_id:receipt.event_id};
 }catch(e){return deny("expired_work_reconciliation_failed",{detail:String(e.message).slice(0,160)})}
}

/** Read-only replacement of the blanket pinned-work preflight, solely
 * for the trusted Step-ceiling plan. Do not waive it for a scope amendment.
 * Existing owner commissions on qualified normal routes may retain their
 * exact plan and local allocation. Unknown work types and active claims
 * remain subject to the old reconciliation condition.
 */
export function stepBudgetAmendmentWorkClear({rootStore,workStore,version}={}){
 try{
   const root=resolveMandate(rootStore,STANDING_MANDATE_REF);
   if(!version||root?.version!==version||
      commissionedEffectiveVersion(rootStore,STANDING_MANDATE_REF,version)!==version||
      typeof workStore?.replay!=='function'||typeof workStore?.listTopic!=='function')return false;
   const parentTopic='execution-budget:'+STANDING_BUDGET_ID;
   if(rootStore.auditTopicCommitment?.(parentTopic)?.ok!==true)return false;
   const parentRows=rootStore.listTopic(parentTopic);
   for(const e of workStore.replay()){
     const c=e.payload,w=c?.access_context,authority=w?.authority;
     if(c?.phase!=='created')continue;
     // A dependent subwork has a different authority reference. Its
     // parent-version compatibility is not established by this runner.
     const child=w?.commissioning_evidence;
     const childDependent=child?.parent_mandate_ref===STANDING_MANDATE_REF&&
       (child.parent_mandate_version===version||
        commissionedEffectiveVersion(rootStore,STANDING_MANDATE_REF,child.parent_mandate_version)===version);
     const rootDependent=authority?.mandate_ref===STANDING_MANDATE_REF&&
       (authority.version===version||
        commissionedEffectiveVersion(rootStore,STANDING_MANDATE_REF,authority.version)===version);
     if(!rootDependent&&!childDependent)continue;
     const topic=e.topic.id,rows=workStore.listTopic(topic);
     if(workStore.auditTopicCommitment?.(topic)?.ok!==true)return false;
     if(rows.some(row=>['completed','failed','cancelled'].includes(row.payload?.phase)))continue;
     if(childDependent||w.parent_work_ref!=null)return false;
     const plan=planFromCreation(c),r=plan?.request,i=plan?.intent;
     if(!plan||!validReviewedRequest(r)||!validRoutes(r,i)||
        !authorityMatches(authority,i)||i.request_hash!==hashPayload(r)||
        i.principal_ref!=='principal:jhn'||i.responsible_agent_ref!=='agent:jhn'||
        i.parent_budget_ref!==STANDING_BUDGET_ID||
        !routesOf(r).every(route=>routeInSignedScope(root.scope,route)))return false;
     const packet=packetRefForMcpTask(stableMcpWorkTaskId(
       'jhn:'+i.responsible_agent_ref,LEGACY_TOOL,i.submission_key));
     if(topic!=='packet:'+packet||!['assigned','input_required'].includes(rows.at(-1)?.payload?.phase))return false;
     const assignment=projectPacketWorkAssignment(workStore,{packet_ref:topic});
     if(!assignment.ok||assignment.status!=='assigned'||
        assignment.responsible_agent_ref!==i.responsible_agent_ref||
        assignment.commissioned_by_principal_ref!==i.principal_ref)return false;
     const budget='budget:'+packet,budgetTopic='execution-budget:'+budget;
     if(workStore.auditTopicCommitment?.(budgetTopic)?.ok!==true)return false;
     const local=createEventSourcedExecutionBudgetLedger({store:workStore,budget_id:budget,
       require_authority_grant:true}).snapshot();
     const reservation=parentRows.find(row=>row.event_type==='ExecutionBudgetReservation'&&
       row.payload?.reservation?.idempotency_key==='delegate:'+budget+':'+packet)?.payload?.reservation;
     if(!local.has_grant||local.mandate_ref!==STANDING_MANDATE_REF||
        !exactKeys(i.allocation,['max_steps'])||!Number.isSafeInteger(i.allocation.max_steps)||i.allocation.max_steps<1||
        hashPayload(local.limits)!==hashPayload(i.allocation)||
        local.reserved.max_steps!==0||
        !reservation||hashPayload(reservation.demand)!==hashPayload(i.allocation)||
        parentRows.some(row=>['ExecutionBudgetSettlement','ExecutionBudgetRelease'].includes(row.event_type)&&
          row.payload?.reservation_id===reservation.reservation_id)||
        workStore.listTopic(budgetTopic).some(row=>row.event_type==='ExecutionBudgetSeal'))return false;
   }
   return true;
 }catch{return false}
}

// A superseded proposal is evidence, never executable authority. Keep it in
// the existing catalog, and resolve an actual commission from the COP journal.
export function createWorkCommissionCatalog({plans,getPlans,...options}={}){
 if((plans===undefined)===(getPlans===undefined)||getPlans!==undefined&&typeof getPlans!=='function')
   throw TypeError('one_work_plan_catalog_source_required');
 const {packetStore,rootStore,authenticatePrincipal}=options;
 const build=entries=>{
   const {active,superseded:retired}=splitWorkPlanCatalog(entries);
   if(active.length>128||active.length+retired.length>1024)
     throw TypeError('work_plan_catalog_invalid');
   const byHash=new Map(),byRef=new Set();
   for(const [list,isActive] of [[active,true],[retired,false]]){
     for(const plan of list){
       const c=createWorkCommissioner({...options,plan,sourceRef:plan?.request?.work_ref});
       if(byHash.has(c.plan_hash)||isActive&&byRef.has(plan.request.work_ref))
         throw TypeError('work_plan_catalog_ambiguous');
       byHash.set(c.plan_hash,{plan,c,isActive});
       if(isActive)byRef.add(plan.request.work_ref);
     }
   }
   return byHash;
 };
 const fixed=getPlans?null:build(plans);
 const packetFor=p=>packetRefForMcpTask(stableMcpWorkTaskId(
   'jhn:'+p.intent.responsible_agent_ref,LEGACY_TOOL,p.intent.submission_key));
 const sameWork=(a,b)=>a.request.work_ref===b.request.work_ref&&
   a.request.source_issue_id===b.request.source_issue_id&&
   ['submission_key','principal_ref','responsible_agent_ref'].every(k=>a.intent[k]===b.intent[k]);
 async function observe(p,input,requestedHash){
   const packet_ref=packetFor(p),topic='packet:'+packet_ref;
   const rows=packetStore.listTopic(topic);
   if(!rows.length)return null;
   const actual=planFromCreation(rows[0]?.payload);
   if(!actual||!sameWork(p,actual)||packetFor(actual)!==packet_ref||
      packetStore.auditTopicCommitment(topic)?.ok!==true)
     return deny('work_commission_observation_unverified');
   const v=projectNasaWork({workStore:packetStore,rootStore,packet_ref:topic,
     principal_ref:p.intent.principal_ref,limit:1});
   const w=v.items?.[0];
   if(w?.proofs?.packet?.status!=='verified'||w.packet_ref!==topic||
      w.commissioned_by_principal_ref!==p.intent.principal_ref)
     return deny('work_commission_observation_unverified');
   const commissionedHash=hashPayload(actual);
   // Only the still-active exact proposal can recover unfinished funding.
   // A changed/withdrawn proposal cannot cause any allocation or execution.
   if(input.isActive&&requestedHash===commissionedHash&&
      w.budget?.status==='funding_unverified'&&w.phase==='created')return null;
   return {ok:true,already_commissioned:true,duplicate:true,grants_authority:false,
     plan_hash:requestedHash,commissioned_plan_hash:commissionedHash,
     packet_ref,status:w.work_status,phase:w.phase,
     allocation:{max_steps:w.budget?.allocated_steps??null},budget:w.budget};
 }
 return Object.freeze({
   async commissionFromPrincipal(input){
     let identity;
     try{identity=await authenticatePrincipal({session:input?.session})}
     catch{return deny('principal_session_unverified')}
     if(identity?.ok!==true||identity.authenticated!==true||identity.principal_ref!=='principal:jhn')
       return deny('principal_session_unverified');
     const hash=input?.presented_plan_hash;
     if(!/^sha256:[a-f0-9]{64}$/.test(hash||''))return deny('work_plan_hash_mismatch');
     let byHash,entry;
     try{byHash=fixed??build(getPlans());entry=byHash.get(hash)}
     catch{return deny('work_plan_catalog_unavailable')}
     try{
       if(entry){
         const existing=await observe(entry.plan,entry,hash);
         if(existing)return existing;
         if(!entry.isActive)return deny('work_plan_superseded');
         return entry.c.commissionFromPrincipal(input);
       }
       // A commissioned exact plan remains discoverable even if the host
       // removed it from the catalog. Do not infer identity from Issue alone.
       const matches=packetStore.replay().filter(e=>e.payload?.phase==='created'&&
         e.payload?.access_context?.commissioning_evidence?.plan_hash===hash);
       if(matches.length>1)return deny('work_commission_observation_unverified');
       if(matches.length===1){
         const actual=planFromCreation(matches[0].payload);
         if(!actual||hashPayload(actual)!==hash||actual.intent.principal_ref!==identity.principal_ref)
           return deny('work_commission_observation_unverified');
         return await observe(actual,{isActive:false},hash)??deny('work_commission_observation_unverified');
       }
       return deny('work_plan_hash_mismatch');
     }catch{return deny('work_commission_observation_unavailable')}
   },
 });
}
export function createCommissionedWorkDispatcher({packetStore,...options}={}){
 if(packetStore?.kind!=='sqlite')throw TypeError('canonical_work_store_required');
 function forPacket(packet_ref){
   if(typeof packet_ref!=='string'||!/^pkt-mcp-[0-9a-f-]{36}$/.test(packet_ref))return null;
   try{
     const topic='packet:'+packet_ref,rows=packetStore.listTopic(topic);
     if(packetStore.auditTopicCommitment(topic)?.ok!==true)return null;
     const p=planFromCreation(rows[0]?.payload);
     if(!p||packetRefForMcpTask(stableMcpWorkTaskId('jhn:'+p.intent.responsible_agent_ref,LEGACY_TOOL,p.intent.submission_key))!==packet_ref)return null;
     return createCommissionedWorkRunner({...options,packetStore,plan:p});
   }catch{return null}
 }
 function forRef(work_ref){
   if(/^pkt-mcp-[0-9a-f-]{36}$/.test(work_ref||''))return forPacket(work_ref);
   if(typeof work_ref!=='string'||!source.test(work_ref))return null;
   const matches=packetStore.replay().filter(e=>e.payload?.phase==='created'&&
     e.payload?.toolName===toolNameFor(e.payload?.args?.request)&&e.payload?.args?.request?.work_ref===work_ref);
   // Never silently pick a newer/older commission of the same Issue.
   if(matches.length!==1)return null;
   return forPacket(matches[0].payload.packetRef);
 }
 return Object.freeze({
   resolvePacketContext(q){return forPacket(q?.packet_ref)?.resolvePacketContext(q)??null},
   // Resolve only the transport shape of an existing reviewed multi-turn
   // packet. run() remains the authority and budget check for every act.
   programSurface(packet_ref){
     if(!forPacket(packet_ref))return null;
     const p=planFromCreation(packetStore.listTopic('packet:'+packet_ref)[0]?.payload);
     return p?.request?.turn_policy?{semanticSurface:!!p.request.routes}:null;
   },
   describeExactAct({work_ref,...input}={}){
     return forRef(work_ref)?.describeExactAct(input)??null;
   },
   async manualPrompt({packet_ref,...input}={}){
     const runner=forPacket(packet_ref);
     return runner?runner.manualPrompt(input):deny('commissioned_work_missing_or_ambiguous');
   },
   async manualSubmit({packet_ref,...input}={}){
     const runner=forPacket(packet_ref);
     return runner?runner.manualSubmit(input):deny('commissioned_work_missing_or_ambiguous');
   },
   describeWake(packet_ref){return forPacket(packet_ref)?.describeWake()??null},
   // The existing work journal is the source; no new schedule or authority registry.
   listTemporalWakes(){
     return packetStore.replay().filter(e=>e.payload?.phase==='created'&&
       e.payload?.args?.request?.temporal_window&&e.payload?.args?.request?.wake_act)
       .map(e=>forPacket(e.payload.packetRef)?.describeWake()).filter(Boolean);
   },
   listEventWakes({limit=3}={}){
     if(!Number.isSafeInteger(limit)||limit<1||limit>20)throw Error('invalid_event_wake_limit');
     return packetStore.replay().filter(e=>e.payload?.phase==='created'&&e.payload?.args?.request?.event_condition)
       .map(e=>forPacket(e.payload.packetRef)?.describeEventWake()).filter(Boolean).slice(0,limit);
   },

   async wake({packet_ref,auth,invoke}={}){
     const runner=forPacket(packet_ref);
     return runner?runner.wake({auth,invoke}):deny('commissioned_work_missing_or_ambiguous');
   },
   async run(input){
     const ref=input?.args?.work_ref,runner=forRef(ref);
     if(!runner)return deny('commissioned_work_missing_or_ambiguous');
     // The existing runner verifies the plan, actual caller and exact act.
     // Its canonical reference remains the original Issue URL.
     if(/^pkt-mcp-[0-9a-f-]{36}$/.test(ref)){
       const p=planFromCreation(packetStore.listTopic('packet:'+ref)[0]?.payload);
       return runner.run({...input,args:{...input.args,work_ref:p.request.work_ref}});
     }
     return runner.run(input);
   },
 });
}

// Legacy import names remain source-compatible during the surface migration.
export {
 createWorkCommissioner as createExistingHostWorkCommissioner,
 createCommissionedWorkRunner as createCommissionedHostWorkRunner,
 createWorkCommissionCatalog as createExistingHostWorkCatalog,
 createCommissionedWorkDispatcher as createCommissionedHostWorkDispatcher
};

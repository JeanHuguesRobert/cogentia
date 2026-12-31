/** Native Judgment inside an already admitted supervised Worker Act. The
 * trusted standing host resolves the existing commission, issuer, Step and
 * native allowance. No second governed invocation, grant or fallback. */
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {createGovernedDispatchJournal} from '../../../inseme/packages/cop-core/src/governed-dispatch.js';
import {resolveLogicalMissionAttempt} from '../../../inseme/packages/cop-core/src/logical-agent-mission.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {CF_FREE_CHAT_MODEL,CF_FREE_CHAT_NODE,cloudflareFreeJudgmentOffer} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {createCapabilityCatalog} from '../../../inseme/packages/magistral/src/capabilities.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {STANDING_BUDGET_ID,STANDING_MANDATE_REF,STANDING_TRANSPORT_LABEL,STANDING_GENERAL_HOST_PROFILE,matchesStandingOperation} from './john-standing-host-policy.js';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {matchesReviewedMcpCgroupWork,MCP_CGROUP_REVIEWED_EFFECT} from './cps-member-work-loop.js';
import {runAdmittedCloudflareNativeJudgment,cloudflareJudgmentResourceAssessments} from './cloudflare-free-judgment-cop.mjs';
import {exactKeys} from './commissioned-work-routes.js';
// The exact supervised mission still pins the approved free provider.
// Resolve the same Magistral offer as the public Judgment port; no fallback.
const [offer]=createCapabilityCatalog({offers:[cloudflareFreeJudgmentOffer(CF_FREE_CHAT_NODE,'host:fracta2')]}).resolve({
 capability:'judgment',provider_ref:'provider:cloudflare-workers-free',
 intelligence_ref:'model:'+CF_FREE_CHAT_MODEL,execution_surface:'http',
 delivery_mode:'automatic',result_timing:'synchronous'});
const id=offer.handler_instance_ref;
const deny=error=>({ok:false,error});
const equal=(a,b)=>hashPayload(a)===hashPayload(b);
const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const rootTopic='execution-budget:'+STANDING_BUDGET_ID;
const reviewedTool={type:'function',function:{name:'cogentia_work_turn',
 description:'Select the single host-reviewed observation. No arguments may be supplied. The host decides admission.',
 parameters:{type:'object',properties:{},additionalProperties:false}}};
// The exact act's semantic projection is part of the actual request. A
// changed caller sentence or a newer unrelated CPS checkpoint is not a
// semantic correction. Parse only the host-produced mediator JSON.
function reviewedProjection(q){
 const text=q?.messages?.[1]?.content;
 if(typeof text!=='string')return null;
 const start=text.indexOf('\n\n{'),end=text.indexOf('\n\nPublic source observation (',start+2);
 if(start<0)return null;
 try{return JSON.parse(text.slice(start+2,end<0?undefined:end));}catch{return null;}
}
function correctedProjection(q,attempt){
 const p=reviewedProjection(q);
 return exactKeys(p,['need','reviewed_act'])&&typeof p.need==='string'&&
   equal(p.reviewed_act,{effect:MCP_CGROUP_REVIEWED_EFFECT,selection:'cogentia_work_turn',arguments:{}})&&
   attempt.reviewed_effect_hash===hashPayload(p.reviewed_act.effect);
}
function boundedRequest(q,attempt=null){
 return exactKeys(q,['model','stream','max_tokens','messages','tools','tool_choice'])&&q.model===CF_FREE_CHAT_MODEL&&
   q.stream===false&&q.max_tokens===((attempt?.prior_rejected_act_ref||attempt?.prior_abstained_act_ref)?1024:512)&&q.tool_choice==='auto'&&equal(q.tools,[reviewedTool])&&
   Array.isArray(q.messages)&&q.messages.length===2&&q.messages.every((m,i)=>
     exactKeys(m,['role','content'])&&m.role===(i===0?'system':'user')&&typeof m.content==='string'&&
     m.content.trim()&&m.content.length<=4000)&&(!attempt?.prior_abstained_act_ref||correctedProjection(q,attempt));
}
const wireHash=request=>createHash('sha256').update(JSON.stringify(JSON.stringify({
 ...request,model:CF_FREE_CHAT_MODEL,temperature:0,stream:false}))).digest('hex');

// A rejected native proposal is not an uncertain provider effect. Recover the
// independently measured receipt by the original exact request/attempt key,
// including the historical case before failure effects retained that receipt.
// This is read-only evidence, never authority or an independent budget grant.
export function verifyRejectedCloudflareProposal(store,{packet_ref,mission_id,invocation,trace}={}){
 const denied=()=>({ok:false,error:'native_rejected_proposal_receipt_unverified'});
 const inv=invocation?.payload,q=inv?.input?.model_request;
 const effect=trace?.payload?.effect,error=effect?.error;
 const abstained=trace?.payload?.outcome==='ok'&&effect?.choice?.finish_reason==='stop'&&!effect.choice.message?.tool_calls?.length;
 const priorProjection=abstained?reviewedProjection(q):null;
 if(inv?.handler_instance_ref!==id||inv?.principal_ref!=='principal:jhn'||
    inv?.mandate_ref!==STANDING_MANDATE_REF||inv?.logical_agent_ref!=='agent:jhn'||
    inv?.capability!==route.capability||inv.input?.assigned_agent_ref!=='agent:jhn.subagent:worker'||
    inv.input?.mission_id!==mission_id||inv.input?.disclosure_class!=='public'||
    !boundedRequest(q,inv.input.mission_attempt)||
    (abstained?(!exactKeys(priorProjection,['need','reviewed_routes'])||typeof priorProjection.need!=='string'||
      !equal(priorProjection.reviewed_routes,[route])):
      !/^magistral_invalid_tool_choice(?:_(?:output_limit|finish_reason_invalid|finish_reason_conflict|missing_call|multiple_calls|malformed_call))?$/.test(error||'')))return denied();
 const attempt_ref=inv.input.mission_attempt?.attempt_ref;
 if(!/^attempt:[a-f0-9]{64}$/.test(attempt_ref||''))return denied();
 const at=Date.parse(invocation.time?.recorded_at),day=86400000;
 if(!Number.isFinite(at)||typeof store.listBudgetTopics!=='function')return denied();
 const key='cloudflare-native:'+createHash('sha256').update(JSON.stringify({packet_ref,attempt_ref,consumer:'judgment'})).digest('hex');
 const request={messages:q.messages,tools:q.tools,tool_choice:q.tool_choice,max_tokens:q.max_tokens};
 const requestHash=wireHash(request), candidates=[];
 for(const topic of store.listBudgetTopics()){
   const match=/^execution-budget:(budget:cloudflare:cf-[a-f0-9]{64}:(\d+))$/.exec(topic);
   if(!match||Math.abs(Number(match[2])-Math.floor(at/day)*day)>day)continue;
   const budget=match[1];
   const start=store.eventByIdempotency('execution-budget:observe-start:'+budget+':'+key)||
     store.eventByIdempotency('execution-budget:reserve:'+budget+':'+key);
   if(!start)continue;
   const observed=start.event_type==='ExecutionBudgetObservationStarted';
   const rid='reservation:'+budget+':'+key,oid='observation:'+budget+':'+key;
   if(start.topic.id!==topic||(observed?(start.payload?.observation_id!==oid||start.payload.request_hash!=='sha256:'+requestHash):
     (start.event_type!=='ExecutionBudgetReservation'||start.payload?.reservation?.reservation_id!==rid)))return denied();
   const receipt=store.eventByIdempotency(observed?'execution-budget:observe-record:'+budget+':'+oid:
     'execution-budget:settle:'+budget+':settle:'+rid);
   const e=receipt?.payload?.evidence;
   if(receipt?.topic.id!==topic||receipt.topic.seq<=start.topic.seq||
      (observed?(receipt.event_type!=='ExecutionBudgetObservationRecorded'||receipt.payload.observation_id!==oid):
       (receipt.event_type!=='ExecutionBudgetSettlement'||receipt.payload.reservation_id!==rid))||
      e?.evidence_ref!=='cop:event:'+start.event_id||e.http_status!==200||
      e.measurement?.status!=='measured'||e.measurement.resource_type!=='compute/cloudflare_neurons'||
      e.accounting_rounding!=='ceiling_at_grant_scale'||
      e.observation_hash!==createHash('sha256').update(JSON.stringify({request_hash:requestHash,measurement:e.measurement,
        accounting_quantity:e.accounting_quantity,status:e.http_status})).digest('hex')||
      store.auditTopicCommitment(topic)?.ok!==true)return denied();
   const grant=store.listTopic(topic).find(x=>x.event_type==='ExecutionBudgetGrant'&&x.topic.seq<start.topic.seq);
   if(grant?.payload?.principal_ref!==inv.principal_ref||grant?.payload?.mandate_ref!==inv.mandate_ref||
      !Object.keys(receipt.payload.usage||{}).length)return denied();
   candidates.push('cop:event:'+receipt.event_id);
 }
 if(candidates.length!==1)return denied();
 const retained=effect.resource_assessments?.find(a=>a.resource_type==='compute/cloudflare_neurons');
 if(error!=='magistral_invalid_tool_choice'&&retained?.evidence_ref!==candidates[0])return denied();
 if(retained?.evidence_ref&&retained.evidence_ref!==candidates[0])return denied();
 if(abstained&&effect.native_receipt_ref!==candidates[0])return denied();
 return {ok:true,receipt_ref:candidates[0],...(abstained?{disposition:'semantic_reconsideration',reviewed_effect_hash:hashPayload(MCP_CGROUP_REVIEWED_EFFECT)}:{})};
}

export function createCloudflareWorkerJudgmentHost({store,verifyIssuer,getVault,describeExactAct,fetchImpl=fetch,timeoutMs=90000}={}){
 if(store?.kind!=='sqlite'||[verifyIssuer,getVault,describeExactAct,fetchImpl].some(f=>typeof f!=='function')||
    !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)throw TypeError('trusted_worker_judgment_host_required');
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
 return function forCaller(auth){
   const verifyRejectedProposal=evidence=>verifyRejectedCloudflareProposal(store,evidence);
   async function review(q,ctx){
     if(!boundedRequest(q,ctx?.mission_attempt)||auth?.actor!=='agent:jhn'||ctx?.agent_ref!=='agent:jhn.subagent:worker'||
        ctx.mandate_ref!==STANDING_MANDATE_REF||!/^pkt-mcp-[a-f0-9-]{36}$/.test(ctx.work_ref||'')||
        !/^packet:https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/\d+$/.test(ctx.packet_ref||'')||
        typeof ctx.mission_id!=='string'||!ctx.mission_id.endsWith(':proposal'))return null;
     const m=resolveMandate(store,STANDING_MANDATE_REF);
     if(m?.version!==ctx.mandate_version||!matchesStandingOperation(m.scope,STANDING_GENERAL_HOST_PROFILE,route)||
       !assessJohnCopAuthority({store,auth,mandate_ref:STANDING_MANDATE_REF,version_pin:ctx.mandate_version,
         capability:route.capability,ledger,verifyIssuer,transport_mandate_label:STANDING_TRANSPORT_LABEL}).preflight_ok)return null;
     const work=await describeExactAct({auth,work_ref:ctx.work_ref,source_ref:ctx.packet_ref.slice(7)});
     if(!matchesReviewedMcpCgroupWork(work,ctx))return null;
     return m;
   }
   function execution(ctx){
     const r=resolveLogicalMissionAttempt({store,packet_ref:ctx.packet_ref,mission_id:ctx.mission_id,
       budget_id:STANDING_BUDGET_ID,prior_settlement_ref:ctx.mission_attempt?.prior_settlement_ref??null,verifyRejectedProposal});
     if(!r.ok||!r.attempt||!equal(r.attempt,ctx.mission_attempt))return null;
     const priorAct=r.attempt.prior_rejected_act_ref||r.attempt.prior_abstained_act_ref;
     if(priorAct){
       const previous=store.listTopic(ctx.packet_ref).find(e=>e.payload?.kind==='CapabilityInvocation'&&e.payload.act_id===priorAct);
       if(!equal(previous?.payload?.input?.work_binding,{work_ref:ctx.work_ref})||previous?.payload?.input?.assigned_agent_ref!==ctx.agent_ref)return null;
     }
     return r;
   }
   function activeDispatch(q,ctx,r){
     const input=ctx.governed_input;
     if(!input||!equal(input.model_request,q)||input.disclosure_class!=='public'||
        input.purpose!=='bounded_capability_proposal'||input.mission_id!==ctx.mission_id||
        !equal(input.mission_attempt,r.attempt)||!equal(input.work_binding,{work_ref:ctx.work_ref})||
        input.assigned_agent_ref!==ctx.agent_ref||input.authority_agent_ref!=='agent:jhn')return false;
     // The existing Core journal verifies the entire binding, not merely a
     // caller-supplied dispatch reference. This specific supervised mission
     // uses the default context of dispatchLogicalAgentMission.
     const reservation_key=r.idempotency_key+':reserve';
     const binding={budget_id:STANDING_BUDGET_ID,reservation_key,principal_ref:'principal:jhn',
       mandate_ref:STANDING_MANDATE_REF,mandate_version:ctx.mandate_version,logical_agent_ref:'agent:jhn',
       handler_id:id,capability:route.capability,input_hash:hashPayload(input),demand_hash:hashPayload({max_steps:1}),
       context_hash:hashPayload({packet_id:ctx.packet_ref,provisional_cost:null,forecasts:[],resource_assessments:[],
         effectiveRisk:null,effectiveExposure:null,priorExposure:null,observed_exposure:null,action_category:null})};
     const state=createGovernedDispatchJournal({store,topic_id:ctx.packet_ref,idempotency_key:r.idempotency_key,binding}).inspect();
     if(!state.ok||state.status!=='outcome_unknown'||state.intent?.event_id!==ctx.dispatch_ref)return false;
     const rid='reservation:'+STANDING_BUDGET_ID+':'+reservation_key;
     const snap=ledger.snapshot(),p=store.budgetProjection?.(rootTopic);
     if(!p||p.snapshot.version!==snap.version||p.snapshot.version!==store.topicCommitment?.(rootTopic)?.seq)return false;
     const reservation=p.reservations.get(rid);
     return reservation?.status==='reserved'&&!reservation.usage_unknown&&equal(reservation.demand,{max_steps:1});
   }
   async function preflight(q,ctx){
     try{
       if(!await review(q,ctx)||!execution(ctx))return deny('member_native_successor_not_admitted');
       const vault=await getVault();
       // Resolve, do not issue or spend the daily grant. No inference and no
       // outer Step are consumed when the native allowance is not available.
       const pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async()=>false});
       if(!pool.ok)return deny(pool.code??pool.error??'native_pool_unavailable');
       const snap=pool.context.ledger.snapshot(),d=pool.dimension;
       return snap.available[d]>0&&!snap.pending_observation?{ok:true}:deny('native_pool_unavailable');
     }catch{return deny('member_native_preflight_failed')}
   }
   async function chatCompletions(q,ctx){
     const signal=AbortSignal.timeout(timeoutMs);
     try{
       if(!await review(q,ctx))return deny('member_native_successor_not_admitted');
       const r=execution(ctx);if(!r||!activeDispatch(q,ctx,r))return deny('member_native_dispatch_unverified');
       const request={messages:q.messages,tools:q.tools,tool_choice:q.tool_choice,max_tokens:q.max_tokens};
       const packet_id=ctx.packet_ref,attempt_ref=r.attempt.attempt_ref;
       const live=async()=>!signal.aborted&&!!await review(q,ctx)&&activeDispatch(q,ctx,r)&&!signal.aborted;
       const vault=await getVault();
       const expectedWire=wireHash(request);
       const pool=await resolveJohnDailyNativePool({store,verifyIssuer,vault,verifyAdmission:async i=>
         i.packet_ref===packet_id&&i.attempt_ref===attempt_ref&&i.consumer==='judgment'&&
         i.request_hash===expectedWire&&i.max_billable_usd==='0'&&await live()});
       if(!pool.ok)return deny(pool.code??pool.error??'native_pool_unavailable');
       // No call to createCloudflareFreeCopOperation: the outer Worker Act
       // already owns the exact Step. Only the native resource is debited here.
       const result=await runAdmittedCloudflareNativeJudgment({nativePool:{...pool.context,reserveAvailable:true},
         packet_id,attempt_ref,request,vault,fetchImpl,signal,authority:live});
       if(!result.ok)return deny(result.code??result.outcome??'native_provider_unavailable');
       return {ok:true,body:{choices:[result.choice],usage:result.usage},native_receipt_ref:result.native_receipt_ref,
         resource_assessments:cloudflareJudgmentResourceAssessments(result)};
     }catch{return deny('member_native_dispatch_uncertain')}
   }
   return Object.freeze({id,model:CF_FREE_CHAT_MODEL,preflight,chatCompletions,verifyRejectedProposal});
 };
}

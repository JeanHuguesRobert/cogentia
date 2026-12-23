/** Native Judgment inside an already admitted supervised Worker Act. The
 * trusted standing host resolves the existing commission, issuer, Step and
 * native allowance. No second governed invocation, grant or fallback. */
import {createHash} from 'node:crypto';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {createGovernedDispatchJournal} from '../../../inseme/packages/cop-core/src/governed-dispatch.js';
import {resolveLogicalMissionAttempt} from '../../../inseme/packages/cop-core/src/logical-agent-mission.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {STANDING_BUDGET_ID,STANDING_MANDATE_REF,STANDING_TRANSPORT_LABEL,STANDING_GENERAL_HOST_PROFILE,matchesStandingOperation} from './john-standing-host-policy.js';
import {resolveJohnDailyNativePool} from './john-native-resource-policy.mjs';
import {matchesReviewedMcpCgroupWork} from './cps-member-work-loop.js';
import {runAdmittedCloudflareNativeJudgment,cloudflareJudgmentResourceAssessments} from './cloudflare-free-judgment-cop.mjs';
import {exactKeys} from './commissioned-work-routes.js';
const id='handler:magistral:cloudflare-workers-free';
const deny=error=>({ok:false,error});
const equal=(a,b)=>hashPayload(a)===hashPayload(b);
const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const rootTopic='execution-budget:'+STANDING_BUDGET_ID;
const reviewedTool={type:'function',function:{name:'cogentia_work_turn',
 description:'Select the single host-reviewed observation. No arguments may be supplied. The host decides admission.',
 parameters:{type:'object',properties:{},additionalProperties:false}}};
function boundedRequest(q){
 return exactKeys(q,['model','stream','max_tokens','messages','tools','tool_choice'])&&q.model===CF_FREE_CHAT_MODEL&&
   q.stream===false&&q.max_tokens===512&&q.tool_choice==='auto'&&equal(q.tools,[reviewedTool])&&
   Array.isArray(q.messages)&&q.messages.length===2&&q.messages.every((m,i)=>
     exactKeys(m,['role','content'])&&m.role===(i===0?'system':'user')&&typeof m.content==='string'&&
     m.content.trim()&&m.content.length<=4000);
}
const wireHash=request=>createHash('sha256').update(JSON.stringify(JSON.stringify({
 ...request,model:CF_FREE_CHAT_MODEL,temperature:0,stream:false}))).digest('hex');

export function createCloudflareWorkerJudgmentHost({store,verifyIssuer,getVault,describeExactAct,fetchImpl=fetch,timeoutMs=90000}={}){
 if(store?.kind!=='sqlite'||[verifyIssuer,getVault,describeExactAct,fetchImpl].some(f=>typeof f!=='function')||
    !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>120000)throw TypeError('trusted_worker_judgment_host_required');
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
 return function forCaller(auth){
   async function review(q,ctx){
     if(!boundedRequest(q)||auth?.actor!=='agent:jhn'||ctx?.agent_ref!=='agent:jhn.subagent:worker'||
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
       budget_id:STANDING_BUDGET_ID,prior_settlement_ref:ctx.mission_attempt?.prior_settlement_ref??null});
     return r.ok&&r.attempt&&equal(r.attempt,ctx.mission_attempt)?r:null;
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
   return Object.freeze({id,model:CF_FREE_CHAT_MODEL,preflight,chatCompletions});
 };
}

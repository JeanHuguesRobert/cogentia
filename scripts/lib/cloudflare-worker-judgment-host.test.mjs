import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger,recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createJohnDailyNativePoolIssuer} from './john-native-resource-policy.mjs';
import {JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY} from './john-native-resource-scope.mjs';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {STANDING_MANDATE_REF,STANDING_BUDGET_ID,STANDING_TRANSPORT_LABEL} from './john-standing-host-policy.js';
import {createCloudflareWorkerJudgmentHost,verifyRejectedCloudflareProposal} from './cloudflare-worker-judgment-host.mjs';
import {createTwinCompositeRuntime} from './agent-composite-runtime.js';
import {runCpsMemberWorkLoop,MCP_CGROUP_OBSERVATION_ACT,MCP_CGROUP_OBSERVATION_PURPOSE,MCP_CGROUP_OBSERVATION_COMPLETION} from './cps-member-work-loop.js';
import {canonicalPayloadHash} from './effect-contract.js';

for(const policy of [JOHN_NATIVE_RESOURCE_POLICY,JOHN_NATIVE_OBSERVATION_POLICY])
for(const variant of ['accepted','output_limit','finish_reason_conflict','multiple_calls','missing_call','repeated_output_limit','semantic_reconsideration','semantic_abstains'])
test('reconciled Worker loop with actual governed native transport: '+policy.kind+' / '+variant,async()=>{
 const store=createSqliteCopEventStore(':memory:');
 const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:STANDING_MANDATE_REF});
 const vault={withSecret:async(ref,fn)=>fn(ref.endsWith('account_id')?'a'.repeat(32):'fixture-secret')};
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'},{headers:{authorization:'Bearer fixture-token'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':STANDING_TRANSPORT_LABEL}});
 const agent_ref='agent:jhn.subagent:worker',packet_ref='packet:https://github.com/example/repo/issues/82',work_ref='pkt-mcp-00000000-0000-4000-8000-000000000082';
 const mission_id='mission:fixture:loop',proposalMission=mission_id+':proposal';
 const {capability,...arguments_}=MCP_CGROUP_OBSERVATION_ACT;
 const work={packet_ref:work_ref,work_ref:packet_ref.slice(7),purpose:MCP_CGROUP_OBSERVATION_PURPOSE,completion:MCP_CGROUP_OBSERVATION_COMPLETION,capability,arguments:arguments_};
 let posts=0,feedbacks=0,executions=0,leases=0,allowWork=true,allowProof=true,fixtureEffect=null;
 const semantic=variant.startsWith('semantic_');let legacyPresentation=semantic,pinnedReads=0;
 const historicalContext={checkpoint_ref:'private-checkpoint',projection_ref:'projection',public_source_ref:'source',provider_freshness:'last_observed_only'};
 const describe=async args=>allowWork&&args.auth===auth&&args.work_ref===work_ref&&args.source_ref===packet_ref.slice(7)?work:null;
 try{
  recordMandateDeclaration(store,{mandate_id:STANDING_MANDATE_REF,version:'v14',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   scope:{allowed_actions:['host.process.run','vault.secret.use'],budget_ceiling:{max_steps:30},vault_policy:{agent_visible_values:false},
   standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}],native_resource_allowance:policy}});
  recordExecutionBudgetGrant(store,{budget_id:STANDING_BUDGET_ID,mandate_ref:STANDING_MANDATE_REF,principal_ref:'principal:jhn',limits:{max_steps:30}});
  const root=createEventSourcedExecutionBudgetLedger({store,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
  const funded=await createJohnDailyNativePoolIssuer({store,verifyIssuer,vault})();assert(funded.ok,JSON.stringify(funded));
  const pool=createEventSourcedExecutionBudgetLedger({store,budget_id:funded.budget_id,require_authority_grant:true});
  const host=createCloudflareWorkerJudgmentHost({store,verifyIssuer,getVault:async()=>{leases++;return vault},describeExactAct:describe,fetchImpl:async(url,opts)=>{
    if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
    posts++;const body=JSON.parse(opts.body);
    assert.equal(body.model,'@cf/zai-org/glm-4.7-flash');assert.equal(body.max_tokens,posts===1?512:1024);
    assert.equal(body.tools[0].function.name,'cogentia_work_turn');assert.deepEqual(body.tools[0].function.parameters,{type:'object',properties:{},additionalProperties:false});
    assert(!opts.body.includes('private-checkpoint'));assert(!opts.body.includes(MCP_CGROUP_OBSERVATION_ACT.command));assert(!opts.body.includes(work_ref));
    if(legacyPresentation){assert(opts.body.includes('host.process.run'));assert(!opts.body.includes('reviewed_act'));}
    else{assert(!opts.body.includes('host.process.run'));assert(opts.body.includes('Read-only observation of MCP service status and identity'));}
    if(semantic&&posts===3)assert(opts.body.includes('historical commissioned mission context'));assert.equal(body.tool_choice,'auto');
    assert.equal(root.snapshot().settled.max_steps,posts);assert.equal(root.snapshot().reserved.max_steps,1);
    const call={id:'fixture',type:'function',function:{name:'cogentia_work_turn',arguments:'{}'}};
    const kind=semantic?(posts===1?'output_limit':posts===2||variant==='semantic_abstains'?'abstain':'accepted'):
      variant==='repeated_output_limit'?'output_limit':posts===1?variant:'accepted';
    const choice={finish_reason:kind==='output_limit'?'length':kind==='finish_reason_conflict'||kind==='abstain'?'stop':'tool_calls',
      message:{content:kind==='abstain'?'The presented action does not match the need.':null,...(['output_limit','abstain'].includes(kind)?{}:{tool_calls:kind==='missing_call'?[]:kind==='multiple_calls'?[call,{...call,id:'fixture-2'}]:[call]})}};
    return Response.json({choices:[choice],usage:{prompt_tokens:200,completion_tokens:100,total_tokens:300,neurons:5}});
  }});
  const port=host(auth);const args={agent_ref,packet_ref,mission_id,work_ref,prompt:'Resume exact observation',resume_local:true,disclosure_class:'public'};
  const nativeJudgment={...port,verifyRejectedProposal:e=>allowProof?port.verifyRejectedProposal(e):{ok:false},async chatCompletions(q,ctx){
    const priorLeases=leases,priorPosts=posts;
    assert.equal((await port.chatCompletions(q,{...ctx,dispatch_ref:'00000000-0000-4000-8000-000000000099'})).error,'member_native_dispatch_unverified');
    const changed={...q,messages:[q.messages[0],{...q.messages[1],content:'Altered request'}]};
    assert.equal((await port.chatCompletions(changed,ctx)).error,ctx.mission_attempt.prior_abstained_act_ref?'member_native_successor_not_admitted':'member_native_dispatch_unverified');
    assert.equal(leases,priorLeases);assert.equal(posts,priorPosts);
    return port.chatCompletions(q,ctx);
  }};
  const actualRuntime=createTwinCompositeRuntime({store,nativeJudgment,resolvePublicContext:async(_ref,opts)=>{if(semantic&&posts>=2){assert.deepEqual(opts?.pinned,historicalContext);pinnedReads++;}return {text:'Public next action',source_url:'https://github.com/example/repo/issues/82',...historicalContext};},router:{chatCompletions:async q=>{assert(!q.tools,'wrong text route for native proposal');feedbacks++;return {ok:true,body:{choices:[{message:{content:'Observed stable counters; remaining work not established.'}}]}}}}});
  // Reproduce the historical transport-only presentation for the first two
  // observations. The same runtime/ledger/host then sees the corrected input.
  const runtime={...actualRuntime,run:(m,o)=>actualRuntime.run(legacyPresentation&&m.mission_id===proposalMission?{...m,
    prompt:'Choose one allowed tool call for the need.\n\n'+JSON.stringify({need:'Read-only observation',reviewed_routes:[{capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]})}:m,o)};
  assert(runtime.declare({agent_ref,profile_ref:'profile:john-worker',member_of:[],declaration_id:'fixture'}).ok);assert(runtime.activate({agent_ref,expected_revision:1,operation_id:'ready'}).ok);
  const counters={max:4,oom:0,oom_kill:0};const evidence={active:true,stable:true,current_bytes:8,peak_bytes:10,limit_bytes:20,swap_bytes:0,swap_limit_bytes:4,events:counters,local_events:counters};
  const run=()=>runCpsMemberWorkLoop({runtime,describe,args,auth,describeTool:async()=>({name:'cogentia_work_turn',inputSchema:{properties:{capability:{enum:['host.process.run']},arguments:{}}}}),execute:async input=>{
    assert.equal(input.args.work_ref,work_ref);assert.equal(input.args.command,arguments_.command);assert.equal(input.auth,auth);
    if(!fixtureEffect){executions++;const effect={ok:true,exit_code:0,output_truncated:false,stdout:JSON.stringify(evidence),stderr:''};fixtureEffect={...effect,trace:{trace_id:'fixture-receipt',capability:'host.process.run',provider_receipt:{status:'success',receipt_hash:canonicalPayloadHash(effect)},verification:{ok:true,cop_spend:{accounting_complete:true,accounting_locality:'packet',packet_ref:work_ref,budget_id:'budget:'+work_ref}}}};}
    return {ok:true,packet_ref:work_ref,task:{result:{result:fixtureEffect}}};
  }});
  const base='twin-member:'+packet_ref+':'+proposalMission;
  const reserved=root.reserve({idempotency_key:base+':reserve',expected_version:root.snapshot().version,demand:{max_steps:1}});assert(reserved.ok);
  const first=await run();assert.equal(first.proposal.error,'legacy_reservation_requires_reconciliation');assert.equal(posts,0);assert.equal(executions,0);
  const prior=store.eventByIdempotency('execution-budget:reserve:'+STANDING_BUDGET_ID+':'+base+':reserve');
  assert(root.settle({reservation_id:reserved.reservation.reservation_id,expected_version:root.snapshot().version,idempotency_key:base+':settle',usage:{max_steps:1},evidence:{kind:'historical_provider_consumption_reconciliation',proposal_outcome:'text_only_not_native_tool_proposal',reservation_event_ref:prior.event_id,evidence_ref:'sha256:'+'1'.repeat(64),provider_log_sha256:'2'.repeat(64),request_ref:'req_fixture',observed_usage:{max_steps:1}}}).ok);
  assert.equal((await host({}).preflight({},{})).ok,false);assert.equal((await port.chatCompletions({},{})).ok,false);assert.equal(leases,0);
  allowWork=false;assert.equal((await run()).error,'cps_member_reviewed_observation_unavailable');allowWork=true;
  const done=await run();
  if(variant!=='accepted'){
   assert.equal(done.ok,false);assert.equal(done.error,'cps_member_proposal_not_admitted');
   assert.equal(done.proposal.error,'magistral_invalid_tool_choice_'+(semantic||variant==='repeated_output_limit'?'output_limit':variant));
   assert.equal(done.proposal.receipt.outcome,'failed');
   assert.equal(posts,1);assert.equal(executions,0);assert.equal(feedbacks,0);
   assert.equal(root.snapshot().settled.max_steps,2);assert.equal(root.snapshot().reserved.max_steps,0);
   const trace=store.listTopic(packet_ref).find(e=>e.payload?.kind==='Trace'&&e.payload.act_id===done.proposal.act_id);
   assert.equal(trace.payload.effect.execution_budget_settlement.mode,'observed');
   assert.deepEqual(trace.payload.effect.execution_usage,{max_steps:1});
   const measured=trace.payload.effect.resource_assessments.find(a=>a.resource_type==='compute/cloudflare_neurons');
   assert.equal(measured.status,'measured');assert(measured.evidence_ref.startsWith('cop:event:'));
   const receipt=store.eventById(measured.evidence_ref.slice('cop:event:'.length));
   assert.equal(receipt.event_type,policy.accounting_mode?'ExecutionBudgetObservationRecorded':'ExecutionBudgetSettlement');
   assert.equal(receipt.payload.usage[funded.dimension],50000);
   assert.equal(pool.snapshot().settled[funded.dimension],50000);assert.equal(pool.snapshot().reserved[funded.dimension],0);
   const invocation=store.listTopic(packet_ref).find(e=>e.payload?.kind==='CapabilityInvocation'&&e.payload.act_id===done.proposal.act_id);
   const proofInput={packet_ref,mission_id:proposalMission,invocation,trace};
   assert.equal(verifyRejectedCloudflareProposal(store,proofInput).receipt_ref,measured.evidence_ref);
   const altered=structuredClone(proofInput);altered.invocation.payload.input.model_request.messages[1].content='Wrong request';
   assert.equal(verifyRejectedCloudflareProposal(store,altered).ok,false);
   // Proof unavailability retains the old fence, with no new reservation.
   allowProof=false;const before=store.replay();const blocked=await run();assert.equal(blocked.ok,false);assert.equal(posts,1);
   assert.equal(executions,0);assert.equal(feedbacks,0);assert.deepEqual(store.replay(),before);allowProof=true;
   const retry=await run();assert.equal(posts,2);assert.equal(pool.snapshot().settled[funded.dimension],100000);
   assert.equal(root.snapshot().reserved.max_steps,0);assert.equal(pool.snapshot().reserved[funded.dimension],0);
   const invocations=store.listTopic(packet_ref).filter(e=>e.payload?.kind==='CapabilityInvocation'&&e.payload.input.mission_id===proposalMission);
   assert.equal(invocations.length,2);const second=invocations[1].payload;
   assert.equal(second.input.mission_attempt.prior_rejected_act_ref,done.proposal.act_id);
   assert.equal(second.input.mission_attempt.prior_native_receipt_ref,measured.evidence_ref);
   assert.notEqual(second.input.mission_attempt.attempt_ref,invocation.payload.input.mission_attempt.attempt_ref);
   if(semantic){
     assert.equal(retry.ok,false);assert.equal(retry.proposal.ok,true);assert.equal(retry.proposal.choice.finish_reason,'stop');
     assert.equal(executions,0);assert.equal(feedbacks,0);
     const abstained=store.listTopic(packet_ref).find(e=>e.payload?.kind==='Trace'&&e.payload.act_id===retry.proposal.act_id);
     const oldProof=verifyRejectedCloudflareProposal(store,{packet_ref,mission_id:proposalMission,invocation:invocations[1],trace:abstained});
     assert.equal(oldProof.disposition,'semantic_reconsideration');assert.equal(oldProof.receipt_ref,abstained.payload.effect.native_receipt_ref);
     legacyPresentation=false;
     const reconsidered=await run();assert.equal(posts,3);assert.equal(pool.snapshot().settled[funded.dimension],150000);
     const third=store.listTopic(packet_ref).filter(e=>e.payload?.kind==='CapabilityInvocation'&&e.payload.input.mission_id===proposalMission).at(-1);
     assert.equal(third.payload.input.mission_attempt.prior_abstained_act_ref,retry.proposal.act_id);
     assert.equal(third.payload.input.mission_attempt.prior_native_receipt_ref,oldProof.receipt_ref);
     assert.equal(third.payload.input.mission_attempt.reviewed_effect_hash,oldProof.reviewed_effect_hash);
     assert(pinnedReads>0);const snapshot=store.replay();const replay=await run();assert.equal(posts,3);
     if(variant==='semantic_abstains'){
       assert.equal(reconsidered.ok,false);assert.equal(reconsidered.proposal.choice.finish_reason,'stop');assert.equal(replay.ok,false);assert.equal(executions,0);assert.equal(feedbacks,0);
     }else{
       assert(reconsidered.ok,JSON.stringify(reconsidered));assert(replay.ok,JSON.stringify(replay));assert.equal(executions,1);assert.equal(feedbacks,1);assert.equal(replay.proposal_act_id,reconsidered.proposal_act_id);
     }
     assert.deepEqual(store.replay(),snapshot);assert(store.auditCommitments().ok);return;
   }
   const beforeReplay=store.replay();const replay=await run();
   if(variant==='repeated_output_limit'){
     assert.equal(retry.ok,false);assert.equal(retry.proposal.error,'magistral_invalid_tool_choice_output_limit');
     assert.equal(replay.ok,false);assert.equal(executions,0);assert.equal(feedbacks,0);assert.equal(root.snapshot().settled.max_steps,3);
   }else{
     assert(retry.ok,JSON.stringify(retry));assert(replay.ok,JSON.stringify(replay));assert.deepEqual(retry.observation,evidence);
     assert.equal(replay.proposal_act_id,retry.proposal_act_id);assert.equal(replay.feedback_act_id,retry.feedback_act_id);
     assert.equal(executions,1);assert.equal(feedbacks,1);assert.equal(root.snapshot().settled.max_steps,4);
   }
   assert.equal(posts,2);assert.deepEqual(store.replay(),beforeReplay);assert(store.auditCommitments().ok);
   return;
  }
  assert(done.ok,JSON.stringify(done));assert.deepEqual(done.observation,evidence);assert.equal(posts,1);assert.equal(executions,1);assert.equal(feedbacks,1);
  assert.equal(root.snapshot().settled.max_steps,3);assert.equal(root.snapshot().reserved.max_steps,0);
  assert.equal(pool.snapshot().settled[funded.dimension],50000);assert.equal(pool.snapshot().reserved[funded.dimension],0);
  const trace=store.listTopic(packet_ref).find(e=>e.payload?.kind==='Trace'&&e.payload.act_id===done.proposal_act_id);assert(trace?.payload?.effect?.native_receipt_ref);
  const nativeReceipt=store.eventById(trace.payload.effect.native_receipt_ref.slice('cop:event:'.length));assert.equal(nativeReceipt.event_type,policy.accounting_mode?'ExecutionBudgetObservationRecorded':'ExecutionBudgetSettlement');assert.equal(nativeReceipt.payload.usage[funded.dimension],50000);
  const before=store.replay();const replay=await run();assert(replay.ok,JSON.stringify(replay));assert.equal(replay.proposal_act_id,done.proposal_act_id);assert.equal(replay.feedback_act_id,done.feedback_act_id);assert.equal(posts,1);assert.equal(executions,1);assert.equal(feedbacks,1);assert.deepEqual(store.replay(),before);assert(store.auditCommitments().ok);
 }finally{store.close()}
});

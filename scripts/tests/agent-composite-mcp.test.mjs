import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMcpCore} from '../lib/cogentia-mcp-core.js';
import {createTwinCompositeRuntime} from '../lib/agent-composite-runtime.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {declareLogicalAgent} from '../../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';

const envBase={
  COGENTIA_MCP_VIEW:'public',
  COGENTIA_MCP_JHN_MUTATE:'1',
  COGENTIA_MCP_JHN_TOKEN:'test-only-jhn-token',
};
const cmd=(name,args={})=>({jsonrpc:'2.0',id:3,method:'tools/call',
  params:{name,arguments:args}});
const attested={headers:{authorization:'Bearer test-only-jhn-token',
  'x-cogentia-actor':'agent:jhn'}};
function result(response){return response?.result?.structuredContent?.data||
  response?.result?.structuredContent||response?.result;}
test('anonymous and OAuth read-only callers cannot see/use hosted-agent mutation tools',async()=>{
  const core=createMcpCore(envBase);
  const listing=(await core.handleJsonRpc({jsonrpc:'2.0',id:1,
    method:'tools/list',params:{}},{headers:{}})).result.tools;
  assert.ok(!listing.some(x=>x.name==='cogentia_agent_member_run'));
  assert.ok(!listing.some(x=>x.name==='cogentia_agent_members_list'));
  const refused=await core.handleJsonRpc(cmd('cogentia_agent_member_declare',
    {agent_ref:'agent:fake'}),{headers:{}});
  assert.equal(refused.result.isError,true);
});
test('JHN-attested MCP routes declare + activate through existing COP on disposable SQLite',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'cogentia-twin-mcp-'));
  const db=join(dir,'cop.sqlite');
  const store=createSqliteCopEventStore(db);
  try{
    recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',
      principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
      scope:{allowed_actions:['host.process.run']}});
    recordExecutionBudgetGrant(store,{
      budget_id:'budget:mandate:jhn:john-root',
      mandate_ref:'mandate:jhn:john-root',principal_ref:'principal:jhn',
      limits:{max_steps:5}});
    store.close();
    const core=createMcpCore({...envBase,COGENTIA_JOHN_COP_STORE_PATH:db});
    const list=(await core.handleJsonRpc({jsonrpc:'2.0',id:2,
      method:'tools/list',params:{}},attested)).result.tools;
    assert.ok(list.some(x=>x.name==='cogentia_agent_member_declare'));
    assert.ok(list.some(x=>x.name==='cogentia_agent_members_sync'));
    const declare=await core.handleJsonRpc(cmd('cogentia_agent_member_declare',{
      agent_ref:'agent:minesteggio:vulcain',
      profile_ref:'profile:minesteggio:informatique',
      member_of:['organization:minesteggio'],
      declaration_id:'synthetic-vulcain',metadata:{synthetic:true}}),attested);
    assert.equal(result(declare).ok,true,JSON.stringify(declare).slice(0,2500));
    assert.equal(result(declare).supabase_projection.error,'supabase_projection_not_configured');
    const active=await core.handleJsonRpc(cmd('cogentia_agent_member_activate',{
      agent_ref:'agent:minesteggio:vulcain',expected_revision:1,
      operation_id:'synthetic-activate'}),attested);
    assert.equal(result(active).ok,true,JSON.stringify(active).slice(0,2500));
    assert.equal(result(active).supabase_projection.error,'supabase_projection_not_configured');
    const members=await core.handleJsonRpc(cmd('cogentia_agent_members_list',{
      member_of:'organization:minesteggio'}),attested);
    assert.equal(result(members).agents.length,1,JSON.stringify(members).slice(0,2500));
    assert.equal(result(members).agents[0].status,'available');
    const s=createSqliteCopEventStore(db);
    assert.equal(s.auditCommitments().ok,true);
    s.close();
  }finally{try{store.close();}catch{}rmSync(dir,{recursive:true,force:true});}
});


test('same generic runtime actually invokes injected Magistral handler under rooted mandate and COP budget',async()=>{
  const store=createSqliteCopEventStore(':memory:');
  try{
    recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',
      principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
      scope:{allowed_actions:['host.process.run'],budget_ceiling:{max_steps:5}}});
    recordExecutionBudgetGrant(store,{budget_id:'budget:mandate:jhn:john-root',
      mandate_ref:'mandate:jhn:john-root',principal_ref:'principal:jhn',
      limits:{max_steps:5}});
    let calls=0;
    let failing=false;
    const router={chatCompletions:async()=>{calls++;if(failing)return {ok:false,status:503,error:'ai_router_http_error',message:'All magistral nodes exhausted or unavailable.'};return {ok:true,
      body:{choices:[{message:{content:'Vulcain: analyse technique reçue.'}}]}};}};
    const runtime=createTwinCompositeRuntime({store,router});
    assert.equal(runtime.declare({agent_ref:'agent:minesteggio:vulcain',
      profile_ref:'profile:minesteggio:informatique',
      member_of:['organization:minesteggio'],declaration_id:'test-real-handler'}).ok,true);
    assert.equal(runtime.activate({agent_ref:'agent:minesteggio:vulcain',
      expected_revision:1,operation_id:'ready'}).ok,true);
    const result=await runtime.run({agent_ref:'agent:minesteggio:vulcain',
      packet_ref:'packet:minesteggio:analysis-test',mission_id:'mission:analysis-test',
      prompt:'Examiner un algorithme fictif de tri.'});
    assert.equal(result.ok,true,JSON.stringify(result));
    assert.equal(result.text,'Vulcain: analyse technique reçue.');
    assert.equal(result.authority_agent_ref,'agent:jhn');
    assert.equal(result.execution_relation,'supervised_member_handler');
    assert.ok(result.act_id);
    assert.equal(calls,1);
    failing=true;
    const failure=await runtime.run({agent_ref:'agent:minesteggio:vulcain',
      packet_ref:'packet:minesteggio:analysis-test',mission_id:'mission:failure-test',
      prompt:'Synthetic error-path test.'});
    assert.equal(failure.ok,false);
    assert.equal(failure.error,'magistral_ai_router_http_error_http_503_nodes_unavailable');
    assert.equal(failure.text,null);
    assert.equal(calls,2);
    assert.equal(store.auditCommitments().ok,true);
  }finally{store.close();}
});


test('legacy member declaration retries retain their immutable metadata',()=>{
  const store=createSqliteCopEventStore(':memory:');
  try{
    recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',
      principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
      scope:{allowed_actions:['host.process.run']}});
    const input={agent_ref:'agent:jhn:chatgpt',
      profile_ref:'profile:conversational.chatgpt',member_of:['twin:jhn'],
      declaration_id:'chatgpt-primary-jhn',source_ref:'principal-instruction:2026-11-21',
      metadata:{kind:'conversational',provider:'openai'}};
    assert.equal(declareLogicalAgent(store,{...input,twin_root_ref:'twin:jhn',
      issued_by_ref:'agent:jhn',reports_to:'agent:jhn',spawned_by:'agent:jhn'}).ok,true);
    const runtime=createTwinCompositeRuntime({store});
    assert.equal(runtime.declare(input).status,'already_declared');
    assert.equal(runtime.declare({...input,metadata:{kind:'different'}}).status,'declaration_id_conflict');
    assert.equal(runtime.declare({...input,declaration_id:'different-id'}).status,'agent_already_declared');
    const fresh={...input,agent_ref:'agent:jhn:other',declaration_id:'other-id'};
    assert.equal(runtime.declare(fresh).status,'declared');
    assert.equal(runtime.inspect({agent_ref:fresh.agent_ref}).metadata.managed_as,'supervised_member');
  }finally{store.close();}
});


test('offline public hydration preserves private checkpoint boundary and accounts one admitted mission',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
  recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',scope:{allowed_actions:['host.process.run']}});
  recordExecutionBudgetGrant(store,{budget_id:'budget:mandate:jhn:john-root',mandate_ref:'mandate:jhn:john-root',principal_ref:'principal:jhn',limits:{max_steps:5}});
  let calls=0,allow=false;
  const runtime=createTwinCompositeRuntime({store,resolvePublicContext:async()=>{if(!allow)throw Error('explicit_public_checkpoint_projection_required');return {text:'Public next task',source_url:'https://github.com/fixture/repo/issues/1#issuecomment-2',checkpoint_ref:'private-checkpoint-ref',projection_ref:'projection-ref',public_source_ref:'source-ref',provider_freshness:'last_observed_only'};},router:{chatCompletions:async q=>{calls++;assert(q.messages[1].content.includes('Public next task'));assert(!JSON.stringify(q).includes('private-checkpoint-ref'));return {ok:true,body:{choices:[{message:{content:'Public plan'}}]}};}}});
  const agent_ref='agent:jhn.subagent:worker';assert(runtime.declare({agent_ref,profile_ref:'profile:john-worker',member_of:[],declaration_id:'fixture-worker'}).ok);assert(runtime.activate({agent_ref,expected_revision:1,operation_id:'ready'}).ok);
  const args={agent_ref,packet_ref:'packet:https://github.com/fixture/repo/issues/82',mission_id:'mission:hydrate-fixture',prompt:'Resume',resume_local:true};
  assert.equal((await runtime.run(args)).error,'explicit_public_checkpoint_projection_required');assert.equal(calls,0);allow=true;const r=await runtime.run(args);assert(r.ok);assert.equal(calls,1);assert.equal(r.local_context.checkpoint_ref,'private-checkpoint-ref');assert(store.auditCommitments().ok);
 }finally{store.close();}
});

test('reconciled legacy native proposal uses a distinct trusted successor port, not the text router',async()=>{
 const store=createSqliteCopEventStore(':memory:');try{
 const mandate_ref='mandate:jhn:john-root',budget_id='budget:'+mandate_ref;
 recordMandateDeclaration(store,{mandate_id:mandate_ref,principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',scope:{allowed_actions:['host.process.run']}});
 recordExecutionBudgetGrant(store,{budget_id,mandate_ref,principal_ref:'principal:jhn',limits:{max_steps:5}});
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const agent_ref='agent:jhn.subagent:worker',packet_ref='packet:https://github.com/fixture/repo/issues/82',mission_id='mission:fixture:proposal';
 const base='twin-member:'+packet_ref+':'+mission_id;
 let nativeCalls=0,oldCalls=0,failCommit=false,available=true,preflights=0;
 const runtimeStore={...store,transaction(fn){return store.transaction(tx=>fn({...tx,append(e){
   if(failCommit&&e.payload?.kind==='CapabilityInvocation')throw Error('fixture interrupted final Act');
   return tx.append(e);
 }}));}};
 const router={chatCompletions:async()=>{oldCalls++;throw Error('wrong text provider');}};
 const nativeJudgment={id:'handler:magistral:cloudflare-fixture',model:'@cf/zai-org/glm-4.7-flash',async preflight(){preflights++;return {ok:available,error:'fixture_pool_unavailable'}},async chatCompletions(q,ctx){
  nativeCalls++;assert.equal(q.model,this.model);assert.equal(ctx.mission_id,mission_id);assert(ctx.dispatch_ref);assert(ctx.mission_attempt.prior_settlement_ref);assert(!JSON.stringify(q).includes(ctx.dispatch_ref));
  return {ok:true,native_receipt_ref:'cop:event:00000000-0000-4000-8000-000000000001',body:{choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{type:'function',function:{name:'observe',arguments:'{}'}}]}}]}};
 }};
 const runtime=createTwinCompositeRuntime({store:runtimeStore,router,nativeJudgment});
 assert(runtime.declare({agent_ref,profile_ref:'profile:john-worker',member_of:[],declaration_id:'fixture'}).ok);assert(runtime.activate({agent_ref,expected_revision:1,operation_id:'ready'}).ok);
 const args={agent_ref,packet_ref,mission_id,prompt:'Resume exact observation'};
 const opts={nativeTools:[{type:'function',function:{name:'observe',description:'Observe',parameters:{type:'object',properties:{},additionalProperties:false}}}],replaySafe:true,workBinding:{work_ref:'pkt-fixture'}};
 const reservation=ledger.reserve({idempotency_key:base+':reserve',expected_version:ledger.snapshot().version,demand:{max_steps:1}});assert(reservation.ok);
 assert.equal((await runtime.run(args,opts)).error,'legacy_reservation_requires_reconciliation');
 const prior=store.eventByIdempotency('execution-budget:reserve:'+budget_id+':'+base+':reserve');
 assert(ledger.settle({reservation_id:reservation.reservation.reservation_id,expected_version:ledger.snapshot().version,idempotency_key:base+':settle',usage:{max_steps:1},evidence:{kind:'historical_provider_consumption_reconciliation',proposal_outcome:'text_only_not_native_tool_proposal',reservation_event_ref:prior.event_id,evidence_ref:'sha256:'+'1'.repeat(64),provider_log_sha256:'2'.repeat(64),request_ref:'req_fixture',observed_usage:{max_steps:1}}}).ok);
 const settled=store.eventByIdempotency('execution-budget:settle:'+budget_id+':'+base+':settle');
 const successor={...opts,prior_settlement_ref:settled.event_id};
 const unavailable=createTwinCompositeRuntime({store,router});assert.equal((await unavailable.run(args,successor)).error,'member_native_successor_route_unavailable');
 assert.equal(nativeCalls,0);assert.equal(oldCalls,0);
 available=false;assert.equal((await runtime.run(args,successor)).error,'fixture_pool_unavailable');assert.equal(nativeCalls,0);assert.equal(ledger.snapshot().settled.max_steps,1);assert.equal(ledger.snapshot().reserved.max_steps,0);
 available=true;failCommit=true;
 const interrupted=await runtime.run(args,successor);assert.equal(interrupted.error,'governed_act_commit_unresolved');assert.equal(nativeCalls,1);assert.equal(ledger.snapshot().settled.max_steps,2);
 // Recovery of the observed result must not need another provider lease.
 available=false;failCommit=false;const preflightCount=preflights;
 const result=await runtime.run(args,successor);assert.equal(preflights,preflightCount);assert(result.ok,JSON.stringify(result));assert.equal(result.choice.finish_reason,'tool_calls');assert.equal(result.mission_id,mission_id);assert.equal(result.mission_attempt.prior_settlement_ref,settled.event_id);assert.equal(nativeCalls,1);
 const before=store.replay();const replay=await runtime.run(args,successor);assert(replay.ok);assert.equal(replay.act_id,result.act_id);assert.deepEqual(store.replay(),before);assert.equal(nativeCalls,1);assert.equal(oldCalls,0);
 assert.equal((await runtime.run({...args,prompt:'different'},successor)).error,'member_mission_input_conflict');assert.equal(nativeCalls,1);
 assert.equal(ledger.snapshot().settled.max_steps,2);assert.equal(ledger.snapshot().reserved.max_steps,0);assert(store.auditCommitments().ok);
 }finally{store.close()}
});

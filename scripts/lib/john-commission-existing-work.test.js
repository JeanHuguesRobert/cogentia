import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {projectPacketWorkAssignment} from '../../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveEventSourcedDelegatedBudget} from '../../../inseme/packages/cop-core/src/delegated-budget.js';
import {recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {johnStepBudgetPlan,fundConsentedStepExtension} from './john-step-budget-extension.mjs';
import {commissionedEffectiveVersion,onlyAllowedActionAdditions} from './commissioned-mandate-continuity.mjs';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {createLocalConsentServer} from '../ops/jhn-consent-local-server.js';
import {createCanonicalStandingMissionResolver} from './john-standing-mission-authority.js';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {createMcpCore} from './cogentia-mcp-core.js';
import {projectNasaWork} from './nasa-work-projection.js';
import {receiveWorkTurnHandoff,WORK_TURN_HANDOFF} from './cop-work-turn-handoff.js';
import {hostname} from 'node:os';
import {createTwinCompositeRuntime} from './agent-composite-runtime.js';
import {runCpsMemberWorkLoop,MCP_CGROUP_OBSERVATION_ACT,MCP_CGROUP_OBSERVATION_PURPOSE,MCP_CGROUP_OBSERVATION_COMPLETION} from './cps-member-work-loop.js';
import {WebSocket} from 'ws';
import {createNavigationGateway} from '../ops/navigation-assistant-gateway.js';
import {request as httpRequest} from 'node:http';
import {createExistingHostWorkCommissioner,createCommissionedHostWorkRunner,createExistingHostWorkCatalog,createCommissionedHostWorkDispatcher,stepBudgetAmendmentWorkClear,reconcileExpiredOwnerCommission} from './john-commission-existing-work.js';
const REF='mandate:jhn:john-root',BUDGET='budget:'+REF;
const now=new Date('2026-11-27T12:00:00Z');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async t=>({data:{user:{id:t==='owner-session'?owner:'other',email_confirmed_at:'confirmed',is_anonymous:false}}})}};
const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
function fixture(allowed=['host.process.run'],{packetPath=':memory:',rootPath=':memory:',rootSteps=5,requestOverride={}}={}){
 const rootStore=createSqliteCopEventStore(rootPath),packetStore=createSqliteCopEventStore(packetPath);
 const key=generateKeyPairSync('ed25519'),pem=key.publicKey.export({type:'spki',format:'pem'});
 const proposal={kind:ROOT_MANDATE_KIND,mandate_id:REF,version:'v1',principal_ref:'principal:jhn',
   // The final host admission also checks the real wall clock. Keep this
   // test-only signed mandate valid for the duration of a run after New Year.
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-01T00:00:00Z',valid_until:new Date(Math.max(Date.now(),now.getTime())+86400000).toISOString(),
   scope:{allowed_actions:allowed,forbidden_actions:[...RESERVED_ACTIONS],
     ...(allowed.includes('browser.chatgpt.turn')?{chatgpt_turn_policy:{origin:'https://chatgpt.com',browser_instance_id:'fracta2-hosted',operations:['submit_prompt','observe_result'],max_consecutive_turns:8,require_cop_result_receipt:true}}:{}),
     standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]},
   max_delegation_depth:2,budget_limits:{max_steps:rootSteps}};
 assert.equal(issueVerifiedJohnRoot({store:rootStore,proposal,approval:{kind:'cogentia.principal-signature/v1',
   principal_ref:'principal:jhn',payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pem),
   signature_base64:sign(null,canonicalProposalBytes(proposal),key.privateKey).toString('base64')},
   trustedPublicKeyPem:pem,now}).ok,true);
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:pem,now:()=>now});
 const workflow=createJhnCanonicalConsentWorkflow({store:rootStore,authClient,adminClient,clock:()=>now});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
   {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
 const request={work_ref:'https://github.com/example/repo/issues/285',source_issue_id:'fixture-id',
   purpose:'Existing work',completion:'Verified receipt',first_act:{capability:'host.process.run',
   target:'node:fracta2',provider:'unix-process',execution_mode:'normal',command:'hostname',timeout_ms:10000},...requestOverride};
 const plan={request,intent:{submission_key:'github:example:repo:285',request_hash:hashPayload(request),
   principal_ref:'principal:jhn',responsible_agent_ref:'agent:jhn',capability:'host.process.run',
   mandate_ref:REF,mandate_version:'v1',parent_budget_ref:BUDGET,allocation:{max_steps:3}}};
 const commissioner=createExistingHostWorkCommissioner({rootStore,packetStore,primaryStoreId:'sqlite:fixture-local',
   ownerInstanceRef:'instance:fixture-work',verifyIssuer,authenticatePrincipal:workflow.authenticate,
   sourceRef:request.work_ref,
   plan,handler:async()=>{throw Error('commissioning_must_not_execute')},now:()=>now});
 const input={session:{accessToken:'owner-session'},auth,presented_plan_hash:commissioner.plan_hash};
 return {rootStore,packetStore,commissioner,input,plan,workflow,verifyIssuer,pem,ledger:()=>createEventSourcedExecutionBudgetLedger({
   store:rootStore,budget_id:BUDGET,require_authority_grant:true}),close(){rootStore.close();packetStore.close()}};
}
test('authenticated owner exact commission creates and funds one local packet, without executing or issuing authority',async()=>{
 const f=fixture();try{
   const before=f.rootStore.replay();
   for(const changed of [{session:{accessToken:'other'}},{auth:{...f.input.auth}},
     {presented_plan_hash:'sha256:'+'0'.repeat(64)}]){
     assert.equal((await f.commissioner.commission({...f.input,...changed})).ok,false);
     assert.deepEqual(f.rootStore.replay(),before);assert.equal(f.packetStore.replay().length,0);
   }
   const a=await f.commissioner.commission(f.input);assert.equal(a.ok,true,JSON.stringify(a));
   assert.equal(a.funded,true);assert.equal(a.grants_authority,false);
   const events=f.packetStore.listTopic('packet:'+a.packet_ref);
   assert.equal(events[0].payload.access_context.commissioning_evidence.plan_hash,f.commissioner.plan_hash);
   assert.equal(events[0].payload.access_context.request_hash,f.plan.intent.request_hash);
   assert.equal(projectPacketWorkAssignment(f.packetStore,{packet_ref:'packet:'+a.packet_ref}).responsible_agent_ref,'agent:jhn');
   assert.equal(f.ledger().snapshot().reserved.max_steps,3);
   assert.equal(f.ledger().snapshot().settled.max_steps,0);
   const local=createEventSourcedExecutionBudgetLedger({store:f.packetStore,budget_id:a.budget_id,require_authority_grant:true});
   assert.equal(local.snapshot().available.max_steps,3);
   assert.equal(f.packetStore.auditTopicCommitment('packet:'+a.packet_ref).ok,true);
   const root=f.rootStore.replay(),child=f.packetStore.replay();
   const b=await f.commissioner.commission(f.input);
   assert.equal(b.ok,true,JSON.stringify(b));assert.equal(b.packet_ref,a.packet_ref);
   assert.equal(b.allocation_ref,a.allocation_ref);assert.deepEqual(f.rootStore.replay(),root);
   assert.deepEqual(f.packetStore.replay(),child);
   assert.ok(!JSON.stringify(child).includes('owner-session'));
   assert.equal(root.filter(e=>e.payload?.kind==='MandateDeclaration').length,1);
 }finally{f.close()}
});
test('revoked mandate prevents commission and funding despite current owner session',async()=>{
 const f=fixture();try{
   assert.equal(recordMandateControl(f.rootStore,{principal_ref:'principal:jhn',mandate_ref:REF,action:'revoke',reason:'fixture'}).ok,true);
   const r=await f.commissioner.commission(f.input);assert.equal(r.ok,false);
   assert.equal(f.packetStore.replay().length,0);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 }finally{f.close()}
});

test('an already reconciled allocation cannot be reopened by a repeated commission',async()=>{
 const f=fixture();try{
   const a=await f.commissioner.commission(f.input);assert.equal(a.ok,true);
   const delegation=reserveEventSourcedDelegatedBudget({store:f.rootStore,
     child_store:f.packetStore,child_source_ref:'sqlite:fixture-local#'+a.packet_ref,
     parent_ledger:f.ledger(),child_budget_id:a.budget_id,child_mandate_ref:REF,
     principal_ref:'principal:jhn',allocation:{max_steps:3},idempotency_key:a.packet_ref});
   assert.equal(delegation.ok,true,JSON.stringify(delegation));
   assert.equal(delegation.close().ok,true);
   const root=f.rootStore.replay(),child=f.packetStore.replay();
   const b=await f.commissioner.commission(f.input);
   assert.equal(b.error,'work_allocation_already_closed');
   assert.deepEqual(f.rootStore.replay(),root);
   assert.deepEqual(f.packetStore.replay(),child);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().available.max_steps,5);
 }finally{f.close()}
});

test('real HTTP owner commissioning then authenticated MCP agent executes and settles the exact local work',async()=>{
 const f=fixture();
 const origin='https://browser.fractavolta.com';
 const server=createLocalConsentServer({workflow:f.workflow,origin,enableDecision:true,workCommissioner:f.commissioner});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const post=(body,token='owner-session',from=origin)=>new Promise((resolve,reject)=>{
   const q=httpRequest({hostname:'127.0.0.1',port:server.address().port,
     path:'/api/cop/principal-consent/work-commission',method:'POST',
     headers:{host:new URL(origin).host,origin:from,authorization:'Bearer '+token,
       'content-type':'application/json'}},res=>{
     let raw='';res.setEncoding('utf8');res.on('data',x=>raw+=x);
     res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(raw)}))
   });q.on('error',reject);q.end(JSON.stringify(body));
 });
 const runner=createCommissionedHostWorkRunner({...f,primaryStoreId:'sqlite:fixture-local',now:()=>now});
 const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,
   now:()=>now,resolvePacketContext:runner.resolvePacketContext});
 const router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
 const core=createMcpCore({}, {hostRouter:router,runCommissionedHostWork:runner.run});
 try{
  const before=f.rootStore.replay(),body={plan_hash:f.commissioner.plan_hash};
  assert.equal((await post(body,'other')).status,403);
  assert.equal((await post(body,'owner-session','https://other.invalid')).status,403);
  assert.equal((await post({...body,command:'uname'})).status,400);
  assert.deepEqual(f.rootStore.replay(),before);
  assert.equal(f.packetStore.replay().length,0);
  const response=await post(body);
  assert.equal(response.status,200,JSON.stringify(response));const a=response.body;
  assert.equal(a.funded,true);
  const created=f.packetStore.listTopic('packet:'+a.packet_ref)[0].payload;
  assert.equal(created.access_context.requesting_agent_ref,null);
  assert.equal(created.access_context.requesting_principal_ref,'principal:jhn');
  assert.equal((await post(body)).body.allocation_ref,a.allocation_ref);
  const {capability,...act}=f.plan.request.first_act;
  const args={...act,work_ref:f.plan.request.work_ref};
  assert.equal((await runner.run({args,auth:{...f.input.auth},invoke:()=>{throw Error('must not execute')}})).ok,false);
  const wrong=await core.callTool('cogentia_host_process_run',{...args,command:'pwd'},{auth:f.input.auth});
  assert.equal(wrong.ok,false);
  assert.equal(f.ledger().snapshot().reserved.max_steps,3);
  const done=await core.callTool('cogentia_host_process_run',args,{auth:f.input.auth});
  assert.equal(done.ok,true,JSON.stringify(done));
  assert.equal(done.task.result.result.stdout.trim(),hostname());
  assert.equal(done.task.result.result.trace.verification.cop_spend.packet_ref,a.packet_ref);
  const settlement=f.packetStore.listTopic('execution-budget:'+a.budget_id)
    .find(e=>e.event_type==='ExecutionBudgetSettlement');
  const mission=settlement?.payload?.evidence?.mission_evidence;
  assert.equal(mission?.source_ref,f.plan.request.work_ref);
  assert.equal(mission.request_hash,f.plan.intent.request_hash);
  assert.equal(mission.plan_hash,f.commissioner.plan_hash);
  assert.equal(mission.purpose_ref,'purpose:'+hashPayload({work_ref:f.plan.request.work_ref,purpose:f.plan.request.purpose}));
  assert.equal(mission.target_ref,'node:fracta2');
  assert.equal(mission.semantic_effect_classification,'not_evaluated');
  assert.ok(!JSON.stringify(mission).includes(f.plan.request.purpose));
  assert.equal(done.task.result.work_complete,false);
  assert.equal(f.ledger().snapshot().settled.max_steps,1);
  assert.equal(f.ledger().snapshot().reserved.max_steps,0);
  const root=f.rootStore.replay(),local=f.packetStore.replay();
  const duplicate=await core.callTool('cogentia_host_process_run',args,{auth:f.input.auth});
  assert.equal(duplicate.ok,true);assert.equal(duplicate.duplicate,true);
  assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),local);
  assert.equal((await post(body)).body.status,'completed');
  assert.equal(f.packetStore.auditTopicCommitment('packet:'+a.packet_ref).ok,true);
  assert.equal(f.packetStore.auditTopicCommitment('execution-budget:'+a.budget_id).ok,true);
  console.log('HTTP_OWNER_COMMISSION_MCP_REAL_UNIX_PASS',JSON.stringify({hostname:hostname(),allocated:3,used:1,returned:2}));
 }finally{await router.stop();await new Promise(resolve=>server.close(resolve));f.close()}
});


test('multiple proposals share one catalog, and a replacement handler resolves commissioned work from durable creation alone',async()=>{
 const f=fixture();try{
   const second=structuredClone(f.plan);
   second.request.work_ref='https://github.com/example/repo/issues/286';
   second.request.source_issue_id='fixture-id-2';second.request.first_act.command='pwd';
   second.intent.submission_key='github:example:repo:286';
   second.intent.request_hash=hashPayload(second.request);
   second.intent.allocation.max_steps=2;
   const options={...f,primaryStoreId:'sqlite:fixture-local',ownerInstanceRef:'instance:fixture-work',
     authenticatePrincipal:f.workflow.authenticate,handler:async()=>{throw Error('must_not_execute')},now:()=>now};
   assert.throws(()=>createExistingHostWorkCatalog({...options,plans:[f.plan,f.plan]}),/ambiguous/);
   const catalog=createExistingHostWorkCatalog({...options,plans:[f.plan,second]});
   const confirm=plan=>catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
   assert.equal((await confirm({...second,unexpected:true})).ok,false);
   const a=await confirm(f.plan),b=await confirm(second);
   assert.equal(a.ok,true,JSON.stringify(a));assert.equal(b.ok,true,JSON.stringify(b));
   assert.notEqual(a.packet_ref,b.packet_ref);
   assert.equal(f.ledger().snapshot().reserved.max_steps,5);
   assert.equal(f.ledger().snapshot().available.max_steps,0);
   // No proposal, plan path or proposal catalog is passed to the worker.
   const runner=createCommissionedHostWorkDispatcher({rootStore:f.rootStore,packetStore:f.packetStore,
     primaryStoreId:'sqlite:fixture-local',verifyIssuer:f.verifyIssuer,now:()=>now});
   const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,
     now:()=>now,resolvePacketContext:runner.resolvePacketContext});
   const router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
   const core=createMcpCore({}, {hostRouter:router,runCommissionedHostWork:runner.run});
   try{
     const {capability,...act}=f.plan.request.first_act;
     const args={...act,work_ref:a.packet_ref};
     assert.equal((await core.callTool('cogentia_host_process_run',{...args,work_ref:second.request.work_ref},{auth:f.input.auth})).ok,false);
     assert.equal((await core.callTool('cogentia_host_process_run',{...args,work_ref:'https://github.com/example/repo/issues/999'},{auth:f.input.auth})).ok,false);
     assert.equal(f.ledger().snapshot().reserved.max_steps,5);
     const one=await core.callTool('cogentia_host_process_run',args,{auth:f.input.auth});
     assert.equal(one.ok,true,JSON.stringify(one));assert.equal(one.packet_ref,a.packet_ref);
     const {capability:_,...act2}=second.request.first_act;
     const two=await core.callTool('cogentia_host_process_run',{...act2,work_ref:second.request.work_ref},{auth:f.input.auth});
     assert.equal(two.ok,true,JSON.stringify(two));assert.equal(two.packet_ref,b.packet_ref);
     assert.equal(one.task.result.result.stdout.trim(),hostname());
     assert.ok(two.task.result.result.stdout.trim().startsWith('/'));
     assert.equal(f.ledger().snapshot().settled.max_steps,2);
     assert.equal(f.ledger().snapshot().reserved.max_steps,0);
     const root=f.rootStore.replay(),local=f.packetStore.replay();
     const replay=await core.callTool('cogentia_host_process_run',args,{auth:f.input.auth});
     assert.equal(replay.duplicate,true);assert.equal(replay.ok,true);
     assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),local);
   }finally{await router.stop()}
 }finally{f.close()}
});


async function withTurns(f,body,{temporal_window,event_condition,wake=false,realClock=false}={}){
 let clock=now;
 const getClock=()=>realClock?new Date():clock;
 const plan=structuredClone(f.plan);
 const {command,timeout_ms,...route}=plan.request.first_act;
 delete plan.request.first_act;plan.request.route=route;
 plan.request.turn_policy={kind:'agent_selected_normal/v1',valid_until:realClock?new Date(Date.now()+60000).toISOString():'2026-11-27T12:30:00.000Z'};
 if(temporal_window)plan.request.temporal_window=temporal_window;
 if(event_condition)plan.request.event_condition=event_condition;
 if(wake){const {capability,...args}=route;plan.request.wake_act={capability,arguments:{...args,command,timeout_ms}};}
 plan.intent.request_hash=hashPayload(plan.request);
 const options={...f,primaryStoreId:'sqlite:fixture-local',ownerInstanceRef:'instance:fixture-work',
   authenticatePrincipal:f.workflow.authenticate,handler:async()=>{throw Error('must_not_execute')},now:getClock};
 const catalog=createExistingHostWorkCatalog({...options,plans:[plan]});
 const a=await catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
 assert.equal(a.ok,true,JSON.stringify(a));
 const runner=createCommissionedHostWorkDispatcher(options);
 const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,
   now:getClock,resolvePacketContext:runner.resolvePacketContext});
 const router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
 const core=createMcpCore({}, {hostRouter:router,runCommissionedHostWork:runner.run});
 const {capability,...routeArgs}=plan.request.route;
 const act={...routeArgs,command,timeout_ms};
 const call=(args)=>core.callTool('cogentia_host_process_run',{work_ref:a.packet_ref,...args},{auth:f.input.auth});
 const run=(id,command=act.command,overrides={})=>call({...act,command,work_turn:{id,kind:'act'},...overrides});
 const finish=(status='completed')=>call({work_turn:{id:'finish',kind:'finish',status,summary:'Observed results assessed against work goal'}});
 try{await body({a,plan,call,run,finish,runner,router,setClock:t=>{clock=new Date(t)},local:()=>createEventSourcedExecutionBudgetLedger({store:f.packetStore,budget_id:a.budget_id,require_authority_grant:true}).snapshot()})}
 finally{await router.stop()}
}
test('commission one objective, choose subsequent Unix acts from observed results, then return unused budget once',async()=>{
 const f=fixture();try{await withTurns(f,async({a,run,finish,local,call})=>{
   assert.equal((await run('wrong','pwd',{execution_mode:'super'})).ok,false);
   const first=await run('initial');assert.equal(first.ok,true,JSON.stringify(first));
   assert.equal(first.task.status,'input_required');assert.equal(first.turn_receipt.result.stdout.trim(),hostname());
   assert.equal(local().settled.max_steps,1);assert.equal(f.ledger().snapshot().reserved.max_steps,3);
   const root=f.rootStore.replay(),child=f.packetStore.replay();
   assert.equal((await run('initial')).duplicate,true);
   assert.equal((await run('initial','pwd')).ok,false);
   assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),child);
   assert.equal((await run('second','pwd',{execution_mode:'super'})).ok,false);
   assert.equal((await run('second','pwd',{target:'node:i7-thinkpad-jhr'})).ok,false);
   assert.equal((await call({work_turn:{id:'finish',kind:'finish',status:'completed',summary:'done'},command:'pwd'})).ok,false);
   const second=await run('second','pwd');assert.equal(second.ok,true,JSON.stringify(second));
   assert.equal(second.turn_receipt.remaining_steps,1);assert.ok(second.turn_receipt.result.stdout.trim().startsWith('/'));
   assert.equal(second.turn_receipt.result.trace.verification.cop_spend.packet_ref,a.packet_ref);
   assert.equal((await run('second','hostname')).ok,false);
   const final=await finish();assert.equal(final.ok,true,JSON.stringify(final));
   assert.equal(final.task.status,'completed');assert.equal(final.turn_receipt.work_complete,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,2);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().available.max_steps,3);
   assert.equal(local().settled.max_steps,2);assert.equal((await finish()).duplicate,true);
   assert.equal((await run('third','id -un')).ok,false);
   assert.equal(f.packetStore.auditTopicCommitment('packet:'+a.packet_ref).ok,true);
   assert.equal(f.packetStore.auditTopicCommitment('execution-budget:'+a.budget_id).ok,true);
 })}finally{f.close()}
});
test('trusted adapters receive the exact durable claim and local budget without a second reservation',async()=>{
 const f=fixture();try{await withTurns(f,async({a,plan,runner,router,local,finish})=>{
   const {capability,...route}=plan.request.route;
   const act={...route,command:'hostname',timeout_ms:10000};
   const args={work_ref:a.packet_ref,...act,work_turn:{id:'adapter-test',kind:'act'}};
   let port,calls=0;
   const invoke=async(input,context,claim)=>{
     calls++;port=claim;
     assert.equal(claim.binding.packet_ref,a.packet_ref);
     assert.equal(claim.binding.act_hash,hashPayload(input));
     assert.equal(claim.binding.budget_id,a.budget_id);
     assert.equal(claim.identity.version_pin,plan.intent.mandate_version);
     assert.equal(claim.verify(claim.binding),true);
     assert.equal(claim.verify({...claim.binding,act_hash:'sha256:'+'0'.repeat(64)}),false);
     assert.equal(claim.verify({...claim.binding,attempt_ref:'other'}),false);
     assert.equal(claim.ledger.snapshot().available.max_steps,3);
     assert.equal(claim.ledger.snapshot().reserved.max_steps,0);
     assert.equal(claim.store,f.packetStore);
     assert.equal(claim.authorityStore,f.rootStore);
     const auth=f.input.auth;
     return router.invoke(capability,input,{auth,trustedCallerAuth:auth,actor:auth.actor,
       principal:auth.principal_ref,mandate:auth.mandate_ref,packet_ref:context.packet_ref,
       target:input.target,provider:input.provider});
   };
   const run=()=>runner.run({args,auth:f.input.auth,invoke});
   const first=await run();assert.equal(first.ok,true,JSON.stringify(first));
   assert.equal(first.turn_receipt.result.stdout.trim(),hostname());
   assert.equal(local().settled.max_steps,1);
   assert.equal(port.verify(port.binding),false);
   assert.equal((await run()).duplicate,true);assert.equal(calls,1);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});
test('multi-turn work has a hard local budget and can finish without a fourth paid act',async()=>{
 const f=fixture();try{await withTurns(f,async({run,finish,local})=>{
   assert.equal((await run('initial')).ok,true);
   assert.equal((await run('second','pwd')).ok,true);
   assert.equal((await run('third','id -un')).ok,true);
   assert.equal(local().available.max_steps,0);
   const denied=await run('fourth','hostname');assert.equal(denied.ok,false);
   assert.equal((await finish('blocked')).ok,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,3);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});
test('expired work admits no next command, but the assigned agent can close accounting with a blocked judgment',async()=>{
 const f=fixture();try{await withTurns(f,async({run,finish,setClock})=>{
   assert.equal((await run('initial')).ok,true);
   setClock('2026-11-27T12:31:00Z');
   assert.equal((await run('second','pwd')).ok,false);
   const done=await finish('blocked');assert.equal(done.ok,true,JSON.stringify(done));
   assert.equal(done.turn_receipt.packet_status,'blocked');assert.equal(done.turn_receipt.work_complete,false);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});

test('unstarted work can be closed without executing or consuming a Step',async()=>{
 const f=fixture();try{await withTurns(f,async({run,finish,setClock})=>{
   setClock('2026-11-27T12:31:00Z');
   assert.equal((await run('first','pwd')).ok,false);
   const done=await finish('blocked');assert.equal(done.ok,true,JSON.stringify(done));
   assert.equal(f.ledger().snapshot().settled.max_steps,0);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});


test('a running turn rejects a competing command for the same suspension; later turns remain available',async()=>{
 const f=fixture();try{await withTurns(f,async({a,run,finish,local})=>{
   const first=run('slow','sleep 0.2; hostname');
   for(let i=0;i<100;i++){
     if(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'))break;
     await new Promise(resolve=>setTimeout(resolve,2));
   }
   assert.equal(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'),true);
   assert.equal((await run('competing','pwd')).ok,false);
   const result=await first;assert.equal(result.ok,true,JSON.stringify(result));
   assert.equal(local().settled.max_steps,1);
   assert.equal((await run('competing','pwd')).ok,true);
   assert.equal((await finish()).ok,true);assert.equal(local().settled.max_steps,2);
 })}finally{f.close()}
});
// Transport waiting and execution are distinct. Lose the response, then
// retry the same durable turn identity, not a new command identity.
test('lost waiting response can recover the same Unix turn without redispatch',async()=>{
 const f=fixture();try{await withTurns(f,async({a,run,finish,local})=>{
   const id='lost-response',command='sleep 0.3; printf ONE';
   let original;
   try{
     original=run(id,command);
     for(let i=0;i<100;i++){
       if(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'))break;
       await new Promise(resolve=>setTimeout(resolve,2));
     }
     assert.ok(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'));
     const waitExpired=Symbol('wait-expired');
     assert.equal(await Promise.race([original,new Promise(resolve=>setTimeout(()=>resolve(waitExpired),10))]),waitExpired);
     // A repeated request while the original is still executing may return
     // pending or the final receipt. It may never claim a second effect.
     const concurrent=await run(id,command);
     if(concurrent.turn_receipt)assert.equal(concurrent.turn_receipt.result.stdout,'ONE');
     else assert.equal(concurrent.ok,false);
     const settled=await original;
     assert.equal(settled.turn_receipt.result.stdout,'ONE');
     const before=f.packetStore.replay();
     const replay=await run(id,command);
     assert.equal(replay.duplicate,true);
     assert.deepEqual(replay.turn_receipt,settled.turn_receipt);
     assert.equal((await run(id,'printf DIFFERENT')).ok,false);
     assert.deepEqual(f.packetStore.replay(),before);
     assert.equal(local().settled.max_steps,1);
     assert.equal((await finish()).ok,true);
     assert.equal(f.ledger().snapshot().settled.max_steps,1);
   }finally{if(original)await original.catch(()=>{});}
 })}finally{f.close()}
});
// Exercise a real disconnected HTTP client, not only a Promise.race.
// The loopback transport delegates to the canonical commissioned-work runner.
test('HTTP disconnect during a Unix turn preserves one durable receipt',async()=>{
 const {createServer}=await import('node:http');
 const {once}=await import('node:events');
 const {mkdtemp,readFile,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'cop-unix-disconnect-'));
 const marker=join(dir,'effects');
 const f=fixture();
 try{await withTurns(f,async({a,run,finish,local})=>{
   const id='http-disconnect',command="printf X >> '"+marker+"'; sleep 0.4; printf ONE";
   let complete;
   const execution=new Promise(resolve=>{complete=resolve;});
   let serverError,disconnected=false;
   const server=createServer(async(req,res)=>{
     try{
       const chunks=[];
       for await(const c of req)chunks.push(c);
       const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
       res.on('close',()=>{if(!res.writableFinished)disconnected=true;});
       const result=await run(input.id,input.command);
       if(!res.destroyed){res.setHeader('content-type','application/json');res.end(JSON.stringify(result));}
       complete(result);
     }catch(e){serverError=e;if(!res.destroyed)res.destroy(e);complete(null);}
   });
   server.listen(0,'127.0.0.1');await once(server,'listening');
   const client=httpRequest({hostname:'127.0.0.1',port:server.address().port,method:'POST',
     headers:{'content-type':'application/json'}});
   client.on('error',()=>{});
   client.end(JSON.stringify({id,command}));
   try{
     for(let i=0;i<100;i++){
       if(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'))break;
       await new Promise(resolve=>setTimeout(resolve,2));
     }
     assert.ok(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='claimed'));
     client.destroy();
     for(let i=0;i<100&&!disconnected;i++)await new Promise(resolve=>setTimeout(resolve,2));
     assert.equal(disconnected,true,'HTTP response must close before delivery');
     const concurrent=await run(id,command);
     if(concurrent.turn_receipt)assert.equal(concurrent.turn_receipt.result.stdout,'ONE');
     else assert.equal(concurrent.ok,false);
     const original=await execution;
     assert.ifError(serverError);
     assert.equal(original.turn_receipt.result.stdout,'ONE');
     const replay=await run(id,command);
     assert.equal(replay.duplicate,true);
     assert.deepEqual(replay.turn_receipt,original.turn_receipt);
     assert.equal(await readFile(marker,'utf8'),'X','actual Unix effect occurs once');
     assert.equal(local().settled.max_steps,1);
     assert.equal((await finish()).ok,true);
     assert.equal(f.ledger().snapshot().settled.max_steps,1);
   }finally{
     client.destroy();
     await new Promise(resolve=>server.close(resolve));
   }
 })}finally{f.close();await rm(dir,{recursive:true,force:true});}
});
// Transport waiting is not part of the command identity or execution budget.
test('configurable wait returns pending and the same turn recovers its result',async()=>{
 const f=fixture();try{await withTurns(f,async({a,run,finish,local})=>{
   const id='bounded-wait',command='sleep 0.3; printf ONE';
   assert.equal((await run(id,command,{wait_timeout_ms:0})).ok,false);
   assert.equal(local().settled.max_steps,0);
   const pending=await run(id,command,{wait_timeout_ms:10});
   assert.equal(pending.status,'pending');
   assert.equal(pending.wait_expired,true);
   assert.equal(pending.packet_ref,a.packet_ref);
   assert.equal(pending.turn_id,id);
   assert.equal(pending.grants_authority,false);
   assert.ok(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.payload?.phase==='input_received'&&e.payload.inputResponses?.turn?.id===id));
   // Reusing the exact turn with a different wait policy must not change its digest.
   let replay;
   for(let i=0;i<100;i++){
     replay=await run(id,command,{wait_timeout_ms:100});
     if(replay.turn_receipt)break;
     await new Promise(resolve=>setTimeout(resolve,10));
   }
   assert.equal(replay.ok,true,JSON.stringify(replay));
   assert.equal(replay.turn_receipt.result.stdout,'ONE');
   assert.equal(replay.duplicate,true);
   assert.equal(local().settled.max_steps,1);
   assert.equal((await run(id,'printf DIFFERENT',{wait_timeout_ms:10})).ok,false);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
 })}finally{f.close()}
});
// A client timeout is not equivalent to losing the execution process.
// Exercise both sides of the actual durable turn-receipt boundary.
test('commissioned Unix turn survives real process death; uncertain turn never redispatches',
 {skip:process.platform!=='linux',timeout:30000},async t=>{
 const {mkdtempSync,readFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {spawnSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'cop-unix-process-death-'));
 const rootPath=join(dir,'root.sqlite'),packetPath=join(dir,'packet.sqlite');
 const marker=join(dir,'effects'),f=fixture(undefined,{rootPath,packetPath});
 const urls=Object.fromEntries(['store','runner','verifier','authority','router','core','auth'].map((k,i)=>[k,
   new URL(['../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js',
    './john-commission-existing-work.js','./john-offline-issuer-verifier.js',
    './john-standing-mission-authority.js','./host-capability-router.js',
    './cogentia-mcp-core.js','./cogentia-mcp-auth.js'][i],import.meta.url).href]));
 try{await withTurns(f,async({a,plan,run,local})=>{
   const argsFor=(id,letter)=>({work_ref:a.packet_ref,work_turn:{id,kind:'act'},
    target:plan.request.route.target,provider:plan.request.route.provider,
    execution_mode:'normal',timeout_ms:10000,command:"printf "+letter+" >> '"+marker+"'; printf "+letter});
   // The child has only disposable stores, an ephemeral test issuer's PUBLIC
   // key, and fixture transport identity. No live service or credential.
   const code=`
import {createSqliteCopEventStore} from ${JSON.stringify(urls.store)};
import {createCommissionedHostWorkDispatcher} from ${JSON.stringify(urls.runner)};
import {createOfflineJohnIssuerVerifier} from ${JSON.stringify(urls.verifier)};
import {createCanonicalStandingMissionResolver} from ${JSON.stringify(urls.authority)};
import {createHostCapabilityRouter} from ${JSON.stringify(urls.router)};
import {createMcpCore} from ${JSON.stringify(urls.core)};
import {resolveCallerAuth} from ${JSON.stringify(urls.auth)};
import {readFileSync} from 'node:fs';
const x=JSON.parse(readFileSync(0,'utf8')), now=()=>new Date(x.now);
const rootStore=createSqliteCopEventStore(x.rootPath),packetStore=createSqliteCopEventStore(x.packetPath);
const verifyIssuer=createOfflineJohnIssuerVerifier({trustedPublicKeyPem:x.pem,now});
const dispatcher=createCommissionedHostWorkDispatcher({rootStore,packetStore,primaryStoreId:'sqlite:fixture-local',verifyIssuer,now});
const resolver=createCanonicalStandingMissionResolver({store:rootStore,verifyIssuer,now,resolvePacketContext:dispatcher.resolvePacketContext});
const router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
 {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
const core=createMcpCore({}, {hostRouter:router,runCommissionedHostWork:input=>dispatcher.run({...input,
 invoke:async(...a)=>{const r=await input.invoke(...a);if(x.cut==='before-turn-receipt'){
   if(!r.ok||!r.trace?.verification?.cop_spend?.accounting_complete)throw Error('fixture provider settlement absent');
   process.kill(process.pid,'SIGKILL');}return r;}})});
const r=await core.callTool('cogentia_host_process_run',x.args,{auth});
if(!r.ok||!r.turn_receipt)throw Error(JSON.stringify(r));
if(x.cut==='after-turn-receipt')process.kill(process.pid,'SIGKILL');
console.log(JSON.stringify({pid:process.pid,result:r}));
await router.stop();packetStore.close();rootStore.close();
`;
   const call=(args,cut='none')=>spawnSync(process.execPath,['--input-type=module','-e',code],{
    input:JSON.stringify({rootPath,packetPath,pem:f.pem,now:now.toISOString(),args,cut}),
    env:{PATH:process.env.PATH,HOME:dir,LANG:'C.UTF-8'},encoding:'utf8',timeout:12000});
   const first=argsFor('receipt-durable','A');
   const dead=call(first,'after-turn-receipt');
   assert.ifError(dead.error);assert.equal(dead.signal,'SIGKILL',dead.stderr+dead.stdout);
   assert.equal(readFileSync(marker,'utf8'),'A');
   assert.equal(local().settled.max_steps,1);
   const before=f.packetStore.replay();
   const replay=call(first);assert.ifError(replay.error);assert.equal(replay.status,0,replay.stderr+replay.stdout);
   const r=JSON.parse(replay.stdout.trim().split('\n').at(-1)).result;
   assert.equal(r.duplicate,true);assert.equal(r.turn_receipt.result.stdout,'A');
   assert.deepEqual(f.packetStore.replay(),before);assert.equal(readFileSync(marker,'utf8'),'A');
   const second=argsFor('receipt-uncertain','B');
   const uncertain=call(second,'before-turn-receipt');
   assert.ifError(uncertain.error);assert.equal(uncertain.signal,'SIGKILL',uncertain.stderr+uncertain.stdout);
   assert.equal(readFileSync(marker,'utf8'),'AB');assert.equal(local().settled.max_steps,2);
   const pending=await run(second.work_turn.id,second.command);
   assert.equal(pending.ok,false);assert.equal(pending.error,'work_turn_result_pending_or_reconciliation_required');
   assert.equal(readFileSync(marker,'utf8'),'AB');assert.equal(local().settled.max_steps,2);
   assert(f.packetStore.auditCommitments().ok);assert(f.rootStore.auditCommitments().ok);
   t.diagnostic('Two real SIGKILL boundaries; committed receipt recovered; uncertain effect not replayed; exactly two Unix effects and two settled steps.');
 })}finally{f.close();rmSync(dir,{recursive:true,force:true})}
});
test('proposal catalog reloads without restart; removed commissioned hash observes existing work',async()=>{
 const f=fixture();try{
   let proposals=[];
   const catalog=createExistingHostWorkCatalog({...f,primaryStoreId:'sqlite:fixture-local',ownerInstanceRef:'instance:fixture-work',
     authenticatePrincipal:f.workflow.authenticate,handler:async()=>{throw Error('must_not_execute')},now:()=>now,getPlans:()=>proposals});
   const input={session:f.input.session,presented_plan_hash:hashPayload(f.plan)};
   assert.equal((await catalog.commissionFromPrincipal(input)).ok,false);
   proposals=[f.plan];const result=await catalog.commissionFromPrincipal(input);assert.equal(result.ok,true);
   proposals=[];
   const beforeRoot=f.rootStore.replay(),beforePacket=f.packetStore.replay();
   const observed=await catalog.commissionFromPrincipal(input);
   assert.equal(observed.ok,true,JSON.stringify(observed));
   assert.equal(observed.already_commissioned,true);
   assert.equal(observed.packet_ref,result.packet_ref);
   assert.equal(observed.commissioned_plan_hash,input.presented_plan_hash);
   assert.equal((await catalog.commissionFromPrincipal({...input,session:{accessToken:'other'}})).ok,false);
   assert.deepEqual(f.rootStore.replay(),beforeRoot);assert.deepEqual(f.packetStore.replay(),beforePacket);
   const dispatcher=createCommissionedHostWorkDispatcher({...f,primaryStoreId:'sqlite:fixture-local',now:()=>now});
   assert.ok(dispatcher.resolvePacketContext({packet_ref:result.packet_ref,actor_ref:'agent:jhn',principal_ref:'principal:jhn',mandate_ref:REF,mandate_version:'v1'}));
 }finally{f.close()}
});

test('superseded proposal never commissions; after new revision is funded it observes same submission',async()=>{
 const f=fixture();try{
   const old=f.plan,latest=structuredClone(old);
   latest.request.purpose='Revised exact purpose';
   latest.intent.request_hash=hashPayload(latest.request);
   let proposals={schema:'cogentia.work-plan-catalog/v1',active:[latest],superseded:[old]};
   const catalog=createExistingHostWorkCatalog({...f,primaryStoreId:'sqlite:fixture-local',
     ownerInstanceRef:'instance:fixture-work',authenticatePrincipal:f.workflow.authenticate,
     handler:async()=>{throw Error('must_not_execute')},now:()=>now,getPlans:()=>proposals});
   const confirm=plan=>catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
   const before=f.rootStore.replay();
   assert.equal((await confirm(old)).error,'work_plan_superseded');
   assert.deepEqual(f.rootStore.replay(),before);assert.equal(f.packetStore.replay().length,0);
   const fresh=await confirm(latest);assert.equal(fresh.ok,true,JSON.stringify(fresh));
   const root=f.rootStore.replay(),child=f.packetStore.replay();
   const prior=await confirm(old);assert.equal(prior.ok,true,JSON.stringify(prior));
   assert.equal(prior.already_commissioned,true);assert.equal(prior.packet_ref,fresh.packet_ref);
   assert.equal(prior.plan_hash,hashPayload(old));assert.equal(prior.commissioned_plan_hash,hashPayload(latest));
   assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),child);
   const unrelated=structuredClone(old);
   unrelated.request.work_ref='https://github.com/example/repo/issues/999';
   unrelated.intent.request_hash=hashPayload(unrelated.request);
   proposals={...proposals,superseded:[old,unrelated]};
   assert.equal((await confirm(unrelated)).error,'work_commission_observation_unverified');
   assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),child);
 }finally{f.close()}
});

const navRoute={capability:'browser.navigation.instances',target:'node:fracta2',
 provider:'navigation-gateway',execution_mode:'normal'};
function mixedPlan(f){
 const plan=structuredClone(f.plan);
 const {command,timeout_ms,...hostRoute}=plan.request.first_act;
 delete plan.request.first_act;plan.request.routes=[hostRoute,{...navRoute}];
 plan.request.turn_policy={kind:'agent_selected_normal/v1',valid_until:'2026-11-27T12:30:00.000Z'};
 delete plan.intent.capability;plan.intent.capabilities=plan.request.routes.map(x=>x.capability);
 plan.intent.request_hash=hashPayload(plan.request);
 return plan;
}
const mixedOptions=f=>({...f,primaryStoreId:'sqlite:fixture-local',
 ownerInstanceRef:'instance:fixture-work',authenticatePrincipal:f.workflow.authenticate,
 handler:async()=>{throw Error('must_not_execute')},now:()=>now});
test('a work order cannot add a semantic capability outside the signed mandate',async()=>{
 const f=fixture();try{
   const plan=mixedPlan(f),catalog=createExistingHostWorkCatalog({...mixedOptions(f),plans:[plan]});
   const result=await catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
   assert.equal(result.ok,false);assert.equal(f.packetStore.replay().length,0);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 }finally{f.close()}
});
test('semantic route set must exactly match the capability set, without duplicates or external routes',()=>{
 const f=fixture(['host.process.run','browser.navigation.instances']);try{
   for(const mutate of [
     p=>p.intent.capabilities.pop(),
     p=>p.request.routes.push({...navRoute}),
     p=>{p.request.routes[1]={...navRoute,capability:'gmail.send'};p.intent.capabilities[1]='gmail.send'},
     p=>p.request.routes[1].provider='other',
     p=>p.request.routes[0].execution_mode='super',
   ]){
     const p=mixedPlan(f);mutate(p);p.intent.request_hash=hashPayload(p.request);
     assert.throws(()=>createExistingHostWorkCatalog({...mixedOptions(f),plans:[p]}),/reviewed_work_plan_invalid/);
   }
 }finally{f.close()}
});
test('legacy and semantic surfaces share stable submission identity, not two budgets',async()=>{
 const f=fixture(['host.process.run','browser.navigation.instances']);try{
   const old=await f.commissioner.commission(f.input);assert.equal(old.ok,true);
   const plan=mixedPlan(f),catalog=createExistingHostWorkCatalog({...mixedOptions(f),plans:[plan]});
   const before=f.packetStore.replay();
   const result=await catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
   assert.equal(result.ok,true);assert.equal(result.already_commissioned,true);
   assert.equal(result.packet_ref,old.packet_ref);
   assert.equal(result.commissioned_plan_hash,f.commissioner.plan_hash);
   assert.notEqual(result.commissioned_plan_hash,result.plan_hash);
   assert.deepEqual(f.packetStore.replay(),before);assert.equal(f.ledger().snapshot().reserved.max_steps,3);
 }finally{f.close()}
});
test('one semantic packet alternates real Unix and existing navigation gateway, with one allocation and one finish',async()=>{
 const f=fixture(['host.process.run','browser.navigation.instances']);
 const gate=createNavigationGateway({instance:'commissioned-inventory-fixture'});
 let ext,router;
 try{
   await gate.listen(0,['127.0.0.1']);
   const base='ws://127.0.0.1:'+gate._bound[0].address().port;
   ext=new WebSocket(base+'/extension');
   await new Promise((resolve,reject)=>{ext.once('open',resolve);ext.once('error',reject)});
   ext.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'browser.register',params:{browser_instance_id:'fixture-browser'}}));
   await new Promise(resolve=>ext.once('message',resolve));
   const plan=mixedPlan(f),options=mixedOptions(f);
   const catalog=createExistingHostWorkCatalog({...options,plans:[plan]});
   const a=await catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});
   assert.equal(a.ok,true,JSON.stringify(a));
   assert.equal(f.packetStore.listTopic('packet:'+a.packet_ref)[0].payload.toolName,'cogentia_work_turn');
   assert.deepEqual(f.packetStore.listTopic('packet:'+a.packet_ref)[0].payload.access_context.authority.capabilities,plan.intent.capabilities);
   const dispatcher=createCommissionedHostWorkDispatcher(options);
   const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,
      now:()=>now,resolvePacketContext:dispatcher.resolvePacketContext});
   router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
   const extras={hostRouter:router,runCommissionedWork:dispatcher.run,missionAuthorityResolver:resolver};
   const env={COGENTIA_JHN_CANONICAL_READ_ENABLED:'1',COGENTIA_HOSTED_BROWSER_GATEWAY:base+'/assistant'};
   const core=createMcpCore(env,extras),disabled=createMcpCore({},extras);
   const entry=()=>projectNasaWork({workStore:f.packetStore,rootStore:f.rootStore,principal_ref:'principal:jhn',source_ref:plan.request.work_ref}).execution_entry;
   const start=entry();assert.equal(start.status,'runtime_admission_required');assert.equal(start.work_ref,a.packet_ref);
   // Use the canonical work identity obtained from the source lookup, not the Issue URL.
   const call=(x,c=core)=>c.callTool('cogentia_work_turn',{work_ref:start.work_ref,...x},{auth:f.input.auth});
   const {capability:hostCap,...hostArgs}=plan.request.routes[0],{capability:navCap,...navArgs}=navRoute;
   const host={work_turn:{id:'host',kind:'act'},capability:hostCap,arguments:{...hostArgs,command:'hostname',timeout_ms:10000}};
   const nav={work_turn:{id:'nav',kind:'act'},capability:navCap,arguments:{...navArgs,timeout_ms:10000}};
   const initial=f.packetStore.replay();
   await assert.rejects(core.callTool('cogentia_work_turn',{work_ref:a.packet_ref,...nav}),/mutate|forbidden|auth/i);
   assert.equal((await call(nav,disabled)).ok,false);
   assert.equal((await call({...nav,capability:'gmail.send'})).ok,false);
   assert.equal((await call({...nav,arguments:{...nav.arguments,command:'id'}})).ok,false);
   assert.equal((await call({...nav,arguments:{...nav.arguments,provider:'other'}})).ok,false);
   assert.equal((await core.callTool('cogentia_host_process_run',{work_ref:a.packet_ref,...host.arguments,work_turn:host.work_turn},{auth:f.input.auth})).ok,false);
   assert.deepEqual(f.packetStore.replay(),initial);
   const packet={envelope:{id:'fixture-handoff-host',kind:WORK_TURN_HANDOFF},payload:{work_ref:a.packet_ref,...host}};
   const deliver=(p=packet,auth=f.input.auth)=>receiveWorkTurnHandoff(p,{auth,
     execute:(args,auth)=>core.callTool('cogentia_work_turn',args,{auth}),nodeId:'fixture-node'});
   assert.equal((await deliver(packet,{...f.input.auth})).status,403);
   assert.equal((await deliver({...packet,payload:{...packet.payload,work_ref:plan.request.work_ref}})).status,400);
   assert.equal((await deliver({...packet,envelope:{...packet.envelope,ithaca:{return_target:'http://127.0.0.1:1'}}})).status,400);
   assert.deepEqual(f.packetStore.replay(),initial);
   // Use real sockets and the real sender. Drop the first response only
   // after the canonical work receipt has been committed.
   const {createServer}=await import('node:http');
   const {once}=await import('node:events');
   const {sendHandoffPacket}=await import('./john-handoff-transport.js');
   let arrived,drop=true;
   const server=createServer(async(req,res)=>{
     try{
       const chunks=[];for await(const chunk of req)chunks.push(chunk);
       const caller=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
         {headers:req.headers});
       arrived=await deliver(JSON.parse(Buffer.concat(chunks).toString('utf8')),caller);
       if(drop){req.socket.destroy();return;}
       res.writeHead(arrived.status,{'Content-Type':'application/json'});
       res.end(JSON.stringify(arrived.body));
     }catch{res.writeHead(500);res.end();}
   });
   server.listen(0,'127.0.0.1');await once(server,'listening');
   try{
     const options={bearerToken:'fixture',actor:'agent:jhn',principal:'principal:jhn',
       mandate:'mandate:chatgpt-corpus-coding',timeoutMs:5000};
     const target='http://127.0.0.1:'+server.address().port;
     const lost=await sendHandoffPacket(packet,{target,options,fallbacks:['mock://']});
     assert.equal(lost.status,'delivery_outcome_unknown');
     assert.equal(arrived?.status,200,JSON.stringify(arrived));
     const receipt=arrived.body.return_packet.yield,history=f.packetStore.replay();
     drop=false;
     const recovered=await sendHandoffPacket(packet,{target,options});
     assert.equal(recovered.status,'completed',JSON.stringify(recovered));
     assert.equal(recovered.status_scope,'work_turn');
     assert.equal(recovered.returnPacket.yield.work_complete,false);
     assert.equal(recovered.data.duplicate,true);
     assert.deepEqual(recovered.returnPacket.yield,receipt);
     assert.deepEqual(f.packetStore.replay(),history);
   }finally{
     server.closeAllConnections();await new Promise(r=>server.close(r));
   }
   assert.equal(arrived.body.return_packet.envelope.lineage.upstream_packet_id,packet.envelope.id);
   const x=await call(host);assert.equal(x.ok,true,JSON.stringify(x));
   assert.equal(x.duplicate,true);
   assert.deepEqual(x.turn_receipt,arrived.body.return_packet.yield);
   const committed=f.packetStore.replay();
   const replay=await deliver({...packet,envelope:{...packet.envelope,id:'another-transport-id'}});
   assert.equal(replay.body.duplicate,true);
   assert.deepEqual(replay.body.return_packet.yield,x.turn_receipt);
   assert.equal((await deliver({...packet,payload:{...packet.payload,arguments:{...packet.payload.arguments,command:'id'}}})).status,409);
   assert.deepEqual(f.packetStore.replay(),committed);
   assert.equal(x.turn_receipt.result.stdout.trim(),hostname());
   assert.equal(x.turn_receipt.capability,hostCap);
   assert.equal(x.turn_receipt.remaining_steps,2);
   const y=await call(nav);assert.equal(y.ok,true,JSON.stringify(y));
   assert.equal(y.turn_receipt.remaining_steps,1);
   assert.equal(y.turn_receipt.capability,navCap);
   assert.deepEqual(y.turn_receipt.result.browsers,[{browser_instance_id:'fixture-browser',registered:true}]);
   assert.equal(y.turn_receipt.result.trace.verification.cop_spend.packet_ref,a.packet_ref);
   assert.equal(y.turn_receipt.result.trace.verification.cop_spend.accounting_locality,'packet');
   const root=f.rootStore.replay(),local=f.packetStore.replay();
   assert.equal((await call(nav)).duplicate,true);
   assert.equal((await call({...nav,work_turn:host.work_turn})).ok,false);
   assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),local);
   const finish={work_turn:{id:'finish',kind:'finish',status:'completed',summary:'Both providers verified'}};
   const closure=await deliver({envelope:{id:'fixture-handoff-finish',kind:WORK_TURN_HANDOFF},payload:{work_ref:a.packet_ref,...finish}});
   assert.equal(closure.status,200,JSON.stringify(closure));
   assert.equal(closure.body.status_scope,'work_turn');
   assert.equal(closure.body.return_packet.yield.work_complete,true);
   assert.equal(closure.body.return_packet.yield.packet_status,'completed');
   const done=await call(finish);assert.equal(done.ok,true,JSON.stringify(done));
   const terminalEntry=entry();assert.equal(terminalEntry.status,'terminal_result');assert.equal(terminalEntry.next_treatment,'review_existing_result');assert.equal(terminalEntry.work_ref,start.work_ref);assert.equal(terminalEntry.execution_performed,false);
   assert.equal(done.duplicate,true);
   assert.equal(done.task.status,'completed');
   assert.equal(done.turn_receipt.work_complete,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,2);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   const budgetEvents=f.packetStore.listTopic('execution-budget:'+a.budget_id);
   assert.equal(budgetEvents.filter(e=>e.event_type==='ExecutionBudgetSettlement').length,2);
   assert.equal(budgetEvents.at(-1).event_type,'ExecutionBudgetSeal');
   assert.equal((await call(finish)).duplicate,true);
   console.log('SEMANTIC_MIXED_REAL_GATEWAY_UNIX_PASS',{allocated:3,used:2,returned:1,capabilities:plan.intent.capabilities});
 }finally{await router?.stop();ext?.close();await gate.close();f.close()}
});

test('reviewed temporal window binds commission and denies early/late acts; closing returns unused budget',async()=>{
 const f=fixture();
 const temporal_window={not_before:'2026-11-27T12:05:00.000Z',review_at:'2026-11-27T12:20:00.000Z'};
 try{await withTurns(f,async({a,run,finish,setClock,local})=>{
   const topic='packet:'+a.packet_ref;
   const creation=f.packetStore.listTopic(topic)[0].payload;
   assert.deepEqual(creation.temporal_window,temporal_window);
   assert.deepEqual(creation.args.request.temporal_window,temporal_window);
   assert.deepEqual(creation.access_context.temporal_window,temporal_window);
   assert.equal((await run('early')).ok,false);
   assert.ok(!f.packetStore.listTopic(topic).some(e=>e.payload?.phase==='claimed'));
   assert.equal(local().settled.max_steps,0);
   setClock('2026-11-27T12:05:00Z');
   const first=await run('due');assert.equal(first.ok,true,JSON.stringify(first));
   assert.equal(first.turn_receipt.result.stdout.trim(),hostname());
   setClock('2026-11-27T12:19:55Z');
   assert.equal((await run('too-long')).ok,false);
   setClock('2026-11-27T12:20:00Z');
   assert.equal((await run('expired')).ok,false);
   assert.equal((await run('due')).duplicate,true);
   const closed=await finish('blocked');assert.equal(closed.ok,true,JSON.stringify(closed));
   assert.equal(closed.turn_receipt.work_complete,false);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.packetStore.auditTopicCommitment(topic).ok,true);
 },{temporal_window})}finally{f.close()}
});

test('unstarted scheduled work may be closed before due with zero Steps',async()=>{
 const f=fixture();
 try{await withTurns(f,async({run,finish})=>{
   assert.equal((await run('early')).ok,false);
   const closed=await finish('blocked');assert.equal(closed.ok,true,JSON.stringify(closed));
   assert.equal(f.ledger().snapshot().settled.max_steps,0);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 },{temporal_window:{not_before:'2026-11-27T12:05:00.000Z',review_at:'2026-11-27T12:20:00.000Z'}})}
 finally{f.close()}
});

test('Operium wake projects one funded COP packet, dispatches exact reviewed act, and replays its receipt',async()=>{
 const {projectCommissionedWake,createCommissionedWakeHandler}=await import('./commissioned-work-calendar.js');
 const {openNodeMemoryDb}=await import('../../../operium/lib/node-agent/db.js');
 const {scheduleCalendar}=await import('../../../operium/lib/calendar-capabilities.js');
 const {runDueCalendarObligations}=await import('../../../operium/lib/node-agent/calendar-runner.js');
 const {getCalendarObligation}=await import('../../../operium/lib/node-agent/calendar-store.js');
 const {listCopEvents,COP_CALENDAR_KINDS}=await import('../../../operium/lib/node-agent/cop-events.js');
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'commissioned-work-calendar-'));
 const dbPath=join(dir,'ona.sqlite'),node_id='resource://fracta2';
 let db=openNodeMemoryDb({dbPath,nodeId:node_id,hostname:'fracta2'}).db;
 const f=fixture();
 const temporal_window={not_before:'2026-11-27T12:05:00.000Z',review_at:'2026-11-27T12:20:00.000Z'};
 try{await withTurns(f,async({a,runner,router,run,finish,setClock,local})=>{
   const spec=projectCommissionedWake(runner,a.packet_ref,node_id);
   assert.ok(!JSON.stringify(spec).includes('"command"'));
   const scheduled=scheduleCalendar({db,nodeId:node_id,hostname:'fracta2',now:now.toISOString()},spec);
   const id=scheduled.obligation.id;
   assert.equal(scheduled.authorized,false);
   assert.equal(scheduled.obligation.next_run_at,temporal_window.not_before);
   db.close();db=openNodeMemoryDb({dbPath,nodeId:node_id,hostname:'fracta2'}).db;
   let calls=0,auth=f.input.auth;
   const handler=createCommissionedWakeHandler({dispatcher:runner,node_id,
     authorizationForWork:async()=>auth,
     invoke:async(act,context,caller)=>{
       calls++;
       return router.invoke(context.capability,act,{auth:caller,trustedCallerAuth:caller,
         actor:caller.actor,principal:caller.principal_ref,mandate:caller.mandate_ref,
         packet_ref:context.packet_ref,target:act.target,provider:act.provider});
     }});
   const obligation=getCalendarObligation(db,id);
   assert.equal((await handler(obligation)).ok,false);
   assert.equal((await runDueCalendarObligations(db,{now:now.toISOString(),runCommissionedWake:handler})).ran,0);
   assert.equal(calls,0);
   setClock(temporal_window.not_before);
   auth=null;assert.equal((await handler(obligation)).error,'work_wake_authority_unavailable');
   auth={...f.input.auth};assert.equal((await handler(obligation)).ok,false);
   auth=f.input.auth;
   assert.equal((await run('scheduled-first-act','pwd')).ok,false);
   assert.equal(calls,0);
   const tick=await runDueCalendarObligations(db,{now:temporal_window.not_before,runCommissionedWake:handler});
   assert.equal(tick.ran,1);
   const row=tick.results[0];
   assert.equal(row.ok,true,JSON.stringify(row));
   assert.equal(row.closed,true);
   assert.equal(row.evidence.packet_ref,a.packet_ref);
   assert.equal(row.evidence.work_complete,false);
   assert.equal(calls,1);
   assert.equal(local().settled.max_steps,1);
   assert.equal(listCopEvents(db,{obligation_id:id,kind:COP_CALENDAR_KINDS.EVIDENCE}).length,1);
   const receipt=f.packetStore.listTopic('packet:'+a.packet_ref).find(e=>e.event_id===row.evidence.receipt_ref);
   assert.equal(receipt.payload.checkpoint.result.stdout.trim(),hostname());
   const again=await handler(obligation);
   assert.equal(again.duplicate,true);
   assert.equal(again.receipt_ref,row.evidence.receipt_ref);
   assert.equal(calls,1);
   assert.equal((await runDueCalendarObligations(db,{now:'2026-11-27T12:06:00.000Z',runCommissionedWake:handler})).ran,0);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 },{temporal_window,wake:true})}finally{db.close();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('actual ONA scheduler uses host-owned wake binding at real due time',async()=>{
 const {projectCommissionedWake,createCommissionedWakeHandler}=await import('./commissioned-work-calendar.js');
 const {openNodeMemoryDb}=await import('../../../operium/lib/node-agent/db.js');
 const {reconcileCommissionedCalendarWakes,tickCalendar}=await import('../../../operium/lib/calendar-capabilities.js');
 const {createJobScheduler}=await import('../../../operium/lib/node-agent/job-scheduler.js');
 const {getCalendarObligation}=await import('../../../operium/lib/node-agent/calendar-store.js');
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'ona-real-clock-'));
 const dbPath=join(dir,'ona.sqlite'),node_id='resource://fracta2';
 let db=openNodeMemoryDb({dbPath,nodeId:node_id,hostname:'fracta2'}).db;
 const f=fixture();
 const temporal_window={not_before:new Date(Date.now()+1500).toISOString(),review_at:new Date(Date.now()+30000).toISOString()};
 try{await withTurns(f,async({a,runner,router,run,finish,local})=>{
   const spec=projectCommissionedWake(runner,a.packet_ref,node_id);
   assert.deepEqual(runner.listTemporalWakes(),[{packet_ref:a.packet_ref,...temporal_window}]);
   const id=spec.payload.packet.payload.id;
   db.close();db=openNodeMemoryDb({dbPath,nodeId:node_id,hostname:'fracta2'}).db;
   let calls=0,executedAt=0;
   const handler=createCommissionedWakeHandler({dispatcher:runner,node_id,
     authorizationForWork:async()=>f.input.auth,
     invoke:async(act,context,caller)=>{
       calls++;executedAt=Date.now();
       return router.invoke(context.capability,act,{auth:caller,trustedCallerAuth:caller,
         actor:caller.actor,principal:caller.principal_ref,mandate:caller.mandate_ref,
         packet_ref:context.packet_ref,target:act.target,provider:act.provider});
     }});
   const config={nodeId:node_id,hostname:'fracta2',env:{}};
   const unbound=createJobScheduler({db,config});
   const listCommissionedWakes=()=>runner.listTemporalWakes().map(w=>projectCommissionedWake(runner,w.packet_ref,node_id));
   const bound=createJobScheduler({db,config,runCommissionedWake:handler,listCommissionedWakes});
   assert.equal((await unbound.tick({refresh:false,listCommissionedWakes})).calendar.ran,0);
   assert.equal(getCalendarObligation(db,id),null);
   const projected=await bound.tick({refresh:false});
   assert.equal(projected.calendar.ran,0);
   assert.deepEqual(projected.commissioned_wakes,{ok:true,created:1,existing:0,conflicts:[]});
   const existing=await bound.tick({refresh:false});
   assert.deepEqual(existing.commissioned_wakes,{ok:true,created:0,existing:1,conflicts:[]});
   const changed=structuredClone(spec);changed.payload.deadline=new Date(Date.parse(spec.payload.deadline)+1000).toISOString();
   const conflict=reconcileCommissionedCalendarWakes({db,config,nodeId:node_id},[changed]);
   assert.equal(conflict.ok,false);assert.equal(conflict.conflicts[0].error,'commissioned_wake_projection_conflict');
   assert.equal(getCalendarObligation(db,id).deadline,spec.payload.deadline);
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(temporal_window.not_before)-Date.now()+30)));
   assert.equal((await tickCalendar({db,config})).ran,0);
   assert.equal((await unbound.tick({refresh:false,runCommissionedWake:handler})).calendar.ran,0);
   assert.equal(getCalendarObligation(db,id).run_count,0);
   const result=await bound.tick({refresh:false});
   assert.equal(result.calendar.ran,1);
   assert.equal(result.calendar.results[0].closed,true,JSON.stringify(result));
   assert.equal(calls,1);
   assert.ok(executedAt>=Date.parse(temporal_window.not_before));
   const receipt=result.calendar.results[0].evidence.receipt_ref;
   assert.ok(f.packetStore.listTopic('packet:'+a.packet_ref).some(e=>e.event_id===receipt));
   assert.equal((await bound.tick({refresh:false})).calendar.ran,0);
   assert.deepEqual(runner.listTemporalWakes(),[]);
   assert.equal(getCalendarObligation(db,id).status,'closed');
   assert.deepEqual(reconcileCommissionedCalendarWakes({db,config,nodeId:node_id},[spec]),{ok:true,created:0,existing:1,conflicts:[]});
   assert.equal(getCalendarObligation(db,id).status,'closed');
   // The original MCP surface retrieves the stored turn, not another act.
   const replay=await run('scheduled-first-act');
   assert.equal(replay.duplicate,true);
   assert.equal(replay.turn_receipt.result.stdout.trim(),hostname());
   assert.equal(calls,1);
   assert.equal(local().settled.max_steps,1);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 },{temporal_window,wake:true,realClock:true})}finally{db.close();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('manual text bridge uses the commissioned work turn, retains errors and rejects stale prompts',async()=>{
 const f=fixture();
 try{await withTurns(f,async({a,plan,runner,router,local})=>{
   const auth=f.input.auth,packet_ref=a.packet_ref;
   let judgments=0,dispatches=0;
   const projectFeedback=({checkpoint})=>({
     result:{exit_code:checkpoint.result.exit_code,stdout:checkpoint.result.stdout},
     ...(checkpoint.result.ok===false?{diagnostic:'Command failed; inspect exit code and correct the request.'}:{}),
   });
   const prompt=()=>runner.manualPrompt({packet_ref,auth,projectFeedback});
   const answer=(p,need='Read the hostname.')=>{
     const template=JSON.parse(p.prompt.split('\n\n').at(-1));
     return {...template,result:{answer:'Need the execution result.',packet_status:'continue',
       next_action:'multimcp',next_question:need}};
   };
   const mediate=async({candidate,reviewed_routes})=>{
     judgments++;
     const {capability,...route}=reviewed_routes[0];
     const need=candidate.result.next_question;
     if(need==='Out of scope')return {kind:'act',capability,arguments:{...route,execution_mode:'super',command:'hostname',timeout_ms:10000}};
     if(candidate.result.packet_status==='completed')
       return {kind:'finish',status:'completed',summary:'Responsible agent reviewed evidence'};
     return {kind:'act',capability,arguments:{...route,command:need==='Deliberate failure'?'exit 7':'hostname',timeout_ms:10000}};
   };
   const invoke=async(act,context)=>{
     dispatches++;
     return router.invoke(context.capability,act,{auth:{...auth,lockers:{
       public:{read:true,write:true},private:{read:true,write:true}}},
       trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,
       mandate:auth.mandate_ref,target:act.target,provider:act.provider,packet_ref:context.packet_ref});
   };
   const submit=(p,value)=>runner.manualSubmit({packet_ref,auth,stage_ref:p.stage_ref,
     raw:typeof value==='string'?value:JSON.stringify(value),mediate,invoke,projectFeedback});
   const p=await prompt();assert.equal(p.ok,true,JSON.stringify(p));
   assert.equal((await runner.manualPrompt({packet_ref,auth:{...auth}})).ok,false);
   assert.equal((await submit(p,'not json')).ok,false);assert.equal(judgments,0);
   assert.equal((await submit(p,answer(p,'Out of scope'))).error,'manual_mediation_route_denied');
   assert.equal(dispatches,0);assert.equal(local().settled.max_steps,0);
   const negative=answer(p,'Deliberate failure');
   const one=await submit(p,negative);
   assert.equal(one.ok,false,JSON.stringify(one));
   assert.equal(one.next.ok,true,JSON.stringify(one));
   assert.match(one.next.prompt,/Command failed/);
   assert.equal(dispatches,1);assert.equal(local().settled.max_steps,1);
   const replay=await submit(p,negative);
   assert.equal(replay.duplicate,true);assert.equal(replay.ok,false);
   assert.equal(replay.receipt_ref,one.receipt_ref);assert.equal(dispatches,1);
   assert.equal((await submit(p,answer(p))).error,'manual_stage_changed');
   const corrected=answer(one.next);
   const two=await submit(one.next,corrected);
   assert.equal(two.ok,true,JSON.stringify(two));assert.equal(two.next.ok,true);
   assert.match(two.next.prompt,new RegExp(hostname()));
   assert.equal(dispatches,2);assert.equal(local().settled.max_steps,2);
   const final={...answer(two.next),result:{answer:'Observed both results',packet_status:'completed'}};
   const done=await submit(two.next,final);
   assert.equal(done.ok,true,JSON.stringify(done));assert.equal(done.next.status,'terminal');assert.equal(done.next.packet_status,'completed');
   assert.equal(done.next.receipt_ref,done.receipt_ref);
   assert.equal(dispatches,2);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().settled.max_steps,2);
   assert.equal((await submit(two.next,final)).duplicate,true);
   assert.equal(f.packetStore.auditTopicCommitment('packet:'+packet_ref).ok,true);
 })}finally{f.close()}
});

test('manual mediation cannot dispatch into a newer suspension if the work advanced meanwhile',async()=>{
 const f=fixture();
 try{await withTurns(f,async({a,runner,run,local})=>{
   const auth=f.input.auth,packet_ref=a.packet_ref;
   const projectFeedback=()=>({result:'bounded test evidence'});
   const p=await runner.manualPrompt({packet_ref,auth,projectFeedback});
   const template=JSON.parse(p.prompt.split('\n\n').at(-1));
   const raw=JSON.stringify({...template,result:{answer:'Need a read',packet_status:'continue',
     next_action:'multimcp',next_question:'Read hostname'}});
   let release,entered;
   const ready=new Promise(r=>{entered=r}),wait=new Promise(r=>{release=r});
   let dispatches=0;
   const pending=runner.manualSubmit({packet_ref,auth,stage_ref:p.stage_ref,raw,projectFeedback,
     mediate:async({reviewed_routes})=>{entered();await wait;const {capability,...route}=reviewed_routes[0];
       return {kind:'act',capability,arguments:{...route,command:'hostname',timeout_ms:10000}};},
     invoke:async()=>{dispatches++;throw Error('stale mediation must not execute')}});
   await ready;
   try{assert.equal((await run('concurrent-direct-act')).ok,true);}
   finally{release();}
   const stale=await pending;
   assert.equal(stale.error,'manual_stage_changed',JSON.stringify(stale));
   assert.equal(dispatches,0);assert.equal(local().settled.max_steps,1);
 })}finally{f.close()}
});

test('native-tool mediation surface forwards quota failure without dispatch then resumes the same work',async()=>{
 const {createManualWorkMediator,createManualWorkSurface}=await import('./manual-work-mediator.mjs');
 const {createMultiMcpProgramRuntime}=await import('./multimcp-program.mjs');
 const f=fixture();
 try{await withTurns(f,async({a,runner,router,local})=>{
   const auth=f.input.auth,packet_ref=a.packet_ref;
   const core=createMcpCore({},{});let calls=0,dispatches=0;
   const multimcp=createMultiMcpProgramRuntime({providers:{cogentia:{
     async handleJsonRpc(message){
       assert.equal(message.method,'tools/list');
       return {result:{tools:core.allTools}};
     }
   }}});
   const mediate=createManualWorkMediator({multimcp,
     projectNeed:async({candidate})=>({approved:true,text:candidate.result.next_question}),
     assessCompletion:async()=>({kind:'finish',status:'completed',summary:'Fixture agent assessed the receipt'}),
     judgment:async request=>{
       calls++;
       if(calls===1)return {ok:false,outcome:'daily_quota_exhausted',retry_after_seconds:120};
       const data=JSON.parse(request.messages[1].content);
       const {capability,...route}=data.reviewed_routes[0];
       return {ok:true,choice:{finish_reason:'tool_calls',message:{tool_calls:[{type:'function',function:{
         name:request.tools[0].function.name,arguments:JSON.stringify({capability,arguments:{
           ...route,command:'hostname',timeout_ms:10000}})}}]}}};
     }});
   const surface=createManualWorkSurface({dispatcher:runner,mediate,
     projectFeedback:({checkpoint})=>({result:{stdout:checkpoint.result.stdout}}),
     invoke:async(act,context)=>{
       dispatches++;
       return router.invoke(context.capability,act,{auth:{...auth,lockers:{public:{read:true,write:true},private:{read:true,write:true}}},
         trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,mandate:auth.mandate_ref,
         target:act.target,provider:act.provider,packet_ref:context.packet_ref});
     }});
   const initial=await surface.prompt({packet_ref,auth});assert.equal(initial.ok,true);
   const template=JSON.parse(initial.prompt.split('\n\n').at(-1));
   const raw=JSON.stringify({...template,result:{answer:'Need observation',packet_status:'continue',
     next_action:'multimcp',next_question:'Read hostname'}});
   const before=f.packetStore.replay();
   const denied=await surface.submit({packet_ref,auth,stage_ref:initial.stage_ref,raw});
   assert.equal(denied.error,'manual_mediation_daily_quota_exhausted');
   assert.equal(denied.retry_after_seconds,120);assert.equal(denied.stage_ref,initial.stage_ref);
   assert.deepEqual(f.packetStore.replay(),before);assert.equal(dispatches,0);
   assert.equal(local().settled.max_steps,0);
   const recovered=await surface.prompt({packet_ref,auth});
   assert.equal(recovered.stage_ref,initial.stage_ref);
   const result=await surface.submit({packet_ref,auth,stage_ref:recovered.stage_ref,raw});
   assert.equal(result.ok,true,JSON.stringify(result));assert.equal(dispatches,1);
   assert.match(result.next.prompt,new RegExp(hostname()));
   assert.equal(local().settled.max_steps,1);
   const done=JSON.parse(result.next.prompt.split('\n\n').at(-1));
   done.result={answer:'Hostname observed',packet_status:'completed'};
   const finished=await surface.submit({packet_ref,auth,stage_ref:result.next.stage_ref,raw:JSON.stringify(done)});
   assert.equal(finished.next.packet_status,'completed');
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});


test('commissioned event condition gates exact Unix wake and correlates durable receipt and packet spend',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'commissioned-event-'));
 const packetPath=join(dir,'work.sqlite');
 const f=fixture(undefined,{packetPath});
 const condition={source_topic:'source:fixture',event_type:'Observed',correlation_id:'test:reply',after_seq:1,review_at:'2026-11-27T12:20:00.000Z'};
 const append=(id,type='Observed',correlation_id='test:reply')=>f.packetStore.append({
   topic_id:condition.source_topic,event_type:type,correlation_id,recorded_at:now.toISOString(),idempotency_key:id,payload:{fixture:true}});
 try{
 append('prior');
 await withTurns(f,async({a,runner,router,run,finish,local,setClock})=>{
   let calls=0;
   const wake=()=>runner.wake({packet_ref:a.packet_ref,auth:f.input.auth,invoke:(act,context)=>{
     calls++;return router.invoke(context.capability,act,{auth:f.input.auth,trustedCallerAuth:f.input.auth,
       actor:f.input.auth.actor,principal:f.input.auth.principal_ref,mandate:f.input.auth.mandate_ref,
       packet_ref:context.packet_ref,target:act.target,provider:act.provider});
   }});
   assert.equal((await run('ordinary','pwd')).ok,false);
   assert.equal((await wake()).ok,false);assert.equal(calls,0);
   append('wrong','Other');append('wrong-correlation','Observed','test:other');
   assert.equal(runner.listEventWakes().length,0);
   const e=append('correct');assert.equal(e.ok,true);
   assert.equal(append('correct').duplicate,true);
   assert.equal(runner.listEventWakes().length,1);
   assert.equal((await run('scheduled-first-act','pwd')).ok,false);
   assert.equal((await run('ordinary','pwd')).ok,false);
   const results=await Promise.all([wake(),wake()]);
   const success=results.find(r=>r.ok);assert.ok(success,JSON.stringify(results));assert.equal(calls,1);
   const receipt=f.packetStore.listTopic('packet:'+a.packet_ref).find(r=>r.event_id===success.receipt_ref);
   assert.equal(receipt.payload.checkpoint.event_observation.event_ref,e.event.event_id);
   assert.equal(receipt.payload.checkpoint.result.stdout.trim(),hostname());
   assert.equal(local().settled.max_steps,1);assert.equal(runner.listEventWakes().length,0);
   assert.equal((await wake()).duplicate,true);assert.equal(calls,1);
   const reopened=createSqliteCopEventStore(packetPath);
   try{
     const restarted=createCommissionedHostWorkDispatcher({...f,packetStore:reopened,
       primaryStoreId:'sqlite:fixture-local',now:()=>now});
     assert.equal(restarted.listEventWakes().length,0);
     const replay=await restarted.wake({packet_ref:a.packet_ref,auth:f.input.auth,
       invoke:()=>{throw Error('must not replay effect')}});
     assert.equal(replay.duplicate,true);assert.equal(replay.receipt_ref,success.receipt_ref);
   }finally{reopened.close()}
   setClock(condition.review_at);
   assert.equal((await run('later')).ok,false);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
 },{event_condition:condition,wake:true});
 }finally{f.close();rmSync(dir,{recursive:true,force:true})}
});


test('event wake refuses unverified caller, expired window, cancellation and revoked mandate',async()=>{
 const condition={source_topic:'source:fixture',event_type:'Observed',correlation_id:'test:reply',after_seq:0,review_at:'2026-11-27T12:20:00.000Z'};
 for(const mode of ['unverified','expired','cancelled','revoked']){
   const f=fixture();
   try{await withTurns(f,async({a,runner,setClock,local})=>{
     assert.equal(f.packetStore.append({topic_id:condition.source_topic,event_type:condition.event_type,
       correlation_id:condition.correlation_id,recorded_at:now.toISOString(),idempotency_key:'event:'+mode,payload:{fixture:true}}).ok,true);
     let auth=f.input.auth;
     if(mode==='unverified')auth={...auth};
     if(mode==='expired')setClock(condition.review_at);
     if(mode==='cancelled'){
       const {createCopMcpTasksPilot}=await import('./mcp-tasks-cop-pilot.mjs');
       const pilot=createCopMcpTasksPilot({store:f.packetStore,toolName:'cogentia_host_process_run',
         primaryStoreId:'sqlite:fixture-local',handler:async()=>{throw Error('must not execute')}});
       await pilot.adapter.cancel({taskId:a.task_id,auth});
     }
     if(mode==='revoked')assert.equal(recordMandateControl(f.rootStore,{principal_ref:'principal:jhn',mandate_ref:REF,action:'revoke',reason:'fixture'}).ok,true);
     let calls=0;
     const r=await runner.wake({packet_ref:a.packet_ref,auth,invoke:()=>{calls++;throw Error('must not execute')}});
     assert.equal(r.ok,false,mode);assert.equal(calls,0,mode);
     assert.equal(local().settled.max_steps,0,mode);
   },{event_condition:condition,wake:true})}finally{f.close()}
 }
});

test('private correspondence proof wakes a real commissioned act, with a distinct local budget and no repeated effect',async()=>{
 const {makePrivateMailFixture}=await import('./correspondence-private-evidence.fixture.js');
 const {createCorrespondenceEventIngress}=await import('./correspondence-event-ingress.js');
 const f=fixture();
 const condition={source_topic:'source:mail:integrated',event_type:'MailObserved',correlation_id:'proposal:fixture:v1',after_seq:0,review_at:'2026-11-27T12:20:00.000Z'};
 try{await withTurns(f,async({a,plan,runner,router,local,finish})=>{
   const fixture=makePrivateMailFixture({packet_ref:a.packet_ref,plan_hash:hashPayload(plan),event_condition:condition,at:now.toISOString(),body:'Oui, si la condition est remplie.'});
   const observe=createCorrespondenceEventIngress({store:f.packetStore,resolvePrivateEvidence:fixture.resolve,clock:()=>now});
   assert.equal(runner.listEventWakes().length,0);
   assert.equal(local().settled.max_steps,0);
   assert.equal((await observe({...fixture.scope,occurrence_id:'urn:cogentia:mail-occurrence:wrong'})).ok,false);
   assert.equal(runner.listEventWakes().length,0);
   const admitted=await observe(fixture.scope);assert.equal(admitted.ok,true,JSON.stringify(admitted));
   assert.equal((await observe(fixture.scope)).duplicate,true);
   assert.equal(runner.listEventWakes().length,1);
   let calls=0;
   const wake=()=>runner.wake({packet_ref:a.packet_ref,auth:f.input.auth,invoke:(act,context)=>{
     calls++;return router.invoke(context.capability,act,{auth:f.input.auth,trustedCallerAuth:f.input.auth,
       actor:f.input.auth.actor,principal:f.input.auth.principal_ref,mandate:f.input.auth.mandate_ref,
       packet_ref:context.packet_ref,target:act.target,provider:act.provider});
   }});
   const results=await Promise.all([wake(),wake()]);const success=results.find(r=>r.ok);
   assert.ok(success,JSON.stringify(results));assert.equal(calls,1);
   const receipt=f.packetStore.listTopic('packet:'+a.packet_ref).find(e=>e.event_id===success.receipt_ref);
   assert.equal(receipt.payload.checkpoint.event_observation.event_ref,admitted.event_ref);
   assert.equal(receipt.payload.checkpoint.result.stdout.trim(),hostname());
   assert.equal(local().settled.max_steps,1);
   assert.equal(runner.listEventWakes().length,0);
   assert.equal((await observe(fixture.scope)).duplicate,true);
   assert.equal(f.packetStore.listTopic(condition.source_topic).length,1);
   // Reuse #350's actual manual Judgment transport. Host projection binds
   // the observed receipt to private proof and proposal; no raw text is
   // disclosed to an unapproved provider. A simulated candidate is not a grant.
   const projectFeedback=({checkpoint,packet_ref})=>{
     assert.equal(packet_ref,a.packet_ref);
     const obs=checkpoint.event_observation;
     assert.equal(obs.event_ref,admitted.event_ref);
     const event=f.packetStore.listTopic(obs.source_topic).find(e=>e.event_id===obs.event_ref);
     assert.equal(event.payload.disposition,'requires_judgment');
     return {result:{event_ref:obs.event_ref,proposal_ref:event.payload.proposal_ref,
       proposal_version:event.payload.proposal_version,proof_ref:event.payload.proof_ref}};
   };
   const p=await runner.manualPrompt({packet_ref:a.packet_ref,auth:f.input.auth,projectFeedback});
   assert.equal(p.ok,true,JSON.stringify(p));assert.equal(p.stage_ref,success.receipt_ref);
   assert.ok(p.prompt.includes('priv:proof'));assert.ok(p.prompt.includes(admitted.event_ref));
   assert.equal(p.prompt.includes('@example.invalid'),false);
   const candidate=JSON.parse(p.prompt.split('\n\n').at(-1));
   candidate.result={answer:'Synthetic candidate: conditional acceptance; clarification required',
     packet_status:'continue',next_action:'judgment',next_question:'Clarify the condition.'};
   let mediation=0;
   const submit=raw=>runner.manualSubmit({packet_ref:a.packet_ref,auth:f.input.auth,
     stage_ref:p.stage_ref,raw:JSON.stringify(raw),projectFeedback,
     mediate:async({candidate:received})=>{
       mediation++;assert.deepEqual(received,candidate);
       return {kind:'unavailable',code:'needs_judgment'};
     },invoke:()=>{throw Error('no admitted effect')}});
   assert.equal((await submit({...candidate,challenge:'wrong'})).ok,false);
   assert.equal(mediation,0);
   const pending=await submit(candidate);
   assert.equal(pending.error,'manual_mediation_needs_judgment');
   assert.equal(mediation,1);assert.equal(local().settled.max_steps,1);
   assert.equal((await finish()).ok,true);
   assert.equal(f.ledger().snapshot().settled.max_steps,1);
   assert.equal(f.packetStore.auditCommitments().ok,true);
 },{event_condition:condition,wake:true})}finally{f.close()}
});

test('MultiMCP one JavaScript program dispatches two real commissioned Unix acts and replays receipts',async()=>{
 const {createMultiMcpProgramRuntime}=await import('./multimcp-program.mjs');
 const {createMultiMcpCommissionedDispatch}=await import('./multimcp-commissioned-dispatch.mjs');
 const f=fixture();try{await withTurns(f,async({a,runner,router,local,finish})=>{
   let dispatches=0;
   const context={};
   const governedDispatch=createMultiMcpCommissionedDispatch({dispatcher:runner,
     resolveWork:c=>c===context?{packet_ref:a.packet_ref,program_ref:'fixture-program',auth:f.input.auth}:null,
     invoke:async(input,ctx,claim,auth)=>{
       dispatches++;assert.equal(claim.verify(claim.binding),true);
       return router.invoke('host.process.run',input,{auth,trustedCallerAuth:auth,actor:auth.actor,
         principal:auth.principal_ref,mandate:auth.mandate_ref,packet_ref:ctx.packet_ref,
         target:input.target,provider:input.provider});
     }});
   const runtime=createMultiMcpProgramRuntime({governedDispatch,providers:{cogentia:{
     async handleJsonRpc(req){assert.equal(req.method,'tools/list');return {result:{tools:[{name:'cogentia_host_process_run',annotations:{readOnlyHint:false}}]}};}
   }}});
   const code=`const args={target:'node:fracta2',provider:'unix-process',execution_mode:'normal',timeout_ms:10000};
     const a=await tools.cogentia.cogentia_host_process_run({...args,command:'hostname'});
     const b=await tools.cogentia.cogentia_host_process_run({...args,command:'pwd'});
     return [a.stdout.trim(),b.stdout.trim()];`;
   const first=await runtime.execute({code,context});assert.equal(first.calls,2);assert.equal(first.value[0],hostname());
   assert.ok(first.value[1].startsWith('/'));assert.equal(dispatches,2);assert.equal(local().settled.max_steps,2);
   const replay=await runtime.execute({code,context});assert.deepEqual(replay,first);assert.equal(dispatches,2);
   assert.equal((await finish()).ok,true);assert.equal(f.ledger().snapshot().settled.max_steps,2);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
 })}finally{f.close()}
});

for(const semantic of [false,true])test('MultiMCP MCP Task executes commissioned '+(semantic?'Alan semantic':'JavaScript legacy')+' work',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {createMultiMcpServiceRuntime}=await import('./multimcp-service-runtime.mjs');
 const dir=mkdtempSync(join(tmpdir(),'multimcp-work-'));const path=join(dir,'local.sqlite');
 const f=fixture(semantic?['host.process.run','browser.navigation.instances']:['host.process.run'],{packetPath:path});
 let runtime,router;try{
 const plan=semantic?mixedPlan(f):structuredClone(f.plan);
 if(!semantic){const {command,timeout_ms,...route}=plan.request.first_act;delete plan.request.first_act;plan.request.route=route;
 plan.request.turn_policy={kind:'agent_selected_normal/v1',valid_until:'2026-11-27T12:30:00.000Z'};plan.intent.request_hash=hashPayload(plan.request);}
 const options=mixedOptions(f);const catalog=createExistingHostWorkCatalog({...options,plans:[plan]});
 const a=await catalog.commissionFromPrincipal({session:f.input.session,presented_plan_hash:hashPayload(plan)});assert.equal(a.ok,true,JSON.stringify(a));
 const runner=createCommissionedHostWorkDispatcher(options);
 const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,now:()=>now,resolvePacketContext:runner.resolvePacketContext});
 router=createHostCapabilityRouter({missionAuthorityResolver:resolver});
 const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture',COGENTIA_MCP_MULTIMCP_ENABLED:'1',COGENTIA_MCP_TASKS_COP_DATABASE:path,COGENTIA_MCP_LOCAL_INSTANCE_REF:'instance:fixture-work',COGENTIA_MCP_LOCAL_STORE_ID:'sqlite:fixture-local'};
 let core;runtime=createMultiMcpServiceRuntime(env,{coreAccessor:()=>core,commissionedWork:runner});
 core=createMcpCore(env,{...runtime.extras,hostRouter:router,runCommissionedWork:runner.run});await runtime.start();
 const code=semantic?[
 'alan 0.2','use std.mcp','extern cogentia.cogentia_host_process_run','  kind tool','  effect private_data_access','  data private','  policy P3',
 '  input { target: string, provider: string, execution_mode: string, timeout_ms: int, command: string }','  output { value: any }','end','fn main',
 '  a = mcp cogentia.cogentia_host_process_run target="node:fracta2" provider="unix-process" execution_mode="normal" timeout_ms=10000 command="hostname"',
 '  b = mcp cogentia.cogentia_host_process_run target="node:fracta2" provider="unix-process" execution_mode="normal" timeout_ms=10000 command="pwd"',
 '  return first=$a.value second=$b.value','end'].join('\n'):
 `const x={target:'node:fracta2',provider:'unix-process',execution_mode:'normal',timeout_ms:10000};const a=await tools.cogentia.cogentia_host_process_run({...x,command:'hostname'});const b=await tools.cogentia.cogentia_host_process_run({...x,command:'pwd'});return {first:a,second:b};`;
 const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/tasks':{}}},'cogentia.actor':'agent:jhn','cogentia.principal_ref':'principal:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding','cogentia.jhn_token':'fixture'};
 const rpc=(method,params)=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params:{...params,_meta:meta}});
 const created=await rpc('tools/call',{name:'multimcp_program_execute',arguments:{language:semantic?'alan':'javascript',code,work_ref:a.packet_ref}});
 assert.equal(created.result?.resultType,'task',JSON.stringify(created));
 const taskId=created.result.taskId;let task;
 for(let n=0;n<150;n++){task=(await rpc('tasks/get',{taskId})).result;if(['completed','failed','input_required'].includes(task?.status))break;await new Promise(r=>setTimeout(r,20));}
 assert.equal(task?.status,'completed',JSON.stringify(task));
 const local=createEventSourcedExecutionBudgetLedger({store:f.packetStore,budget_id:a.budget_id,require_authority_grant:true});
 assert.equal(local.snapshot().settled.max_steps,2);assert.equal(local.snapshot().available.max_steps,1);
 assert.equal(f.rootStore.auditCommitments().ok,true);assert.equal(f.packetStore.auditCommitments().ok,true);
 }finally{runtime?.close();await router?.stop();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('commissioned Unix compute carries an Inox graph across two accounted turns and separate durable stores',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const {ContinuationVM,freezeContinuation}=await import('../../../Inox/experiments/javascript-inox/graph-continuation.js');
 const {composeGraph,planGraph,putArtifact}=await import('../../../Inox/experiments/javascript-inox/graph-cache.js');
 const dir=mkdtempSync(join(tmpdir(),'commissioned-inox-'));
 const f=fixture(['host.process.run'],{rootPath:join(dir,'root.sqlite'),packetPath:join(dir,'packet.sqlite')});
 try{await withTurns(f,async({a,run,finish,local})=>{
   const vm=new ContinuationVM({maxSteps:100});
   vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));
   assert.equal(vm.run(1),'paused');
   const {artifacts:code,...snapshot}=freezeContinuation(vm);
   const worker=fileURLToPath(new URL('../../../Inox/experiments/javascript-inox/graph-handler-worker.mjs',import.meta.url));
   const shellQuote=s=>"'"+s.replaceAll("'","'\\\"'\\\"'")+"'";
   const commandFor=request=>`printf '%s' ${shellQuote(JSON.stringify({request,policy:{maxSteps:100,maxSlice:100}}))} | ${shellQuote(process.execPath)} ${shellQuote(worker)}`;
   const firstCommand=commandFor({snapshot,artifacts:[...code]});
   const rootBefore=f.rootStore.replay();
   const first=await run('inox-first',firstCommand);
   assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.task.status,'input_required');
   const receipt=first.turn_receipt.result;
   assert.equal(receipt.output_truncated,false);assert.equal(receipt.trace.verification.cop_spend.budget_id,a.budget_id);
   const waiting=JSON.parse(receipt.stdout);assert.equal(waiting.status,'waiting');assert.equal(waiting.inputDigest,snapshot.stateDigest);
   assert.equal(local().settled.max_steps,1);assert.deepEqual(f.rootStore.replay(),rootBefore);
   const firstReplay=await run('inox-first',firstCommand);assert.equal(firstReplay.duplicate,true);
   assert.deepEqual(firstReplay.turn_receipt,first.turn_receipt);assert.equal(local().settled.max_steps,1);
   // Reconstruct from the canonical retained receipt; the next Unix process
   // has no previous VM or in-process cache. The input event is test data.
   const retained=f.packetStore.listTopic('packet:'+a.packet_ref).find(e=>e.payload?.checkpoint?.turn?.id==='inox-first')?.payload.checkpoint;
   assert(retained);const saved=JSON.parse(retained.result.stdout);
   const cache=new Map(code);for(const [d,b] of saved.artifacts)putArtifact(cache,d,b);
   const needed=planGraph(saved.output.manifest,saved.output.digest,new Map());
   const next={snapshot:saved.output,artifacts:needed.map(d=>[d,cache.get(d)]),event:{id:saved.wait.id,inputDigest:saved.output.stateDigest,failed:false,kind:'literal',value:42}};
   const nextCommand=commandFor(next);const second=await run('inox-next',nextCommand);
   assert.equal(second.ok,true,JSON.stringify(second));const result=JSON.parse(second.turn_receipt.result.stdout);
   assert.equal(result.status,'complete');assert.equal(result.inputDigest,saved.output.stateDigest);
   for(const [d,b] of result.artifacts)putArtifact(cache,d,b);
   assert.equal(composeGraph(result.output.manifest,result.output.digest,cache).roots[0].value,52);
   assert.equal(second.turn_receipt.result.trace.verification.cop_spend.budget_id,a.budget_id);
   assert.equal(local().settled.max_steps,2);assert.equal(local().reserved.max_steps,0);
   assert.deepEqual(f.rootStore.replay(),rootBefore);
   assert.equal((await run('inox-next',nextCommand)).duplicate,true);
   assert.equal(local().settled.max_steps,2);
   const done=await finish();assert.equal(done.ok,true,JSON.stringify(done));
   assert.equal(f.ledger().snapshot().settled.max_steps,2);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().available.max_steps,3);
   assert.equal((await finish()).duplicate,true);
   assert.equal(f.rootStore.auditCommitments().ok,true);assert.equal(f.packetStore.auditCommitments().ok,true);
 })}finally{f.close();rmSync(dir,{recursive:true,force:true})}
});

test('one MultiMCP program composes two fresh commissioned Inox computations without intermediate Judgment',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const {ContinuationVM,freezeContinuation}=await import('../../../Inox/experiments/javascript-inox/graph-continuation.js');
 const {composeGraph,putArtifact}=await import('../../../Inox/experiments/javascript-inox/graph-cache.js');
 const {createMultiMcpProgramRuntime}=await import('./multimcp-program.mjs');
 const {createMultiMcpCommissionedDispatch}=await import('./multimcp-commissioned-dispatch.mjs');
 const dir=mkdtempSync(join(tmpdir(),'multimcp-inox-'));
 const f=fixture(['host.process.run'],{rootPath:join(dir,'root.sqlite'),packetPath:join(dir,'packet.sqlite')});
 try{await withTurns(f,async({a,runner,router,local,finish})=>{
   const vm=new ContinuationVM({maxSteps:100});
   vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));
   assert.equal(vm.run(1),'paused');const {artifacts:code,...snapshot}=freezeContinuation(vm);
   const worker=fileURLToPath(new URL('../../../Inox/experiments/javascript-inox/graph-handler-worker.mjs',import.meta.url));
   const context={};let dispatches=0;
   const governedDispatch=createMultiMcpCommissionedDispatch({dispatcher:runner,
     resolveWork:c=>c===context?{packet_ref:a.packet_ref,program_ref:'fixture-inox-program',auth:f.input.auth}:null,
     invoke:async(input,ctx,claim,auth)=>{
       dispatches++;assert.equal(claim.verify(claim.binding),true);
       return router.invoke('host.process.run',input,{auth,trustedCallerAuth:auth,actor:auth.actor,
         principal:auth.principal_ref,mandate:auth.mandate_ref,packet_ref:ctx.packet_ref,target:input.target,provider:input.provider});
     }});
   const runtime=createMultiMcpProgramRuntime({governedDispatch,providers:{cogentia:{
     async handleJsonRpc(req){assert.equal(req.method,'tools/list');return {result:{tools:[{name:'cogentia_host_process_run',annotations:{readOnlyHint:false}}]}};}
   }}});
   // Program only builds plain input and uses the existing governed host tool.
   // The actual second request is derived from the first provider response.
   const program=`const initial=${JSON.stringify({snapshot,artifacts:[...code]})};
     const node=${JSON.stringify(process.execPath)},worker=${JSON.stringify(worker)};
     const quote=s=>"'"+s.replaceAll("'", "'\\\"'\\\"'")+"'";
     const args={target:'node:fracta2',provider:'unix-process',execution_mode:'normal',timeout_ms:10000};
     const run=async request=>{const r=await tools.cogentia.cogentia_host_process_run({...args,command:"printf '%s' "+quote(JSON.stringify({request,policy:{maxSteps:100,maxSlice:100}}))+" | "+quote(node)+" "+quote(worker)});if(!r.ok||r.output_truncated)throw Error('fixture_compute_failed');return JSON.parse(r.stdout);};
     const first=await run(initial);
     if(first.status!=='waiting'||first.inputDigest!==initial.snapshot.stateDigest)throw Error('fixture_wait_mismatch');
     const cache=new Map([...initial.artifacts,...first.artifacts]);
     const needed=[...new Set(JSON.parse(first.output.manifest).nodes.filter(n=>n.kind==='code').map(n=>n.digest))];
     const second=await run({snapshot:first.output,artifacts:needed.map(d=>[d,cache.get(d)]),event:{id:first.wait.id,inputDigest:first.output.stateDigest,failed:false,kind:'literal',value:42}});
     if(second.status!=='complete'||second.inputDigest!==first.output.stateDigest)throw Error('fixture_result_mismatch');
     return {first,second};`;
   const rootBefore=f.rootStore.replay();
   const first=await runtime.execute({code:program,context,maxCalls:2});
   assert.equal(first.calls,2);assert.equal(dispatches,2);
   const cache=new Map(code);for(const [d,b] of [...first.value.first.artifacts,...first.value.second.artifacts])putArtifact(cache,d,b);
   assert.equal(composeGraph(first.value.second.output.manifest,first.value.second.output.digest,cache).roots[0].value,52);
   assert.equal(local().settled.max_steps,2);assert.equal(local().reserved.max_steps,0);assert.deepEqual(f.rootStore.replay(),rootBefore);
   const replay=await runtime.execute({code:program,context,maxCalls:2});assert.deepEqual(replay,first);assert.equal(dispatches,2);assert.equal(local().settled.max_steps,2);
   assert.equal((await finish()).ok,true);assert.equal(f.ledger().snapshot().settled.max_steps,2);assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert(f.rootStore.auditCommitments().ok);assert(f.packetStore.auditCommitments().ok);
 })}finally{f.close();rmSync(dir,{recursive:true,force:true})}
});

for(const recoveryMode of ['callback','startup','ona-http','typed-ona','durable-ona'])test('commissioned Alan program preserves Inox computation over '+({callback:'verified CPS suspension and restart',startup:'lost CPS callback and restart','ona-http':'lost CPS callback and ONA HTTP reconciliation','typed-ona':'typed production adapter and ONA HTTP reconciliation','durable-ona':'durable CPS action Tasks and ONA recovery'}[recoveryMode]),async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const {ContinuationVM,freezeContinuation}=await import('../../../Inox/experiments/javascript-inox/graph-continuation.js');
 const {composeGraph,planGraph,putArtifact}=await import('../../../Inox/experiments/javascript-inox/graph-cache.js');
 const {createMultiMcpServiceRuntime}=await import('./multimcp-service-runtime.mjs');
 const {prepareAssignedChatgptCpsContinuation}=await import('./chatgpt-cps-assignment.js');
 const dir=mkdtempSync(join(tmpdir(),'commissioned-alan-inox-'));
 const path=join(dir,'packet.sqlite');
 const durable=recoveryMode==='durable-ona',rootSteps=durable?20:5;
 const f=fixture(['host.process.run','browser.chatgpt.turn'],{rootPath:join(dir,'root.sqlite'),packetPath:path,rootSteps});
 let runtime,actionRuntime;
 try{await withTurns(f,async({a,runner,router,local,finish})=>{
   const vm=new ContinuationVM({maxSteps:100});
   vm.evaluate('to main 10 "io:fixture" await-event swap drop +.');vm.begin(vm.words.get('main'));
   assert.equal(vm.run(1),'paused');const {artifacts:initialCode,...snapshot}=freezeContinuation(vm);
   const worker=fileURLToPath(new URL('../../../Inox/experiments/javascript-inox/graph-handler-worker.mjs',import.meta.url));
   const quote=s=>"'"+s.replaceAll("'","'\"'\"'")+"'";
   const commandFor=request=>`printf '%s' ${quote(JSON.stringify({request,policy:{maxSteps:100,maxSlice:100}}))} | ${quote(process.execPath)} ${quote(worker)}`;
   const initialCommand=commandFor({snapshot,artifacts:[...initialCode]});
   const typed=recoveryMode==='typed-ona'||durable,initial={snapshot,artifacts:[...initialCode]};
   const inoxProvider=typed?await import('./multimcp-inox-provider.mjs'):null;
   const cacheFor=first=>{const cache=new Map(initialCode);for(const [d,b] of first.artifacts)putArtifact(cache,d,b);return cache;};
   let prepared=0,aiCalls=0;
   // Fixture-only pure transformation. The actual compute is always the
   // existing governed Unix capability, not this helper's read-only catalog.
   const adapter={async handleJsonRpc(req){
     if(req.method==='tools/list')return {result:{tools:[{name:'prepare_resume',annotations:{readOnlyHint:true},inputSchema:{type:'object'}}]}};
     assert.equal(req.params.name,'prepare_resume');prepared++;
     const {previous,answer}=req.params.arguments;
     assert.match(answer,/^(?:0|[1-9][0-9]{0,2})$/);
     const first=JSON.parse(previous);assert.equal(first.status,'waiting');assert.equal(first.inputDigest,snapshot.stateDigest);
     const cache=cacheFor(first),needed=planGraph(first.output.manifest,first.output.digest,new Map());
     const next={snapshot:first.output,artifacts:needed.map(d=>[d,cache.get(d)]),event:{id:first.wait.id,inputDigest:first.output.stateDigest,failed:false,kind:'literal',value:Number(answer)}};
     return {result:{structuredContent:{command:commandFor(next)}}};
   }};
   const judgment={async handleJsonRpc(req){if(req.method==='tools/list')return {result:{tools:[{name:'delegate',annotations:{readOnlyHint:false},inputSchema:{type:'object'}}]}};aiCalls++;throw Error('fixture_no_live_ai');}};
   const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture',COGENTIA_MCP_MULTIMCP_ENABLED:'1',COGENTIA_MCP_TASKS_COP_DATABASE:path,COGENTIA_MCP_LOCAL_INSTANCE_REF:'instance:fixture-work',COGENTIA_MCP_LOCAL_STORE_ID:'sqlite:fixture-local',...(recoveryMode!=='callback'?{COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED:'1'}:{}),...(typed?{COGENTIA_MULTIMCP_INOX_ENABLED:'1',COGENTIA_MULTIMCP_CPS_DELEGATE_ENABLED:'1'}:{})};
   let core;
   async function open(){
     runtime=createMultiMcpServiceRuntime(env,{coreAccessor:()=>core,commissionedWork:runner,cpsStore:f.rootStore,inoxProvider,additionalProviders:typed?{}:{inox:adapter,chatgpt:judgment}});
     core=createMcpCore(env,{...runtime.extras,hostRouter:router,runCommissionedWork:runner.run});return runtime.start();
   }
   const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/tasks':{}}},'cogentia.actor':'agent:jhn','cogentia.principal_ref':'principal:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding','cogentia.jhn_token':'fixture'};
   const rpc=(method,params)=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params:{...params,_meta:meta}});
   const until=async fn=>{const deadline=performance.now()+12000;do{const r=await fn();if(r)return r;await new Promise(r=>setTimeout(r,20));}while(performance.now()<deadline);throw Error('fixture_stage_not_reached');};
   const code=typed?['alan 0.2','use std.mcp',
     'extern inox.compute','  kind tool','  effect private_data_access','  data private','  policy P3','  input { snapshot: any, artifacts: any }','  output { value: any }','end',
     'extern chatgpt.delegate','  kind tool','  effect private_data_access','  data private','  policy P3','  input { prompt: string }','  output { value: any }','end',
     'extern inox.resume_integer','  kind tool','  effect private_data_access','  data private','  policy P3','  input { initial: any, previous: string, answer: string }','  output { value: any }','end','fn main initial',
     '  first = mcp inox.compute snapshot=$initial.snapshot artifacts=$initial.artifacts',
     '  answer = mcp chatgpt.delegate prompt="Return the integer 42"',
     '  last = mcp inox.resume_integer initial=$initial previous=$first.value.stdout answer=$answer.value.answer',
     '  return first=$first.value last=$last.value','end'].join('\n'):['alan 0.2','use std.mcp',
     'extern cogentia.cogentia_host_process_run','  kind tool','  effect private_data_access','  data private','  policy P3','  input { target: string, provider: string, execution_mode: string, timeout_ms: int, command: string }','  output { value: any }','end',
     'extern chatgpt.delegate','  kind tool','  effect private_data_access','  data private','  policy P3','  input { prompt: string }','  output { value: any }','end',
     'extern inox.prepare_resume','  kind tool','  effect read_only','  data public','  policy P1','  input { previous: string, answer: string }','  output { value: any }','end','fn main',
     '  first = mcp cogentia.cogentia_host_process_run target="node:fracta2" provider="unix-process" execution_mode="normal" timeout_ms=10000 command='+JSON.stringify(initialCommand),
     '  answer = mcp chatgpt.delegate prompt="Return the integer 42"',
     '  next = mcp inox.prepare_resume previous=$first.value.stdout answer=$answer.value.answer',
     '  last = mcp cogentia.cogentia_host_process_run target="node:fracta2" provider="unix-process" execution_mode="normal" timeout_ms=10000 command=$next.value.command',
     '  return first=$first.value last=$last.value','end'].join('\n');
   await open();const created=await rpc('tools/call',{name:'multimcp_program_execute',arguments:{language:'alan',code,work_ref:a.packet_ref,maxCalls:typed?3:4,...(typed?{inputs:{initial}}:{})}});
   assert.equal(created.result?.resultType,'task',JSON.stringify(created));const taskId=created.result.taskId,auth=f.input.auth;
   const pending=await until(()=>runtime.pendingCps({taskId,auth}));
   assert.equal(pending.question,'Return the integer 42');assert.equal(local().settled.max_steps,1);assert.equal(aiCalls,0);assert.equal(prepared,0);
   const rootBefore=f.rootStore.replay();
   const localSettlements=()=>f.packetStore.listTopic('execution-budget:'+a.budget_id).filter(e=>e.event_type==='ExecutionBudgetSettlement');
   const firstSettlement=localSettlements()[0];assert(firstSettlement);assert.equal(localSettlements().length,1);
   runtime.close();await open();assert.deepEqual(await runtime.pendingCps({taskId,auth}),pending);assert.equal(local().settled.max_steps,1);assert.deepEqual(f.rootStore.replay(),rootBefore);
   const assignment=await prepareAssignedChatgptCpsContinuation({store:f.rootStore,task_ref:pending.task_ref,question:pending.question});
   assert.equal(assignment.ok,true,JSON.stringify(assignment));assert.equal(assignment.continuation_id,pending.continuation_id);
   const id=pending.continuation_id,topic='continuation:'+id;
   await assert.rejects(runtime.acceptCanonicalCpsReturn({taskId,auth,continuation_id:id}),/verified_cps_result_required/);
   const c=f.rootStore.listTopic(topic).find(e=>e.payload?.profile==='cop/continuation').payload.continuation;
   const append=(key,profile,phase,extra={})=>{const r=f.rootStore.append({topic_id:topic,event_type:'cop.event/v1',actor_id:'cop:synthetic-test',subject_ref:topic,visibility:'restricted',epistemic_status:'observed',idempotency_key:key,payload:{profile,phase,continuation_id:id,...extra}});assert(r.ok,JSON.stringify(r));return r.event;};
   if(durable){
     const {createCpsTaskResident}=await import('./john-cps-task-runtime.mjs');
     const {createCpsDefaultAssignedWorker}=await import('./chatgpt-cps-default-worker.js');
     const {executeJohnCanonicalChatgptTurn}=await import('./john-cop-chatgpt-turn-execution.js');
     const {runChatgptCpsResidentCycle,reconcileResidentMultiMcp}=await import('../ops/ona-chatgpt-cps-reconcile.mjs');
     const {RECOVERY_PATH,createLocalMultiMcpRecoveryHandler}=await import('./multimcp-resident-recovery-http.mjs');
     const {createServer}=await import('node:http');const {once}=await import('node:events');
     Object.assign(env,{COGENTIA_CPS_DURABLE_ACTIONS_ENABLED:'1',COGENTIA_CPS_BROWSER_DISPATCH_ENABLED:'1',COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS:'chatgpt:browser',COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF:'fixture:provider-permission'});
     const worker=createCpsDefaultAssignedWorker({store:f.rootStore,env,verifyIssuer:f.verifyIssuer,fetchImpl:()=>assert.fail('legacy synchronous HTTP must not run')});
     const admitted=await runChatgptCpsResidentCycle({store:f.rootStore,env,assignedWorker:worker,reconcile:async()=>({ok:true,status:'queue_drained',steps_completed:0,pending_count:0,needs_reconciliation:0})});
     assert.equal(admitted.status,'durable_action_pending',JSON.stringify(admitted));assert.equal(admitted.assigned_durable_pending,1);
     const actions=[];
     actionRuntime=createCpsTaskResident({store:f.rootStore,taskStore:f.packetStore,auth,verifyIssuer:f.verifyIssuer,providerPermissionRef:env.COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF,primaryStoreId:'sqlite:fixture-local',ownerInstanceRef:'instance:fixture-work',pendingCps:x=>runtime.pendingCps(x),commissionedWork:runner,
       execute:async({request,auth})=>{const a=request.input.arguments;actions.push(a.action);assert.equal(request.execution_budget.max_elapsed_ms,120000);
         if(a.action==='submit'){assert.equal(a.tab_id,42);assert.match(a.prompt,/Return the integer 42/);}
         const observation=a.action==='ensure_tab'?{tab_id:42,created:true}:a.action==='status'?{stable_composer:true,composer_blank:true,generating:false}:{submitted:true,delivery_state:'ui_click_dispatched_not_model_result'};
         const r=await executeJohnCanonicalChatgptTurn({store:f.rootStore,auth,request,verifyIssuer:f.verifyIssuer,maxElapsedMs:120000,run:async()=>[{type:'john.run.completed',data:{result:{text:JSON.stringify(observation)}}},{type:'john.accounting.settled',data:{observed_steps:1}}]});assert(r.ok,JSON.stringify(r));
       }});
     await actionRuntime.start();
     const handler=createLocalMultiMcpRecoveryHandler({env,runtime,johnActions:actionRuntime});
     const server=createServer(async(req,res)=>{const r=await handler(req);res.writeHead(r.status,{'Content-Type':'application/json'});res.end(JSON.stringify(r.body));});
     server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port+RECOVERY_PATH;
     const cycle=()=>reconcileResidentMultiMcp({result:{ok:true,status:'queue_drained',steps_completed:0},env,fetchImpl:(_url,opts)=>fetch(url,opts)});
     try{
       for(const action of ['ensure_tab','status','submit']){
         const step=await cycle();assert.equal(step.ok,true,JSON.stringify(step));assert.equal(step.multimcp_cps_recovery.john_actions.scheduled,1,JSON.stringify(step));
         await until(()=>f.rootStore.eventByIdempotency('john:browser-turn:jhn-cps-'+action+'-'+id+':terminal'));
       }
       await until(()=>f.rootStore.eventByIdempotency('chatgpt-browser:'+id+':first-dispatch-receipt'));
       assert.deepEqual(actions,['ensure_tab','status','submit']);
       const repeated=await cycle();assert.equal(repeated.multimcp_cps_recovery.john_actions.scheduled,0);assert.deepEqual(actions,['ensure_tab','status','submit']);
       assert.equal(f.rootStore.listTopic(topic).filter(e=>e.payload?.phase==='ui_click_dispatched_not_model_result').length,1);
       assert.equal(f.ledger().snapshot().settled.max_steps,3);
     }finally{server.closeAllConnections();await new Promise(r=>server.close(r));actionRuntime.close();actionRuntime=null;}
   }else append('chatgpt-browser:'+id+':first-dispatch-receipt','cop.continuation-browser-dispatch/v1','ui_click_dispatched_not_model_result');
   const validity={observation_key:'fixture-inox-judgment',correlation_valid:true,schema_valid:true};
   append('fixture:'+id+':accepted','cop.continuation-result/v1','accepted',validity);
   const returned=append('fixture:'+id+':returned','cop.continuation-result/v1','returned',{...validity,candidate_result:{status:'answered',result:{answer:'42',packet_status:'completed'}}});
   append('fixture:'+id+':handled','cop.continuation-dispatch/v1','handler_completed');
   append('fixture:'+id+':wake','cop.continuation-scheduler-wake/v1','pending_scheduler_review',{returned_receipt_ref:returned.idempotency_key});
   await assert.rejects(runtime.acceptCanonicalCpsReturn({taskId,auth,continuation_id:id}),/verified_cps_result_required/);
   const ledger=f.ledger();assert(ledger.settle({reservation_id:c.budget_reservation_id,expected_version:ledger.snapshot().version,idempotency_key:'fixture:'+id+':settlement',usage:{max_steps:1}}).ok);
   const rootAfterJudgment=f.rootStore.replay();
   if(recoveryMode==='startup'){runtime.close();const recovery=await open();assert.equal(recovery.cps_recovery.accepted,1);assert.equal(recovery.cps_recovery.scheduled,1);}
   else if(recoveryMode==='ona-http'||typed){
     const {createServer}=await import('node:http');const {once}=await import('node:events');
     const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');
     const {RECOVERY_PATH,createLocalMultiMcpRecoveryHandler}=await import('./multimcp-resident-recovery-http.mjs');
     const handler=createLocalMultiMcpRecoveryHandler({env,runtime});
     const server=createServer(async(req,res)=>{const r=await handler(req);res.writeHead(r.status,{'Content-Type':'application/json'});res.end(JSON.stringify(r.body));});
     server.listen(0,'127.0.0.1');await once(server,'listening');
     // A real, distinct OS process runs the ONA maintenance call. Only the
     // fixture port is redirected; production transport is pinned to 8791.
     const source=new URL('../ops/ona-chatgpt-cps-reconcile.mjs',import.meta.url).href;
     const localUrl='http://127.0.0.1:'+server.address().port+RECOVERY_PATH;
     const childCode=`import {reconcileResidentMultiMcp} from ${JSON.stringify(source)};
       const report=await reconcileResidentMultiMcp({result:{ok:true,status:'queue_drained',steps_completed:0},env:process.env,fetchImpl:(url,opts)=>{
         if(url!==${JSON.stringify('http://127.0.0.1:8791'+RECOVERY_PATH)})throw Error('wrong production destination');return fetch(${JSON.stringify(localUrl)},opts);}});
       console.log(JSON.stringify({pid:process.pid,report}));`;
     const cycle=async()=>{const {stdout}=await promisify(execFile)(process.execPath,['--input-type=module','-e',childCode],{env:{COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},timeout:12000});const child=JSON.parse(stdout);assert.notEqual(child.pid,process.pid);return child.report;};
     try{
       const recovered=await cycle();assert.equal(recovered.ok,true,JSON.stringify(recovered));assert.equal(recovered.multimcp_cps_recovery.accepted,1);assert.equal(recovered.multimcp_cps_recovery.scheduled,1);
       // Repeat the independent resident call, allowing an in-flight stage.
       const repeated=await cycle();assert.equal(repeated.ok,true,JSON.stringify(repeated));assert.equal(repeated.multimcp_cps_recovery.accepted,0);assert.equal(repeated.multimcp_cps_recovery.scheduled,0);
     }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
   }else assert.equal((await runtime.acceptAssignedCpsReturn({assignment_ref:pending.task_ref,continuation_id:id})).status,'resume_scheduled');
   const task=await until(async()=>{const r=(await rpc('tasks/get',{taskId})).result;if(r?.status==='failed')throw Error(JSON.stringify(r));return r?.status==='completed'?r:null;});
   const output=task.result.structuredContent;assert.equal(output.calls,typed?3:4);
   const first=JSON.parse(output.value.first.stdout),last=JSON.parse(output.value.last.stdout),cache=cacheFor(first);
   for(const [d,b] of last.artifacts)putArtifact(cache,d,b);
   assert.equal(composeGraph(last.output.manifest,last.output.digest,cache).roots[0].value,52);
   assert.equal(local().settled.max_steps,2);assert.equal(local().reserved.max_steps,0);assert.equal(prepared,typed?0:1);assert.equal(aiCalls,0);
   assert.deepEqual(f.rootStore.replay(),rootAfterJudgment);
   assert.equal(localSettlements().length,2);assert.equal(localSettlements()[0].event_id,firstSettlement.event_id);
   assert.notEqual(localSettlements()[1].payload.reservation_id,firstSettlement.payload.reservation_id);
   await runtime.acceptAssignedCpsReturn({assignment_ref:pending.task_ref,continuation_id:id});assert.equal(local().settled.max_steps,2);assert.equal(prepared,typed?0:1);
   assert.equal((await finish()).ok,true);assert.equal(ledger.snapshot().settled.max_steps,durable?6:3);assert.equal(ledger.snapshot().reserved.max_steps,0);assert.equal(ledger.snapshot().available.max_steps,rootSteps-(durable?6:3));
   assert(f.rootStore.auditCommitments().ok);assert(f.packetStore.auditCommitments().ok);
 },{realClock:durable})}finally{actionRuntime?.close();runtime?.close();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('CPS member selects exact commissioned observation natively, sees filtered evidence, and replays without a second effect or inference',async()=>{
 const f=fixture(['host.process.run'],{requestOverride:{purpose:MCP_CGROUP_OBSERVATION_PURPOSE,completion:MCP_CGROUP_OBSERVATION_COMPLETION,first_act:MCP_CGROUP_OBSERVATION_ACT}});
 const counters={max:4,oom:0,oom_kill:0};
 const evidence={active:true,stable:true,current_bytes:8,peak_bytes:10,limit_bytes:20,swap_bytes:0,swap_limit_bytes:4,events:counters,local_events:counters};
 let calls=0,dispatches=0,allow=true;
 const runtime=createTwinCompositeRuntime({store:f.rootStore,resolvePublicContext:async()=>({
   text:'Observe public MCP cgroup counters',source_url:'https://github.com/example/repo/issues/285#issuecomment-1',
   checkpoint_ref:'private-checkpoint',projection_ref:'projection',public_source_ref:'source',provider_freshness:'last_observed_only'}),
   router:{chatCompletions:async q=>{
     calls++;assert(!JSON.stringify(q).includes('private-checkpoint'));assert(!JSON.stringify(q).includes(MCP_CGROUP_OBSERVATION_ACT.command));
     if(q.tools){
       assert.deepEqual(q.tools[0].function.parameters,{type:'object',properties:{},additionalProperties:false});
       return {ok:true,body:{choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{type:'function',function:{name:'cogentia_work_turn',arguments:allow?'{}':'{"command":"unsafe"}'}}]}}]}};
     }
     assert(q.messages[1].content.includes(JSON.stringify(evidence)));
     assert(!JSON.stringify(q).includes('hct_'));
     return {ok:true,body:{choices:[{message:{content:'Observed counters, stable service; resident coverage not proven.'}}]}};
   }}});
 const member='agent:jhn.subagent:worker';
 const runner=createCommissionedHostWorkRunner({...f,primaryStoreId:'sqlite:fixture-local',now:()=>now});
 const resolver=createCanonicalStandingMissionResolver({store:f.rootStore,verifyIssuer:f.verifyIssuer,
   now:()=>now,resolvePacketContext:runner.resolvePacketContext});
 const router=createHostCapabilityRouter({missionAuthorityResolver:resolver,cacheKey:'cps-member-exact-fixture',
   providerFactory:async()=>({start:async()=>{},invoke:async(_cap,args)=>{
     dispatches++;assert.equal(args.command,MCP_CGROUP_OBSERVATION_ACT.command);
     return {ok:true,exit_code:0,stdout:JSON.stringify(evidence),stderr:'private diagnostic',output_truncated:false};
   }})});
 const core=createMcpCore({}, {hostRouter:router});
 try{
   assert(runtime.declare({agent_ref:member,profile_ref:'profile:john-worker',member_of:[],declaration_id:'fixture'}).ok);
   assert(runtime.activate({agent_ref:member,expected_revision:1,operation_id:'ready'}).ok);
   const commissioned=await f.commissioner.commission(f.input);assert(commissioned.ok,JSON.stringify(commissioned));
   const args={agent_ref:member,packet_ref:'packet:'+f.plan.request.work_ref,work_ref:commissioned.packet_ref,
     mission_id:'mission:loop-fixture',prompt:'Resume',resume_local:true,disclosure_class:'public'};
   const run=(a=args)=>runCpsMemberWorkLoop({runtime,args:a,auth:f.input.auth,
     describe:input=>runner.describeExactAct(input),
     describeTool:async ({name})=>core.allTools.find(t=>t.name===name),
     execute:input=>runner.run({...input,args:{...input.args,work_ref:f.plan.request.work_ref},
       invoke:(act,ctx)=>core.invokeCommissionedHost(act,ctx,f.input.auth)})});
   const foreign=await run({...args,packet_ref:'packet:https://github.com/example/repo/issues/999'});
   assert.equal(foreign.error,'cps_member_reviewed_observation_unavailable');assert.equal(calls,0);
   const done=await run();assert.equal(done.ok,true,JSON.stringify(done));
   assert.deepEqual(done.observation,evidence);assert.equal(done.work_complete,false);assert.equal(calls,2);assert.equal(dispatches,1);
   assert.equal(f.ledger().snapshot().settled.max_steps,3);
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   const root=f.rootStore.replay(),local=f.packetStore.replay();
   const replay=await run();assert.equal(replay.ok,true,JSON.stringify(replay));
   assert.equal(replay.proposal_act_id,done.proposal_act_id);assert.equal(replay.feedback_act_id,done.feedback_act_id);
   assert.equal(calls,2);assert.equal(dispatches,1);assert.deepEqual(f.rootStore.replay(),root);assert.deepEqual(f.packetStore.replay(),local);
   const changed=await run({...args,prompt:'Different request'});assert.equal(changed.ok,false);assert.equal(calls,2);assert.equal(dispatches,1);
 }finally{f.close()}
});


test('commissioned Unix work continues across authenticated Step ceiling increases without changing its original allocation or plan',async()=>{
 const f=fixture();try{await withTurns(f,async({a,plan,run,finish,local})=>{
   const initial=await run('before-increase');
   assert.equal(initial.ok,true,JSON.stringify(initial));
   const creation=f.packetStore.listTopic('packet:'+a.packet_ref)[0];
   const before=local(),parentBefore=f.ledger().snapshot();
   for(const maxSteps of [10,20]){
    const p=johnStepBudgetPlan({store:f.rootStore,verifyIssuer:f.verifyIssuer,maxSteps,atTime:now});
    assert.equal(p.ok,true,JSON.stringify(p));
    const check=source=>stepBudgetAmendmentWorkClear({rootStore:source,workStore:f.packetStore,version:p.previous_version});
    assert.equal(check(f.rootStore),true);
    const applied=await f.workflow.applyAuthenticated({session:f.input.session,mandate:p.mandate,
      beforeApply:(_proposal,tx)=>check(tx),
      afterApply:(tx,proposal,result)=>fundConsentedStepExtension(tx,proposal,result,p)});
    assert.equal(applied.ok,true,JSON.stringify(applied));
   }
   assert.equal(resolveMandate(f.rootStore,REF).version,'v3');
   assert.equal(commissionedEffectiveVersion(f.rootStore,REF,plan.intent.mandate_version),'v3');
   assert.deepEqual(local(),before);
   assert.deepEqual(f.ledger().snapshot().reserved,parentBefore.reserved);
   assert.deepEqual(f.ledger().snapshot().settled,parentBefore.settled);
   assert.equal(f.ledger().snapshot().limits.max_steps,20);
   const next=await run('after-increase','pwd');
   assert.equal(next.ok,true,JSON.stringify(next));
   assert.equal(next.turn_receipt.result.trace.verification.cop_spend.mandate_version,'v3');
   assert.equal(next.turn_receipt.result.trace.verification.cop_spend.packet_ref,a.packet_ref);
   assert.deepEqual(f.packetStore.listTopic('packet:'+a.packet_ref)[0],creation);
   assert.equal(local().settled.max_steps,2);
   const replay=await run('after-increase','pwd');assert.equal(replay.duplicate,true);
   assert.equal(local().settled.max_steps,2);
   const final=await finish();assert.equal(final.ok,true,JSON.stringify(final));
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().settled.max_steps,2);
   assert.equal(f.ledger().snapshot().available.max_steps,18);
   assert.equal(f.rootStore.auditCommitments().ok,true);
   assert.equal(f.packetStore.auditCommitments().ok,true);
 })}finally{f.close()}
});
test('commissioned work does not continue through a changed scope or a revoked current mandate',async()=>{
 for(const mode of ['scope','revoked']){
  const f=fixture();try{await withTurns(f,async({a,run,local})=>{
   const initial=await run('before-change');
   assert.equal(initial.ok,true,JSON.stringify(initial));
   const m=resolveMandate(f.rootStore,REF);
   if(mode==='scope'){
    const scope={...m.scope,allowed_actions:['browser.hosted.inspect']};
    const changed=await f.workflow.applyAuthenticated({session:f.input.session,mandate:{
     mandate_ref:REF,principal_ref:m.principal_ref,expected_version:m.version,scope,
     valid_from:m.valid_from,valid_until:m.valid_until,reason:'Synthetic distinct scope amendment'}});
    assert.equal(changed.ok,true,JSON.stringify(changed));
   }else{
    assert.equal(recordMandateControl(f.rootStore,{principal_ref:'principal:jhn',mandate_ref:REF,action:'revoke',reason:'fixture'}).ok,true);
   }
   assert.equal(commissionedEffectiveVersion(f.rootStore,REF,'v1'),null);
   const beforeRoot=f.rootStore.replay(),beforePacket=f.packetStore.replay();
   const denied=await run('after-change','pwd');
   assert.equal(denied.ok,false,JSON.stringify(denied));
   assert.deepEqual(f.rootStore.replay(),beforeRoot);
   assert.deepEqual(f.packetStore.replay(),beforePacket);
   assert.equal(local().settled.max_steps,1);
   assert.equal(f.ledger().snapshot().reserved.max_steps,3);
  })}finally{f.close()}
 }
});


test('Step ceiling work preflight accepts only qualified funded owner commissions at a work boundary',async()=>{
 const f=fixture();try{
   const a=await f.commissioner.commission(f.input);assert.equal(a.ok,true,JSON.stringify(a));
   const topic='packet:'+a.packet_ref,rows=f.packetStore.listTopic(topic),events=f.packetStore.replay();
   const check=(workStore=f.packetStore)=>stepBudgetAmendmentWorkClear({rootStore:f.rootStore,workStore,version:'v1'});
   assert.equal(check(),true);
   const view=(transform=(e)=>e,history=rows,audit=true)=>({
     replay:()=>events.map(transform),
     listTopic:id=>id===topic?history:f.packetStore.listTopic(id),
     auditTopicCommitment:id=>audit?f.packetStore.auditTopicCommitment(id):{ok:false},
   });
   assert.equal(check(view(e=>e,rows,false)),false);
   assert.equal(check(view(e=>e,[...rows,{payload:{phase:'claimed'}}])),false);
   assert.equal(check(view(e=>e.event_id===rows[0].event_id?
     {...e,payload:{...e.payload,toolName:'unqualified'}}:e)),false);
   assert.equal(check(view(e=>e.event_id===rows[0].event_id?
     {...e,payload:{...e.payload,access_context:{...e.payload.access_context,parent_work_ref:'packet:parent'}}}:e)),false);
   assert.equal(check(view(e=>e.event_id===rows[0].event_id?
     {...e,payload:{...e.payload,access_context:{...e.payload.access_context,commissioning_evidence:{
      ...e.payload.access_context.commissioning_evidence,parent_mandate_ref:REF,parent_mandate_version:'v1'}}}}:e)),false);
   assert.deepEqual(f.packetStore.replay(),events);
 }finally{f.close()}
});


test('expired owner commission retires at an idle boundary and returns only unused Steps without executing',async()=>{
 for(const execute of [false,true]){
  const f=fixture();try{await withTurns(f,async({a,run,local,setClock})=>{
   const args={rootStore:f.rootStore,workStore:f.packetStore,packet_ref:a.packet_ref,primaryStoreId:'sqlite:fixture-local'};
   const at=()=>new Date('2026-11-27T13:00:00Z');
   assert.equal(reconcileExpiredOwnerCommission({...args,now:()=>now}).ok,false);
   if(execute)assert.equal((await run('real-act')).ok,true);
   const p=f.rootStore.replay(),w=f.packetStore.replay();
   const preview=reconcileExpiredOwnerCommission({...args,now:at});
   assert.equal(preview.ok,true,JSON.stringify(preview));
   assert.equal(preview.used_steps,execute?1:0);
   assert.equal(preview.returned_steps,execute?2:3);
   assert.deepEqual(f.rootStore.replay(),p);assert.deepEqual(f.packetStore.replay(),w);
   setClock(at());
   const done=reconcileExpiredOwnerCommission({...args,now:at,apply:true});
   assert.equal(done.ok,true,JSON.stringify(done));
   assert.equal(done.applied,true);assert.equal(done.work_complete,false);
   assert.equal(f.packetStore.listTopic('packet:'+a.packet_ref).at(-1).payload.phase,'cancelled');
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().settled.max_steps,execute?1:0);
   assert.equal(local().settled.max_steps,execute?1:0);
   const pp=f.rootStore.replay(),ww=f.packetStore.replay();
   assert.equal(reconcileExpiredOwnerCommission({...args,now:at,apply:true}).duplicate,true);
   assert.deepEqual(f.rootStore.replay(),pp);assert.deepEqual(f.packetStore.replay(),ww);
   assert.equal((await run('never-dispatch')).ok,false);
   assert.equal(f.rootStore.auditCommitments().ok,true);
   assert.equal(f.packetStore.auditCommitments().ok,true);
  })}finally{f.close()}
 }
});


test('ordinary commissioned work continues after an additive authority amendment without acquiring its new means',async()=>{
 const f=fixture();try{await withTurns(f,async({a,plan,run,finish,local,runner})=>{
   const initial=await run('before-addition');assert.equal(initial.ok,true,JSON.stringify(initial));
   const creation=f.packetStore.listTopic('packet:'+a.packet_ref)[0];
   const before=local(),parentBefore=f.ledger().snapshot(),m=resolveMandate(f.rootStore,REF);
   const scope={...m.scope,allowed_actions:[...m.scope.allowed_actions,'browser.navigation.instances']};
   const changed=await f.workflow.applyAuthenticated({session:f.input.session,mandate:{
    mandate_ref:REF,principal_ref:m.principal_ref,expected_version:m.version,scope,
    valid_from:m.valid_from,valid_until:m.valid_until,reason:'Synthetic independent capability addition'}});
   assert.equal(changed.ok,true,JSON.stringify(changed));
   assert.equal(commissionedEffectiveVersion(f.rootStore,REF,plan.intent.mandate_version),'v2');
   assert.deepEqual(local(),before);
   assert.deepEqual(f.ledger().snapshot().reserved,parentBefore.reserved);
   assert.deepEqual(f.packetStore.listTopic('packet:'+a.packet_ref)[0],creation);
   const bad=await runner.run({auth:f.input.auth,semanticSurface:true,args:{
     work_ref:a.packet_ref,capability:'browser.navigation.instances',
     arguments:{target:'node:fracta2',provider:'navigation-gateway',execution_mode:'normal',timeout_ms:1000},
     work_turn:{id:'not-in-original-plan',kind:'act'}},invoke:async()=>{throw Error('must_not_dispatch')}});
   assert.equal(bad.ok,false);assert.deepEqual(local(),before);
   const next=await run('after-addition','pwd');assert.equal(next.ok,true,JSON.stringify(next));
   assert.equal(next.turn_receipt.result.trace.verification.cop_spend.mandate_version,'v2');
   const final=await finish();assert.equal(final.ok,true,JSON.stringify(final));
   assert.equal(f.ledger().snapshot().reserved.max_steps,0);
   assert.equal(f.ledger().snapshot().settled.max_steps,2);
 })}finally{f.close()}
});
test('additive comparison rejects changes of existing rights, conditions, validity or identity',()=>{
 const f=fixture();try{
   const a=resolveMandate(f.rootStore,REF);
   const b={...a,version:'v2',scope:{...a.scope,allowed_actions:[...a.scope.allowed_actions,'browser.navigation.instances']}};
   assert.equal(onlyAllowedActionAdditions(a,b),true);
   for(const changed of [
     {...b,scope:{...b.scope,allowed_actions:['browser.navigation.instances']}},
     {...b,scope:{...b.scope,allowed_actions:[...a.scope.allowed_actions,'*']}},
     {...b,scope:{...b.scope,allowed_actions:[...a.scope.allowed_actions,a.scope.forbidden_actions[0]]}},
     {...b,scope:{...b.scope,forbidden_actions:[]}},
     {...b,scope:{...b.scope,standing_operations:[]}},
     {...b,scope:{...b.scope,budget_ceiling:{max_steps:1}}},
     {...b,valid_until:'2027-01-02T00:00:00Z'},{...b,logical_agent_ref:'agent:other'},
     {...b,status:'suspended'},
   ])assert.equal(onlyAllowedActionAdditions(a,changed),false,JSON.stringify(changed));
 }finally{f.close()}
});

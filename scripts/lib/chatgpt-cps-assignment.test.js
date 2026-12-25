import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,
  proposalHash,publicKeyFingerprint} from './john-root-mandate.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {prepareAssignedChatgptCpsContinuation} from './chatgpt-cps-assignment.js';
import {prepareAssignedBrowserCpsContinuation} from './browser-cps-assignment.js';
import {registeredBrowserCpsRoute,buildAssignedBrowserCpsPrompt} from './browser-cps-result-prompt.js';
import {createCpsDefaultAssignedWorker,createCpsDefaultNextWorker} from './chatgpt-cps-default-worker.js';
import {runChatgptCpsResidentCycle} from '../ops/ona-chatgpt-cps-reconcile.mjs';
import {listAssignedChatgptCpsContinuations,buildAssignedChatgptCpsPrompt} from './chatgpt-cps-assigned-dispatch.js';
import {createCanonicalChatgptMcpLifecycle} from './chatgpt-mcp-lifecycle-cop.mjs';
import {observeContinuationResult} from '../../../inseme/packages/cop-core/src/continuation-result.js';
import {prepareMcpContinuationResult} from '../../../inseme/packages/cop-core/src/mcp-continuation-result.js';
const REF='mandate:jhn:john-root';
function signedStore(capability=true,ownedClose=false){
 const store=createSqliteCopEventStore(':memory:');
 const key=generateKeyPairSync('ed25519');
 const pem=key.publicKey.export({type:'spki',format:'pem'});
 const proposal={kind:ROOT_MANDATE_KIND,mandate_id:REF,version:'v1',
  principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-01-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',
  scope:{allowed_actions:capability?['browser.chatgpt.turn']:['browser.hosted.inspect'],
    forbidden_actions:[...RESERVED_ACTIONS],
    ...(capability?{chatgpt_turn_policy:{origin:'https://chatgpt.com',
      browser_instance_id:'fracta2-hosted',max_consecutive_turns:8,
      require_cop_result_receipt:true,...(ownedClose?{operations:['submit_prompt','close_owned_tab']}: {})}}:{})},
  max_delegation_depth:1,budget_limits:{max_steps:40}};
 const approval={kind:'cogentia.principal-signature/v1',principal_ref:'principal:jhn',
  payload_hash:proposalHash(proposal),key_fingerprint:publicKeyFingerprint(pem),
  signature_base64:sign(null,canonicalProposalBytes(proposal),key.privateKey).toString('base64')};
 const issued=issueVerifiedJohnRoot({store,proposal,approval,
  trustedPublicKeyPem:pem,now:new Date('2026-11-15T12:00:00Z')});
 assert.equal(issued.ok,true,JSON.stringify(issued));
 return store;
}
test('one signed standing mandate produces multiple ordinary assigned packets, no new mandate or scheduler',async()=>{
 const s=signedStore();try{
  const a=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'issue:JeanHuguesRobert/cogentia#330:stage-1',question:'Inspect the next canonical issue'});
  const b=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'issue:JeanHuguesRobert/cogentia#330:stage-2',question:'Summarize the findings'});
  assert.equal(a.ok,true,JSON.stringify(a));assert.equal(a.duplicate,false);
  assert.equal(b.ok,true);assert.notEqual(a.continuation_id,b.continuation_id);
  assert.equal(a.mandate_version,'v1');
  const replay=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'issue:JeanHuguesRobert/cogentia#330:stage-1',question:'Inspect the next canonical issue'});
  assert.equal(replay.ok,true);assert.equal(replay.duplicate,true);
  assert.equal(replay.continuation_id,a.continuation_id);
  const conflict=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'issue:JeanHuguesRobert/cogentia#330:stage-1',question:'Changed task instructions'});
  assert.equal(conflict.error,'task_assignment_conflict');
  const queue=listAssignedChatgptCpsContinuations(s);
  assert.equal(queue.length,2);
  assert.deepEqual(queue.map(x=>x.status),['ready','ready']);
  const first=s.listTopic('continuation:'+a.continuation_id)[0].payload.continuation;
  assert.equal(buildAssignedChatgptCpsPrompt(first).ok,true);
  const snapshot=createEventSourcedExecutionBudgetLedger({store:s,
    budget_id:'budget:'+REF,require_authority_grant:true}).snapshot();
  assert.equal(snapshot.reserved.max_steps,2);
  assert.equal(s.auditCommitments().ok,true);
 }finally{s.close()}
});
test('no signed browser scope or malformed task means no budget, claim or continuation',async()=>{
 const s=signedStore(false);try{
  const denied=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'task:unpermitted',question:'Do a browser action'});
  assert.equal(denied.error,'signed_chatgpt_turn_mandate_required');
  const invalid=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'task:invalid with spaces',question:'Question'});
  assert.equal(invalid.error,'invalid_task_assignment');
  assert.deepEqual(listAssignedChatgptCpsContinuations(s),[]);
 }finally{s.close()}
});

test('default ONA worker requires explicit operator channel review and authenticated John transport',async()=>{
 const s=signedStore();try{
  const base={COGENTIA_CPS_BROWSER_DISPATCH_ENABLED:'1',
    COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS:'chatgpt:browser',
    COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF:'provider:reviewed:fixture',
    COGENTIA_MCP_JHN_TOKEN:'fixture-opaque-token',
    COGENTIA_CPS_BROWSER_TAB_ID:'47'};
  const issuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:REF});
  assert.equal(createCpsDefaultAssignedWorker({store:s,env:{},verifyIssuer:issuer}),null);
  assert.equal(createCpsDefaultAssignedWorker({store:s,env:{...base,
    COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS:''},verifyIssuer:issuer}),null);
  assert.equal(createCpsDefaultAssignedWorker({store:s,env:{...base,
    COGENTIA_MCP_JHN_TOKEN:''},verifyIssuer:issuer}),null);
  const worker=createCpsDefaultAssignedWorker({store:s,env:base,
    verifyIssuer:issuer,fetchImpl:async()=>{throw Error('no real traffic in fixture')}});
  assert.ok(worker);
  const grant=await worker.admit();
  assert.equal(grant.granted,true,JSON.stringify(grant));
  assert.equal(grant.provider_permitted,true);
  assert.equal(grant.provider_permission_receipt_ref,base.COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF);
  const wrongIssuer=createCpsDefaultAssignedWorker({store:s,env:base,
    verifyIssuer:()=>({verified:false}),fetchImpl:async()=>{throw Error('no traffic')}});
  assert.equal((await wrongIssuer.admit()).granted,false);
 }finally{s.close()}
});
test('agent-proposed next question becomes another bounded reserved child, no second LLM judge',async()=>{
 const s=signedStore();try{
  const parent=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'goal:autonomous-chain:1',question:'First cognitive step'});
  assert.equal(parent.ok,true);
  let submitted=0;
  const assignedWorker={
    admit:async()=>({granted:true,provider_permitted:true,budget_admitted:true,
      authorization_ref:'mandate:jhn:john-root@v1',
      provider_permission_receipt_ref:'provider:fixture',budget_authorization_ref:'budget:fixture'}),
    dispatch:async({continuation_id})=>{submitted++;return {ok:true,submitted:true,
      continuation_id,execution_receipt_ref:'john:fixture:'+continuation_id}},
  };
  const next=createCpsDefaultNextWorker({store:s,assignedWorker});
  const action={continuation_id:parent.continuation_id,
    action_id:'inspect-following-source',next_question:'Inspect the next canonical source'};
  assert.equal((await next.admit(action)).granted,true);
  const child=await next.dispatch(action);
  assert.equal(child.ok,true,JSON.stringify(child));
  assert.notEqual(child.child_continuation_id,parent.continuation_id);
  assert.equal(submitted,1);
  const childEntry=s.listTopic('continuation:'+child.child_continuation_id)
    .find(e=>e.payload?.profile==='cop/continuation').payload.continuation;
  assert.equal(childEntry.state.hop_count,1);
  assert.equal(childEntry.state.question,action.next_question);
  assert.equal(listAssignedChatgptCpsContinuations(s).some(x=>x.continuation_id===child.child_continuation_id),false);
  const replay=await next.dispatch(action);
  assert.equal(replay.ok,false);
  assert.equal(submitted,1);
 }finally{s.close()}
});

test('three CPS cognitive turns chain through the SAME resident ONA cycle, then stop',async()=>{
 const s=signedStore();try{
  const first=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'goal:chain-three:root',question:'Inspect the first source'});
  assert.equal(first.ok,true);
  let sends=0;
  const worker={admit:async()=>({granted:true,provider_permitted:true,budget_admitted:true,
    authorization_ref:'mandate:jhn:john-root@v1',
    provider_permission_receipt_ref:'provider:fixture',budget_authorization_ref:'budget:fixture'}),
    dispatch:async({continuation_id})=>{sends++;return {ok:true,submitted:true,
      continuation_id,execution_receipt_ref:'john:fixture:'+continuation_id}}};
  const next=createCpsDefaultNextWorker({store:s,assignedWorker:worker});
  const inputs={store:s,env:{COGENTIA_CPS_BROWSER_DISPATCH_ENABLED:'1'},
    reconcile:async()=>({ok:true,status:'queue_drained',steps_completed:0,
      pending_count:0,needs_reconciliation:0}),assignedWorker:worker,nextWorker:next};
  const a=await runChatgptCpsResidentCycle(inputs);
  assert.equal(a.ok,true,JSON.stringify(a));assert.equal(sends,1);
  const add=(topic,key,payload)=>assert.equal(s.append({topic_id:topic,event_type:'cop.event/v1',
    actor_id:'cop:fixture',subject_ref:topic,idempotency_key:key,
    visibility:'restricted',epistemic_status:'observed',payload}).ok,true);
  function correlatedNext(id,action,question){
    const topic='continuation:'+id;
    add(topic,'return:'+id,{profile:'cop.continuation-result/v1',
      continuation_id:id,phase:'returned'});
    add(topic,'wake:'+id,{profile:'cop.continuation-scheduler-wake/v1',
      continuation_id:id,returned_receipt_ref:'return:'+id});
    add(topic,'chatgpt-browser:'+id+':dispatch-attempt',{
      profile:'cop.continuation-dispatch/v1',phase:'intent_committed',continuation_id:id});
    add(topic,'chatgpt-browser:'+id+':dispatch-result',{
      profile:'cop.continuation-dispatch/v1',phase:'handler_completed',
      continuation_id:id,parent_packet_status:'open',next_turn_dispatched:false,
      next_action_admitted:false,next_action_candidate:action,
      next_action_question_candidate:question});
  }
  correlatedNext(first.continuation_id,'inspect-second','Inspect the second source');
  const b=await runChatgptCpsResidentCycle(inputs);
  assert.equal(b.ok,true,JSON.stringify(b));assert.equal(sends,2);
  const second=s.replay().find(e=>e.payload?.profile==='cop/continuation'&&
    e.payload.continuation.state?.hop_count===1).payload.continuation;
  correlatedNext(second.continuation_id,'inspect-third','Inspect the third source');
  const c=await runChatgptCpsResidentCycle(inputs);
  assert.equal(c.ok,true,JSON.stringify(c));assert.equal(sends,3);
  const third=s.replay().find(e=>e.payload?.profile==='cop/continuation'&&
    e.payload.continuation.state?.hop_count===2).payload.continuation;
  assert.equal(third.state.question,'Inspect the third source');
  const idle=await runChatgptCpsResidentCycle(inputs);
  assert.equal(idle.ok,true);
  assert.equal(sends,3);
  assert.equal(s.auditCommitments().ok,true);
 }finally{s.close()}
});

test('the current signed max-consecutive-turns boundary cannot be enlarged by the child agent',async()=>{
 const s=signedStore();try{
  const denied=await prepareAssignedChatgptCpsContinuation({store:s,
    task_ref:'goal:too-many-hops',question:'Cannot exceed provider scope',hop_count:8});
  assert.equal(denied.error,'signed_chatgpt_turn_hop_limit');
  assert.deepEqual(listAssignedChatgptCpsContinuations(s),[]);
 }finally{s.close()}
});

test('canonical FIFO binding uses signed ledger, real COP schemas and sole dispatcher',async()=>{
 const store=signedStore(true,true);
 try{
  const actions=[];
  const requestId='local_'+'a'.repeat(32);
  const browserInstanceId='fracta2-hosted';
  const env={COGENTIA_CPS_BROWSER_DISPATCH_ENABLED:'1',
    COGENTIA_CPS_BROWSER_DISPATCH_PERMITTED_CHANNELS:'chatgpt:browser',
    COGENTIA_CPS_BROWSER_PROVIDER_PERMISSION_REF:'fixture:channel',
    COGENTIA_MCP_JHN_TOKEN:'fixture:john'};
  const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:REF});
  assert.throws(()=>createCanonicalChatgptMcpLifecycle({browserInstanceId,store,verifyIssuer,env:{}}),
    /admission_unavailable/);
  const lifecycle=createCanonicalChatgptMcpLifecycle({browserInstanceId,store,verifyIssuer,
    env,fetchImpl:async(_url,{body})=>{
      const req=JSON.parse(body).params.arguments.request;
      const args=req.input.arguments;
      actions.push(args.action);
      let obs={tab_id:52};
      if(args.action==='ensure_tab'){assert.equal(args.fresh_only,true);Object.assign(obs,{created:true,reused:false,ownership_ref:'owned-tab:11111111-2222-4333-a444-555555555555'});}
      if(args.action==='status')Object.assign(obs,{stable_composer:true,composer_blank:true,generating:false});
      if(args.action==='submit'){
        assert.ok(args.prompt.endsWith('fixture question'));
        const submission=JSON.parse(args.prompt.split('\n').find(s=>s.startsWith('{')));
        const id=submission.continuation_id;
        const row=store.listTopic('continuation:'+id)[0];
        const c=row.payload.continuation;
        assert.equal(c.state.request_ref,requestId);
        assert.equal(c.state.dispatch_mode,'magistral:mcp-fifo/v1');
        assert.equal(listAssignedChatgptCpsContinuations(store).length,0);
        submission.step_result.result.answer='fixture result';
        const control={authenticated_actor:'agent:jhn',existing_submission:null,continuation:c,
          channel_permitted:true,mandate_valid:true,budget_admitted:true,claim_valid:true};
        const source=prepareMcpContinuationResult(submission,control);
        assert.equal(source.ok,true,JSON.stringify(source));
        const recognized=observeContinuationResult(source.event,{continuations:{[id]:c}});
        assert.equal(recognized.progresses,true);
        for(const e of [source.event,...recognized.proposed_events])assert.equal(store.append(e).ok,true);
        Object.assign(obs,{submitted:true,delivery_state:'ui_click_dispatched_not_model_result'});
      }
      if(args.action==='close_owned_tab'){
        assert.equal(args.ownership_ref,'owned-tab:11111111-2222-4333-a444-555555555555');
        obs.closed=true;
      }
      return {ok:true,json:async()=>({result:{structuredContent:{ok:true,
        data:{ok:true,text:JSON.stringify(obs),canonical_accounting:{settled_steps:1,receipt_ref:'cop:event:fixture'}}}}})};
    }});
  const signal=new AbortController().signal;
  let owned;
  const r=await lifecycle.runTurn('fixture question',{requestId,browserInstanceId,signal,onTab:t=>{owned=t;}});
  assert.equal(r.answer,'fixture result');
  assert.equal(r.tab,owned);
  assert.deepEqual(actions,['ensure_tab','status','submit']);
  assert.deepEqual(await lifecycle.closeTab(owned,{requestId,signal,reason:'answered'}),
    {closedTabId:52,receiptRef:'cop:event:fixture'});
  assert.deepEqual(actions,['ensure_tab','status','submit','close_owned_tab']);
 }finally{store.close();}
});

test('unregistered browser providers cannot inherit ChatGPT authority or reserve budget',async()=>{
 const store=signedStore();
 try{
  const before=store.replay().length;
  for(const provider of ['claude','mistral','unknown',null,undefined]){
   assert.equal(registeredBrowserCpsRoute(provider),null);
   const result=await prepareAssignedBrowserCpsContinuation({store,provider,
     task_ref:'review:fixture:'+provider,question:'Independent audit'});
   assert.deepEqual(result,{ok:false,error:'browser_cps_provider_not_registered'});
  }
  assert.equal(store.replay().length,before);
  assert.equal(listAssignedChatgptCpsContinuations(store).length,0);
 }finally{store.close()}
});
test('generic assignment retains the exact ChatGPT compatibility identity and return binding',async()=>{
 const store=signedStore();
 try{
  const task_ref='review:fixture:chatgpt',question='Review this version';
  const a=await prepareAssignedBrowserCpsContinuation({store,provider:'chatgpt',task_ref,question});
  assert.equal(a.ok,true);
  const old=await prepareAssignedChatgptCpsContinuation({store,task_ref,question});
  assert.equal(old.duplicate,true);
  assert.equal(old.continuation_id,a.continuation_id);
  const c=store.listTopic('continuation:'+a.continuation_id)[0].payload.continuation;
  const binding=c.state.magistral_binding;
  assert.equal(binding.schema,'magistral.execution-binding/v1');
  assert.equal(binding.intelligence_ref,'assistant:chatgpt');
  assert.equal(binding.delivery_mode,'automatic');assert.equal(binding.result_timing,'deferred');
  assert.equal(binding.requirement_ref,task_ref);assert.equal(binding.packet_claim_ref,c.claim.claim_id);
  assert.equal(binding.claim_epoch,c.claim.epoch);assert.equal(binding.mandate_ref,undefined);
  const recipe=buildAssignedBrowserCpsPrompt(c,registeredBrowserCpsRoute('chatgpt'));
  assert.deepEqual(recipe,buildAssignedChatgptCpsPrompt(c));
  const args=JSON.parse(recipe.prompt.split('\n').find(line=>line.startsWith('{')));
  assert.equal(args.idempotency_key,'chatgpt-browser:'+a.continuation_id+':final');
  assert.equal(args.execution_binding_ref,c.execution_binding_ref);
  assert.equal(buildAssignedBrowserCpsPrompt({...c,provider:'mistral'},registeredBrowserCpsRoute('chatgpt')).ok,false);
  assert.equal(buildAssignedBrowserCpsPrompt(c,null).ok,false);
 }finally{store.close()}
});


test('Magistral resolves the actual native and conversational offer on one common catalog',async()=>{
 const {createCapabilityCatalog}=await import('../../../inseme/packages/magistral/src/capabilities.js');
 const {CF_FREE_CHAT_NODE,cloudflareFreeJudgmentOffer}=await import('../../../inseme/packages/magistral/src/cloudflare-free-chat.js');
 const browser=registeredBrowserCpsRoute('chatgpt').offer;
 const native=cloudflareFreeJudgmentOffer(CF_FREE_CHAT_NODE,'host:fracta2');
 const catalog=createCapabilityCatalog({offers:[native,browser]});
 const resolve=constraints=>catalog.resolve({capability:'judgment',...constraints}).map(o=>o.id);
 assert.deepEqual(resolve({result_timing:'synchronous'}),[native.id]);
 assert.deepEqual(resolve({result_timing:'deferred'}),[browser.id]);
 assert.deepEqual(resolve({intelligence_ref:browser.intelligence_ref}),[browser.id]);
 assert.deepEqual(resolve({delivery_mode:'manual'}),[]); // not yet an implemented delivery route
 assert.deepEqual(resolve({execution_surface:'http',provider_ref:browser.provider_ref}),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {executeJohnCanonicalChatgptTurn,inspectJohnCanonicalChatgptTurnReceipt} from './john-cop-chatgpt-turn-execution.js';
import {buildCpsJohnBrowserRequest} from './chatgpt-cps-john-dispatch.js';
const ref='mandate:jhn:john-root';
function fixture(granted=false,path=':memory:',ownedClose=false){
 const store=createSqliteCopEventStore(path);
 recordMandateDeclaration(store,{mandate_id:ref,version:'v2',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:granted?['browser.chatgpt.turn']:['browser.hosted.inspect'],forbidden_actions:['gmail.send'],
     budget_ceiling:{max_steps:20},
     ...(granted?{chatgpt_turn_policy:{origin:'https://chatgpt.com',
       browser_instance_id:'fracta2-hosted',operations:['submit_prompt','observe_result',...(ownedClose?['close_owned_tab']:[])],require_cop_result_receipt:true}}:{})}});
 recordExecutionBudgetGrant(store,{budget_id:'budget:'+ref,mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:20}});
 return store;
}
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
  {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn',
    'cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
const request={version:'john.request.v1',request_id:'jhn-test-chatgpt-1',
  capability:'browser.chatgpt.turn',exposure:'bounded',
  execution_budget:{max_steps:3,max_tool_calls:1,max_external_effects:0,max_internal_effects:1,max_subagents:0,max_elapsed_ms:8000},
  handler:{kind:'governed_reasoner',allowed_capabilities:['browser.chatgpt.turn']},
  input:{arguments:{action:'submit',tab_id:42,prompt:'Hello'}},
};
const verifier=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref});
const events=[
 {type:'john.run.completed',data:{result:{text:'{"submitted":true}'}}},
 {type:'john.accounting.settled',data:{observed_steps:2,internal_effects:1}},
];
test('without a signed policy no execution, no reservation',async()=>{
 const store=fixture();
 try{
  let runs=0;
  const r=await executeJohnCanonicalChatgptTurn({store,auth,request,
    verifyIssuer:verifier,run:async()=>{runs++;return events}});
  assert.equal(r.ok,false);
  assert.equal(runs,0);
  assert.equal(createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ref,require_authority_grant:true}).snapshot().available.max_steps,20);
 }finally{store.close()}
});
test('signed scope plus independent issuer and reserve -> one action; duplicate does not replay',async()=>{
 const store=fixture(true);
 try{
  let runs=0;const go=()=>executeJohnCanonicalChatgptTurn({store,auth,request,
    verifyIssuer:verifier,run:async()=>{runs++;return events}});
  const r=await go();
  assert.equal(r.ok,true,JSON.stringify(r));
  assert.equal(r.settled_steps,2);
  assert.equal(runs,1);
  assert.equal((await go()).ok,false);
  assert.equal(runs,1);
  assert.equal(createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ref,require_authority_grant:true}).snapshot().settled.max_steps,2);
 }finally{store.close()}
});

test('real John governed harness invokes the fixed browser recipe and settles COP',async()=>{
 const {runJohnRequest}=await import('./john-run.js');
 const {createChatgptTurnCapability}=await import('./browser-chatgpt-turn.js');
 const store=fixture(true);
 let remoteCalls=0;
 const gatewaySession=()=>({
   async withTabLease(browserId,tab,operation){assert.equal(browserId,'fracta2-hosted');assert.equal(tab,42);return operation(this)},
   async call(method,params){
     remoteCalls++;
     if(method==='tabs.list')return {tabs:[{id:42,url:'https://chatgpt.com/',title:'ChatGPT'}]};
     if(method==='page.insertText')return {insertedLength:params.text.length,tab:{id:42}};
     if(method==='page.evaluate')return {value:{ok:true,composer_found:true,click_dispatched:true}};
     throw Error('unsupported');
   },
   close(){},
 });
 const capability=createChatgptTurnCapability({sessionFactory:gatewaySession});
 const req={...request,request_id:'jhn-test-chatgpt-real-harness',
   principal:{id:'principal:jhn'},mandate:{id:'mandate:chatgpt-corpus-coding',version:'1'},
   budget:{id:'budget:'+ref},input:{prompt:'Cogentia cognitive packet: report a verified result',arguments:{...request.input.arguments,prompt:'Cogentia cognitive packet: report a verified result'}},
   handler:{id:'governed.step_reasoner',kind:'governed_reasoner',
     allowed_capabilities:['browser.chatgpt.turn']}};
 try{
   const done=await executeJohnCanonicalChatgptTurn({store,auth,request:req,
     verifyIssuer:verifier,run:()=>runJohnRequest(req,{
       capabilities:[capability],allowedCapabilities:[capability.name],
       maxInternalEffects:1,requiredEvents:false,
       reasoner:{nextStep:async state=>{
         const observed=state.observations.find(x=>x.type==='capability_result'&&x.capability===capability.name);
         return observed
           ? {kind:'answer',answer:JSON.stringify(observed.value??{})}
           : {kind:'capability_call',capability:capability.name,input:req.input.arguments};
       }},
     })});
   assert.equal(done.ok,true,JSON.stringify(done));
   assert.ok(remoteCalls>=4,'actually dispatched browser RPC sequence despite Cogentia keyword triggering required event classification by default');
   assert.equal(done.events.some(e=>JSON.stringify(e).includes('required_event_handler_missing')),false);
   const ended=done.events.find(e=>e.type==='john.run.completed');
   assert.ok(ended,'complete handler turn with two steps');
   assert.equal(done.events.find(e=>e.type==='john.accounting.settled').data.internal_effects,1);
 }finally{store.close();}
});


test('terminal browser failure exposes only a sanitized reason from John receipt',async()=>{
 const store=fixture(true);
 try{
   const fail={...request,request_id:'jhn-test-diagnostic-failed'};
   const result=await executeJohnCanonicalChatgptTurn({store,auth,request:fail,
     verifyIssuer:verifier,run:async()=>[
       {type:'john.accounting.settled',data:{observed_steps:2}},
       {type:'john.run.failed',data:{data:{code:'harness_stopped',
         handler_error:{code:'send_button_not_ready'}}}},
     ]});
   assert.equal(result.error,'chatgpt_turn_failed');
   assert.equal(result.failure_code,'send_button_not_ready');
   assert.equal(result.executed,true);
 }finally{store.close()}
});


test('JSON-RPC diagnostic codes survive John receipt projection without error messages',async()=>{
 for(const code of ['-32020','-32023','-32024','-32601','-32602','-32700','-99999','-32020 secret']){
  const store=fixture(true);
  try{
   const result=await executeJohnCanonicalChatgptTurn({store,auth,request,
    verifyIssuer:verifier,run:async()=>[
     {type:'john.accounting.settled',data:{observed_steps:2}},
     {type:'john.run.failed',data:{data:{handler_error:{code,message:'private detail'}}}},
    ]});
   assert.equal(result.error,'chatgpt_turn_failed');
   assert.equal(result.failure_code,/^(-32[0-6][0-9]{2}|-32700)$/.test(code)?code:undefined);
  }finally{store.close()}
 }
});

test('terminal receipt survives lost response and reopening, without executing or accounting twice',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'john-browser-receipt-')),path=join(dir,'root.sqlite');let store=fixture(true,path),runs=0;
 const req={...request,request_id:'lost-reply-ensure-tab',input:{arguments:{action:'ensure_tab'}}};
 const result=[{type:'john.run.completed',data:{result:{text:JSON.stringify({tab_id:42,created:true,reused:false,editor_ready_observed:true,url:'private-url',last_answer:'private-output'})}}},{type:'john.accounting.settled',data:{observed_steps:2}}];
 try{
  // Deliberately discard the response as a disconnected HTTP caller would.
  await executeJohnCanonicalChatgptTurn({store,auth,request:req,verifyIssuer:verifier,run:async()=>{runs++;return result;}});
  store.close();store=createSqliteCopEventStore(path);
  const r=inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:req});assert.equal(r.verified,true,JSON.stringify(r));assert.equal(r.status,'completed');assert.deepEqual(r.observation,{tab_id:42,created:true,reused:false,editor_ready_observed:true});assert.equal(r.settled_steps,2);
  assert.equal(inspectJohnCanonicalChatgptTurnReceipt({store,auth:{...auth},request:req}).ok,false,'copied authority is not authenticated');
  assert.equal(inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:{...req,input:{arguments:{action:'ensure_tab'},prompt:'different'}}}).ok,false);
  const before=store.replay();const duplicate=await executeJohnCanonicalChatgptTurn({store,auth,request:req,verifyIssuer:verifier,run:async()=>{runs++;return result;}});assert.equal(duplicate.ok,false);assert.equal(runs,1);assert.deepEqual(store.replay(),before);assert.equal(inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:req}).receipt_ref,r.receipt_ref);assert(store.auditCommitments().ok);
  assert(!JSON.stringify(store.replay()).includes('private-output'));assert(!JSON.stringify(store.replay()).includes('private-url'));
 }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});

test('receipt and budget settlement are atomic; missing receipt cannot become retry permission',async()=>{
 const store=fixture(true);let runs=0;
 try{
  const req={...request,request_id:'receipt-commit-failure'};const proxy={...store,transaction:fn=>store.transaction(tx=>fn({...tx,append:e=>{
   if(e.payload?.profile==='cop.john-browser-turn-terminal/v1')return {ok:false,error:'fixture_terminal_append_failure'};
   return tx.append(e);
  }}))};
  const result=await executeJohnCanonicalChatgptTurn({store:proxy,auth,request:req,verifyIssuer:verifier,run:async()=>{runs++;return events;}});
  assert.equal(result.error,'chatgpt_settlement_unconfirmed');assert.equal(result.executed,true);
  const budget=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ref,require_authority_grant:true}).snapshot();assert.equal(budget.reserved.max_steps,3);assert.equal(budget.settled.max_steps,0);
  assert.equal(inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:req}).status,'receipt_not_available');assert.equal((await executeJohnCanonicalChatgptTurn({store,auth,request:req,verifyIssuer:verifier,run:async()=>{runs++;return events;}})).ok,false);assert.equal(runs,1);assert(store.auditCommitments().ok);
 }finally{store.close()}
});

test('durable failure and unconfirmed states are distinct; an observe result body is not retained',async()=>{
 const store=fixture(true);try{
  const go=async(req,run)=>{await executeJohnCanonicalChatgptTurn({store,auth,request:req,verifyIssuer:verifier,run});return inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:req});};
  const failed=await go({...request,request_id:'failed-stage'},async()=>[{type:'john.accounting.settled',data:{observed_steps:1}},{type:'john.run.failed',data:{data:{handler_error:{code:'composer_missing',message:'private-failure-detail'}}}}]);assert.equal(failed.status,'failed');assert.equal(failed.failure_code,'composer_missing');assert.equal(failed.observation,null);
  const unknown=await go({...request,request_id:'unknown-stage'},async()=>{throw Error('private-error');});assert.equal(unknown.status,'unconfirmed');assert.equal(unknown.observation,null);
  const observed=await go({...request,request_id:'observe-stage',input:{arguments:{action:'observe',tab_id:42}}},async()=>[{type:'john.accounting.settled',data:{observed_steps:1}},{type:'john.run.completed',data:{result:{text:'{"last_answer":"private-observation"}'}}}]);assert.equal(observed.status,'completed');assert.equal(observed.observation,null);
  const journal=JSON.stringify(store.replay());for(const secret of ['private-failure-detail','private-error','private-observation'])assert(!journal.includes(secret));assert(store.auditCommitments().ok);
 }finally{store.close()}
});

test('owned close requires a distinct signed operation and the exact durable creation proof',async()=>{
 const c='ctn_chatgpt_browser_'+'f'.repeat(32);
 const ref='owned-tab:11111111-2222-4333-a444-555555555555';
 const create=buildCpsJohnBrowserRequest('ensure_tab',c,{action:'ensure_tab',fresh_only:true});
 const args={action:'close_owned_tab',tab_id:42,expected_continuation_id:c,ownership_ref:ref};
 const close=args=>buildCpsJohnBrowserRequest('close_owned_tab',c,args);
 const ack=obs=>[
   {type:'john.run.completed',data:{result:{text:JSON.stringify(obs)}}},
   {type:'john.accounting.settled',data:{observed_steps:2,internal_effects:1}},
 ];
 for(const permitted of [false,true]){
   const store=fixture(true,':memory:',permitted);
   let closes=0;
   const run=(request,fn)=>executeJohnCanonicalChatgptTurn({store,auth,request,verifyIssuer:verifier,run:fn});
   const remove=async()=>{closes++;return ack({tab_id:42,closed:true});};
   try{
     assert.equal((await run(close(args),remove)).executed,false);
     assert.equal((await run(create,()=>ack({created:true,reused:false,tab_id:42,ownership_ref:ref}))).ok,true);
     assert.equal((await run(close({...args,tab_id:43}),remove)).executed,false);
     assert.equal((await run(close({...args,ownership_ref:'owned-tab:22222222-2222-4333-a444-555555555555'}),remove)).executed,false);
     const verified=await run(close(args),remove);
     assert.equal(verified.ok,permitted,JSON.stringify(verified));
     assert.equal((await run(close(args),remove)).ok,false);
     assert.equal(closes,permitted?1:0);
     if(permitted){
       assert.match(verified.receipt_ref,/^cop:event:/);
       assert.equal(inspectJohnCanonicalChatgptTurnReceipt({store,auth,request:close(args)}).observation.closed,true);
     }
   }finally{store.close();}
 }
});

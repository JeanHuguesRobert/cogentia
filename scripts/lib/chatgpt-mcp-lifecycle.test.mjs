import test from 'node:test';
import assert from 'node:assert/strict';
import {createChatgptMcpLifecycle,projectChatgptMcpReturn} from './chatgpt-mcp-lifecycle.mjs';
import {createGovernedJohnBrowserAction} from './chatgpt-cps-john-dispatch.js';
const browserInstanceId='fracta2-hosted';
const requestId='local_'+'a'.repeat(32);
const continuationId='ctn_chatgpt_browser_'+'b'.repeat(32);
const p={continuationId,attemptId:'a1',bindingRef:'binding:'+continuationId,
 prompt:'Request '+continuationId,duplicate:false};
const topic='continuation:'+continuationId;
const step={protocol:'cogentia.step_result/v1',continuation_id:continuationId,
 status:'answered',result:{answer:'test MCP answer'}};
const source=()=>({topic:{id:topic},idempotency_key:'mcp-result:source',meta:{transport:'mcp'},
 payload:{surface:'mcp',attempt_id:'a1',execution_binding_ref:p.bindingRef,candidate_result:structuredClone(step)}});
const returned=()=>({topic:{id:topic},actor_ref:'cop:continuation-result-recognizer',
 event_id:'cop-result',parent_event_ids:['mcp-result:source'],
 payload:{profile:'cop.continuation-result/v1',phase:'returned',continuation_id:continuationId,
 correlation_valid:true,schema_valid:true,candidate_result:structuredClone(step)}});
function setup({admitted=true,reused=false,events=()=>[source(),returned()],closeReceipt=true,controller=new AbortController()}={}){
 const calls=[];
 let tab;
 const lifecycle=createChatgptMcpLifecycle({browserInstanceId,pollMs:10,
  admit:async()=>admitted?{granted:true,permissionRef:'fixture:channel',mandateRef:'fixture:mandate',budgetRef:'fixture:budget'}:{granted:false},
  prepare:async x=>{calls.push('prepare');assert.equal(x.question,'question');return p;},
  invoke:async(action,id,args,_try,{signal})=>{
   assert.equal(id,continuationId);assert.equal(signal,controller.signal);
   calls.push(action);
   if(action==='ensure_tab'){assert.deepEqual(args,{action,fresh_only:true});
    return {ok:true,request_id:'fixture:create',observation:{created:!reused,reused,tab_id:29,ownership_ref:'owned-tab:11111111-2222-4333-a444-555555555555'}};}
   assert.equal(tab?.tabId,29);assert.equal(args.tab_id,29);
   return {ok:true,request_id:'fixture:'+action,observation:action==='status'?
    {tab_id:29,stable_composer:true,composer_blank:true,generating:false}:
    {tab_id:29,submitted:true,delivery_state:'ui_click_dispatched_not_model_result'}};
  },
  readTopic:async t=>{assert.equal(t,topic);calls.push('read');return events();},
  closeOwnedTab:async({ownership,reason})=>{
   calls.push('close:'+reason);
   assert.equal(ownership.creationRef,'fixture:create');assert.equal(ownership.continuationId,continuationId);
   assert.equal(ownership.tab.tabId,29);
   return closeReceipt?{closedTabId:29,receiptRef:'fixture:close'}:{closedTabId:29};
  },
 });
 return {calls,controller,lifecycle,get tab(){return tab;},
  run:()=>lifecycle.runTurn('question',{requestId,browserInstanceId,signal:controller.signal,onTab:t=>{tab=t;calls.push('bind');}}),
  close:(target=tab,options={})=>lifecycle.closeTab(target,{requestId,signal:new AbortController().signal,reason:'answered',...options})};
}
test('correlated native MCP return, one send, exact owned close and independent receipts',async()=>{
 const f=setup(), r=await f.run();
 assert.equal(r.receiptRef,'cop-result');assert.equal(r.answer,'test MCP answer');
 assert.equal(f.tab.creationRef,'fixture:create');
 await assert.rejects(f.close({...f.tab,tabId:30}),/not_owned/);
 await assert.rejects(f.close({...f.tab,creationRef:'fixture:wrong-tab'}),/not_owned/);
 assert.deepEqual(await f.close(),{closedTabId:29,receiptRef:'fixture:close'});
 await assert.rejects(f.close(),/not_owned/);
 assert.deepEqual(f.calls,['prepare','ensure_tab','bind','status','submit','read','close:answered']);
});
test('MCP provenance requires exact topic, attempt, binding, validation, source and answer',()=>{
 assert.equal(projectChatgptMcpReturn([source()],p),null);
 for(const mutate of [
  ([s])=>s.topic.id='continuation:other',([s])=>s.payload.surface='browser',
  ([s])=>s.payload.attempt_id='a2',([s])=>s.payload.execution_binding_ref='binding:wrong',
  ([s])=>s.payload.candidate_result.result.answer='wrong',
  ([,r])=>r.parent_event_ids=['wrong'],([,r])=>r.payload.correlation_valid=false,
  ([,r])=>r.payload.schema_valid=false, rows=>rows.push(returned()),
 ]){
  const events=[source(),returned()];mutate(events);
  assert.throws(()=>projectChatgptMcpReturn(events,p),/mcp_return_/);
 }
});
test('missing permission stops all work; unexpected reuse never grants close authority',async()=>{
 const disabled=setup({admitted:false});
 await assert.rejects(disabled.run(),/admission_denied/);
 assert.deepEqual(disabled.calls,[]);
 const reused=setup({reused:true});
 await assert.rejects(reused.run(),/new_tab_required/);
 await assert.rejects(reused.close({tabId:29,browserInstanceId,expectedUrl:'https://chatgpt.com/'}),/not_owned/);
 assert.deepEqual(reused.calls,['prepare','ensure_tab']);
});
test('timeout stops polling; cleanup uses independent signal and requires receipt',async()=>{
 const controller=new AbortController();
 const fixture=setup({controller,events:()=>{controller.abort();return [];},closeReceipt:false});
 await assert.rejects(fixture.run(),{name:'AbortError'});
 await assert.rejects(fixture.close(fixture.tab,{reason:'timed_out'}),/close_unverified/);
 await assert.rejects(fixture.close(fixture.tab,{reason:'timed_out'}),/not_owned/);
 assert.equal(fixture.calls.filter(s=>s==='close:timed_out').length,1);
 assert.equal(fixture.calls.filter(s=>s==='submit').length,1);
});
test('an aborted governed action never starts a fetch',async()=>{
 let invoked=false;
 const invoke=createGovernedJohnBrowserAction({token:'fixture',fetchImpl:async()=>{invoked=true;}});
 const result=await invoke('status',continuationId,{action:'status',tab_id:29},0,
   {signal:AbortSignal.abort()});
 assert.equal(result.error,'john_transport_aborted');assert.equal(invoked,false);
});

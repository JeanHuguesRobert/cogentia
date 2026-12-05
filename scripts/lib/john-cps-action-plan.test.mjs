import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {prepareAssignedChatgptCpsContinuation} from './chatgpt-cps-assignment.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {executeJohnCanonicalChatgptTurn} from './john-cop-chatgpt-turn-execution.js';
import {inspectCpsActionPlan,CPS_TASK_TRANSPORT} from './john-cps-action-plan.mjs';
import {buildAssignedChatgptCpsPrompt} from './chatgpt-cps-assigned-dispatch.js';
const REF='mandate:jhn:john-root',BUDGET='budget:'+REF;
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'}, {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:REF});
async function fixture({transport=CPS_TASK_TRANSPORT,tab=null}={}){
 const store=createSqliteCopEventStore(':memory:');
 recordMandateDeclaration(store,{mandate_id:REF,version:'v2',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['browser.chatgpt.turn'],budget_ceiling:{max_steps:30},chatgpt_turn_policy:{origin:'https://chatgpt.com',browser_instance_id:'fracta2-hosted',operations:['submit_prompt','observe_result'],max_consecutive_turns:8,require_cop_result_receipt:true}}});
 recordExecutionBudgetGrant(store,{budget_id:BUDGET,mandate_ref:REF,principal_ref:'principal:jhn',limits:{max_steps:30}});
 const a=await prepareAssignedChatgptCpsContinuation({store,task_ref:'fixture:action-plan',question:'Return 42'});assert(a.ok,JSON.stringify(a));const id=a.continuation_id,topic='continuation:'+id;
 const declaration=store.listTopic(topic).find(e=>e.payload?.profile==='cop/continuation').payload.continuation;
 const grant=store.listTopic('execution-budget:'+BUDGET).find(e=>e.event_type==='ExecutionBudgetGrant');
 const intent=store.append({topic_id:topic,event_type:'cop.event/v1',actor_id:'cop:cps-assigned-dispatch',subject_ref:topic,visibility:'restricted',epistemic_status:'decided',idempotency_key:'chatgpt-browser:'+id+':first-dispatch-intent',payload:{profile:'cop.continuation-browser-dispatch/v1',phase:'intent_committed',continuation_id:id,mandate_authorization_ref:REF+'@v2',provider_permission_receipt_ref:'fixture:provider',budget_authorization_ref:grant.idempotency_key||'cop:event:'+grant.event_id,dispatch_transport:transport,initial_tab_id:tab}});assert(intent.ok);
 const inspect=overrides=>inspectCpsActionPlan({store,auth,continuation_id:id,verifyIssuer,providerPermissionRef:'fixture:provider',...overrides});
 const act=async(request,observation)=>{const r=await executeJohnCanonicalChatgptTurn({store,auth,request,verifyIssuer,maxElapsedMs:120000,run:async()=>[{type:'john.run.completed',data:{result:{text:JSON.stringify(observation)}}},{type:'john.accounting.settled',data:{observed_steps:1}}]});assert(r.ok,JSON.stringify(r));};
 return {store,inspect,act,declaration};
}
test('canonical CPS intent advances exactly through retained observations, with no transport-dependent replay',async()=>{
 const {store,inspect,act,declaration}=await fixture();try{
  const a=inspect();assert.equal(a.status,'ready');assert.equal(a.request.input.arguments.action,'ensure_tab');const before=store.replay();assert.deepEqual(inspect(),a);assert.deepEqual(store.replay(),before);
  assert.equal(inspect({auth:{...auth}}).status,'receipt_unverified');assert.equal(inspect({providerPermissionRef:'wrong'}).status,'durable_intent_not_verified');
  await act(a.request,{tab_id:42,created:true});const b=inspect();assert.equal(b.request.input.arguments.action,'status');assert.equal(b.request.input.arguments.tab_id,42);
  await act(b.request,{stable_composer:true,composer_blank:true,generating:false});const c=inspect();assert.equal(c.request.input.arguments.action,'submit');assert.equal(c.request.input.arguments.tab_id,42);assert.equal(c.request.input.arguments.prompt,buildAssignedChatgptCpsPrompt(declaration).prompt);
  assert.equal(inspect({now:new Date(Date.now()+3600000)}).status,'current_action_not_admitted');
  await act(c.request,{submitted:true,delivery_state:'ui_click_dispatched_not_model_result'});const done=inspect({now:new Date(Date.now()+3600000)});assert.equal(done.status,'dispatched');assert.equal(done.steps.length,3);assert.match(done.execution_receipt_ref,/^cop:event:/);assert.equal(inspect().status,'dispatched');assert(store.auditCommitments().ok);
 }finally{store.close()}
});
test('legacy intent, missing terminal receipt, and non-ready composer cannot select a new action',async()=>{
 const legacy=await fixture({transport:'legacy'});try{assert.equal(legacy.inspect().status,'durable_intent_not_verified');}finally{legacy.store.close()}
 const f=await fixture({tab:47});try{const a=f.inspect();assert.equal(a.request.input.arguments.action,'status');const l=createEventSourcedExecutionBudgetLedger({store:f.store,budget_id:BUDGET,require_authority_grant:true});assert(l.reserve({idempotency_key:'chatgpt-turn:'+a.request.request_id,expected_version:l.snapshot().version,demand:{max_steps:3}}).ok);const pending=f.inspect();assert.equal(pending.status,'awaiting_receipt');assert.equal(pending.request.request_id,a.request.request_id);}finally{f.store.close()}
 const g=await fixture({tab:47});try{await g.act(g.inspect().request,{stable_composer:true,composer_blank:false,generating:false});assert.equal(g.inspect().status,'composer_not_ready');}finally{g.store.close()}
});

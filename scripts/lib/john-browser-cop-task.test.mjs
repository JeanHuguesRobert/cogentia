import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {executeJohnCanonicalChatgptTurn} from './john-cop-chatgpt-turn-execution.js';
import {createJohnBrowserCopTask} from './john-browser-cop-task.mjs';
import {createMcpCore} from './cogentia-mcp-core.js';
import {packetTopicForMcpTask,mcpTaskIdFromPacketTopic,createCopMcpTasksPilot} from './mcp-tasks-cop-pilot.mjs';
const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-only'};
const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{extensions:{'io.modelcontextprotocol/tasks':{}}},'cogentia.actor':'agent:jhn','cogentia.principal_ref':'principal:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding','cogentia.jhn_token':'fixture-only'};
const auth=resolveCallerAuth(env,{view:'public',meta});
const REF='mandate:jhn:john-root',BUDGET='budget:'+REF;
const request={version:'john.request.v1',request_id:'jhn-cps-ensure_tab-ctn_chatgpt_browser_1234567890abcdef1234567890abcdef',principal:{id:'principal:jhn'},mandate:{id:'mandate:chatgpt-corpus-coding',version:'1'},budget:{id:BUDGET},capability:'browser.chatgpt.turn',exposure:'bounded',execution_budget:{max_steps:3,max_tool_calls:1,max_subagents:0,max_elapsed_ms:30000,max_external_effects:0,max_internal_effects:1},handler:{kind:'governed_reasoner',allowed_capabilities:['browser.chatgpt.turn']},input:{prompt:'Fixture only',arguments:{action:'ensure_tab'}}};
const receiptEvents=[{type:'john.run.completed',data:{result:{text:'{"tab_id":42,"created":true,"reused":false}'}}},{type:'john.accounting.settled',data:{observed_steps:1}}];
const verifier=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:REF});
const admit=async({request_hash})=>({admitted:request_hash===hashPayload(request),request_hash,source_ref:'fixture:reviewed-assignment',assignment:{responsible_agent_ref:'agent:jhn',commissioned_by_principal_ref:'principal:jhn',source_ref:'fixture:reviewed-assignment'}});
function fund(store){recordMandateDeclaration(store,{mandate_id:REF,version:'v2',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['browser.chatgpt.turn'],budget_ceiling:{max_steps:20},chatgpt_turn_policy:{origin:'https://chatgpt.com',browser_instance_id:'fracta2-hosted',operations:['submit_prompt','observe_result'],require_cop_result_receipt:true}}});recordExecutionBudgetGrant(store,{budget_id:BUDGET,mandate_ref:REF,principal_ref:'principal:jhn',limits:{max_steps:20}});}
const budget=store=>createEventSourcedExecutionBudgetLedger({store,budget_id:BUDGET,require_authority_grant:true}).snapshot();
function open(taskStore,receiptStore,execute,admission=admit){return createJohnBrowserCopTask({taskStore,receiptStore,primaryStoreId:'sqlite:fixture-browser-tasks',ownerInstanceRef:'instance:fixture-browser',admit:admission,execute,authorizationForTask:async()=>auth,listTaskIds:()=>taskStore.replay().filter(e=>e.payload?.phase==='created').map(e=>mcpTaskIdFromPacketTopic(e.topic.id)).filter(Boolean)});}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function until(fn){const deadline=Date.now()+10000;for(;;){const result=await fn();if(result)return result;if(Date.now()>=deadline)throw Error('fixture_task_state_not_reached');await new Promise(r=>setTimeout(r,20));}}
const rpc=(core,method,params,m=meta)=>core.handleJsonRpc({jsonrpc:'2.0',id:1,method,params:{...params,_meta:m}});
const submit=core=>rpc(core,'tools/call',{name:'cogentia_john_run',arguments:{request}});
test('existing MCP Task returns before independent John act, stable handle and receipt, no replay', {timeout:20000},async()=>{
 const root=createSqliteCopEventStore(':memory:'),tasks=createSqliteCopEventStore(':memory:');fund(root);
 const entered=deferred(),release=deferred();let calls=0,live;
 try{
  live=open(tasks,root,({request,auth})=>executeJohnCanonicalChatgptTurn({store:root,auth,request,verifyIssuer:verifier,run:async()=>{calls++;entered.resolve();await release.promise;return receiptEvents;}}));
  live.bridge.start();const core=createMcpCore(env,{mcpTasksAdapter:live.adapter});
  const first=await submit(core);assert.equal(first.result?.resultType,'task',JSON.stringify(first.error));const id=first.result.taskId;assert.equal(id,live.taskIdFor({request,auth}));
  await entered.promise;assert.equal((await rpc(core,'tasks/get',{taskId:id})).result.status,'working');assert.equal(budget(root).reserved.max_steps,3);
  assert.equal((await submit(core)).result.taskId,id);assert.equal(calls,1);
  const conflicting=await rpc(core,'tools/call',{name:'cogentia_john_run',arguments:{request:{...request,input:{...request.input,prompt:'different'}}}});assert(conflicting.error);assert.equal(calls,1);
  release.resolve();const done=await until(async()=>{const r=(await rpc(core,'tasks/get',{taskId:id})).result;return r?.status==='completed'?r:null;});
  assert.equal(done.result.structuredContent.observation.tab_id,42);assert.equal(done.result.structuredContent.canonical_accounting.settled_steps,1);assert.equal(calls,1);assert.equal(budget(root).settled.max_steps,1);assert.equal(budget(root).reserved.max_steps,0);
  assert.equal((await submit(core)).result.taskId,id);assert.equal(calls,1);assert(root.auditCommitments().ok);assert(tasks.auditCommitments().ok);
  const foreign=createCopMcpTasksPilot({store:tasks,toolName:'cogentia_john_run',ownerInstanceRef:'instance:fixture-browser',primaryStoreId:'sqlite:fixture-browser-tasks',handler:async()=>assert.fail('foreign act')});
  const f=await foreign.adapter.create({name:'cogentia_john_run',args:{request},auth});await assert.rejects(live.adapter.get({taskId:f.taskId,auth}),/unknown_task/);
 }finally{release.resolve();live?.bridge.stop();root.close();tasks.close();}
});
test('host-only claim reconciliation recovers actual canonical receipt after process death without re-executing', {timeout:20000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'john-browser-task-')),rootPath=join(dir,'root.sqlite'),taskPath=join(dir,'tasks.sqlite');let root=createSqliteCopEventStore(rootPath),tasks=createSqliteCopEventStore(taskPath);fund(root);root.close();tasks.close();root=tasks=null;
 // A real disposable child owns the original work. It pauses AFTER atomic
 // receipt/settlement commit but BEFORE the Task worker can record completion.
 const urls=Object.fromEntries(['store','exec','task','auth','hash','pilot'].map((k,i)=>[k,new URL(['../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js','./john-cop-chatgpt-turn-execution.js','./john-browser-cop-task.mjs','./cogentia-mcp-auth.js','../../../inseme/packages/cop-core/src/cop-event-envelope.js','./mcp-tasks-cop-pilot.mjs'][i],import.meta.url).href]));
 const code=`import {createSqliteCopEventStore} from ${JSON.stringify(urls.store)};import {executeJohnCanonicalChatgptTurn} from ${JSON.stringify(urls.exec)};import {createJohnBrowserCopTask} from ${JSON.stringify(urls.task)};import {resolveCallerAuth} from ${JSON.stringify(urls.auth)};import {hashPayload} from ${JSON.stringify(urls.hash)};
 const root=createSqliteCopEventStore(${JSON.stringify(rootPath)}),tasks=createSqliteCopEventStore(${JSON.stringify(taskPath)}),env=${JSON.stringify(env)},meta=${JSON.stringify(meta)},request=${JSON.stringify(request)},auth=resolveCallerAuth(env,{view:'public',meta});
 const live=createJohnBrowserCopTask({taskStore:tasks,receiptStore:root,primaryStoreId:'sqlite:fixture-browser-tasks',ownerInstanceRef:'instance:fixture-browser',admit:async({request_hash})=>({admitted:request_hash===hashPayload(request),request_hash,source_ref:'fixture:reviewed-assignment',assignment:{responsible_agent_ref:'agent:jhn',commissioned_by_principal_ref:'principal:jhn',source_ref:'fixture:reviewed-assignment'}}),authorizationForTask:async()=>auth,listTaskIds:()=>[],execute:async({request,auth})=>{const r=await executeJohnCanonicalChatgptTurn({store:root,auth,request,verifyIssuer:()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:'mandate:jhn:john-root'}),run:async()=>${JSON.stringify(receiptEvents)}});if(!r.ok)throw Error('canonical fixture failed');console.log('TERMINAL_COMMITTED');await new Promise(()=>{});}});
 live.bridge.start();const t=await live.adapter.create({name:'cogentia_john_run',args:{request},auth});console.log('TASK '+t.taskId);setInterval(()=>{},1000);`;
 let child,live;try{
  child=spawn(process.execPath,['--input-type=module','-e',code],{stdio:['ignore','pipe','pipe']});let output='',error='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>error+=x);
  await until(()=>{if(child.exitCode!==null)throw Error(error);return output.includes('TERMINAL_COMMITTED');});const id=/TASK (task:[a-f0-9-]+)/.exec(output)?.[1];assert(id);child.kill('SIGKILL');await once(child,'exit');child=null;
  root=createSqliteCopEventStore(rootPath);tasks=createSqliteCopEventStore(taskPath);let calls=0;live=open(tasks,root,async()=>{calls++;throw Error('must not replay');});live.bridge.start();
  const recovery=await live.bridge.recover();assert.equal(recovery.unresolved,1);assert.equal(recovery.scheduled,0);assert.equal((await live.adapter.get({taskId:id,auth})).statusMessage,'outcome_unknown_reconciliation_required');
  const before=root.replay();const resolved=await live.reconcile(id,auth);assert.deepEqual(resolved,{ok:true,status:'reconciled'});const done=await live.adapter.get({taskId:id,auth});assert.equal(done.status,'completed');assert.equal(done.result.structuredContent.observation.tab_id,42);assert.equal(calls,0);assert.deepEqual(root.replay(),before);assert.equal(budget(root).settled.max_steps,1);
  assert.equal((await live.reconcile(id,auth)).status,'terminal');assert.equal(tasks.listTopic(packetTopicForMcpTask(id)).filter(e=>e.payload?.phase==='completed').length,1);assert(root.auditCommitments().ok);assert(tasks.auditCommitments().ok);
 }finally{if(child){child.kill('SIGKILL');await once(child,'exit').catch(()=>{});}live?.bridge.stop();root?.close();tasks?.close();rmSync(dir,{recursive:true,force:true});}
});
test('no terminal receipt means reconciliation, not a second invocation or invented failure',{timeout:15000},async()=>{
 const root=createSqliteCopEventStore(':memory:'),tasks=createSqliteCopEventStore(':memory:');fund(root);let calls=0;const live=open(tasks,root,async()=>{calls++;throw Error('transport uncertain');});live.bridge.start();
 try{const id=(await live.adapter.create({name:'cogentia_john_run',args:{request},auth})).taskId;await until(async()=>{const r=await live.adapter.get({taskId:id,auth});return r.statusMessage==='outcome_unknown_reconciliation_required';});assert.equal((await live.reconcile(id,auth)).status,'terminal_receipt_not_verified');assert.equal((await live.bridge.recover()).unresolved,1);assert.equal(calls,1);assert.equal(budget(root).settled.max_steps,0);assert.equal((await live.adapter.get({taskId:id,auth})).status,'working');}finally{live.bridge.stop();root.close();tasks.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createMcpCore} from './cogentia-mcp-core.js';
import {createMultiMcpProgramRuntime} from './multimcp-program.mjs';
import {createManualWorkMediator,createManualWorkSurface} from './manual-work-mediator.mjs';

const route={capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const candidate={result:{answer:'Need an observation',packet_status:'continue',next_action:'multimcp',next_question:'Read the hostname'}};
const invocation={candidate,packet_ref:'pkt-mcp-00000000-0000-4000-8000-000000000000',reviewed_routes:[route]};
const {capability,...rest}=route;
const args={capability,arguments:{...rest,command:'hostname',timeout_ms:10000}};
const choice=a=>({ok:true,choice:{finish_reason:'tool_calls',message:{tool_calls:[{
 type:'function',function:{name:'cogentia_work_turn',arguments:JSON.stringify(a)}}]}}});
function fixture(judgment,options={}){
 const core=createMcpCore({},{});let dispatches=0;
 const multimcp=createMultiMcpProgramRuntime({providers:{cogentia:{
   async handleJsonRpc(message){
     if(message.method!=='tools/list'){dispatches++;throw Error('catalog projection must not execute')}
     return {result:{tools:core.allTools}};
   }
 }}});
 return {mediate:createManualWorkMediator({multimcp,judgment,
   projectNeed:async()=>({approved:true,text:'Read the hostname',reviewed_effect:'Read-only observation of the hostname; no changes.'}),
   assessCompletion:async()=>({kind:'unavailable',code:'needs_judgment'}),...options}),
   dispatches:()=>dispatches};
}
test('native function call uses source-owned MultiMCP schema and proposes one bounded act',async()=>{
 const f=fixture(async request=>{
   assert.equal(request.tool_choice,'auto');
   assert.equal(request.max_tokens,512);
   const schema=request.tools[0].function.parameters;
   assert.deepEqual(schema.properties.capability.enum,['host.process.run']);
   assert.ok(schema.properties.arguments.properties.command);
   assert.equal(Object.hasOwn(schema.properties,'work_ref'),false);
   assert.equal(Object.hasOwn(schema.properties,'work_turn'),false);
   assert.equal(JSON.stringify(request).includes(invocation.packet_ref),false);
   return choice(args);
 });
 assert.deepEqual(await f.mediate(invocation),{kind:'act',...args});
 assert.equal(f.dispatches(),0);
});
test('invalid tool calls and routes are refused, without dispatch',async()=>{
 for(const input of [{...args,work_ref:'foreign'},{...args,capability:'gmail.send'},
   {...args,arguments:{...args.arguments,execution_mode:'super'}},
   {...args,arguments:{...args.arguments,provider:'other'}}]){
   const f=fixture(async()=>choice(input));
   assert.deepEqual(await f.mediate(invocation),{kind:'unavailable',code:'refused'});
   assert.equal(f.dispatches(),0);
 }
 const f=fixture(async()=>({ok:true,choice:{finish_reason:'tool_calls',message:{tool_calls:[{type:'function',function:{name:'wrong',arguments:'{}'}}]}}}));
 assert.equal((await f.mediate(invocation)).code,'invalid_provider_result');
});
test('quota, uncertainty, and disclosure exceptions are bounded and never become acts',async()=>{
 for(const outcome of ['daily_quota_exhausted','rate_limited','capacity_unavailable','uncertain']){
   const f=fixture(async()=>({ok:false,outcome,retry_after_seconds:99999,private:'not forwarded'}));
   assert.deepEqual(await f.mediate(invocation),{kind:'unavailable',code:outcome,retry_after_seconds:86400});
   assert.equal(f.dispatches(),0);
 }
 let called=0;
 const denied=fixture(async()=>{called++;return choice(args)},{projectNeed:async()=>({approved:false})});
 assert.equal((await denied.mediate(invocation)).code,'disclosure_denied');assert.equal(called,0);
 const terminal=fixture(async()=>{called++;return choice(args)});
 assert.equal((await terminal.mediate({...invocation,candidate:{result:{packet_status:'completed'}}})).code,'needs_judgment');
 assert.equal(called,0);
});
test('host surface binds trusted callbacks rather than accepting them from request',async()=>{
 const auth={trusted:'fixture'},mediate=()=>{},invoke=()=>{},projectFeedback=()=>{};
 const dispatcher={manualPrompt:async x=>x,manualSubmit:async x=>x};
 const surface=createManualWorkSurface({dispatcher,mediate,invoke,projectFeedback});
 assert.deepEqual(await surface.prompt({packet_ref:invocation.packet_ref,auth}),{packet_ref:invocation.packet_ref,auth,projectFeedback});
 assert.deepEqual(await surface.submit({packet_ref:invocation.packet_ref,auth,stage_ref:'s',raw:'{}',mediate:()=>{throw Error('untrusted')}}),
   {packet_ref:invocation.packet_ref,auth,stage_ref:'s',raw:'{}',mediate,invoke,projectFeedback});
});

test('exact host-reviewed act is selected with a zero-argument native call, never rewritten by model',async()=>{
 const good=fixture(async q=>{
   assert.deepEqual(q.tools[0].function.parameters,{type:'object',properties:{},additionalProperties:false});
   assert(!JSON.stringify(q.tools).includes('hostname'));
   assert(!JSON.stringify(q.messages).includes(JSON.stringify(args.arguments)));
   assert(!JSON.stringify(q.messages).includes('host.process.run'));
   assert.deepEqual(JSON.parse(q.messages[1].content),{need:'Read the hostname',reviewed_act:{effect:'Read-only observation of the hostname; no changes.',selection:'cogentia_work_turn',arguments:{}}});
   return choice({});
 });
 assert.deepEqual(await good.mediate({...invocation,exact_act:args}),{kind:'act',...args});
 const noProjection=fixture(async()=>assert.fail('unreviewed semantic effect'),{projectNeed:async()=>({approved:true,text:'Read the hostname'})});
 assert.equal((await noProjection.mediate({...invocation,exact_act:args})).code,'disclosure_denied');
 const abstain=fixture(async()=>({ok:true,choice:{finish_reason:'stop',message:{content:'Not relevant'}}}));
 assert.equal((await abstain.mediate({...invocation,exact_act:args})).code,'needs_judgment');
 const wrong=fixture(async()=>choice({command:'hostname'}));
 assert.equal((await wrong.mediate({...invocation,exact_act:args})).code,'refused');
 const unauthorized=fixture(async()=>{assert.fail('wrong route must not reach model')});
 assert.equal((await unauthorized.mediate({...invocation,exact_act:{...args,arguments:{...args.arguments,execution_mode:'super'}}})).code,'refused');
});

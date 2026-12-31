import test from 'node:test';import assert from 'node:assert/strict';
import {runJohnRequest} from './john-run.js';
const input={tab_id:1,field_index:0,expected_url:'https://example.org/test',text:'NON_SECRET_TEST_STRING'};
const cap={name:'browser.form.fill',kind:'tool',risk:'internal_recoverable',costUnits:1,async execute(){return {ok:true,inserted_length:22,submitted:false}}};
const req={version:'john.request.v1',request_id:'bounded-form-fixture',principal:{id:'principal:jhn'},mandate:{id:'mandate:jhn:form-assist',version:'v1'},budget:{id:'budget:form-test'},execution_budget:{max_steps:4,max_tool_calls:1,max_subagents:0,max_elapsed_ms:9000,max_external_effects:0,max_internal_effects:1},exposure:'bounded',capability:'browser.form.fill',input:{prompt:'Fill an ordinary form field',arguments:input},handler:{id:'capability.once.bounded',kind:'capability_once_bounded',allowed_capabilities:['browser.form.fill']}};
test('bounded form assistance requires trusted server-side option and redacts data in events',async()=>{
 const opts={capabilities:[cap],allowedCapabilities:['browser.form.fill'],maxInternalEffects:1,requiredEvents:false};
 const deny=await runJohnRequest(req,opts);
 assert.equal(deny.some(e=>e.type==='john.tool.receipt'),false);
 const granted=await runJohnRequest({...req,request_id:'bounded-form-approved'}, {...opts,approvedBoundedOnceCapability:'browser.form.fill'});
 assert.equal(granted.some(e=>e.type==='john.tool.receipt'),true,JSON.stringify(granted.filter(e=>e.type==='john.run.failed')));
 assert.equal(granted.some(e=>e.type==='john.run.completed'),true);
 assert.equal(granted.find(e=>e.type==='john.accounting.settled')?.data?.internal_effects,1);
 assert.ok(!JSON.stringify(granted).includes('NON_SECRET_TEST_STRING'));
});

test('bounded deterministic dispatch is capability-neutral, never an authority grant',async()=>{
 const name='fixture.recoverable.open';
 let calls=0;
 const operation={...cap,name,async execute(args){
  calls++;assert.deepEqual(args,{url:'https://example.org/'});
  return {tab:{id:42,url:args.url}};
 }};
 const request={...req,request_id:'bounded-generic-fixture',capability:name,
  input:{prompt:'Open the fixture tab',arguments:{url:'https://example.org/'}},
  handler:{...req.handler,allowed_capabilities:[name]}};
 const opts={capabilities:[operation],allowedCapabilities:[name],maxInternalEffects:1,
  requiredEvents:false,approvedBoundedOnceCapability:name};
 const deny=async(r=request,o=opts)=>{
  const before=calls;
  const e=await runJohnRequest(r,o);
  assert.equal(calls,before);
  assert.equal(e.some(x=>x.type==='john.run.completed'),false);
  assert.equal(e.some(x=>x.type==='john.tool.receipt'),false);
 };
 await deny(request,{...opts,approvedBoundedOnceCapability:undefined});
 await deny(request,{...opts,approvedBoundedOnceCapability:'browser.form.fill'});
 await deny(request,{...opts,allowedCapabilities:[]});
 await deny(request,{...opts,capabilities:[]});
 await deny(request,{...opts,capabilities:[{...operation,risk:'external_write'}]});
 await deny(request,{...opts,capabilities:[{...operation,risk:'read_only'}]});
 await deny(request,{...opts,maxInternalEffects:0});
 await deny({...request,handler:{...request.handler,allowed_capabilities:[name,'other']}});
 await deny({...request,exposure:'consequential'});
 for(const patch of [{max_internal_effects:0},{max_external_effects:1},{max_tool_calls:2},{max_subagents:1}]){
  await deny({...request,execution_budget:{...request.execution_budget,...patch}});
 }
 const e=await runJohnRequest(request,opts);
 assert.equal(calls,1);
 assert.ok(e.some(x=>x.type==='john.run.completed'));
 const accounting=e.find(x=>x.type==='john.accounting.settled').data;
 assert.equal(accounting.internal_effects,1);
 assert.equal(accounting.external_effects,0);
 assert.equal(accounting.tool_calls_count,1);
 const failed=await runJohnRequest({...request,request_id:'bounded-generic-failure'},{
  ...opts,capabilities:[{...operation,async execute(){calls++;throw Error('uncertain fixture outcome')}}]});
 assert.equal(calls,2);
 assert.equal(failed.some(x=>x.type==='john.run.completed'),false);
 assert.equal(failed.find(x=>x.type==='john.accounting.settled').data.internal_effects,1);
});


test('admitted deterministic form dispatch does not classify the descriptive prompt as a new reasoning task',async()=>{
 let calls=0;
 const operation={...cap,async execute(args){calls++;assert.deepEqual(args,input);return {ok:true,submitted:false}}};
 const request={...req,request_id:'bounded-form-cps-label',input:{...req.input,
  prompt:'Insérer uniquement la consigne de reprise du CPS #402 dans le nouveau champ de rédaction ChatGPT identifié. Ne pas soumettre le message.'}};
 const opts={capabilities:[operation],allowedCapabilities:[cap.name],maxInternalEffects:1,approvedBoundedOnceCapability:cap.name};
 const result=await runJohnRequest(request,opts);
 assert.equal(calls,1,JSON.stringify(result.filter(e=>e.type==='john.run.failed').map(e=>e.data?.data?.code)));
 assert.ok(result.some(e=>e.type==='john.run.completed'));
 assert.equal(result.find(e=>e.type==='john.accounting.settled').data.internal_effects,1);
 // The caller cannot obtain this execution path without the existing trusted admission.
 const denied=await runJohnRequest(request,{...opts,approvedBoundedOnceCapability:undefined});
 assert.equal(calls,1);assert.ok(!denied.some(e=>e.type==='john.run.completed'));
 // A deliberately supplied required-event policy remains effective.
 const explicit=await runJohnRequest(request,{...opts,requiredEvents:['orientation.required']});
 assert.equal(calls,1);assert.equal(explicit.find(e=>e.type==='john.run.failed')?.data?.data?.code,'required_event_handler_missing');
});

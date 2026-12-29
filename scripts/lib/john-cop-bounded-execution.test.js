import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {runJohnRequest} from './john-run.js';
import {executeJohnCanonicalBounded} from './john-cop-bounded-execution.js';
const ref='mandate:jhn:john-root',name='fixture.open',url='https://example.org/';
const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture'},
 {headers:{authorization:'Bearer fixture'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
const req={version:'john.request.v1',request_id:'bounded-fixture',principal:{id:'principal:jhn'},
 mandate:{id:'mandate:chatgpt-corpus-coding',version:'1'},budget:{id:'budget:'+ref},exposure:'bounded',capability:name,
 execution_budget:{max_steps:4,max_tool_calls:1,max_internal_effects:1,max_external_effects:0,max_subagents:0,max_elapsed_ms:10000},
 handler:{id:'bounded.once',kind:'capability_once_bounded',allowed_capabilities:[name]},
 input:{prompt:'Open the fixture tab',arguments:{url}}};
function storeFor({allowed=true,max_steps=12,funded=true}={}){
 const store=createSqliteCopEventStore(':memory:');
 assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version:'v1',
  principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-01-01',valid_until:'2027-12-31',
  scope:{allowed_actions:allowed?[name]:['browser.hosted.inspect'],budget_ceiling:{max_steps}}}).ok,true);
 if(funded)assert.equal(recordExecutionBudgetGrant(store,{budget_id:'budget:'+ref,mandate_ref:ref,
  principal_ref:'principal:jhn',limits:{max_steps}}).ok,true);
 return store;
}
const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref});
const validateArguments=x=>x?.url===url&&Object.keys(x).length===1;
function execute(store,request=req,extra={}){
 return executeJohnCanonicalBounded({store,auth,request,capability:name,mandate_ref:ref,
  version_pin:'v1',verifyIssuer,validateArguments,...extra});
}
test('generic bounded COP admission reserves before dispatch and settles exactly once',async()=>{
 const store=storeFor();let calls=0;
 try{
  const cap={name,kind:'tool',risk:'internal_recoverable',async execute(args){
   calls++;assert.deepEqual(args,{url});
   const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+ref,require_authority_grant:true});
   assert.equal(ledger.snapshot().available.max_steps,8);
   return {tab:{id:42,url}};
  }};
  let original;
  const run=async admission=>(original=await runJohnRequest(req,{capabilities:[cap],...admission,requiredEvents:false}));
  const result=await execute(store,req,{run});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(calls,1);
  assert.equal(result.settled_steps,2);
  const durable=store.listTopic('execution-budget:budget:'+ref).find(e=>e.event_type==='ExecutionBudgetSettlement');
  assert.equal(result.receipt_ref,'cop:event:'+durable.event_id);
  const proof=result.events.find(e=>e.type==='john.tool.receipt').data;
  assert.equal(proof.accounting_complete,true);
  assert.equal(proof.authorization_id,durable.payload.reservation_id);
  assert.equal(proof.cop_spend.receipt_ref,result.receipt_ref);
  assert.equal(proof.cop_spend.settled_steps,2);
  assert.equal(proof.cop_spend.mandate_version,'v1');
  assert.equal(original.find(e=>e.type==='john.tool.receipt').data.accounting_complete,null);
  assert.equal(original.find(e=>e.type==='john.tool.receipt').data.cop_spend,null);
  assert.equal((await execute(store,req,{run})).error,'canonical_bounded_request_duplicate');
  assert.equal(calls,1);
 }finally{store.close()}
});
test('generic gate denies scope, unfunded/exhausted budget, invalid arguments, revocation and unverified issuer',async()=>{
 let calls=0;const run=()=>{calls++};
 for(const options of [{allowed:false},{funded:false},{max_steps:1}]){
  const store=storeFor(options);
  try{const r=await execute(store,req,{run});assert.equal(r.executed,false);assert.equal(r.ok,false)}
  finally{store.close()}
 }
 const store=storeFor();
 try{
  assert.equal((await execute(store,{...req,input:{...req.input,arguments:{url:'https://other.example/'}}},{run})).error,'canonical_bounded_envelope_invalid');
  assert.equal((await execute(store,req,{run,verifyIssuer:()=>({verified:false})})).error,'issuer_provenance_unverified');
  recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke'});
  assert.equal((await execute(store,req,{run})).executed,false);
  assert.equal(calls,0);
 }finally{store.close()}
});
test('uncertain or mismatched receipts are not success and cannot be replayed',async()=>{
 const store=storeFor();let calls=0;
 try{
  const run=async()=>{calls++;return [
   {type:'john.run.completed'}, {type:'john.tool.receipt',data:{capability:'other',status:'completed'}},
   {type:'john.accounting.settled',data:{observed_steps:2,internal_effects:1,external_effects:0,tool_calls_count:1}}
  ]};
  const r=await execute(store,req,{run});
  assert.equal(r.error,'canonical_bounded_result_not_confirmed');
  assert.equal(r.executed,true);
  assert.equal((await execute(store,req,{run})).error,'canonical_bounded_request_duplicate');
  assert.equal(calls,1);
 }finally{store.close()}
});

test('navigation contract uses the generic gate and reports exact scope refusal',async()=>{
 const {navigationOpenContract}=await import('./john-cop-navigation-contract.js');
 const capability='browser.hosted.interact';
 const arguments_={action:'open',browser_instance_id:'fixture-browser',url,active:false};
 const request={...req,request_id:'bounded-nav-fixture',capability,input:{...req.input,arguments:arguments_},
  handler:{...req.handler,allowed_capabilities:[capability]}};
 let calls=0;
 const c=navigationOpenContract({name:capability,kind:'tool',risk:'internal_recoverable',resultVisibility:'reasoner',
  async execute(input){assert.deepEqual(input,arguments_);calls++;return {tab:{id:42}}}},
  {name:'browser.hosted.inspect',kind:'tool',risk:'read_only',async execute(){return {tabs:[{id:42,url}]}}});
 for(const allowed of [false,true]){
  const store=createSqliteCopEventStore(':memory:');
  try{
   assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version:'v1',
    principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-01-01',valid_until:'2027-12-31',
    scope:{allowed_actions:allowed?[capability]:['browser.hosted.inspect'],budget_ceiling:{max_steps:12}}}).ok,true);
   assert.equal(recordExecutionBudgetGrant(store,{budget_id:'budget:'+ref,mandate_ref:ref,
    principal_ref:'principal:jhn',limits:{max_steps:12}}).ok,true);
   const result=await executeJohnCanonicalBounded({store,auth,request,capability,mandate_ref:ref,version_pin:'v1',
    verifyIssuer,validateArguments:c.validateArguments,
    run:admission=>runJohnRequest(request,{capabilities:[c.capability],...admission,requiredEvents:false})});
   if(!allowed){assert.equal(result.error,'capability_out_of_scope');assert.equal(result.executed,false);assert.equal(calls,0)}
   else {assert.equal(result.ok,true,JSON.stringify(result));assert.equal(calls,1);
    const out=JSON.parse(result.events.find(e=>e.type==='john.run.completed').data.result.text);
    assert.equal(out.destination_confirmed,true);assert.equal(out.tab.url,url)}
  }finally{store.close()}
 }
});

test('MCP bounded navigation reaches canonical gate instead of the legacy handler',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createMcpCore}=await import('./cogentia-mcp-core.js');
 const dir=await mkdtemp(join(tmpdir(),'john-bounded-mcp-'));
 try{
  const path=join(dir,'store.sqlite'),store=createSqliteCopEventStore(path);store.close();
  const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',
   COGENTIA_MCP_JHN_TOKEN:'fixture',COGENTIA_JHN_CANONICAL_STORE_PATH:path,
   COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS:join(dir,'missing-key')};
  const cap='browser.hosted.interact';
  const request={...req,request_id:'bounded-nav-mcp-fixture',capability:cap,
   handler:{...req.handler,allowed_capabilities:[cap]},
   input:{prompt:'Open a test tab',arguments:{action:'open',browser_instance_id:'fixture',url}}};
  const core=createMcpCore(env);
  const out=await core.callTool('cogentia_john_run',{request},{auth});
  assert.equal(out.failure?.code,'canonical_bounded_issuer_unavailable',JSON.stringify(out));
  assert.equal(out.executed,false);
 }finally{await rm(dir,{recursive:true,force:true})}
});


test('bounded MCP convenience builds the same envelope and cannot select another authority',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createMcpCore,TOOLS}=await import('./cogentia-mcp-core.js');
 const dir=await mkdtemp(join(tmpdir(),'john-bounded-short-'));
 try{
  const path=join(dir,'store.sqlite'),store=createSqliteCopEventStore(path);store.close();
  const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',
   COGENTIA_MCP_JHN_TOKEN:'fixture',COGENTIA_JHN_CANONICAL_STORE_PATH:path,
   COGENTIA_JHN_CANONICAL_FORM_ENABLED:'1',
   COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS:join(dir,'missing-key')};
  const core=createMcpCore(env);
  const fields=TOOLS.find(t=>t.name==='cogentia_john_run').inputSchema.properties;
  assert.ok(fields.bounded_arguments&&fields.request_id);
  const short={prompt:'Open test tab',capability:'browser.hosted.interact',request_id:'short-nav',
    bounded_arguments:{action:'open',browser_instance_id:'fixture-browser',url}};
  const out=await core.callTool('cogentia_john_run',short,{auth});
  assert.equal(out.failure?.code,'canonical_bounded_issuer_unavailable',JSON.stringify(out));
  assert.equal(out.executed,false);
  const form={...short,capability:'browser.form.fill',request_id:'short-form',
    bounded_arguments:{tab_id:7,field_index:1,expected_url:'https://example.org/form',text:'fixture'}};
  const f=await core.callTool('cogentia_john_run',form,{auth});
  assert.equal(f.failure?.code,'trusted_form_issuer_missing',JSON.stringify(f));
  assert.equal(f.executed,false);
  const badForm=await core.callTool('cogentia_john_run',{...form,bounded_arguments:{...form.bounded_arguments,submit:true}},{auth});
  assert.equal(badForm.failure?.code,'canonical_form_envelope_invalid');
  for(const patch of [{request_id:undefined},{request:req},{handler:req.handler},
   {read_arguments:{}},{mandate_id:ref},{budget_id:'budget:other'},{capability:'gmail.send'},
   {capability:'browser.form.upload'},{exposure:'consequential'},{max_steps:9},
   {max_tool_calls:2},{max_elapsed_ms:1},{bounded_arguments:[]}]){
    const denied=await core.callTool('cogentia_john_run',{...short,...patch},{auth});
    assert.equal(denied.failure?.code,'canonical_bounded_convenience_invalid',JSON.stringify(denied));
    assert.equal(denied.executed,false);
  }
  const anonymous=await core.callTool('cogentia_john_run',short,{auth:{}});
  assert.equal(anonymous.failure?.code,'authenticated_jhn_caller_required');
  assert.equal(anonymous.executed,false);
 }finally{await rm(dir,{recursive:true,force:true})}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';
import {listModules} from './v3-modules.js';

test('location and discovery do not mobilize judgment read or write engines',async()=>{
 const loads=[];
 const watched=['judgment-notebook.js','judgment-response-implementation.js'];
 const hook=registerHooks({load(url,c,n){
  for(const name of watched)if(url.endsWith('/'+name))loads.push(name);
  return n(url,c);
 }});
 try{
  const {judgmentRegistryRoot,judgmentStorePath,continuationDatabasePath}=await import('./continuation-paths.mjs');
  const root='/synthetic/registry';
  assert.equal(judgmentRegistryRoot({COGENTIA_REGISTRY:root+'/registry.json'}),root);
  assert.equal(judgmentRegistryRoot({COGENTIA_WORK_FRONTIER_REGISTRY_ROOT:root}),root);
  assert.equal(judgmentStorePath({COGENTIA_CONTINUATIONS_DB:'fixture.sqlite'}),'fixture.sqlite');
  const expected=process.env.COGENTIA_CONTINUATIONS_DB?resolve(process.env.COGENTIA_CONTINUATIONS_DB):
   resolve(homedir(),'.local/state/cogentia/continuations',createHash('sha256').update(resolve(root).toLowerCase()).digest('hex').slice(0,20)+'.sqlite');
  assert.equal(continuationDatabasePath(root),expected);
  assert.equal(judgmentStorePath({COGENTIA_WORK_FRONTIER_REGISTRY_ROOT:root}),expected);
  const {createMcpCore}=await import('./cogentia-mcp-core.js');
  const core=createMcpCore({COGENTIA_MCP_VIEW:'public'});
  await core.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/list'});
  assert.ok(listModules().some(m=>m.id==='judgment.respond'));
  assert.deepEqual(loads,[]);
  const {respondJudgment}=await import('./judgment-response.js');
  const {observeWork}=await import('./work-observation.js');
  await assert.rejects(()=>respondJudgment({},{}),{error_class:'tier_forbidden'});
  assert.deepEqual(loads,[]);
  const result=await observeWork({notebook:'judgment',principal_ref:'principal:fixture',identity_ref:'principal:fixture'},{lockers:{private:{read:true}}});
  assert.equal(result.sources.continuations,'unavailable');
  assert.deepEqual(loads,['judgment-notebook.js']);
  // Invalid synthetic answer, admitted to the core but no store is opened.
  const answer=await respondJudgment({response:null},{lockers:{private:{write:true}}});
  assert.equal(answer.status,'invalid_judgment_response');
  assert.deepEqual(loads,watched);
  await respondJudgment({response:null},{lockers:{private:{write:true}}});
  assert.deepEqual(loads,watched);
 }finally{hook.deregister()}
});

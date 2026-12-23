import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir,homedir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';

test('CPS archive context loads only for an admitted local resume, not ordinary missions',async()=>{
 const watched=['cps-public-context.js','cps-artifact-source.js','cps-work-control.js'];
 const loads=[];
 const hook=registerHooks({load(url,c,n){
  for(const name of watched)if(url.endsWith('/'+name))loads.push(name);
  return n(url,c);
 }});
 const store=createSqliteCopEventStore(':memory:');
 const home=mkdtempSync(join(tmpdir(),'cps-context-loading-'));
 const previousHome=process.env.HOME,previousProfile=process.env.USERPROFILE;
 try{
  // Exercise the real default resolver against an empty, isolated archive.
  process.env.HOME=home;process.env.USERPROFILE=home;
  assert.equal(homedir(),home);
  const root=process.platform==='win32'?join(home,'operium-handoffs','snapshots','github-issues'):
    join(home,'.local','state','cogentia','cognitive-backup','issues');
  mkdirSync(join(root,'refs'),{recursive:true,mode:0o700});
  mkdirSync(join(root,'objects'),{mode:0o700});
  const {createMcpCore}=await import('./cogentia-mcp-core.js');
  const core=createMcpCore({COGENTIA_MCP_VIEW:'public'});
  await core.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/list'});
  assert.deepEqual(loads,[]);
  const {createTwinCompositeRuntime}=await import('./agent-composite-runtime.js');
  recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',principal_ref:'principal:jhn',
    logical_agent_ref:'agent:jhn',scope:{allowed_actions:['host.process.run']}});
  recordExecutionBudgetGrant(store,{budget_id:'budget:mandate:jhn:john-root',
    mandate_ref:'mandate:jhn:john-root',principal_ref:'principal:jhn',limits:{max_steps:5}});
  let calls=0;
  const runtime=createTwinCompositeRuntime({store,router:{chatCompletions:async()=>{
    calls++;return {ok:true,body:{choices:[{message:{content:'Synthetic analysis'}}]}};
  }}});
  const agent_ref='agent:jhn.subagent:worker';
  assert.ok(runtime.declare({agent_ref,profile_ref:'profile:john-worker',member_of:[],declaration_id:'fixture-worker'}).ok);
  assert.ok(runtime.activate({agent_ref,expected_revision:1,operation_id:'ready'}).ok);
  const args={agent_ref,packet_ref:'packet:https://github.com/fixture/repo/issues/82',mission_id:'mission:fixture:ordinary',prompt:'Synthetic work'};
  assert.ok((await runtime.run(args)).ok);
  assert.equal(calls,1);
  assert.deepEqual(loads,[]);
  const resume={...args,mission_id:'mission:fixture:resume',resume_local:true};
  assert.equal((await runtime.run({...resume,agent_ref:'agent:missing'})).ok,false);
  assert.deepEqual(loads,[]);
  // Windows archive ACL checks require a separate native qualification.
  if(process.platform!=='win32'){
   assert.equal((await runtime.run(resume)).error,'cps_provider_observation_unavailable');
   assert.equal(loads.length,3);
   assert.deepEqual(new Set(loads),new Set(watched));
   assert.equal((await runtime.run(resume)).error,'cps_provider_observation_unavailable');
   assert.equal(loads.length,3);
   assert.equal(calls,1);
   assert.ok(store.auditCommitments().ok);
  }
 }finally{
  hook.deregister();store.close();
  if(previousHome===undefined)delete process.env.HOME;else process.env.HOME=previousHome;
  if(previousProfile===undefined)delete process.env.USERPROFILE;else process.env.USERPROFILE=previousProfile;
  rmSync(home,{recursive:true,force:true});
 }
});

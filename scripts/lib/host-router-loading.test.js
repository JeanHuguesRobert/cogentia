import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';

test('Core discovers composite and host capabilities without loading their engines',async()=>{
 const watched=['agent-composite-runtime.js','agent-supabase-projection.js','cps-member-work-loop.js','host-capability-router.js','agent-gateway-client.js'];
 const loads=[];
 const hook=registerHooks({load(url,c,n){
  for(const name of watched)if(url.endsWith('/'+name))loads.push(name);
  return n(url,c);
 }});
 const dir=mkdtempSync(join(tmpdir(),'core-residency-'));
 const db=join(dir,'fixture.sqlite');
 try{
  createSqliteCopEventStore(db).close();
  const {createMcpCore}=await import('./cogentia-mcp-core.js');
  const publicCore=createMcpCore({COGENTIA_MCP_VIEW:'public'});
  await publicCore.handleJsonRpc({jsonrpc:'2.0',id:1,method:'tools/list'});
  await assert.rejects(()=>publicCore.callTool('cogentia_agent_members_list',{}),{error_class:'tier_forbidden'});
  await assert.rejects(()=>publicCore.callTool('cogentia_host_fs_list',{path:dir}),{error_class:'tier_forbidden'});
  assert.deepEqual(loads,[]);
  const env={COGENTIA_MCP_VIEW:'full',COGENTIA_ADMIN_TOKEN:'fixture',COGENTIA_JOHN_COP_STORE_PATH:db};
  const core=createMcpCore(env);
  await assert.rejects(()=>core.callTool('cogentia_host_fs_list',{}),/path/);
  assert.deepEqual(loads,[]);
  const members=await core.callTool('cogentia_agent_members_list',{});
  assert.equal(members.ok,true);
  assert.deepEqual(members.agents,[]);
  assert.deepEqual(loads,['agent-composite-runtime.js']);
  // Concurrent first calls cannot execute: this provider has no fs.list capability.
  const denied={path:dir,provider:'unix-process'};
  await Promise.all([1,2].map(()=>assert.rejects(
    ()=>core.callTool('cogentia_host_fs_list',denied),{error_class:'unknown_capability'})));
  assert.deepEqual(loads,['agent-composite-runtime.js','host-capability-router.js']);
 }finally{hook.deregister();rmSync(dir,{recursive:true,force:true})}
});

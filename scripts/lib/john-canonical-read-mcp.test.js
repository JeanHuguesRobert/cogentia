import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createMcpCore,TOOLS} from './cogentia-mcp-core.js';

test('MCP canonical browser read defaults pass envelope gate; explicit invalid budgets still fail',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'john-read-mcp-'));
 try{
  const path=join(dir,'store.sqlite');
  const store=createSqliteCopEventStore(path);
  recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',version:'v1',
   principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
   scope:{allowed_actions:['browser.navigation.instances','browser.hosted.inspect']}});
  store.close();
  const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',
   COGENTIA_MCP_JHN_TOKEN:'fixture',COGENTIA_JHN_CANONICAL_READ_ENABLED:'1',
   COGENTIA_JHN_CANONICAL_STORE_PATH:path,
   COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS:join(dir,'missing-keys')};
  const auth=resolveCallerAuth(env,{headers:{authorization:'Bearer fixture'},meta:{
   'cogentia.actor':'agent:jhn','cogentia.mandate_ref':'mandate:chatgpt-corpus-coding'}});
  const core=createMcpCore(env);
  const fields=TOOLS.find(t=>t.name==='cogentia_john_run').inputSchema.properties.read_arguments.properties;
  assert.match(fields.expected_url.description,/Omit for context/);
  await assert.rejects(core.callTool('cogentia_john_run',{
   prompt:'Read fixture only',capability:'browser.hosted.inspect',exposure:'read_only',
   read_arguments:{action:'context',tab_id:42,expected_url:'https://example.org/post'}
  },{auth}),/john_read_arguments_invalid: expected_url is not accepted for action=context/);
  for(const [capability,read_arguments] of [['browser.navigation.instances',{}],
    ['browser.hosted.inspect',{action:'tabs'}]]){
   const args={prompt:'Read fixture only',capability,read_arguments,exposure:'read_only'};
   for(const max_tool_calls of [undefined,1,0,2]){
    const result=await core.callTool('cogentia_john_run',{...args,max_tool_calls},{auth});
    assert.equal(result.failure?.code,max_tool_calls===undefined||max_tool_calls===1
     ?'trusted_issuer_key_unavailable':'canonical_read_envelope_invalid',JSON.stringify(result));
    assert.equal(result.accounting,null);
   }
  }
 }finally{await rm(dir,{recursive:true,force:true})}
});

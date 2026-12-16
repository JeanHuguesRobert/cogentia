import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createMcpCore,transportFromHttpRequest} from './cogentia-mcp-core.js';
import {handleAgentMailHttp} from './agent-mail-http.mjs';
import {agentMailHttpRequest} from './agent-mail-client.mjs';

test('HTTP and CLI projections use the same authenticated MCP read gate',async()=>{
 const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'};
 let reads=0;
 const core=createMcpCore(env,{
  agentMailCredentialBroker:async()=>({password:'fixture-password'}),
  agentMailAuthorize:async({request,caller})=>{
   assert.equal(caller.actor_ref,'agent:jhn');reads++;
   return {authorized:true,capability:'agent.mail.receive',principal:'principal:jhn',
    actor:request.agent,agent:request.agent};
  },
  agentMailGetSession:async()=>({primaryAccounts:{'urn:ietf:params:jmap:mail':'a'},accounts:{a:{}}}),
  agentMailPost:async({methodCalls})=>{
   const [method,,id]=methodCalls[0];
   const data={'Mailbox/get':{list:[{id:'i',role:'inbox'}]},'Email/query':{ids:[]}}[method];
   return {methodResponses:[[method,data,id]]};
  }
 });
 const readBody=async req=>{let s='';for await(const chunk of req)s+=chunk;return s};
 const sendJson=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body))};
 const server=createServer((req,res)=>handleAgentMailHttp(req,res,{method:req.method,
  pathOnly:req.url,readBody,sendJson,core,resolveTransport:async()=>transportFromHttpRequest(req)}));
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const args={agent:'john@mail.fractavolta.com'};
  const denied=await fetch(url+'/v1/agent/mail/receive',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(args)});
  assert.equal(denied.status,403);assert.equal(reads,0);
  const result=await agentMailHttpRequest('receive',args,{env:{COGENTIA_AGENT_MAIL_URL:url,COGENTIA_MCP_JHN_TOKEN:'fixture-token'}});
  assert.equal(result.ok,true);assert.deepEqual(result.data.messages,[]);assert.equal(reads,1);
  await assert.rejects(agentMailHttpRequest('receive',{agent:'john-worker@mail.fractavolta.com'},
   {env:{COGENTIA_AGENT_MAIL_URL:url,COGENTIA_MCP_JHN_TOKEN:'fixture-token'}}));
  assert.equal(reads,1);
 }finally{server.close();await once(server,'close')}
});
test('client refuses cleartext remote endpoints and missing credentials',async()=>{
 await assert.rejects(agentMailHttpRequest('status',{}, {env:{COGENTIA_AGENT_MAIL_URL:'http://example.com'}}),/url_invalid/);
 await assert.rejects(agentMailHttpRequest('status',{}, {env:{}}),/token_required/);
});

test('owner provisioning handoff survives HTTP and CLI without claiming success',async()=>{
 const env={COGENTIA_MCP_VIEW:'public',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'};
 const core=createMcpCore(env,{agentMailProvision:async()=>({ok:false,status:'owner_action_required',owner_command:'fixture'})});
 const readBody=async req=>{let s='';for await(const chunk of req)s+=chunk;return s};
 const sendJson=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body))};
 const server=createServer((req,res)=>handleAgentMailHttp(req,res,{method:req.method,
  pathOnly:req.url,readBody,sendJson,core,resolveTransport:async()=>transportFromHttpRequest(req)}));
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const result=await agentMailHttpRequest('provision',{agent_ref:'agent:jhn.subagent:example'},
   {env:{COGENTIA_AGENT_MAIL_URL:url,COGENTIA_MCP_JHN_TOKEN:'fixture-token'}});
  assert.equal(result.ok,false);assert.equal(result.data.owner_command,'fixture');
 }finally{server.close();await once(server,'close')}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createMcpCore} from './cogentia-mcp-core.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
test('MCP read and authenticated write reuse daemon work graph routes',async()=>{
 const calls=[],token='fixture-key';
 const server=createServer(async(req,res)=>{
  let body='';for await(const c of req)body+=c;
  const u=new URL(req.url,'http://fixture');
  calls.push({path:u.pathname,params:Object.fromEntries(u.searchParams),method:req.method,
   bearer:req.headers.authorization,actor:req.headers['x-cogentia-actor'],body:body?JSON.parse(body):null});
  res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const env={COGENTIA_MCP_VIEW:'public',COGENTIA_DAEMON_URL:'http://127.0.0.1:'+server.address().port,COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:token};
  const core=createMcpCore(env),args={op:'relate',subject:'owner/repo#1',predicate:'references',object:'owner/repo#2'};
  await core.callTool('cogentia_work_graph',{detail:'summary'});
  assert.equal(calls.at(-1).path,'/api/work/graph');assert.equal(calls.at(-1).bearer,undefined);
  await assert.rejects(core.callTool('cogentia_work_graph_write',args),/tier_forbidden/);
  const auth=resolveCallerAuth(env,{headers:{authorization:'Bearer '+token,'x-cogentia-actor':'agent:jhn'}});
  await core.callTool('cogentia_work_graph',{scope:'private'},{auth});
  assert.equal(calls.at(-1).bearer,'Bearer '+token);assert.equal(calls.at(-1).params.scope,'private');
  await core.callTool('cogentia_work_graph_write',args,{auth});
  assert.equal(calls.at(-1).path,'/api/ops/work/graph');assert.equal(calls.at(-1).method,'POST');
  assert.deepEqual(calls.at(-1).body,args);assert.equal(calls.at(-1).bearer,'Bearer '+token);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createNavigatorServer} from '../../ops/cognitive-navigator.mjs';
import {createWorkGraphClient} from '../work-graph-client.js';

const declaration={op:'relate',subject:'owner/repo#42',predicate:'references',object:'owner/repo#43'};
test('Navigator work graph uses only existing daemon read and normalized write ports',async()=>{
 const calls=[];
 const client=createWorkGraphClient({headersFor:()=>({Authorization:'Bearer fixture'}),fetchImpl:async(url,options)=>{
  calls.push({url:url.href,method:options.method,body:options.body,auth:options.headers.Authorization});
  return {ok:true,json:async()=>({ok:true})};
 }});
 await client.read();await client.write(declaration);
 assert.equal(calls[0].url,'http://127.0.0.1:8790/api/work/graph?scope=private&detail=full&view=full');
 assert.equal(calls[1].url,'http://127.0.0.1:8790/api/ops/work/graph?view=full');
 assert.deepEqual(JSON.parse(calls[1].body),{...declaration,subject:'https://github.com/owner/repo/issues/42',object:'https://github.com/owner/repo/issues/43'});
 await assert.rejects(async()=>client.write({...declaration,url:'https://other.invalid'}),/invalid_relation/);
 assert.equal(calls.length,2);
 const unavailable=createWorkGraphClient({headersFor:()=>({}),fetchImpl:()=>{throw Error('must not fetch');}});
 await assert.rejects(unavailable.read(),/admission_unavailable/);
});
test('both Navigator surfaces share authenticated graph view and exact source write gesture',async()=>{
 const calls=[];
 const workGraph={read:async()=>{calls.push('read');return {ok:true,entities:[],relations:[]};},write:async data=>{calls.push(data);return {ok:true,source:'https://github.com/owner/repo/issues/42#issuecomment-1'};}};
 const {server,token,generation}=createNavigatorServer({navigator:{},workGraph,panelOrigins:['chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa']});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port,auth={authorization:'Bearer '+token,'x-navigator-generation':generation};
 const post=(headers,data=declaration)=>fetch(base+'/api/work-graph',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
 try{
  for(const path of ['/','/panel'])assert.match(await (await fetch(base+path)).text(),/Travaux · ToDoList/);
  assert.equal((await fetch(base+'/api/work-graph')).status,401);
  assert.equal((await post({...auth,origin:'https://else.invalid'})).status,403);
  assert.equal((await post({...auth,'x-navigator-generation':'old',origin:base})).status,409);
  assert.equal(calls.length,0);
  assert.equal((await fetch(base+'/api/work-graph',{headers:auth})).status,200);
  assert.equal((await post({...auth,origin:base})).status,200);
  assert.deepEqual(calls,['read',declaration]);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

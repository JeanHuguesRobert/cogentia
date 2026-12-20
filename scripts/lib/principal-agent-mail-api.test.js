import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createPrincipalMailApi,createPrincipalMailIdentity} from './principal-agent-mail-api.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';

test('mail API requires the current JHN principal and emits redacted traces',async t=>{
 const events=[];let reads=0;
 const identity={async authenticate({session}){
  return session.accessToken==='owner-token-12345'?{authenticated:true,principal_ref:'principal:jhn'}:{authenticated:false};
 }};
 const viewer={async list(){return [{address:'box@example.test',label:'John'}];},
  async observeThread({thread}){return thread==='a'.repeat(64)?{thread}:null;},
  async receive({address,limit}){reads++;assert.equal(address,'box@example.test');assert.equal(limit,20);return {ok:true,messages:[]};}};
 let handle;
 const server=createServer((req,res)=>handle(req,res,{method:req.method,
  pathOnly:'/cop/agent/mail-api/'+req.url.slice(1),readBody:async req=>{let s='';for await(const c of req)s+=c;return s;}}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 handle=createPrincipalMailApi({identity,viewer,origin:base,apiOrigin:base,log:e=>events.push(e)});
 const headers={authorization:'Bearer owner-token-12345',origin:base,'content-type':'application/json'};
 const preflight=await fetch(base+'/boxes',{method:'OPTIONS',headers:{origin:base,'access-control-request-method':'GET','access-control-request-headers':'authorization'}});
 assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),base);
 const foreign=await fetch(base+'/boxes',{method:'OPTIONS',headers:{origin:'https://other.test'}});
 assert.equal(foreign.status,403);assert.equal(foreign.headers.get('access-control-allow-origin'),null);
 assert.equal((await fetch(base+'/boxes')).status,401);
 assert.equal((await fetch(base+'/boxes',{headers:{authorization:'Bearer other-token-12345'}})).status,403);
 assert.equal((await fetch(base+'/receive',{method:'POST',headers:{...headers,origin:'https://other.test'},body:'{}'})).status,403);
 const boxes=await fetch(base+'/boxes',{headers});assert.equal(boxes.status,200);
 assert.equal((await boxes.json()).boxes.length,1);assert.ok(boxes.headers.get('x-request-id'));
 assert.equal((await fetch(base+'/receive',{method:'POST',headers,body:'invalid'})).status,400);
 assert.equal((await fetch(base+'/receive',{method:'POST',headers,body:JSON.stringify({address:'box@example.test'})})).status,200);
 assert.equal(reads,1);
 const thread='/thread/'+'a'.repeat(64);
 assert.equal((await fetch(base+thread)).status,401);
 assert.equal((await fetch(base+thread,{headers:{authorization:'Bearer other-token-12345'}})).status,403);
 assert.equal((await fetch(base+thread,{method:'POST',headers})).status,405);
 assert.equal((await fetch(base+thread,{headers})).status,200);
 assert.equal((await fetch(base+'/thread/'+'b'.repeat(64),{headers})).status,404);
 assert.equal((await fetch(base+'/thread/not-a-hash',{headers})).status,404);
 assert.doesNotMatch(JSON.stringify(events),/owner-token|other-token|box@example|messages/);
 assert.deepEqual(events.map(e=>e.category),['origin_denied','session_required','principal_denied','origin_denied','listed','invalid_request','received',
  'session_required','principal_denied','method_not_allowed','observed','thread_not_found','not_found']);
});

test('identity distinguishes provider outages from invalid credentials',async()=>{
 let error={name:'AuthRetryableFetchError',status:503};
 const client={
  from(){return {select(){return {eq(){return {async single(){return {data:{
   id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:'owner'},error:null};}};}};}};},
  auth:{async getClaims(){return {data:null,error};},async getUser(){throw Error('unexpected');}}
 };
 const identity=createPrincipalMailIdentity({createClient:()=>client});
 assert.equal((await identity.authenticate({session:{accessToken:'test-token'}})).reason,'identity_provider_unavailable');
 error={name:'AuthInvalidJwtError',status:400};
 assert.equal((await identity.authenticate({session:{accessToken:'test-token'}})).reason,'principal_authentication_failed');
});

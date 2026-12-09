import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {createMemoryCopEventStore} from '../../../inseme/packages/cop-core/src/cop-event-spool.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
const origin='https://insemex.example.test',user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const store=createMemoryCopEventStore();recordMandateDeclaration(store,{mandate_id:'mandate:jhn:test',version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',scope:{allowed_actions:['corpus.read']}});
const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:user}})}}}}}}};
const authClient={auth:{getClaims:fixtureDirectClaims(user),getUser:async bearer=>({data:{user:{id:bearer==='OWNER'?user:'smoke',email_confirmed_at:'confirmed',is_anonymous:false}}})}};
const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient});
const request=workflow.request({mandate:{mandate_ref:'mandate:jhn:test',principal_ref:'principal:jhn',expected_version:'v1',reason:'test consent',scope:{allowed_actions:['corpus.read','corpus.search']}}});
const url=origin+'/api/cop/principal-consent/'+request.challenge_id;
const handler=createJhnConsentHttpHandler({workflow,origin});
const invoke=(method,token,extra={})=>handler(new Request(url,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),...(method==='POST'?{origin}:{}),...(extra.headers||{})},...(method==='POST'?{body:JSON.stringify(extra.data||{decision:'approve',payload_hash:request.payload_hash})}: {})}));
test('GET reveals proposal only to live linked Supabase Principal',async()=>{
 assert.equal((await invoke('GET',null)).status,401);
 assert.equal((await invoke('GET','SMOKE')).status,403);
 const r=await invoke('GET','OWNER');assert.equal(r.status,200);const j=await r.json();
 assert.equal(j.payload_hash,request.payload_hash);assert.equal(j.status,'pending');
 assert.equal(j.grants_mandate_authority,false);
});
test('POST refuses cross-origin, wrong token and invalid hash then stores only authenticated intent',async()=>{
 assert.equal((await invoke('POST','OWNER',{headers:{origin:'https://evil.test'}})).status,403);
 assert.equal((await invoke('POST','SMOKE')).status,403);
 assert.equal((await invoke('POST','OWNER',{data:{decision:'approve',payload_hash:'sha256:'+'0'.repeat(64)}})).status,403);
 const r=await invoke('POST','OWNER');assert.equal(r.status,200,await r.clone().text());
 const j=await r.json();assert.equal(j.decision,'approve');assert.equal(j.grants_mandate_authority,false);
 assert.equal((await invoke('POST','OWNER')).status,409);
 assert.equal(store.replay().filter(x=>x.payload?.kind==='MandateDeclaration').length,1);
});

test('work observation is read-only, Principal-scoped, and list/detail share the reader',async()=>{
 const calls=[];const view=()=>({schema:'cogentia.nasa.work/v1',sources:{work:'available'},items:[{packet_ref:'packet:pkt-mcp-'+user,timeline:[1],proofs:{},result:{},result_detail:{judgment:{summary:"owner only"}}}]});
 const h=createJhnConsentHttpHandler({workflow,origin,workObservation:args=>{calls.push(args);return view()}});
 const path=origin+'/api/cop/principal-consent/work-observation';
 const get=(suffix='',token='OWNER',method='GET')=>h(new Request(path+suffix,{method,headers:token?{authorization:'Bearer '+token,origin}:{}}));
 assert.equal((await get('',null)).status,401);assert.equal((await get('','SMOKE')).status,403);
 assert.equal((await get('','OWNER','POST')).status,405);assert.equal(calls.length,0);
 const list=await (await get()).json();assert.equal(list.items[0].timeline,undefined);assert.equal(list.items[0].result_detail,undefined);
 assert.equal(calls[0].principal_ref,'principal:jhn');assert.equal(calls[0].packet_ref,null);
 const detail=await (await get('-'+user)).json();assert.deepEqual(detail.items[0].timeline,[1]);assert.equal(detail.items[0].result_detail.judgment.summary,"owner only");
 assert.equal(calls[1].packet_ref,'packet:pkt-mcp-'+user);
});

test('same Principal delegated OAuth credential does not constitute a web consent decision',async()=>{
 const delegated=createJhnCanonicalConsentWorkflow({store,adminClient,
   authClient:{auth:{...authClient.auth,getClaims:fixtureDirectClaims(user,{client_id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'})}}});
 const h=createJhnConsentHttpHandler({workflow:delegated,origin});
 const before=store.replay();
 const response=await h(new Request(url,{method:'POST',
  headers:{authorization:'Bearer OWNER',origin},
  body:JSON.stringify({decision:'approve',payload_hash:request.payload_hash})}));
 assert.equal(response.status,403);
 assert.deepEqual(store.replay(),before);
});

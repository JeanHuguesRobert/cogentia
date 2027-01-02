import {mock} from 'node:test';
import {fixtureDirectClaims} from '../../../inseme/apps/platform/scripts/lib/jhn-auth-test-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {JHN_VAULT_INSTANCE_ID} from '../../../inseme/apps/platform/scripts/lib/vault-catalog.js';
import {createJhnCanonicalConsentWorkflow} from './jhn-canonical-consent-workflow.js';
import {createJhnConsentHttpHandler} from './jhn-consent-http-handler.js';
import {agentMailMandatePlan,agentMailDecommissionPlan,agentMailDirectLink} from '../ops/jhn-agent-mail-consent-cli.js';
const origin='https://jhn.baronsmariani.org',owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const adminClient={from(){return {select(){return {eq(){return {single:async()=>({data:{id:JHN_VAULT_INSTANCE_ID,canonical_slug:'jhn',status:'autonomous',principal_id:owner}})}}}}}}};
const authClient={auth:{getClaims:fixtureDirectClaims(owner),getUser:async token=>({data:{user:token==='principal-live-session'?{id:owner,email_confirmed_at:'2026-11-10T11:00:00Z',is_anonymous:false}:null}})}};

// Keep the isolated signed fixtures and implicit COP wall clock in the same epoch.
mock.timers.enable({apis:['Date'],now:new Date('2026-11-10T11:00:00Z')});
function fixture(){
 const store=createSqliteCopEventStore(':memory:');
 recordMandateDeclaration(store,{mandate_id:'mandate:jhn:john-root',version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_from:'2026-01-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',scope:{allowed_actions:['browser.navigation.instances','browser.hosted.inspect'],forbidden_actions:['gmail.send'],budget_ceiling:{max_steps:1024}}});
 const workflow=createJhnCanonicalConsentWorkflow({store,adminClient,authClient,clock:()=>new Date('2026-11-10T11:00:00Z')});
 const plan=agentMailMandatePlan(store);
 const requested=workflow.request({mandate:plan.mandate,ttl_ms:600000});
 assert.equal(requested.ok,true);
 const handler=createJhnConsentHttpHandler({workflow,origin,exactAgentMailAmendmentPlan:()=>agentMailMandatePlan(store)});
 const url=origin+'/api/cop/principal-consent/'+requested.challenge_id;
 const invoke=(token,hash=requested.payload_hash)=>handler(new Request(url,{method:'POST',headers:{authorization:'Bearer '+token,origin,'content-type':'application/json'},body:JSON.stringify({decision:'approve',payload_hash:hash})}));
 return {store,requested,workflow,invoke};
}
test('exact mail-only amendment is applied once following authenticated human approval',async()=>{
 const f=fixture();try{
  assert.equal((await f.invoke('attacker')).status,403);
  assert.equal((await f.invoke('principal-live-session','sha256:'+'a'.repeat(64))).status,403);
  const response=await f.invoke('principal-live-session');
  assert.equal(response.status,200,await response.clone().text());
  const body=await response.json();
  assert.equal(body.mandate_amendment_applied,true);
  assert.equal(body.mandate_version,'v2');
  assert.equal(f.workflow.inspect({challenge_id:f.requested.challenge_id}).status,'consumed');
  const events=f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration');
  assert.equal(events.length,2);
  assert.deepEqual(events[1].payload.scope.allowed_actions,['browser.navigation.instances','browser.hosted.inspect','agent.mail.send','agent.mail.receive']);
  assert.equal((await f.invoke('principal-live-session')).status,409);
  assert.equal(f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration').length,2);
 }finally{f.store.close();}
});
test('different extension cannot autoapply through the mail-only owner option',async()=>{
 const f=fixture();try{
  // Change the *active* plan after challenge creation, forcing exact guard to refuse.
  // A real mandate change would also make the existing amendment stale.
  const guarded=createJhnConsentHttpHandler({workflow:f.workflow,origin,exactAgentMailAmendmentPlan:()=>({ok:false})});
  const result=await guarded(new Request(origin+'/api/cop/principal-consent/'+f.requested.challenge_id,{
    method:'POST',headers:{authorization:'Bearer principal-live-session',origin,'content-type':'application/json'},
    body:JSON.stringify({decision:'approve',payload_hash:f.requested.payload_hash})
  }));
  assert.equal(result.status,200);
  assert.equal((await result.json()).grants_mandate_authority,false);
  assert.equal(f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration').length,1);
 }finally{f.store.close();}
});
test('provision consent is a separate exact, owner-authenticated amendment',async()=>{
 const f=fixture();try{
  const plan=agentMailMandatePlan(f.store,{provision:true});
  assert.deepEqual(plan.added_capabilities,['agent.mail.provision']);
  const request=f.workflow.request({mandate:plan.mandate,ttl_ms:600000});
  const make=provision=>createJhnConsentHttpHandler({workflow:f.workflow,origin,
   exactAgentMailAmendmentPlan:()=>agentMailMandatePlan(f.store),
   ...(provision?{exactAgentMailProvisionAmendmentPlan:()=>agentMailMandatePlan(f.store,{provision:true})}:{})});
  const invoke=handler=>handler(new Request(origin+'/api/cop/principal-consent/'+request.challenge_id,{
   method:'POST',headers:{authorization:'Bearer principal-live-session',origin,'content-type':'application/json'},
   body:JSON.stringify({decision:'approve',payload_hash:request.payload_hash})}));
  const unrecognized=await invoke(make(false));
  assert.equal((await unrecognized.json()).grants_mandate_authority,false);
  const request2=f.workflow.request({mandate:plan.mandate,ttl_ms:600000});
  const response=await make(true)(new Request(origin+'/api/cop/principal-consent/'+request2.challenge_id,{
   method:'POST',headers:{authorization:'Bearer principal-live-session',origin,'content-type':'application/json'},
   body:JSON.stringify({decision:'approve',payload_hash:request2.payload_hash})}));
  assert.equal((await response.json()).mandate_amendment_applied,true);
  const latest=f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration').at(-1).payload;
  assert.ok(latest.scope.allowed_actions.includes('agent.mail.provision'));
  assert.ok(!latest.scope.allowed_actions.includes('agent.mail.send'));
 }finally{f.store.close()}
});


test('direct mail activation and scoped decommission require the verified Principal only',async()=>{
 const f=fixture();try{
  const handler=createJhnConsentHttpHandler({workflow:f.workflow,origin,
   exactAgentMailAmendmentPlan:()=>agentMailMandatePlan(f.store),
   exactAgentMailProvisionAmendmentPlan:()=>agentMailMandatePlan(f.store,{provision:true}),
   exactAgentMailDecommissionPlan:options=>agentMailDecommissionPlan(f.store,options)});
  const call=(route,{token='principal-live-session',from=origin,body='{}'}={})=>
   handler(new Request(origin+'/api/cop/principal-consent/'+route,{method:'POST',
    headers:{authorization:'Bearer '+token,origin:from,'content-type':'application/json'},body}));
  const count=()=>f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration').length;
  assert.equal(agentMailDirectLink({provision:true}),origin+'/cop/consent/agent-mail-provision');
  assert.equal((await call('agent-mail-provision-apply',{token:'attacker'})).status,403);
  assert.equal((await call('agent-mail-provision-apply',{from:'https://other.example'})).status,403);
  assert.equal((await call('agent-mail-provision-apply',{body:'{"scope":{}}'})).status,400);
  assert.equal(count(),1);
  let r=await call('agent-mail-provision-apply');
  assert.equal((await r.json()).mandate_amendment_applied,true);
  assert.equal((await (await call('agent-mail-provision-apply')).json()).already_authorized_in_scope,true);
  assert.equal((await (await call('agent-mail-provision-status')).json()).enabled,true);
  assert.equal(count(),2);
  assert.equal((await (await call('agent-mail-provision-decommission')).json()).decommissioned,true);
  assert.equal((await (await call('agent-mail-provision-status')).json()).enabled,false);
  assert.equal((await (await call('agent-mail-provision-decommission')).json()).already_decommissioned,true);
  assert.equal(count(),3);
  const scope=f.store.replay().filter(e=>e.payload?.kind==='MandateDeclaration').at(-1).payload.scope;
  assert.deepEqual(scope.allowed_actions,['browser.navigation.instances','browser.hosted.inspect']);
  assert.deepEqual(scope.forbidden_actions,['gmail.send']);
 }finally{f.store.close()}
});

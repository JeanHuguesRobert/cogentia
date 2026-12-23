import test from 'node:test';
import assert from 'node:assert/strict';
import {STANDING_ADMIN_PROFILE,STANDING_GENERAL_HOST_PROFILE,STANDING_DIAGNOSTIC_PROFILE,
 administrativePolicy,matchesStandingOperation,matchesStandingAdministrativePolicy,ADMIN_EFFECT_CLASSES,isNormalHostPair} from './john-standing-host-policy.js';
import {validNormalWorkRoute,routeInSignedScope} from './commissioned-work-routes.js';
const normal={profile:STANDING_GENERAL_HOST_PROFILE,capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'};
const superRoute={...STANDING_ADMIN_PROFILE,mandate_version:'v10'};
const mandate=()=>({version:'v10',scope:{standing_operations:[normal,{...STANDING_ADMIN_PROFILE}],administrative_policy:administrativePolicy()}});
test('one profile vocabulary, distinct normal and super routes',()=>{
 const m=mandate();
 assert.equal(matchesStandingOperation(m.scope,STANDING_GENERAL_HOST_PROFILE,normal),true);
 assert.equal(matchesStandingOperation(m.scope,STANDING_GENERAL_HOST_PROFILE,superRoute),true);
 assert.equal(matchesStandingOperation(m.scope,STANDING_DIAGNOSTIC_PROFILE,normal),false);
 assert.equal(matchesStandingOperation({standing_operations:[normal]},STANDING_GENERAL_HOST_PROFILE,superRoute),false);
 assert.equal(matchesStandingOperation(m.scope,STANDING_GENERAL_HOST_PROFILE,{...normal,target:'node:other'}),false);
 assert.equal(matchesStandingOperation(m.scope,STANDING_GENERAL_HOST_PROFILE,{...normal,provider:'windows-ssh'}),false);
 assert.equal(matchesStandingAdministrativePolicy(m,superRoute),true);
 assert.equal(matchesStandingAdministrativePolicy(m,{...superRoute,execution_mode:'normal'}),false);
});
test('administrative scope retains every ratified constraint and version',()=>{
 for(const mutate of [
  m=>{m.version='v7'},m=>{m.scope.standing_operations.pop()},
  m=>{m.scope.administrative_policy.excluded_classes.pop()},
  m=>{m.scope.administrative_policy.included_classes.push('other')},
  m=>{m.scope.administrative_policy.authority.protected_issuer=false},
  m=>{m.scope.administrative_policy.authority.revocation_recheck=false},
  m=>{m.scope.administrative_policy.authority.budget_reservation_required=false},
  m=>{m.scope.administrative_policy.trace.fields.pop()},
  m=>{m.scope.administrative_policy.trace.protect_audit_integrity=false},
 ]){const m=mandate();mutate(m);assert.equal(matchesStandingAdministrativePolicy(m,superRoute),false)}
 assert.equal(matchesStandingAdministrativePolicy(mandate(),{...superRoute,mandate_version:'v9'}),false);
 assert.equal(matchesStandingAdministrativePolicy(mandate(),{...superRoute,target:'node:other'}),false);
 assert.equal(ADMIN_EFFECT_CLASSES.includes('self_authorization_or_mandate_change'),false);
 // Each proposal gets its own policy data; no global mutation of other acts.
 const a=administrativePolicy();a.included_classes.pop();assert.equal(administrativePolicy().included_classes.length,5);
});


test('shared normal route compatibility never substitutes for the signed scope',()=>{
 const targets=['node:fracta2','node:i7-thinkpad-jhr','node:other','constructor','__proto__',null];
 const providers=['unix-process','windows-ssh','navigation-gateway','constructor',null];
 for(const target of targets)for(const provider of providers){
  const expected=(target==='node:fracta2'&&provider==='unix-process')||
   (target==='node:i7-thinkpad-jhr'&&provider==='windows-ssh');
  const route={capability:'host.process.run',target,provider,execution_mode:'normal'};
  const scope={allowed_actions:['host.process.run'],standing_operations:[
   {profile:STANDING_GENERAL_HOST_PROFILE,...route}]};
  assert.equal(isNormalHostPair(target,provider),expected);
  assert.equal(validNormalWorkRoute(route),expected);
  assert.equal(routeInSignedScope(scope,route),expected);
  assert.equal(routeInSignedScope({...scope,standing_operations:[]},route),false);
  assert.equal(routeInSignedScope({...scope,forbidden_actions:['host.process.run']},route),false);
  assert.equal(routeInSignedScope({...scope,allowed_actions:[]},route),false);
  assert.equal(routeInSignedScope(scope,{...route,execution_mode:'super'}),false);
 }
 const browser={capability:'browser.navigation.instances',target:'node:fracta2',provider:'navigation-gateway',execution_mode:'normal'};
 assert.equal(routeInSignedScope({allowed_actions:[browser.capability]},browser),true);
 assert.equal(routeInSignedScope({allowed_actions:[]},browser),false);
});

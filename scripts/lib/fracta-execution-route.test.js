import test from 'node:test';import assert from 'node:assert/strict';
import {decideFractaExecutionRoute as decide} from './fracta-execution-route.js';
test('unprivileged code path works without asking principal',()=>{
 assert.equal(decide({normal:{reachable:true}}).route,'normal');
});
test('NoNewPrivs with broker means discover authority rather than ask for sudo',()=>{
 const state=decide({requires_root:true,normal:{reachable:true,sudo_allowed:false,no_new_privs:true},super_broker:{reachable:true}});
 assert.equal(state.route,'super_prepare');assert.equal(state.executable,false);
});
test('broker is not permission; only exact verified funded grant permits super',()=>{
 const basis={requires_root:true,super_broker:{reachable:true}};
 for(const missing of ['issuer_verified','payload_bound','budget_reserved','not_expired']){
  const grant={issuer_verified:true,payload_bound:true,budget_reserved:true,not_expired:true,[missing]:false};
  assert.equal(decide({...basis,grant}).executable,false);
 }
 assert.equal(decide({...basis,grant:{issuer_verified:true,payload_bound:true,budget_reserved:true,not_expired:true}}).route,'super');
});
test('independent signature remains a principal-only action',()=>{
 assert.equal(decide({principal_signature_required:true,normal:{reachable:true},super_broker:{reachable:true}}).route,'principal_signature');
});
test('ratified standing administration is distinct from unverified effect admission',()=>{
 const s=decide({requires_root:true,normal:{reachable:true,no_new_privs:true},super_broker:{reachable:true},standing_authority:{ok:true,version:'v15',administrative_mandate_active_in_reviewed_store:true}});
 assert.equal(s.executable,false);assert.equal(s.route,'super_prepare');
 assert.equal(s.reason,'standing_administration_active_effect_admission_unverified');
});
test('failed authority review is unknown, not a finding of missing mandate',()=>{
 const s=decide({requires_root:true,super_broker:{reachable:true},standing_authority:{ok:false,error:'authority_review_unavailable'}});
 assert.equal(s.reason,'real_super_broker_available_but_effect_authority_unverified');
 assert.equal(s.executable,false);
});

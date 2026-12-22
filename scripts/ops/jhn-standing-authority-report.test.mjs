import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {inspectStandingAuthority} from './jhn-standing-authority-report.mjs';
import {administrativePolicy,STANDING_ADMIN_PROFILE} from '../lib/john-standing-host-policy.js';
const ref='mandate:jhn:john-root';
const now=new Date('2026-12-09T05:30:00Z');
const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:ref});
test('review only: exact declaration and control evidence, no mutation or grant',()=>{
 const store=createSqliteCopEventStore(':memory:');try{
 assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['host.process.run']}}).ok,true);
 const before=store.replay();const r=inspectStandingAuthority({store,verifyIssuer,now});
 assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.host_process_admitted_by_normal_mandate,true);assert.equal(r.independent_root_custody_verified,false);assert.equal(r.grants_authority,false);assert.deepEqual(store.replay(),before);
 assert.equal(inspectStandingAuthority({store,verifyIssuer:()=>({verified:false}),now}).ok,false);
 assert.equal(recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke'}).ok,true);
 const revoked=inspectStandingAuthority({store,verifyIssuer,now});assert.equal(revoked.ok,true);assert.equal(revoked.host_process_admitted_by_normal_mandate,false);assert.equal(revoked.controls.length,1);
 }finally{store.close()}
});

test('review distinguishes ratified administrative scope, activity and untested protected custody',()=>{
 for(const changed of [false,true]){
  const store=createSqliteCopEventStore(':memory:');try{
   const policy=administrativePolicy();
   if(changed)policy.authority.protected_issuer=false;
   assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version:'v14',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',valid_until:'2027-11-06T00:00:00Z',scope:{allowed_actions:['host.process.run'],standing_operations:[{...STANDING_ADMIN_PROFILE}],administrative_policy:policy}}).ok,true);
   const before=store.replay();const r=inspectStandingAuthority({store,verifyIssuer,now});
   assert.equal(r.ok,true);assert.equal(r.administrative_scope_matches_ratified_policy,!changed);
   assert.equal(r.administrative_mandate_active_in_reviewed_store,!changed);
   assert.equal(r.independent_root_custody_verified,false);
   assert.equal(r.independent_root_custody_status,'not_checked_by_this_report');
   assert.equal(r.effect_admission_status,'not_requested');assert.equal(r.grants_authority,false);
   assert.deepEqual(store.replay(),before);
   assert.equal(recordMandateControl(store,{principal_ref:'principal:jhn',mandate_ref:ref,action:'revoke'}).ok,true);
   const revoked=inspectStandingAuthority({store,verifyIssuer,now});
   assert.equal(revoked.administrative_scope_matches_ratified_policy,!changed);
   assert.equal(revoked.administrative_mandate_active_in_reviewed_store,false);
   assert.equal(revoked.grants_authority,false);
  }finally{store.close()}
 }
});

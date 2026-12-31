import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {composeMandateDerivedGrant,reserveProposedSuperEffect,prepareRootSuper} from './root-super-prepare.mjs';
import {STANDING_ADMIN_PROFILE,administrativePolicy} from '../lib/john-standing-host-policy.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const now=new Date('2026-12-31T08:00:00Z');

function fixture({version='v15',expired=false}={}){
 const dir=mkdtempSync(join(tmpdir(),'cop-super-derived-'));
 const store=createSqliteCopEventStore(join(dir,'cop.sqlite'));
 const ref='mandate:jhn:john-root',budget_id='budget:'+ref;
 const until=expired?'2026-12-30T00:00:00Z':'2027-11-06T00:00:00Z';
 const scope={
   allowed_actions:['host.process.run'],
   forbidden_actions:[],
   budget_ceiling:{max_steps:3},
   standing_operations:[{...STANDING_ADMIN_PROFILE}],
   administrative_policy:administrativePolicy(),
 };
 assert.equal(recordMandateDeclaration(store,{mandate_id:ref,version,principal_ref:'principal:jhn',
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:until,scope}).ok,true);
 assert.equal(recordExecutionBudgetGrant(store,{budget_id,mandate_ref:ref,principal_ref:'principal:jhn',
   limits:{max_steps:3}}).ok,true);
 return {dir,store,ref,budget_id,close(){store.close();rmSync(dir,{recursive:true,force:true})}};
}

test('active standing mandate derives one exact single-use grant without SSHSIG',()=>{
 const f=fixture();try{
   const mandate=resolveMandate(f.store,f.ref);
   const pure=composeMandateDerivedGrant({mandate_version:mandate.version,reservation_id:'reservation:fixture',
     payload_hash:'sha256:'+'a'.repeat(64),authorization_id:'sea_fixture',
     recovery_ref:'recovery:test',now});
   assert.equal(pure.ok,true,JSON.stringify(pure));
   const grant=pure.grant;
   assert.equal(grant.mandate_ref,f.ref);
   assert.equal(grant.mandate_version,'v15');
   assert.equal(grant.single_use,true);
   assert.equal(grant.status,'granted');
   assert.equal(grant.authority_origin,'verified_mission');
   assert.match(grant.payload_hash,/^sha256:[a-f0-9]{64}$/);
   assert.equal(grant.provenance.root_policy,'no_per_act_human_signature_within_scope');
 }finally{f.close()}
});

test('expired prior grant does not block a fresh standing grant',()=>{
 const f=fixture();try{
   const first=composeMandateDerivedGrant({mandate_version:'v15',reservation_id:'reservation:old',
     payload_hash:'sha256:'+'b'.repeat(64),authorization_id:'sea_old',recovery_ref:'recovery:old',now:new Date('2026-12-31T07:00:00Z'),
     expires_at:'2026-12-31T07:05:00Z'});
   assert.equal(first.ok,true);
   const second=composeMandateDerivedGrant({mandate_version:'v15',reservation_id:'reservation:new',
     payload_hash:'sha256:'+'b'.repeat(64),authorization_id:'sea_new',recovery_ref:'recovery:new',now:new Date('2026-12-31T08:00:00Z')});
   assert.equal(second.ok,true,JSON.stringify(second));
 }finally{f.close()}
});

test('expired or non-administrative standing mandate refuses derivation without reservation',()=>{
 const f=fixture({expired:true});try{
   const before=f.store.replay().length;
   const r=reserveProposedSuperEffect({store:f.store,command:'id',recovery_ref:'recovery:test',now});
   assert.equal(r.ok,false);
   assert.equal(f.store.replay().length,before);
 }finally{f.close()}
});

test('normal shell cannot call protected pre-reservation',()=>{
 if(process.geteuid?.()===0)return;
 assert.equal(prepareRootSuper({command:'id',recovery_ref:'recovery:test',now}).error,'root_required');
});

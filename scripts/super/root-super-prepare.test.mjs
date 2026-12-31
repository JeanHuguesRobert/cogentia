import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration,resolveMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveProposedSuperEffect,prepareRootSuper} from './root-super-prepare.mjs';
import {STANDING_ADMIN_PROFILE,administrativePolicy} from '../lib/john-standing-host-policy.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const now=new Date('2026-12-31T08:00:00Z');

function fixture({version='v15',expired=false}={}){
 const dir=mkdtempSync(join(tmpdir(),'cop-super-reservation-'));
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

test('active standing mandate reserves one exact execution step without a Grant',()=>{
 const f=fixture();try{
   const r=reserveProposedSuperEffect({store:f.store,command:'systemctl is-active mcp-cogentia.service',
     recovery_ref:'recovery:test',now});
   assert.equal(r.ok,true,JSON.stringify(r));
   assert.equal(r.phase,'EXECUTION_ADMITTED_BY_MANDATE');
   assert.equal(r.grants_authority,false);
   assert.equal(typeof r.reservation_id,'string');
   assert.match(r.reservation_id,/^reservation:budget:mandate:jhn:john-root:standing-super:/);
   assert.match(r.payload_hash,/^sha256:[a-f0-9]{64}$/);
   assert.equal(r.mandate_ref,f.ref);
   assert.equal(r.mandate_version,'v15');
   const events=f.store.listTopic('execution-budget:'+f.budget_id);
   const reservation=events.find(e=>e.event_type==='ExecutionBudgetReservation');
   assert.equal(reservation?.payload?.reservation?.reservation_id,r.reservation_id);
   const forecast=reservation.payload.reservation.forecasts.find(x=>x.kind==='effect_intent');
   assert.equal(forecast.payload_hash,r.payload_hash);
   assert.equal(forecast.target,'node:fracta2');
   assert.equal(forecast.provider,'unix-process');
   assert.equal(forecast.mandate_ref,f.ref);
   assert.equal(forecast.mandate_version,'v15');
 }finally{f.close()}
});

test('same recovery and exact act are idempotent and do not reserve twice',()=>{
 const f=fixture();try{
   const args={store:f.store,command:'id',recovery_ref:'recovery:idem',now};
   const first=reserveProposedSuperEffect(args);
   const second=reserveProposedSuperEffect(args);
   assert.equal(first.ok,true);assert.equal(second.ok,true);
   assert.equal(second.duplicate,true);
   assert.equal(second.reservation_id,first.reservation_id);
   const events=f.store.listTopic('execution-budget:'+f.budget_id);
   assert.equal(events.filter(e=>e.event_type==='ExecutionBudgetReservation').length,1);
 }finally{f.close()}
});

test('changing the exact act changes the reservation identity',()=>{
 const f=fixture();try{
   const first=reserveProposedSuperEffect({store:f.store,command:'id',recovery_ref:'recovery:idem',now});
   const second=reserveProposedSuperEffect({store:f.store,command:'uname -a',recovery_ref:'recovery:idem',now});
   assert.equal(first.ok,true);assert.equal(second.ok,true);
   assert.notEqual(second.reservation_id,first.reservation_id);
   assert.notEqual(second.payload_hash,first.payload_hash);
 }finally{f.close()}
});

test('expired standing mandate refuses execution admission without reservation',()=>{
 const f=fixture({expired:true});try{
   const before=f.store.replay().length;
   const r=reserveProposedSuperEffect({store:f.store,command:'id',recovery_ref:'recovery:test',now});
   assert.equal(r.ok,false);
   assert.equal(f.store.replay().length,before);
 }finally{f.close()}
});

test('ordinary context cannot invoke the protected pre-reservation',()=>{
 if(process.geteuid?.()===0)return;
 assert.equal(prepareRootSuper({command:'id',recovery_ref:'recovery:test',now}).error,'root_required');
});

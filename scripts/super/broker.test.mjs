import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {STANDING_ADMIN_PROFILE,administrativePolicy} from '../lib/john-standing-host-policy.js';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cogentia-super-cop-'));
const cop=path.join(dir,'cop.sqlite');
const audit=path.join(dir,'audit.jsonl');
process.env.COGENTIA_SUPER_COP=cop;
process.env.COGENTIA_SUPER_AUDIT=audit;

const {handle}=await import('./broker.mjs');
const {reserveProposedSuperEffect}=await import('./root-super-prepare.mjs');
const {reconcileCompletedEffect}=await import('./root-effect-reconcile.mjs');

function fixture(){
 const store=createSqliteCopEventStore(cop);
 const mandate='mandate:jhn:john-root',budget='budget:'+mandate;
 recordMandateDeclaration(store,{
   mandate_id:mandate,version:'v15',principal_ref:'principal:jhn',
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{
     allowed_actions:['host.process.run'],
     forbidden_actions:[],
     budget_ceiling:{max_steps:12},
     standing_operations:[{...STANDING_ADMIN_PROFILE}],
     administrative_policy:administrativePolicy(),
   },
 });
 const declared=recordMandateDeclaration(store,{
   mandate_id:mandate,version:'v15',principal_ref:'principal:jhn',
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:['host.process.run'],forbidden_actions:[],budget_ceiling:{max_steps:12},
     standing_operations:[{...STANDING_ADMIN_PROFILE}],administrative_policy:administrativePolicy()}
 });
 assert.equal(declared.ok,true,JSON.stringify(declared));
 const resolved=recordExecutionBudgetGrant(store,{budget_id:budget,mandate_ref:mandate,principal_ref:'principal:jhn',
   limits:{max_steps:12}});
 assert.equal(resolved.ok,true,JSON.stringify(resolved));
 return {store,mandate,budget,close:()=>store.close()};
}
test('broker consumes a COP reservation, records one claim, executes once and refuses replay',async()=>{
 const f=fixture();try{
   const prepared=reserveProposedSuperEffect({store:f.store,command:'printf COP_SUPER_OK',
     recovery_ref:'recovery:broker-test',now:new Date('2026-12-31T08:00:00Z')});
   assert.equal(prepared.ok,true,JSON.stringify(prepared));
   const req={op:'run',execution_mode:'super',reservation_id:prepared.reservation_id,
     script:'printf COP_SUPER_OK',actor:'agent:jhn',principal:'principal:jhn',
     mandate:f.mandate,target:'node:fracta2',provider:'unix-process'};
   const budgetEvents=f.store.listTopic('execution-budget:'+f.budget);
   const reservationEvent=budgetEvents.find(e=>e.event_type==='ExecutionBudgetReservation' &&
     e.payload?.reservation?.reservation_id===prepared.reservation_id);
   const reservation=reservationEvent?.payload?.reservation;
   const forecast=reservation?.forecasts?.find(x=>x.kind==='effect_intent');
   assert.equal(reservation?.status,'reserved',JSON.stringify(reservation));
   assert.equal(forecast?.target,req.target,JSON.stringify(forecast));
   assert.equal(forecast?.provider,req.provider,JSON.stringify(forecast));
   assert.equal(forecast?.mandate_ref,f.mandate,JSON.stringify(forecast));
   assert.equal(forecast?.principal_ref,'principal:jhn',JSON.stringify(forecast));
   assert.equal(forecast?.actor_ref,'agent:jhn',JSON.stringify(forecast));
   const {effectHash}=await import('./broker.mjs');
   assert.equal(forecast?.payload_hash,effectHash(req),JSON.stringify({forecast,req,hash:effectHash(req)}));
   const first=await handle(req);
   assert.equal(first.ok,true,JSON.stringify(first));
   assert.equal(first.stdout,'COP_SUPER_OK');
   assert.equal(first.reservation_id,prepared.reservation_id);
   assert.equal(first.cop_reserved,true);
   const auditEntries=fs.readFileSync(audit,'utf8').trim().split('\n').map(JSON.parse);
   const settled=reconcileCompletedEffect({store:f.store,reservation_id:prepared.reservation_id,logEntries:auditEntries});
   assert.equal(settled.ok,true,JSON.stringify(settled));
   const second=await handle(req);
   assert.equal(second.ok,false);
   assert.equal(second.error,'cop_reservation_denied');
 }finally{f.close()}
});
test('broker rejects exact-act mismatches against the reservation',async()=>{
 const f=fixture();try{
   const prepared=reserveProposedSuperEffect({store:f.store,command:'printf INTENDED',
     recovery_ref:'recovery:mismatch',now:new Date('2026-12-31T08:00:00Z')});
   assert.equal(prepared.ok,true);
   const bad=await handle({op:'run',execution_mode:'super',reservation_id:prepared.reservation_id,
     script:'printf ALTERED',actor:'agent:jhn',principal:'principal:jhn',
     mandate:f.mandate,target:'node:fracta2',provider:'unix-process'});
   assert.equal(bad.ok,false);assert.equal(bad.error,'cop_reservation_denied');
 }finally{f.close()}
});
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}));

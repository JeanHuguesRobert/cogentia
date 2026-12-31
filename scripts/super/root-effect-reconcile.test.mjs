import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
const PAYLOAD_HASH='sha256:'+'a'.repeat(64);
import {reconcileCompletedEffect,projectCompletedPacketEffect,reconcileRootEffect,readRootPacketEffectReceipt,parseAuditEntries} from './root-effect-reconcile.mjs';

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'cop-receipt-'));
 const store=createSqliteCopEventStore(join(dir,'cop.sqlite'));
 const mandate_ref='mandate:jhn:john-root',budget_id='budget:'+mandate_ref;
 recordMandateDeclaration(store,{mandate_id:mandate_ref,version:'v15',principal_ref:'principal:jhn',
   logical_agent_ref:'agent:jhn',valid_from:'2026-11-06T00:00:00Z',valid_until:'2027-11-06T00:00:00Z',
   scope:{allowed_actions:['host.process.run']}});
 recordExecutionBudgetGrant(store,{budget_id,mandate_ref,principal_ref:'principal:jhn',limits:{max_steps:12}});
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const reserved=ledger.reserve({idempotency_key:'once',expected_version:ledger.snapshot().version,demand:{max_steps:1},
   forecasts:[{kind:'effect_intent',payload_hash:PAYLOAD_HASH,target:'node:fracta2',provider:'unix-process',
     mandate_ref:mandate_ref,mandate_version:'v15'}]});
 assert.equal(reserved.ok,true);
 const id=reserved.reservation.reservation_id;
 const claim=store.append({event_type:'PrivilegedEffectClaim',topic:{id:'privileged-issuer:'+id,seq:1},
   epistemic_status:'observed',visibility:'restricted',mandate_ref,
   payload:{kind:'PrivilegedEffectClaim',effect_hash:PAYLOAD_HASH,budget_reservation_id:id,
     mandate_ref,mandate_version:'v15',principal_ref:'principal:jhn',actor_ref:'agent:jhn',
     target:'node:fracta2',provider:'unix-process',verification:'verified_standing_mandate'}});
 assert.equal(claim.ok,true);
 const logEntries=[
   {event:'effect_result',reservation_id:id,payload_hash:PAYLOAD_HASH,ok:true,exit_code:0,timeout:false,
     at:'2026-12-31T08:53:38Z'}
 ];
 return {dir,store,budget_id,id,logEntries,claim};
}
test('settles exactly once from reservation + protected claim + execution receipt',()=>{
 const f=fixture();try{
  const result=reconcileCompletedEffect({store:f.store,reservation_id:f.id,logEntries:f.logEntries});
  assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.phase,'COP_EFFECT_SETTLED');
  const again=reconcileCompletedEffect({store:f.store,reservation_id:f.id,logEntries:f.logEntries});
  assert.equal(again.ok,true);assert.equal(again.duplicate,true);
  const events=f.store.listTopic('execution-budget:'+f.budget_id);
  assert.equal(events.filter(x=>x.event_type==='ExecutionBudgetSettlement').length,1);
  const ledger=createEventSourcedExecutionBudgetLedger({store:f.store,budget_id:f.budget_id,require_authority_grant:true});
  assert.equal(ledger.snapshot().settled.max_steps,1);
 }finally{f.store.close();rmSync(f.dir,{recursive:true,force:true});}
});

test('refuses forged or incomplete execution evidence',()=>{
 for(const mutation of [
   f=>f.logEntries.pop(),
   f=>f.logEntries[0].payload_hash='sha256:'+'f'.repeat(64),
   f=>f.logEntries.push({...f.logEntries[0]}),
   f=>{f.store.append({event_type:'PrivilegedEffectClaim',topic:{id:'privileged-issuer:'+f.id,seq:2},
     epistemic_status:'observed',visibility:'restricted',payload:{kind:'PrivilegedEffectClaim',
       effect_hash:'sha256:wrong',budget_reservation_id:f.id,mandate_ref:'mandate:jhn:john-root'}});}
 ]){
   const f=fixture();try{mutation(f);assert.equal(reconcileCompletedEffect({store:f.store,reservation_id:f.id,logEntries:f.logEntries}).ok,false);}
   finally{f.store.close();rmSync(f.dir,{recursive:true,force:true});}
 }
});

test('node receipt is deterministic and does not create another ledger',()=>{
 const f=fixture();try{
   const before=f.store.replay();
   const r=projectCompletedPacketEffect({store:f.store,reservation_id:f.id,logEntries:f.logEntries});
   assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.verified,true);
   assert.equal(r.receipt.reservation_id,f.id);
   assert.equal(r.receipt.mandate_ref,'mandate:jhn:john-root');
   assert.equal(r.receipt.payload_hash,PAYLOAD_HASH);
   assert.deepEqual(projectCompletedPacketEffect({store:f.store,reservation_id:f.id,logEntries:f.logEntries}),r);
   assert.deepEqual(f.store.replay(),before);
 }finally{f.store.close();rmSync(f.dir,{recursive:true,force:true});}
});

test('ordinary context cannot invoke protected reconciliation or receipt reader',()=>{
 if(process.geteuid?.()!==0){
   assert.equal(reconcileRootEffect({reservation_id:'reservation:budget:mandate:jhn:john-root:standing-super:test'}).error,'root_required');
   assert.equal(readRootPacketEffectReceipt({reservation_id:'reservation:budget:mandate:jhn:john-root:standing-super:test'}).error,'root_required');
 }
});


test('reads the actual JSONL format emitted by the broker, including escaped newlines in values',()=>{
 const records=[{event:'other',message:'first\nsecond'}, {event:'effect_result',reservation_id:'r1'}, {event:'effect_result',reservation_id:'r2'}];
 const text=records.map(x=>JSON.stringify(x)).join('\n')+'\n';
 assert.deepEqual(parseAuditEntries(text,'r1'),[records[1]]);
 assert.deepEqual(parseAuditEntries(text,'r2'),[records[2]]);
 assert.throws(()=>parseAuditEntries(text+'not-json\n','r1'));
});

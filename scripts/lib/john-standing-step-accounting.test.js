import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {reserveStandingStep,finishStandingStep} from './john-standing-step-accounting.js';
const ref='mandate:jhn:fixture',budget_id='budget:'+ref;
function fixture(){const store=createSqliteCopEventStore(':memory:');
 assert.equal(recordExecutionBudgetGrant(store,{budget_id,mandate_ref:ref,principal_ref:'principal:jhn',limits:{max_steps:2},authority_version:1}).ok,true);
 return {store,ledger:createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true})};}
test('same one-step accounting: attempted failures consume; undispatched acts release',()=>{
 const {store,ledger}=fixture();try{
  const a=reserveStandingStep(ledger,{idempotency_key:'normal'});
  assert.equal(a.ok,true);const b=reserveStandingStep(ledger,{idempotency_key:'prepared',expected_version:ledger.snapshot().version,forecasts:[{kind:'effect_intent',payload_hash:'sha256:'+'a'.repeat(64)}]});
  assert.equal(b.ok,true);assert.equal(ledger.snapshot().available.max_steps,0);
  assert.equal(reserveStandingStep(ledger,{idempotency_key:'extra'}).error,'budget_exhausted');
  const args={reservation_id:a.reservation.reservation_id,attempted:true,evidence:{outcome:'failed_or_uncertain'}};
  assert.equal(finishStandingStep(ledger,args).ok,true);
  assert.equal(finishStandingStep(ledger,args).duplicate,true);
  assert.equal(finishStandingStep(ledger,{reservation_id:b.reservation.reservation_id,attempted:false}).ok,true);
  assert.equal(ledger.snapshot().settled.max_steps,1);
  assert.equal(ledger.snapshot().available.max_steps,1);
 }finally{store.close()}
});
test('pinned version never retries a stale transactional preparation',()=>{
 const {store,ledger}=fixture();try{
  const version=ledger.snapshot().version;
  assert.equal(reserveStandingStep(ledger,{idempotency_key:'first',expected_version:version}).ok,true);
  const before=store.replay();
  assert.equal(reserveStandingStep(ledger,{idempotency_key:'second',expected_version:version}).error,'budget_version_conflict');
  assert.deepEqual(store.replay(),before);
 }finally{store.close()}
});
test('un-pinned operation retries conflicts with identical semantic payload and key only',()=>{
 let version=1,seen=[];const ledger={snapshot:()=>({version}),reserve:input=>{
  seen.push(input);if(version++<3)return {ok:false,error:'budget_version_conflict'};return {ok:true};}};
 assert.equal(reserveStandingStep(ledger,{idempotency_key:'one'}).ok,true);
 assert.deepEqual(seen.map(({expected_version,...input})=>input),Array.from({length:3},()=>({idempotency_key:'one',demand:{max_steps:1}})));
 assert.deepEqual(seen.map(x=>x.expected_version),[1,2,3]);
 let calls=0;const refused={snapshot:()=>({version:1}),reserve:()=>{calls++;return {ok:false,error:'budget_exhausted'}}};
 assert.equal(reserveStandingStep(refused,{idempotency_key:'one'}).error,'budget_exhausted');assert.equal(calls,1);
 assert.throws(()=>finishStandingStep(ledger,{reservation_id:'x'}),/standing_attempt_status_required/);
});

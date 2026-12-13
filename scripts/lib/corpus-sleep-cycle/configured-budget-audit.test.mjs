import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createSqliteCopEventStore} from '../../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordExecutionBudgetGrant} from '../../../../inseme/packages/cop-core/src/execution-budget.js';
import {openExistingJohnCopStore} from '../john-cop-existing-store.js';
import {runConfiguredBudgetAudit} from './configured-budget-audit.mjs';
const env={COGENTIA_MCP_STANDING_MISSION_ENABLED:'1',COGENTIA_JHN_CANONICAL_STORE_PATH:'/var/lib/cogentia/cop/john-root-v1.sqlite'};
test('cold audit is read only, redacted, bounded, and detects damaged budget',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sleep-budget-audit-')),file=join(dir,'journal.db');
 let writer=createSqliteCopEventStore(file);
 try{
  recordExecutionBudgetGrant(writer,{budget_id:'fixture',mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',limits:{max_steps:10}});
  writer.close();writer=null;
  const opts={env,isIdle:()=>true,openStore:()=>openExistingJohnCopStore(file)};
  const r=await runConfiguredBudgetAudit(opts);
  assert.equal(r.status,'completed');assert.equal(r.topics_checked,1);assert.equal(r.events_checked,1);
  assert.ok(r.node_cpu_ms>=0);assert.ok(!JSON.stringify(r).includes('execution-budget:fixture'));
  assert.equal((await runConfiguredBudgetAudit({...opts,isIdle:()=>false})).status,'deferred');
  assert.equal((await runConfiguredBudgetAudit({...opts,maxWallTimeMs:0})).status,'deferred');
  assert.equal((await runConfiguredBudgetAudit({...opts,env:{}})).status,'skipped');
  const db=new DatabaseSync(file);
  db.prepare("UPDATE cop_events SET envelope=json_set(envelope,'$.payload.reason','altered')").run();
  db.close();
  assert.equal((await runConfiguredBudgetAudit(opts)).code,'budget_history_unverified');
 }finally{writer?.close();rmSync(dir,{recursive:true,force:true})}
});
test('normal Sleep Cycle runs audit before effects and reports failure; backfill does not',async()=>{
 const {runCorpusSleepCycle}=await import('../../run-corpus-sleep-cycle.js');
 const keys=[...Object.keys(env),'COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY'];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  Object.assign(process.env,env);delete process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY;
  const opts={json:true,force:true,noCopEvidence:true,skipRepoSync:true,skipConsolidation:true,
    budgetAuditRunner:async()=>({status:'failed',code:'budget_history_unverified'}),
    candidateLearningHook:()=>assert.fail('must stop before other effects')};
  const r=await runCorpusSleepCycle(opts);
  assert.equal(r.attention_required,true);
  assert.equal(r.phases.at(-1).name,'cop_budget_integrity');
  process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY='1';
  const b=await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async()=>({status:'completed',stored:1})});
  assert.equal(b.mode,'embedding_backfill_only');
  assert.equal(b.phases.some(p=>p.name==='cop_budget_integrity'),false);
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

import assert from 'node:assert/strict';
import {projectConditionReview,RATE_LIMIT_REVIEW} from './lib/continuation-condition-review.js';
const now='2026-12-14T05:00:00.000Z', created_at='2026-11-09T20:00:00.000Z';
const c={id:'ctn_fixture',status:'alive',created_at,kind:'human_attention_request',sender_jid:'system_alarm',expected_continuation:'human_review',title:'🚨 AGENT JOHN ALARM: Rate Limit Circuit Breaker Tripped!',message:'Loop or rapid send detected (6 msgs/60s). Outbound sends are now HARD BLOCKED. Reply "reset rate limit" to unblock.'};
const o={source_ref:RATE_LIMIT_REVIEW.source_ref,evidence_ref:'fixture:state',observed_at:now,values:{tripped:false}};
const p=(a=c,b=o)=>projectConditionReview(a,b,{now});
assert.equal(p().status,'review_candidate');assert.equal(p().may_execute,false);
assert.equal(p({...c,status:'cancelled'}).status,'not_open');
assert.equal(p({...c,message:'other'}).status,'no_condition');
assert.equal(p({...c,sender_jid:'other'}).status,'no_condition');
assert.equal(p(c,{...o,values:{tripped:true}}).status,'condition_not_met');
assert.equal(p(c,{...o,values:{tripped:'false'}}).status,'unknown_or_stale');
assert.equal(p(c,{...o,values:{}}).status,'unknown_or_stale');
assert.equal(p(c,{...o,observed_at:created_at}).status,'unknown_or_stale');
assert.equal(p(c,{...o,observed_at:'2026-12-14T05:00:01.000Z'}).status,'unknown_or_stale');
assert.equal(p(c,{...o,source_ref:'different'}).status,'unknown_or_stale');
assert.equal(p({...c,review_condition:RATE_LIMIT_REVIEW}).origin,'declared');
const generic={id:'ctn_other',status:'dormant',created_at,review_condition:{source_ref:'archive',field:'available',equals:true}};
assert.equal(p(generic,{...o,source_ref:'archive',values:{available:true}}).status,'review_candidate');
assert.equal(c.status,'alive');
console.log('PASS conditional continuation review: typed evidence, freshness, legacy adapter, no effects');

// Exercise the real CLI and its versioned store, including a legacy alarm.
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createContinuationSqliteRepository} from './lib/continuation-sqlite-repository.mjs';
const dir=mkdtempSync(join(tmpdir(),'continuation-review-'));
const dbPath=join(dir,'fixture.sqlite'), input=join(dir,'observation.json');
const repo=createContinuationSqliteRepository({registryRoot:dir,dbPath});
try {
  writeFileSync(join(dir,'.cogentia.json'),JSON.stringify({repos:[]}));
  repo.save({...c,created_at:new Date(Date.now()-10000).toISOString()});
  repo.save({...generic,created_at:new Date(Date.now()-10000).toISOString(),id:'ctn_other'});
  writeFileSync(input,JSON.stringify({...o,observed_at:new Date().toISOString()}));
  const cli=(...args)=>spawnSync(process.execPath,['scripts/cogentia.js','continuation',...args,'--registry',dir,'--json'],{encoding:'utf8',env:{...process.env,COGENTIA_CONTINUATIONS_DB:dbPath}});
  const review=cli('review','--observation-file',input);assert.equal(review.status,0,review.stderr);
  assert.deepEqual(JSON.parse(review.stdout).candidates.map(x=>x.id),[c.id]);
  assert.equal(repo.inspect(c.id).revision,0);
  const cancel=cli('cancel',c.id,'--reason','Obsolete alert, fixture observation');assert.equal(cancel.status,0,cancel.stderr);
  assert.equal(repo.load(c.id).status,'cancelled');assert.equal(repo.load(c.id).message,c.message);
  assert.equal(repo.load('ctn_other').status,'dormant');
  const audit=readFileSync(join(dir,'.cogentia','audit.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(audit.length,1);assert.equal(audit[0].continuation_id,c.id);assert.equal(audit[0].status,'cancelled');
  assert.equal(cli('cancel',c.id,'--reason','duplicate').status,1);
  assert.equal(JSON.parse(cli('review','--observation-file',input).stdout).candidates.length,0);
  console.log('PASS CLI: review without mutation, legacy cancellation, preserved original, audit, duplicate rejected');
} finally {repo.close();rmSync(dir,{recursive:true,force:true});}

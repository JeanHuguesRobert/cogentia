import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIndexKeyJudgment,reviewHistory,selectIndexReviewCandidates,runConfiguredIndexKeyJudgment,INDEX_REVIEW_PACKET} from './configured-index-key-judgment.mjs';
import {runCorpusSleepCycle} from '../../run-corpus-sleep-cycle.js';
const candidate=(id,books,signals=['capitalized-phrase'])=>({id,label:id,signals,observations:books.map(book=>({book,lines:2,example:{url:'https://example.test/'+book+'#L1'}}))});
test('bounded selection, strict advisory response, journal dedupe and no false successful decision',()=>{
 const a=candidate('a',['one','two']),b=candidate('b',['one'],['lexical']),c=candidate('c',['two']);
 assert.deepEqual(selectIndexReviewCandidates({candidates:[b,c,a]},new Set()).map(x=>x.id),['a','c','b']);
 assert.equal(parseIndexKeyJudgment('[{"n":1,"action":"global","reason":"Useful","write":true}]',1),null);
 assert.equal(parseIndexKeyJudgment('[{"n":1,"action":"global","reason":"Useful"}]',2),null);
 const response='[{"n":1,"action":"name","reason":"An existing name"}]';
 assert.equal(parseIndexKeyJudgment(response,1)[0].action,'name');
 const inv={payload:{kind:'CapabilityInvocation',act_id:'act',input:{mission_id:'index-review:2026-12-29',work_binding:{purpose:'index_key_judgment',candidates:[{id:'a',label:'a',fingerprint:'fp'}]}}}};
 const trace={event_id:'trace',payload:{kind:'Trace',act_id:'act',outcome:'ok',effect:{text:response}}};
 const h=reviewHistory([inv,trace]);assert.ok(h.attempts.has('index-review:2026-12-29'));assert.ok(h.reviewed.has('fp'));assert.equal(h.results[0].trace_ref,'trace');
 assert.equal(reviewHistory([inv,{...trace,payload:{...trace.payload,outcome:'failed'}}]).results.length,0);
});
test('daily journal fence and report never dispatch another provider call',async()=>{
 const inv={payload:{kind:'CapabilityInvocation',act_id:'act',input:{mission_id:'index-review:2026-12-29',work_binding:{purpose:'index_key_judgment',candidates:[{id:'a',fingerprint:'fp'}]}}}};
 const opts={env:{COGENTIA_MCP_STANDING_MISSION_ENABLED:'1'},now:new Date('2026-12-29T12:00:00Z'),isIdle:()=>true,
  openStore:()=>({ok:true,store:{listTopic:id=>{assert.equal(id,INDEX_REVIEW_PACKET);return [inv]},auditTopicCommitment:()=>({ok:true})},close(){}}),
  openRuntime:()=>assert.fail('provider called')};
 assert.equal((await runConfiguredIndexKeyJudgment(opts)).code,'daily_batch_already_attempted');
 assert.equal((await runConfiguredIndexKeyJudgment({...opts,reportOnly:true})).code,'judgment_history');
 assert.equal((await runConfiguredIndexKeyJudgment({...opts,isIdle:()=>false})).status,'deferred');
});
test('normal cycle routes Judgment after current index; specialized modes and stale results do not',async()=>{
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY','COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_STANDING_MISSION_ENABLED','COGENTIA_INTERACTION_CONFIG','COGENTIA_REGISTRY'];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const k of keys)delete process.env[k];
  let calls=0;
  const opts={json:true,force:true,noCopEvidence:true,skipRepoSync:true,skipConsolidation:true,
    bookIndexRefreshRunner:async()=>({status:'completed',current:true,generation:'g'}),
    indexKeyJudgmentRunner:async o=>{calls++;assert.equal(o.expectedGeneration,'g');return {status:'completed',code:'judgment_returned'}},
    candidateLearningHook:()=>({})};
  const r=await runCorpusSleepCycle(opts);
  assert.ok(r.phases.findIndex(p=>p.name==='book_index_refresh')<r.phases.findIndex(p=>p.name==='index_key_judgment'));
  assert.equal(calls,1);
  await runCorpusSleepCycle({...opts,bookIndexRefreshRunner:async()=>({status:'PARTIAL',current:false})});assert.equal(calls,1);
  process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY='1';
  await runCorpusSleepCycle({...opts,remoteEmbeddingQualification:()=>({is_idle:true}),embeddingRunner:async()=>({status:'completed'})});assert.equal(calls,1);
  const report=await runCorpusSleepCycle({...opts,indexKeyJudgmentOnly:true,indexKeyJudgmentReport:true,
    indexKeyJudgmentRunner:async o=>{assert.equal(o.reportOnly,true);return {status:'completed'}},
    bookIndexRefreshRunner:()=>assert.fail('report should not refresh')});
  assert.equal(report.mode,'index_key_judgment_only');
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

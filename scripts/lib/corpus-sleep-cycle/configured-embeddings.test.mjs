import test from 'node:test';
import assert from 'node:assert/strict';
import {runConfiguredEmbeddings} from './configured-embeddings.mjs';

const enabled={COGENTIA_SLEEP_EMBEDDINGS_ENABLED:'1'};
const options={maxWallTimeMs:60000,isIdle:()=>true,hasDisk:()=>true,
 openRuntime:async()=>assert.fail('no admission runtime should open'),
 createRouter:async()=>assert.fail('no router should open')};

test('scheduled embedding is disabled by default, bounded and identity gated',async()=>{
 assert.equal((await runConfiguredEmbeddings({...options,env:{}})).status,'skipped');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled})).code,'sleep_embedding_service_identity_unconfigured');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,isIdle:()=>false})).code,'foreground_or_system_demand');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,hasDisk:()=>false})).code,'disk_headroom');
 assert.equal((await runConfiguredEmbeddings({...options,env:enabled,maxWallTimeMs:1000})).code,'wall_time_budget_exhausted');
 assert.equal((await runConfiguredEmbeddings({...options,env:{...enabled,COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES:'999'}})).code,'invalid_embedding_configuration');
});

test('the existing Sleep Cycle reports a real configured phase failure, not a successful audit',async()=>{
 const {runCorpusSleepCycle}=await import('../../run-corpus-sleep-cycle.js');
 const keys=['COGENTIA_SLEEP_EMBEDDINGS_ENABLED','COGENTIA_MCP_JHN_MUTATE','COGENTIA_MCP_JHN_TOKEN','COGENTIA_INTERACTION_CONFIG'];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.COGENTIA_SLEEP_EMBEDDINGS_ENABLED='1';
  for(const key of keys.slice(1))delete process.env[key];
  const hook=async()=>({fixture:true});
  const result=await runCorpusSleepCycle({json:true,force:true,skipRepoSync:true,skipConsolidation:true,noCopEvidence:true,
   maxWallTimeMs:60000,thresholds:{max_load_15min:10000,min_free_mem_mb:0},
   candidateLearningHook:hook,regressionHook:hook,handlerSubstitutionHook:hook,assimilationHook:hook});
  const p=result.phases.find(x=>x.name==='public_embedding_fill');
  assert.equal(p.status,'failed');
  assert.equal(p.evidence.code,'sleep_embedding_service_identity_unconfigured');
  assert.equal(result.attention_required,true);
  assert.equal(result.status,'completed_partial');
 }finally{for(const key of keys){if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];}}
});

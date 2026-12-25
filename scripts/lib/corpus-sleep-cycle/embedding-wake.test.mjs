import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {requestEmbeddingWake,consumeEmbeddingWake,embeddingWakeEnvironment} from './embedding-wake.mjs';
test('no enrollment or eligible backlog, no marker; coalesce and claim once',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'embedding-wake-'));const file=join(dir,'wake');
 const env={COGENTIA_SLEEP_EMBEDDINGS_ENABLED:'1',COGENTIA_SLEEP_EMBEDDINGS_EVENT_WAKE_ENABLED:'1'};
 try{
  assert.equal((await requestEmbeddingWake({file,isActive:()=>false,hasPending:()=>assert.fail('must not inspect')})).state,'not_enrolled');
  assert.equal((await requestEmbeddingWake({file,isActive:()=>true,hasPending:()=>false})).state,'current');
  assert.equal(existsSync(file),false);
  const opts={file,isActive:()=>true,hasPending:()=>true};
  assert.equal((await requestEmbeddingWake(opts)).state,'requested');
  assert.equal((await requestEmbeddingWake(opts)).state,'coalesced');
  assert.equal(consumeEmbeddingWake({file,env:{}}),false);
  assert.equal(consumeEmbeddingWake({file,env}),true);
  assert.equal(consumeEmbeddingWake({file,env}),false);
  assert.equal(existsSync(file),false);
  assert.equal((await requestEmbeddingWake({...opts,hasPending:()=>{throw Error('locked')}})).state,'deferred');
  assert.throws(()=>embeddingWakeEnvironment({}),/not_enrolled/);
  const result=embeddingWakeEnvironment({...env,COGENTIA_SLEEP_EMBEDDINGS_REPO:'fixture'});
  assert.equal(result.COGENTIA_SLEEP_EMBEDDINGS_REPO,'fixture');
  assert.equal(result.COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES,'8');
  assert.equal(result.COGENTIA_SLEEP_EMBEDDINGS_BATCH_SIZE,'128');
 }finally{rmSync(dir,{recursive:true,force:true})}
});

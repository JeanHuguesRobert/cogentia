import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emitContinuationRecord} from './continuation-emitter.mjs';

test('emitter preserves continuation identity, return contract and active deduplication',()=>{
  const records=[]; let ids=0;
  const ctx={configPath:'/fixture/registry.json'};
  const adapter={loadContinuations:()=>records,saveContinuation:(_,record)=>records.push(record),continuationPath:(_,id)=>`/fixture/${id}.json`,continuationId:()=>`ctn_fixture_${++ids}`};
  const request={question:'test?',dedupe_key:'fixture',subject:{repo:'fixture/repo',number:1},required_capabilities:['web.search'],result_recipient:{address:'fixture:inbox'},resumption_target:{id:'next'},delegation:{id:'delegation'}};
  const first=emitContinuationRecord(ctx,request,adapter);
  assert.equal(first.created,true);
  assert.equal(first.continuation.protocol,'cogentia.continuation.v2');
  assert.equal(first.continuation.id,first.continuation.continuation_id);
  assert.equal(first.continuation.return_contract.result_ref,`continuation:${first.continuation.id}/resolution`);
  assert.equal(first.continuation.return_contract.result_recipient,'fixture:inbox');
  assert.equal(first.continuation.return_contract.authority_transferred,false);
  assert.deepEqual(first.continuation.required_capabilities,request.required_capabilities);
  assert.deepEqual(first.continuation.delegation,request.delegation);
  assert.deepEqual(first.continuation.resumption_target,request.resumption_target);
  assert.equal(emitContinuationRecord(ctx,request,adapter).created,false);
  assert.equal(records.length,1);
  records[0].status='resolved';
  assert.equal(emitContinuationRecord(ctx,request,adapter).created,true);
  assert.equal(records.length,2);
});

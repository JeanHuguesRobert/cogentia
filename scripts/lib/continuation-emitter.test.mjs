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

test('SQLite dedupe reads only the matching active record and sees changes from a second repository',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createContinuationSqliteRepository}=await import('./continuation-sqlite-repository.mjs');
 const {createPrimitiveContinuationStore}=await import('./primitive-continuations.mjs');
 const root=mkdtempSync(join(tmpdir(),'continuation-dedupe-'));
 const dbPath=join(root,'c.sqlite');
 const a=createContinuationSqliteRepository({registryRoot:root,dbPath});
 const b=createContinuationSqliteRepository({registryRoot:root,dbPath});
 const primitive=createPrimitiveContinuationStore(dbPath);
 try{
  let seq=0;
  const adapter={loadContinuations:()=>assert.fail('full inventory must not be loaded'),findActiveByDedupeKey:(_,key)=>a.findActiveByDedupeKey(key),
   saveContinuation:(_,r)=>a.save(r),continuationPath:(_,id)=>id,continuationId:()=>('ctn_fixture_'+(++seq))};
  const ctx={configPath:join(root,'registry.json')};
  const req={dedupe_key:'key',kind:'index.document_role_judgment',question:'classify'};
  const first=emitContinuationRecord(ctx,req,adapter);
  assert.equal(first.created,true);
  assert.equal(emitContinuationRecord(ctx,req,adapter).continuation.id,first.continuation.id);
  const old=b.load(first.continuation.id);
  old.status='resolved';b.save(old);
  const fresh=emitContinuationRecord(ctx,req,adapter);
  assert.equal(fresh.created,true);
  assert.notEqual(fresh.continuation.id,first.continuation.id);
  const wrapped={id:'ctn_imported',status:'active',kind:'index.document_role_judgment',dedupe_key:'wrapped'};
  assert.equal(primitive.create({id:wrapped.id,kind:wrapped.kind,status:'active',body:{source_format:'json-continuation',original:wrapped}}).ok,true);
  assert.equal(a.findActiveByDedupeKey('wrapped').id,wrapped.id);
  assert.equal(a.findActiveByDedupeKey('missing'),null);
 }finally{primitive.close();a.close();b.close();rmSync(root,{recursive:true,force:true});}
});

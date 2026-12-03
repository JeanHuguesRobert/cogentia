import test from 'node:test';
import assert from 'node:assert/strict';
import {createContinuationJudgmentHandler} from './continuation-judgment-handler.mjs';
const cont={packetRef:'packet:p',continuationId:'c',_version:'1'};
const ctx={admission:{granted:true,authorization_ref:'auth:a'}};
test('requires admission, returns only after correlated result persistence',async()=>{
 let calls=0,saved=0;
 const resolve=createContinuationJudgmentHandler({loadRequest:async()=>({messages:[]}),invokeAdmitted:async({binding})=>{calls++;assert.equal(binding.authorization_ref,'auth:a');return {ok:true,choice:{verdict:'supported'},receipt_ref:'cop:event:e'}},persistResult:async r=>{saved++;return {ok:true,...r}}});
 assert.equal(await resolve('judgment',cont,{admission:{granted:false}}),null);
 assert.equal(calls,0);
 const handler=await resolve('judgment',cont,ctx);
 assert.deepEqual(await handler(),{ok:true,packet_status:'completed',receipt_ref:'cop:event:e'});
 assert.equal(calls,1);assert.equal(saved,1);
});
test('missing receipt or failed persistence cannot report completion',async()=>{
 for(const result of [{ok:true,choice:{}},{ok:true,choice:{},receipt_ref:'cop:event:e'}]){
  const resolve=createContinuationJudgmentHandler({loadRequest:async()=>({}),invokeAdmitted:async()=>result,persistResult:async()=>({ok:false})});
  await assert.rejects(await resolve('judgment',cont,ctx),/judgment_effect_unconfirmed|judgment_result_not_confirmed/);
 }
});

import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {pullReadyContinuations} from './continuation-pull.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('real pull and SQLite fence a persisted judgment across restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'judgment-pull-'));const file=join(dir,'cop.sqlite');
 let store=createSqliteCopEventStore(file),calls=0;
 try{
 const continuation={id:'judgment-test',version:1,status:'active',created_at:'2026-11-15T12:00:00Z',resumeTo:'judgment',required_capabilities:['judgment']};
 const resolve=createContinuationJudgmentHandler({loadRequest:async()=>({messages:[]}),invokeAdmitted:async()=>{calls++;return {ok:true,choice:{verdict:'unsupported'},receipt_ref:'cop:event:fixture-inference'}},persistResult:async r=>{
 const e=store.append({topic_id:'continuation:'+r.binding.continuation_id,event_type:'cop.event/v1',actor_id:'test:judgment',subject_ref:'continuation:'+r.binding.continuation_id,visibility:'restricted',epistemic_status:'observed',idempotency_key:'test:judgment-result',payload:{profile:'test.judgment-result/v1',...r}});
 return {ok:e.ok,result_hash:r.result_hash,receipt_ref:r.receipt_ref};}});
 const pull=()=>pullReadyContinuations({store,continuations:[continuation],handlers:[{id:'handler:judgment',node:'fracta2',available:true,capabilities:['judgment']}],node:'fracta2',admit:async()=>ctx.admission,handlerResolver:resolve});
 const first=await pull();assert.equal(first.work_executed,1,JSON.stringify(first));assert.equal(calls,1);
 store.close();store=createSqliteCopEventStore(file);
 assert.equal(store.listTopic('continuation:judgment-test').filter(e=>e.payload?.profile==='test.judgment-result/v1').length,1);
 const second=await pull();assert.equal(second.work_executed,0);assert.equal(calls,1);assert.equal(store.auditCommitments().ok,true);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});

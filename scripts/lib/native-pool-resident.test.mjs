import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePoolResident} from './native-pool-resident.mjs';
test('single flight, redacted receipt and subsequent retry',async()=>{
 let calls=0,release;const reports=[];
 const tick=createNativePoolResident({fund:async()=>{calls++;if(calls===1)await new Promise(r=>release=r);return {ok:true,already_funded:calls>1,secret:'never reported'}},report:r=>reports.push(r)});
 const a=tick(),b=tick();assert.equal(a,b);await Promise.resolve();release();
 assert.deepEqual(await a,{ok:true,status:'funded'});assert.equal(calls,1);
 assert.deepEqual(await tick(),{ok:true,status:'already_funded'});assert.equal(calls,2);assert.equal(reports.length,2);
});
test('issuer failures are redacted and retryable',async()=>{
 let calls=0;const tick=createNativePoolResident({fund:async()=>{if(++calls===1)throw Error('secret');return {ok:false,error:'private'}}});
 assert.deepEqual(await tick(),{ok:false,status:'unavailable'});assert.deepEqual(await tick(),{ok:false,status:'refused'});
});

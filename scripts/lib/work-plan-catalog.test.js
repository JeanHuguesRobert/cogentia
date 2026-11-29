import test from 'node:test';
import assert from 'node:assert/strict';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {reviseWorkPlanCatalog} from './work-plan-catalog.js';
const p=(purpose,ref='https://github.com/example/repo/issues/1')=>{
 const request={work_ref:ref,purpose};
 return {request,intent:{submission_key:ref,request_hash:hashPayload(request)}};
};
test('replacement and withdrawal preserve exact historical plans, including old single-object format',()=>{
 const one=p('one'),two=p('two'),three=p('three','https://github.com/example/repo/issues/2');
 const a=reviseWorkPlanCatalog(one,[two,three]);
 assert.deepEqual(a.superseded,[one]);
 const b=reviseWorkPlanCatalog(a,[three]);
 assert.deepEqual(b.active,[three]);assert.deepEqual(b.superseded,[one,two]);
 assert.deepEqual(reviseWorkPlanCatalog(b,[three]),b);
 assert.throws(()=>reviseWorkPlanCatalog(b,[one]),/superseded/);
 assert.throws(()=>reviseWorkPlanCatalog(b,[three,three]),/ambiguous/);
});
test('invalid request digest cannot be written',()=>{
 const one=p('one'),two=p('two');two.request.purpose='modified';
 assert.throws(()=>reviseWorkPlanCatalog([one],[two]),/request_hash_invalid/);
});

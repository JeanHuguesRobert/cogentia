import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSleepJudgmentProposals as prepare} from './judgment-proposals.mjs';
const source={verified:true,visibility:'public',repository:'example/repo',run_id:1,artifact_id:2,digest:'sha256:'+'a'.repeat(64)};
const signal={id:'sig_123456789abc',signal_kind:'duplication',review_status:'pending_review',finding:'Repeated text',doc_a:{id:'a'},doc_b:{id:'b'}};
const input={source,signals:[signal],work_ref:'packet:fixture',return_contract:{owner_ref:'agent:fixture',result_slot_ref:'slot:fixture',delivery:'event',after_delivery:'caller_decides'}};
test('stable proposal on replay, no admission or dispatch',()=>{const a=prepare(input),b=prepare(input);assert.equal(a.ok,true);assert.deepEqual(a,b);assert.equal(a.proposals[0].cop_authority_granted,false);assert.equal(a.proposals[0].provider_dispatched,false);});
test('reject unverified or nonpublic source and duplicate IDs',()=>{for(const s of [{...source,verified:false},{...source,visibility:'private'}])assert.equal(prepare({...input,source:s}).ok,false);assert.equal(prepare({...input,signals:[signal,signal]}).ok,false);});
test('empty batch creates no proposals',()=>assert.deepEqual(prepare({...input,signals:[]}).proposals,[]));

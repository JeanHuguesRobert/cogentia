import test from 'node:test';
import assert from 'node:assert/strict';
import {RESUME_SCHEMA,RESUME_KEY,parseBrief,loadBriefs,saveBriefs,importBrief,briefFor,dropBrief,renderBriefText} from './cognitive-resume.js';
const ref='https://github.com/fixture/project/issues/341';
const brief={schema:RESUME_SCHEMA,work_ref:ref,as_of:'2026-12-23T12:00:00Z',source_ref:ref+'#issuecomment-1',summary:'Fixture ready',next:'Verify the next step',blocker:''};
const raw=b=>JSON.stringify(b);
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
test('one local brief per stable work reference, survives reload and explicit removal',()=>{
 const store=memory();const rows=importBrief([],raw(brief),ref);saveBriefs(store,rows);assert.deepEqual(loadBriefs(store),rows);assert.deepEqual(briefFor(rows,ref),brief);assert.match(renderBriefText(brief),/Suite : Verify the next step/);assert.match(renderBriefText(brief),/Source : https:\/\/github.com/);assert.deepEqual(dropBrief(rows,ref),[]);assert.deepEqual(importBrief(rows,raw(brief),ref),rows);
});
test('different work, older source and conflicting same-time brief are rejected',()=>{
 const rows=[brief];assert.throws(()=>importBrief(rows,raw({...brief,work_ref:ref.replace('341','342')}),ref),/resume_work_mismatch/);
 assert.throws(()=>importBrief(rows,raw({...brief,as_of:'2026-12-22T12:00:00Z'}),ref),/resume_older_than_cached/);
 assert.throws(()=>importBrief(rows,raw({...brief,next:'Changed'}),ref),/resume_same_time_conflict/);
 const next={...brief,as_of:'2026-12-23T12:01:00Z',next:'New checkpoint'};assert.deepEqual(importBrief(rows,raw(next),ref),[next]);
});
test('invalid provenance, extra fields, oversized input and corrupt local cache rejected',()=>{
 for(const patch of [{source_ref:'javascript:alert(1)'},{source_ref:'https://github.com.evil.test/fixture/project/issues/341'},{as_of:'yesterday'},{next:''},{summary:'a'.repeat(1201)},{extra:'do not import'}])assert.throws(()=>parseBrief(raw({...brief,...patch}),ref),/invalid_resume_brief/);
 assert.throws(()=>parseBrief(' '.repeat(12001),ref),/invalid_resume_input/);
 const store=memory();store.setItem(RESUME_KEY,'[{}]');assert.throws(()=>loadBriefs(store),/invalid_resume_brief/);
});

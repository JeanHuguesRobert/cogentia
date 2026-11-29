import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore as open} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {registerEventWait,cancelEventWait,projectEventWait,consumedEventWait,projectEventCondition} from './continuation-event-wait.js';
import {pullReadyContinuations as pull} from './continuation-pull.js';
const now='2026-11-28T20:00:00.000Z',review='2026-11-29T20:00:00.000Z';
const make=(version=1)=>({id:'fixture-mail',version,status:'active',created_at:now,resumeTo:'capability:fixture',required_capabilities:['fixture']});
const wait=(version='1',after_seq=0)=>({continuation_id:'fixture-mail',version,source_topic:'mail:fixture',event_type:'MailObserved',correlation_id:'thread:fixture',after_seq,review_at:review});
const event=(s,id,correlation_id='thread:fixture')=>s.append({topic_id:'mail:fixture',event_type:'MailObserved',correlation_id,recorded_at:now,idempotency_key:id,payload:{fixture:true}});
const opts={node:'fracta2',now,handlers:[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],admit:async()=>({granted:true,authorization_ref:'test:admission'})};
test('canonical source event wakes existing scheduler once, even across concurrent pulls/reopen; subsequent event retained for next version',async()=>{
 const d=mkdtempSync(join(tmpdir(),'cop-event-wait-')),file=join(d,'journal.sqlite');let a,b,calls=0;
 try{a=open(file);b=open(file);
 assert.equal(registerEventWait(a,wait()).ok,true);
 assert.equal(registerEventWait(b,wait()).value.duplicate,true);
 assert.equal(registerEventWait(a,{...wait(),after_seq:2}).ok,false);
 event(a,'unrelated','thread:other');
 assert.equal(projectEventWait(a,make(),now).status,'waiting');
 const waiting=await pull({...opts,store:a,continuations:[make()],handlerResolver:async()=>{throw Error('must not execute')}});
 assert.equal(waiting.work_executed,0);
 assert.equal(waiting.event_waits[0].status,'waiting');
 const first=event(a,'reply-1');assert.equal(first.ok,true);
 assert.equal(event(b,'reply-1').duplicate,true);
 const handlerResolver=async(_cap,c)=>async()=>{
  calls++;assert.equal(c.event_wait.event_ref,first.event.event_id);
  event(b,'reply-2');return {ok:true,receipt_ref:'artifact:fixture:'+calls,packet_status:'open'};
 };
 const run=s=>pull({...opts,store:s,continuations:[make()],handlerResolver});
 await Promise.all([run(a),run(b)]);assert.equal(calls,1);
 a.close();a=open(file);await run(a);assert.equal(calls,1);
 const consumed=consumedEventWait(a,make());assert.equal(consumed.event_ref,first.event.event_id);
 const cursor=consumed.cursor;
 assert.equal(registerEventWait(a,wait('2',cursor)).ok,true);
 const next=projectEventWait(a,make(2),now);assert.equal(next.status,'eligible');assert.ok(next.cursor>cursor);
 const r=await pull({...opts,store:a,continuations:[make(2)],handlerResolver:async()=>async()=>{calls++;return {ok:true,receipt_ref:'artifact:fixture:2',packet_status:'completed'}}});
 assert.equal(r.work_executed,1);assert.equal(calls,2);assert.equal(a.auditCommitments().ok,true);
 }finally{a?.close();b?.close();rmSync(d,{recursive:true,force:true});}
});
test('expiry, cancellation, unregistered source and refusal do not dispatch',async()=>{
 const s=open(':memory:');try{
 assert.equal(projectEventWait(s,make(),now).status,'unregistered');
 registerEventWait(s,wait());event(s,'reply');
 assert.equal(projectEventWait(s,make(),review).status,'review_required');
 const r=await pull({...opts,store:s,continuations:[make()],admit:async()=>({granted:false}),handlerResolver:async()=>{throw Error('must not execute')}});
 assert.equal(r.work_executed,0);
 assert.equal(cancelEventWait(s,{continuation_id:'fixture-mail',version:'1'}).ok,true);
 assert.equal(projectEventWait(s,make(),now).status,'cancelled');
 const cancelled=await pull({...opts,store:s,continuations:[make()],handlerResolver:async()=>{throw Error('must not execute')}});
 assert.equal(cancelled.work_executed,0);
 assert.equal(cancelled.event_waits[0].status,'cancelled');
 }finally{s.close();}
});

test('cancellation between eligibility and claim prevents a dispatch intent',async()=>{
 const s=open(':memory:');try{
 registerEventWait(s,wait());event(s,'reply');
 const r=await pull({...opts,store:s,continuations:[make()],admit:async()=>{
  cancelEventWait(s,{continuation_id:'fixture-mail',version:'1'});
  return {granted:true,authorization_ref:'test:admission'};
 },handlerResolver:async()=>{throw Error('must not execute')}});
 assert.equal(r.work_executed,0);
 assert.equal(consumedEventWait(s,make()),null);
 assert.equal(s.listTopic('continuation:fixture-mail').some(e=>e.payload?.phase==='dispatch_intent'),false);
 }finally{s.close();}
});


test('shared event predicate enforces exact source/type/correlation/cursor and review boundary',()=>{
 const s=open(':memory:');try{
 const w=wait('1',1);
 event(s,'prior');
 assert.equal(projectEventCondition(s,w,now).status,'waiting');
 event(s,'wrong','thread:other');
 s.append({topic_id:w.source_topic,event_type:'Other',correlation_id:w.correlation_id,recorded_at:now,idempotency_key:'wrong-type',payload:{}});
 assert.equal(projectEventCondition(s,w,now).status,'waiting');
 const match=event(s,'match');
 const observed=projectEventCondition(s,w,now);
 assert.equal(observed.event_ref,match.event.event_id);
 assert.equal(observed.cursor,match.event.topic.seq);
 assert.equal(projectEventCondition(s,w,review).status,'review_required');
 }finally{s.close()}
});

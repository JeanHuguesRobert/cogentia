import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore as open} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {registerEventWait,cancelEventWait,consumedEventWait} from './continuation-event-wait.js';
import {createResidentEventContinuationPull as compose} from './resident-event-continuation-pull.js';
const now='2026-11-29T02:00:00.000Z',review='2026-11-30T02:00:00.000Z';
const c={id:'event-fixture',version:1,status:'active',created_at:now,resumeTo:'capability:fixture',required_capabilities:['fixture']};
const w={continuation_id:c.id,version:'1',source_topic:'mail:fixture',event_type:'MailObserved',correlation_id:'thread:fixture',after_seq:0,review_at:review};
const event=s=>s.append({topic_id:w.source_topic,event_type:w.event_type,correlation_id:w.correlation_id,recorded_at:now,idempotency_key:'fixture:reply',payload:{fixture:true}});
test('resident pull gates registered event waits only, with fresh snapshot, actual claim/settlement and reopen',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'resident-event-pull-')),file=join(dir,'journal.sqlite');
 let s=open(file),other=open(file),calls=0,snapshots=0,admitted=false;
 const local=createContinuationSqliteRepository({registryRoot:dir,dbPath:join(dir,'continuations.sqlite')});
 local.save({...c});local.save({...c,id:'legacy-other'});
 const repository={list(){snapshots++;return local.list()}};
 const worker={handlers:()=>[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],
 admit:async()=>admitted?{granted:true,authorization_ref:'test:explicit'}:{granted:false},
 handlerResolver:async(_cap,cont)=>async()=>{calls++;assert.equal(cont.id,c.id);return {ok:true,receipt_ref:'artifact:fixture',packet_status:'completed'}}};
 const run=(store,extra={})=>compose({store,repository,node:'fracta2',worker})({now,...extra});
 try{
  assert.throws(()=>compose({store:s,repository,node:'fracta2'}),/not_configured/);
  registerEventWait(s,w);
  assert.equal((await run(s,{dryRun:true})).work_executed,0);assert.equal(snapshots,0);
  assert.equal((await run(s)).work_executed,0);
  const e=event(s);assert.equal(e.ok,true);assert.equal(event(other).duplicate,true);
  assert.equal((await run(s)).work_executed,0);assert.equal(calls,0);
  admitted=true;await Promise.all([run(s),run(other)]);assert.equal(calls,1);
  assert.equal(consumedEventWait(s,c).event_ref,e.event.event_id);
  s.close();s=open(file);await run(s);assert.equal(calls,1);
  assert.equal(s.auditCommitments().ok,true);assert.ok(snapshots>=5);
 }finally{s.close();other.close();local.close();rmSync(dir,{recursive:true,force:true})}
});
test('resident pull expiry and cancellation do not call handler',async()=>{
 const s=open(':memory:');try{
 registerEventWait(s,w);event(s);
 const pull=compose({store:s,repository:{list:()=>[c]},node:'fracta2',worker:{
  handlers:()=>[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],
  admit:()=>{throw Error('must not admit')},handlerResolver:()=>{throw Error('must not dispatch')}}});
 assert.equal((await pull({now:review})).work_executed,0);
 cancelEventWait(s,{continuation_id:c.id,version:'1'});
 assert.equal((await pull({now})).work_executed,0);
 }finally{s.close()}
});

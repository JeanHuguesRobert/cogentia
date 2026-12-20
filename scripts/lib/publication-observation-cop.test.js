import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {registerReconciledPublication} from './publication-observation-cop.js';
import {registerEventWait,projectEventWait} from './continuation-event-wait.js';
import {pullReadyContinuations} from './continuation-pull.js';
const text='Public fixture, not a real post';
const source={repository:'owner/repo',path:'essay.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)};
const entry={id:'facebook:pfbid123',platform:'facebook',platform_id:'pfbid123',canonical_url:'https://www.facebook.com/example/posts/pfbid123',status:'published',visibility:'public',source,published_text:text,recorded_at:'2026-12-20T05:00:00.000Z',evidence:{remote_verification:'confirmed',published_text_sha256:createHash('sha256').update(text).digest('hex')}};
const context={observation:{status:'verified',entry},receipt:{entry},topic_id:'publication:fixture',correlation_id:'intent:fixture',observer_ref:'agent:fixture',mandate_ref:'mandate:fixture',principal_ref:'principal:fixture',logical_agent_ref:'agent:fixture',publisher:'fixture author'};
test('verified receipt wakes a real COP event wait once, without embedding public text',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
 const continuation={id:'publication-fixture',version:1,status:'active',created_at:'2026-12-20T05:00:00.000Z',resumeTo:'capability:fixture',required_capabilities:['fixture']};
 const wait={continuation_id:continuation.id,version:'1',source_topic:context.topic_id,event_type:'TraceObservation',correlation_id:context.correlation_id,after_seq:0,review_at:'2099-01-01T00:00:00.000Z'};
 assert(registerEventWait(store,wait).ok);
 assert.equal(projectEventWait(store,continuation,new Date().toISOString()).status,'waiting');
 assert.throws(()=>registerReconciledPublication({...context,store,receipt:{entry:{...entry,source:{...source,commit:'c'.repeat(40)}}}}),/reconciliation_required/);
 const first=registerReconciledPublication({...context,store});
 assert.equal(first.duplicate,false);
 const replay=registerReconciledPublication({...context,store});
 assert.equal(replay.duplicate,true);assert.equal(replay.event_ref,first.event_ref);
 const event=store.listTopic(context.topic_id)[0];
 assert.equal(event.event_type,'TraceObservation');assert.equal(event.payload.cop_originated,false);
 assert.equal(event.correlation_id,context.correlation_id);assert(!JSON.stringify(event).includes(text));
 assert.equal(projectEventWait(store,continuation,new Date().toISOString()).event_ref,first.event_ref);
 let calls=0;
 const options={node:'fracta2',store,continuations:[continuation],now:new Date().toISOString(),
 handlers:[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],
 admit:async()=>({granted:true,authorization_ref:'test:admission'}),
 handlerResolver:async()=>async()=>{calls++;return {ok:true,receipt_ref:'artifact:fixture',packet_status:'completed'}}};
 await pullReadyContinuations(options);await pullReadyContinuations(options);
 assert.equal(calls,1);assert.equal(store.auditCommitments().ok,true);
 }finally{store.close()}
});

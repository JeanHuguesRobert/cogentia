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

test('YouTube bound public metadata wakes the same COP continuation, not a second registry',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 try{
  const id='zWxGO7Vh1s4',channel='UCkKakpGogpj5MvFjwbm8zEw';
  const date='2026-11-22T14:56:43.000Z',title='Fixture public metadata';
  const e={id:'youtube:'+id,platform:'youtube',platform_id:id,canonical_url:'https://www.youtube.com/watch?v='+id,
   status:'published',visibility:'public',title,published_at:date,recorded_at:date,
   source:{kind:'facebook_snapshot',url:'https://www.facebook.com/example/posts/pfbid123',sha256:'c'.repeat(64)},
   evidence:{type:'youtube_bound_draft_and_public_oembed_atom',remote_verification:'confirmed',video_id:id,channel_id:channel,
    public_atom_feed:'https://www.youtube.com/feeds/videos.xml?channel_id='+channel,public_atom_published_at:date,
    public_oembed_http:200,video_sha256:'d'.repeat(64),remote_media_hash_verified:false,bound_at:date}};
  const ctx={...context,store,observation:{status:'verified',entry:e},receipt:{entry:e}};
  const continuation={id:'youtube-fixture',version:1,status:'active',created_at:date,resumeTo:'capability:fixture',required_capabilities:['fixture']};
  assert(registerEventWait(store,{continuation_id:continuation.id,version:'1',source_topic:ctx.topic_id,event_type:'TraceObservation',correlation_id:ctx.correlation_id,after_seq:0,review_at:'2099-01-01T00:00:00.000Z'}).ok);
  for(const changed of [{...e,title:'different'}, {...e,evidence:{...e.evidence,video_sha256:'e'.repeat(64)}}, {...e,evidence:{...e.evidence,remote_media_hash_verified:true}}]){
   assert.throws(()=>registerReconciledPublication({...ctx,receipt:{entry:changed}}),/publication_snapshot_conflict/);
  }
  assert.throws(()=>registerReconciledPublication({...ctx,receipt:{entry:{...e,source:{...e.source,url:e.source.url+'4'}}}}),/reconciliation_required/);
  const first=registerReconciledPublication(ctx);
  assert.equal(first.duplicate,false);
  assert.equal(registerReconciledPublication(ctx).event_ref,first.event_ref);
  const event=store.listTopic(ctx.topic_id)[0];
  assert.equal(event.meta.snapshot_kind,'public_video_metadata');
  assert.equal(event.meta.local_video_sha256,e.evidence.video_sha256);
  assert.equal(event.meta.remote_media_hash_verified,false);
  assert.notEqual(event.meta.snapshot_sha256,event.meta.local_video_sha256);
  assert(!JSON.stringify(event).includes(title));
  assert.equal(projectEventWait(store,continuation,new Date().toISOString()).event_ref,first.event_ref);
  let calls=0;
  const opts={node:'fracta2',store,continuations:[continuation],now:new Date().toISOString(),
   handlers:[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],
   admit:async()=>({granted:true,authorization_ref:'test:admission'}),
   handlerResolver:async()=>async()=>{calls++;return {ok:true,receipt_ref:'artifact:fixture',packet_status:'completed'}}};
  await pullReadyContinuations(opts);await pullReadyContinuations(opts);
  assert.equal(calls,1);assert(store.auditCommitments().ok);
 }finally{store.close()}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createMailCollectionScheduler} from './agent-mail-collection-runtime.js';

test('collection scheduler persists completion and does not replay interrupted work',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 const add=(run,phase)=>store.append({topic_id:'mail:collection:jhn',actor_id:'agent:jhn',
  mandate_ref:'mandate:jhn:john-root',idempotency_key:'test:'+run+':'+phase,
  payload:{profile:'cop.mail-collection/v1',run,phase}});
 let calls=0,published=0;
 add('one','queued');add('interrupted','started');
 const scheduler=createMailCollectionScheduler({store,collect:async job=>{calls++;assert.equal(job.run,'one');return 'staged'},publish:async job=>{assert.equal(job.run,'one');published++}});
 try{
  scheduler.start();
  for(let i=0;i<40&&!store.eventByIdempotency('mail-collect:needs_reconciliation:interrupted');i++)await delay(100);
  scheduler.stop();
  assert.equal(calls,1);assert.equal(published,1);
  assert.ok(store.eventByIdempotency('mail-collect:completed:one'));
  assert.ok(store.eventByIdempotency('mail-collect:collected:one'));
  assert.ok(store.eventByIdempotency('mail-collect:needs_reconciliation:interrupted'));
  scheduler.start();await delay(300);assert.equal(calls,1);
 }finally{scheduler.stop();store.close()}
});

import {runBoundedMailConnections} from './agent-mail-collection-runtime.js';
test('reconnects are bounded and each attempt finishes before the next',async()=>{
 const log=[];let done=false;
 await runBoundedMailConnections({shouldContinue:()=>!done,pause:async ms=>log.push(ms),
  connect:async n=>{try{log.push('open'+n);if(n===0)throw new TypeError('network');done=true}
   finally{log.push('close'+n)}}});
 assert.deepEqual(log,['open0','close0',250,'open1','close1']);
});
test('authorization failures never retry and transport retries stop at three',async()=>{
 let calls=0;
 await assert.rejects(runBoundedMailConnections({shouldContinue:()=>true,pause:async()=>{},
  connect:async()=>{calls++;throw Error('issuer_denied')}}),/issuer_denied/);
 assert.equal(calls,1);calls=0;
 await assert.rejects(runBoundedMailConnections({shouldContinue:()=>true,pause:async()=>{},
  connect:async()=>{calls++;throw Error('jmap_eventsource_failed')}}),/jmap_eventsource_failed/);
 assert.equal(calls,3);
});

test('queued dispatch waits for submission without blocking other work',async()=>{
 const store=createSqliteCopEventStore(':memory:');let calls=[];
 const add=(topic_id,key,payload)=>store.append({topic_id,actor_id:'agent:jhn',
  mandate_ref:'mandate:jhn:john-root',idempotency_key:key,payload});
 add('mail:collection:jhn','q:waiting',{profile:'cop.mail-collection/v1',run:'waiting',phase:'queued',requires_submission:true});
 add('mail:collection:jhn','q:other',{profile:'cop.mail-collection/v1',run:'other',phase:'queued'});
 const scheduler=createMailCollectionScheduler({store,collect:async job=>{calls.push(job.run);return 'waiting'},publish:()=>{}});
 try{
  scheduler.start();
  for(let i=0;i<40&&!calls.length;i++)await delay(100);
  assert.deepEqual(calls,['other']);
  add('packet:mail-child-waiting','mail-dispatch:submitted:waiting',{profile:'cop.mail-send/v1',phase:'submitted'});
  for(let i=0;i<40&&calls.length<2;i++)await delay(100);
  assert.deepEqual(calls,['other','waiting']);
 }finally{scheduler.stop();store.close()}
});

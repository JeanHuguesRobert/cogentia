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

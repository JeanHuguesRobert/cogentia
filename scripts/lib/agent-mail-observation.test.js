import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {mailJoinBinding,mailPacketReferences,parseMailDispatch,mailDispatchHtml} from './agent-mail-references.js';
import {projectMailThread} from './agent-mail-observation.js';
import {createAgentMail} from './agent-mail.js';

const hash=s=>createHash('sha256').update(s).digest('hex');
const run='fixture-mail-01',binding=mailJoinBinding(run),refs=mailPacketReferences(binding);
const receipt='read:'+run,body=JSON.stringify({profile:'cop.mail-dispatch/v1',...refs,receipt});
const root='mandate:jhn:john-root';
function append(store,part){
 const r=store.append({actor_id:'agent:jhn',mandate_ref:root,visibility:'restricted',
  epistemic_status:'observed',...part});
 assert.equal(r.ok,true,r.error);return r.event;
}
function queued(store,expected=hash(body)){
 append(store,{topic_id:'mail:collection:jhn',idempotency_key:'mail-collect:queued:'+run,
  payload:{profile:'cop.mail-collection/v1',run,phase:'queued'}});
 return append(store,{topic_id:binding.child_ref,idempotency_key:'request:'+run,
  payload:{action:'agent.mail.receive',expected}});
}

test('dispatch preserves the machine body and provides only verified internal links',async()=>{
 assert.deepEqual(parseMailDispatch(body)?.binding,binding);
 const html=mailDispatchHtml(body);
 assert.match(html,new RegExp('https://jhn\\.baronsmariani\\.org/cop/agent/mail\\?thread='+refs.thread));
 for(const anchor of ['thread','route','receipt'])assert.ok(html.includes('#'+anchor+'"'));
 for(const invalid of ['hello',body.replace(refs.route,'0'.repeat(64)),
   body.replace(receipt,'read:<script>'),JSON.stringify({...JSON.parse(body),extra:1})])
   assert.equal(mailDispatchHtml(invalid),null);
 let created;
 const mail=createAgentMail({
  credentialBroker:async()=>({password:'fixture'}),
  authorize:async x=>({...x,actor:x.actor??x.agent,authorized:true,principal:'principal:jhn',authorization_id:'test'}),
  getSession:async()=>({primaryAccounts:{'urn:ietf:params:jmap:mail':'account'},accounts:{account:{}}}),
  post:async({methodCalls})=>{
   const [method,data,id]=methodCalls[0];
   if(method==='Email/set'){
    created=data.create.m;
    return {methodResponses:[['Email/set',{created:{m:{id:'m'}}},'e'],
      ['EmailSubmission/set',{created:{s:{id:'s'}}},'s']]};
   }
   const result=method==='Identity/get'?{list:[{id:'identity',email:binding.from}]}:
    {list:[{id:'draft',role:'drafts'}]};
   return {methodResponses:[[method,result,id]]};
  }
 });
 await mail.send({from:binding.from,to:binding.to,subject:'Test',body,correlation_id:'fixture'});
 assert.equal(created.bodyValues.p1.value,body);
 assert.equal(created.textBody[0].partId,'p1');
 assert.equal(created.htmlBody[0].partId,'p2');
 assert.equal(created.bodyValues.p2.value,html);
});

test('thread projection distinguishes a queued request, a proven read and a verified join',t=>{
 const store=createSqliteCopEventStore(':memory:');t.after(()=>store.close());
 assert.equal(projectMailThread(store,refs.thread),null);
 const request=queued(store);
 assert.equal(projectMailThread(store,refs.thread).receipt_status,'pending');
 const checkpoint=append(store,{topic_id:binding.child_ref,actor_id:binding.recipient_ref,
  idempotency_key:'mail-inbox:'+hash(JSON.stringify([refs.route,receipt])),
  payload:{profile:'cop.mail-inbox/v1',...refs,receipt,body_sha256:hash(body)}});
 const result=append(store,{topic_id:binding.child_ref,idempotency_key:receipt,
  parent_event_ids:[request.event_id,checkpoint.event_id],
  payload:{profile:'cop.continuation-dispatch/v1',phase:'handler_completed',
   parent_packet_status:'completed',digest:hash(body)}});
 const read=projectMailThread(store,refs.thread);
 assert.equal(read.receipt_status,'recorded');assert.equal(read.join_status,'pending');
 append(store,{topic_id:binding.parent_ref,idempotency_key:'done:'+run,
  parent_event_ids:[result.event_id],
  payload:{profile:'cop.mail-join/v1',phase:'delivery_verified',digest:hash(body)}});
 assert.equal(projectMailThread(store,refs.thread).join_status,'delivery_verified');
 assert.equal(projectMailThread(store,'not-a-thread'),null);
});

test('a mismatched request cannot be displayed as a verified thread',t=>{
 const store=createSqliteCopEventStore(':memory:');t.after(()=>store.close());
 queued(store,'0'.repeat(64));
 assert.throws(()=>projectMailThread(store,refs.thread),/evidence_unverified/);
});

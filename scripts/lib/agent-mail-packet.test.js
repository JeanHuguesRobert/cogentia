import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {linkPacketChild,registerParentJoin,projectParentJoin}
  from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';
import {createMailPacketBridge} from './agent-mail-packet.js';
import {createAgentMail} from './agent-mail.js';

const parent_ref='continuation:ctn_parent_001',join_id='review-01';
const [a,b]=['continuation:ctn_child_a_001','continuation:ctn_child_b_001'];
const from='john-worker@mail.fractavolta.com',to='john@mail.fractavolta.com';
const binding={principal:'principal:jhn',project:'project:a',twin:'twin:test',
  parent_ref,join_id,child_ref:a,sender_ref:'agent:worker',recipient_ref:'agent:john',from,to};

function source(s,child,id,status='completed'){
  const r=s.append({topic_id:child,event_type:'cop.event/v1',actor_id:'agent:test',
    subject_ref:child,visibility:'restricted',epistemic_status:'decided',idempotency_key:id,
    payload:{profile:'cop.continuation-dispatch/v1',phase:'handler_completed',
      continuation_id:child.slice(13),parent_packet_status:status,private_note:'do not copy'}});
  assert.equal(r.ok,true);
}
function setup(s){
  for(const child_ref of [a,b])assert.equal(linkPacketChild(s,{parent_ref,child_ref}).ok,true);
  assert.equal(registerParentJoin(s,{parent_ref,join_id,mode:'allSettled'}).ok,true);
  source(s,a,'first');source(s,b,'second','failed');
}

// Real agent.mail serialization, local JMAP fixture. No credentials or network.
function fixture(){
  let message;
  const mail=createAgentMail({
    credentialBroker:async()=>({password:'fixture'}),
    authorize:async x=>({...x,actor:x.actor??x.agent,authorized:true,
      principal:'principal:jhn',authorization_id:'test'}),
    getSession:async()=>({primaryAccounts:{'urn:ietf:params:jmap:mail':'account'},accounts:{account:{}}}),
    post:async({methodCalls})=>{
      const [method,data,id]=methodCalls[0];
      if(method==='Email/set'){
        message={...data.create.m,id:'item1'};
        return {methodResponses:[['Email/set',{created:{m:{id:'item1'}}},'e'],
          ['EmailSubmission/set',{created:{s:{id:'submitted'}}},'s']]};
      }
      const result={
        'Identity/get':{list:[{id:'sender',email:from}]},
        'Mailbox/get':{list:[{id:'inbox',role:'inbox'},{id:'drafts',role:'drafts'}]},
        'Email/query':{ids:['item1']},'Email/get':{list:[message]}
      }[method];
      return {methodResponses:[[method,result,id]]};
    }
  });
  return {mail,read:async()=> (await mail.receive({agent:to})).messages[0]};
}

test('two replies, partial failure, restart after notification and duplicate delivery',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'mail-cop-')),path=join(dir,'events.sqlite');
  let s=createSqliteCopEventStore(path),calls=0;
  t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});
  setup(s);
  const {mail,read}=fixture();
  const make=(child_ref,authorize=()=>true)=>createMailPacketBridge({
    binding:{...binding,child_ref},store:s,mail,authorize,
    execute:async view=>{
      calls++;assert.equal(view.failed,1);assert.equal(view.completed,2);
      return {ok:true,receipt_ref:'review:report'};
    }
  });
  const first=make(a);
  assert.equal((await first.send('first')).status,'submitted_not_delivery_verified');
  const msg=await read();
  assert.ok(Buffer.byteLength(msg.text)<512);
  assert.doesNotMatch(msg.text,/do not copy|principal:jhn|ctn_parent/);
  assert.equal((await first.accept(msg)).status,'waiting');
  assert.equal(calls,0);
  const second=make(b,(_,action)=>action!=='resume');
  assert.equal(first.thread,second.thread);
  await second.send('second');
  const reply=await read();
  await assert.rejects(second.accept(reply),/not_authorized/);
  assert.equal(calls,0);
  s.close();s=createSqliteCopEventStore(path);
  const recovered=await make(b).accept(reply);
  assert.equal(recovered.duplicate,true);
  assert.equal(recovered.status,'parent_resumed');
  assert.equal((await make(b).accept(reply)).status,'already_resumed');
  assert.equal(calls,1);
  assert.equal(s.auditCommitments().ok,true);
});

test('reject wrong project, wrong child, wrong mailbox, unknown receipts and malformed mail',async t=>{
  const store=createSqliteCopEventStore(':memory:');t.after(()=>store.close());setup(store);
  const {mail,read}=fixture();
  const make=overrides=>createMailPacketBridge({binding:{...binding,...overrides},
    store,mail,authorize:()=>true,execute:async()=>assert.fail()});
  const base=make();
  await base.send('first');const msg=await read();
  for(const other of [{project:'project:b'},{principal:'principal:b'},{recipient_ref:'agent:other'},{child_ref:b}]){
    await assert.rejects(make(other).accept(msg),/route_mismatch/);
  }
  await assert.rejects(base.accept({...msg,to:[]}),/route_mismatch/);
  for(const receipt of ['second','unknown']){
    await assert.rejects(base.accept({...msg,text:msg.text.replace('first',receipt)}),/missing_child_receipt/);
  }
  for(const text of ['?','é'.repeat(600)])await assert.rejects(base.accept({text}),/invalid_mail_packet/);
  assert.equal(projectParentJoin(store,{parent_ref,join_id}).completed,0);
});

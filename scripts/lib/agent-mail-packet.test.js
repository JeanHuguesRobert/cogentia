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

function source(s,child,id,status='completed',causal_refs=[]){
  const r=s.append({topic_id:child,event_type:'cop.event/v1',actor_id:'agent:test',
    subject_ref:child,visibility:'restricted',epistemic_status:'decided',idempotency_key:id,causal_refs,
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

test('dispatch before receipt, cold restart, scoped checkpoint and one resume',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'dispatch-')),path=join(dir,'events.sqlite');
  let s=createSqliteCopEventStore(path),calls=0;
  t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});
  assert.ok(linkPacketChild(s,{parent_ref,child_ref:a}).ok);
  assert.ok(registerParentJoin(s,{parent_ref,join_id}).ok);
  const make=(over={},deny='')=>createMailPacketBridge({binding:{...binding,...over},store:s,
    authorize:(_,action)=>action!==deny,execute:async()=>{calls++;return {ok:true,receipt_ref:'done'}}});
  const d=await make().prepareDispatch('late');
  const msg={id:'m1',text:d.body,from:[{email:from}],to:[{email:to}]};
  await assert.rejects(make().stageDispatch(msg,'other'),/dispatch_mismatch/);
  await assert.rejects(make().stageDispatch({...msg,to:[]},'late'),/dispatch_mismatch/);
  const first=await make().stageDispatch(msg,'late');
  assert.equal(first.duplicate,false);
  assert.equal((await make().retryDispatch('late')).status,'waiting_for_receipt');
  s.close();s=createSqliteCopEventStore(path);
  for(const other of [{principal:'principal:b'},{project:'project:b'}])
    await assert.rejects(make(other).retryDispatch('late'),/missing_mail_checkpoint/);
  source(s,a,'late','completed',[s.eventByIdempotency(first.checkpoint).event_id]);
  await assert.rejects(make({},'verify').retryDispatch('late'),/receipt_unverified/);
  await assert.rejects(make({},'resume').retryDispatch('late'),/not_authorized/);
  assert.equal(calls,0);
  assert.equal((await make().retryDispatch('late')).status,'parent_resumed');
  assert.equal((await make().stageDispatch({...msg,id:'m2'},'late')).duplicate,true);
  assert.equal((await make().retryDispatch('late')).status,'already_resumed');
  assert.equal(calls,1);
  assert.equal(s.eventByIdempotency(first.checkpoint).payload.message_id,'m1');
});

test('bounded observation catches a separate commit and rechecks authorization',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wait-mail-')),path=join(dir,'events.sqlite');
  const store=createSqliteCopEventStore(path),writer=createSqliteCopEventStore(path);
  t.after(()=>{writer.close();store.close();rmSync(dir,{recursive:true,force:true});});
  assert.ok(linkPacketChild(store,{parent_ref,child_ref:a}).ok);
  assert.ok(registerParentJoin(store,{parent_ref,join_id}).ok);
  let allowed=true,calls=0;
  const bridge=createMailPacketBridge({binding,store,
    authorize:(_,action)=>action!=='observe'||allowed,
    execute:async()=>{calls++;return {ok:true,receipt_ref:'done'}}});
  const d=await bridge.prepareDispatch('late');
  const saved=await bridge.stageDispatch({id:'m1',text:d.body,from:[{email:from}],to:[{email:to}]},'late');
  await assert.rejects(bridge.retryDispatch('late',{waitMs:30001}),/invalid_dispatch_wait/);
  const controller=new AbortController();
  const waiting=bridge.retryDispatch('late',{waitMs:2000,signal:controller.signal});
  setTimeout(()=>controller.abort(),10);
  await assert.rejects(waiting,{name:'AbortError'});
  assert.equal((await bridge.retryDispatch('late',{waitMs:5})).status,'waiting_for_receipt');
  const rejected=bridge.retryDispatch('late',{waitMs:2000});
  setTimeout(()=>{
    allowed=false;
    source(writer,a,'late','completed',[writer.eventByIdempotency(saved.checkpoint).event_id]);
  },20);
  await assert.rejects(rejected,/not_authorized/);
  assert.equal(projectParentJoin(store,{parent_ref,join_id}).ready,false);
  allowed=true;
  assert.equal((await bridge.retryDispatch('late')).status,'parent_resumed');
  assert.equal(calls,1);
});

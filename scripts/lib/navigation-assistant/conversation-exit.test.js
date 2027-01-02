import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTabMemoryStore,tabMemoryRef} from './tab-memory.js';
import {createNavigatorTurnObserver} from './cognitive-navigator.js';
import {prepareConversationExit,executeConversationExit,conversationExitDecision} from './conversation-exit.js';

const url='https://chatgpt.com/c/00000000-0000-0000-0000-000000000001';
const target={browser_id:'fixture',tab_id:7,exact_url:url,conversation_ref:tabMemoryRef('fixture',{id:7,url})};
const ref=target.conversation_ref;
const base={status:'observed',browser_id:'fixture',tab_id:7,conversation_ref:ref,user_key:'user-final',response_ids:['reply-final']};
const generating={...base,state:'generating'},complete={...base,state:'completed_observed'};
function fixture(t,opts={}){
 const root=mkdtempSync(join(tmpdir(),'conversation-exit-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const memory=createTabMemoryStore(root);
 memory.patch(ref,{revision:0,patch:{summary:'Handed off',work_ref:'https://github.com/example/work/issues/1'},declared_author:'Fixture'});
 const arm=(boundary=generating)=>prepareConversationExit({memory,target,boundary,checkpointRef:'https://github.com/example/work/issues/1#issuecomment-1',revision:memory.read(ref).revision});
 let tabs=[{id:7,url},{id:8,url:'https://example.org/other'}],calls=[];
 const session={
  async withTabLease(b,id,fn){assert.equal(b,'fixture');assert.equal(id,7);return fn(this);},
  async call(m,p){
   calls.push(m);
   if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:opts.version??'1.0.39'}]};
   if(m==='tabs.list')return {tabs};
   if(m==='page.evaluate'){
    if(p.code.includes('function readRenderedTurnBoundary'))return {tab:{id:7,url},value:opts.recheck??complete};
    return {value:{ok:true,composer_present:true,composer_blank:!opts.draft,generating:false,stable_composer:true,send_failure_visible:false}};
   }
   assert.equal(m,'tabs.close');assert.equal(p.tabId,7);assert.equal(p.expectedUrl,url);
   assert.equal(memory.read(ref).value.conversation_exit.state,'dispatching');
   if(opts.fail)throw Error('gateway_timeout');
   if(!opts.stillPresent)tabs=tabs.filter(x=>x.id!==7);
   return {closedTabId:7};
  }
 };
 return {memory,arm,session,calls,tabs:()=>tabs,run:(boundary=complete,admittedSession=session)=>executeConversationExit({memory,ref,boundary,admittedSession})};
}
test('arms only the active user turn, preserving the existing checkpoint',t=>{
 const f=fixture(t);
 assert.throws(()=>f.arm(complete),/exit_boundary_not_current/);
 const saved=f.arm();assert.equal(saved.value.summary,'Handed off');assert.equal(saved.value.ready_to_close,true);
 assert.equal(saved.value.conversation_exit.user_key,'user-final');
 assert.throws(()=>f.arm(),/exit_already_pending/);
});
test('waiting and observation-only never close a tab',async t=>{
 const f=fixture(t);f.arm();
 assert.equal((await f.run(generating)).status,'waiting');
 assert.equal((await executeConversationExit({memory:f.memory,ref,boundary:complete})).status,'ready');
 assert.deepEqual(f.calls,[]);
});
test('completed matching Turn closes exactly one tab and preserves the archive',async t=>{
 const f=fixture(t);f.arm();
 assert.deepEqual(await f.run(),{status:'closed',closedTabId:7});
 assert.deepEqual(f.tabs().map(x=>x.id),[8]);
 const saved=f.memory.read(ref).value;
 assert.equal(saved.conversation_disposition,'archive');assert.equal(saved.ready_to_close,false);
 assert.equal(saved.work_ref,'https://github.com/example/work/issues/1');
 assert.equal(saved.conversation_exit.state,'closed');
 assert.equal((await f.run()).status,'not_pending');
 assert.equal(f.calls.filter(m=>m==='tabs.close').length,1);
});
test('a later user turn or a different response cancels the intent',async t=>{
 for(const change of [{user_key:'new-user'},{response_ids:['other-response']}]){
  const f=fixture(t);f.arm();assert.equal((await f.run({...complete,...change})).status,'cancelled');
  assert.equal(f.memory.read(ref).value.conversation_exit.state,'cancelled');
  assert.deepEqual(f.calls,[]);
 }
});
test('unconfirmed target, incomplete boundary and missing IDs do not qualify',t=>{
 const f=fixture(t),intent=f.arm().value.conversation_exit;
 assert.equal(conversationExitDecision(intent,{...complete,tab_id:8}),'target_unconfirmed');
 assert.equal(conversationExitDecision(intent,{...complete,user_key:null}),'boundary_unconfirmed');
 assert.equal(conversationExitDecision(intent,{...complete,response_ids:[]}),'waiting');
});
test('a draft or changed final Turn under the lease prevents dispatch',async t=>{
 for(const opts of [{draft:true},{recheck:{...complete,user_key:'later'}}]){
  const f=fixture(t,opts);f.arm();assert.equal((await f.run()).status,'not_dispatched');
  assert(!f.calls.includes('tabs.close'));assert.equal(f.memory.read(ref).value.conversation_exit.state,'waiting');
 }
});
test('uncertain receipt is durable, not an archive, and never retried',async t=>{
 for(const opts of [{fail:true},{stillPresent:true}]){
  const f=fixture(t,opts);f.arm();assert.equal((await f.run()).status,'close_unknown');
  assert.equal(f.memory.read(ref).value.conversation_disposition,undefined);
  assert.equal((await f.run()).status,'not_pending');
  assert.equal(f.calls.filter(m=>m==='tabs.close').length,1);
 }
});

test('resident observer prioritizes the pending exit, persists readiness, never dispatches without authority',async t=>{
 const f=fixture(t);f.arm();
 let boundary=generating;const calls=[];
 const observer=createNavigatorTurnObserver({memory:f.memory,waitMs:0,connect:async()=>({
  async withTabLease(_b,_id,fn){return fn(this);},
  async call(m,p){
   calls.push(m);
   if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.39'}]};
   if(m==='tabs.list')return {tabs:[{id:7,url}]};
   assert.equal(m,'page.evaluate');return {tab:{id:7,url},value:boundary};
  },close(){}
 })});
 await observer.cycle();assert.equal(observer.status().last_outcome,'exit_waiting');
 boundary=complete;await observer.cycle();
 assert.equal(observer.status().last_outcome,'exit_ready');
 assert.equal(f.memory.read(ref).value.conversation_exit.state,'ready');
 const revision=f.memory.read(ref).revision;
 await observer.cycle();assert.equal(f.memory.read(ref).revision,revision);
 assert(!calls.includes('tabs.close'));
 boundary={...complete,user_key:'next-turn'};await observer.cycle();
 assert.equal(observer.status().last_outcome,'exit_cancelled');
 assert.equal(f.memory.read(ref).value.conversation_exit.state,'cancelled');
});

test('legacy native close cannot consume an exit without URL revalidation',async t=>{
 const f=fixture(t,{version:'1.0.38'});f.arm();
 assert.deepEqual(await f.run(),{status:'not_dispatched',reason:'exit_native_close_not_qualified'});
 assert(!f.calls.includes('tabs.close'));
});

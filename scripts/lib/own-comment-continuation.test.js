import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore as open} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {registerOwnCommentWait,observeOwnCommentWait,verifyOwnCommentForReconciliation} from './own-comment-continuation.js';
import {projectEventWait} from './continuation-event-wait.js';
import {pullReadyContinuations} from './continuation-pull.js';
import {reconcileOwnCommentJournal} from '../../../ubikia/src/publication/appearance-journal.js';
const parent='https://www.facebook.com/library/posts/123',publisher='https://www.facebook.com/fixture';
const original='Original fixture draft',final='Final fixture human correction';
const epoch='a'.repeat(32),target={browser_instance_id:'fixture-browser',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
const request={request_id:'fixture-compose',capability:'browser.form.fill',execution_budget:{max_internal_effects:1,max_external_effects:0},input:{arguments:{semantic_role:'facebook.comment-composer',field_kind:'contenteditable',browser_instance_id:target.browser_instance_id,tab_id:7,element_target:target,expected_url:parent,text:original}}};
const result={ok:true,status:'completed',request_id:request.request_id,text:JSON.stringify({ok:true,submitted:false,tab_id:7,element_target:target,inserted_length:original.length}),accounting:{internal_effects:1,external_effects:0},canonical_accounting:{mandate_ref:'mandate:jhn:form-assist'}};
const scope={platform:'facebook',parent_url:parent,publisher_url:publisher,publisher:'Fixture author',observed_by:'fixture observer'};
const now=new Date().toISOString(),review_at='2099-01-01T00:00:00.000Z';
const id='fixture-comment',version='1',source_ref='priv:fixture-composition';
const cont={id,version:1,status:'active',created_at:now,resumeTo:'capability:fixture',required_capabilities:['fixture']};
const binding={verified:true,request_id:request.request_id,proof_ref:'priv:fixture-final',final_text:final,known_comment_url:parent+'?comment_id=456',confirmed_at:now};
const register=store=>registerOwnCommentWait({store,id,version,review_at,source_ref,request,result,scope});
const resolveEvidence=async ref=>{assert.equal(ref,source_ref);return {request,result,scope,final_binding:binding}};
function session(value,methods=[]){return {withTabLease:async(browser,tab,fn)=>{
 assert.equal(browser,target.browser_instance_id);assert.equal(tab,7);
 return fn({call:async(method,params)=>{
  methods.push(method);
  if(method==='tabs.list')return {tabs:[{id:7,url:parent}]};
  assert.equal(method,'page.evaluate');assert.equal(params.expectedUrl,parent);assert(params.code.includes(final));
  return {tab:{id:7,url:parent},value};
 }});
}}}
const published={status:'observed',parent_url:parent,publisher_url:publisher,published_comment:true,canonical_url:binding.known_comment_url,platform_id:'456',text:final,public_audience:false};
const run=(store,extra={})=>observeOwnCommentWait({store,id,version,resolveEvidence,session:session(published),now,...extra});
test('confirmed composition, same-tab read without navigation, reopen, admission and single dispatch',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'comment-wait-'));let store,calls=0,writes=0;
 try{
  const path=join(dir,'journal.sqlite');store=open(path);
  assert(register(store).ok);assert(register(store).value.duplicate);
  assert.equal(projectEventWait(store,cont,now).status,'waiting');
  store.close();store=open(path);
  const methods=[];
  const observed=await run(store,{session:session(published,methods)});
  assert.equal(observed.status,'observed');assert.equal(observed.lifecycle?.state,'published');assert.equal(observed.duplicate,false);
  assert.deepEqual(methods,['tabs.list','page.evaluate']);
  store.close();store=open(path);
  assert.equal((await run(store)).duplicate,true);
  const e=store.listTopic(projectEventWait(store,cont,now).source_topic)[0];
  assert.equal(e.event_type,'OwnCommentObserved');assert.equal(e.visibility,'restricted');
  for(const secret of [parent,publisher,original,final])assert(!JSON.stringify(e).includes(secret));
  const state={public:{visibility:'public',revision:'p1',files:[]},restricted:{visibility:'restricted',revision:'r1',files:[]}};
  const custody={read:async()=>structuredClone(state),append:async plan=>{
   writes++;assert.equal(plan.visibility,'restricted');
   state.restricted.files.push({path:plan.path,text:plan.text});state.restricted.revision='r2';
   return {ok:true,revision:'r2'};
  }};
  const options={store,continuations:[cont],now,node:'fracta2',handlers:[{id:'handler:fixture',node:'fracta2',available:true,capabilities:['fixture']}],
   handlerResolver:async(_cap,c)=>async()=>{
    calls++;
    const verified=await verifyOwnCommentForReconciliation({store,id,version,event_ref:c.event_wait.event_ref,session:session(published),resolveEvidence,now});
    assert.equal(verified.status,'verified');
    const written=await reconcileOwnCommentJournal(verified.observation,custody,{write:true});
    assert.equal(written.status,'reconciled');
    assert.equal((await reconcileOwnCommentJournal(verified.observation,custody,{write:true})).status,'already_recorded');
    return {ok:true,receipt_ref:'artifact:fixture',packet_status:'completed'};
   }};
  await pullReadyContinuations({...options,admit:async()=>({granted:false})});assert.equal(calls,0);assert.equal(writes,0);
  const admit=async()=>({granted:true,authorization_ref:'test:admission'});
  await pullReadyContinuations({...options,admit});assert.equal(calls,1);
  store.close();store=open(path);await pullReadyContinuations({...options,store,admit});assert.equal(calls,1);
  assert(store.auditCommitments().ok);assert.equal(writes,1);assert.deepEqual(state.public.files,[]);
 }finally{store?.close();rmSync(dir,{recursive:true,force:true})}
});
test('unconfirmed receipt, wrong scope, absent binding, historical/wrong locator and draft cannot wake',async()=>{
 const store=open(':memory:');try{
  assert.throws(()=>registerOwnCommentWait({store,id,version,review_at,source_ref,request,result:{...result,ok:false},scope}),/unconfirmed/);
  assert(register(store).ok);
  assert.equal((await run(store,{resolveEvidence:async()=>({request,result,scope})})).reason,'final_binding_unconfirmed');
  assert.equal((await run(store,{session:session({...published,canonical_url:parent+'?comment_id=999'})})).status,'waiting');
  assert.equal((await run(store,{session:session({...published,published_comment:false})})).status,'waiting');
  await assert.rejects(run(store,{resolveEvidence:async()=>({request,result,scope:{...scope,publisher:'Different'},final_binding:binding})}),/composition_conflict/);
  assert.equal(projectEventWait(store,cont,now).status,'waiting');
 }finally{store.close()}
});

test('consumer rejects wrong event or changed final binding before custody',async()=>{
 const store=open(':memory:');try{
  assert(register(store).ok);const e=await run(store);
  const input={store,id,version,event_ref:e.event_ref,session:session(published),resolveEvidence,now};
  await assert.rejects(verifyOwnCommentForReconciliation({...input,event_ref:'wrong'}),/event_mismatch/);
  const changed={...binding,proof_ref:'priv:another'};
  await assert.rejects(verifyOwnCommentForReconciliation({...input,resolveEvidence:async()=>({request,result,scope,final_binding:changed})}),/observation_conflict/);
 }finally{store.close()}
});

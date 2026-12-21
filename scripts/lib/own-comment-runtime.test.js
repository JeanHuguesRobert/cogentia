import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createFsArtifactStore} from '../../../inseme/packages/cop-core/src/cop-event-artifacts.js';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {createResidentEventContinuationPull} from './resident-event-continuation-pull.js';
import {createOwnCommentRuntime} from './own-comment-runtime.js';
const parent='https://www.facebook.com/library/posts/123',publisher='https://www.facebook.com/fixture';
const original='Original fixture draft',final='Final fixture human correction';
const epoch='a'.repeat(32),target={browser_instance_id:'fixture-browser',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
const request={request_id:'fixture-compose',capability:'browser.form.fill',execution_budget:{max_internal_effects:1,max_external_effects:0},input:{arguments:{semantic_role:'facebook.comment-composer',field_kind:'contenteditable',browser_instance_id:target.browser_instance_id,tab_id:7,element_target:target,expected_url:parent,text:original}}};
const result={ok:true,status:'completed',request_id:request.request_id,text:JSON.stringify({ok:true,submitted:false,tab_id:7,element_target:target,inserted_length:original.length}),accounting:{internal_effects:1,external_effects:0},canonical_accounting:{mandate_ref:'mandate:jhn:form-assist'}};
const scope={platform:'facebook',parent_url:parent,publisher_url:publisher,publisher:'Fixture author',observed_by:'fixture observer'};
const locator=parent+'?comment_id=456';
const published={status:'observed',parent_url:parent,publisher_url:publisher,published_comment:true,canonical_url:locator,platform_id:'456',text:final,public_audience:false};
test('real continuation repository + durable private evidence + scoped gateway + resident COP + actual Ubikia engine',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'own-comment-runtime-'));
 let store,repository,runtime,allow=false,closed=false,gesture=null,reads=0,writes=0,opens=0;
 const review_at=new Date(Date.now()+120000).toISOString();
 const state={public:{visibility:'public',revision:'p1',files:[]},restricted:{visibility:'restricted',revision:'r1',files:[]}};
 const custody={read:async()=>structuredClone(state),append:async plan=>{
  writes++;assert.equal(plan.visibility,'restricted');state.restricted.files.push({path:plan.path,text:plan.text});state.restricted.revision='r2';return {ok:true,revision:'r2'};
 }};
 const artifacts=createFsArtifactStore({rootDir:join(dir,'private-artifacts')});
 function reopen(){
  store?.close();repository?.close();
  store=createSqliteCopEventStore(join(dir,'cop.sqlite'));
  repository=createContinuationSqliteRepository({registryRoot:dir,dbPath:join(dir,'continuations.sqlite')});
  runtime=createOwnCommentRuntime({store,repository,artifacts,custody,
   authorize:async a=>['enroll','observe'].includes(a.operation)||allow?{granted:true,authorization_ref:'fixture:'+a.operation}:{granted:false},
   openSession:async()=>{opens++;assert(!closed,'no live browser after observation');
    return {close(){},withTabLease:async(browser,tab,fn)=>{
     assert.equal(browser,target.browser_instance_id);assert.equal(tab,7);
     return fn({call:async(method,params)=>{
      if(method==='tabs.list')return {tabs:[{id:7,url:parent}]};
      assert.equal(method,'page.evaluate');assert.equal(params.expectedUrl,parent);
      const code=params.code;
      let value;
      if(code.includes('armOwnCommentGesture'))value={status:'armed',ref:request.request_id};
      else if(code.includes('w.read()'))value=gesture??{status:'waiting',reason:'human_gesture_not_observed'};
      else if(code.includes('w.dispose()'))value={status:'disposed'};
      else{reads++;assert(code.includes(final));value=published}
      return {tab:{id:7,url:parent},value};
     }})
    }}
   }});
 }
 t.after(()=>{store?.close();repository?.close();rmSync(dir,{recursive:true,force:true})});
 reopen();
 const enrolled=await runtime.enroll({request,result,scope,review_at});assert.equal(enrolled.status,'armed');
 assert.equal(repository.list().length,1);assert.equal((await runtime.enroll({request,result,scope,review_at})).id,enrolled.id);
 assert.equal(repository.list().length,1);
 assert.equal((await runtime.observePending()).findings[0].reason,'human_gesture_not_observed');
 gesture={status:'candidate',ref:request.request_id,final_text:final,known_comment_url:locator,platform_id:'456',
   gesture_at:new Date().toISOString(),observed_at:new Date().toISOString(),method:'same-editor-trusted-enter-new-own-comment'};
 reopen();
 const cycle=await createResidentEventContinuationPull({store,repository,node:'fracta2',worker:runtime})();
 assert.equal(cycle.source_observation.findings[0].status,'observed');assert.equal(cycle.work_executed,0);assert.equal(reads,1);
 const snapshot=JSON.stringify(store.replay());for(const secret of [parent,publisher,original,final,locator])assert(!snapshot.includes(secret));
 closed=true;reopen();const count=opens;
 const pull=()=>createResidentEventContinuationPull({store,repository,node:'fracta2',worker:runtime})();
 assert.equal((await pull()).work_executed,0);assert.equal(writes,0);
 allow=true;const first=await pull();assert.equal(first.work_executed,1,JSON.stringify(first));assert.equal(writes,1);
 assert.equal(opens,count);assert.equal(reads,1);
 reopen();assert.equal((await pull()).work_executed,0);assert.equal(writes,1);assert.equal(opens,count);
 assert.deepEqual(state.public.files,[]);assert.equal(JSON.parse(state.restricted.files[0].text).text_snapshot,final);assert(store.auditCommitments().ok);
});

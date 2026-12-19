import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {listTabs,evaluateInTab} from '../../ops/navigation-assistant.js';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {receiveEditorialBatch,readEditorialPayload} from './editorial-intake.mjs';
import {collectEditorialOutbox} from './editorial-navigation.mjs';
import {prepareEditorialWork} from './editorial-source-resolution.mjs';
import {editorialContext} from './editorial-profiles.mjs';
import {createEditorialJudgmentHandler} from './editorial-judgment-handler.mjs';
import {editorialProposalContract} from './editorial-proposal-contract.mjs';
import {inspectProposalBinding,bindAdmittedProposal} from '../continuation-proposal-binding.mjs';
import {readEditorialResults} from './editorial-result.mjs';
import {pullReadyContinuations} from '../continuation-pull.js';
import {createSqliteCopEventStore} from '../../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
const cases=[
 {book_id:'privai',url:'https://privai.acorsica.org/book.html',table:false},
 {book_id:'rise-and-fall',url:'https://riseandfall.baronsmariani.org/ressources/gaffory-annuaire.html',table:true}
];
for(const fixture of cases)test('live EDIT: '+fixture.book_id,{skip:process.env.LBF_EDIT_LIVE!=='1',timeout:45000},async()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-live-'));
 const url=fixture.url+'?edit=1';
 const browser=spawn(process.env.CHROMIUM||'chromium',['--headless','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+root,url],{stdio:'ignore'});
 let repo;
 try{
  let tab;
  const deadline=Date.now()+22000;
  while(Date.now()<deadline){
   try{
    const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];
    tab=(await listTabs('http://127.0.0.1:'+port)).find(t=>t.url===url);
    if(tab&&await evaluateInTab(tab,"Boolean(document.querySelector('#lbf-edit'))"))break;
   }catch{}
   tab=null;await delay(200);
  }
  assert.ok(tab,'published EDIT control ready');
  const batch=await evaluateInTab(tab,`(()=>{
   const q=k=>document.querySelector('#lbf-edit [data-'+k+']');
   if(${fixture.table}){
     const button=document.querySelector('[data-wiki-edit-table="table-1"]');
     if(!button)throw Error('table control absent');button.click();
   }else{
     const p=document.querySelector('article.chapter[id] .chapter-content p');
     if(!p)throw Error('chapter paragraph absent');
     const range=document.createRange();range.selectNodeContents(p);
     getSelection().removeAllRanges();getSelection().addRange(range);q('edit').click();
   }
   if(q('panel').hidden)throw Error('capture failed');
   q('panel').querySelector('textarea').value='REALITY TEST SYNTHETIC — do not modify any source';
   q('add').click();
   if(window.__lbfEditorialOutbox.pendingBatch().notes.length)throw Error('unrequested transmission');
   q('send').click();
   return window.__lbfEditorialOutbox.pendingBatch();
  })()`);
  assert.equal(batch.notes.length,1);const target=batch.notes[0].target;
  assert.equal(target.book,fixture.book_id);
  assert.equal(target.source.repository,'JeanHuguesRobert/barons-Mariani');
  assert.match(target.source.revision,/^[a-f0-9]{40}$/);
  if(fixture.table)assert.deepEqual(target.object,{type:'table',id:'table-1'});
  else assert.equal(target.object,undefined);
  repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'isolated.sqlite')});
  const profile={book_id:fixture.book_id,readers:[fixture.url]};
  const context=process.env.LBF_EDIT_REGISTRY?editorialContext(profile):{book_id:fixture.book_id,reader_urls:profile.readers,origin_ref:'isolated-test',owner_ref:'isolated-owner',work_ref:'isolated-work'};
  // Real browser and real CPS store. The lease adapter is deliberately local;
  // the existing separate gateway integration tests cover the network transport.
  const session={async withTabLease(browserId,tabId,fn){return fn({async call(method,p){
    assert.equal(method,'page.evaluate');assert.equal(p.expectedUrl,url);
    return {tab:{id:tabId,url},value:await evaluateInTab(tab,p.code)};
  }});}};
  const result=await collectEditorialOutbox({session,browserId:'isolated-fixture',tabId:1,expectedUrl:url,profiles:[profile],
    receive:(b,p)=>{assert.equal(p,profile);return receiveEditorialBatch(b,{repository:repo,context});}});
  assert.deepEqual(result,{ok:true,status:'received_and_returned',received:1,returned:1});
  assert.equal(repo.list().length,1);
  assert.deepEqual(readEditorialPayload(repo,repo.list()[0].id).target.object,target.object);
  assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingBatch().notes.length'),0);
  assert.equal(await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-list]').textContent.includes('Reçue par Cogentia')"),true);
  if(process.env.LBF_EDIT_REGISTRY){
    const work=prepareEditorialWork({registry:process.env.LBF_EDIT_REGISTRY,repository:repo,id:repo.list()[0].id,book:fixture.book_id});
    assert.equal(work.ok,true,JSON.stringify(work.qualification));
    assert.equal(work.qualification.status,'source_verified',JSON.stringify(work.qualification));
    if(fixture.table){
      assert.equal(work.qualification.route.direct_edit,false);
      assert.equal(work.qualification.route.inputs.length,2);
      assert.ok(work.qualification.route.generator);
    }else assert.equal(work.qualification.route.direct_edit,true);
    console.log('LIVE_EDIT_SOURCE_VERIFIED',fixture.book_id,work.qualification.route.kind);
    if(process.env.LBF_EDIT_RESULT_TEST==='1'){
      // Use the new browser component if the public release still exposes the
      // previous version. Never rewrite a served file for a Reality Test.
      if(!await evaluateInTab(tab,"window.__lbfEditorialOutbox.pendingResults?.().some(x=>x.accept_progress===true)===true")){
        const source=await readFile(new URL('./site/editorial-edit.js',import.meta.url),'utf8');
        await evaluateInTab(tab,`(()=>{document.querySelector('#lbf-edit').remove();${source}
          window.__lbfEditorialEdit.install(${JSON.stringify({book:fixture.book_id,edition:target.edition,revision:target.revision,sources:{[target.anchor]:{...target.source,url:'https://github.com/'+target.source.repository+'/blob/'+target.source.revision+'/'+target.source.path}}})});
          return true;})()`);
      }
      const c=repo.load(repo.list()[0].id),id=c.id;
      // A real interactive research outcome is not a terminal COP Judgment.
      // Use synthetic evidence here; the same private attachment mechanism
      // already exists in production. No fabricated provider receipt.
      const evidence={kind:'user-directed-research-evidence',
        execution:'interactive_chatgpt_not_resident_cps',admission:'not_cop_verified',
        status:'research_progress_published',corpus_revision:'a'.repeat(40),
        research_source:'projects/fixture/source.md',conclusion:'Synthetic research evidence',terminal:false};
      const digest=createHash('sha256').update(JSON.stringify(evidence)).digest('hex');
      assert.equal(repo.attachSource(id,'editorial-research-evidence:sha256:'+digest,digest,evidence).ok,true);
      const progressTransfer={session,browserId:'isolated-fixture',tabId:1,expectedUrl:url,profiles:[profile],
        receive:(b,p)=>receiveEditorialBatch(b,{repository:repo,context}),
        readResults:(requests,p)=>readEditorialResults(requests,{repository:repo,profile:p})};
      const initialRequests=await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingResults()');
      assert.equal(initialRequests.length,1);assert.equal(initialRequests[0].accept_progress,true);
      assert.equal(readEditorialResults([{...initialRequests[0],intent_sha256:'0'.repeat(64)}],{repository:repo,profile}).progress,undefined);
      assert.equal(readEditorialResults([{...initialRequests[0],accept_progress:false}],{repository:repo,profile}).progress,undefined);
      const observed=readEditorialResults(initialRequests,{repository:repo,profile});
      assert.equal(observed.results.length,0);assert.equal(observed.progress[0].terminal,false);
      assert.equal(observed.progress[0].admission,'not_cop_verified');
      const progressReturn=await collectEditorialOutbox(progressTransfer);
      assert.equal(progressReturn.progress_returned,1);
      assert.equal(await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-list]').textContent.includes('Recherche documentée (non clôturée)')"),true);
      assert.equal((await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingResults()'))[0].progress_sha256,digest);
      assert.equal((await collectEditorialOutbox(progressTransfer)).status,'empty');
      assert.equal(repo.load(id).status,'hibernating');
      // Use the common binding recipe, with fixture-only authority.
      const contracts=[editorialProposalContract({registry:process.env.LBF_EDIT_REGISTRY,books:[fixture.book_id]})];
      const plan=inspectProposalBinding(repo.load(id),{repository:repo,contracts});
      assert.equal(plan.status,'requires_admission',JSON.stringify(plan));
      const admission={granted:true,authorization_ref:'fixture:admission'};
      const bind=verifyAdmission=>bindAdmittedProposal({repository:repo,id,contracts,
        expectedBindingHash:plan.binding_hash,admission,verifyAdmission});
      assert.equal((await bind(async()=>false)).status,'admission_not_verified');
      assert.equal(repo.load(id).status,'hibernating');
      const activated=await bind(async({binding,binding_hash,admission})=>
        binding_hash===plan.binding_hash&&binding.continuation_id===id&&admission.authorization_ref==='fixture:admission');
      assert.equal(activated.status,'handler_bound',JSON.stringify(activated));
      const bound=activated.continuation;
      let cop=createSqliteCopEventStore(join(root,'cop.sqlite')),calls=0;
      const choice={status:'proposed',reason:'Jugement synthétique de recette.',proposal:{summary:'Proposition témoin — aucune modification publique.'}};
      const resolver=createEditorialJudgmentHandler({registry:process.env.LBF_EDIT_REGISTRY,repository:repo,books:[fixture.book_id],
        invokeAdmitted:async({binding,request})=>{
          calls++;assert.equal(request.privacy,'private');
          assert.equal(request.qualification.route.kind,work.qualification.route.kind);
          assert.equal(binding.authorization_ref,'fixture:admission');
          const e=cop.append({topic_id:binding.packet_ref,event_type:'cop.event/v1',actor_id:'fixture:judgment',
            subject_ref:binding.packet_ref,visibility:'restricted',epistemic_status:'observed',
            idempotency_key:'fixture:inference',payload:{profile:'fixture.synthetic-judgment/v1',binding}});
          assert.equal(e.ok,true);
          const event=cop.listTopic(binding.packet_ref).find(x=>x.payload?.profile==='fixture.synthetic-judgment/v1');
          return {ok:true,choice,receipt_ref:'cop:event:'+event.event_id};
        },
        verifyReceipt:async({binding,observed})=>cop.listTopic(binding.packet_ref).some(e=>'cop:event:'+e.event_id===observed.receipt_ref&&e.payload?.profile==='fixture.synthetic-judgment/v1'&&JSON.stringify(e.payload.binding)===JSON.stringify(binding))});
      try{
        const pull=granted=>pullReadyContinuations({store:cop,continuations:[bound],
          handlers:[{id:'handler:living-book.editorial-judgment',node:'fracta2',available:true,capabilities:['judgment']}],
          node:'fracta2',admit:async()=>({granted,authorization_ref:'fixture:admission'}),handlerResolver:resolver});
        assert.equal((await pull(false)).work_executed,0);assert.equal(calls,0);
        const first=await pull(true);assert.equal(first.work_executed,1,JSON.stringify(first));assert.equal(calls,1);
        const requests=await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingResults()');
        assert.equal(requests.length,1);
        assert.equal(readEditorialResults([{...requests[0],intent_sha256:'0'.repeat(64)}],{repository:repo,profile}).results.length,0);
        assert.equal(readEditorialResults(requests,{repository:repo,profile:{...profile,book_id:'foreign'}}).results.length,0);
        assert.equal(readEditorialResults(requests,{repository:repo,profile}).results.length,1);
        assert.equal(JSON.stringify(cop.replay()).includes(choice.reason),false);
        assert.equal(JSON.stringify(repo.load(id)).includes(choice.reason),false);
        const transfer={session,browserId:'isolated-fixture',tabId:1,expectedUrl:url,profiles:[profile],
          receive:(b,p)=>receiveEditorialBatch(b,{repository:repo,context}),
          readResults:(requests,p)=>readEditorialResults(requests,{repository:repo,profile:p})};
        const failingSession={async withTabLease(browserId,tabId,fn){return session.withTabLease(browserId,tabId,peer=>fn({async call(method,p){
          if(p.code.includes('applyResults'))throw Error('fixture lost return');
          return peer.call(method,p);
        }}));}};
        assert.equal((await collectEditorialOutbox({...transfer,session:failingSession})).status,'result_return_pending');
        assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingResults().length'),1);
        cop.close();cop=createSqliteCopEventStore(join(root,'cop.sqlite'));
        assert.equal((await pull(true)).work_executed,0);assert.equal(calls,1);
        const returned=await collectEditorialOutbox(transfer);
        assert.equal(returned.results_returned,1);
        assert.equal(await evaluateInTab(tab,'window.__lbfEditorialOutbox.pendingResults().length'),0);
        assert.equal(await evaluateInTab(tab,"document.querySelector('#lbf-edit [data-list]').textContent.includes('Proposition (non appliquée)')"),true);
        assert.equal((await collectEditorialOutbox(transfer)).status,'empty');
        assert.equal(cop.auditCommitments().ok,true);
        console.log('LIVE_EDIT_JUDGMENT_RETURN_VERIFIED',fixture.book_id,'fixture-admission',calls,'invocation');
      }finally{cop.close();}
    }

  }
  console.log('LIVE_EDIT_RECEIPT_VERIFIED',fixture.book_id,target.source.path,fixture.table?'table-1':'text');
 }finally{
  repo?.close();browser.kill();await new Promise(r=>{if(browser.exitCode!==null||browser.signalCode!==null)r();else browser.once('exit',r)});
  rmSync(root,{recursive:true,force:true});
 }
});

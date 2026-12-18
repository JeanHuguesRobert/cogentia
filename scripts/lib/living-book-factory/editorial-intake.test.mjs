import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createContinuationSqliteRepository} from '../continuation-sqlite-repository.mjs';
import {receiveEditorialBatch,inspectEditorialBatch,readEditorialPayload} from './editorial-intake.mjs';
const note={id:'11111111-2222-4333-8444-555555555555',state:'prepared',intention:'Synthetic test only',target:{
 book:'capable',edition:'fixture',revision:'a'.repeat(64),url:'https://capable.acorsica.org/candidate.html#chapter',anchor:'chapter',
 source:{path:'projects/capable/manuscript/fixture.md',sha256:'b'.repeat(64)},
 selector:{type:'TextQuoteSelector',exact:'A sentence.',prefix:'',suffix:''},
 position:{type:'TextPositionSelector',start:0,end:11}}};
const other={...note,id:'11111111-2222-4333-8444-555555555556'};
const batch=(...notes)=>({kind:'editorial-intent-batch',version:1,status:'prepared',notes});
const context={origin_ref:'fixture-authenticated-ingress',work_ref:'fixture-work',owner_ref:'fixture-owner',book_id:'capable'};
test('receive batch with durable readback, replay and private scope across real SQLite connections',()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-intake-')), opts={registryRoot:root,dbPath:join(root,'fixture.sqlite')};
 const a=createContinuationSqliteRepository(opts),b=createContinuationSqliteRepository(opts);
 try{
  assert.equal(inspectEditorialBatch(batch(note),{repository:b,context}).status,'pending');
  const first=receiveEditorialBatch(batch(note,other,note),{repository:a,context});
  assert.equal(first.status,'received');assert.equal(first.receipts.length,2);
  assert.equal(first.admission,'not_requested');assert.equal(first.provider_dispatched,false);
  assert.equal(a.list().length,2);
  const read=inspectEditorialBatch(batch(note,other),{repository:b,context});
  assert.deepEqual(read.receipts,first.receipts);
  assert.deepEqual(receiveEditorialBatch(batch(note,other),{repository:b,context}).receipts,first.receipts);
  assert.equal(a.list().length,2);
  assert.equal(receiveEditorialBatch(batch({...note,intention:'Changed'}),{repository:b,context}).status,'proposal_identity_conflict');
  assert.equal(a.load(first.receipts[0].continuation_id).status,'hibernating');
  const id=first.receipts[0].continuation_id;
  assert.equal(JSON.stringify(a.load(id)).includes(note.intention),false);
  assert.equal(JSON.stringify(a.list()).includes(note.intention),false);
  assert.equal(readEditorialPayload(b,id).intention,note.intention);
  assert.equal(readEditorialPayload(b,id).target.source.sha256,note.target.source.sha256);
  assert.equal(inspectEditorialBatch(batch(note),{repository:b,context:{...context,origin_ref:'another-origin'}}).receipts.length,0);
 }finally{a.close();b.close();rmSync(root,{recursive:true,force:true});}
});
test('preflight whole batch, reject content conflicts and invalid source before any write',()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-intake-'));
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'fixture.sqlite')});
 try{
  const args={repository:repo,context};
  assert.equal(receiveEditorialBatch(batch(note,{...note,intention:'Changed'}),args).status,'batch_identity_conflict');
  assert.equal(receiveEditorialBatch(batch(note,{...other,state:'admitted'}),args).status,'invalid_editorial_intent');
  assert.equal(repo.list().length,0);
  assert.equal(receiveEditorialBatch(batch(note),args).ok,true);
  assert.equal(receiveEditorialBatch(batch(other,{...note,intention:'Changed'}),args).status,'proposal_identity_conflict');
  assert.equal(repo.list().length,1);
 }finally{repo.close();rmSync(root,{recursive:true,force:true});}
});

test('owner-side command reuses an existing SQLite store and returns a replayable receipt',async()=>{
 const {writeFileSync,mkdirSync}=await import('node:fs');
 const {spawnSync}=await import('node:child_process');
 const root=mkdtempSync(join(tmpdir(),'editorial-cli-'));
 const db=join(root,'fixture.sqlite'),registry=join(root,'.cogentia.json');
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:db});repo.close();
 mkdirSync(join(root,'corpus/scripts/ops'),{recursive:true});
 writeFileSync(join(root,'corpus/scripts/ops/living-book-publication-profiles.json'),JSON.stringify({
  schema:'living-book.publication-profiles/v1',books:{capable:{canonical_host:'capable.acorsica.org',editorial_readers:['/candidate.html','/book.html']}}}));
 writeFileSync(registry,JSON.stringify({repos:[{name:'cogentia',path:'.',branch:'main'},{name:'barons-Mariani',path:'corpus',branch:'main'}]}));
 const invoke=operation=>{
   const r=spawnSync(process.execPath,['scripts/ops/receive-editorial-intentions.mjs',operation,'--registry',registry,'--book','capable'],{
     input:JSON.stringify(batch(note)),encoding:'utf8',env:{...process.env,COGENTIA_CONTINUATIONS_DB:db}});
   assert.equal(r.status,0,r.stderr+' '+r.stdout);
   return JSON.parse(r.stdout);
 };
 try{
  assert.equal(invoke('inspect').status,'pending');
  const a=invoke('receive');assert.equal(a.receipts.length,1);
  assert.match(a.receipts[0].intent_sha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(invoke('receive').receipts,a.receipts);
  assert.deepEqual(invoke('inspect').receipts,a.receipts);
 }finally{rmSync(root,{recursive:true,force:true});}
});

const liveReader=process.env.LBF_EDIT_TEST_URL;
test('Reality Test: published reader captures a synthetic intention and CPS receives it',{skip:!liveReader,timeout:45000},async()=>{
 const {spawn}=await import('node:child_process');
 const {readFile}=await import('node:fs/promises');
 const {setTimeout:delay}=await import('node:timers/promises');
 const {listTabs,evaluateInTab}=await import('../../ops/navigation-assistant.js');
 const url=new URL(liveReader);
 assert.equal(url.origin,'https://capable.acorsica.org');
 assert.equal(url.pathname,'/candidate.html');
 assert.equal(url.searchParams.get('edit'),'1');
 const root=mkdtempSync(join(tmpdir(),'editorial-browser-intake-'));
 const browser=spawn(process.env.CHROMIUM||'chromium',[
   '--headless','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=0',
   '--remote-debugging-address=127.0.0.1','--user-data-dir='+root,url.href],{stdio:'ignore'});
 let repo;
 try{
  let tab;
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
   try{
    const port=(await readFile(join(root,'DevToolsActivePort'),'utf8')).split('\n')[0];
    tab=(await listTabs('http://127.0.0.1:'+port)).find(t=>t.url===url.href);
    if(tab&&await evaluateInTab(tab,"Boolean(document.querySelector('#lbf-edit'))"))break;
   }catch{}
   tab=null;await delay(200);
  }
  assert.ok(tab,'published edit surface ready');
  const actual=await evaluateInTab(tab,`(()=>{
    const section=document.querySelector('section.chapter[id]');
    const p=[...section.querySelectorAll('p')].find(x=>x.textContent.trim().startsWith('En 1789'));
    if(!p)throw Error('fixture paragraph not found');
    const range=document.createRange();range.selectNodeContents(p);
    getSelection().removeAllRanges();getSelection().addRange(range);
    const q=k=>document.querySelector('#lbf-edit [data-'+k+']');
    q('edit').click();
    if(q('panel').hidden)throw Error('capture failed');
    q('panel').querySelector('textarea').value='REALITY TEST SYNTHETIC — ne pas modifier le manuscrit';
    q('add').click();
    const notes=Object.keys(localStorage).filter(k=>k.startsWith('lbf.editorial/v1/capable/note/')).map(k=>JSON.parse(localStorage.getItem(k)));
    return {kind:'editorial-intent-batch',version:1,status:'prepared',notes};
  })()`);
  assert.equal(actual.notes.length,1);
  assert.equal(actual.notes[0].target.source.path,'projects/capable/manuscript/00-ouverture.md');
  repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'isolated.sqlite')});
  const result=receiveEditorialBatch(actual,{repository:repo,context});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.equal(result.receipts.length,1);
  assert.deepEqual(inspectEditorialBatch(actual,{repository:repo,context}).receipts,result.receipts);
  console.log('REALITY_TEST: published browser -> isolated existing CPS repository -> durable receipt',result.receipts[0].continuation_id);
 }finally{
  repo?.close();browser.kill();await new Promise(r=>{if(browser.exitCode!==null||browser.signalCode!==null)r();else browser.once('exit',r)});
  rmSync(root,{recursive:true,force:true});
 }
});

test('interrupted reception is not acknowledged before attached payload is durable, replay repairs',()=>{
 const root=mkdtempSync(join(tmpdir(),'editorial-interruption-'));
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:join(root,'fixture.sqlite')});
 try{
  const interrupted={...repo,attachSource(){throw Error('synthetic interruption');}};
  const failed=receiveEditorialBatch(batch(note),{repository:interrupted,context});
  assert.equal(failed.status,'receive_outcome_uncertain');assert.equal(failed.receipts.length,0);
  assert.equal(repo.list().length,1);
  assert.equal(inspectEditorialBatch(batch(note),{repository:repo,context}).status,'pending');
  assert.equal(readEditorialPayload(repo,repo.list()[0].id),null);
  const retry=receiveEditorialBatch(batch(note),{repository:repo,context});
  assert.equal(retry.status,'received');assert.equal(repo.list().length,1);
  assert.equal(readEditorialPayload(repo,retry.receipts[0].continuation_id).intention,note.intention);
 }finally{repo.close();rmSync(root,{recursive:true,force:true});}
});

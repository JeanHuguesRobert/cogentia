import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {compileFacebookCommentObservation,inspectOwnFacebookComment} from './facebook-comment-observer.js';
const parent='https://www.facebook.com/library/posts/123',publisher='https://www.facebook.com/fixture';
const plan={platform:'facebook',parent_url:parent,publisher_url:publisher,publisher:'Fixture author',
 final_text:'Reading room.\n\nOpen on Saturday.',observed_by:'fixture observer'};
function fixture({wrongAuthor=false,wrongLocator=false,draft=false,duplicate=false,wrongDialog=false,multipleDialogs=false,nestedDialogs=false}={}){
 const dialog={isConnected:true,getClientRects:()=>[{}]};
 function makeArticle(){
 const article={isConnected:true,getClientRects:()=>[{}],parentElement:{closest:()=>null},
  closest:()=>dialog,getAttribute:()=> 'Commentaire de Fixture author il y a 2 minutes'};
 const node=(text,href)=>({isConnected:true,innerText:text,href,getClientRects:()=>[{}],
  closest:s=>s==='[role="article"]'?article:s==='[contenteditable="true"]'&&draft?{}:null,
  contains:()=>false});
 const body=node(plan.final_text);
 const owner=node(plan.publisher,wrongAuthor?'https://www.facebook.com/other':publisher+'?tracking=removed');
 const permalink=node('2 min',(wrongLocator?parent+'4':parent)+'?comment_id=456&tracking=removed');
 article.querySelectorAll=s=>s==='[dir="auto"]'?[body]:s==='a[href]'?[owner,permalink]:[];
 return article;
 }
 const article=makeArticle(),second=duplicate?makeArticle():null;
 dialog.querySelectorAll=()=>duplicate?[article,second]:[article];
 return {location:{href:parent},document:{querySelectorAll:()=>wrongDialog?[]:nestedDialogs?[{isConnected:true,getClientRects:()=>[{}],querySelectorAll:()=>[article]},dialog]:multipleDialogs?[{isConnected:true,getClientRects:()=>[{}],querySelectorAll:()=>[]},dialog]:[dialog]},URL};
}
test('visible own comment, matching parent and author, exact stable locator stripped of tracking',()=>{
 const r=vm.runInNewContext(compileFacebookCommentObservation(plan),fixture());
 assert.equal(r.status,'observed');assert.equal(r.text,plan.final_text);
 assert.equal(r.canonical_url,parent+'?comment_id=456');assert.equal(r.platform_id,'456');
 assert.equal(r.public_audience,false);
});
test('accepts a unique own comment among multiple visible dialogs',()=>{
 const r=vm.runInNewContext(compileFacebookCommentObservation(plan),fixture({multipleDialogs:true}));
 assert.equal(r.status,'observed');assert.equal(r.platform_id,'456');
});
test('deduplicates the same DOM node across nested dialogs',()=>{
 assert.equal(vm.runInNewContext(compileFacebookCommentObservation(plan),fixture({nestedDialogs:true})).status,'observed');
});
test('refuses editor, ambiguity, different account or post, and wrong scope',()=>{
 for(const delta of [{wrongAuthor:true},{wrongLocator:true},{draft:true},{duplicate:true},{wrongDialog:true}]){
  assert.equal(vm.runInNewContext(compileFacebookCommentObservation(plan),fixture(delta)).status,'waiting');
 }
 assert.throws(()=>compileFacebookCommentObservation({...plan,parent_url:'https://example.org/posts/123'}),/scope_invalid/);
 assert.equal(vm.runInNewContext(compileFacebookCommentObservation(plan),{...fixture(),location:{href:parent+'4'}}).reason,'facebook_comment_document_changed');
});
test('leased read checks exact tab and returns a prepared observation, not an external effect',async()=>{
 let calls=0;
 const session={withTabLease:async(browser,tab,fn)=>{
  assert.equal(browser,'fixture-browser');assert.equal(tab,7);
  return fn({call:async(method,params)=>{
   calls++;
   if(method==='tabs.list')return {tabs:[{id:7,url:parent}]};
   assert.equal(method,'page.evaluate');assert.equal(params.expectedUrl,parent);
   return {tab:{id:7,url:parent},value:vm.runInNewContext(params.code,fixture())};
  }});
 }};
 const r=await inspectOwnFacebookComment({session,browserId:'fixture-browser',tabId:7,plan});
 assert.equal(r.status,'verified');assert.equal(r.appearance.locator.platform_id,'456');
 assert.equal(r.appearance.visibility,'restricted');assert.equal(r.submitted,false);assert.equal(calls,2);
});

test('disposable Chromium DOM fixture: ignore hidden or editable text, reject duplicate observed comments',
 {skip:!process.env.COGENTIA_CHROMIUM_REALITY},async()=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {spawnSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'own-comment-dom-'));
 try{
 const code=compileFacebookCommentObservation(plan);
 const html='<article role="article" aria-label="Commentaire de Fixture author il y a 2 minutes"><a href="'+publisher+'">Fixture author</a><a href="'+parent+'?comment_id=456">2 min</a><div dir="auto" style="white-space:pre-wrap">'+plan.final_text+'</div></article>';
 const script=`
 const execute=()=>new Function('location','document','return '+${JSON.stringify(code)})({href:${JSON.stringify(parent)}},document);
 const original=document.querySelector('article'),body=original.querySelector('[dir="auto"]');
 const first=execute();
 original.hidden=true;const hidden=execute();original.hidden=false;
 body.contentEditable='true';const draft=execute();body.contentEditable='false';
 const duplicate=original.cloneNode(true);original.after(duplicate);const ambiguous=execute();duplicate.remove();
 const final=execute();
 document.querySelector('#receipt').textContent=JSON.stringify({first:first.status,id:first.platform_id,
  exact:first.text===${JSON.stringify(plan.final_text)},hidden:hidden.status,draft:draft.status,ambiguous:ambiguous.status,final:final.status,
  articleCount:document.querySelectorAll('article').length});`;
 const path=join(dir,'probe.html');
 writeFileSync(path,'<!doctype html><meta charset="utf-8"><div role="dialog">Other dialog</div><div role="dialog">'+html+'</div><pre id="receipt"></pre><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>');
 const r=spawnSync(process.env.CHROMIUM_BIN||'/usr/bin/chromium',['--headless=new','--user-data-dir='+join(dir,'profile'),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--dump-dom','file://'+path],{encoding:'utf8',timeout:20000});
 assert.equal(r.status,0,r.error?.message||r.stderr?.slice(-1000));
 const result=JSON.parse(r.stdout.match(/<pre id="receipt">([^<]+)<\/pre>/)[1]);
 assert.deepEqual(result,{first:'observed',id:'456',exact:true,hidden:'waiting',draft:'waiting',ambiguous:'waiting',final:'observed',articleCount:1});
 }finally{rmSync(dir,{recursive:true,force:true})}
});

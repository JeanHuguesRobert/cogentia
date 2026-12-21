import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {armOwnCommentGesture} from '../../browser-stdlib/adapters/facebook-comment-gesture.js';
import {compileOwnCommentGesture,isOwnCommentRecheckCue,awaitOwnCommentGesture} from './facebook-comment-gesture.js';
const parent='https://www.facebook.com/library/posts/123',publisher='https://www.facebook.com/fixture';
const final='Final own comment after editing',epoch='a'.repeat(32);
const target={browser_instance_id:'fixture-browser',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
const plan={platform:'facebook',parent_url:parent,publisher_url:publisher,publisher:'Fixture author',final_text:'Draft',observed_by:'fixture'};
const request_id='fixture-comment',review_at=new Date(Date.now()+60000).toISOString();
const input={ref:request_id,parent,publisher,label:plan.publisher,uid:target.uid,epoch,draft:final,expires:Date.parse(review_at)};
function fixture(){
 let listener,visible=true,active=true,existing=[],found={status:'waiting'},cleared=false;
 const editor={isConnected:true,innerText:final,matches:()=>true,getClientRects:()=>visible?[{}]:[],getAttribute:()=> 'Comment as Fixture author',
  contains:e=>e===editor,addEventListener:(type,fn)=>{assert.equal(type,'keydown');listener=fn},
  removeEventListener:(type,fn)=>{if(listener===fn)listener=null}};
 const window={__cogentiaNavigationAssistant:{elementIdentity:{epoch,resolveElementUid:()=>active?editor:null}}};
 const reader=i=>i.inventory?{status:'inventory',ids:existing.slice()}:found;
 const context={window,location:{href:parent},Date,setTimeout,clearTimeout};
 const arm=()=>vm.runInNewContext('('+armOwnCommentGesture.toString()+')(input,reader)',{...context,input,reader});
 const key='__cogentiaOwnCommentGesture';
 const read=()=>window[key].read(),dispose=()=>window[key]?.dispose();
 return {arm,read,dispose,editor,window,
  gesture:(x={})=>listener?.({target:editor,isTrusted:true,key:'Enter',...x}),
  found:x=>{found=x},existing:x=>{existing=x},clear:()=>{editor.innerText='';cleared=true},replace:()=>{active=false},get listening(){return !!listener}};
}
const observed={status:'observed',canonical_url:parent+'?comment_id=456',platform_id:'456',date_display:'Just now'};
test('only explicit trusted Enter in the enrolled composer; final text + new locator without navigation',()=>{
 const f=fixture();try{
 assert.equal(f.arm().status,'armed');f.gesture({isTrusted:false});assert.equal(f.read().reason,'human_gesture_not_observed');
 f.gesture({shiftKey:true});assert.equal(f.read().reason,'human_gesture_not_observed');
 f.gesture({target:{}});assert.equal(f.read().reason,'human_gesture_not_observed');
 f.existing(['123']);f.gesture();f.found(observed);assert.equal(f.read().reason,'comment_editor_not_cleared');
 f.clear();const result=f.read();assert.equal(result.status,'candidate');assert.equal(result.final_text,final);assert.equal(result.known_comment_url,observed.canonical_url);
 assert.equal(f.listening,false);assert.equal(f.read(),result);
 }finally{f.dispose()}
});
test('historical, duplicate gesture, old timestamp and replaced editor cannot establish proof',()=>{
 for(const mode of ['historical','duplicate','old','replaced','prior-id']){
  const f=fixture();try{f.arm();
   if(mode==='historical')f.found(observed);
   if(mode==='prior-id')f.existing(['456']);
   f.gesture();if(mode==='duplicate')f.gesture();f.clear();
   if(mode==='replaced')f.replace();
   f.found({...observed,date_display:mode==='old'?'Yesterday':'Just now'});
   assert.equal(f.read().status,'waiting',mode);
  }finally{f.dispose()}
 }
});
test('exact browser scope and cues, bounded event wait with no-navigation inventory fallback',async()=>{
 const args={plan,target,request_id,review_at,operation:'arm'};
 assert(compileOwnCommentGesture(args).includes('armOwnCommentGesture'));
 assert.throws(()=>compileOwnCommentGesture({...args,target:{...target,uid:'wrong'}}),/scope_invalid/);
 const event={method:'page.event',params:{browser_instance_id:target.browser_instance_id,tabId:7,event:{type:'fieldInput',context:{url:parent}}}};
 assert(isOwnCommentRecheckCue(event,target,parent));assert(!isOwnCommentRecheckCue({...event,params:{...event.params,tabId:8}},target,parent));
 let calls=0,sub=0,unsub=0,listener;
 const session={onEvent:fn=>{listener=fn;return()=>{listener=null}},call:async(method)=>{
  if(method==='events.subscribe'){sub++;return {subscribed:true}}
  if(method==='events.unsubscribeAll'){unsub++;return {subscribed:false}}
 },withTabLease:async(_b,_t,fn)=>fn({call:async(method)=>{
  if(method==='tabs.list')return {tabs:[{id:7,url:parent}]};
  calls++;if(calls===1){listener?.(event);return {tab:{id:7,url:parent},value:{status:'waiting'}}}
  return {tab:{id:7,url:parent},value:{status:'candidate',ref:request_id}};
 }})};
 const r=await awaitOwnCommentGesture({session,plan,target,request_id,review_at,waitMs:1000});
 assert.equal(r.status,'candidate');assert.equal(calls,2);assert.equal(sub,1);assert.equal(unsub,1);assert.equal(listener,null);
});

test('Chromium real DOM and trusted key event, no social-network request',{skip:!process.env.COGENTIA_CHROMIUM_REALITY},async()=>{
 const {mkdtempSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {spawn}=await import('node:child_process');const {once}=await import('node:events');
 const dir=mkdtempSync(join(tmpdir(),'own-comment-gesture-chromium-'));
 let child,socket;
 try{
  const path=join(dir,'fixture.html');
  writeFileSync(path,'<!doctype html><meta charset="utf-8"><div role="dialog"><div id="editor" role="textbox" contenteditable="true" aria-label="Comment as Fixture author">Draft</div></div>');
  child=spawn(process.env.CHROMIUM_BIN||'/usr/bin/chromium',['--headless=new','--remote-debugging-port=0','--user-data-dir='+join(dir,'profile'),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','file://'+path],{stdio:'ignore'});
  let port;
  for(let i=0;i<100&&!port;i++){try{port=Number(readFileSync(join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0])}catch{}if(!port)await new Promise(r=>setTimeout(r,50))}
  assert(port,'Chromium debugger port unavailable');
  const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const page=pages.find(p=>p.url==='file://'+path);assert(page);
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
  let id=0;
  const call=(method,params={})=>new Promise((resolve,reject)=>{
   const n=++id,timer=setTimeout(()=>reject(Error(method+' timeout')),5000);
   const listener=e=>{const r=JSON.parse(e.data);if(r.id!==n)return;clearTimeout(timer);socket.removeEventListener('message',listener);r.error?reject(Error(r.error.message)):resolve(r.result)};
   socket.addEventListener('message',listener);socket.send(JSON.stringify({id:n,method,params}));
  });
  const evaluate=async expression=>{
   const r=await call('Runtime.evaluate',{expression,returnByValue:true});
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??'fixture evaluation failed');
   return r.result.value;
  };
  let ready=false;for(let i=0;i<100&&!ready;i++){ready=await evaluate("!!document.querySelector('#editor')");if(!ready)await new Promise(r=>setTimeout(r,50))}
  assert(ready,'fixture DOM not loaded');
  const {readOwnFacebookComment}=await import('../../browser-stdlib/adapters/facebook-comment.js');
  const config={...input,draft:'Draft',expires:Date.now()+60000};
  // This is a local HTML fixture: lexical location supplies the expected
  // social URL for the adapter, never a request to that origin.
  const setup=`(()=>{const location={href:${JSON.stringify(parent)}};
   const editor=document.querySelector('#editor');
   window.__cogentiaNavigationAssistant={elementIdentity:{epoch:${JSON.stringify(epoch)},resolveElementUid:()=>editor}};
   const armed=(${armOwnCommentGesture.toString()})(${JSON.stringify(config)},(${readOwnFacebookComment.toString()}));
   editor.innerText=${JSON.stringify(final)};
   editor.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter'){e.preventDefault();editor.innerText='';
    const a=document.createElement('article');a.setAttribute('role','article');a.setAttribute('aria-label','Comment by Fixture author, Just now');
    a.innerHTML='<a href="${publisher}">Fixture author</a><a href="${parent}?comment_id=456">Just now</a><div dir="auto">${final}</div>';
    editor.parentElement.append(a);
   }});
   editor.focus();return armed})()`;
  assert.equal((await evaluate(setup)).status,'armed');
  assert.equal((await evaluate('window.__cogentiaOwnCommentGesture.read()')).reason,'human_gesture_not_observed');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
  // The host has not read the proof yet: the scoped DOM observer must
  // preserve it even after Facebook's freshness label changes.
  await evaluate("document.querySelector('article').setAttribute('aria-label','Comment by Fixture author, Yesterday');document.querySelector('article a:last-of-type').textContent='Yesterday';true");
  const proof=await evaluate('window.__cogentiaOwnCommentGesture.read()');
  assert.equal(proof.status,'candidate',JSON.stringify(proof));assert.equal(proof.final_text,final);assert.equal(proof.known_comment_url,observed.canonical_url);
  assert.equal(await evaluate('location.protocol'),'file:');
 }finally{
  socket?.close();if(child&&child.exitCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),new Promise(r=>setTimeout(r,2000))])}
  rmSync(dir,{recursive:true,force:true});
 }
});

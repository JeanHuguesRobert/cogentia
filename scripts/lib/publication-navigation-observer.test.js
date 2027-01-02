import test from 'node:test';
import assert from 'node:assert/strict';
import {observePublicationFromBrowser} from './publication-navigation-observer.js';
const origin='https://demo.substack.com',target=origin+'/p/essay',other=origin+'/p/other';
const candidateOf=u=>typeof u==='string'&&u.startsWith(origin+'/p/')?u:null;
const base={browserId:'fixture',draftTabId:7,candidateOf};
const verified={status:'verified',entry:{id:'substack:123'}};
test('recovery via replacement tab verifies actual ID and ignores foreign URLs',async()=>{
 const urls=[];
 const session={async call(method,args){assert.equal(method,'tabs.list');assert.equal(args.browser_instance_id,'fixture');
  return {tabs:[{id:2,url:'https://example.org/p/essay'},{id:7,url:other},{id:10,url:target}]}}};
 const r=await observePublicationFromBrowser({...base,session,observe:async u=>{urls.push(u);return u===target?verified:{status:'waiting',reason:'different_post'}}});
 assert.deepEqual(urls,[other,target]);assert.equal(r.entry.id,'substack:123');assert.equal(r.navigation.checked,2);
});
test('scoped navigation wakes wait and is independently observed; subscription cleaned',async()=>{
 let listener,scoped=false,clean=false,reads=0;
 const session={
  onEvent(fn){listener=fn;return ()=>{listener=undefined}},
  async call(method,args){
   if(method==='events.subscribe'){
    assert.deepEqual(args,{browser_instance_id:'fixture',methods:['page.navigationCompleted'],tabIds:[7]});scoped=true;return {subscribed:true};
   }
   if(method==='events.unsubscribeAll'){clean=true;return {subscribed:false}}
   assert.equal(method,'tabs.list');reads++;
   if(reads===1)setTimeout(()=>{
    listener?.({method:'page.navigationCompleted',params:{browser_instance_id:'wrong',tab:{id:7,url:other}}});
    listener?.({method:'page.navigationCompleted',params:{browser_instance_id:'fixture',tab:{id:8,url:other}}});
    listener?.({method:'page.navigationCompleted',params:{browser_instance_id:'fixture',tab:{id:7,url:target}}});
   },5);
   return {tabs:[]};
  }
 };
 const urls=[];const r=await observePublicationFromBrowser({...base,session,waitMs:500,observe:async u=>{urls.push(u);return verified}});
 assert(scoped&&clean&&!listener);assert.deepEqual(urls,[target]);assert.equal(r.status,'verified');
});
test('navigation alone cannot reconcile a publication',async()=>{
 const r=await observePublicationFromBrowser({...base,session:{call:async()=>({tabs:[{id:7,url:target}]})},
  observe:async()=>({status:'waiting',reason:'not_publicly_observed'})});
 assert.deepEqual(r,{status:'waiting',reason:'not_publicly_observed',checked:1});
});
test('bound candidate budget limits unrelated calls',async()=>{
 let count=0;const r=await observePublicationFromBrowser({...base,maxCandidates:2,
  session:{call:async()=>({tabs:Array.from({length:10},(_,i)=>({id:i+1,url:origin+'/p/'+i}))})},
  observe:async()=>{count++;return {status:'waiting',reason:'different_post'}}});
 assert.equal(r.checked,2);assert.equal(count,2);
});
test('bound public identity is checked even when an SPA never navigates, or the draft tab is gone',async()=>{
 let checks=0;
 const r=await observePublicationFromBrowser({...base,boundCandidate:target,
  session:{call:async()=>({tabs:[]})},observe:async u=>{checks++;assert.equal(u,target);return verified}});
 assert.equal(r.status,'verified');assert.equal(checks,1);
});
test('bound identity is retried within the same bounded wait, without a navigation event',async()=>{
 let checks=0,clean=false;
 const session={onEvent:()=>()=>{},call:async m=>m==='events.subscribe'?{subscribed:true}:
  m==='events.unsubscribeAll'?(clean=true,{}):{tabs:[]}};
 const r=await observePublicationFromBrowser({...base,boundCandidate:target,session,waitMs:2500,maxCandidates:2,
  observe:async()=>++checks===1?{status:'waiting',reason:'still_processing'}:verified});
 assert.equal(r.status,'verified');assert.equal(checks,2);assert(clean);
 await assert.rejects(observePublicationFromBrowser({...base,boundCandidate:'https://foreign.example/p/essay',session,observe:async()=>verified}),/scope_invalid/);
});

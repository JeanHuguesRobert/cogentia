import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileEditorialOutboxes} from './reconcile-editorial-outbox.mjs';
const url='https://capable.acorsica.org/candidate.html?edit=1';
test('only enrolled browsers and matching edit tabs; unavailable browser does not block peer',async()=>{
 const calls=[],collected=[];
 const session={async call(method,p){calls.push([method,p]);
   if(method==='browser.instances')return {browsers:[{browser_instance_id:'owner-a',registered:true},{browser_instance_id:'owner-b',registered:true},{browser_instance_id:'other',registered:true}]};
   if(p.browser_instance_id==='owner-b')throw Error('timeout');
   return {tabs:[{id:1,url:'https://example.test/'},{id:2,url:url.replace('?edit=1','')},{id:3,url},{id:4,url,active:true}]};
 }};
 const r=await reconcileEditorialOutboxes({session,browserIds:['owner-a','owner-b','offline'],receive:()=>{},collect:async x=>{collected.push([x.browserId,x.tabId]);return {ok:true,received:1,returned:1}}});
 assert.deepEqual(collected,[['owner-a',4]]);
 assert.equal(calls.some(([m,p])=>p?.browser_instance_id==='other'),false);
 assert.deepEqual(r,{browsers:2,reader_tabs:2,received:1,returned:1,deferred:0,errors:0,unavailable:2});
});
test('busy tab is deferred, not retried blindly',async()=>{
 const session={async call(m){return m==='browser.instances'?{browsers:[{browser_instance_id:'owner',registered:true}]}:{tabs:[{id:5,url}]}}};
 const r=await reconcileEditorialOutboxes({session,browserIds:['owner'],receive:()=>{},collect:async()=>{throw Object.assign(Error('busy'),{code:-32026})}});
 assert.equal(r.deferred,1);assert.equal(r.errors,0);assert.equal(r.received,0);
});
test('one outbox per enrolled book, independent of active tab',async()=>{
 const profiles=[{book_id:'capable',readers:['https://capable.acorsica.org/candidate.html']},
  {book_id:'privai',readers:['https://privai.acorsica.org/book.html','https://privai.acorsica.org/ressources/a.html']}];
 const collected=[];
 const session={async call(method){return method==='browser.instances'?{browsers:[{browser_instance_id:'owner',registered:true}]}:{tabs:[
  {id:1,url},{id:2,url:'https://privai.acorsica.org/book.html?edit=1'},
  {id:3,url:'https://privai.acorsica.org/ressources/a.html?edit=1',active:true},
  {id:4,url:'https://privai.acorsica.org/editions/n1.html?edit=1'},
  {id:5,url:'https://other.example/book.html?edit=1'}]}}};
 const result=await reconcileEditorialOutboxes({session,browserIds:['owner'],profiles,receive:()=>{},
  collect:async x=>{collected.push(x.tabId);return {ok:true,received:1,returned:1}}});
 assert.deepEqual(collected,[1,3]);assert.equal(result.reader_tabs,3);assert.equal(result.received,2);
});

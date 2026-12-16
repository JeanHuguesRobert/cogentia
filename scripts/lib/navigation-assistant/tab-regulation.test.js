import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseTab,regulateOnce,conversationQuiescent} from './tab-regulation.js';
const doc={id:3,url:'https://capable.acorsica.org/',active:false};
const ai={id:4,url:'https://chatgpt.com/c/fixture',active:false};
test('prioritize known documents; protect foreground and transient sessions',()=>{
 assert.equal(chooseTab([ai,doc]).tabId,3);
 assert.equal(chooseTab([{...doc,active:true},ai]).tabId,4);
 assert.equal(chooseTab([{...doc,pinned:true},{...ai,audible:true},{...ai,url:'https://chatgpt.com/'},{...ai,url:'https://mail.yahoo.com/'}]),null);
 assert.equal(chooseTab([{...ai,id:1,lastAccessed:100},{...ai,id:2,lastAccessed:50}]).tabId,2);
});
test('one tick does not act below reserve or during plan; apply parks exactly one',async()=>{
 let ratio=.7,calls=0,parks=0;
 const options={session:{async call(){calls++;return {tabs:[ai,doc]}}},browserInstanceId:'fixture',pressure:()=>ratio,
 park:async(_s,_r,t)=>{parks++;assert.equal(t.tabId,3);assert.equal(t.expectedUrl,doc.url);return {id:'record',snapshot_due:false}}};
 assert.equal((await regulateOnce({...options,apply:true})).decision,'reserve_sufficient');
 assert.equal(calls,0);
 ratio=.9;assert.equal((await regulateOnce(options)).decision,'review_only');assert.equal(parks,0);
 assert.equal((await regulateOnce({...options,apply:true})).decision,'parked');assert.equal(parks,1);
});
test('recheck reserve before effect',async()=>{
 let reads=0;
 const r=await regulateOnce({session:{async call(){return {tabs:[doc]}}},browserInstanceId:'fixture',
  pressure:()=>++reads===1?.9:.7,apply:true,park:()=>assert.fail('unexpected park')});
 assert.equal(r.decision,'reserve_sufficient');
});

test('conversation guard refuses drafts, generation, errors and missing evidence',async()=>{
 const good={ok:true,composer_present:true,composer_blank:true,generating:false,stable_composer:true,send_failure_visible:false};
 const check=v=>conversationQuiescent(ai,{call:async()=>({value:v})},'fixture');
 assert.equal(await check(good),true);
 for(const bad of [{generating:true},{composer_blank:false},{send_failure_visible:true},{composer_present:false},{stable_composer:false},{generating:undefined}]){
  assert.equal(await check({...good,...bad}),false);
 }
 assert.equal(await conversationQuiescent(ai,{call:async()=>{throw Error('timeout')}},'fixture'),false);
});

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


test('bounded screening skips nonquiescent conversations and rechecks under lease',async()=>{
 const good={ok:true,composer_present:true,composer_blank:true,generating:false,stable_composer:true,send_failure_visible:false};
 const busy={...ai,id:1}, quiet={...ai,id:2};
 const seen=[];let parks=0;
 const session={async call(method,params){if(method==='tabs.list')return {tabs:[busy,quiet]};seen.push(params.tabId);return {value:params.tabId===2?good:{...good,generating:true}};}};
 const result=await regulateOnce({session,browserInstanceId:'fixture',pressure:()=>.95,apply:true,park:async(_s,_r,t)=>{
  parks++;assert.equal(t.tabId,2);assert.equal(await t.guard({...quiet,pinned:true},session),false);assert.equal(await t.guard(quiet,session),true);return {id:'record'};
 }});
 assert.equal(result.decision,'parked');assert.equal(parks,1);assert.deepEqual(seen,[1,2,2]);
});
test('unverified candidates cause no effect and screening stays bounded',async()=>{
 let evaluated=0;
 const r=await regulateOnce({session:{async call(method){if(method==='tabs.list')return {tabs:Array.from({length:10},(_,i)=>({...ai,id:i+1}))};evaluated++;throw Error('missing evidence');}},browserInstanceId:'fixture',pressure:()=>.95,apply:true,park:()=>assert.fail('unexpected effect')});
 assert.equal(r.decision,'no_quiescent_tab_in_batch');assert.equal(evaluated,3);
});


test('successive minute slots cover all candidate batches, including the final partial batch',async()=>{
 const checked=[];
 const session={async call(method,params){if(method==='tabs.list')return {tabs:Array.from({length:7},(_,i)=>({...ai,id:i+1}))};checked.push(params.tabId);return {value:{ok:false}};}};
 for(let batchIndex=0;batchIndex<3;batchIndex++){
  const r=await regulateOnce({session,browserInstanceId:'fixture',pressure:()=>.95,batchIndex,apply:true,park:()=>assert.fail('unexpected effect')});
  assert.equal(r.batch,batchIndex);assert.equal(r.batches,3);
 }
 assert.deepEqual(checked,[1,2,3,4,5,6,7]);
});

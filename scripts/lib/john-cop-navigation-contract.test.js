import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationOpenContract,validNavigationOpen} from './john-cop-navigation-contract.js';
const args={action:'open',browser_instance_id:'fixture-browser',url:'https://example.org/',active:false};
test('navigation contract pins the instance and limits its operation to opening an HTTPS tab',()=>{
 assert.equal(validNavigationOpen(args),true);
 for(const invalid of [{...args,action:'close'},{...args,action:'insert_text'},{...args,tab_id:42},
   {...args,browser_instance_id:''},{...args,url:'http://example.org/'},
   {...args,url:'https://user:password@example.org/'},{...args,active:'false'}])
   assert.equal(validNavigationOpen(invalid),false);
});
function adapters({observations=[{tabs:[{id:42,url:''}]},{tabs:[{id:42,url:args.url}]}]}={}){
 let opened=0,reads=0;
 const raw={name:'browser.hosted.interact',risk:'internal_recoverable',kind:'tool',
  async execute(input){assert.deepEqual(input,args);opened++;return {tab:{id:42,url:''}}}};
 const read={name:'browser.hosted.inspect',risk:'read_only',kind:'tool',
  async execute(input){assert.deepEqual(input,{action:'tabs',browser_instance_id:args.browser_instance_id,include_url:true});
   const result=observations[Math.min(reads,observations.length-1)];reads++;return result}};
 return {raw,read,counts:()=>({opened,reads})};
}
test('open acknowledges only the requested destination; reads do not replay the effect',async()=>{
 const {raw,read,counts}=adapters();
 const c=navigationOpenContract(raw,read,{pause:async()=>{}});
 const r=await c.capability.execute(args);
 assert.equal(r.destination_confirmed,true);
 assert.equal(r.tab.id,42);
 assert.equal(r.tab.url,args.url);
 assert.deepEqual(counts(),{opened:1,reads:2});
});
test('missing or ambiguous tab remains unconfirmed and is not opened twice',async()=>{
 for(const observations of [
  [{tabs:[{id:43,url:args.url}]}],
  [{tabs:[{id:42,url:args.url},{id:42,url:args.url}]}]
 ]){
  const {raw,read,counts}=adapters({observations});
  const c=navigationOpenContract(raw,read,{attempts:2,pause:async()=>{}});
  await assert.rejects(c.capability.execute(args),{code:'BROWSER_OPEN_RESULT_UNCONFIRMED'});
  assert.deepEqual(counts(),{opened:1,reads:2});
 }
});

test('tracked opening is the same authorized operation with an additional provenance receipt',async()=>{
 const tracked={...args,owned:true},ownershipRef='owned-tab:11111111-2222-4333-a444-555555555555';
 assert.equal(validNavigationOpen(tracked),true);
 assert.equal(validNavigationOpen({...tracked,active:true}),false);
 assert.equal(validNavigationOpen({...tracked,active:undefined}),false);
 assert.equal(validNavigationOpen({...tracked,owned:'true'}),false);
 const {raw,read}=adapters({observations:[{tabs:[{id:42,url:args.url,active:false}]}]});
 let calls=0;
 const contract=navigationOpenContract({...raw,async execute(input){assert.deepEqual(input,tracked);calls++;return {tab:{id:42},ownershipRef}}},read);
 const result=await contract.capability.execute(tracked);
 assert.equal(result.ownership_ref,ownershipRef);
 assert.equal(result.ownership_kind,'documentary');assert.equal(result.destination_confirmed,true);assert.equal(calls,1);
 const missing=navigationOpenContract({...raw,async execute(){return {tab:{id:42}}}},read);
 await assert.rejects(missing.capability.execute(tracked),{code:'BROWSER_OPEN_RESULT_UNCONFIRMED'});
});


test('ordinary open reports a different observed web destination separately from exact destination confirmation',async()=>{
 const observed='https://auth.example.org/consent';
 const {raw,read,counts}=adapters({observations:[{tabs:[{id:42,url:observed,active:true}]}]});
 const c=navigationOpenContract(raw,read,{attempts:2,pause:async()=>{}});
 const r=await c.capability.execute(args);
 assert.equal(r.ok,true);
 assert.equal(r.tab.id,42);
 assert.equal(r.tab.url,observed);
 assert.equal(r.tab_created,true);
 assert.equal(r.destination_confirmed,false);
 assert.equal(r.navigation_status,'observed_other_destination');
 assert.deepEqual(counts(),{opened:1,reads:2});
});
test('a stale observation or a non-web page cannot establish an alternative destination',async()=>{
 for(const observations of [
  [{tabs:[{id:42,url:'https://other.example/'}]},{tabs:[]}],
  [{tabs:[{id:42,url:'chrome-error://chromewebdata/'}]}],
  [{tabs:[{id:42,url:'https://other.example/'},{id:42,url:'https://other.example/'}]}]
 ]){
  const {raw,read,counts}=adapters({observations});
  await assert.rejects(navigationOpenContract(raw,read,{attempts:2,pause:async()=>{}}).capability.execute(args),{code:'BROWSER_OPEN_RESULT_UNCONFIRMED'});
  assert.deepEqual(counts(),{opened:1,reads:2});
 }
});
test('owned documentary tabs still require the exact destination',async()=>{
 const {raw,read}=adapters({observations:[{tabs:[{id:42,url:'https://other.example/',active:false}]}]});
 const c=navigationOpenContract({...raw,async execute(){return {tab:{id:42},ownershipRef:'owned-tab:11111111-2222-4333-a444-555555555555'}}},read,{attempts:2,pause:async()=>{}});
 await assert.rejects(c.capability.execute({...args,owned:true}),{code:'BROWSER_OPEN_RESULT_UNCONFIRMED'});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSubstackTags,selectSubstackArtifactTags,substackTagPage} from './substack-tags.js';
const target={browserId:'fracta2-hosted',tabId:7,url:'https://demo.substack.com/publish/post/123'};
function fixture({selected=['original'],available=['original','alpha','beta'],lag=0,stuck=false,interference=false,closed=false}={}){
 let current=[...selected],pending=null,remaining=0,open=!closed;
 if(interference&&!available.includes('unexpected'))available=[...available,'unexpected'];
 const calls=[];
 const session={async withTabLease(browser,tab,fn){assert.equal(browser,target.browserId);assert.equal(tab,target.tabId);return fn({async call(method,p){
  assert.equal(method,'page.evaluate');assert.equal(p.expectedUrl,target.url);
  // Decode the final JSON argument, not execute an untrusted browser script.
  const input=JSON.parse(p.code.slice(p.code.lastIndexOf(')({')+2,-1));
  calls.push(input.action+(input.tag?':'+input.tag:''));
  let v;
  if(input.action==='open'){open=true;v={ok:true}}
  else if(input.action==='add'){
   assert.deepEqual(input.expected,current);pending=input.tag;remaining=lag;
   v={ok:true,clicked:input.tag};
  }else if(!open)v={ok:false,reason:'tag_list_closed'};
  else {
   if(pending&&!stuck){if(remaining--<=0){current.push(pending);if(interference)current.push('unexpected');pending=null}}
   v={ok:true,selected:[...current],options:available.map(label=>({label,selected:current.includes(label)}))};
  }
  return {tab:{id:target.tabId,url:target.url},value:{...v,submitted:false}};
 }})}};
 return {session,calls};
}
const run=(f,opts={})=>selectSubstackTags(f.session,{...target,tags:['alpha','beta'],apply:true,wait:async()=>{},polls:4,...opts});
test('additive, delayed readback, preserves existing tags, no duplicate clicks',async()=>{
 const f=fixture({lag:2,closed:true});
 const r=await run(f);assert.deepEqual(r.added,['alpha','beta']);assert.deepEqual(r.selected,['original','alpha','beta']);
 assert.equal(f.calls.filter(c=>c==='add:alpha').length,1);assert.equal(r.submitted,false);
 const again=await run(f);assert.deepEqual(again.added,[]);
});
test('missing tag or inspect does not add or create',async()=>{
 for(const opts of [{tags:['alpha','absent']},{apply:false}]){
 const f=fixture();const r=await run(f,opts);assert.deepEqual(r.added,[]);assert.ok(!f.calls.some(c=>c.startsWith('add:')));
 }
});
test('unconfirmed effect stops without replay; interference stops',async()=>{
 for(const opts of [{stuck:true},{interference:true}]){
 const f=fixture(opts);await assert.rejects(run(f),/substack_tags_(effect_unconfirmed|unexpected_selection)/);
 assert.equal(f.calls.filter(c=>c.startsWith('add:')).length,1);
 }
});
test('artifact tags reuse the publication package without re-entry',async()=>{
 const f=fixture();
 const r=await selectSubstackArtifactTags(f.session,{artifact:{tags:['alpha','beta']},...target,apply:true,wait:async()=>{},polls:4});
 assert.deepEqual(r.added,['alpha','beta']);
 await assert.rejects(selectSubstackArtifactTags(f.session,{artifact:{},...target,apply:true}),/substack_artifact_tags_missing/);
});
test('reject invalid target and duplicate labels',async()=>{
 const f=fixture();await assert.rejects(run(f,{url:'https://example.org/publish/post/123'}),/target_invalid/);
 await assert.rejects(run(f,{tags:['alpha','alpha']}),/target_invalid/);assert.equal(f.calls.length,0);
});
test('page recipe rejects wrong URL before any DOM access',()=>{
 assert.equal(substackTagPage({url:target.url,action:'add'},null,{href:'https://elsewhere.test/'}).reason,'wrong_document');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {documentaryFallback} from './guide-documentary-fallback.mjs';
import {createGuideSynthesisSurface} from './guide-synthesis-surface.mjs';

const question='Comment étudier ce sujet ?';
const source={source_id:'S1',title:'Un document public',url:'https://corpus.fractavolta.com/FractaVolta/README.md',repo:'FractaVolta'};
test('documentary leads remain attributed, with reusable context, never a synthetic conclusion',()=>{
 const f=documentaryFallback({question,profile:'privai',sources:[source],
  excerpts:[{source_id:'S1',text:'Passage public attribué.'},{source_id:'other',text:'UNMATCHED_SENTINEL'}]});
 assert.equal(f.body.mode,'documentary_fallback');assert.equal(f.body.synthesis_available,false);
 assert.equal(f.body.epistemic_status,'documentary_orientation');
 assert.match(f.body.fallback.prompt,/privai.acorsica.org/);
 assert.match(f.body.fallback.prompt,/corpus.fractavolta.com\/llms.txt/);
 assert.ok(f.body.fallback.prompt.includes(question));
 assert.match(f.body.fallback.prompt,/Passage public attribué/);
 assert.doesNotMatch(JSON.stringify(f),/UNMATCHED_SENTINEL/);
});
test('no passage, unavailable retrieval, quota, invalid response and unknown execution still provide a handoff',async()=>{
 const options={question,payload:{cloudflare_disclosure_confirmed:true}};
 for(const [retrieve,client] of [
  [async()=>[],async()=>{throw Error('must not dispatch')}],
  [async()=>{throw Error('unavailable')},async()=>{throw Error('must not dispatch')}],
  [async()=>[{...source,id:'S1',text:'Public excerpt'}],async()=>({ok:false,code:'guide_daily_ceiling',http_status:429})],
  [async()=>[{...source,id:'S1',text:'Public excerpt'}],async()=>({ok:false,code:'guide_candidate_citations_invalid',receipt_ref:'cop:event:fixture',usage:{neurons:22}})],
  [async()=>[{...source,id:'S1',text:'Public excerpt'}],async()=>{throw Error('unknown')}]
 ]){
  const r=await createGuideSynthesisSurface({retrieve,client})(options);
  assert.equal(r.status,200);assert.equal(r.body.synthesis_available,false);assert.ok(r.body.fallback.prompt.includes(question));
  if(r.body.fallback.reason==='guide_candidate_citations_invalid')assert.equal(r.body.inference.usage.neurons,22);
 }
});

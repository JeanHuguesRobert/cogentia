import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {observeGuideResponse,captureGuideResponse,projectGuideObservations} from './guide-service-observation.mjs';
test('one observation per HTTP turn, including degraded delivery, independent of transport',()=>{
 const rows=[],now=()=>new Date('2026-12-28T14:00:00Z');
 const run=(body,transport='json',finished=true)=>{
  const res=new EventEmitter();
  observeGuideResponse(res,{profile:'privai',transport,write:e=>rows.push(e),now,clock:()=>100});
  captureGuideResponse(res,body);
  captureGuideResponse(res,{ok:true,mode:'conversational'});
  if(finished)res.emit('finish');res.emit('close');
 };
 const receipt_ref='cop:event:01234567-89ab-4cde-8f01-234567890abc';
 run({ok:true,mode:'documentary_fallback',synthesis_available:false,question:'SECRET_QUESTION',answer:'SECRET_ANSWER',fallback:{reason:'guide_daily_ceiling',passages:[{excerpt:'SECRET_EXCERPT'}]},sources:[{url:'SECRET_URL'}]});
 run({ok:true,mode:'cloudflare_resident',inference:{receipt_ref,usage:{neurons:22.1623,prompt_tokens:22,completion_tokens:10}}},'sse');
 run({ok:true,mode:'canonical_cache'});
 run({ok:true,mode:'documentary_fallback',inference:{receipt_ref,usage:{neurons:22.1623}}});
 run({ok:true,mode:'conversational'},'sse',false);
 assert.equal(rows.length,10);
 assert.doesNotMatch(JSON.stringify(rows),/SECRET_/);
 const p=projectGuideObservations(rows.map(e=>'GUIDE_OBSERVATION '+JSON.stringify(e)).join('\n'),{now:now()});
 assert.equal(p.completed,5);assert.equal(p.state,'degraded_observed');assert.equal(p.outcomes.synthesis_candidate,1);
 assert.equal(p.outcomes.documentary_leads,1);assert.equal(p.outcomes.documentary_orientation,1);assert.equal(p.outcomes.interrupted,1);
 assert.equal(p.measured_native_receipts,1);assert.equal(p.measured_native_neurons,22.1623);
 assert.equal(p.reasons.guide_daily_ceiling,1);assert.equal(p.profiles.privai.degraded,2);
});
test('unknown is not success or zero spend; partial coverage and unfinished starts survive projection',()=>{
 const rows=[],now=()=>new Date('2026-12-28T14:00:00Z');
 observeGuideResponse(new EventEmitter(),{write:e=>rows.push(e),now});
 const text=rows.map(e=>'GUIDE_OBSERVATION '+JSON.stringify(e)).join('\n');
 const p=projectGuideObservations(text,{now:now(),limit:1});
 assert.equal(p.incomplete,1);assert.equal(p.state,'unknown');assert.equal(p.measured_native_neurons,null);assert.equal(p.coverage,'partial');
});

test('historical test is attributed only on exact evidence; the actual negative outcome remains visible',()=>{
 const e={schema:'cogentia.guide-service-observation/v1',phase:'completed',id:'838736b4-3074-48f1-b242-ff7eb474c09c',
 at:'2026-12-28T15:05:27.294Z',profile:'fractavolta',transport_finished:true,
 outcome:'documentary_leads',reason:'guide_resident_not_enabled'};
 const now=new Date('2026-12-29T10:00:00Z');
 const project=rows=>projectGuideObservations(rows.map(x=>'GUIDE_OBSERVATION '+JSON.stringify(x)).join('\n'),{now});
 const p=project([e,e]);
 assert.equal(p.completed,1);assert.equal(p.state,'degraded_observed');assert.equal(p.assessment,'expected_test_only');
 assert.equal(p.qualification.matched_expected_tests,1);assert.equal(p.qualification.unqualified,0);
 assert.equal(p.latest.qualification.evidence_ref,'cps:eac043aee90d5e8adc90');
 assert.equal(p.outcomes.synthesis_candidate,0);assert.equal(p.measured_native_neurons,null);
 for(const changed of [{id:'different'},{at:'2026-12-28T15:05:27.295Z'},{reason:'other'},{profile:'privai'},{transport_finished:false}]){
  const q=project([{...e,...changed,origin:'reality_test',expectation:'expected_degradation'}]);
  assert.equal(q.qualification.matched_expected_tests,0);assert.equal(q.qualification.unqualified,1);
  assert.equal(q.assessment,'degraded_observed');
 }
 const q=project([e,{...e,id:'different',at:'2026-12-28T16:00:00Z'}]);
 assert.equal(q.assessment,'degraded_observed');assert.equal(q.qualification.unqualified,1);
 const empty=project([]);assert.equal(empty.assessment,'unknown');assert.equal(empty.qualification.matched_expected_tests,null);
 assert.equal(empty.outcomes.synthesis_candidate,undefined);
});

test('server issues the observation id and does not inherit claimed request or response provenance',()=>{
 const res=new EventEmitter(),rows=[],headers={};
 res.setHeader=(k,v)=>headers[k]=v;
 observeGuideResponse(res,{profile:'privai',write:e=>rows.push(e),origin:'reality_test'});
 captureGuideResponse(res,{ok:true,mode:'documentary_fallback',origin:'reality_test',expectation:'expected_degradation'});
 res.emit('finish');
 assert.equal(headers['X-Guide-Observation-Id'],rows[0].id);
 assert.equal(rows[1].id,rows[0].id);assert.equal(rows[1].origin,undefined);
 const p=projectGuideObservations(rows.map(x=>'GUIDE_OBSERVATION '+JSON.stringify(x)).join('\n'));
 assert.equal(p.assessment,'degraded_observed');assert.equal(p.qualification.unqualified,1);
});

test('trusted server policy qualifies capability facts, not visitor origin or intent',async()=>{
 const {qualifyGuideCapabilityFact}=await import('./guide-service-observation.mjs');
 const rows=[],res=new EventEmitter();
 observeGuideResponse(res,{profile:'fractavolta',policy:'cloudflare-resident',expectation:'nominal',write:e=>rows.push(e)});
 captureGuideResponse(res,{ok:true,mode:'documentary_fallback',fallback:{reason:'guide_daily_ceiling'},origin:'reality_test',expectation:'expected_degradation'});
 res.emit('finish');
 const f=qualifyGuideCapabilityFact(rows[1],'resource://fracta2');
 assert.equal(f.result,'negative');assert.equal(f.expectation,'nominal');assert.equal(f.origin,'unqualified');
 assert.equal(qualifyGuideCapabilityFact({...rows[1],reason:'guide_no_public_sources'},'resource://fracta2').result,'unknown');
 assert.equal(qualifyGuideCapabilityFact({...rows[1],transport_finished:false},'resource://fracta2').result,'unknown');
 assert.equal(qualifyGuideCapabilityFact({...rows[1],policy:undefined},'resource://fracta2').expectation,'unknown');
 assert.equal(qualifyGuideCapabilityFact({...rows[1],policy:'cloudflare-resident-disabled'},'resource://fracta2').expectation,'not_expected');
});

test('requested documentary retrieval is not a failed synthesis or a positive synthesis proof',async()=>{
 const {qualifyGuideCapabilityFact}=await import('./guide-service-observation.mjs');
 const rows=[],res=new EventEmitter();
 observeGuideResponse(res,{profile:'fractavolta',policy:'documentary-only',expectation:'not_expected',write:e=>rows.push(e)});
 captureGuideResponse(res,{ok:true,mode:'documentary_retrieval',synthesis_available:false,sources:[{source_id:'public:fixture'}],fallback:{reason:'guide_documentary_requested',passages:[{excerpt:'public text'}]}});
 res.emit('finish');
 const f=qualifyGuideCapabilityFact(rows[1],'resource://fracta2');
 assert.equal(f.scope.policy,'documentary-only');
 assert.equal(f.expectation,'not_expected');
 assert.equal(f.result,'unknown');
 const p=projectGuideObservations(rows.map(e=>'GUIDE_OBSERVATION '+JSON.stringify(e)).join('\n'));
 assert.equal(p.outcomes.documentary_retrieval,1);
 assert.equal(p.outcomes.synthesis_candidate,0);
 assert.equal(p.outcomes.documentary_leads,0);
 assert.equal(p.assessment,'unknown');
});

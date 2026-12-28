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

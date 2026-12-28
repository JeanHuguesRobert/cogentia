import test from 'node:test';
import assert from 'node:assert/strict';
import {matchProviderEvidence} from './reconcile-cloudflare-judgment-observation.mjs';
const day=Date.parse('2026-12-28T00:00:00Z'),start=day+10000,end=start+90000,model='fixture';
const input={scope:'fixture-account',day,start,end,model,knownCount:2,knownNeurons:30.2,
 report:{read_only:true,plan_verified_free:true,account_scope:'fixture-account',
 analytics:{status:'aggregate_observed',start:new Date(day).toISOString(),end:new Date(end+10000).toISOString(),requests:3,neurons:30.2},
 incident:{status:'rows_observed',start:new Date(start-2000).toISOString(),end:new Date(end+2000).toISOString(),
 rows:[{datetime:new Date(end).toISOString(),modelId:model,sampleInterval:1,errorCode:5026,inferenceTimeMs:90000,inputTokens:0,outputTokens:0,neurons:0}]}}};
test('real zero requires a unique unsampled terminal provider observation and matching totals',()=>{
 assert.equal(matchProviderEvidence(input).row.neurons,0);
 const nonzero=structuredClone(input);nonzero.report.incident.rows[0].neurons=7.1;nonzero.report.analytics.neurons=37.3;
 assert.equal(matchProviderEvidence(nonzero).row.neurons,7.1);
});
test('refuse wrong account, paid plan, missing/duplicate/sampled rows, incorrect model, time, count or measured usage',()=>{
 for(const change of [
  x=>x.report.account_scope='another-account',x=>x.report.plan_verified_free=false,
  x=>x.report.incident.rows=[],x=>x.report.incident.rows.push(x.report.incident.rows[0]),
  x=>x.report.incident.rows[0].sampleInterval=2,x=>x.report.incident.rows[0].errorCode=0,
  x=>x.report.incident.rows[0].modelId='different',x=>x.report.incident.rows[0].inferenceTimeMs=100,
  x=>x.report.analytics.requests=2,x=>x.report.analytics.neurons=31,
  x=>x.report.incident.rows[0].neurons=NaN,x=>x.report.analytics.end=new Date(start).toISOString(),
 ]){const x=structuredClone(input);change(x);assert.throws(()=>matchProviderEvidence(x));}
});

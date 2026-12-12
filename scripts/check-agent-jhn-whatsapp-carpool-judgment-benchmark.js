import assert from 'node:assert/strict';
import {CASES,baselineCarpoolBenchmark,runCarpoolJudgmentBenchmark} from './lib/agent-jhn-whatsapp/carpool-judgment-benchmark.js';
const baseline=baselineCarpoolBenchmark();
let count=0;
const fixture=c=>{
 const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 const {start,end,...fields}=c.expected;
 if(start!==undefined){fields.start_time=hhmm(start);fields.end_time=hhmm(end);}
 return {ok:true,usage:{neurons:5},receipt_ref:'cop:event:synthetic-'+c.id,choice:{finish_reason:'tool_calls',message:{tool_calls:[{type:'function',function:{name:'extract_carpool',arguments:JSON.stringify(fields)}}]}}};
};
const r=await runCarpoolJudgmentBenchmark({invoke:async({caseId,request})=>{
 const c=CASES[count++];assert.equal(caseId,c.id);assert.equal(JSON.parse(request.messages[1].content).message,c.text);
 return fixture(c);
}});
assert.equal(r.completed,CASES.length);assert.equal(r.correct,CASES.length);assert.equal(r.observed_neurons,40);
count=0;
const refused=await runCarpoolJudgmentBenchmark({invoke:async()=>{count++;return {ok:false,outcome:'daily_quota_exhausted'}}});
assert.equal(count,1);assert.equal(refused.completed,0);
const missing=await runCarpoolJudgmentBenchmark({invoke:async()=>({...fixture(CASES[0]),receipt_ref:null})});
assert.equal(missing.completed,0);
console.log(JSON.stringify({ok:true,synthetic_cases:CASES.length,deterministic_baseline:baseline,baseline_correct:baseline.filter(r=>r.correct).length,fixture_port_tests:'PASS',real_provider_calls:0},null,2));

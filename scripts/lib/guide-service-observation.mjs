// Operational evidence, not a second accounting ledger. No visitor content.
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {performance} from 'node:perf_hooks';
const exec=promisify(execFile),prefix='GUIDE_OBSERVATION ';
const schema='cogentia.guide-service-observation/v1';
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const quantity=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const code=x=>typeof x==='string'&&/^[a-z][a-z0-9_.-]{0,95}$/.test(x)?x:null;
const receipt=x=>typeof x==='string'&&/^cop:event:[a-f0-9-]{36}$/.test(x)?x:null;
const modes=new Set(['conversational','cloudflare_resident','openrouter_free_fallback','canonical_cache','documentary_retrieval','documentary_fallback','extractive_fallback']);
const observers=new WeakMap();
const outcomesKnown=['synthesis_candidate','cached_answer','documentary_retrieval','documentary_leads','documentary_orientation','refused_or_failed','interrupted','unclassified'];
// Retrospective attribution of the exact observed event, not a rewrite.
// Source: Operium #88 CPS eac043aee90d5e8adc90; host trace
// hct_99b24699-91f6-4734-925b-79a2fa2adbbd.
const historicalTest=Object.freeze({
 id:'838736b4-3074-48f1-b242-ff7eb474c09c',
 at:'2026-12-28T15:05:27.294Z',profile:'fractavolta',
 outcome:'documentary_leads',reason:'guide_resident_not_enabled',
 evidence_ref:'cps:eac043aee90d5e8adc90'
});
function qualifyObservation(e){
 if(e.transport_finished===true&&['id','at','profile','outcome','reason'].every(k=>e[k]===historicalTest[k]))
  return {origin:'reality_test',expectation:'expected_degradation',conformance:'matched',evidence_ref:historicalTest.evidence_ref};
 // Public request fields, including claimed test flags, never attest origin.
 return {origin:'unqualified',expectation:null,conformance:'unknown',evidence_ref:null};
}
export function observeGuideResponse(res,{profile,transport,policy,expectation,write=e=>console.log(prefix+JSON.stringify(e)),now=()=>new Date(),clock=()=>performance.now()}={}){
 if(observers.has(res))return;
 const base={schema,id:randomUUID(),profile:code(profile)||'unknown',transport:transport==='sse'?'sse':'json'};
 // Derived from the selected server route, never from a visitor's claim.
 if(['cloudflare-resident','openrouter-free','legacy-guide','cloudflare-resident-disabled','documentary-only'].includes(policy)){
  base.policy=policy;
  base.expectation=policy==='cloudflare-resident-disabled'||policy==='documentary-only'?'not_expected':expectation==='nominal'?'nominal':'unknown';
 }
 // Server-generated correlation handle for subsequent trusted attribution.
 if(typeof res.setHeader==='function')res.setHeader('X-Guide-Observation-Id',base.id);
 const started=clock();
 const emit=fields=>{try{write({...base,at:now().toISOString(),...fields})}catch{}};
 let result=null,done=false;
 emit({phase:'started'});
 const finish=delivered=>{
  if(done)return;done=true;
  emit({phase:'completed',elapsed_ms:Math.max(0,Math.round(clock()-started)),transport_finished:delivered,
   ...(result||{outcome:'interrupted',mode:null,reason:'terminal_result_missing',source_count:null,excerpt_count:null,usage:null,receipt_ref:null}),
   ...(!delivered?{outcome:'interrupted',reason:'transport_interrupted'}:{})});
 };
 observers.set(res,{capture(body){
  if(result)return;
  const mode=modes.has(body?.mode)?body.mode:null;
  const fallback=body?.synthesis_available===false||mode==='documentary_fallback'||mode==='extractive_fallback';
  const sources=count(body?.sources?.length),excerpts=Array.isArray(body?.fallback?.passages)?body.fallback.passages.filter(p=>typeof p?.excerpt==='string'&&p.excerpt.trim()).length:null;
  const native=body?.inference;
  const ref=receipt(native?.receipt_ref);
  const usage=ref&&quantity(native?.usage?.neurons)!==null?{neurons:native.usage.neurons,
    prompt_tokens:count(native.usage.prompt_tokens),completion_tokens:count(native.usage.completion_tokens)}:null;
  const provider=code(native?.provider)||code(body?.cost_estimate?.synthesis);
  const model=typeof (native?.model||body?.cost_estimate?.model)==='string'&&/^[a-zA-Z0-9@._:/-]{1,120}$/.test(native?.model||body?.cost_estimate?.model)?(native?.model||body?.cost_estimate?.model):null;
  const outcome=mode==='documentary_retrieval'&&body?.ok===true?'documentary_retrieval':fallback?(sources?'documentary_leads':'documentary_orientation'):
    body?.ok!==true?'refused_or_failed':mode==='canonical_cache'?'cached_answer':
    ['conversational','cloudflare_resident','openrouter_free_fallback'].includes(mode)?'synthesis_candidate':'unclassified';
  result={outcome,mode,reason:code(body?.fallback?.reason)||code(body?.error)||(fallback?'guide_synthesis_unavailable':null),
   source_count:sources,excerpt_count:excerpts,provider,model,usage,receipt_ref:ref};
 }});
 res.once('finish',()=>finish(true));res.once('close',()=>finish(res.writableFinished===true));
}
export function captureGuideResponse(res,body){observers.get(res)?.capture(body);}

// Local journal adapter: qualification is based on server observations, not
// on request provenance. Historical test attribution has its exact CPS proof.
export function qualifyGuideCapabilityFact(e,node){
 if(e?.schema!==schema||e.phase!=='completed'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(e.id||'')||
    !Number.isFinite(Date.parse(e.at))||!code(e.profile)||!outcomesKnown.includes(e.outcome))
  throw Error('invalid_guide_terminal_evidence');
 const qualified=qualifyObservation(e);
 const historical=qualified.conformance==='matched';
 const known=['cloudflare-resident','openrouter-free','legacy-guide','cloudflare-resident-disabled','documentary-only'].includes(e.policy);
 const policy=historical?'cloudflare-resident-disabled':known?e.policy:'unknown';
 const expectation=historical?'expected_degradation':['cloudflare-resident-disabled','documentary-only'].includes(policy)?'not_expected':
  known&&e.expectation==='nominal'?'nominal':'unknown';
 const reason=code(e.reason);
 // No relevant public document, deliberate refusals and interrupted delivery
 // do not establish an inference failure or recovery.
 const documentary=['documentary_leads','documentary_orientation'].includes(e.outcome);
 const noSource=['guide_no_public_sources','guide_public_retrieval_unavailable'].includes(reason);
 const result=e.transport_finished!==true?'unknown':
  e.outcome==='synthesis_candidate'?'positive':e.outcome==='cached_answer'?'cached':
  documentary&&!noSource?'negative':e.outcome==='refused_or_failed'?'refused':'unknown';
 return {schema:'operium.capability-evidence/v1',id:e.id,at:e.at,
  scope:{node,service:'guide',profile:e.profile,capability:'synthesis',policy},
  result,expectation,origin:historical?'reality_test':'unqualified',
  evidence_ref:historical?qualified.evidence_ref:'guide-observation:'+e.id,reason,
  expected_reason:historical?historicalTest.reason:null};
}

export function projectGuideObservations(lines,{now=new Date(),limit=2000}={}){
 const since=+now-86400000,starts=new Map(),ends=new Map();
 let invalid=0;const rows=String(lines||'').split('\n').filter(l=>l.startsWith(prefix));
 for(const line of rows.slice(-limit)){
  try{
   const e=JSON.parse(line.slice(prefix.length));
   if(e.schema!==schema||typeof e.id!=='string'||!Number.isFinite(Date.parse(e.at)))throw Error();
   if(Date.parse(e.at)<since||Date.parse(e.at)>+now)continue;
   if(e.phase==='started')starts.set(e.id,e);
   else if(e.phase==='completed')ends.set(e.id,e);
   else throw Error();
  }catch{invalid++;}
 }
 const outcomes=Object.create(null),reasons=Object.create(null),profiles=Object.create(null);let measured=0,neurons=0,latest=null;const refs=new Set();
 const accepted=new Set(outcomesKnown);
 if(ends.size)for(const outcome of outcomesKnown)outcomes[outcome]=0;
 let matchedTests=0,unqualified=0;
 const unmatchedOutcomes=Object.create(null);
 for(const e of ends.values()){
  const outcome=accepted.has(e.outcome)?e.outcome:'unclassified';
  outcomes[outcome]=(outcomes[outcome]||0)+1;
  const qualification=qualifyObservation(e);
  if(qualification.conformance==='matched')matchedTests++;
  else{unqualified++;unmatchedOutcomes[outcome]=(unmatchedOutcomes[outcome]||0)+1;}
  const profile=code(e.profile)||'unknown';const p=profiles[profile]??={completed:0,degraded:0};p.completed++;
  if(['documentary_leads','documentary_orientation'].includes(outcome))p.degraded++;
  const reason=code(e.reason);
  if(reason)reasons[reason]=(reasons[reason]||0)+1;
  if(receipt(e.receipt_ref)&&quantity(e.usage?.neurons)!==null&&!refs.has(e.receipt_ref)){
   refs.add(e.receipt_ref);measured++;neurons+=e.usage.neurons;
  }
  if(!latest||e.at>latest.at)latest={id:e.id,at:e.at,profile,outcome,reason,elapsed_ms:count(e.elapsed_ms),qualification};
 }
 const incomplete=[...starts.keys()].filter(id=>!ends.has(id)).length;
 const overdue=[...starts.values()].filter(e=>!ends.has(e.id)&&+now-Date.parse(e.at)>180000).length;
 const degraded=(outcomes.documentary_leads||0)+(outcomes.documentary_orientation||0);
 const state=degraded?'degraded_observed':(outcomes.refused_or_failed||outcomes.interrupted||overdue)?'attention_required':outcomes.synthesis_candidate?'synthesis_observed':'unknown';
 const coverage=rows.length>=limit||invalid?'partial':'retained_journal_only';
 const assessment=unmatchedOutcomes.documentary_leads||unmatchedOutcomes.documentary_orientation?'degraded_observed':
  unmatchedOutcomes.refused_or_failed||unmatchedOutcomes.interrupted||overdue?'attention_required':
  unmatchedOutcomes.synthesis_candidate?'synthesis_observed':
  matchedTests>0&&unqualified===0&&incomplete===0&&coverage==='retained_journal_only'?'expected_test_only':'unknown';
 return {schema:'cogentia.guide-effectiveness/v1',state,assessment,window_hours:24,observed_at:now.toISOString(),
  coverage,completed:ends.size,incomplete,overdue,outcomes,reasons,profiles,
  qualification:{matched_expected_tests:ends.size?matchedTests:null,unqualified:ends.size?unqualified:null},
  measured_native_receipts:measured,measured_native_neurons:measured?Number(neurons.toFixed(4)):null,latest};
}
let cached=null,pending=null;
export async function readGuideEffectiveness(){
 if(!process.env.INVOCATION_ID)return {schema:'cogentia.guide-effectiveness/v1',state:'unknown',reason:'service_journal_not_configured'};
 if(cached&&Date.now()-cached.at<5000)return cached.value;
 if(pending)return pending;
 pending=(async()=>{
  let value;
  try{
   let stdout;
   try{({stdout}=await exec('journalctl',['-u','mcp-cogentia.service','--since','24 hours ago','--grep','^GUIDE_OBSERVATION ','--output=cat','--no-pager','-n','2001'],{timeout:2000,maxBuffer:4*1024*1024}));}
   catch(e){if(e.code===1&&!e.stderr&&!e.stdout)stdout='';else throw e;}
   value=projectGuideObservations(stdout);
  }catch{value={schema:'cogentia.guide-effectiveness/v1',state:'unknown',reason:'service_journal_unavailable'};}
  cached={at:Date.now(),value};return value;
 })();
 try{return await pending;}finally{pending=null;}
}

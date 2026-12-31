import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {randomBytes} from 'node:crypto';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {recordMandateControl} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {CF_FREE_CHAT_NODE,CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {createOfflineJohnIssuerVerifier} from './john-offline-issuer-verifier.js';
import {issueVerifiedJohnRoot} from './john-root-issuance.js';
import {ROOT_MANDATE_KIND,RESERVED_ACTIONS,canonicalProposalBytes,proposalHash} from './john-root-mandate.js';
import {sshFingerprint,SSHSIG_NAMESPACE} from './john-sshsig-approval.js';
import {GUIDE_NAMESPACE,GUIDE_SYNTHESIS_REF,CIVIC_SYNTHESIS_REF,prepareGuideServiceMandate,issueGuideServiceMandate} from './guide-service-mandate.mjs';
import {JOHN_NATIVE_OBSERVATION_POLICY} from './john-native-resource-scope.mjs';
import {createJohnDailyNativePoolIssuer} from './john-native-resource-policy.mjs';
import {buildGuideSynthesisRequest,createGuideAdmissionSigner,createGuideAdmissionVerifier,GUIDE_ADMISSION_HEADER} from './guide-synthesis-admission.mjs';
import {guideDailyExposure} from './guide-synthesis-resident.mjs';
import {createGuideSynthesisClient} from './guide-synthesis-client.mjs';

const lib=fileURLToPath(new URL('.',import.meta.url)),inseme=resolve(lib,'../../../inseme'),mag=join(inseme,'packages/magistral'),cop=join(inseme,'packages/cop-core/src');
const uri=p=>JSON.stringify(pathToFileURL(p).href);
const request=question=>buildGuideSynthesisRequest({question,sources:[{id:'S1',repo:'FractaVolta',visibility:'public',url:'https://github.com/JeanHuguesRobert/FractaVolta/blob/main/README.md',text:'Public synthetic evidence.'}]});
const vault={withSecret:async(ref,fn)=>fn(ref.endsWith('api_key')?'fixture-token':'a'.repeat(32))};
const n=x=>Math.round(x*10000);
async function fixture(t,mandateRef=GUIDE_SYNTHESIS_REF){
 const cwd=mkdtempSync(join(tmpdir(),'guide-resident-')),db=join(cwd,'cop.sqlite'),key=join(cwd,'issuer'),script=join(cwd,'pilot.mjs');
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const transportKey=randomBytes(32),token='fixture-service-token';
 execFileSync('ssh-keygen',['-q','-t','rsa','-b','2048','-N','','-f',key]);
 const pub=readFileSync(key+'.pub','utf8'),fingerprint=sshFingerprint(pub),keys={trustedSshPublicKey:pub,expectedSshFingerprint:fingerprint};
 const store=createSqliteCopEventStore(db,{guardBudgetHistory:true});t.after(()=>store.close());
 let i=0;
 const sign=(p,namespace)=>{
  const path=join(cwd,'signed-'+(++i));writeFileSync(path,canonicalProposalBytes(p));
  execFileSync('ssh-keygen',['-Y','sign','-f',key,'-n',namespace,path],{stdio:['ignore','ignore','ignore']});
  return readFileSync(path+'.sig','utf8');
 };
 const from=new Date(Date.now()-86400000).toISOString(),until=new Date(Date.now()+7*86400000).toISOString();
 const root={kind:ROOT_MANDATE_KIND,mandate_id:'mandate:jhn:john-root',version:'v1',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:from,valid_until:until,scope:{allowed_actions:['host.process.run','vault.secret.use'],forbidden_actions:[...RESERVED_ACTIONS],
   native_resource_allowance:JOHN_NATIVE_OBSERVATION_POLICY,vault_policy:{agent_visible_values:false},
   standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]},
  max_delegation_depth:1,budget_limits:{max_steps:100}};
 const rootResult=issueVerifiedJohnRoot({store,proposal:root,approval:{kind:'cogentia.principal-sshsig/v1',principal_ref:root.principal_ref,
  payload_hash:proposalHash(root),key_fingerprint:fingerprint,signature:sign(root,SSHSIG_NAMESPACE)},...keys});
 assert.equal(rootResult.ok,true,JSON.stringify(rootResult));
 const verifyIssuer=createOfflineJohnIssuerVerifier(keys);
 const p=prepareGuideServiceMandate({store,verifyIssuer,mandate_ref:mandateRef,valid_from:from,valid_until:until});
 assert.equal(p.ok,true,JSON.stringify(p));
 const fund=await createJohnDailyNativePoolIssuer({store,verifyIssuer,vault})();
 assert.equal(fund.ok,true,JSON.stringify(fund));
 const {budget_id,dimension}=fund,ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const issue=()=>{
  const r=issueGuideServiceMandate({store,verifyIssuer,...keys,proposal:p.proposal,signature:sign(p.proposal,GUIDE_NAMESPACE)});
  assert.equal(r.ok,true,JSON.stringify(r));
 };
 const state=()=>guideDailyExposure({store,budget_id,dimension,version:ledger.snapshot().version,mandateRef});
 const signer=createGuideAdmissionSigner({key:transportKey,mandateRef});
 // Actual resolver and provider transport adapter run in the real Deno
 // pilot. Only the provider and fixture Vault are simulated.
 writeFileSync(script,`
import {boot} from ${uri(join(mag,'pilots/reference-js/src/main.js'))};
import {createSqliteCopEventStore} from ${uri(join(cop,'sqlite-cop-event-store.js'))};
import {createOfflineJohnIssuerVerifier} from ${uri(join(lib,'john-offline-issuer-verifier.js'))};
import {createGuideResidentResolver} from ${uri(join(lib,'guide-synthesis-resident.mjs'))};
const store=createSqliteCopEventStore("cop.sqlite",{guardBudgetHistory:true}),keys=${JSON.stringify(keys)};
const resolveNativeOperation=createGuideResidentResolver({store,verifyIssuer:createOfflineJohnIssuerVerifier(keys),...keys,
 transportKey:Uint8Array.from(${JSON.stringify([...transportKey])}),getVault:async()=>({withSecret:async(ref,fn)=>fn(ref.endsWith("api_key")?"fixture-token":"a".repeat(32))}),
 fetchImpl:async(url,opts)=>{
  if(opts.method==="GET")return Response.json({success:true,result:url.endsWith("/tokens/verify")?{status:"active"}:url.endsWith("/subscriptions")?[]:{configured:true}});
  const body=JSON.parse(opts.body),q=JSON.parse(body.messages[1].content).question;
  await Deno.writeTextFile("posts.ndjson",JSON.stringify({q,pid:Deno.pid})+"\\n",{append:true});
  if(q==="unknown")throw Error("fixture uncertain provider");
  if(q==="hold")await new Promise(r=>setTimeout(r,500));
  return Response.json({choices:[{finish_reason:"tool_calls",message:{content:null,tool_calls:[{id:"fixture",type:"function",function:{name:"propose_guide_answer",arguments:"{\\"answer\\":\\"A [S1]\\"}"}}]}}],usage:{neurons:95,prompt_tokens:166,completion_tokens:107,total_tokens:273}});
 }});
await boot({resolveNativeOperation:async args=>{
 const op=await resolveNativeOperation(args);
 if(!op){console.error("fixture resolver refused");return null;}
 return async request=>{const r=await op(request);console.error("fixture result",r.ok,r.code,r.outcome);return r;};
}});
`);
 async function withPilot(fn){
  const sock=net.createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));
  const child=spawn('deno',['run','--no-lock','--config',join(mag,'deno.json'),'--allow-read','--allow-write='+cwd,'--allow-run=/usr/bin/ssh-keygen','--allow-env','--allow-net=127.0.0.1:'+port,script],
   {cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:cwd,DENO_DIR:process.env.DENO_DIR||join(process.env.HOME,'.cache/deno')},stdio:['pipe','pipe','pipe']});
  let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  const done=once(child,'close');child.stdin.end(JSON.stringify({runtime:{host:'127.0.0.1',port},input:{map:[{...CF_FREE_CHAT_NODE},{id:'paid',tier:'fallback',model:'paid',url:'https://paid.invalid'}]},secrets:{MAGISTRAL_API_KEY:token}}));
  try{
   for(let i=0;i<100&&!output.includes('MAGISTRAL_READY');i++){if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100))}
   assert.ok(output.includes('MAGISTRAL_READY'),output);
   const submit=(input,admission=signer({request:input,disclosureConfirmed:true}))=>fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{method:'POST',
    headers:{'content-type':'application/json',authorization:'Bearer '+token,[GUIDE_ADMISSION_HEADER]:admission},
    body:JSON.stringify({model:'cloudflare-free',stream:false,...input})});
   const client=createGuideSynthesisClient({baseUrl:'http://127.0.0.1:'+port,apiKey:token,transportKey,mandateRef});
   try{return await fn(submit,child.pid,client)}catch(e){console.error(output);console.error(JSON.stringify({exposure:state(),posts:posts().length}));throw e}
  }finally{child.kill('SIGTERM');await done}
 }
 const posts=()=>{try{return readFileSync(join(cwd,'posts.ndjson'),'utf8').trim().split('\n').map(JSON.parse)}catch{return []}};
 return {store,issue,state,ledger,budget_id,dimension,signer,withPilot,posts};
}

test('transport binds exact consented request, scope, expiry and UTC day',()=>{
 const key=randomBytes(32);let time=Date.parse('2026-12-28T23:59:30Z');
 const sign=createGuideAdmissionSigner({key,now:()=>time}),verify=createGuideAdmissionVerifier({key,now:()=>time});
 const a=request('A'),b=request('B');
 assert.throws(()=>sign({request:a,disclosureConfirmed:false}));
 const token=sign({request:a,disclosureConfirmed:true});
 assert.ok(verify({request:a,token}));assert.equal(verify({request:b,token}),null);
 assert.equal(verify({request:a,token:token.slice(0,-5)+'xxxxx'}),null);
 assert.throws(()=>buildGuideSynthesisRequest({question:'a',sources:[{id:'S1',repo:'FractaVolta',visibility:'private',url:'https://github.com/JeanHuguesRobert/FractaVolta/blob/main/README.md',text:'fixture'}]}));
 time+=31000;assert.equal(verify({request:a,token}),null);
});

test('real resident HTTP, separately signed service, exact transport, cumulative daily cap and durable replay', {timeout:60000},async t=>{
 const f=await fixture(t);const first=request('first'),ticket=f.signer({request:first,disclosureConfirmed:true});
 const receipts=[];
 await f.withPilot(async (submit,pid,client)=>{
  const noConsent=await client({question:'first',sources:JSON.parse(first.messages[1].content).sources,disclosureConfirmed:false});
  assert.equal(noConsent.code,'guide_surface_admission_refused');assert.equal(f.posts().length,0);
  assert.equal((await submit(first,ticket)).status,403);assert.equal(f.posts().length,0);
  f.issue();
  assert.equal((await submit(request('tampered'),ticket)).status,403);
  const res=await submit(first,ticket);assert.equal(res.status,200,await res.clone().text());
  const body=await res.json();assert.equal(body.usage.neurons,95);assert.equal(body.model,CF_FREE_CHAT_MODEL);
  receipts.push(body._cloudflare_receipt_ref);assert.equal(res.headers.get('X-COP-Accounting-Receipt'),receipts[0]);
  assert.deepEqual(f.state(),{settled:n(95),reserved:0,attempts:1});
  assert.equal((await submit(first,ticket)).status,502);
 });
 await f.withPilot(async (submit,pid,client)=>{
  assert.equal((await submit(first,ticket)).status,502);
  const candidate=await client({question:'client',sources:JSON.parse(first.messages[1].content).sources,disclosureConfirmed:true});
  assert.equal(candidate.ok,true,JSON.stringify(candidate));assert.equal(candidate.answer,'A [S1]');
  assert.equal(candidate.validation_status,'citation_shape_pass_review_required');assert.equal(candidate.usage.neurons,95);
  assert.equal(candidate.sources.length,1);receipts.push(candidate.receipt_ref);
  for(let i=0;i<2;i++){
   const res=await submit(request('next-'+i));assert.equal(res.status,200,await res.clone().text());
   receipts.push((await res.json())._cloudflare_receipt_ref);
  }
  assert.deepEqual(f.state(),{settled:n(380),reserved:0,attempts:4});
  // Two independent HTTP processes compete for the last admissible
  // reservation. The common parent CAS, not an in-process lock, fences it.
  await f.withPilot(async other=>{
   const outcomes=await Promise.all([submit(request('hold')),other(request('hold'))]);
   assert.deepEqual(outcomes.map(x=>x.status).sort(),[200,429]);
   receipts.push((await outcomes.find(x=>x.status===200).json())._cloudflare_receipt_ref);
  });
  const denied=await submit(request('over daily ceiling'));assert.equal(denied.status,429);
  assert.equal((await denied.json()).code,'guide_daily_ceiling');
 });
 assert.deepEqual(f.state(),{settled:n(475),reserved:0,attempts:5});
 assert.equal(f.posts().length,5);
 assert.equal(new Set(receipts).size,5);
 for(const ref of receipts){
  const e=f.store.replay().find(e=>'cop:event:'+e.event_id===ref);
  assert.equal(e.event_type,'ExecutionBudgetSettlement');
  assert.equal(e.topic.id,'execution-budget:'+f.budget_id);
  assert.equal(e.payload.usage[f.dimension],n(95));
 }
 const direct=f.ledger.startObservation({idempotency_key:'direct',request_hash:'sha256:'+'1'.repeat(64),expected_version:f.ledger.snapshot().version});
 assert.equal(direct.ok,true);
 assert.equal(f.ledger.recordObservation({observation_id:direct.observation_id,expected_version:f.ledger.snapshot().version,usage:{[f.dimension]:n(1)},evidence:{evidence_ref:'fixture'}}).ok,true);
 assert.equal(f.ledger.snapshot().settled[f.dimension],n(476));
 assert.equal(f.store.auditCommitments().ok,true);
});

test('unknown outcome keeps reservation; revocation blocks new admission', {timeout:45000},async t=>{
 const f=await fixture(t);f.issue();
 await f.withPilot(async submit=>{
  const r=await submit(request('unknown'));assert.equal(r.status,502,await r.clone().text());
  assert.deepEqual(f.state(),{settled:0,reserved:n(100),attempts:1});
  assert.equal(f.ledger.startObservation({idempotency_key:'direct',request_hash:'sha256:'+'1'.repeat(64),expected_version:f.ledger.snapshot().version}).ok,false);
  recordMandateControl(f.store,{principal_ref:'principal:jhn',mandate_ref:GUIDE_SYNTHESIS_REF,action:'revoke'});
  assert.equal((await submit(request('revoked'))).status,403);
 });
 assert.equal(f.posts().length,1);assert.equal(f.store.auditCommitments().ok,true);
});


test('parent headroom is preserved before any Guide reservation or POST', {timeout:30000},async t=>{
 const f=await fixture(t);f.issue();
 const prior=f.ledger.startObservation({idempotency_key:'direct-prior',request_hash:'sha256:'+'1'.repeat(64),expected_version:f.ledger.snapshot().version});
 assert.equal(prior.ok,true);
 assert.equal(f.ledger.recordObservation({observation_id:prior.observation_id,expected_version:f.ledger.snapshot().version,
   usage:{[f.dimension]:n(7950)},evidence:{evidence_ref:'fixture'}}).ok,true);
 await f.withPilot(async submit=>{
  const denied=await submit(request('headroom'));assert.equal(denied.status,403);
  assert.equal((await denied.json()).code,'guide_parent_headroom');
 });
 assert.deepEqual(f.state(),{settled:0,reserved:0,attempts:0});
 assert.equal(f.posts().length,0);
 assert.equal(f.ledger.snapshot().available[f.dimension],n(2050));
 assert.equal(f.store.auditCommitments().ok,true);
});

test('Guide client preserves measured cost on invalid candidate and never retries or executes a tool',async()=>{
 const input=request('client-check'),sources=JSON.parse(input.messages[1].content).sources;
 const receipt='cop:event:01234567-89ab-4cde-8f01-234567890abc';
 let calls=0,mode='bad-citation';
 const client=createGuideSynthesisClient({baseUrl:'http://127.0.0.1:8880',apiKey:'fixture',transportKey:randomBytes(32),
  fetchImpl:async(url,opts)=>{
   calls++;assert.equal(url.pathname,'/v1/chat/completions');assert.equal(opts.redirect,'error');
   if(mode==='timeout')throw Error('fixture');
   return Response.json({model:CF_FREE_CHAT_MODEL,_cloudflare_receipt_ref:receipt,usage:{neurons:12,prompt_tokens:22,completion_tokens:10,total_tokens:32},
    choices:[{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',
       arguments:JSON.stringify({answer:'A [S2]'})}}]}}]},
    {headers:{'X-COP-Accounting-Receipt':mode==='mismatch'?'cop:event:wrong':receipt}});
  }});
 const opts={question:'client-check',sources,disclosureConfirmed:true};
 const bad=await client(opts);assert.equal(bad.code,'guide_candidate_citations_invalid');assert.equal(bad.receipt_ref,receipt);assert.equal(bad.usage.neurons,12);
 mode='mismatch';assert.equal((await client(opts)).code,'guide_resident_receipt_unconfirmed');
 mode='timeout';assert.equal((await client(opts)).outcome,'uncertain');
 assert.equal(calls,3);
});

 test('Civic synthesis uses the same resident, distinct service proof and allocation; no cross-profile token', {timeout:30000},async t=>{
 const f=await fixture(t,CIVIC_SYNTHESIS_REF);
 const sources=[{id:'S1',repo:'inseme',visibility:'public',url:'https://github.com/JeanHuguesRobert/inseme/blob/'+'a'.repeat(40)+'/apps/platform/public/docs/guide-citoyen-actes.md#L1-L2',text:'Public synthetic civic evidence.'}];
 const q=buildGuideSynthesisRequest({question:'convocations',sources},CIVIC_SYNTHESIS_REF);
 assert.throws(()=>buildGuideSynthesisRequest({question:'convocations',sources}));
 assert.throws(()=>buildGuideSynthesisRequest({question:'convocations',sources:[{...sources[0],url:sources[0].url.replace('guide-citoyen-actes.md','private.md')}]},CIVIC_SYNTHESIS_REF));
 await f.withPilot(async(submit,pid,client)=>{
  const refused=await submit(q);assert.equal(refused.status,403);assert.equal(f.posts().length,0);
  f.issue();
  const r=await client({question:'convocations',sources,disclosureConfirmed:true});assert.equal(r.ok,true,JSON.stringify(r));
  assert.equal(r.usage.neurons,95);assert.match(r.receipt_ref,/^cop:event:/);
  assert.deepEqual(f.state(),{settled:n(95),reserved:0,attempts:1});
  assert.deepEqual(guideDailyExposure({store:f.store,budget_id:f.budget_id,dimension:f.dimension,version:f.ledger.snapshot().version}),{settled:0,reserved:0,attempts:0});
 });
 assert.equal(f.posts().length,1);assert.equal(f.store.auditCommitments().ok,true);
});

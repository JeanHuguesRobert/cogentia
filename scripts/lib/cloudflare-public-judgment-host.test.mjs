import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger,recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createCanonicalStandingMissionResolver,STANDING_MANDATE_REF,STANDING_BUDGET_ID,STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';
import {createJohnDailyNativePoolIssuer} from './john-native-resource-policy.mjs';
import {JOHN_NATIVE_RESOURCE_POLICY} from './john-native-resource-scope.mjs';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {createCloudflarePublicJudgmentHost,publicCarpoolRecipeCommand,publicJudgmentRecipeCommand} from './cloudflare-public-judgment-host.mjs';

test('registered public Judgment recipes share admission and accounting, validate candidates and prevent replay',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:STANDING_MANDATE_REF});
 const vault={withSecret:async(ref,fn)=>fn(ref.endsWith('account_id')?'a'.repeat(32):'fixture-secret')};
 let posts=0,ordinary=0,leases=0;
 let currentSignal;
 const signals=new Set();
 let router;
 try{
 recordMandateDeclaration(store,{mandate_id:STANDING_MANDATE_REF,version:'v10',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-01-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',
  scope:{allowed_actions:['host.process.run','vault.secret.use'],budget_ceiling:{max_steps:30},vault_policy:{agent_visible_values:false},
   standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}],
   native_resource_allowance:JOHN_NATIVE_RESOURCE_POLICY}});
 recordExecutionBudgetGrant(store,{budget_id:STANDING_BUDGET_ID,mandate_ref:STANDING_MANDATE_REF,principal_ref:'principal:jhn',limits:{max_steps:30}});
 const funded=await createJohnDailyNativePoolIssuer({store,verifyIssuer,vault})();
 assert.equal(funded.ok,true,JSON.stringify(funded));
 const root=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:STANDING_BUDGET_ID,require_authority_grant:true});
 const native=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:funded.budget_id,require_authority_grant:true});
 const resolver=createCloudflarePublicJudgmentHost({store,verifyIssuer,getVault:async()=>{leases++;return vault;},fetchImpl:async(url,opts)=>{
   assert.ok(opts.signal instanceof AbortSignal);
   assert.equal(opts.signal.aborted,false);
   if(opts.method==='GET'&&url.endsWith('/tokens/verify')){currentSignal=opts.signal;signals.add(currentSignal);}
   assert.equal(opts.signal,currentSignal);
   if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
   posts++;
   const body=JSON.parse(opts.body);
   assert.equal(body.model,'@cf/zai-org/glm-4.7-flash');
   const uncapped=!Object.hasOwn(body,'max_tokens');
   if(uncapped){assert.equal(Object.hasOwn(body,'max_completion_tokens'),false);assert.equal(native().snapshot().reserved[funded.dimension]+native().snapshot().settled[funded.dimension],native().snapshot().limits[funded.dimension]);}
   else assert.equal(body.max_tokens,body.tools[0].function.name==='propose_review'?1000:512);
   if(body.tools[0].function.name==='propose_review'){
     const input=JSON.parse(body.messages[1].content);
     assert.equal(input.locale,'fr');
     assert.ok(input.candidate_A&&input.candidate_B);
     assert.ok(!JSON.stringify(input).includes('control-clear-'));
     const score={correctness:5,relevance:5,grounding:5,epistemic_caution:5,usability:5,language:5};
     const review={winner:'A',confidence:0.9,critical_regression:{A:false,B:true},scores:{A:score,B:{...score,correctness:1}},reasons:['Fixture verdict only.']};
     return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'fixture-review',type:'function',function:{name:'propose_review',arguments:JSON.stringify(review)}}]}}],usage:{prompt_tokens:800,completion_tokens:150,total_tokens:950,neurons:15}});
   }
   if(body.tools[0].function.name==='propose_guide_answer'){
     const input=JSON.parse(body.messages[1].content);
     assert.equal(input.question,'Qu’est-ce que FractaVolta ?');
     assert.equal(input.sources.length,2);
     assert.ok(input.sources.every(s=>s.url.includes('b354fa90d21204d9ef3d91c76106082232f21386')));
     return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'fixture-guide',type:'function',function:{name:'propose_guide_answer',arguments:JSON.stringify({answer:'FractaVolta relie énergie et intelligence civique [S1]. Seconde Vie vise à réutiliser les actifs sous-utilisés [S2]. Son offre est encore une source de travail [S2].'})}}]}}],usage:{prompt_tokens:800,completion_tokens:120,total_tokens:920,neurons:12}});
   }
   if(body.tools[0].function.name==='propose_correction'){
     const input=JSON.parse(body.messages[1].content);
     assert.ok(['ChatGPT via manual human handoff','generic reader via manual human handoff'].includes(input.destination));
     assert.ok(input.code.includes('function assign(task)'));
     const args=input.destination.startsWith('ChatGPT')?{code:uncapped?'x'.repeat(7000):'fixture candidate, never executed',assertions:'fixture assertions'}:{code:'incomplete candidate'};
     return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'fixture-code',type:'function',function:{name:'propose_correction',arguments:JSON.stringify(args)}}]}}],usage:uncapped?{prompt_tokens:200,completion_tokens:2000,total_tokens:2200,neurons:75}:{prompt_tokens:200,completion_tokens:100,total_tokens:300,neurons:5}});
   }
   if(posts===2)return Response.json({success:false,errors:[{code:3040,message:'fixture-private-body'}]},{status:429});
   assert.equal(JSON.parse(body.messages[1].content).message,'Je propose Corte → Bastia demain à 8h, 2 places.');
   return Response.json({choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[{id:'fixture',type:'function',function:{name:'extract_carpool',arguments:JSON.stringify({kind:'offer',from:'corte',to:'bastia',date:'2026-12-13',start_time:'08:00',end_time:'08:00',seats:2})}}]}}],usage:{prompt_tokens:200,completion_tokens:100,total_tokens:300,neurons:5}});
 }});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'},{headers:{authorization:'Bearer fixture-token'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':STANDING_TRANSPORT_LABEL}});
 const ctx={auth:{...auth,lockers:{private:{read:true,write:true}}},trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,mandate:auth.mandate_ref,target:'node:fracta2',provider:'unix-process'};
 router=createHostCapabilityRouter({cacheKey:'public-judgment-fixture',providerName:'unix-process',
   missionAuthorityResolver:createCanonicalStandingMissionResolver({store,verifyIssuer}),
   resolveAdmittedRecipe:resolver,
   providerFactory:async()=>({start:async()=>{},invoke:async()=>{ordinary++;return {ok:true,exit_code:0,stdout:'ordinary',stderr:''}}})});
 const call=command=>router.invoke('host.process.run',{command,execution_mode:'normal',timeout_ms:5000},ctx);
 const direct=await resolver({command:publicCarpoolRecipeCommand('formal'),capability:'host.process.run',target:'node:fracta2',provider:'unix-process',executionMode:'normal',callerAuth:auth,timeoutMs:5000});
 assert.equal((await direct.invoke()).ok,false);
 assert.equal(leases,0);assert.equal(posts,0);
 const missing=await call(publicCarpoolRecipeCommand('unknown'));
 assert.equal(missing.ok,false);assert.equal(posts,0);assert.equal(ordinary,0);
 const result=await call(publicCarpoolRecipeCommand('formal'));
 const report=JSON.parse(result.stdout);assert.equal(report.ok,true,JSON.stringify(report));assert.equal(report.correct,true);assert.equal(posts,1);
 assert.equal(result.trace.verification.accounting_complete,true);
 assert.equal(native().snapshot().settled[funded.dimension],50000);
 assert.equal(root().snapshot().settled.max_steps,3); // rejected outer + successful outer + one inference
 assert.equal((await call(publicCarpoolRecipeCommand('formal'))).ok,false);assert.equal(posts,1);
 const failure=await call(publicCarpoolRecipeCommand('colloquial'));
 const failed=JSON.parse(failure.stdout);
 assert.equal(failed.ok,false);assert.equal(failed.provider_diagnostic.http_status,429);
 assert.deepEqual(failed.provider_diagnostic.error_codes,[3040]);
 assert.equal(JSON.stringify(failed).includes('fixture-private-body'),false);
 assert.equal(native().snapshot().reserved[funded.dimension],500000);
 assert.equal((await call(publicCarpoolRecipeCommand('colloquial'))).ok,false);assert.equal(posts,2);
 assert.equal((await call('printf ordinary')).stdout,'ordinary');assert.equal(ordinary,1);
 // The new domain uses the identical live admission/accounting route.
 const invalid=await call(publicJudgmentRecipeCommand('unknown'));
 assert.equal(invalid.ok,false);assert.equal(posts,2);assert.equal(ordinary,1);
 const coding=await call(publicJudgmentRecipeCommand('delivery-mode-chatgpt'));
 const proposal=JSON.parse(coding.stdout);
 assert.equal(proposal.ok,true,JSON.stringify(proposal));
 assert.equal(proposal.validation_status,'candidate_only');
 assert.equal(proposal.provider_diagnostic.finish_reason,'tool_calls');
 assert.equal(proposal.provider_diagnostic.tool_call_count,1);
 assert.equal(proposal.candidate.epistemic_status,'candidate');
 assert.equal(proposal.candidate.receipt_ref,proposal.receipt_ref);
 assert.equal(posts,3);assert.equal(coding.trace.verification.accounting_complete,true);
 assert.equal((await call(publicJudgmentRecipeCommand('delivery-mode-chatgpt'))).ok,false);assert.equal(posts,3);
 const other=await call(publicJudgmentRecipeCommand('delivery-mode-generic'));
 const rejected=JSON.parse(other.stdout);
 assert.equal(rejected.ok,true); // inference occurred; candidate failed schema validation
 assert.equal(rejected.validation_status,'invalid_candidate');assert.equal(rejected.candidate,null);
 assert.equal(posts,4);assert.equal(native().snapshot().settled[funded.dimension],150000);
 assert.equal(native().snapshot().reserved[funded.dimension],500000);
 const uncapped=await call(publicJudgmentRecipeCommand('delivery-mode-chatgpt',2));
 const full=JSON.parse(uncapped.stdout);
 assert.equal(full.ok,true,JSON.stringify(full));assert.equal(full.validation_status,'candidate_only');
 assert.equal(full.candidate.code.length,7000);assert.equal(full.usage.completion_tokens,2000);
 assert.equal(posts,5);assert.equal(native().snapshot().settled[funded.dimension],900000);
 assert.equal(native().snapshot().reserved[funded.dimension],500000);
 assert.equal(uncapped.trace.verification.accounting_complete,true);
 assert.equal((await call(publicJudgmentRecipeCommand('delivery-mode-chatgpt',2))).ok,false);assert.equal(posts,5);
 const v3=await call(publicCarpoolRecipeCommand('formal',3));
 assert.equal(JSON.parse(v3.stdout).correct,true);assert.equal(posts,6);
 assert.equal(native().snapshot().settled[funded.dimension],950000);
 assert.equal(native().snapshot().reserved[funded.dimension],500000);
 const guide=await call(publicJudgmentRecipeCommand('guide-fractavolta-intro'));
 const draft=JSON.parse(guide.stdout);assert.equal(draft.ok,true);
 assert.equal(draft.validation_status,'citation_shape_pass_review_required');
 assert.equal(draft.candidate.sources.length,2);assert.equal(draft.usage.neurons,12);
 assert.equal(guide.trace.verification.accounting_complete,true);
 assert.equal(posts,7);assert.equal(native().snapshot().settled[funded.dimension],1070000);
 assert.equal((await call(publicJudgmentRecipeCommand('guide-fractavolta-intro'))).ok,false);assert.equal(posts,7);
 const review=await call(publicJudgmentRecipeCommand('judgment-quality-review-03'));
 const evaluation=JSON.parse(review.stdout);
 assert.equal(evaluation.ok,true,JSON.stringify(evaluation));
 assert.equal(evaluation.validation_status,'review_candidate');
 assert.equal(evaluation.candidate.review.winner,'A');
 assert.equal(evaluation.candidate.receipt_ref,evaluation.receipt_ref);
 assert.equal(review.trace.verification.accounting_complete,true);
 assert.equal(posts,8);
 assert.equal(native().snapshot().settled[funded.dimension],1220000);
 assert.equal((await call(publicJudgmentRecipeCommand('judgment-quality-review-03'))).ok,false);assert.equal(posts,8);
 assert.ok(signals.size>=posts);
 assert.equal(store.auditCommitments().ok,true);
 }finally{await router?.stop();store.close();}
});


test('coding comparison varies only the destination label; unknown or injected command is not a recipe',async()=>{
 const {resolvePublicJudgmentRecipe,recognizesPublicJudgmentCommand}=await import('./public-judgment-recipes.mjs');
 const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('delivery-mode-chatgpt'));
 const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('delivery-mode-generic'));
 assert.notEqual(a.attempt_ref,b.attempt_ref);
 const x=a.request(),y=b.request();
 const xi=JSON.parse(x.messages[1].content),yi=JSON.parse(y.messages[1].content);
 assert.notEqual(xi.destination,yi.destination);
 delete xi.destination;delete yi.destination;
 x.messages[1].content=JSON.stringify(xi);y.messages[1].content=JSON.stringify(yi);
 assert.deepEqual(x,y);
 const unknown=publicJudgmentRecipeCommand('delivery-mode-chatgpt extra payload');
 assert.equal(recognizesPublicJudgmentCommand(unknown),true);
 assert.equal(resolvePublicJudgmentRecipe(unknown),null);
 assert.equal(recognizesPublicJudgmentCommand('printf ordinary'),false);
});


test('v2 comparison preserves v1 identity, bounds and one-variable experiment',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 const get=(label,version)=>resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('delivery-mode-'+label,version));
 const a=get('chatgpt',1),b=get('chatgpt',2),c=get('generic',2);
 assert.equal(a.request().max_tokens,512);assert.equal(Object.hasOwn(b.request(),'max_tokens'),false);
 assert.notEqual(a.attempt_ref,b.attempt_ref);assert.notEqual(b.attempt_ref,c.attempt_ref);
 const x=b.request(),y=c.request();
 const xi=JSON.parse(x.messages[1].content),yi=JSON.parse(y.messages[1].content);
 delete xi.destination;delete yi.destination;
 x.messages[1].content=JSON.stringify(xi);y.messages[1].content=JSON.stringify(yi);
 assert.deepEqual(x,y);
});

test('Guide evaluation accepts only the fixed recipe and declared citation IDs, not semantic self-certification',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 const r=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('guide-fractavolta-intro'));
 assert.equal(r.request().max_tokens,512);
 assert.equal(resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('guide-fractavolta-intro arbitrary visitor prompt')),null);
 const project=answer=>r.project({receipt_ref:'fixture',choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',arguments:JSON.stringify({answer})}}]}}});
 assert.equal(project('Texte [S1] [S2]').validation_status,'citation_shape_pass_review_required');
 for(const a of ['Texte sans citation','Texte [S1]','Texte [S1] [S2] [S3]'])assert.equal(project(a).candidate,null);
});

test('Judgment quality recipes reproduce the shared anonymous plan and reject arbitrary input and invalid verdicts',async()=>{
 const {readFileSync}=await import('node:fs');
 const {prepareFixturePlan}=await import('./agent-jhn-whatsapp/semantic-judge.js');
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 const plan=prepareFixturePlan(JSON.parse(readFileSync(new URL('../fixtures/judgment-quality-anchor-v1.json',import.meta.url))));
 const attempts=new Set();
 for(const item of plan.requests){
  const r=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('judgment-quality-'+item.id));
  const req=r.request();
  assert.equal(req.messages[1].content,item.request.messages[1].content);
  assert.ok(req.messages[0].content.startsWith(item.request.messages[0].content));
  assert.equal(req.tools.length,1);assert.equal(req.tools[0].function.name,'propose_review');
  assert.equal(req.max_tokens,1000);assert.ok(!attempts.has(r.attempt_ref));attempts.add(r.attempt_ref);
  assert.equal(r.project({choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_review',arguments:'{}'}}]}}}).candidate,null);
  assert.equal(r.project({choice:{finish_reason:'stop',message:{content:'Some result'}}}).candidate,null);
 }
 assert.equal(attempts.size,12);
 const v1=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('judgment-quality-review-03',1));
 const v2=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('judgment-quality-review-03',2));
 assert.notEqual(v1.attempt_ref,v2.attempt_ref);
 const capped=v1.request(),uncapped=v2.request();
 assert.equal(capped.max_tokens,1000);delete capped.max_tokens;
 assert.deepEqual(capped,uncapped);

 const r=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('judgment-quality-review-05'));
 const projection=r.project({receipt_ref:'fixture',choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_review',arguments:JSON.stringify({answer:'A critique.'})}}]}}});
 assert.equal(projection.candidate.review,'A critique.');
 for(const suffix of ['review-00','review-13','review-03 arbitrary prompt'])assert.equal(resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('judgment-quality-'+suffix)),null);
});

test('V3 Guide comparison reuses the real synthesis builder with identical public evidence and one instruction change',async()=>{
 const {readFileSync}=await import('node:fs');
 const {buildGuideSynthesisRequest}=await import('./guide-synthesis-admission.mjs');
 const {resolvePublicJudgmentRecipe,V3_SUBSTANCE_INSTRUCTION}=await import('./public-judgment-recipes.mjs');
 const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-baseline',2));
 const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-candidate',2));
 const x=a.request(),y=b.request();
 const fixture=JSON.parse(readFileSync(new URL('../fixtures/judgment-v3-guide-seconde-vie.json',import.meta.url)));
 const base=buildGuideSynthesisRequest(fixture);delete base.max_tokens;
 assert.deepEqual(x,base);
 assert.notEqual(a.attempt_ref,b.attempt_ref);
 assert.equal(y.messages[0].content,x.messages[0].content+' '+V3_SUBSTANCE_INSTRUCTION);
 y.messages[0].content=x.messages[0].content;assert.deepEqual(x,y);
 assert.equal(resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-candidate other prompt',2)),null);
 const proposal=answer=>b.project({receipt_ref:'fixture',choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',arguments:JSON.stringify({answer})}}]}}});
 assert.equal(proposal('Réponse [S1] [S2]').validation_status,'citation_shape_pass_review_required');
 assert.equal(proposal('Réponse [S3]').candidate,null);
});

test('V3 Guide experiment uses exact visitor citation contract without changing earlier attempts',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 for(const arm of ['baseline','candidate']){
  const old=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-'+arm,2));
  const next=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-'+arm,3));
  assert.deepEqual(next.request(),old.request());assert.notEqual(next.attempt_ref,old.attempt_ref);
  const choice=answer=>({receipt_ref:'fixture',choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',arguments:JSON.stringify({answer})}}]}}});
  assert.equal(old.project(choice('Seconde Vie [S2]')).candidate,null);
  assert.equal(next.project(choice('Seconde Vie [S2]')).candidate.answer,'Seconde Vie [S2]');
  assert.equal(next.project(choice('Seconde Vie [S9]')).candidate_diagnostic,'guide_candidate_citations_invalid');
  assert.equal(next.project({choice:{finish_reason:'stop'}}).candidate_diagnostic,'guide_candidate_shape_invalid');
  assert.equal(next.project({choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',arguments:'not JSON'}}]}}}).candidate_diagnostic,'guide_candidate_json_invalid');
 }
});

test('Situated V3 comparison pins evidence and exposes rejected text only in new fixed public experiments',async()=>{
 const {resolvePublicJudgmentRecipe,V3_SITUATED_INSTRUCTION}=await import('./public-judgment-recipes.mjs');
 const get=(scenario,arm,version)=>resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-'+arm,version));
 for(const scenario of ['seconde-vie','sceptique']){
  const a=get(scenario,'baseline',scenario==='seconde-vie'?3:4),b=get(scenario,'situated',4);
  const x=a.request(),y=b.request();
  assert.equal(y.messages[0].content,x.messages[0].content+' '+V3_SITUATED_INSTRUCTION);
  y.messages[0].content=x.messages[0].content;assert.deepEqual(x,y);
  const result={choice:{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'propose_guide_answer',arguments:JSON.stringify({answer:'Réponse sans citation'})}}]}}};
  assert.equal(b.project(result).rejected_answer,'Réponse sans citation');assert.equal(b.project(result).candidate,null);
  if(scenario==='seconde-vie')assert.equal(a.project(result).rejected_answer,undefined);
 }
});

test('Fidelity experiment varies only instruction and captures rejected final text without accepting it',async()=>{
 const {resolvePublicJudgmentRecipe,V3_FIDELITY_INSTRUCTION}=await import('./public-judgment-recipes.mjs');
 for(const scenario of ['seconde-vie','sceptique']){
  const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-baseline',scenario==='seconde-vie'?3:4));
  const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-fidelity',5));
  const x=a.request(),y=b.request();
  assert.equal(y.messages[0].content,x.messages[0].content+' '+V3_FIDELITY_INSTRUCTION);
  y.messages[0].content=x.messages[0].content;assert.deepEqual(x,y);
  const r={choice:{finish_reason:'stop',message:{content:'Texte final [S2]',reasoning_content:'not returned'}}};
  assert.equal(b.project(r).candidate,null);
  assert.equal(b.project(r).rejected_answer,'Texte final [S2]');
  assert.equal(a.project(r).rejected_answer,undefined);
  assert.equal(b.project({choice:{finish_reason:'length',message:{content:'partial'}}}).rejected_answer,undefined);
 }
});

test('Task-level status probe changes only the question, not evidence or inference contract',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-fidelity',5));
 const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-seconde-vie-status',5));
 const x=a.request(),y=b.request(),u=JSON.parse(x.messages[1].content),v=JSON.parse(y.messages[1].content);
 assert.ok(v.question.startsWith(u.question+' Précisez aussi'));
 v.question=u.question;y.messages[1].content=JSON.stringify(v);
 assert.deepEqual(x,y);assert.notEqual(a.attempt_ref,b.attempt_ref);
});

test('Prepared public experiment preserves original question and evidence, separates exact quotation from unverified synthesis',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 for(const scenario of ['seconde-vie','sceptique']){
  const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-fidelity',5));
  const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-prepared',6));
  const x=JSON.parse(a.request().messages[1].content),y=JSON.parse(b.request().messages[1].content);
  const frame=y.cadre_documentaire;delete y.cadre_documentaire;
  assert.deepEqual(x,y);assert.ok(x.sources[1].text.startsWith(frame.text));
  assert.equal(frame.url,x.sources[1].url);
  const good=b.project({receipt_ref:'fixture',choice:{finish_reason:'stop',message:{content:'Une proposition à étudier.'}}});
  assert.equal(good.validation_status,'documentary_candidate_review_required');
  assert.equal(good.candidate.answer,'Une proposition à étudier.');
  assert.deepEqual(good.candidate.documentary_frame,frame);
  assert.equal(good.candidate.consulted_sources.length,2);
  assert.equal(good.candidate.sources,undefined);
  assert.equal(a.project({choice:{finish_reason:'stop',message:{content:'Une proposition à étudier.'}}}).candidate,null);
  for(const choice of [{finish_reason:'length',message:{content:'partial'}},{finish_reason:'stop',message:{content:'Texte [S9]'}},{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'execute',arguments:'{}'}}]}}])
   assert.equal(b.project({choice}).candidate,null);
 }
});

test('Attributed V3 preserves prepared evidence and return contract; documentary control uses exact source paragraphs only',async()=>{
 const {resolvePublicJudgmentRecipe}=await import('./public-judgment-recipes.mjs');
 const {documentaryControl}=await import('./guide-v3-documentary-control.mjs');
 for(const scenario of ['seconde-vie','sceptique']){
  const a=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-prepared',6));
  const b=resolvePublicJudgmentRecipe(publicJudgmentRecipeCommand('v3-guide-'+scenario+'-attributed',7));
  const x=a.request(),y=b.request();
  assert.notEqual(x.messages[0].content,y.messages[0].content);
  y.messages[0].content=x.messages[0].content;assert.deepEqual(x,y);
  const c={choice:{finish_reason:'stop',message:{content:'Le document propose une étude.'}}};
  assert.deepEqual(a.project(c),b.project(c));
  const f=JSON.parse(x.messages[1].content),d=documentaryControl(f);
  assert.equal(d.inferences,0);
  assert.equal(d.source.url,f.sources[1].url);
  for(const p of d.answer.split('\n\n').slice(1))assert.ok(f.sources[1].text.includes(p));
  assert.match(d.answer,/Il ne constitue pas une offre commerciale stabilisée/);
  assert.throws(()=>documentaryControl({...f,sources:[f.sources[0]]}));
 }
});

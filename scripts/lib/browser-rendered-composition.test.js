import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareRenderedFacebookComposition,prepareFacebookMarkdownComposition,classifyFacebookCompositionReceipt,classifyFacebookCompositionLifecycle} from './browser-rendered-composition.js';
import {DOCUMENT_TEXT_UNITS,validFormText} from './browser-text-edit-contract.js';
import {compileNonSecretFormFill} from './browser-form-script.js';
import {executeJohnCanonicalForm} from './john-cop-form-execution.js';
import {createHostedBrowserCapabilities} from './hosted-browser-capabilities.js';
import {replaceCdpRichText} from './browser-cdp-rich-edit.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const expected_url='https://www.facebook.com/post/create',epoch='a'.repeat(32);
const target={browser_instance_id:'fixture',tab_id:7,frame_id:'top',document_epoch:epoch,uid:epoch+':1'};
const markdown='# Fixture\n\n'+('Une phrase assez longue pour le transport.\n\n').repeat(220);
const text='𝗙𝗶𝘅𝘁𝘂𝗿𝗲'+markdown.slice(9);
const artifact={schema:'ubikia.facebook-enriched/v1',profile:'facebook.enriched',
 publication:'not_submitted',source_sha256:sha(markdown),text_sha256:sha(text),text,
 size:{utf16_units:text.length,code_points:[...text].length}};
const fields=[{tag:'div',contenteditable:true,disabled:false,readonly:false,
 semantic_role:'facebook.post-composer',element_target:target},
 {tag:'div',contenteditable:true,disabled:false,readonly:false,
 semantic_role:'facebook.comment-composer',element_target:{...target,uid:epoch+':2'}}];
const observe=async()=>({origin:new URL(expected_url).origin,truncated:false,fields});
const input={artifact,markdown,inspect:observe,expected_url,browser_instance_id:'fixture',tab_id:7,request_id:'long-composition-test'};
test('long rendered artifact preserves digest and identity through the existing Inox planner',async()=>{
 const plan=await prepareRenderedFacebookComposition(input);
 assert.equal(plan.status,'prepared_not_dispatched');
 assert.equal(plan.request.input.arguments.text,text);
 assert.ok(text.length>2048);
 assert.deepEqual(plan.request.input.arguments.element_target,target);
 assert.equal(plan.request.execution_budget.max_external_effects,0);
 assert.equal(plan.request.execution_budget.max_internal_effects,1);
 const code=compileNonSecretFormFill({elementTarget:target,text,expectedUrl:expected_url,
  fieldKind:'contenteditable',semanticRole:'facebook.post-composer'});
 assert.ok(code.includes(JSON.stringify(text)));
 const admission=await executeJohnCanonicalForm({request:plan.request,authorizedKeysPath:'/nonexistent-fixture',run:()=>assert.fail('never dispatched')});
 assert.equal(admission.error,'trusted_form_issuer_missing');
});
test('tampering, publication state, wrong surface and ambiguity fail before dispatch',async()=>{
 for(const a of [{...artifact,text:text+'!'}, {...artifact,publication:'published'},
  {...artifact,size:{...artifact.size,utf16_units:1}}])
  await assert.rejects(()=>prepareRenderedFacebookComposition({...input,artifact:a}),/artifact_invalid/);
 await assert.rejects(()=>prepareRenderedFacebookComposition({...input,markdown:markdown+'!'}),/artifact_invalid/);
 await assert.rejects(()=>prepareRenderedFacebookComposition({...input,expected_url:'https://example.org/post/create'}),/target_invalid/);
 await assert.rejects(()=>prepareRenderedFacebookComposition({...input,inspect:async()=>({...await observe(),fields:[...fields,fields[0]]})}),/ambiguous/);
});
test('one shared transport envelope for ordinal and UID forms',async()=>{
 const extension=await import('../../browser-extension/form-field-focus.js');
 assert.equal(extension.validFormText,validFormText);
 assert.equal(extension.DOCUMENT_TEXT_UNITS,DOCUMENT_TEXT_UNITS);
 assert.ok(validFormText('x'.repeat(DOCUMENT_TEXT_UNITS)));
 assert.ok(!validFormText('x'.repeat(DOCUMENT_TEXT_UNITS+1)));
 assert.ok(compileNonSecretFormFill({fieldIndex:0,text,expectedUrl:expected_url}).includes(JSON.stringify(text)));
 const cap=createHostedBrowserCapabilities().find(c=>c.name==='browser.form.fill');
 await assert.rejects(()=>cap.execute({tab_id:7,field_index:0,expected_url,text:'x'.repeat(DOCUMENT_TEXT_UNITS+1)}),e=>e.code==='BROWSER_FORM_INPUT_INVALID');
 // Native CDP path accepts the document before reading the exact target;
 // deliberately return a failed observation, proving it never types.
 let calls=0;
 const native=await replaceCdpRichText({send:async()=>{calls++;return {result:{value:{ok:false,reason:'fixture-stop'}}}},
  elementTarget:target,expectedUrl:expected_url,semanticRole:'facebook.post-composer',text});
 assert.equal(native.reason,'fixture-stop');assert.equal(calls,1);
});


test('one render-to-plan handoff; canonical receipt or explicit observation before retry',async()=>{
 const {artifact:ignored,...scope}=input;
 const plan=await prepareFacebookMarkdownComposition({...scope,render:(body,profile)=>{
   assert.equal(body,markdown);assert.equal(profile,'facebook.enriched');return artifact;
 }});
 assert.equal(plan.request.execution_budget.max_elapsed_ms,60000);
 const receipt={ok:true,inserted_length:text.length,tab_id:7,element_target:target,submitted:false};
 const result={ok:true,status:'completed',request_id:plan.request.request_id,text:JSON.stringify(receipt),
   accounting:{internal_effects:1,external_effects:0},canonical_accounting:{mandate_ref:'mandate:jhn:form-assist'}};
 assert.equal(classifyFacebookCompositionReceipt(plan,result).status,'confirmed');
 assert.equal(classifyFacebookCompositionReceipt(plan,{...result,request_id:'other'}).next,'observe_before_retry');
 assert.equal(classifyFacebookCompositionReceipt(plan,{ok:false,failure:{code:'form_result_not_confirmed'}}).next,'observe_before_retry');
 assert.equal(classifyFacebookCompositionReceipt(plan,{...result,text:JSON.stringify({...receipt,inserted_length:1})}).status,'unconfirmed');
});

test('CDP checks the same Lexical engine before native gesture editing; no retry on uncertain effect',async()=>{
 const args={elementTarget:target,expectedUrl:expected_url,semanticRole:'facebook.post-composer',text:'one\n\ntwo'};
 for(const value of [
  {ok:true,submitted:false,insertedLength:8,uid:target.uid,document_epoch:epoch},
  {ok:false,reason:'lexical_state_rejected',submitted:false},
  {ok:false,insertedLength:0,submitted:false}
 ]){
  const methods=[];
  const result=await replaceCdpRichText({...args,send:async(method,params)=>{
   methods.push(method);assert.ok(params.expression.includes('replaceLexicalText'));
   return {result:{value}};
  }});
  assert.deepEqual(result,value);assert.deepEqual(methods,['Runtime.evaluate']);
 }
 let count=0;
 const result=await replaceCdpRichText({...args,send:async(method)=>{
  assert.equal(method,'Runtime.evaluate');count++;
  return {result:{value:count===1?{ok:false,reason:'lexical_engine_absent'}:{ok:false,reason:'fixture-stop'}}};
 }});
 assert.equal(result.reason,'fixture-stop');assert.equal(count,2);
});

test('delayed Lexical receipt is confirmed only by exact same-target readback; never write twice',async()=>{
 const args={elementTarget:target,expectedUrl:expected_url,semanticRole:'facebook.post-composer',text:'one\n\ntwo'};
 const pending={ok:false,reason:'lexical_readback_pending',insertedLength:0,submitted:false,uid:target.uid,document_epoch:epoch};
 let count=0;
 const result=await replaceCdpRichText({...args,send:async(method,params)=>{
  assert.equal(method,'Runtime.evaluate');count++;
  if(count===1){assert.match(params.expression,/replaceLexicalText/);return {result:{value:pending}}}
  assert.doesNotMatch(params.expression,/setEditorState\(|execCommand\(|\.focus\(|\.click\(/);
  return {result:{value:{ok:count===3,reason:'lexical_readback_pending'}}};
 }});
 assert.equal(count,3);assert.equal(result.ok,true);assert.equal(result.insertedLength,args.text.length);
 count=0;
 const changed=await replaceCdpRichText({...args,send:async()=>({result:{value:++count===1?pending:{ok:false,reason:'document_epoch_changed'}}})});
 assert.equal(changed.ok,false);assert.equal(changed.reason,'document_epoch_changed');assert.equal(count,2);
 count=0;
 const wrong=await replaceCdpRichText({...args,send:async()=>({result:{value:++count===1?pending:{ok:false,reason:'lexical_readback_pending'}}})});
 assert.equal(wrong.ok,false);assert.equal(wrong.reason,'lexical_readback_unconfirmed');assert.equal(count,4);
});

test('lifecycle never upgrades editor preparation to publication without independent observation',()=>{
 const prepared={status:'confirmed',ok:true,submitted:false,inserted_length:12};
 assert.deepEqual(classifyFacebookCompositionLifecycle({write_receipt:prepared}),{state:'prepared',proof:'editor_write_receipt'});
 assert.deepEqual(classifyFacebookCompositionLifecycle({write_receipt:prepared,publication_observation:{confirmed:false}}),{state:'prepared',proof:'editor_write_receipt'});
 assert.deepEqual(classifyFacebookCompositionLifecycle({write_receipt:prepared,publication_observation:{confirmed:true,permalink:'https://www.facebook.com/example/posts/pfbidABC'}}),{state:'published',permalink:'https://www.facebook.com/example/posts/pfbidABC',proof:'independent_publication_observation'});
 assert.deepEqual(classifyFacebookCompositionLifecycle({write_receipt:{status:'unconfirmed'}}),{state:'unknown',proof:'insufficient_observation'});
});

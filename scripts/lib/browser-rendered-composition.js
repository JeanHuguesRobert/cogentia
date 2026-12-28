/** Compose an Ubikia artifact with the existing semantic editor planner.
 * Data-only handoff; no rendering, browser write, publication or authority. */
import {createHash} from 'node:crypto';
import {prepareFormAssistRequest} from './browser-form-recipe-runner.js';
import {validFormText} from './browser-text-edit-contract.js';
const sha=text=>createHash('sha256').update(text,'utf8').digest('hex');
const profiles=Object.freeze({
 'facebook.plain':'ubikia.facebook-plain/v1',
 'facebook.enriched':'ubikia.facebook-enriched/v1'
});
export async function prepareRenderedFacebookComposition({artifact,markdown,inspect,expected_url,browser_instance_id,tab_id,request_id,planner,max_elapsed_ms}={}){
 const u=new URL(expected_url);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/post/create'||
   !(u.hostname==='facebook.com'||u.hostname.endsWith('.facebook.com')))
  throw Error('facebook_composition_target_invalid');
 if(!artifact||!Object.hasOwn(profiles,artifact.profile)||artifact.schema!==profiles[artifact.profile]||
   artifact.publication!=='not_submitted'||typeof markdown!=='string'||
   sha(markdown)!==artifact.source_sha256||
   !validFormText(artifact.text)||sha(artifact.text)!==artifact.text_sha256||
   artifact.size?.utf16_units!==artifact.text.length||artifact.size?.code_points!==[...artifact.text].length)
  throw Error('rendered_composition_artifact_invalid');
 const request=await prepareFormAssistRequest({inspect,expected_url,browser_instance_id,tab_id,request_id,planner,max_elapsed_ms,
  operation:'replace-all',selection:'unique',semantic_role:'facebook.post-composer',text:artifact.text});
 if(request.input.arguments.field_kind!=='contenteditable')throw Error('facebook_composer_not_rich');
 return {schema:'cogentia.rendered-composition/v1',renderer:artifact.profile,
  source_sha256:artifact.source_sha256,text_sha256:artifact.text_sha256,size:artifact.size,
  status:'prepared_not_dispatched',request};
}


// The caller supplies the Ubikia renderer, not a second implementation.
// Keep the browser runtime independent of the installed renderer checkout.
export async function prepareFacebookMarkdownComposition({render,markdown,profile='facebook.enriched',...scope}={}){
 if(typeof render!=='function'||!Object.hasOwn(profiles,profile))throw Error('facebook_renderer_required');
 const artifact=await render(markdown,profile);
 if(artifact?.profile!==profile)throw Error('facebook_renderer_profile_mismatch');
 return prepareRenderedFacebookComposition({...scope,markdown,artifact});
}

// Classify the actual bounded COP response without treating failure as
// absence of an effect. Never dispatch or replay a request here.
export function classifyFacebookCompositionReceipt(plan,result){
 const request=plan?.request, args=request?.input?.arguments;
 let receipt;
 try{receipt=typeof result?.text==='string'?JSON.parse(result.text):null}catch{}
 const target=args?.element_target;
 const matched=target&&receipt?.element_target&&Object.keys(target).every(k=>receipt.element_target[k]===target[k]);
 if(plan?.status==='prepared_not_dispatched'&&result?.ok===true&&result.status==='completed'&&
   result.request_id===request?.request_id&&receipt?.ok===true&&receipt.submitted===false&&
   receipt.tab_id===args.tab_id&&matched&&receipt.inserted_length===plan.size?.utf16_units&&
   result.accounting?.internal_effects===1&&result.accounting?.external_effects===0&&
   result.canonical_accounting?.mandate_ref==='mandate:jhn:form-assist')
  return {status:'confirmed',request_id:request.request_id,text_sha256:plan.text_sha256,inserted_length:receipt.inserted_length,submitted:false};
 return {status:'unconfirmed',request_id:request?.request_id??null,reason:result?.failure?.code??'receipt_mismatch',next:'observe_before_retry'};
}


/** Classify the lifecycle of a prepared Facebook composition without inferring
 * publication from a local editor write. `prepared` is local editor evidence;
 * `published` requires an independent observation of the external post;
 * `unknown` is the only result when the post outcome is not observed. */
export function classifyFacebookCompositionLifecycle({write_receipt,publication_observation}={}){
 const prepared=write_receipt?.status==='confirmed' ||
  (write_receipt?.ok===true&&write_receipt?.submitted===false&&Number.isInteger(write_receipt?.inserted_length));
 if(publication_observation?.confirmed===true&&typeof publication_observation?.permalink==='string'&&publication_observation.permalink.startsWith('https://www.facebook.com/'))
  return {state:'published',permalink:publication_observation.permalink,proof:'independent_publication_observation'};
 if(prepared) return {state:'prepared',proof:'editor_write_receipt'};
 return {state:'unknown',proof:'insufficient_observation'};
}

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
export async function prepareRenderedFacebookComposition({artifact,markdown,inspect,expected_url,browser_instance_id,tab_id,request_id,planner}={}){
 const u=new URL(expected_url);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/post/create'||
   !(u.hostname==='facebook.com'||u.hostname.endsWith('.facebook.com')))
  throw Error('facebook_composition_target_invalid');
 if(!artifact||!Object.hasOwn(profiles,artifact.profile)||artifact.schema!==profiles[artifact.profile]||
   artifact.publication!=='not_submitted'||typeof markdown!=='string'||
   sha(markdown)!==artifact.source_sha256||
   !validFormText(artifact.text,{identified:true,rich:true})||sha(artifact.text)!==artifact.text_sha256||
   artifact.size?.utf16_units!==artifact.text.length||artifact.size?.code_points!==[...artifact.text].length)
  throw Error('rendered_composition_artifact_invalid');
 const request=await prepareFormAssistRequest({inspect,expected_url,browser_instance_id,tab_id,request_id,planner,
  operation:'replace-all',selection:'unique',semantic_role:'facebook.post-composer',text:artifact.text});
 if(request.input.arguments.field_kind!=='contenteditable')throw Error('facebook_composer_not_rich');
 return {schema:'cogentia.rendered-composition/v1',renderer:artifact.profile,
  source_sha256:artifact.source_sha256,text_sha256:artifact.text_sha256,size:artifact.size,
  status:'prepared_not_dispatched',request};
}

/** Document-local DOM identity for the existing inspect/form.fill capabilities.
 * A target identifies an object, not an authorization or durable selector.
 * Frame identity is explicit; hosted top-document callers remain top-only by default.
 */
import {readFileSync} from 'node:fs';
import {siteEditorProjection,siteControlProjection,projectSiteControlRole} from './browser-site-adapters.js';
import {describeControl} from '../../browser-stdlib/control.js';
import {SAFE_DOM_STRUCTURE_CODE} from './browser-safe-dom-structure.js';

const EPOCH=/^[a-f0-9]{32}$/;
const UID=/^[a-f0-9]{32}:[1-9][0-9]{0,15}$/;
export function validElementTarget(target,{tabId,browserId,allowFrame=false}={}){
 return !!target&&typeof target==='object'&&!Array.isArray(target)&&
  Object.keys(target).sort().join(',')==='browser_instance_id,document_epoch,frame_id,tab_id,uid'&&
  typeof target.browser_instance_id==='string'&&target.browser_instance_id.length>0&&target.browser_instance_id.length<=200&&
  (browserId===undefined||target.browser_instance_id===browserId)&&
  Number.isSafeInteger(target.tab_id)&&target.tab_id>0&&(tabId===undefined||target.tab_id===tabId)&&
  (target.frame_id==='top'||(allowFrame&&typeof target.frame_id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(target.frame_id)))&&typeof target.document_epoch==='string'&&EPOCH.test(target.document_epoch)&&
  typeof target.uid==='string'&&UID.test(target.uid)&&target.uid.startsWith(target.document_epoch+':');
}
export const ELEMENT_TARGET_SCHEMA={type:'object',properties:{
 browser_instance_id:{type:'string',minLength:1,maxLength:200},
 tab_id:{type:'integer',minimum:1},frame_id:{type:'string',pattern:'^[A-Za-z0-9_-]{1,160}$'},
 document_epoch:{type:'string',pattern:'^[a-f0-9]{32}$'},uid:{type:'string',pattern:'^[a-f0-9]{32}:[1-9][0-9]{0,15}$'}
},required:['browser_instance_id','tab_id','frame_id','document_epoch','uid'],additionalProperties:false};

export function compileUidStructure(expectedUrl,{originOnly=false}={}){
 if(typeof expectedUrl!=='string'||!expectedUrl||expectedUrl.length>4096)throw Error('element_target_url_invalid');
 if(originOnly&&new URL(expectedUrl).origin!==expectedUrl)throw Error('element_target_origin_invalid');
 const site=siteEditorProjection(expectedUrl);
 const controls=siteControlProjection(expectedUrl);
 const stdlib=readFileSync(new URL('../../browser-stdlib/navigation.js',import.meta.url),'utf8');
 return `(() => {
 if(location.${originOnly?"origin":"href"}!==${JSON.stringify(expectedUrl)})return {ok:false,reason:'document_url_changed'};
 if(!window.__cogentiaNavigationAssistant?.elementIdentity){
 ${stdlib}
 }
 const registry=window.__cogentiaNavigationAssistant.elementIdentity;
 const structure=${SAFE_DOM_STRUCTURE_CODE};
 const elements=Array.from(document.querySelectorAll('input,textarea,select,button,[contenteditable="true"]')).slice(0,80);
 structure.fields=structure.fields.map((field,index)=>({...field,focused:elements[index]===document.activeElement}));
 ${site?`structure.fields=structure.fields.map((field,index)=>{
  const semantic_role=${site.matcher}(elements[index]);
  return {...field,semantic_role,edit_context:semantic_role?${site.context}(elements[index],registry):null};
 });`:''}
 ${controls?`const describe=${describeControl.toString()},match=${controls.matcher};
 const candidates=Array.from(document.querySelectorAll('button,[role="button"],[role="menuitem"]'));
 structure.controls=candidates.slice(0,200).map(el=>{
  const c=describe(el),semantic_role=match(c);
  return semantic_role?{semantic_role,uid:registry.elementUid(el)}:null;
 }).filter(Boolean);
 structure.controls_truncated=candidates.length>200;`:''}
 return {...structure,document_epoch:registry.epoch,element_uids:elements.map(el=>registry.elementUid(el))};
 })()`;
}
export function projectElementTarget(raw,index,browserId,tabId,frameId="top"){
 const target={browser_instance_id:browserId,tab_id:tabId,frame_id:frameId,
  document_epoch:raw?.document_epoch,uid:raw?.element_uids?.[index]};
 return validElementTarget(target,{tabId,browserId,allowFrame:true})?target:null;
}

/** Reuse the caller's existing admission and lease. No retry on uncertain effect. */
export async function callUidFormFill({session,target,expectedUrl,code}){
 if(!validElementTarget(target)||typeof session?.withTabLease!=='function')throw Error('element_target_invalid');
 return session.withTabLease(target.browser_instance_id,target.tab_id,async peer=>{
  const reply=await peer.call('page.evaluate',{browser_instance_id:target.browser_instance_id,
   tabId:target.tab_id,expectedUrl,code});
  if(reply?.tab?.id!==target.tab_id||reply?.tab?.url!==expectedUrl)throw Error('element_target_receipt_mismatch');
  return reply.value;
 });
}

// Same UID registry, separate control roles. Never change field indices or expose
// arbitrary page text through the existing structure projection.
export function projectControlTargets(raw,url,browserId,tabId){
 if(!siteControlProjection(url))return {};
 const controls=Array.from(Array.isArray(raw?.controls)?raw.controls:[]).slice(0,200).flatMap(c=>{
  const semantic_role=projectSiteControlRole(url,c?.semantic_role);
  const target={browser_instance_id:browserId,tab_id:tabId,frame_id:'top',document_epoch:raw.document_epoch,uid:c?.uid};
  return semantic_role&&validElementTarget(target)?[{semantic_role,element_target:target}]:[];
 });
 return {controls,controls_truncated:raw?.controls_truncated===true};
}
// Describe the expected immediate UI transition of a supported control.
// The site adapter must recognize the role again at dispatch. This description
// neither admits an effect nor proves all remote consequences.
export function describeControlActivation({expectedUrl,elementTarget,semanticRole}={}){
 const site=siteControlProjection(expectedUrl);
 if(!site||!site.roles.includes(semanticRole)||!validElementTarget(elementTarget)||
    typeof expectedUrl!=='string'||expectedUrl.length>4096)return null;
 return {capability:'browser.hosted.interact',operation:'activate-control',
  browser_instance_id:elementTarget.browser_instance_id,tab_id:elementTarget.tab_id,
  requested_origins:[new URL(expectedUrl).origin],
  effect_classes:['effect:navigate'],effect_coverage:'operation_only'};
}
export function compileControlActivation({expectedUrl,elementTarget,semanticRole}={}){
 const site=siteControlProjection(expectedUrl);
 if(!describeControlActivation({expectedUrl,elementTarget,semanticRole}))
  throw Error('control_target_invalid');
 return `(() => {
 const refuse=reason=>({ok:false,reason,click_dispatched:false});
 if(location.href!==${JSON.stringify(expectedUrl)})return refuse('document_url_changed');
 const registry=window.__cogentiaNavigationAssistant?.elementIdentity;
 if(registry?.epoch!==${JSON.stringify(elementTarget.document_epoch)})return refuse('document_epoch_changed');
 const el=registry.resolveElementUid(${JSON.stringify(elementTarget.uid)});
 if(!el)return refuse('element_uid_stale');
 const describe=${describeControl.toString()},match=${site.matcher};
 if(match(describe(el))!==${JSON.stringify(semanticRole)})return refuse('control_role_changed');
 const candidates=Array.from(document.querySelectorAll('button,[role="button"],[role="menuitem"]'));
 if(candidates.length>200)return refuse('control_inventory_truncated');
 const matches=candidates.filter(n=>match(describe(n))===${JSON.stringify(semanticRole)});
 if(matches.length!==1||matches[0]!==el)return refuse('control_ambiguous');
 el.click();
 return {ok:true,click_dispatched:true,uid:${JSON.stringify(elementTarget.uid)},document_epoch:registry.epoch,semantic_role:${JSON.stringify(semanticRole)},outcome:'unverified'};
 })()`;
}
// A transport recipe, not an admission: the caller must already hold the
// applicable semantic effect authority. A click receipt is not a publication.
export async function activateIdentifiedControl({session,expectedUrl,elementTarget,semanticRole}={}){
 const code=compileControlActivation({expectedUrl,elementTarget,semanticRole});
 const result=await callUidFormFill({session,target:elementTarget,expectedUrl,code});
 if(result?.ok!==true||result.click_dispatched!==true||result.uid!==elementTarget.uid||
  result.document_epoch!==elementTarget.document_epoch||result.semantic_role!==semanticRole)
  throw Error('control_activation_unconfirmed:'+String(result?.reason||'receipt_mismatch'));
 return {ok:true,click_dispatched:true,outcome:'unverified',element_target:elementTarget,semantic_role:semanticRole};
}

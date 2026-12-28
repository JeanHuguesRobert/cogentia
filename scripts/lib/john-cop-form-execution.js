import {validFormText} from './browser-text-edit-contract.js';
import {projectSiteEditorRole} from './browser-site-adapters.js';
/** Explicit, separately signed form-assistance COP effect gate. */
import {validElementTarget} from './browser-element-target.js';
import {readFileSync} from 'node:fs';
import {executeJohnCanonicalBounded,validBoundedOnceEnvelope} from './john-cop-bounded-execution.js';
import {createFormAssistIssuerVerifier} from './john-form-assist-issuance.js';
import {FORM_ASSIST_MANDATE,FORM_ASSIST_CAPABILITY} from './john-form-assist-mandate.js';
import {sshFingerprint} from './john-sshsig-approval.js';
const FINGERPRINT='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const fail=error=>({ok:false,executed:false,error});
function exactHttpsOrigin(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password;}
 catch{return false;}
}
export function validCanonicalFormArguments(args){
 return !(   !args||!['expected_url,field_index,tab_id,text',
    'expected_url,field_index,field_kind,tab_id,text',
    'expected_frame_origin,expected_url,field_index,frame_id,tab_id,text',
    'expected_frame_origin,expected_url,field_index,field_kind,frame_id,tab_id,text',
    'browser_instance_id,expected_url,field_index,tab_id,text',
    'browser_instance_id,expected_url,field_index,field_kind,tab_id,text',
    'element_target,expected_url,tab_id,text','element_target,expected_url,field_kind,tab_id,text',
    'browser_instance_id,element_target,expected_url,tab_id,text',
    'browser_instance_id,element_target,expected_url,field_kind,tab_id,text',
    'browser_instance_id,element_target,expected_frame_origin,expected_url,tab_id,text',
    'browser_instance_id,element_target,expected_frame_origin,expected_url,field_kind,tab_id,text'].includes(Object.keys(args).filter(k=>k!=='semantic_role').sort().join(','))||
   (Object.hasOwn(args,'semantic_role')&&(!args.element_target||!projectSiteEditorRole(args.element_target.frame_id==='top'?args.expected_url:args.expected_frame_origin,args.semantic_role).semantic_role))||
   (args.field_kind!==undefined && args.field_kind!=='contenteditable')||
   (args.frame_id!==undefined && (!/^[A-Za-z0-9_-]{1,160}$/.test(args.frame_id)||
     !exactHttpsOrigin(args.expected_frame_origin)))||
   !Number.isInteger(args.tab_id)||args.tab_id<1||
   (args.element_target!==undefined?(!validElementTarget(args.element_target,{tabId:args.tab_id,browserId:args.browser_instance_id,allowFrame:args.browser_instance_id!==undefined})||
     (args.element_target.frame_id==='top'?args.expected_frame_origin!==undefined:!exactHttpsOrigin(args.expected_frame_origin))):
    (!Number.isInteger(args.field_index)||args.field_index<0||args.field_index>79))||
   typeof args.expected_url!=='string'||!args.expected_url.startsWith('https://')||
   !validFormText(args.text));
}
/** Describe only the explicit, document-bound form edit. Legacy index-only
 * targets remain supported by existing admission but cannot supply this
 * stronger comparison evidence. No text or claimed role is emitted.
 */
export function describeCanonicalFormEdit(args){
 if(!validCanonicalFormArguments(args)||!args.browser_instance_id||!args.element_target)return null;
 try{
  const u=new URL(args.expected_url);
  if(u.protocol!=='https:'||u.username||u.password)return null;
  const origins=[...new Set([u.origin,...(args.expected_frame_origin?[args.expected_frame_origin]:[])])];
  return {capability:FORM_ASSIST_CAPABILITY,operation:'edit',
   browser_instance_id:args.browser_instance_id,requested_origins:origins,
   effect_classes:['effect:prepare-form-text'],effect_coverage:'operation_only'};
 }catch{return null}
}

export async function executeJohnCanonicalForm({store,authorizedKeysPath,auth,request,run,issuerFingerprint=FINGERPRINT}={}){
 if(!validBoundedOnceEnvelope(request,FORM_ASSIST_CAPABILITY)||typeof run!=='function'||!validCanonicalFormArguments(request.input?.arguments))
   return fail('canonical_form_envelope_invalid');
 let trustedKey;
 try{trustedKey=readFileSync(authorizedKeysPath,'utf8').split('\n').find(line=>{
   try{return sshFingerprint(line)===issuerFingerprint}catch{return false}
 });}catch{return fail('trusted_form_issuer_missing')}
 if(!trustedKey)return fail('trusted_form_issuer_missing');
 const verifyIssuer=createFormAssistIssuerVerifier({trustedSshPublicKey:trustedKey,expectedFingerprint:issuerFingerprint});
 return executeJohnCanonicalBounded({store,auth,request,capability:FORM_ASSIST_CAPABILITY,
  mandate_ref:FORM_ASSIST_MANDATE,version_pin:'v1',verifyIssuer,
  validateArguments:validCanonicalFormArguments,run,limits:{max_steps:512},receiptNamespace:'john-form',
  errors:{envelope:'canonical_form_envelope_invalid',preflight:'canonical_form_preflight_denied',
   reservation:'canonical_form_reservation_failed',duplicate:'canonical_form_request_duplicate',
   settlement:'form_settlement_unknown',result:'form_result_not_confirmed'}});
}

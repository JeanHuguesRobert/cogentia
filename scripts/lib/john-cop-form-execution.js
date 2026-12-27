import {validFormText} from './browser-text-edit-contract.js';
import {projectSiteEditorRole} from './browser-site-adapters.js';
/** Explicit, separately signed form-assistance COP effect gate. */
import {validElementTarget} from './browser-element-target.js';
import {readFileSync} from 'node:fs';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {assessJohnCopAuthority} from './john-cop-authority-preflight.js';
import {createFormAssistIssuerVerifier} from './john-form-assist-issuance.js';
import {FORM_ASSIST_MANDATE,FORM_ASSIST_CAPABILITY} from './john-form-assist-mandate.js';
import {sshFingerprint} from './john-sshsig-approval.js';
const FINGERPRINT='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const fail=error=>({ok:false,executed:false,error});
function exactHttpsOrigin(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password;}
 catch{return false;}
}
export function diagnoseJohnCanonicalFormEnvelope(request){
 const b=request?.execution_budget,args=request?.input?.arguments,h=request?.handler;
 const keys=Object.keys(args||{}).filter(k=>k!=='semantic_role').sort().join(',');
 const allowedKeys=new Set(['expected_url,field_index,tab_id,text','expected_url,field_index,field_kind,tab_id,text','expected_frame_origin,expected_url,field_index,frame_id,tab_id,text','expected_frame_origin,expected_url,field_index,field_kind,frame_id,tab_id,text','element_target,expected_url,tab_id,text','element_target,expected_url,field_kind,tab_id,text','browser_instance_id,element_target,expected_url,tab_id,text','browser_instance_id,element_target,expected_url,field_kind,tab_id,text','browser_instance_id,element_target,expected_frame_origin,expected_url,tab_id,text','browser_instance_id,element_target,expected_frame_origin,expected_url,field_kind,tab_id,text']);
 const problems=[];
 if(request?.capability!==FORM_ASSIST_CAPABILITY)problems.push('capability');
 if(request?.exposure!=='bounded')problems.push('exposure');
 if(h?.kind!=='capability_once_bounded')problems.push('handler.kind');
 if(!Array.isArray(h?.allowed_capabilities)||h.allowed_capabilities.length!==1||h.allowed_capabilities[0]!==FORM_ASSIST_CAPABILITY)problems.push('handler.allowed_capabilities');
 if(!Number.isInteger(b?.max_steps)||b.max_steps<1||b.max_steps>8)problems.push('budget.max_steps');
 if(b?.max_tool_calls!==1)problems.push('budget.max_tool_calls');
 if(b?.max_internal_effects!==1)problems.push('budget.max_internal_effects');
 if(b?.max_external_effects!==0)problems.push('budget.max_external_effects');
 if(!/^[-\w:.]{1,120}$/.test(String(request?.request_id||'')))problems.push('request_id');
 if(!args||!allowedKeys.has(keys))problems.push('arguments.keys:'+keys);
 if(args?.field_kind!==undefined&&args.field_kind!=='contenteditable')problems.push('arguments.field_kind');
 if(args?.frame_id!==undefined&&(!/^[A-Za-z0-9_-]{1,160}$/.test(args.frame_id)||!exactHttpsOrigin(args.expected_frame_origin)))problems.push('arguments.frame');
 if(!Number.isInteger(args?.tab_id)||args.tab_id<1)problems.push('arguments.tab_id');
 if(args?.element_target!==undefined&&!validElementTarget(args.element_target,{tabId:args.tab_id,browserId:args.browser_instance_id,allowFrame:args.browser_instance_id!==undefined})){problems.push('arguments.element_target'); const t=args.element_target||{}; problems.push('element_target.keys:'+Object.keys(t).sort().join(',')); problems.push('element_target.browser:'+String(t.browser_instance_id===args.browser_instance_id)); problems.push('element_target.tab:'+String(t.tab_id===args.tab_id)); problems.push('element_target.frame:'+String(t.frame_id)); problems.push('element_target.epoch_len:'+String(String(t.document_epoch||'').length)); problems.push('element_target.uid:'+String(t.uid||'')); problems.push('element_target.key_exact:'+String(Object.keys(t).sort().join(',')==='browser_instance_id,document_epoch,frame_id,tab_id,uid')); problems.push('element_target.browser_type:'+typeof t.browser_instance_id); problems.push('element_target.tab_type:'+typeof t.tab_id+':'+String(Number.isSafeInteger(t.tab_id))); problems.push('element_target.epoch_regex:'+String(/^[a-f0-9]{32}$/.test(String(t.document_epoch||'')))); problems.push('element_target.uid_regex:'+String(/^[a-f0-9]{32}:[1-9][0-9]{0,15}$/.test(String(t.uid||'')))); problems.push('element_target.uid_len:'+String(String(t.uid||'').length)); problems.push('element_target.uid_codes:'+JSON.stringify([...String(t.uid||'')].slice(-8).map(c=>c.charCodeAt(0)))); problems.push('element_target.uid_prefix:'+String(String(t.uid||'').startsWith(String(t.document_epoch||'')+':'))); }
 if(args?.element_target?.frame_id==='top'&&args?.expected_frame_origin!==undefined)problems.push('arguments.expected_frame_origin');
 if(typeof args?.expected_url!=='string'||!args.expected_url.startsWith('https://'))problems.push('arguments.expected_url');
 if(!validFormText(args?.text))problems.push('arguments.text');
 if(Object.hasOwn(args||{},'semantic_role')&&(!args.element_target||!projectSiteEditorRole(args.element_target.frame_id==='top'?args.expected_url:args.expected_frame_origin,args.semantic_role).semantic_role))problems.push('arguments.semantic_role');
 return {problems,keys,has_element_target:!!args?.element_target,semantic_role:args?.semantic_role??null};
}
export async function executeJohnCanonicalForm({store,authorizedKeysPath,auth,request,run,issuerFingerprint=FINGERPRINT}={}){
 const b=request?.execution_budget,args=request?.input?.arguments;
 if(!request||request.capability!==FORM_ASSIST_CAPABILITY||request.exposure!=='bounded'||
   request.handler?.kind!=='capability_once_bounded'||
   request.handler.allowed_capabilities?.length!==1||
   request.handler.allowed_capabilities[0]!==FORM_ASSIST_CAPABILITY||
   !Number.isInteger(b?.max_steps)||b.max_steps<1||b.max_steps>8||
   b.max_tool_calls!==1||b.max_internal_effects!==1||b.max_external_effects!==0||
   typeof run!=='function'||!/^[-\w:.]{1,120}$/.test(String(request.request_id||''))||
   !args||!['expected_url,field_index,tab_id,text',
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
   !validFormText(args.text))
   return {...fail('canonical_form_envelope_invalid'),diagnostic:diagnoseJohnCanonicalFormEnvelope(request)};
 let trustedKey;
 try{trustedKey=readFileSync(authorizedKeysPath,'utf8').split('\n').find(line=>{
   try{return sshFingerprint(line)===issuerFingerprint}catch{return false}
 });}catch{return fail('trusted_form_issuer_missing')}
 if(!trustedKey)return fail('trusted_form_issuer_missing');
 const verifyIssuer=createFormAssistIssuerVerifier({trustedSshPublicKey:trustedKey,expectedFingerprint:issuerFingerprint});
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id:'budget:'+FORM_ASSIST_MANDATE,limits:{max_steps:512},require_authority_grant:true});
 const pre=assessJohnCopAuthority({store,auth,mandate_ref:FORM_ASSIST_MANDATE,version_pin:'v1',capability:FORM_ASSIST_CAPABILITY,ledger,verifyIssuer,transport_mandate_label:'mandate:chatgpt-corpus-coding'});
 if(!pre.preflight_ok)return fail(pre.error||'canonical_form_preflight_denied');
 const reserved=ledger.reserve({idempotency_key:'john-form:'+request.request_id,expected_version:ledger.snapshot().version,demand:{max_steps:b.max_steps}});
 if(!reserved.ok)return fail(reserved.error||'canonical_form_reservation_failed');
 if(reserved.duplicate)return fail('canonical_form_request_duplicate');
 let events,error;try{events=await run()}catch(e){error=e}
 const settlement=Array.isArray(events)?events.find(e=>e.type==='john.accounting.settled')?.data:null;
 const steps=Number.isInteger(settlement?.observed_steps)&&settlement.observed_steps>=0&&settlement.observed_steps<=b.max_steps?settlement.observed_steps:b.max_steps;
 const recorded=ledger.settle({reservation_id:reserved.reservation.reservation_id,expected_version:ledger.snapshot().version,usage:{max_steps:steps}});
 if(!recorded.ok)return {ok:false,executed:true,error:'form_settlement_unknown',reservation_id:reserved.reservation.reservation_id};
 if(error||!settlement||!events.some(x=>x.type==='john.run.completed')||
   !events.some(x=>x.type==='john.tool.receipt'))return {ok:false,executed:true,error:'form_result_not_confirmed',settled_steps:steps};
 return {ok:true,executed:true,events,settled_steps:steps,canonical_mandate_ref:FORM_ASSIST_MANDATE};
}

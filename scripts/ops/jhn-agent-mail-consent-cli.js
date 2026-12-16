#!/usr/bin/env node
/**
 * Owner-only preparation of the smallest root COP scope extension for
 * intra-Twin JMAP messaging. No approval, no apply, no sending.
 * --plan is read-only; --request returns a stable authenticated direct-activation link.
 */
import {realpathSync} from 'node:fs';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {resolveMandate,isMandateActive} from '../../../inseme/packages/cop-core/src/governed-act.js';
const PATH='/var/lib/cogentia/cop/john-root-v1.sqlite';
const REF='mandate:jhn:john-root';
const ADD=['agent.mail.send','agent.mail.receive'];
const BASE='https://jhn.baronsmariani.org/cop/consent/';
function fail(error){return {ok:false,error};}
export function agentMailMandatePlan(store,{provision=false}={}) {
  const additions=provision?['agent.mail.provision']:ADD;
  const current=resolveMandate(store,REF);
  if(!current||!isMandateActive(store,REF)||current.status!=='active'||current.principal_ref!=='principal:jhn'||
    current.logical_agent_ref!=='agent:jhn'||!current.version||!current.scope ||
    !Array.isArray(current.scope.allowed_actions))return fail('canonical_root_mandate_unavailable');
  const forbidden=new Set(current.scope.forbidden_actions||[]);
  if(additions.some(x=>forbidden.has(x)))return fail('agent_mail_explicitly_forbidden');
  const missing=additions.filter(x=>!current.scope.allowed_actions.includes(x));
  if(!missing.length)return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,version:current.version};
  const scope={...current.scope,allowed_actions:[...current.scope.allowed_actions,...missing]};
  return {ok:true,requires_owner_consent:true,mandate_ref:REF,previous_version:current.version,
    added_capabilities:missing,mandate:{mandate_ref:REF,principal_ref:'principal:jhn',
      expected_version:current.version,scope,
      valid_from:current.valid_from,valid_until:current.valid_until,
      reason:provision?'Autoriser le provisionnement des boîtes des agents internes du Twin JHN via Stalwart, avec passage temporaire en mode administration et restauration du service. Aucun envoi externe.':'Autoriser les courriels internes entre agents du même Twin, sans contrôle humain de chaque message. Aucun envoi externe.'}};
}
// Decommission only the selected mail capability, preserving the rest of the root.
export function agentMailDecommissionPlan(store,{provision=false}={}){
  const current=resolveMandate(store,REF);
  if(!current||!isMandateActive(store,REF)||current.status!=='active'||current.principal_ref!=='principal:jhn'||
     current.logical_agent_ref!=='agent:jhn'||!current.version||
     !Array.isArray(current.scope?.allowed_actions))return fail('canonical_root_mandate_unavailable');
  const removed=(provision?['agent.mail.provision']:ADD).filter(x=>current.scope.allowed_actions.includes(x));
  if(!removed.length)return {ok:true,already_decommissioned:true,mandate_ref:REF,version:current.version};
  const scope={...current.scope,allowed_actions:current.scope.allowed_actions.filter(x=>!removed.includes(x))};
  return {ok:true,requires_owner_consent:true,mandate_ref:REF,previous_version:current.version,
    removed_capabilities:removed,mandate:{mandate_ref:REF,principal_ref:'principal:jhn',
      expected_version:current.version,scope,valid_from:current.valid_from,valid_until:current.valid_until,
      reason:provision?'Décommissionner le droit de provisionner les boîtes privées du Twin.':'Décommissionner les droits de messagerie interne du Twin.'}};
}
export function agentMailDirectLink({provision=false}={}){
  return BASE+(provision?'agent-mail-provision':'agent-mail');
}
export async function runAgentMailConsentCli({args=process.argv.slice(2),ownerShell=Boolean(process.env.SSH_CONNECTION)}={}) {
  if(args.length!==1||!['--plan','--request','--plan-provision','--request-provision'].includes(args[0]))return fail('usage: --plan|--request|--plan-provision|--request-provision');
  if(args[0].startsWith('--request')&&!ownerShell)return fail('owner_ssh_shell_required');
  try {
    if(realpathSync(PATH)!==PATH)return fail('canonical_cop_store_path_untrusted');
    const opened=openExistingJohnCopStore(PATH);
    if(!opened.ok)return fail(opened.error);
    try{
      const provision=args[0].endsWith('-provision');
      const plan=agentMailMandatePlan(opened.store,{provision});
      if(!plan.ok||args[0].startsWith('--plan'))return plan;
      const direct=agentMailDirectLink({provision});
      return {...plan,kind:'cogentia.agent_mail_direct_consent.v1',
        url:plan.already_authorized_in_scope?direct+'-status':direct,status_url:direct+'-status',
        principal_session_required:true,human_decision_required:false,mandate_amended:false,mail_sent:false};
    }finally{opened.close()}
  }catch(error){return fail('canonical_mail_consent_preparation_failed')}
}
if(process.argv[1] && import.meta.url===new URL('file://'+process.argv[1]).href){
  const result=await runAgentMailConsentCli();
  console.log(JSON.stringify(result,null,2));
  if(!result.ok)process.exitCode=1;
}

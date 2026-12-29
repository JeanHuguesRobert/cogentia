/** Fixed read-only plan for the first purpose/domain pilot.
 * The existing authenticated Principal consent workflow is the issuer.
 * No general browser capability, other rights, validity or budget added.
 */
import {resolveMandate,isMandateActive} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {rootStepBudgetId} from './john-root-step-budget.mjs';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {NAVIGATION_PURPOSE_REF,NAVIGATION_TECHNICAL_CAPABILITY} from './john-navigation-purpose.mjs';
const REF='mandate:jhn:john-root';
const fail=error=>({ok:false,error,mandate_amended:false});
export function johnNavigationPurposePlan({store,verifyIssuer,at_time=new Date()}={}){
 try{
   const m=resolveMandate(store,REF),now=+at_time;
   if(!m||m.status!=='active'||!isMandateActive(store,REF)||m.principal_ref!=='principal:jhn'||
      m.logical_agent_ref!=='agent:jhn'||!/^v[1-9]\d*$/.test(m.version)||
      !Number.isFinite(now)||now<Date.parse(m.valid_from)||now>=Date.parse(m.valid_until)||
      !Array.isArray(m.scope?.allowed_actions)||!Array.isArray(m.scope?.forbidden_actions)||
      store.auditTopicCommitment?.('mandate:'+REF)?.ok!==true)
      return fail('root_mandate_unavailable');
   const proof=verifyIssuer({store,mandate:m,mandate_ref:REF});
   if(proof?.verified!==true||proof.principal_ref!==m.principal_ref||proof.mandate_ref!==REF)
     return fail('canonical_issuer_unverified');
   if([NAVIGATION_PURPOSE_REF,NAVIGATION_TECHNICAL_CAPABILITY].some(x=>m.scope.forbidden_actions.includes(x)))
     return fail('navigation_purpose_forbidden');
   if(m.scope.allowed_actions.includes(NAVIGATION_PURPOSE_REF))
     return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,version:m.version,mandate_amended:false};
   const budget_id=rootStepBudgetId(store,m);
   if(!budget_id||store.auditTopicCommitment?.('execution-budget:'+budget_id)?.ok!==true)
     return fail('canonical_budget_unverified');
   const b=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true}).snapshot();
   if(!b.has_grant||b.mandate_ref!==REF||b.limits?.max_steps!==m.scope.budget_ceiling?.max_steps||
      !Number.isSafeInteger(b.available?.max_steps)||b.available.max_steps<1)
     return fail('canonical_budget_unavailable');
   const scope=structuredClone(m.scope);
   scope.allowed_actions.push(NAVIGATION_PURPOSE_REF);
   const mandate={mandate_ref:REF,principal_ref:m.principal_ref,expected_version:m.version,scope,
       valid_from:m.valid_from,valid_until:m.valid_until,
       reason:'Consulter un document web dans le navigateur JHN hébergé (fracta2-hosted) : ouvrir un onglet vers une URL HTTPS explicite. Ni saisie, ni clic, ni envoi de formulaire, ni publication, ni engagement envers un tiers. Les autres droits, interdictions et le budget COP restent inchangés.'};
   return {ok:true,ready_for_issuance:true,requires_owner_consent:true,mandate_ref:REF,
     previous_version:m.version,added_capabilities:[NAVIGATION_PURPOSE_REF],mandate_amended:false,
     plan_hash:hashPayload(mandate),mandate};
 }catch{return fail('navigation_purpose_plan_unavailable')}
}

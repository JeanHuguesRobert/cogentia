/** #324: one versioned purpose/domain reference, represented in the existing
 * signed positive scope during migration. This is not a raw tool name.
 * Only the trusted navigation adapter interprets it. No caller assertion
 * of purpose or authority, and no new general evaluator or issuing route.
 */
import {describeNavigationOpen} from './john-cop-navigation-contract.js';
import {projectPurposeDomainAct,PURPOSE_DOMAIN_DELEGATION_KIND} from '../../../inseme/packages/cop-core/src/purpose-domain-delegation.js';

export const NAVIGATION_PURPOSE_REF='purpose-domain:jhn-hosted-browser:consult-web-document:v1';
export const NAVIGATION_DOMAIN='domain:jhn-hosted-browser';
export const NAVIGATION_PURPOSE='purpose:consult-web-document';
export const NAVIGATION_TECHNICAL_CAPABILITY='browser.hosted.interact';
const delegation=Object.freeze({
 kind:PURPOSE_DOMAIN_DELEGATION_KIND,
 entrusted:Object.freeze([Object.freeze({domain_ref:NAVIGATION_DOMAIN,purpose_ref:NAVIGATION_PURPOSE})]),
 prohibited:Object.freeze(['effect:disclose-private']),
 reserved:Object.freeze(['effect:send-correspondence','effect:commit-third-party','effect:publish','effect:submit-form'])
});
// This is a projection of the immediate operation and bound browser, not
// a claim about the agent's entire intention or every remote page effect.
export function classifyNavigationPurpose(args){
 const d=describeNavigationOpen(args);
 if(!d||d.browser_instance_id!=='fracta2-hosted')return null;
 const projected=projectPurposeDomainAct(delegation,{capability:d.capability,
   domain_refs:[NAVIGATION_DOMAIN],purpose_ref:NAVIGATION_PURPOSE,effect_classes:d.effect_classes});
 return projected.decision==='ordinary_candidate'?{...d,authority_ref:NAVIGATION_PURPOSE_REF,
   domain_ref:NAVIGATION_DOMAIN,purpose_ref:NAVIGATION_PURPOSE}:null;
}
export function navigationPurposeAllowed(mandate,args){
 return !!classifyNavigationPurpose(args)&&
   mandate?.scope?.allowed_actions?.includes(NAVIGATION_PURPOSE_REF)===true&&
   Array.isArray(mandate.scope.forbidden_actions)&&
   !mandate.scope.forbidden_actions.includes(NAVIGATION_PURPOSE_REF)&&
   !mandate.scope.forbidden_actions.includes(NAVIGATION_TECHNICAL_CAPABILITY);
}

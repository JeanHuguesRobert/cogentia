import {rootStepBudgetId} from './john-root-step-budget.mjs';
/**
 * Standing JHN browser-ChatGPT turn delegation: existing owner-authenticated
 * COP consent and existing canonical budget; no automatic grant on planning.
 */
import {resolveMandate,isMandateActive} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
const REF='mandate:jhn:john-root';
const CAP='browser.chatgpt.turn';
const fail=error=>({ok:false,error,mandate_amended:false});
export function johnChatgptTurnMandatePlan({store,at_time=new Date()}={}){
 if(typeof store?.replay!=='function'||typeof store?.listTopic!=='function')return fail('canonical_store_required');
 const current=resolveMandate(store,REF);
 if(!current||!isMandateActive(store,REF)||current.status!=='active'||
    current.principal_ref!=='principal:jhn'||current.logical_agent_ref!=='agent:jhn'||
    !/^v[1-9]\d*$/.test(current.version||'')||
    !Array.isArray(current.scope?.allowed_actions))return fail('root_mandate_unavailable');
 const now=+at_time;
 if(!Number.isFinite(now)||(current.valid_from&&Date.parse(current.valid_from)>now)||
    (current.valid_until&&Date.parse(current.valid_until)<=now))return fail('mandate_expired');
 if((current.scope.forbidden_actions||[]).includes(CAP))return fail('browser_chatgpt_turn_forbidden');
 if(current.scope.allowed_actions.includes(CAP))return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,version:current.version,mandate_amended:false};
 const stepId=rootStepBudgetId(store,current);
 if(!stepId)return fail('canonical_budget_not_unique');
 const ids=[stepId];
 const budget=createEventSourcedExecutionBudgetLedger({store,budget_id:ids[0],require_authority_grant:true}).snapshot();
 if(!budget.has_grant||budget.mandate_ref!==REF||
    !Number.isInteger(budget.available?.max_steps)||budget.available.max_steps<1)
   return fail('canonical_budget_unavailable');
 const scope=structuredClone(current.scope);
 scope.allowed_actions=[...scope.allowed_actions,CAP];
 // The structured target policy is additional narrowing, not a magic
 // permission for generic web editing.
 scope.chatgpt_turn_policy={origin:'https://chatgpt.com',
    browser_instance_id:'fracta2-hosted',
    operations:['submit_prompt','observe_result'],
    third_party_communication:false,
    prompt_publication:false,
    max_prompt_chars:6000,
    max_consecutive_turns:8,
    require_tab_epoch_guard:true,
    require_cop_result_receipt:true};
 const mandate={mandate_ref:REF,principal_ref:'principal:jhn',
   expected_version:current.version,scope,valid_from:current.valid_from,
   valid_until:current.valid_until,
   reason:'Délégation permanente au jumeau numérique pour lancer et reprendre des tours ChatGPT dans le Brave hébergé, avec résultat COP corrélé et budget existant; aucun droit d écriture générale sur les autres sites.'};
 return {ok:true,requires_owner_consent:true,mandate_ref:REF,
    previous_version:current.version,added_capabilities:[CAP],
    target_policy:scope.chatgpt_turn_policy,mandate,
    budget_snapshot_for_review:{budget_id:budget.budget_id,available:budget.available,limits:budget.limits},
    mandate_amended:false};
}

/** Prepare only an amendment to the existing action sub-scope. No new
 * capability, budget, identity, domain or validity period is granted. */
export function johnChatgptOwnedCloseMandatePlan({store,at_time=new Date()}={}){
 if(typeof store?.replay!=='function'||typeof store?.listTopic!=='function')return fail('canonical_store_required');
 const m=resolveMandate(store,REF),p=m?.scope?.chatgpt_turn_policy;
 const now=+at_time;
 if(!m||m.status!=='active'||!isMandateActive(store,REF)||
    m.principal_ref!=='principal:jhn'||m.logical_agent_ref!=='agent:jhn'||
    !/^v[1-9]\d*$/.test(m.version||'')||!Number.isFinite(now)||
    (m.valid_from&&Date.parse(m.valid_from)>now)||(m.valid_until&&Date.parse(m.valid_until)<=now))
   return fail('root_mandate_unavailable');
 if(!m.scope?.allowed_actions?.includes(CAP)||m.scope.forbidden_actions?.includes(CAP)||
    p?.origin!=='https://chatgpt.com'||p.browser_instance_id!=='fracta2-hosted'||
    !Array.isArray(p.operations)||!p.operations.includes('submit_prompt')||
    p.require_cop_result_receipt!==true)return fail('standing_chatgpt_turn_required');
 if(p.operations.includes('close_owned_tab'))return {ok:true,already_authorized_in_scope:true,
   mandate_ref:REF,version:m.version,mandate_amended:false};
 const scope=structuredClone(m.scope);
 scope.chatgpt_turn_policy.operations.push('close_owned_tab');
 return {ok:true,requires_owner_consent:true,mandate_ref:REF,previous_version:m.version,
   added_capabilities:[],added_operations:['close_owned_tab'],mandate_amended:false,
   target_policy:scope.chatgpt_turn_policy,
   mandate:{mandate_ref:REF,principal_ref:'principal:jhn',expected_version:m.version,scope,
     valid_from:m.valid_from,valid_until:m.valid_until,
     reason:'Permettre à John de fermer uniquement un onglet ChatGPT qu’il a créé sur Fracta2 pour la même continuation, avec preuve COP, preuve de session et bail. Aucun autre droit, budget ou allongement du mandat.'}};
}

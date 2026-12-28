import {rootStepBudgetId} from './john-root-step-budget.mjs';
import {matchesJohnNativeResourcePolicy} from './john-native-resource-scope.mjs';
/** #285: read-only recognition of the already ratified standing scope.
 * Historical proposal generators v3→v8 are retired; their evidence and
 * the independent lineage verifier remain intact. No issuance or effect.
 */
import {isMandateActive,resolveMandate} from
  "../../../inseme/packages/cop-core/src/governed-act.js";
import {createEventSourcedExecutionBudgetLedger} from
  "../../../inseme/packages/cop-core/src/execution-budget.js";
import {BROWSER_UPLOAD_CAPABILITY,BROWSER_UPLOAD_POLICY} from "./jhn-browser-upload-mandate-plan.js";
import {STANDING_GENERAL_HOST_PROFILE,STANDING_MANDATE_REF,STANDING_ADMIN_PROFILE,administrativePolicy} from "./john-standing-host-policy.js";
const REF=STANDING_MANDATE_REF;
const forbid=Object.freeze([
  "communication.send","gmail.send","whatsapp.send","publish",
  "legal.commit","financial.commit","payment.execute","formal.submit",
  "representation.act","third_party.disclose","sensitive.disclose",
  "private.disclose","purchase.execute","security.credentials.change",
  "irreversible.delete",
]);
// Historical ratified payload: independent of the evolving technical inventory.
const expectedNormalOperations=[
  {profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
    target:"node:fracta2",provider:"unix-process",execution_mode:"normal"},
  {profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
    target:"node:i7-thinkpad-jhr",provider:"windows-ssh",execution_mode:"normal"},
];
const fail=error=>Object.freeze({ok:false,error,mandate_amended:false});
export function johnStandingMandatePlan({store,at_time=new Date()}={}) {
  if(typeof store?.replay!=="function" || typeof store?.listTopic!=="function")
    return fail("canonical_store_required");
  let existing;
  try{existing=resolveMandate(store,REF);}catch{return fail("canonical_mandate_unavailable");}
  if(!existing || existing.status!=="active" || !isMandateActive(store,REF) ||
    existing.principal_ref!=="principal:jhn" ||
    existing.logical_agent_ref!=="agent:jhn" ||
    !/^v[1-9]\d*$/.test(existing.version||"") ||
    !Array.isArray(existing.scope?.allowed_actions) ||
    !Array.isArray(existing.scope?.forbidden_actions) ||
    forbid.some(x=>!existing.scope.forbidden_actions.includes(x)))
    return fail("canonical_root_scope_untrusted");
  const now=+at_time;
  if(!Number.isFinite(now) ||
    Date.parse(existing.valid_from)>now || Date.parse(existing.valid_until)<=now)
    return fail("mandate_outside_validity");
  const stepId=rootStepBudgetId(store,existing);
  if(!stepId)return fail("canonical_budget_identity_ambiguous");
  const ids=[stepId];
  let budget;
  try{
    budget=createEventSourcedExecutionBudgetLedger({
      store,budget_id:ids[0],require_authority_grant:true,
    }).snapshot();
  }catch{return fail("canonical_budget_unavailable");}
  if(!budget.has_grant || budget.mandate_ref!==REF ||
    !Number.isSafeInteger(budget.available?.max_steps) ||
    budget.available.max_steps<1 ||
    budget.limits?.max_steps!==existing.scope.budget_ceiling?.max_steps)
    return fail("canonical_budget_not_usable");
  const revision=Number(existing.version.slice(1));
  if(Number.isSafeInteger(revision)&&revision>=8){
    // Recognize the retained ratified contracts, not an enumerated list of
    // release numbers. Later revisions still have to satisfy every applicable
    // scope check. This read-only projection neither verifies issuance nor
    // grants authority; the independent lineage verifier remains unchanged.
    if(revision>=9&&!matchesJohnNativeResourcePolicy(existing.scope))
      return fail("standing_v9_native_scope_untrusted");
    const scope=existing.scope;
    if(revision>=10&&(!scope.allowed_actions.includes("browser.chatgpt.turn")||
       !Array.isArray(scope.chatgpt_turn_policy?.operations)||
       !scope.chatgpt_turn_policy.operations.includes("close_owned_tab")))
      return fail("standing_v10_lineage_untrusted");
    if(!scope.allowed_actions.includes("host.process.run")||
       !scope.allowed_actions.includes(BROWSER_UPLOAD_CAPABILITY)||
       JSON.stringify(scope.browser_upload_policy)!==JSON.stringify(BROWSER_UPLOAD_POLICY)||
       JSON.stringify(scope.standing_operations)!==JSON.stringify([...expectedNormalOperations,STANDING_ADMIN_PROFILE])||
       JSON.stringify(scope.administrative_policy)!==JSON.stringify(administrativePolicy()))
      return fail("standing_v8_administration_scope_untrusted");
    return {ok:true,already_authorized_in_scope:true,
      mandate_ref:REF,version:existing.version,mandate_amended:false};
  }
  return fail("standing_plan_version_unsupported");
}

import {rootStepBudgetId} from './john-root-step-budget.mjs';
import {matchesJohnNativeResourcePolicy} from './john-native-resource-policy.mjs';
/**
 * #299/#285 — ONE permanent JHN delegation amendment, not one mandate per
 * command/record/commit. Proposal only. The existing JHN Supabase Principal
 * consent and signed canonical Inseme mandate kernel issue any amendment.
 * This file cannot apply an amendment, mint authority or execute effects.
 */
import {isMandateActive,resolveMandate} from
  "../../../inseme/packages/cop-core/src/governed-act.js";
import {createEventSourcedExecutionBudgetLedger} from
  "../../../inseme/packages/cop-core/src/execution-budget.js";
import {JHN_VAULT_INSTANCE_ID} from
  "../../../inseme/apps/platform/scripts/lib/vault-catalog.js";
import {johnBrowserUploadMandatePlan,BROWSER_UPLOAD_CAPABILITY,BROWSER_UPLOAD_POLICY} from "./jhn-browser-upload-mandate-plan.js";
import {STANDING_DIAGNOSTIC_PROFILE,STANDING_GENERAL_HOST_PROFILE,
  STANDING_MANDATE_REF} from "./john-standing-mission-authority.js";
const REF=STANDING_MANDATE_REF;
export const STANDING_CAPABILITIES=Object.freeze([
  "github.write","github.commit","github.push","git.commit","git.push",
  "continuation.resolve","host.process.run","host.fs.write",
  "dns.record.ensure","site.static.release",
]);
// Provider-neutral logical capabilities; one reusable Core projects to CLI/MCP.
// No raw secret value is returned to a reasoner or external tool response.
export const STANDING_VAULT_CAPABILITIES=Object.freeze([
  "vault.list","vault.describe","vault.config.read","vault.config.write",
  "vault.secret.use","vault.secret.ensure","vault.secret.promote",
  "vault.secret.rotate","vault.secret.revoke",
]);
const VAULT_SCOPE=Object.freeze({
  instance_id:JHN_VAULT_INSTANCE_ID,
  instance_ref:"instance:jhn",
  material_handling:"trusted_executor_only",
  agent_visible_values:false,
  versioned_conditional_write:true,
  external_provider_credential_change_authorized:false,
  third_party_commitment_authorized:false,
});
const forbid=Object.freeze([
  "communication.send","gmail.send","whatsapp.send","publish",
  "legal.commit","financial.commit","payment.execute","formal.submit",
  "representation.act","third_party.disclose","sensitive.disclose",
  "private.disclose","purchase.execute","security.credentials.change",
  "irreversible.delete",
]);
// v8 ratification only. This policy does NOT implement a privileged executor
// or authorize any effect. The existing super broker remains fail-closed.
export const STANDING_ADMIN_PROFILE=Object.freeze({
  profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
  target:"node:fracta2",provider:"unix-process",execution_mode:"super"
});
const administrativePolicy=()=>({
  "kind": "cop.host-administration-policy/v1",
  "target": "node:fracta2",
  "execution_mode": "super",
  "purpose": "Administration technique du FractaNode appartenant au Principal, nécessaire aux travaux mandatés",
  "included_classes": [
    "operating_system_and_packages",
    "service_installation_configuration_and_deployment",
    "local_network_and_system_configuration",
    "resource_management",
    "security_policy_maintenance"
  ],
  "excluded_classes": [
    "self_authorization_or_mandate_change",
    "issuer_or_audit_integrity_change",
    "credential_or_secret_disclosure",
    "third_party_commitment",
    "irreversible_destructive_action",
    "other_principals_resources_without_delegation"
  ],
  "authority": {
    "independent_principal_ratification": true,
    "active_version_recheck": true,
    "per_act_exact_payload_grant": true,
    "protected_issuer": true,
    "no_per_act_human_signature_within_scope": true,
    "revocation_recheck": true,
    "budget_reservation_required": true
  },
  "trace": {
    "required": true,
    "fields": [
      "principal_ref",
      "actor_ref",
      "mandate_ref",
      "mandate_version",
      "target",
      "execution_mode",
      "purpose",
      "payload_hash",
      "authorization_id",
      "reservation_id",
      "before_state",
      "after_state",
      "effect_receipt",
      "budget_settlement",
      "recovery_ref"
    ],
    "protect_audit_integrity": true,
    "exclude_secret_values": true
  }
});
const ADMIN_REASON="Décision du Principal du 26 novembre 2026 : distinguer usage ordinaire du FractaNode et administration ; autoriser le franchissement administratif explicite sur Fracta2 dans une portée générale, par acte COP dérivé et reçu renforcé, sans intervention humaine par opération. Les interdictions, dates et plafonds existants restent inchangés.";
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
  // v4 was already signed by the Principal. Its broad action name was
  // accidentally paired with a diagnostics-only admission profile. A single
  // authenticated v4→v5 amendment fixes that durable delegation; no new MCP
  // tool, capacity, provider, host or per-command signature is introduced.
  if (existing.version==="v4") {
    const scope=structuredClone(existing.scope);
    if (!scope.allowed_actions.includes("host.process.run") ||
        !Array.isArray(scope.standing_operations) ||
        scope.standing_operations.length!==2 ||
        scope.standing_operations.some(op=>
          op.profile!==STANDING_DIAGNOSTIC_PROFILE ||
          op.capability!=="host.process.run"))
      return fail("standing_v4_lineage_untrusted");
    scope.allowed_actions=scope.allowed_actions.filter(action=>
      action!=="dns.record.ensure"&&action!=="site.static.release");
    scope.standing_operations=[
      {profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
        target:"node:fracta2",provider:"unix-process",execution_mode:"normal"},
      {profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
        target:"node:i7-thinkpad-jhr",provider:"windows-ssh",execution_mode:"normal"},
    ];
    delete scope.standing_technical_policy;
    return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
      mandate_ref:REF,previous_version:"v4",next_version:"v5",
      added_capabilities:[],removed_obsolete_capabilities:[
        "dns.record.ensure","site.static.release"],
      forbidden_actions_unchanged:true,budget_ceiling_unchanged:true,
      budget_snapshot_for_review:{budget_id:ids[0],limits:budget.limits,
        available:budget.available,observed_version:budget.version},
      mandate:{mandate_ref:REF,principal_ref:"principal:jhn",
        expected_version:"v4",scope,valid_from:existing.valid_from,
        valid_until:existing.valid_until,
        reason:"Correction FBF : une capacité générale host.process.run sur les nœuds Fractanet existants sous mandat permanent, avec budget COP et reçus ; suppression des outils spécialisés au Musée. Restrictions externes et durée inchangées."},
      mandate_amended:false};
  }
  // Existing v5 is signed and already enables general technical host access.
  // Add permissions for *JHN's own Vault*, not third-party credential changes.
  if(existing.version==="v5") {
    const ops=existing.scope.standing_operations;
    if(!Array.isArray(ops)||ops.length!==2 ||
      ops.some(op=>op.profile!==STANDING_GENERAL_HOST_PROFILE ||
        op.capability!=="host.process.run") ||
      !existing.scope.allowed_actions.includes("host.process.run") ||
      existing.scope.allowed_actions.some(action=>action.startsWith("vault.")) ||
      existing.scope.vault_policy)
      return fail("standing_v5_lineage_untrusted");
    const scope=structuredClone(existing.scope);
    scope.allowed_actions=[...scope.allowed_actions,...STANDING_VAULT_CAPABILITIES];
    scope.vault_policy={...VAULT_SCOPE};
    return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
      mandate_ref:REF,previous_version:"v5",next_version:"v6",
      added_capabilities:[...STANDING_VAULT_CAPABILITIES],
      forbidden_actions_unchanged:true,budget_ceiling_unchanged:true,
      budget_snapshot_for_review:{budget_id:ids[0],limits:budget.limits,
        available:budget.available,observed_version:budget.version},
      mandate:{mandate_ref:REF,principal_ref:"principal:jhn",
        expected_version:"v5",scope,valid_from:existing.valid_from,
        valid_until:existing.valid_until,
        reason:"Mandat permanent : opérations génériques sur le Vault de l'Instance JHN (Core, CLI et MCP). Valeurs secrètes utilisables seulement dans l'exécuteur de confiance ; aucune divulgation à l'agent ni changement d'identifiants chez un fournisseur. Les interdictions et budgets COP restent inchangés."},
      mandate_amended:false};
  }
  if(existing.version==="v6") {
    const scope=existing.scope;
    if(STANDING_VAULT_CAPABILITIES.some(c=>!scope.allowed_actions.includes(c)) ||
      scope.vault_policy?.instance_id!==JHN_VAULT_INSTANCE_ID ||
      scope.vault_policy?.agent_visible_values!==false ||
      scope.vault_policy?.external_provider_credential_change_authorized!==false ||
      scope.vault_policy?.material_handling!=="trusted_executor_only")
      return fail("standing_v6_vault_scope_untrusted");
    // Existing independently consented v6 becomes the base for ONE
    // distinct browser-upload capability (not another per-file signature).
    return johnBrowserUploadMandatePlan({store,at_time});
  }
  if(existing.version==="v7"){
    const scope=existing.scope;
    if(!scope.allowed_actions.includes(BROWSER_UPLOAD_CAPABILITY)||
       JSON.stringify(scope.browser_upload_policy)!==JSON.stringify(BROWSER_UPLOAD_POLICY))
      return fail("standing_v7_browser_upload_scope_untrusted");
    if(!scope.allowed_actions.includes("host.process.run")||
       JSON.stringify(scope.standing_operations)!==JSON.stringify(expectedNormalOperations)||
       scope.administrative_policy!==undefined)
      return fail("standing_v7_administration_baseline_untrusted");
    const next=structuredClone(scope);
    next.standing_operations.push({...STANDING_ADMIN_PROFILE});
    next.administrative_policy=administrativePolicy();
    return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
      mandate_ref:REF,previous_version:"v7",next_version:"v8",
      added_capabilities:[],added_standing_operations:[{...STANDING_ADMIN_PROFILE}],
      forbidden_actions_unchanged:true,budget_ceiling_unchanged:true,
      budget_snapshot_for_review:{budget_id:ids[0],limits:budget.limits,
        available:budget.available,observed_version:budget.version},
      mandate:{mandate_ref:REF,principal_ref:"principal:jhn",
        expected_version:"v7",scope:next,valid_from:existing.valid_from,
        valid_until:existing.valid_until,reason:ADMIN_REASON},
      mandate_amended:false};
  }
  if(existing.version==="v8"||existing.version==="v9"||existing.version==="v10"){
    // v10 is the independently consented ChatGPT owned-tab close amendment.
    // The administrative policy must remain exactly the ratified v8 policy.
    if(existing.version!=="v8"&&!matchesJohnNativeResourcePolicy(existing.scope))
      return fail("standing_v9_native_scope_untrusted");
    const scope=existing.scope;
    if(existing.version==="v10"&&(!scope.allowed_actions.includes("browser.chatgpt.turn")||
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
  if (existing.version!=="v3")
    return fail("standing_plan_version_unsupported");
  const scope=structuredClone(existing.scope);
  const added=STANDING_CAPABILITIES.filter(x=>!scope.allowed_actions.includes(x));
  if(added.some(x=>scope.forbidden_actions.includes(x)))
    return fail("standing_capability_forbidden");
  scope.allowed_actions=[...scope.allowed_actions,...added];
  scope.repository_policy={
    kind:"cop.github-provider-access/v1",provider:"github",
    selection:"credential_accessible",include_future:true,
    require_verified_target:true,ownership_check:"provider_enforced",
  };
  // Historical v3→v4 exact-consent payload, preserved for the signed
  // 2026-11-15 lineage. The v4→v5 correction above removes the accidental
  // diagnostics-only limitation without inventing any new MCP capability.
  scope.standing_operations=[
    {profile:STANDING_DIAGNOSTIC_PROFILE,capability:"host.process.run",
      target:"node:fracta2",provider:"unix-process",execution_mode:"normal"},
    {profile:STANDING_DIAGNOSTIC_PROFILE,capability:"host.process.run",
      target:"node:i7-thinkpad-jhr",provider:"windows-ssh",
      execution_mode:"normal"},
  ];
  scope.standing_technical_policy={
    version:1,repeat_per_act_consent:false,
    rule:"check exact provider scope, optimistic conflict, recovery, COP budget and receipt on each effect",
    dns:{capability:"dns.record.ensure",zones:["baronsmariani.org","acorsica.org"],
      allowed_types:["CNAME"],proxied:false,write_mode:"create_only",
      require_nonconflicting_name:true,forbid_mx_ns:true},
    site:{capability:"site.static.release",source_visibility:"already_public",
      require_pinned_revision:true,require_rollback:true,
      forbid_new_authorship:true,forbid_private_disclosure:true},
    workspace:{capability:"host.fs.write",require_bounded_workspace:true,
      forbid_secrets:true,require_recovery:true},
    external_commitments:"excluded",
  };
  const unchanged=JSON.stringify(scope.forbidden_actions)===
    JSON.stringify(existing.scope.forbidden_actions) &&
    JSON.stringify(scope.budget_ceiling)===JSON.stringify(existing.scope.budget_ceiling) &&
    JSON.stringify([existing.valid_from,existing.valid_until]).length>0;
  if(!unchanged)return fail("invariant_change_refused");
  if(!added.length &&
    JSON.stringify(existing.scope.standing_operations)===JSON.stringify(scope.standing_operations) &&
    JSON.stringify(existing.scope.standing_technical_policy)===JSON.stringify(scope.standing_technical_policy))
    return {ok:true,already_authorized_in_scope:true,mandate_ref:REF,
      version:existing.version,mandate_amended:false};
  const mandate={mandate_ref:REF,principal_ref:"principal:jhn",
    expected_version:existing.version,scope,
    valid_from:existing.valid_from,valid_until:existing.valid_until,
    reason:"Délégation permanente Optimistic Locking pour les opérations techniques récupérables, modifications de Corpus et continuations sous contrôles COP; un mandat durable, des reçus par effet, sans messages aux tiers ni engagements réservés."};
  return {ok:true,ready_for_issuance:true,requires_owner_consent:true,
    mandate_ref:REF,previous_version:existing.version,
    next_version:"v"+(Number(existing.version.slice(1))+1),
    added_capabilities:added,
    forbidden_actions_unchanged:true,budget_ceiling_unchanged:true,
    budget_snapshot_for_review:{budget_id:ids[0],limits:budget.limits,
      available:budget.available,observed_version:budget.version},
    mandate,mandate_amended:false};
}

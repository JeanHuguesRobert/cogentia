/** Canonical standing host profiles and ratified administrative policy (#285).
 * Pure data and scope matching shared by proposal, normal and super admission.
 * No authentication, budget reservation, issuer, grant or dispatch here.
 * The historical exact proposal byte shape is deliberately preserved.
 */
export const STANDING_DIAGNOSTIC_PROFILE = "host.readonly-diagnostics/v1";
export const STANDING_GENERAL_HOST_PROFILE = "host.process-general/v1";
export const STANDING_MANDATE_REF = "mandate:jhn:john-root";
export const STANDING_TRANSPORT_LABEL = "mandate:chatgpt-corpus-coding";
export const STANDING_BUDGET_ID = "budget:mandate:jhn:john-root";

// Technical normal host/provider compatibility, not a grant of rights.
const normalHostProviders=Object.freeze({
  "node:fracta2":"unix-process",
  "node:i7-thinkpad-jhr":"windows-ssh",
});
// This routing hint describes a technical pairing only. The caller still
// has to pass the signed scope, issuer, budget and dispatch checks.
export function normalHostProviderForTarget(target){
 return typeof target==='string'&&Object.hasOwn(normalHostProviders,target)
  ? normalHostProviders[target] : null;
}
export function isNormalHostPair(target,provider){
 return typeof provider==='string'&&normalHostProviderForTarget(target)===provider;
}

// v8 ratification only. This policy does NOT implement a privileged executor
// or authorize any effect. The existing super broker remains fail-closed.
export const STANDING_ADMIN_PROFILE=Object.freeze({
  profile:STANDING_GENERAL_HOST_PROFILE,capability:"host.process.run",
  target:"node:fracta2",provider:"unix-process",execution_mode:"super"
});
export const administrativePolicy=()=>({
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

// Matching the signed route is a pure scope check, never an admission.
export function matchesStandingOperation(scope,profile,request){
 return Array.isArray(scope?.standing_operations)&&scope.standing_operations.some(item=>
  item&&typeof item==='object'&&item.profile===profile&&
  item.capability===request.capability&&item.target===request.target&&
  item.provider===request.provider&&item.execution_mode===request.execution_mode);
}
const equalSet=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(x=>a.includes(x));
export const ADMIN_EFFECT_CLASSES=Object.freeze(administrativePolicy().included_classes);
export function matchesStandingAdministrativePolicy(mandate,request){
 const p=mandate?.scope?.administrative_policy,expected=administrativePolicy();
 return !!mandate&&mandate.version===request.mandate_version&&Number(mandate.version.slice(1))>=8&&
  ['capability','target','provider','execution_mode'].every(k=>request[k]===STANDING_ADMIN_PROFILE[k])&&
  matchesStandingOperation(mandate.scope,STANDING_ADMIN_PROFILE.profile,request)&&
  p?.kind===expected.kind&&p.target===request.target&&p.execution_mode===expected.execution_mode&&
  equalSet(p.included_classes,expected.included_classes)&&equalSet(p.excluded_classes,expected.excluded_classes)&&
  Object.keys(expected.authority).every(k=>p.authority?.[k]===true)&&
  p.trace?.required===true&&p.trace.protect_audit_integrity===true&&p.trace.exclude_secret_values===true&&
  equalSet(p.trace.fields,expected.trace.fields);
}

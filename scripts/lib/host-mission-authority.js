/**
 * Mission authority is established by a trusted governance resolver, not by
 * a tool argument, claimed mandate string, or arbitrary shell output.
 * A positive verdict authorizes a specific internal effect within an
 * already-granted mission; no per-command Principal approval is implied.
 */
export async function resolveHostMissionAuthority(resolver, request, {onDenied=()=>{}}={}) {
  if (typeof resolver !== 'function') {
    onDenied('authorization_missing','standing_mission_resolver_unavailable');
    return null;
  }
  const verdict = await resolver(Object.freeze({ ...request }));
  // The trusted resolver may distinguish a depleted budget from absent
  // authority. This is diagnostic only; it never conveys a positive grant.
  if(verdict?.allowed===false && verdict.verified===false && verdict.reason==='budget_exhausted'){
    onDenied('budget_exhausted');
    return null;
  }
  if(request.submission_key!==undefined&&verdict?.verified===true&&
     verdict.allowed===false&&verdict.replay_only===true&&
     verdict.actor===request.actor&&verdict.principal===request.principal&&
     verdict.mandate===request.mandate&&verdict.capability===request.capability&&
     verdict.target===request.target&&verdict.payload_hash===request.payload_hash&&
     verdict.argument_hash===request.argument_hash&&verdict.submission_key===request.submission_key&&
     verdict.result&&typeof verdict.result==="object")
    return Object.freeze({replay_only:true,result:verdict.result});
  if(request.submission_key!==undefined&&verdict?.allowed===false&&verdict.verified===false&&
     /^(governed_dispatch_[a-z_]+|standing_act_[a-z_]+|legacy_reservation_requires_reconciliation)$/.test(verdict.reason||"")){
    onDenied(verdict.reason);return null;
  }
  // Keep the existing public error class for ordinary denials. Expose only
  // a fixed vocabulary of trusted, non-secret diagnostic categories.
  if(verdict?.allowed===false && verdict.verified===false &&
     ['standing_authenticated_caller_required','standing_payload_hash_required',
      'standing_privileged_execution_not_permitted','standing_mandate_unavailable',
      'standing_operation_outside_signed_scope','standing_packet_context_unverified',
      'standing_mandate_changed','issuer_provenance_unverified',
      'canonical_authority_store_unavailable','canonical_budget_unavailable',
      'canonical_budget_not_funded','canonical_budget_exceeds_signed_ceiling',
      'standing_budget_denied','standing_canonical_authority_denied',
      'canonical_evaluation_failed','mandate_transport_mismatch',
      'mandate_refused'].includes(verdict.reason)){
    onDenied('authorization_missing',verdict.reason);
    return null;
  }
  if (!verdict || verdict.allowed !== true || verdict.verified !== true
      || typeof verdict.authority_id !== 'string' || !verdict.authority_id
      || verdict.actor !== request.actor || verdict.mandate !== request.mandate
      || verdict.capability !== request.capability || verdict.target !== request.target) {
    return null;
  }
  if (!Array.isArray(verdict.allowed_operations) || !verdict.allowed_operations.includes(request.capability)) return null;
  // Canonical standing authority reserves a budget on admission and binds the
  // exact payload. Its completion callback must survive into the router:
  // without it, a "mission" silently loses reservation settlement.
  if (typeof verdict.finalize === "function" &&
      (verdict.principal !== request.principal ||
       verdict.payload_hash !== request.payload_hash ||
       verdict.mandate_version == null))
    return null;
  // Super authority is an explicit mission scope, never inferred from ordinary
  // host.process.run access. Scripts are unrestricted *within* that authority.
  if (request.execution_mode === 'super' &&
      (!Array.isArray(verdict.allowed_execution_modes) ||
       !verdict.allowed_execution_modes.includes('super'))) return null;
  if (verdict.expires_at && (!Number.isFinite(Date.parse(verdict.expires_at)) || Date.parse(verdict.expires_at) <= Date.now())) return null;
  // Never treat an ordinary mission verdict as permission for externally
  // engaging acts: those remain subject to explicit Principal authority.
  if (/^(gmail|communication|whatsapp)\.|\.(send|publish|submit|transfer)$/.test(request.capability)) return null;
  return Object.freeze({
    authority_id: verdict.authority_id,
    mandate: verdict.mandate,
    actor: verdict.actor,
    origin: 'verified_mission',
    ...(typeof verdict.finalize === 'function'
      ? {finalize:verdict.finalize,
        ...(typeof verdict.beforeDispatch === 'function'
          ? {beforeDispatch:verdict.beforeDispatch} : {}),
        ...(typeof verdict.recordResult==='function'?{recordResult:verdict.recordResult}:{}),
        canonical_cop:true,
        mandate_version:verdict.mandate_version,
        reservation_id:verdict.authority_id} : {}),
  });
}

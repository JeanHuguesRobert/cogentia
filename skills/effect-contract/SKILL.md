---
schema: cogentia.agent_skill/v1
id: cogentia.effect-contract
version: 1
status: active
name: effect-contract
description: >
  Canonical identity, exposure, execution receipt and COP accounting for effects.
  Authority comes from the applicable Mandat and budget; no per-effect Grant exists.
title: "Effect contract"
language: en
sources:
  - scripts/lib/effect-contract.js
  - scripts/lib/effect-packets.js
  - scripts/lib/cop-surface-accounting.js
effects: prepare_only
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
---

# Effect contract

The applicable Mandat supplies authority. COP supplies the bounded execution budget and its append-only accounting.

The effect contract supplies only technical continuity:

`PREPARE → IDENTIFY EXACT EFFECT → EXECUTE UNDER MANDAT → VERIFY RECEIPT → SETTLE COP`

There is no second authority object between the Mandat and the effect.

`buildEffectPayload` and `canonicalPayloadHash` bind capability, target, material parameters and the exact operation.

`attachExposePacket` exposes the material act when an EXPOSE representation is useful. Exposure is evidence, not authority.

`recordEffectExecution` records the observed receipt and invokes the existing COP spend/settlement path. It does not mint, store, expire or consume a per-effect permission.

For `host.process.run` in normal mode, authority is resolved by the canonical standing-mission resolver. For `super`, the canonical COP reservation is the execution identity: the broker checks the reservation against the standing Mandat, claims it once, executes, and settles the same reservation from the observed receipt.

Single-use semantics belong to COP reservation/idempotency state, not to an additional Grant.

Email remains governed by its existing draft-only rule; channel-specific usage grants such as WhatsApp's `usage_grant` remain distinct budget/capacity mechanisms and are not effect authority objects.

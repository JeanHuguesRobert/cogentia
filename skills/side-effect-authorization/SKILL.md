---
schema: cogentia.agent_skill/v1
id: cogentia.side-effect-authorization
version: 8
status: "working-paper — experimental"
name: side-effect-authorization
description: >
  Mandate-first admission, execution and verification of side effects (cogentia#171, #285).
  A separate decision is needed only where the applicable mandate or independent controls require it.
title: "Side-effect authorization"
author: unknown
affiliation: unknown
date: null
last_modified_at: "2026-12-29"
license: CC BY-SA 4.0
language: en
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
effects: prepare_only
sources:
  - docs/host_fs_desktop_commander.md
  - docs/cogentia-mcp.md
  - instructions/AGENTS.shared.md
  - scripts/lib/side-effect-authorization.js
  - research/cop_side_effect_packets.md
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
---

# Side-effect authorization

```text
PREPARE → ADMIT UNDER MANDATE AND BUDGET → EXECUTE → VERIFY
```

Apply the [Sufficient Mandate rule](../../instructions/AGENTS.policy-authority.md#capability-mandate-and-effect-authority-are-separate-cop-invariant) and [effect policy](../../instructions/AGENTS.policy-effects.md#external-side-effect-gate--mandate-first-admission). A technical admission reference is evidence that the act is covered, not a second source of authority. Tools retain their capabilities; possession of a tool is not authority.

Never mint a grant from chat. `authorizationFromUtterance` is always false.

Before a write-class execute, **classify the effect against the standing mandate**, then follow the shortest lawful path (do not demand an interactive grant automatically for every comment, commit, DNS record or deploy):

1. Resolve the effective mandate (standing or Packet), its scope and conditions, and the applicable budget. For ordinary in-scope acts use the existing automatic admission and accounting path. No separate human approval or exposure ceremony is required merely because there is an effect. Respect applicable technical, provider and account controls.
2. Where a specific decision is actually required, expose the material act and obtain that decision through the existing trusted interface. Never forge a grant from chat or workflow narration.
3. EXECUTE via the authorized native tool or Cogentia adapter.
4. VERIFY and account for the observed effect. Reuse adapter receipts; for native effects use `cogentia_side_effect_record` with the applicable admission reference, target, payload and redacted receipt when available. Retain the verified comment ID for a mandated owning-Packet result report.

Reads stay ungated. Drafts are PREPARE, not EXECUTE.

## Mandate-derived low-risk autonomy and reserved acts (Cogentia #285)

**Standing mandate first, per-act ceremony exceptional (Principal clarification 2026-11-15).** A durable authority for ordinary bounded work must support many independent technical effects with automatic validity/scope/revocation/budget checks, not ask for a fresh signature or human attention for every low-risk operation. Examples include direct-main non-sensitive corpus corrections, idempotent static-site publication of already agreed public material, and **creation of one nonconflicting DNS-only CNAME** beneath an existing Principal-controlled zone to a known reviewed origin. These are technical maintenance acts, not communications committing the Principal to third parties. Do not extend that presumption to NS/MX/mail changes, domain transfer, financial commitments, public declarations under the Principal's name, disclosure or unauthorized privilege escalation.

For advisory risk assessment, use the existing `cogentia_risk_assess` / `assessProportionateRisk`. Its A/B/C projection is neither authority nor a commissioning condition; apply the actual mandate and situated Measured Risk judgment (see [authority policy](../../instructions/AGENTS.policy-authority.md#ordinary-and-extraordinary-management-acts--commissioning-only-when-required-principal-decision-2026-12-22)).

The narrow historical `mintMandateDerivedGrant` helper still supports only the JHN workspace `host.fs.write` path. It is not the general standing-authority admission mechanism. **Observed on Fracta2 on 2026-12-28:** normal `host.process.run` is operational through the configured trusted standing-mission resolver, with `authority_origin: verified_mission` and `accounting_complete: true` (see [standing technical effects](../../docs/canonical-standing-technical-effects-fbf-2026-11-15.md), [#329](https://github.com/JeanHuguesRobert/cogentia/issues/329)). For ordinary acts already covered by the effective mandate, use that existing route and its automatic COP admission and receipts; do not require a separate interactive grant merely because the legacy helper is narrow. Reobserve current availability when material. Neither this observation nor this Skill grants or expands a mandate. Caller-supplied references are not independent authorization evidence.

**Hard boundary:** email is draft-only. Prepare/update the draft, identify it to the Principal, and leave sending to the Principal. Neither a general mandate nor a previous approval can authorize an outbound email. The implementation rejects every agent send grant, including caller-supplied claims of explicit consent, until a trusted interface can verify an exceptionally justified, current, act-specific approval. The same preparation-without-emission rule governs other acts comparably committing the Principal to third parties, including public postings and formal submissions.

At intermediate milestones, continue useful allowed work automatically instead of asking for "continue"; request human judgment only when a substantive decision or hard gate requires it. Stop on successful verified completion, not on an arbitrary substep.

## Gmail

`gmail__create_draft` / `list_drafts` / `get_message` are fine without a grant.
`gmail__send_message` / `send_draft` / `forward` / `reply_all` are disabled in the current implementation; prepare a draft and notify the Principal. `direct_send_exception` fields supplied by a caller are not accepted as proof of approval.
Use `cogentia_communication_prepare` where available to prepare the draft; the Principal sends it.

## GitHub writes

`github__issue_read` / `list_issues` are ungated. Ordinary `github__add_issue_comment` / `issue_write` actions within the standing coding/maintenance mandate require a verified scope and receipt, **not a second human mandate each time**; higher-impact public commitments are separate. Exception: the active owning Issue's explicit acceptance/return contract can authorize one factual result comment on that same Issue, limited to its stated fields. Verify the native tool receipt and do not ask again for this required Packet trace.
Use the native GitHub connector. The experimental dry-run GitHub prepare/write routes were retired on 2026-12-29.

## WhatsApp

Agent JHN still does not call Baileys `sendMessage` directly. `requestOutboundSend` is the enqueue frontier. In-mandate self-chat replies: JHN mints and consumes the COP grant itself (no Principal judgment). Out-of-mandate never reaches send (policy / usage-grant / `SEND_ENABLED`). Principal mint is for effects outside that mandate (e.g. Grok + Gmail), not for every JHN ping.

## Git commit / push

`git status` / `diff` / `log` are ungated.
`git commit` / `git push` **within the standing coding/maintenance mandate** require bounded scope, optimistic conflict checks and trace, but **no repeated Principal confirmation**. A valid reusable standing COP authorization may admit the exact effect automatically. Effects outside the mandate require actual authority; apply proportionate controls for material exposure.
Use native Git through the existing governed `host.process.run` capability. The experimental dry-run Git prepare/write routes were retired on 2026-12-29.

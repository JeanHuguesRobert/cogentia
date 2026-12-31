---
title: "AGENTS.md — Cogentia local specialization"
subtitle: "Operational guidance and local mandates for JeanHuguesRobert/cogentia"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: "2026-07-12"
last_modified_at: '2026-11-20'
version: "1.2"
status: "stable — active"
license: "CC BY-SA 4.0"
language: "en"
document_role: "operational"
document_kind: "agent-mandate"
visibility: "public"
lifecycle_state: "active"
update_policy: "UP-DEFAULT-REVIEWED"
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/AGENTS.md"
shared_instructions: "https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.shared.md"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "strong"
provenance:
  origin_type: "repository"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "cb5c9e3"
  origin_date: "2026-07-12"
  derived_from: []
review:
  status: "unreviewed"
  reviewed_by: []
---

# Cogentia local specialization

Read [`instructions/AGENTS.shared.md`](instructions/AGENTS.shared.md) first. It is the corpus-wide operational layer. This file only adds rules specific to the `JeanHuguesRobert/cogentia` repository.

**Answer surfaces (Guide, WhatsApp, similar mostly read-only UIs)** use the derived
[`instructions/AGENTS.public-readonly.md`](instructions/AGENTS.public-readonly.md) —
a subset constitution for fidelity + public safety, not the full worker AGENTS.

**Before deep tooling work:** read
[`docs/continuations_and_cognitive_packets_for_agents.md`](docs/continuations_and_cognitive_packets_for_agents.md).
Continuations are Cognitive Packet payloads for suspended judgment; this repo
implements their CLI, handlers, and gateways.

## Repository role

Cogentia is the cognitive-infrastructure tooling of the multi-repository corpus: registry, navigation, **continuations / Cognitive Packets**, context retrieval, governed prompts and agent-facing gateways. It implements Layer 4 of DHITL; it does not replace the human democratic layer.

## Local invariants

- Preserve the distinction between source corpus, generated navigation, caches, prompts and application runtime.
- Apply the shared [`Open Commons Default`](instructions/OPEN_COMMONS.shared.md): do not silently introduce package privacy, restrictive licensing, closed publication defaults, or other capture mechanisms for software/data intended as public commons. Privacy and protected data remain separate constraints.
- Keep runtime dependencies used by `scripts/cogentia.js` deliberate and declared as direct root dependencies. Adding a new direct runtime dependency for this CLI requires explicit Principal authorization and a corresponding `pnpm-lock.yaml` update. Dependencies already imported by the CLI, including `js-yaml`, are part of its runtime contract. After every fresh checkout, run `pnpm install --frozen-lockfile` before invoking the CLI or its checks; do not rely on globally installed or undeclared/transitive packages.
- Generated files are projections: change their generator or source, not their generated body by hand.
- **SQL schema evolution:** when creating or materially modifying a SQL schema that stores semantic or evolving domain state, load and apply [`patterns/packet-backed-projection/PATTERN.md`](patterns/packet-backed-projection/PATTERN.md). Treat columns as the current projection of potentially richer Packet state when applicable; preserve non-projected information on write-back; use row-local revision/history addressing when traceability is useful; correlate genuinely cross-row changes by reference. If the Pattern is deliberately not applicable, record the reason rather than silently assuming a closed relational ontology.
- Treat `research/agent_configuration_layer.md` as the source doctrine for this instruction architecture.
- Treat `research/monotonic_mandate_attenuation.md` as the source rule for hierarchical specialization: child configuration may restrict authority and strengthen duties, never widen inherited authority.
- Run `node scripts/agent-instructions-audit.js` to inventory instruction artefacts and detect drift between shared and local layers.
- Use `node scripts/cogentia.js agent mandates plan|apply|verify` to create missing minimal mandates and verify their shared reference. `apply` preflights every target directory and does not attempt any creation if one is not writable.
- Multi-file local writes (`agent mandates apply`, `corpus apply`, `classify apply`, `corpus-state export`, and `issues sync`) must preflight every planned target and refuse the entire batch when one target is not writable.

## Coding-agent mandate-first security rule

Every Cogentia coding or implementation handler MUST apply the canonical
[mandate-first security and infraction-response rule](instructions/AGENTS.policy-authority.md#mandate-first-security-trust-observability-and-response-to-infractions-principal-decision-2026-11-18).
**Do not treat hypothetical agent disobedience as the default threat model.**
Implement the shortest general route that lets a currently mandated agent
perform real work, then verify attribution, real effects, observability,
revocation capability and recovery. Avoid retaining an isolated Unix UID,
unused permission brokers, duplicate credential stores or one-capability-per-
chore controls solely as prophylactic restrictions. Cite concrete counter-
evidence when any additional technical boundary is necessary.

This is an instruction to **evaluate and repair such debt**, not authority
to rewrite the live COP mandate, disable an actual third-party protection,
publish secrets, or change a production executor without its own test and
deployment evidence. Keep the current source and deployed states distinct.

## Operational routing

Operium owns live operational deployment evidence and the service control plane. Do not make `deploy/fracta/` or ad-hoc SSH the sole source of operational truth.

- Use Operium profiles, decisions and `operium up` / `operium invoke tool` for operational deployment work.
- Keep Cogentia responsible for mandate, provenance, instruction governance and corpus navigation.
- For changes in `browser-extension/`, recover the existing [stable bridge / dynamic browser library decision](research/integration/coding_super_and_navigation_extension_architecture_review_2026-11-06.md#2-the-original-extension-is-a-stable-bridge-with-dynamic-client-libraries) and the [31 December repatriation](docs/navigation-assistant.md#fbf--repatriation-to-the-dynamic-library-31-december-2026-291--341--167).
- See `research/operium_owns_operational_deploy.md` and Operium’s `docs/magistral-coding-agent-routing.md`.

## Local validation

For changes to agent-instruction tooling, run the focused audit against a configured corpus and `git diff --check`. Report any broader suite not run.

For each new or materially revised substantive Markdown document, follow the shared [Canonical agile frontmatter rule](instructions/AGENTS.policy-epistemics.md#canonical-agile-frontmatter--establish-metadata-when-authoring). Preserve provenance and an `update_policy`; do not infer missing fields. Verify each affected path with `node scripts/cogentia.js frontmatter verify <path> --strict-role` and `git diff --check` before reporting it ready.

## Agent Skills (experimental)

Repository-local method packages live under [`skills/`](skills/). Contract: [`docs/agent-skills-contract.md`](docs/agent-skills-contract.md). Inventory:

```bash
node scripts/validate-agent-skills.js
```

Skills recommend procedures and capabilities; they do not grant mandate, replace Cognitive Packets, or authorize external Acts. First package: [`skills/continuation-handling/`](skills/continuation-handling/) — inspect/prepare/resolve continuations and continuation-kind packet payloads under mandate.

## Local references

- [`docs/continuations_and_cognitive_packets_for_agents.md`](docs/continuations_and_cognitive_packets_for_agents.md) — **early** packet/continuation/handler briefing
- [`research/cognitive_packets.md`](research/cognitive_packets.md)
- [`research/agent_resumable_cli.md`](research/agent_resumable_cli.md)
- [`research/agent_configuration_layer.md`](research/agent_configuration_layer.md)
- [`research/monotonic_mandate_attenuation.md`](research/monotonic_mandate_attenuation.md)
- [`research/agentic_commit_transparency.md`](research/agentic_commit_transparency.md)
- [`research/optimistic_mainline_governance.md`](research/optimistic_mainline_governance.md)
- [`patterns/packet-backed-projection/PATTERN.md`](patterns/packet-backed-projection/PATTERN.md)
- [`patterns/packet-backed-projection/PRIOR_ART.md`](patterns/packet-backed-projection/PRIOR_ART.md)
- [`docs/update-policy-registry.md`](docs/update-policy-registry.md)
- [`docs/agent-skills-contract.md`](docs/agent-skills-contract.md)
- [`skills/continuation-handling/SKILL.md`](skills/continuation-handling/SKILL.md)

---
title: Act, mandate and responsibility
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-06-05'
license: CC BY-SA 4.0
status: working-note
corpus_role: source
document_role: source
document_kind: working-note
visibility: public
lifecycle_state: working
classification_source: cogentia.js
classification_version: '1'
classification_rule: working-note
classification_confidence: medium
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
update_policy: UP-DEFAULT-REVIEWED
---

# Act, mandate and responsibility

## Purpose

This note defines a minimal doctrine for imputing responsibility to acts in a DHITL context.

It applies to human acts, institutional acts, hybrid human/AI acts, and traced interactions such as emails, decisions, commitments, GitHub issues, packets or publications.

## Core principle

An act should be described as:

```text
actor
  + role
  + mandate
  + represented entity
  + beneficiary
  + decision chain
  + responsibility
```

The same physical person, legal person, association, company or institution may act under several roles or mandates.

A traceability system must therefore avoid treating the actor name alone as sufficient.

## Accountability asymmetry: citizen and mandatary

**The duty to account attaches to an entrusted act, not permanently to the person.** A citizen acting privately has no general obligation to reveal or justify lawful personal choices, beliefs or a secret ballot. This does not remove specific legal duties or liability for wrongful acts.

A mandatary acts with a power entrusted by a principal. For acts within that mandate, the mandatary must be **able to account** for the authority invoked, the action or inaction, the grounds and evidence, the beneficiaries, the effects, and possible correction. For a public-interest mandate, the ability and willingness to render this account are a positive ethical quality of the role, not only a constraint. Neither the mandate nor public interest authorizes unrelated intrusion into private life or third-party disclosure.

The asymmetry concerns **roles, acts and delegated powers**, not superior or inferior classes of persons. One person may alternate between private citizen and public mandatary. An ordinary citizen's secret ballot is not a representative's publicly accountable vote. An AI agent or workflow exercising delegated power likewise needs an attributable mandate, effect trace and reviewable account: scrutiny of the agent must not be transferred as a blanket justification burden to the citizen.

Before requesting or publishing accountability evidence, check:

1. **Role** — private act or exercise of entrusted authority; who is the legitimate principal?
2. **Scope** — which entrusted powers, persons and interests are materially affected?
3. **Account** — what minimum facts establish actions, decisions, omissions, consequences and corrections?
4. **Rights** — what privacy, confidentiality, ballot secrecy and third-party protections restrict disclosure?
5. **Recourse** — who may contest the account or seek correction, review or revocation?

This is a governance principle, not a claim that all such duties have identical legal force. Statutory obligations depend on jurisdiction and mandate. See [privacy and public accountability](cogentia_commons_visibility_and_private_modes.md#31-privacy-defensive-opacity-and-public-truthfulness) and [sovereignty and delegation](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/souverainete_delegation_agents_mandates.md).

## Mandate is necessary for imputation

To impute responsibility, it is not enough to know that an act occurred.

One must also know, as far as possible:

- who materially acted;
- under what role;
- under what mandate;
- on behalf of whom;
- for whose benefit;
- with what human validation;
- with what known ambiguity.

## Practical ambiguity

In practice, roles are often unclear.

The same person may confuse roles, intentionally or not.

A single material action may partly belong to several roles.

In a legal dispute, a judge or competent authority may have to determine after the fact under which framework the act must be analysed.

A traceability system should therefore not erase ambiguity.

It should record it.

## Reconstruction of acts

Sometimes one material action may need to be reconstructed as several conceptual acts.

Example:

```text
one email sent by one person
  → personal act
  → association act
  → preparatory act for a future fund
```

This does not mean that the factual trace is duplicated.

It means that the same trace may support several responsibility analyses.

## Personal responsibility of the mandatary

Acting under a mandate does not automatically erase the personal responsibility of the actor.

The mandatary acts on behalf of another person or entity, but the mandatary materially performs the act.

The trace should therefore distinguish:

- the material actor;
- the mandate invoked;
- the represented entity;
- the beneficiary;
- the level of human decision;
- the possible residual personal responsibility.

## Non-dissolution of responsibility across delegated agents (2026-10-31)

**Talleyrand clarification, not a new legal regime:** no chain of AI delegation, collective governance, inter-Fractanet routing or automated execution may silently dissolve the connection between a consequential act, the represented real-world subject, the competent human decision or representation authority, the applicable mandate, and the material executor. Increasing the number of intermediaries MUST NOT make an act effectively anonymous or unaccountable.

- **Separate legal capacity from technical execution.** A Cogentia Personal Digital Twin assists its natural-person Principal. A Collective Digital Twin assists its collective or legal-person subject under its competent organs and valid representation arrangements. Neither twin acquires independent legal personality merely by being deployed.
- **Representatives are not automatically criminally liable.** Record the competent human legal representative or authorized governing organ **when applicable**, its authority source and validity at the time of the act; also distinguish the decision-maker, delegator, operator, verifier and represented subject. Legal, civil and criminal liability are determinations under applicable law, not a status automatically assigned to a president or produced by a COP event.
- **Retain an accountable path.** For a consequential act, a COP receipt SHOULD permit reconstruction of `act → material executor → mandate chain → decision/authorization → represented subject → competent human authority (if applicable) → outcome/evidence`. Preserve unknowns and disputes explicitly rather than manufacturing missing authorizations or certainty.
- **Accountability survives boundaries.** Subagents may receive only attenuated authority; inter-locality and inter-Fractanet transfers require traceable references, scoped proofs and reconciliation of consequential effects. Neither an adapter, a collective twin nor the COP itself is a universal human legal representative.
- **Proportionate evidence, not permanent micromanagement.** Routine operations covered by bounded mandates require no repeated human approval. Record and consolidate meaningful evidence; escalate reserved acts, expired or ambiguous authority, consequential disputes, and budget exceptions. Failure, refusal and attempted effects are also relevant events, not reasons to erase the record.

This is an **operational accountability invariant**, not a claim that every tool is already instrumented or that complete COP evidence alone proves legal responsibility. Coverage gaps and unverifiable chains must remain visible.

## DHITL implication

In DHITL, responsibility cannot be imputed merely to the tool that generated a sentence, suggested a decision, or executed an operation.

The relevant question is:

```text
Who decided what,
under which role,
under which mandate,
on behalf of whom,
with which validation,
and with which traceable responsibility?
```

This is especially important when AI agents, assistants, scripts or workflows participate in producing or executing acts.

## Minimal metadata

```yaml
actor: ""
actor_type: "physical_person|legal_person|association|company|institution|ai_agent|workflow|other"
role: ""
mandate: "personal|association|institute|enterprise|future_fund|political|property|other|mixed|unclear"
mandate_label: ""
represented_entity: ""
beneficiary: ""
material_actor: ""
decision_maker: ""
human_review_required: true
human_review_status: "draft|reviewed|approved|rejected|unclear"
role_ambiguity: false
role_ambiguity_note: ""
responsibility_note: ""
```

## Relation to Interaction Packets

Interaction Packets should include mandate and responsibility metadata when an interaction may have institutional, associative, political, patrimonial, legal or public-interest consequences.

The packet does not decide legal responsibility.

It preserves the structured facts and ambiguities needed to analyse responsibility later.

## Rule

Do not wait for the perfect future protocol.

Every trace created now should already move toward explicit act, role, mandate and responsibility metadata.

## Continuation

Etat consolidé au 2026-06-09: this note is a compact source doctrine for DHITL traceability, continuation resolution, issue/commit proposals, interaction packets, and future packet-routing decisions. It is not yet a complete schema. Its practical role is to prevent traces from collapsing `actor` into `responsible person` when mandate, role, beneficiary, and validation are materially distinct.

Open continuations:

1. Align the minimal metadata with [Interaction Packets](../interaction_packets/README.md), [Agent-Resumable CLI](agent_resumable_cli.md), and [Cognitive Packets](cognitive_packets.md), without overloading every ordinary trace.
2. Decide which `cogentia.continuation.v2` or future `packet route` decisions require mandate/responsibility metadata by default.
3. Produce a French legal/practical derived note if this doctrine becomes load-bearing for public or institutional documents.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [La pathologie du secret](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/pathologie_du_secret.md)
- [Agents, travaux, Turns et observation — continuité cognitive gouvernée](agent_work_turn_metacognition.md)
- [Cogentia Commons — Public by Default, Private by Exception](cogentia_commons_visibility_and_private_modes.md)
- [Mandate — Reasonable Agency, Judgment, and Accountable Delegation](mandate_reasonable_agency.md)
- [Principal Instrumental Freedom](principal_instrumental_freedom.md)
- [Research Index — Cogentia](index.md)
- [COP/Accounting — Resource, Budget, Mandate, and Ledger Semantics](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_ACCOUNTING.md)
<!-- END_AUTO: backlinks -->

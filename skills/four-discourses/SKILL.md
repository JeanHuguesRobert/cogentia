---
schema: cogentia.agent_skill/v1
id: cogentia.four-discourses
version: 1
status: "working-paper — experimental"
name: four-discourses
title: "Grille des Quatre Discours — analysis skill"
description: >
  Analyse documents, political speeches, claims, announcements and proposed
  solutions using D1 observations, D2 causes, D3 ends, D4 mechanisms.
  Preserve evidence, uncertainty, speech acts and human judgment.
author: unknown
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-20'
last_modified_at: '2026-12-20'
license: CC BY-SA 4.0
language: en
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: experimental
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/skills/four-discourses/SKILL.md
generated_by: ChatGPT
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: https://github.com/JeanHuguesRobert/cogentia/issues/379
  origin_date: '2026-12-20'
  derived_from:
    - research/grille_quatre_discours.md
review:
  status: unreviewed
  reviewed_by: []
triggers:
  - G4D or four-discourses analysis
  - examination of a public claim, diagnosis, goal, mechanism or promise
inputs:
  - text or accessible source
  - source identity, date, context and scope if known
  - applicable mandate and disclosure constraints
outputs:
  - sourced propositions and D1-D4 coverage
  - evidence and causal links
  - speech acts and commitment scope where material
  - mechanism maturity and open questions
  - objections, corrections and next tests
effects: prepare_only
requires:
  capabilities:
    - corpus.read_public
governance:
  minimum_mandate: prepare
  may_disclose: false
  may_resolve_without_mandate: false
  may_widen_authority: false
  trace_minimum: material
sources:
  - research/grille_quatre_discours.md
  - research/act_mandate_responsibility.md
  - docs/agent-skills-contract.md
---

# Four Discourses (G4D)

Canonical method: [G4D](../../research/grille_quatre_discours.md).
Read it when available; the operational procedure below is portable without conversation history.
This skill prepares analysis, not a political verdict or an external act.

## Procedure

1. Establish source, speaker, version, event/publication/observation dates and scope. If unknown, say so. Preserve exact passages and locators. Do not invent evidence or equate quoting with verifying.
2. Split the material into attributable propositions. Mark implicit interpretations. Assign zero, one or several registers with reasons:
   - **D1 observation:** what is claimed to be the case? Check definition, population, dates, source, measurement and corroboration.
   - **D2 causes:** what is proposed as an explanation? Identify causal mechanisms, assumptions, competing explanations and discriminating tests. Treat attributed motives as allegations/hypotheses, not hidden facts.
   - **D3 ends:** what situation is desired? Identify values, beneficiaries, criteria and trade-offs. Normative preferences are not empirical claims to prove; their factual premises are.
   - **D4 solutions:** what mechanism is proposed to achieve an end? Identify steps, actor, powers, resources, incentives, dependencies, expected effect and test.
3. Separately record register presence at document level, proposition precision, evidence status and verifiability. Missing is not false. Preserve uncertainty and contradictions. Legal classification is a separate dimension.
4. Where speech itself performs an act, record its type (decision, validation, promise, authorization, etc.), actor, role, scope and evidenced effect. Do not force it into D1–D4 or add a fifth register. Distinguish the fact that a promise was made from fulfillment. This speech-act annotation is an experimental refinement.
5. Connect D1–D2–D3–D4 with explicit causal or instrumental links. Identify missing links. D4 maturity is scoped: hypothesis (explicit/refutable), modelled (parameters/calculations), experimentable (protocol/resources/criteria), experimented (observed results, including failure), operational (demonstrated sustainable capability). No mandatory progression or aggregate score. If no mechanism is supplied, say so rather than invent one. Separate own deliverables, external dependencies, commitment, activity, output and attributable effect. Negative experiments and local successes do not establish general effectiveness.
6. Preserve objections and responses. If authorized and relevant, compare with current and historical evidence, keeping versions separate. Specify the next smallest useful test. Distinguish reproducible extraction/calculation from interpretive Judgment. Human beings retain political arbitration.
7. Apply the same rules to the analysis itself: list unverified assumptions, evidence gaps and corrections; distinguish the analysis delivered from any claimed improvement in the world.

## Output contract

Use the reader's language. A compact human-readable report is sufficient, with reusable structured fields when requested:

- source and scope; evidence accessed versus supplied only;
- proposition ID, exact quote/locator, register(s) and rationale, precision, evidence status, verification or objection;
- coverage D1/D2/D3/D4 (present, absent or ambiguous);
- relevant speech acts with scope and evidence;
- relationships, D4 maturity by mechanism, means/dependencies and tests;
- unresolved questions, Judgment and self-check.

Do not infer sincerity, rank parties, assign global scores, fabricate data, turn a desired end into a solution or equate a vote/committee/announcement with its outcome. Do not publish or transmit results merely because the skill was selected. Use existing cognitive packets for durable handoffs. Stop at an actual mandate/evidence boundary and state what remains.

## Test

Use [fixture](examples/fixture.txt) without the expected answers, then compare to [acceptance criteria](examples/acceptance.md). Structural validation and a successful fixture are distinct from the real-world CEC qualification in #380.

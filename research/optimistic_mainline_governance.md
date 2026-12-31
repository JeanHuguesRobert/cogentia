---
title: Optimistic Mainline Governance
subtitle: Direct agent work on main under trace, Measured Risk and scoped authorization
version: '0.5'
status: working-paper — source document — operational doctrine
date: '2026-07-07'
author: Jean Hugues Noël Robert, baron Mariani
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
license: CC BY-SA 4.0
language: en
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/optimistic_mainline_governance.md
tags:
  - cogentia
  - agents
  - github
  - mainline-governance
  - optimistic-locking
  - traceability
  - authorization
  - corpus-governance
  - blocked-tools
  - measured-risk
related_research:
  - cogentia/AGENTS.md
  - cogentia/research/measured_risk.md
  - cogentia/research/agent_configuration_layer.md
  - cogentia/research/conversation_to_corpus_pipeline.md
  - cogentia/research/alan_turing_mcp_v0_1.md
  - cogentia/research/alan_turing_mcp_coding_agent_prompt.md
  - cogentia/research/blocked_tool_rule.md
  - inseme/AGENTS.md
document_role: source
document_kind: method-note
visibility: public
lifecycle_state: working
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
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# Optimistic Mainline Governance

## Direct agent work on main under trace, Measured Risk and scoped authorization

---

## 1. Purpose

This document stabilizes a practical rule for AI agents working in Jean Hugues Robert's GitHub corpus.

The question is not:

```text
Should AI agents be forbidden from touching main?
```

It is:

```text
How can AI agents work directly on the living mainline without confusing courage with temerity, or agility with precipitation?
```

Core thesis:

> **Agents may work directly on the default branch when the mandate is explicit, the act is bounded, the diff is inspectable, the Exposure is proportionate to the expected value, a credible correction/recovery path exists, and the result is reported.**

French formulation:

> **Faire comme si cela allait bien se passer, mais rendre visible, mesuré, corrigeable et imputable ce qui se passe réellement.**

This is an application of [`Measured Risk`](measured_risk.md): the aim is not to minimize operational risk at any cost, but to take enough bounded risk for useful work and learning while preserving mandate, trace and recovery.

---

## 2. Position

The default branch is not a sacred museum object.

For a living corpus operated primarily by its human author, `main` is the living line of stabilization. Direct commits can be legitimate when they remain bounded, traceable and correctable.

Branches and Pull Requests are useful tools, but they are not the default proof of seriousness. They are isolation and review mechanisms to be used when the measured consequence profile justifies the extra layer.

Working rule:

```text
main = living corpus line
commit = traceable act
diff = evidence of change
issue = bounded mandate or memory in tension
branch = exceptional isolation tool
PR = exceptional formal review surface
revert / successor commit = right to correction without rewriting history
```

---

## 3. Relation to optimistic locking

This method is a form of operational optimistic locking.

It assumes that most small, well-scoped agent contributions will succeed if the system makes conflicts, errors and overreach visible early enough.

The system does not try to prevent every possible mistake before action. It instead requires:

```text
bounded action
+ explicit mandate
+ measured Exposure
+ visible diff
+ sober commit
+ validation report
+ credible correction / recovery path
```

This is not laxity. It is an action discipline adapted to a corpus that must learn by being worked on.

A zero-risk target would be self-defeating here: if every uncertain change required maximal isolation and ceremony, the governance mechanism itself would consume the Human Attention Budget and slow the Reality Tests by which the corpus improves.

### 3.0 Measured Risk posture

For direct-main work, do not reduce risk to a Boolean `reversible / irreversible` label.

Assess proportionately:

```text
objective / expected value
scope and Exposure
possible propagation
OptionLoss
who bears a possible loss
how cheaply state can be superseded or restored
what can be compensated or repaired
what residue could remain
what evidence/history must be preserved
```

A Git commit is historically irreversible in the trivial sense that the commit happened. Yet most documentation commits are cheaply **correctable** by a successor commit while preserving causality. That is usually the governance property that matters.

Conversely, a technically revertible commit can deserve stronger control when it publishes protected information, triggers downstream automation, changes a public commitment, affects third parties, or destroys important options before the revert can repair the consequences.

Therefore:

> **Prefer the smallest sufficient operational Exposure, not the smallest conceivable risk.**

---

### 3.1 Standing mandate for routine operational changes (15 November 2026)

**Decision by the Principal:** optimistic execution is not limited to Git commits. A single **standing, revisable mandate** covers repeatable small technical operations in the entrusted Corpus and infrastructure. Its effect is *once-delegated authority, many effect receipts*, not *one signed mandate per operation*.

**Presumptively in scope**, subject to actual actor rights, provider controls and cheap restoration: small source changes and commits to the agreed mainline; documented tests and cleanups; existing static-site release processes for already approved public materials; provisioning a single non-conflicting **DNS-only CNAME** for an agreed new host in an already controlled zone, without changing other records. A DNS mutation through an outside provider is not automatically a legal/public communication by the Principal. Distinguish the narrow technical operation from transferring nameservers, altering MX/registrar or sending correspondence.

**Default action loop:** inspect exact current state → check for conflict, exposure and recovery → apply smallest sufficient change under the durable standing authority → reread actual effect → record result and rollback pointer. If a test or provider denies the operation, diagnose the *specific* gate, repair reusable missing integration inside the mandate when possible, and preserve partial work; do **not** erect a new human signature or one-off grant to avoid an ordinary small change. Request human judgment only on a consequential scope expansion, material uncertainty, external provider-required confirmation or genuinely unavailable authority. In all cases record whether an existing COP runtime actually verified a standing mandate: editing a public guideline alone is not a signed mandate or a proven provider grant.

**Excluded from presumption:** secrets disclosure, financial/legal/institutional undertakings, unsolicited external communication, outbound email, changing DNS delegation or mail, destruction, transferring ownership, release of previously private materials, or materially irreversible change. The same optimization principle applies: check limits, not imagined risks. Measure avoidable Principal interruptions as failures of the delegation interface.

### 3.2 Ordinary authorized writes and real failure classes

Do not preemptively withhold a routine, explicitly mandated, bounded write merely because a previous tool call failed. Apply the normal optimistic path: fetch current content and its blob SHA; prepare the smallest inspectable change; submit the write against that exact SHA; read back and verify the intended effect. A successful call without postcondition verification is not sufficient evidence.

Classify actual failures by their observable mechanism:

- **Version conflict**: refresh the baseline, reconcile concurrent changes and retry only the reconciled patch; never silently overwrite.
- **Permission or security refusal**: preserve the exact error and pending work as a resumable receipt; do not disguise the refusal as a version conflict, bypass a control, or assume the principal lacks GitHub ownership.
- **Transport/connector failure**: preserve uncertainty about whether the write took effect; read back before repeating to avoid duplicate actions.

The presence of independent platform safeguards does not negate an otherwise valid mandate, nor does an explicit mandate disable those safeguards. Distinguish *anticipated risk* from *observed refusal*. This is a practical optimistic-locking rule, not a blanket permission to retry forbidden actions.

Evidence example: [interaction audit handoff](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/interaction_packets/reconciliations/2026-10-21-conversation-handoff.md) — ordinary SHA-guarded GitHub publication succeeded after a prior different write was rejected by a platform security check; the particular rejection cause remains unknown.

---

### 3.3 Optimistic execution by contract (Meyer)

Optimistic Mainline Governance governs initiative and concurrency; **Design by Contract** governs local correctness. Both apply beyond Git commits, including diagnosis, delegated operations, and operational recovery.

Within an explicit mandate and measured Exposure, a handler SHOULD perform the smallest sufficient action rather than repeatedly delegating mechanical commands or requesting equivalent micro-approvals from the Principal. Specify proportionately:

- **Preconditions:** authoritative current state, reachable required inputs, applicable authority and impact budget.
- **Action:** smallest scoped step, including expected version/baseline and who executes it.
- **Postconditions:** observable service or artifact effect, not merely process liveness or a zero exit code.
- **Invariants:** capabilities, live sessions, protected information and other properties that must be preserved.
- **Failure and recovery:** bounded evidence, reconciliation, compensating action or escalation if postconditions fail.

Refresh the live baseline before a material act; compare against the handler's prior baseline and reconcile concurrent changes. Successful authorization for diagnosis does not automatically authorize production restarts, publication, or other effects. If the required mandate, invariant or recovery path fails, lower Exposure, return a precise Continuation, or stop at the authority boundary. Do not manufacture a success receipt when the functional postcondition is unverified.

The operative principle is **do useful work under a verifiable contract; spend Human Attention only at genuine judgment or authority boundaries.** Contract formality is pay-as-you-go and proportional to consequences, never an excuse for indefinite preflight ceremony.

Reference: [Agent Working Conventions](agent_working_conventions.md); [Shared Instructions](../instructions/AGENTS.shared.md).

## 3.2 Concurrent work is not frozen work

Optimistic locking applies to **ongoing cognitive work**, not only to file
writes.

Starting a coding agent or another handler does not create a private frozen
branch of Reality. The shared Corpus may legitimately evolve while that handler
works.

```text
handler baseline B0
→ work begins
→ Corpus evolves to B1
→ material update appears
→ handler refreshes
→ compare B0 / local work / B1
→ reconcile or expose conflict
→ continue
```

The important distinction is:

```text
do not disturb blindly
≠
do not update at all
```

A small, relevant Corpus improvement should not be withheld merely because a
task is already underway. Instead, propagate it with version awareness and
conflict detection.

When the active handler cannot be contacted directly through the shared
substrate, the Principal may be used as a lightweight synchronization relay.
This is legitimate use of human attention when the update is material enough
to alter feasibility, constraints, risk, or the next action.

> **Do not freeze the Corpus to protect work in progress; synchronize work in
> progress with the living Corpus.**

This remains bounded by Human Attention Budget: routine noise should not be
forwarded manually.

## 3.1 Visibility domains and restricted supplements

The same posture applies to information visibility.

The normal mode is maximum lawful and responsible transparency: the public record is the living, inspectable corpus. A private register is not its concealed replacement; it is an exceptional supplement for material that cannot yet, or cannot safely, be public.

Working rule:

```text
public record = normal, autonomous and inspectable line
restricted supplement = explicit, bounded and dependent exception
publication review = a traceable decision, not an automatic release
```

A restriction must be explicit, motivated, proportionate to the risk, limited in scope, and open to re-examination. Where doing so does not itself expose protected information, the public record may state that a restricted supplement exists and why it is withheld.

This does not create a duty to disclose later. Re-examination tests whether the restriction remains justified, including for the privacy, safety or legitimate interests of third parties.

A visibility conflict must not silently erase the public record or turn secrecy into the default. It is recorded as a bounded exception, with a correction or review path.

---

## 4. Authorization is not a branch requirement

Scoped authorization allows stabilization. It does not automatically require a branch or Pull Request.

The distinction is important:

```text
explicit authorization to stabilize
≠ obligation to create a branch
≠ obligation to open a PR
```

An authorized agent may commit directly to `main` when the authorized operation fits the direct-main **Measured Risk** profile.

Positive expected value does not create authority. The applicable mandate remains an independent boundary.

---

## 5. Direct-main profile

An agent may work directly on `main` when all of the following are true:

```text
1. The user has given explicit scoped authorization, or the repository-local AGENTS.md already grants the relevant action profile.
2. The agent has read the relevant AGENTS.md file.
3. The repository role is understood.
4. The change is small enough to review from its diff.
5. The affected files are appropriate for the repository.
6. The Exposure and possible propagation are bounded enough for the current mandate.
7. A credible recovery path exists: revert, successor commit, restored source, compensation or other proportionate correction as applicable.
8. No raw source trace is destroyed without distinct authority.
9. No private material is leaked into a public repository.
10. No legal, financial, institutional, commercial, testamentary or accusatory position is intensified without explicit instruction.
11. Tests, checks or at least manual validation are performed when available.
12. The agent reports objective, scope, validation, known risks, recovery path and next step.
```

If one of these conditions is not met, the agent should reduce Exposure or use a proposal, issue, checkpoint, staged patch, branch or PR.

The point is not to mechanically choose the most conservative container. Choose the **least ceremonial container that keeps the measured consequence profile inside mandate**.

---

## 6. When to use a branch or PR

**Current rule under Super Agile (Principal decision, 2026-12-31).**
The [Engineering policy](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests)
supersedes earlier branch/PR guidance in this historical method note.
Never create a new noncanonical GitHub branch. Prefer direct main integration
with Feature Flags for incomplete or experimental features. An exceptional
branch requires the existing specific approval and stays private on Fracta2:
no push and no public serving. Integrate once relevant tests pass, publish
main, and retire the branch after preserving unique work. Review does not
require a remote branch; use existing issues and inspectable diffs. Reconcile
existing remote branches without losing unique contributions.

A branch is not inherently safer: a large opaque branch can have higher
eventual integration risk than a sequence of small visible mainline commits.

---

## 7. Risk classes for GitHub actions

A practical classification for agent-mediated GitHub work remains useful as a routing projection:

| Class | Action type | Default handling |
|---|---|---|
| G1 | Read, search, inspect | Allowed when relevant |
| G2 | Prepare draft, summarize, propose diff | Allowed; no stabilization |
| G3 | Small documentation commit on `main` | Allowed with scoped authorization and report |
| G4 | Code or configuration commit on `main` | Allowed with tests/checks and a proportionate Measured Risk report |
| G5 | Multi-file structural change | Use explicit issue/plan; branch or PR when isolation materially improves the recovery/exposure profile |
| G6 | Deletion, private/public transfer, legal/institutional commitment, destructive migration | Human validation required; often forbidden as an agent action |

These classes do not replace the underlying dimensions. In particular, a G3 publication of protected data can be more consequential than a G5 refactor that never leaves a sandbox.

This complements the Alan principle:

```text
Tool availability is not authorization.
Authorization is not execution.
Caller mediation remains the execution boundary.
```

For GitHub, caller mediation may take the form of explicit user instruction, repository-local AGENTS.md, commit report, CI result, issue mandate, review comment, staged patch, branch or PR depending on the measured consequence profile.

---

## 8. Blocked operations

A blocked operation is not a failed mandate. It is an operational signal.

When a direct-main operation is blocked by tooling, connector failure, permission denial, policy check, API limit, repository rule, file conflict, safety control, or unknown GitHub failure, the agent must not imply that the operation succeeded.

The correct behavior is:

```text
authorized operation
  -> attempt operation
  -> if blocked, stop the external effect
  -> report the blockage
  -> preserve partial work as draft, patch, note, or issue
  -> classify the failure when possible
  -> ask whether manual intervention is desired when it could unblock the work
  -> continue only within a reduced non-stabilizing scope unless re-authorized
```

This section is governed by [`blocked_tool_rule.md`](blocked_tool_rule.md).

---

## 9. Minimal pre-commit check

Before committing directly to `main`, an agent should answer:

```text
Repository:
Repository role:
Instruction source / Mandate:
Objective / expected value:
Scope:
Files to change:
Why this belongs on main directly:
Expected diff size:
Validation available:
Risk class (projection):
Exposure / propagation:
Recovery path / Reversibility Envelope:
Possible third-party or protected-interest impact:
Expected residue if recovery is needed:
Human validation needed before commit: yes/no
Blocked operation, if any:
Partial work preserved, if any:
Manual intervention useful, if any: yes/no
```

Do not fabricate precise probabilities merely to fill the report. Qualitative bounds and explicit unknowns are valid.

---

## 10. Minimal completion report

Every substantial direct-main contribution should end with:

```text
Scope:
Files changed:
Reason / expected value:
Validation:
Known risks / observed Exposure:
Recovery / correction path:
Residue or unresolved risk:
Next step:
Human validation needed: yes/no
Blocked operation, if any:
Partial work preserved, if any:
Manual intervention useful, if any: yes/no
```

This report is not ceremony. It is the operational trace that makes optimistic mainline work measured rather than reckless.

---

## 11. Prompt fragment for agents

Reusable instruction:

```text
Work directly on the canonical mainline. Under Super Agile, never create a new noncanonical GitHub branch; prefer Feature Flags, and keep specifically approved exceptional branches private and local to Fracta2 until relevant integration tests pass. Apply Optimistic Mainline Governance and Measured Risk: use small inspectable acts, bound Exposure, preserve mandate and source history, validate when available, keep a credible correction/recovery path, and report files changed, expected value, validation, known risks/Exposure, recovery path, residue and next step. Do not minimize risk as an objective in itself: take the smallest sufficient risk needed for useful progress, while respecting hard authority, rights, privacy and third-party boundaries. If an act has high or poorly bounded Exposure, uncertain propagation, hard-to-repair consequences, legal/institutional commitment, protected information, or important OptionLoss, reduce scope or route through stronger review/human validation.
If a tool, connector, permission, policy check, API limit, repository rule, file conflict, safety control, or GitHub operation blocks the work, diagnose the exact boundary and perform any still-authorized recovery and integration work first. Preserve partial work; seek a single human judgment only when no proportionate authorized continuation exists. Never bypass a provider refusal or forge COP authority.
```

---

## 12. Anti-patterns

Do not allow direct-main work to become:

```text
- bulk rewriting without a checkpoint;
- hidden doctrine change;
- summary replacing a source;
- private material leaking into public corpus;
- publication automation becoming authorship;
- branch avoidance used to hide material Exposure;
- branch proliferation used to perform safety theatre;
- commit messages that conceal what changed;
- generated files mixed with semantic edits without explanation;
- agent confidence replacing validation;
- speed becoming a substitute for judgment;
- low average risk used to ignore catastrophic tails;
- "Measured Risk" used to infer authority from expected value;
- blocked-tool failure hidden as if the work had succeeded;
- bypass escalation disguised as persistence.
```

The method is optimistic, not blind.

---

## 13. Stabilized formula

```text
Agents may work on main.
They must not work carelessly on main.

Under Super Agile, exceptional branches stay local to Fracta2.
Feature Flags enable early integration on main.
Small direct commits are the normal learning path.

The guardrails are:
mandate,
objective,
scope,
Exposure,
diff,
validation,
trace,
recovery,
residue,
report.

Do not minimize risk.
Take the smallest sufficient risk for useful progress.

When a tool is blocked:
report, preserve, degrade, ask.
```

Final formula:

> **Optimistic mainline governance is the right to let agents forge, under trace and Measured Risk, so that they become better forgers without becoming invisible powers.**

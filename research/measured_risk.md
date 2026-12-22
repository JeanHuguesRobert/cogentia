---
title: "Measured Risk"
subtitle: "Govern for bounded value creation, learning, and recovery rather than risk minimization"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica, France"
date: "2026-08-26"
last_modified_at: "2026-12-22"
version: "0.5"
status: "working-paper"
license: "CC BY-SA 4.0"
language: "en"
document_role: "source"
document_kind: "research-note"
document_function: "operational-doctrine"
visibility: "public"
lifecycle_state: "working"
update_policy: "UP-DEFAULT-REVIEWED"
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/research/measured_risk.md"
provenance:
  origin_type: "conversation"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "https://github.com/JeanHuguesRobert/cogentia/issues/120"
  origin_date: "2026-08-26"
  derived_from:
    - "research/documents_as_cognitive_packets.md"
    - "research/optimistic_mainline_governance.md"
    - "skills/open-possible/SKILL.md"
    - "https://github.com/JeanHuguesRobert/inseme/issues/51"
review:
  status: "unreviewed"
  reviewed_by: []
tags:
  - measured-risk
  - risk-governance
  - exposure
  - reversibility-envelope
  - repair
  - residue
  - reality-test
  - mandate
  - human-attention
  - exploration
  - operational-stance
  - antifragility
  - bounded-antifragility
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# Measured Risk

> **Prudence is not inaction and not risk minimization.** Prudence is disciplined action under Reality: compare the risk of acting with the risk of not acting, then choose the proportionate path. A zero-risk posture can itself destroy value or close the Possible. When delay or abstention carries the greater exposure, prudence may require prompt or forceful action. Under ERP, the target is the **smallest sufficient risk for a justified objective**, with uncertainty stated, recovery designed, and the cost of inaction made visible.


## Presumed recoverable action, reserved external commitment, and continuity (2026-10-24)

A Principal's attention is a limited resource. In a valid mandate, do not consume it to secure mechanically predictable permission or to obtain a ritual "continue" between necessary steps. Continuation follows from a still-open objective, not from a fresh utterance. Human consultation is reserved for material judgments, unresolved scope, mandatory external controls, and consequential acts.

For a proposed effect, establish its actual exposure, recovery cost, residual effects, third-party propagation, privacy boundary, and budget. If the effect is internal, low-exposure, recoverable with negligible residue, and clearly inside the mandate, it may proceed without a new human confirmation, with COP-grade provenance and verification. A rollback mechanism is not proof that disclosure, publication, communication, or a commitment can be undone. Mandate-derived audit evidence is **not** a forged Principal grant and cannot override provider-side authorization.

**Commitment boundary:** An email sent to third parties is a distinct, non-presumable act. Default to a persistent draft and a notice identifying it; the Principal sends manually. No generic approval, historical consent or request to draft authorizes sending. Agent-driven send requires a particularly justified exception and explicit, action-specific permission. Public publication, formal submissions, legal or financial undertakings, third-party messages, or disclosures comparably engaging the Principal require the same conservative boundary.

**Continuation boundary:** Continue a predictable, authorized next step automatically; retry bounded recoverable failures and verify the result. End when the mandate's acceptance criteria are met; otherwise stop only for a material decision, actual constraint, or resource limit, preserving a resumable handoff where supported. Do not extend completed tasks indefinitely and do not pretend to work asynchronously without actual scheduling.

See [Cognitive Packet #285](https://github.com/JeanHuguesRobert/cogentia/issues/285) for operational implementation and acceptance tests.

## 1. Purpose

This note records a correction to an increasingly visible failure mode in agent governance:

> **Risk minimization is not the objective. The objective is to pursue worthwhile goals while taking risks that are understood, bounded, attributable, recoverable where possible, and proportionate to the value or learning they make possible.**

The doctrine is called **Measured Risk**.

It rejects two symmetric errors:

```text
RISK MINIMIZATION
    treat risk itself as the defect
    suppress useful action when uncertainty cannot be eliminated

RECKLESSNESS
    treat possible upside as sufficient justification
    ignore exposure, mandate, distribution of loss, recovery and residue

MEASURED RISK
    take deliberate bounded risk when it buys enough value,
    learning, optionality or capability under the applicable constraints
```

Measured Risk does **not** mean that more risk is better.

It means that less risk is not automatically better either.

---

## 2. Why risk cannot be treated only as something to remove

Exploration, innovation and material transformation normally involve uncertainty. A system that makes `risk -> reduce` its universal objective can converge toward a locally safe but cognitively sterile state:

```text
avoid uncertain Act
→ avoid failure
→ avoid evidence
→ avoid learning
→ preserve current map
```

The resulting system may become very good at protecting what it already knows how to do while becoming poor at discovering what could be done better.

This is especially problematic for a Corpus organized around:

```text
Rational Exploration of Possibilities
Second Method
Reality Tests
Open-Possible
Boosters
Cognitive Packet Switching
```

A Reality Test has value precisely because Reality may answer differently from the current Map.

Therefore:

> **A useful Reality Test must be safe enough to justify, but risky enough to discriminate.**

The smallest possible risk is not necessarily the smallest useful test.

A better target is:

> **the smallest sufficient risk: the least Exposure that still has enough discriminating power or expected value to justify the experiment.**

---

## 3. Measured does not mean falsely quantified

Some risks can be estimated numerically with useful confidence.

Others cannot.

Measured Risk MUST NOT manufacture precision where the evidence does not support it.

A risk description may legitimately use:

```text
probability distribution
frequency estimate
scenario range
ordinal class
upper bound
Exposure ceiling
known unknowns
unknown / unquantified tail
Reversibility Envelope
repair capability
stop-loss trigger
```

Therefore:

```text
measured
≠ necessarily expressed as one number
```

The operational requirement is that the uncertainty and stakes become **decision-relevant and inspectable**, not that every uncertainty acquire a decimal probability.

### 3.1 Evidence-calibrated risk claims

A conceivable adverse scenario is not, by itself, evidence of a current vulnerability. Risk analysis MUST distinguish:

- **Observed behavior:** what the current system or actor actually does, supported by a trace, source, or direct test.
- **Demonstrated reachable risk:** a concrete path from an actor with identified capabilities, through stated preconditions, to a plausible impact.
- **Conditional design risk:** what could happen if a proposed or future implementation had specified properties.
- **Unknown:** what has not been established either way.

Before blocking authorized work or describing a vulnerability as active, identify the objective, affected asset, reachable path, necessary capabilities or conditions, likely impact, and evidence. Do not infer an adversary or distrust an actor solely because a value arrived through an API or caller; examine the actual provenance, orchestration boundary, and controls. Equally, do not treat a trusted relationship as permission to exceed its scope.

An untested possibility may justify a proportionate design precaution or a small Reality Test, but MUST remain labeled as conditional until reachability is established. Lack of evidence is neither proof of safety nor proof of exposure. Do not make a hypothetical threat a blocker where a safe, authorized next step remains available. Preserve mandatory rights, provider, privacy, and third-party boundaries; calibrate other controls to evidenced exposure and impact.

---

## 4. Risk is relative to an objective

Risk without an objective is incomplete.

The same uncertainty may be unacceptable for one objective and entirely rational for another.

A minimal decision frame begins with:

```text
Objective / value sought
    What gain, learning, optionality or capacity is being pursued?

Downside
    What could be lost or damaged?

Exposure
    How much of Reality is put at stake?

Recovery
    What can be cancelled, reversed, compensated, rectified,
    restituted, repaired or contained?

Residue
    What may remain even after recovery?
```

The decision question is therefore not:

```text
How do we minimize risk?
```

but:

```text
Which risk is worth taking for this objective,
under this Mandate,
with this Exposure,
these recovery capacities,
and these responsibility boundaries?
```
### 4.1 Necessary Means Principle

A reciprocal operational consequence follows from treating risk relative to an
objective rather than as an evil to minimize.

> **When a dependency is genuinely necessary to a valid and maintained
> objective, its absence becomes a problem to solve. Seek an admissible way to
> obtain, create, substitute, or route around that dependency under Measured
> Risk.**

Necessity does **not** create authority:

```text
necessary
≠ authorized by necessity
≠ any means permitted
```

Instead:

```text
objective O remains valid
∧ dependency D is genuinely necessary
∧ D is unavailable
→ identify acquisition / creation / substitution paths
→ assess Objective, Exposure, Recovery, Residue, Responsibility and Mandate
→ prefer the smallest sufficient risk
→ act when inside Mandate
→ otherwise escalate for authority or human assistance
→ if no admissible path exists, record BLOCKED or impossible_under_current_regime
```

The principle therefore rejects two symmetric failures:

```text
PASSIVE ABANDONMENT
    a necessary means is missing
    → silently abandon the objective

NECESSITY OVERRIDE
    a necessary means is missing
    → treat necessity as permission to bypass rights, mandate or safety

NECESSARY MEANS
    keep the objective explicit
    → search for lawful / authorized / proportionate means
    → measure risk
    → acquire or substitute when justified
    → escalate or record the real blocking condition otherwise
```

This is the operational reciprocal of early impossibility detection in the
Rational Exploration of The Possible. Detect impossible branches early; but
when a branch matters and its obstacle is merely an absent means, deliberately
increase its potentiality by acquiring the missing capability under a bounded
risk envelope.

---

## 5. Dimensions that must not be collapsed

A single `riskLevel` may be useful as a projection, but it is not the ontology.

Relevant dimensions include:

```text
Objective / expected gain
Learning value
Optionality created or preserved
Uncertainty
Likelihood / confidence where meaningful
Severity
Exposure / blast radius
Affected Principals
Distribution of gains and losses
Externalities
OptionLoss
Time-to-option-loss / urgency
Reversibility Envelope
Compensability
Rectifiability
Restitutability
Repairability
Recovery cost
Residual harm
Human Attention cost
Financial / compute / material budgets
Mandate
Rights and hard constraints
```

These dimensions do not necessarily share one metric.

A useful architecture should preserve them long enough to make the decision intelligible, then permit simpler projections for routing and scheduling.

---

## 6. Reversibility is an envelope, not a gate

Recent Corpus work replaces the binary question:

```text
reversible? yes / no
```

with a **Reversibility Envelope**:

```text
what can still be restored?
by whom?
until when?
at what cost?
what has propagated?
what can only be compensated?
what can be repaired?
what evidence must remain?
what residue is likely to survive?
```

This matters directly for risk.

An Act can be technically hard to undo but still rational when:

```text
Exposure is tiny
loss is borne within the Principal's mandate
repair is cheap
propagation is contained
residual harm is negligible
expected learning is high
```

Conversely, an Act may be technically reversible yet deserve strong ex-ante control when:

```text
it propagates widely
third parties rely on it
important options are closed
repair is socially expensive
historical evidence is affected
loss is externalized
```

Therefore:

> **Governance strength should follow the reachable consequence and recovery structure, not a Boolean label attached to the originating command.**

---

## 7. Loss, damage and the price of learning

Not every negative consequence is a governance failure.

Keep distinct:

```text
COST
    anticipated and proportionate consequence of pursuing the objective

LOSS
    negative outcome accepted inside a declared envelope

DAMAGE
    materially relevant harm to a protected interest or Principal
```

A system that attempts to eliminate every loss may spend more resources on avoidance and repair than the value it protects.

This leads to marginal reasoning:

> **Continue mitigation or repair while the marginal value of further reduction/restoration exceeds its marginal cost, subject to rights, mandate, safety and non-externalization constraints.**

This is not an unrestricted cost-benefit rule.

Some boundaries remain hard. A cheap gain does not authorize violating another Principal's rights, exporting unaccepted losses, falsifying history, or bypassing an explicit prohibition.

---

## 8. Risk appetite, tolerance and budgets

A useful implementation may distinguish:

```text
Risk Appetite
    categories and amounts of uncertainty/exposure the Principal
    is willing to pursue or retain in service of objectives

Risk Tolerance
    operational bounds beyond which the current regime should
    stop, escalate, contain or change behavior

Loss / Error Budget
    bounded amount of observed failure/loss that may be consumed
    over a declared scope or period
```

These are not permissions by themselves.

```text
available risk budget
≠ obligation to spend it
≠ authority to impose it on another Principal
```

A budget is useful because it turns the false target:

```text
failure = 0
```

into the more realistic target:

```text
failure/loss remains inside an explicitly governed envelope
while useful activity continues
```

---

## 9. Measured Risk loop

A candidate generic loop is:

```text
1. OBJECTIVE
   identify the value / learning / optionality sought

2. UNCERTAINTY
   identify material downside and unknowns

3. EXPOSURE
   bound what can be affected and by how much

4. RECOVERY
   inspect Reversibility Envelope and recovery paths

5. RESPONSIBILITY
   identify who receives gains and who bears losses

6. MANDATE
   verify authority, rights, budgets and hard constraints

7. COMMIT
   choose a measured-risk envelope and act

8. OBSERVE
   let Reality answer; measure actual Exposure/loss where possible

9. ADAPT
   continue, stop, retry, compensate, repair, enter damage control,
   or escalate as evidence changes

10. ASSIMILATE
    preserve learning, material residue and responsibility
```

The loop is dynamic. Risk measured before an Act and risk observed after it are different objects.

---

## 10. Stop-loss and damage-control regimes

Measured Risk requires explicit recognition that a valid experiment can become invalid while running.

A risk envelope should therefore support triggers such as:

```text
actual Exposure exceeds authorized Exposure
loss rate exceeds budget
unknown propagation appears
third-party impact appears
recovery path becomes unavailable
option loss accelerates unexpectedly
human attention demand exceeds capacity
critical invariant is threatened
```

Then:

```text
normal regime
→ stop / pause / isolate
→ damage control if necessary
→ stabilize
→ reassess
→ repair / compensate / accept residue
→ return to ordinary governance
```

Measured Risk without stop conditions is merely optimistic storytelling.

---

## 11. Fractal and scalable governance

At high event rates it is impossible to obtain a human judgment for every micro-risk.

Measured Risk should therefore compose fractally:

```text
local micro-effects
    governed by local bounds and invariants

Packet / task
    governed by packet Exposure and budgets

external Effect boundary
    stronger authority and recovery checks

Pivot / dispositive Act
    strongest ex-ante scrutiny

aggregate system
    monitor loss rates, tail events, invariant violations and drift
```

This allows most low-materiality Acts to proceed under standing mandate while preserving scarce human attention for:

```text
unexpected Exposure
hard-to-repair consequences
third-party loss
rights conflicts
Pivots
invariant violations
high OptionLoss
exceptional damage-control authority
```

Human Attention Budget is therefore part of risk architecture, not merely interface design.

### Ordinary and extraordinary management acts (Principal clarification, 2026-12-22)

Measured Risk informs the design of the mandate's ordinary operating envelope and the conditions under which an act requires explicit commissioning. Ordinary management uses that already authorized envelope, with proportionate observation, accounting and recovery; extraordinary management requires the specific commission when the effective mandate expressly imposes that condition. An act outside the permissible envelope is not made lawful by a favorable risk judgment or a commission alone. Assess the actual consequences, uncertainty, cumulative Exposure and recovery, rather than the tool name, privilege level or size of the task. Reassess when Reality changes. The cost of repetitive approval, delay and lost human attention belongs in the risk assessment itself.

The existing [A/B/C control projection](../docs/cop-proportionate-risk-implementation.md#7-novembre-2026--jugement-continu-projection-discrète) illustrates increasing scrutiny; it is not an authority classification or an automatic mapping to commissioning. A is a candidate for ordinary mandated autonomy; B/C recommend stronger controls according to the situated assessment. The effective mandate determines the actual authorization and commissioning conditions; independent rights and provider controls remain binding. See the [canonical commissioning rule](../instructions/AGENTS.policy-authority.md#ordinary-and-extraordinary-management-acts--commissioning-only-when-required-principal-decision-2026-12-22).


---

## 11 bis. Minimum sufficient human contribution — prepared last mile

**Principle.** If an authorized human can perform a bounded operation easily while automating it would be costly, brittle or disproportionate, the agent SHOULD prepare everything feasible and delegate **only the irreducible gesture**. Optimize total lifecycle cost and Measured Risk, not automation percentage. Human attention is scarce: handing an unfinished problem to the Principal is not a successful delegation.

Compare implementation and maintenance cost, human time and attention, recurrence, mistakes, authority, privacy, recovery and third-party Exposure. A one-off manual gesture may outperform an elaborate integration; repeated rituals may justify automation. Do not invent numerical precision.

**Prepared human action contract:**

1. **Prepare:** gather and validate sources, finished artifacts, exact destinations, ordered instructions and inventories with sizes/checksums. Required missing material is an explicit blocker, never silently omitted.
2. **Handoff:** specify the smallest human action, required files and values, expected observable result and evidence to retain. Do not ask the human to reconstruct sources, resolve inconsistencies or debug the package.
3. **Act:** the human performs the action where interface access, competence, specific authority or judgment provides a real comparative advantage. Handoff alone never authorizes third-party communications, disclosures or institutional filings.
4. **Resume:** inspect actual receipts and reconcile against the build manifest. Keep `PREPARED`, `HANDED_OFF`, `PERFORMED`, `RECEIPT_VERIFIED`, and `ACCEPTED` distinct. An instruction sheet is not evidence that the action occurred.

This is human-in-the-loop **by comparative advantage**, not by default. Prefer autonomous work when simpler and authorized; prefer a prepared human last mile when automation costs more. Follow Minimum Sufficient Locality.

**Reality Test (2026-11-01):** Ubikia prepares a consistent email draft and attachment inventory, a large-file transfer folder containing the election-video evidence, and a shared verification manifest. The Principal may manually send and upload; an agent may verify returned receipts. `build` ≠ `deliver` ≠ `received` ≠ `examined`. No transmission is authorized by this example.

---

## 12. Relationship to Open-Possible and Boosters

The Open-Possible discipline currently prefers small, bounded, reversible Reality Tests.

Measured Risk refines the wording:

> **Prefer the smallest bounded Reality Test that has sufficient discriminating power, expected value, and recovery capacity.**

Reversibility remains desirable, but it is one contributor among several.

A less reversible experiment may sometimes be better when its Exposure is lower, its information value is much higher, or its repair path is clearer.

A highly reversible experiment may still be poor when it exposes many people, creates misleading public signals, or consumes scarce attention without learning anything.

### 12.1 Relationship to Operational Stance

Measured Risk and [`Operational Stance`](operational_stance.md) answer different questions and must not be collapsed.

```text
Measured Risk
  What value or learning is sought?
  What uncertainty, Exposure, recovery structure, OptionLoss,
  responsibility, Mandate and budgets govern the Act?

Operational Stance
  Given that situated envelope, how should the agent now
  search, verify, deliberate, select procedures and commit?
```

Measured Risk is therefore an important **input** to situated mode resolution, not a Stance itself. A change in risk conditions may legitimately trigger a different Stance; conversely, Stance-driven search may reveal new evidence that changes the Measured Risk assessment.

The relationship is recursive:

```text
Measured Risk / situation
        ↓
Operational Stance
        ↓
search / verify / deliberate / act
        ↓
Reality
        ↓
new evidence / Exposure / OptionLoss
        ↓
Measured Risk update
        ↓
possible Stance re-resolution
```

Two invariants follow:

> **Operational Stance must not become a second risk model.**

> **A more opportunity-seeking or decisive Stance never creates authority or enlarges the accepted risk envelope.**

The experimental `mode_projection` representation is not yet a stable Measured Risk schema dependency; promotion remains frozen until the Agent John A/B Reality Test.

### 12.2 Relationship to bounded antifragility

Antifragility, in Taleb's terminology, is not the same property as robustness or resilience. For use in this Corpus, the distinction should remain operational:

```text
FRAGILE
    a relevant perturbation tends to reduce capability

ROBUST / RESILIENT
    a relevant perturbation is absorbed or recovered from
    without a necessary net increase in capability

ANTIFRAGILE
    a defined class of perturbations can produce a net increase
    in capability, optionality, knowledge, or correction capacity
```

The Corpus therefore uses the narrower expression **bounded antifragility**:

> **Bounded antifragility is the property of a system that, for a defined class of perturbations and under Exposure limited by Measured Risk, tends to emerge with more capability, optionality, knowledge, or correction capacity than before, without widening the authorized risk envelope or exporting unaccepted loss to another Principal.**

A generic mechanism is:

```text
bounded perturbation
→ trace
→ observation
→ correction / adaptation
→ reusable learning
→ changed working terrain
→ capability_after > capability_before
```

This property is always relative to a class of perturbations, a time horizon, an Exposure envelope, and identified affected Principals. A system may be antifragile to frequent small errors and catastrophically fragile to a rare large shock.

Measured Risk supplies the boundary that a loose use of antifragility often lacks. The objective is **not** to seek damage, manufacture conflict, or maximize stress. Catastrophic, poorly bounded, rights-violating, or hard-to-repair shocks remain reasons for stronger prevention. Nor may a system count itself as antifragile merely because it learns while transferring the losses of experimentation to people who did not accept them.

Several existing Corpus mechanisms already instantiate this pattern without requiring a separate governance layer: objections become first-class contributions; failed Reality Tests can produce reusable evidence; stigmergic correction leaves a prevention trace that changes the terrain for later humans and agents; version history preserves causality rather than pretending the error never happened.

Bounded antifragility is therefore an **emergent performance property of a governed learning loop**, not an independent permission to take risk.

---

## 13. Relationship to Optimistic Mainline Governance

Optimistic Mainline Governance already embodies much of Measured Risk:

```text
act in small increments
make the diff visible
retain trace
use optimistic locking
correct rather than pre-block everything
```

Its earlier reliance on `reversible` should be read more precisely as:

```text
bounded
inspectable
correctable / recoverable
low uncontrolled propagation
known responsibility boundary
```

A Git commit is historically irreversible in the sense that it happened, but it is commonly easy to supersede or counteract with another commit. The useful property is therefore not literal erasure of history but cheap semantic recovery with preserved causality.

---

## 14. Prior-art anchors

Measured Risk is not proposed as a new general theory of risk management.

Relevant established sources include:

### ISO 31000

ISO 31000:2018 defines risk around the **effect of uncertainty on objectives** and frames risk management around creating and protecting value rather than eliminating uncertainty.

- https://www.iso.org/news/ref2263.html
- https://committee.iso.org/sites/tc262/home/projects/published/iso-31000-2018-risk-management.html

### NIST enterprise risk management

NIST IR 8286 Rev. 1 and IR 8286A Rev. 1 explicitly use risk appetite, risk tolerance, risk registers, likelihood/impact analysis, prioritization, response and monitoring.

- https://csrc.nist.gov/pubs/ir/8286/r1/final
- https://csrc.nist.gov/pubs/ir/8286/a/r1/final

### Google Site Reliability Engineering

Google SRE error budgets deliberately accept a bounded amount of unreliability to balance reliability with innovation and release velocity.

- https://sre.google/sre-book/embracing-risk/
- https://sre.google/sre-book/service-best-practices/
- https://sre.google/workbook/error-budget-policy/

### ALARP / proportional mitigation

Safety engineering uses proportionality reasoning such as ALARP, under which risk-reduction measures are considered relative to their benefit and cost, with stronger bias toward reduction for higher risks. This is a domain-specific safety doctrine, not a universal substitution for rights or mandate.

- https://www.hse.gov.uk/managing/theory/alarpglance.htm

### Antifragility

Nassim Nicholas Taleb distinguishes antifragility from robustness: some systems can benefit from certain forms of disorder, volatility, error, or stress rather than merely withstand them. The present note adopts a deliberately narrower operational use: **bounded antifragility under Measured Risk**.

- Taleb, Nassim Nicholas. *Antifragile: Things That Gain from Disorder*. Random House, 2012.

These sources establish that **bounded and purposeful risk acceptance has substantial prior art**.

The research question here is how to integrate that posture with:

```text
Cognitive Packets
Mandates
Exposure
Reversibility Envelopes
OptionLoss
Loss Budgets
Repair Frontiers
Damage Control
Human Attention Budgets
Reality Tests
Reactive Corpus assimilation
Operational Stance
Bounded Antifragility
```

---

## 15. Anti-patterns

Measured Risk MUST NOT become:

```text
"positive expected value" used as invented authority
risk appetite used to override rights
losses externalized to another Principal without mandate
small average risk used to ignore catastrophic tails
fake numerical precision
risk budget treated as a quota that should be consumed
irreversible commitment disguised as experimentation
recovery assumed without verification
Damage Control used to perpetuate emergency authority
unknown risk silently classified as low risk
human attention treated as infinite
Operational Stance used to rewrite risk estimates or widen an authorized envelope
antifragility rhetoric used to seek harm, manufacture stress, or externalize losses
```

---

## 16. Working formulas

Compact doctrine:

> **Take risks for reasons, not by accident and not merely because they are small.**

> **Do not minimize risk; bound it, understand it, price recovery, observe it, and take enough of it to make worthwhile progress possible.**

> **The smallest useful experiment is not the one with the smallest risk; it is the one with the smallest sufficient risk.**

> **Risk may buy value and learning. Mandate decides what may be put at stake. Exposure bounds how much. Recovery determines what can be restored. Residue records what remains. Reality decides what actually happened.**

> **Antifragility is legitimate only when the gain is produced inside the governed envelope rather than by exporting the downside.**

---

## 17. Open questions

- Should Measured Risk be a general Corpus Pattern, an operational doctrine, or both?
- Which risk dimensions belong in COP Core versus governance profiles?
- Is `RiskEnvelope` useful as a first-class object, or would it duplicate Exposure + Mandate + recovery metadata?
- How should risk appetite inherit or attenuate across delegated Mandates?
- How should child packets consume or reserve shared Exposure / loss budgets?
- Which tail risks require hard ceilings rather than expected-value reasoning?
- How should aggregate risk be reconciled when individually negligible micro-effects accumulate?
- Can observed residue update future routing/risk appetite without allowing the system to silently rewrite the Principal's values?
- How should risk models adapt under damage-control mode while ensuring exceptional authority expires?
- Which Measured Risk changes should trigger Stance re-resolution, and which should remain below that threshold?
- For which classes of perturbation can a claimed antifragility gain be measured without hiding displaced or delayed harm?

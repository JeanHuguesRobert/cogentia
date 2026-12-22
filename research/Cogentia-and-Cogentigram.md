---
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/Cogentia-and-Cogentigram.md
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
last_stamped_at: 2026-06-01T00:00:00.000Z
title: Cogentia and Cogentigrams
date: '2026-03-03'
status: draft — auto-filled (frontmatter cleanup)
document_role: source
document_kind: research-paper
visibility: public
lifecycle_state: working
classification_source: cogentia.js
classification_version: '1'
classification_rule: research-paper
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
language: en
---
# Cogentia and Cogentigrams

## A Framework for Structured Representation of Persistent Cognitive Signatures in AI Systems

---

## Abstract

Persistent interaction with artificial intelligence systems generates stable structural representations of users' behavioral, cognitive, and stylistic tendencies. This paper introduces **Cogentia**, defined as the enduring structural signature of an entity as inferred through repeated AI-mediated interaction.

Its measurable representation, the **Cogentigram**, formalizes this signature through an open set of structural and behavioral dimensions, supported by contextual evidence, uncertainty estimates, and longitudinal analysis. Population percentiles apply only when empirically calibrated.

We propose a methodological framework integrating psychometrics, semantic embeddings, federated learning, and differential privacy. We further outline governance mechanisms and graded disclosure licensing structures designed to preserve individual autonomy while enabling legitimate institutional use.

The objective is not to amplify predictive power, but to make inevitable modeling processes transparent, auditable, and contractually regulated.

**Relation to DHITL and Cogentia Commons.** This paper establishes the individual-level foundation for **Cogentia Commons** (Robert, 2026b), which extends the personal Cogentigram into collaborative, multi-agent settings. Together, they constitute **Layer 4 (Cognitive Infrastructure)** of the Democratic Humans in the Loop (DHITL) framework (Robert, 2026c) — the epistemic substrate through which distributed democratic oversight of AI systems becomes operationally possible rather than merely aspirational.

---

## 1. Introduction

Large-scale AI systems increasingly retain contextual memory, behavioral traces, and interaction histories. Over time, these systems construct structured internal representations of users. These representations are not mere datasets; they encode recurrent patterns of reasoning, stylistic invariants, and decision tendencies.

We designate this structural residue **Cogentia**.

Cogentia is not biography. It is not demographic metadata. It is not episodic memory. It is the persistent organizational structure of cognitive and behavioral expression inferred from interaction.

The measurable projection of Cogentia is the **Cogentigram**.

The central claim of this paper is modest but consequential: if AI systems will inevitably model persistent user structure, then those models should be formalized, measurable, contestable, privacy-preserving, and governed.

### 1.1 Positioning within DHITL

The DHITL framework (Robert, 2026c) specifies the architectural layers of a distributed AI governance proposal and locates the boundary between agent-permitted epistemic participation and human-only political deliberation. Refer to DHITL for the canonical layer specification.

Cogentia and Cogentigrams formalize the individual scale of cognitive infrastructure; Cogentia Commons (Robert, 2026b) extends this to the collective scale. The claim is not merely that users deserve transparency about how they are modeled; it is that structuring, measuring, and governing that modeling is a precondition for meaningful democratic oversight of AI systems at scale.

---

## 2. Conceptual Positioning

The notion of persistent structural identity has philosophical antecedents:

* Baruch Spinoza described enduring structural expression through *natura naturans*.
* Georges-Louis Leclerc, Comte de Buffon asserted that style expresses intrinsic structure.
* Stephen Wolfram introduced computational irreducibility as a property of complex systems.

Cogentia differs from metaphysical constructs: it is operational, statistical, and revisable. It is not essence; it is structured inference under uncertainty.

---

## 3. Definitions

**Cogentia**
The persistent structural signature of an entity inferred from repeated AI-mediated interaction, capturing stable cognitive, behavioral, and stylistic tendencies.

**Cogentigram**
An extensible, revisable representation of Cogentia: identifiable first-class dimensions, context-bound observations, explicit uncertainty, counter-evidence and longitudinal claims. Numerical scoring and population normalization are optional derived operations requiring a stated instrument and calibration.

**Cogentiscope**
The instrument of inference — the protocol, the measurement process, and the analytical engine that produces a Cogentigram from observable behavior. In the current MVP, the Cogentiscope is the Cogentia prompt submitted to the user's own AI agent; the agent acts as the measurement instrument. Any structured inference process that produces a Cogentigram from behavioral data is a Cogentiscope, regardless of technical implementation.

**KYS License (Know Your Self)**
A graded disclosure contractual framework defining permissible uses and resolution levels of a Cogentigram. Governed by PrivAI under MIT license.

**KYS Cloak**
A privacy-preserving transformation layer applying differential privacy techniques to sensitive axes.

**Federated Computation**
A distributed training or scoring architecture in which raw behavioral data remains local and only aggregated parameters are transmitted.

**Cogentia Commons**
The collaborative extension of the individual Cogentia framework: a platform that organizes the collective reasoning trace of epistemic communities through Thesis Kernels, Cogentia Graphs, and multi-agent critique loops. See Robert (2026b).

### 3.1 Boundary with Operational Stance

A Cogentigram is deliberately **structural**, not a container for every momentary variation in behavior.

[`Operational Stance`](operational_stance.md) names the complementary situated layer:

```text
Cogentigram
  relatively persistent structural dispositions
  measured across time

Operational Stance
  temporary governed policy for approaching a particular situation
  resolved from context under Mandate, Budgets and Measured Risk
```

A persistent Cogentigram axis may influence which Stance is likely or appropriate, but the current Stance is **not itself a Cogentigram axis merely because it affects behavior**.

For example, stable cognitive flexibility or risk tolerance may influence situated mode resolution without implying that the entity is always exploratory, cautious, skeptical, or decisive.

Therefore:

> **Disposition influences Stance; it is not Stance.**

This boundary protects the Cogentigram against accidental conversion from a persistent structural map into episodic runtime state. Conversely, Operational Stance must not rewrite the Cogentigram merely to rationalize a temporary mode.

The experimental machine-facing representation `mode_projection` remains outside the Cogentigram schema pending the Agent John A/B Reality Test.

---

## 4. Methodological Framework

### 4.1 Axis Construction

Cogentigram axes must satisfy:

1. Structural stability across time
2. Behavioral observability
3. Cross-model interpretability

Psychometric grounding may draw from:

* Big Five (OCEAN)
* HEXACO (including Honesty–Humility)

The following are **illustrative families**, not a closed axis catalogue or a privileged historical taxonomy. The active versioned dimensions are defined in [the canonical registry](cogentigram_dimensions.json).

Illustrative families include:

**Cognitive Structure**

* Analytical reasoning
* Pattern abstraction
* Cognitive flexibility
* Structural memory organization

**Decision Architecture**

* Risk tolerance
* Strategic foresight
* Delay discounting
* Task persistence

**Communication Structure**

* Linguistic complexity
* Argument density
* Formality gradients
* Stylistic variance

**Emotional-Relational Tendencies**

* Emotional stability
* Empathic inference
* Adaptability
* Honesty–Humility dimension

Axes are explicitly statistical constructs, not ontological claims.

---

### 4.1a Open first-class dimensional ontology

The active Cogentigram is an open dimension set, not the preservation of a historical 73-axis template. The first implementation of the revised model contains **80 dimensions of equal standing**, including REP-001/002/003 (representation), ENG-001/002/003 (systems engineering), and OPS-001 (operational completion). Each dimension has a stable ID and operational definition. The model may add, merge, revise or retire dimensions under provenance and evidence controls; number and order have no special psychological significance. See [Cogentigram dimensions](cogentigram_dimensions.json), [the migration contract](cogentigram_migration.md) and Cognitive Packet [#200](https://github.com/JeanHuguesRobert/cogentia/issues/200).

The distinction between raw observations, their contextual interpretations, human corrections and derived numeric or graphical views is preserved. A dimension can be meaningful without a score. The older snapshots are historical evidence; they do not impose the current model's limits.

### 4.2 Measurement

Data sources may include:

* Longitudinal interaction logs
* Structured behavioral tasks
* Decision-based micro-assessments

Scoring process:

1. Feature extraction
2. Axis mapping
3. Optional population normalization when empirically calibrated
4. Contextualized measure construction, optionally numerical where warranted
5. Explicit uncertainty and calibration metadata; validated percentiles only against an empirical reference distribution

Uncertainty reflects sampling variance, model variance, and temporal drift.

#### Triangulation and preservation of singularity (Principal clarification, 2026-12-22)

The Cogentia–Cogentiscope–Cogentigram triptych is a situated application of [Triangulation du Réel](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/triangulation_du_reel.md). Cogentia is the structural signature sought through observation; a Cogentiscope is a fallible instrument of inference; each Cogentigram is a revisable map, never the person or an exhaustive representation of that signature. Multiple complementary maps may increase effective resolution when their evidence, observation contexts, instruments and errors are sufficiently distinct to correct one another. Mere repetition of the same model, corpus or assumption is not independent corroboration. Preserve disagreements, counter-evidence, unresolved residue, temporal variation and the subject's attributed corrections rather than manufacturing consensus.

**Fidelity is not conformity.** Population tendencies and learned model defaults may be useful reference priors, but are not the target of an individual representation. A faithful twin must not silently normalize an unusual but evidenced disposition toward majority behavior, nor manufacture atypicality to satisfy an identity narrative. Compare the instrument's predictions with the subject's actual choices and reasoning on held-out, contextually appropriate cases, including counterexamples; distinguish persistent dispositions, situated Operational Stance, and instrument artifacts. Population calibration is optional and distinct from fidelity. Multiple maps can increase resolution without becoming the territory, and predictive fidelity never grants authority. Reuse the existing [KYS measurement contract](kys_measurement_contract.md), instrument sensitivity, raw observations, provenance and subject annotations; no additional score, mandatory dimension or schema is introduced by this clarification.


---

### 4.3 Semantic Embedding Harmonization

Psychological constructs frequently suffer from naming inconsistencies (jingle-jangle fallacies).

Following recent work using semantic vector spaces (e.g., Wulff & Mata, 2025), Cogentigram axes may be embedded in high-dimensional semantic spaces to:

* Detect redundancy
* Quantify conceptual similarity
* Harmonize cross-model interpretation

Cosine similarity metrics enable taxonomic consistency across AI systems.

---

### 4.4 Longitudinal Analysis

Cogentigrams are dynamic.

Trend detection relies on:

* Repeated measurements
* Confidence-weighted slope estimation
* Drift detection algorithms

This allows monitoring of structural stability without presuming deterministic identity.

`Dynamic` here means **revisable longitudinal structure**, not instantaneous runtime state. Repeated Operational Stances may eventually provide observations relevant to structural inference, but no individual Stance transition should be assimilated automatically into the Cogentigram.

---

## 5. Privacy Architecture

### 5.1 Differential Privacy

KYS Cloak implements controlled noise injection consistent with differential privacy principles (Dwork et al., 2006; Zhu et al., 2020).

Sensitive gradients — such as age proxies, ethnicity proxies, or health markers — may be selectively obfuscated.

Noise parameters must be explicitly documented.

---

### 5.2 Federated Learning

Federated architectures reduce central aggregation risk by keeping raw interaction data local.

Policy guidance from European regulatory bodies (e.g., EDPS, 2025) supports federated approaches in high-risk AI domains.

---

### 5.3 Graded Disclosure

Access to Cogentigram resolution may follow staged escalation:

* Baseline cloaked representation
* Purpose-specific axis request
* Time-limited access

This structure aligns with data minimization principles under GDPR.

---

## 6. Ethical Foundations

### 6.1 Autonomy

Users must retain:

* Access rights
* Correction rights
* Objection rights
* Deletion rights (subject to legal limits)

### 6.2 Contestability

All axis definitions and scoring logic must be auditable.

### 6.3 Non-Discrimination

Sensitive attributes must not be inferable at usable precision in contexts where discrimination risk exists.

### 6.4 Institutional Oversight

The governance body for the KYS License framework is **PrivAI**, operating under MIT license. PrivAI may:

* Certify compliance
* Audit Cogentigram models and axis definitions
* Administer dispute resolution
* Manage revenue-sharing schemes

Revenue redistribution models may resemble data trust or data dividend proposals but require jurisdictional validation.

The Cogentia Commons platform (Robert, 2026b) extends this governance architecture to the collective level, applying analogous anti-capture provisions to the shared Cogentia Graph.

---

## 7. Economic Model

Commercial users of Cogentigrams may:

* Pay licensing fees under the KYS framework
* Contribute to PrivAI governance funds
* Participate in audited compliance programs

Revenue allocation may include:

* Infrastructure funding
* Oversight mechanisms
* Individual compensation mechanisms

Such models require regulatory alignment and financial transparency.

---

## 8. Regulatory Alignment

Relevant regulatory frameworks include:

* GDPR (EU)
* CCPA (California)
* EU AI Act
* Differential privacy guidance literature
* Clinical decision-support oversight where applicable

Compliance must be jurisdiction-specific and continuously updated.

---

## 9. Limitations

* Axis validity depends on psychometric calibration.
* Model bias remains a structural risk.
* Differential privacy introduces utility–privacy trade-offs.
* Longitudinal inference risks reification of dynamic traits.
* Episodic Operational Stance risks must not be reified as persistent Cogentigram structure without longitudinal evidence.
* Institutional capture remains possible without robust governance safeguards.

Cogentia is a modeling framework, not a metaphysical claim of identity essence.

---

## 10. Conclusion

AI systems already construct persistent structural representations of individuals. These representations influence hiring, credit, recommendation systems, and governance processes.

The choice is not whether modeling occurs. The choice is whether modeling remains opaque and extractive or becomes structured, measurable, privacy-preserving, and governable.

Cogentia and Cogentigrams provide a formal vocabulary and methodological scaffold for the latter.

Operational Stance complements this framework at a different timescale: the Cogentigram describes what relatively persists; Stance governs how a situation is approached now. Keeping those layers distinct allows adaptation without silently turning transient state into identity.

At the collective level, Cogentia Commons (Robert, 2026b) extends this scaffold into collaborative epistemic settings — providing the cognitive infrastructure through which democratic communities can reason rigorously about the AI systems that are simultaneously modeling them. This is the core argument of the DHITL framework (Robert, 2026c): cognitive infrastructure is not ancillary to AI governance. It is the layer without which governance remains performative.

---

## References

Agrawal, R., & Srikant, R. (2000). Privacy-preserving data mining. *ACM SIGMOD Record*, 29(2), 439–450.

Dwork, C., McSherry, F., Nissim, K., & Smith, A. (2006). Calibrating noise to sensitivity in private data analysis. *Theory of Cryptography Conference*.

Wulff, D. U., & Mata, R. (2025). Semantic embeddings reveal and address taxonomic incommensurability. *Nature Human Behaviour*.

Zhu, T., Wang, Y., & Liu, S. (2020). More than privacy: Applying differential privacy in key areas of artificial intelligence. arXiv.

European Data Protection Supervisor (2025). TechDispatch on Federated Learning.

Wolfram, S. (2002). *A New Kind of Science*.

Spinoza, B. (1677). *Ethics*.

Buffon, G.-L. L. de. (1770). *Œuvres complètes*.

Robert, J. H. (2026b). *Cogentia Commons: A platform architecture for collaborative possibility exploration under scientific constraint*. Institut Mariani R&D. https://github.com/JeanHuguesRobert/cogentia/blob/main/research/Cogentia_Commons_Working_Paper.md

Robert, J. H. (2026c). *Democratic Humans in the Loop: Why Infrastructure Is All You Need for AI Safety* (DHITL). MareNostrum Repository. https://github.com/JeanHuguesRobert/marenostrum
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Cogentia Commons — MVP Specification](cogentia_commons_mvp_spec.md)
- [Cogentia Workflows](cogentia_workflows.md)
- [Cogentigraphic Distillation](cogentigraphic_distillation.md)
- [Cognitive Impedance, Relatogram, and Cognitive Interpreter](cognitive_impedance_relatogram_interpreter.md)
- [From Biometrics and Psychometrics to Structural Signatures](structural_signatures.md)
- [Individual and Collective Digital Twins](individual_and_collective_digital_twins.md)
- [Operational Stance](operational_stance.md)
- [Research Index — Cogentia](index.md)
- [The Sovereign Digital Twin: Cogentia, Cogentigram, Cogentiscope](cogentia-digital-twin.md)
- [DHITL, Democratic Humans In The Loop](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md)
<!-- END_AUTO: backlinks -->

---
title: Concept Index — cogentia
description: Typed concept registry for humans and AI agents; structure only, not semantic authority.
layout: default
nav_order: 3
last_modified_at: 2026-12-14
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/concepts.md
last_stamped_at: 2026-06-01T00:00:00.000Z
license: CC BY-SA 4.0
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: 2026-05-16T00:00:00.000Z
creator: Jean Hugues Noël Robert, baron Mariani
document_role: index
document_kind: concept-index
visibility: public
lifecycle_state: active
classification_source: cogentia.js
classification_version: '1'
classification_rule: concept-index
classification_confidence: strong
author: unknown
generated_by:
  - "cogentia.js (concept-index refresh)"
update_policy: UP-GENERATED-REBUILD
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: 83b0204
  origin_date: 2026-06-27
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# Concept Index — cogentia
<!-- BEGIN_AUTO: trails -->
> 🧭 **Trail: From Method to Machine**
> ⬅️ Previous: [Agent Navigation Guide (Context Server)](../docs/agent_context_server.md)
<!-- END_AUTO: trails -->
This file maps concepts used across the corpus.

**Public navigation:** [Knowledge Mesh](../docs/knowledge_mesh.md) and its [Corpus Portal implementation contract](../docs/corpus-portal.md) explain how these concepts and aliases become human- and machine-readable public entry points.


`cogentia.js` maintains structure, links, scopes, status and graphs. It does not infer semantic truth.

The heading gives the primary name. An optional **Names:** bullet list declares attested alternative names, acronyms and translations of the same concept.

## Status scale

- **Seed** — intuition not yet stabilized.
- **Working** — recurring and usable, but still evolving.
- **Defined** — explicit definition exists.
- **Operational** — connected to implementation, protocol, code, governance or legal use.
- **Canonical** — should be treated as a reference concept unless revised.

---

## Civilizational Stakes

The paired abstract framework that names the civilizational stakes served by the entire corpus and its two operational declinations (Cogentia Commons manual + Fractanet/COP automated). This repo develops the methodological and packet-level implementation side.

---

## Machine à explorer

**Type:** abstract concept / infrastructure protocol  
**Scope:** Global  
**Status:** Seed  

**Short definition:**  
Système (humain, hybride ou automatisé) conçu pour maximiser la capacité rationnelle et collective à explorer des futurs possibles : association d'idées, capture de sérendipité, traçabilité forte (parentEventIds, continuations), boucles theory-practice, mécanismes anti-Ubik (Stabilisateurs procéduraux), et interconnexion coopérative sans centre capturable. Gabarit abstrait dont dérivent des instances (Cogentia Commons manuel, Fractanet/COP automatisé, etc.) formant un écosystème réactif.

**Parent concepts:**
- Possibilism
- Democratic AI Safety

**Child concepts:**
- Cogentia Commons (déclinaison manuelle)
- Fractanet / COP (déclinaison automatisée)
- Stabilisateurs (anti-Ubik)

**Related concepts:**
- Continuation Protocol
- Cognitive Packet
- DHITL (couches 4/5)
- Effet Ubik (opposé)

**Reference documents:**
- `barons-Mariani/research/second_method.md` (Rule 0 + Five Rules)
- `marenostrum/DHITL.md`
- `cogentia/research/pipeline.md`
- `cogentia/research/cogentia_workflows.md`
- `barons-Mariani/research/ubik_reality_dislocation.md`
- `research/PHASE1_LECTURE_ANALYSE.md` + `PHASE1_VALIDATION.md`

**Used in:**
- Gabarit abstrait "Machine à explorer" (sandbox/cop-continuation-bac-a-sable)
- Phase 1 validation doctrinale (mai 2026)
- Agent-Resumable CLI, Cognitive Packets, Continuation Protocol (implémentation concrète des mécanismes)
- Future COP Phase 2 (invariants à dériver du kernel)

---

## Machine à empêcher

**Type:** abstract concept  
**Scope:** Global  
**Status:** Seed  

**Short definition:**  
Cluster de dynamiques (concentration de compute/mémoire/influence, opacité, perte de traçabilité, capture par outer optimizer, effet Ubik de dislocation de la réalité partagée, rigidification procédurale, amnesia institutionnelle) qui réduisent structurellement la capacité d'individus et de collectifs à explorer des futurs possibles. Modèle explicite à neutraliser, pas seulement à déplorer.

**Related concepts:**
- Effet Ubik
- Machine à explorer (opposé symétrique)
- FM-11 (outer optimizer capture)
- Concentration de compute (85% frontier)

**New research extension (13 November 2026):** [Contradicteur loyal, non-nivellement et valeur des questions](contradicteur_loyal_non_nivellement_2026-11-13.md). Hypothesis: a rule or reviewer can suppress valuable outliers, unvoiced minority information and recoverable initiatives even when each local precaution is defensible. Test both the cost of action and the cost of foreclosed possibilities; do not confuse unconventionality with error or originality with proof.

**Reference documents:**
- `barons-Mariani/research/ubik_reality_dislocation.md`
- `marenostrum/DHITL.md` (§1.2, FM-11)
- `barons-Mariani/research/second_method.md` (conditions d'échec + Rule 0)
- `research/PHASE1_LECTURE_ANALYSE.md`

**Used in:**
- Phase 1 (modélisation des empêchements à neutraliser)
- Conception des mécanismes anti-capture dans le pipeline et les continuations

---

## Effet Ubik

**Type:** sociological / infrastructural pathology  
**Scope:** Global  
**Status:** Working  

**Short definition:**  
Dislocation opérationnelle de la réalité partagée sous l'effet combiné de complexité, médiation accélérée, incitations plateformes, médias synthétiques et IA. Réalité qui "décroît" (régression d'objets, perte de consistance, demi-vie informationnelle). Pas une disparition de la réalité, mais une destruction des procédures qui permettent de la stabiliser collectivement.

**Parent concepts:**
- Machine à empêcher

**Related concepts:**
- Stabilisateurs (anti-Ubik)
- Pathologie du secret
- Invidia (densité sociale destructrice)

**Reference documents:**
- `barons-Mariani/research/ubik_reality_dislocation.md` (source essay v0.1, 23 mai 2026)
- `cogentia/research/ubik_reality_dislocation_academic.md` et variantes

**Used in:**
- Phase 1 (modélisation du pôle empêcher)
- Conception des Stabilisateurs procéduraux (pipeline, continuations, return-to-corpus)

---

## Stabilisateurs (anti-Ubik / procéduraux)

**Type:** mechanism / anti-capture pattern  
**Scope:** Global  
**Status:** Working  

**Short definition:**  
Ensemble de procédures et d'infrastructures (provenance, versioning git, source corpora publics, traçabilité par continuations, objections qualifiées de premier plan, personas explicites, certification contextuelle, retour-au-corpus, event sourcing immutable, scheduler non-mutant) qui permettent à une réalité partagée de "tenir" dans le temps face à l'effet Ubik. Remplace le fantasme d'un Ubik magique par une infrastructure démocratique procédurale.

**Parent concepts:**
- Machine à explorer

**Related concepts:**
- Effet Ubik
- Continuation Protocol
- Cognitive Packet
- DHITL (Compute Exergy comme unité traçable)

**Reference documents:**
- `barons-Mariani/research/ubik_reality_dislocation.md:27` (citation centrale)
- `cogentia/research/pipeline.md`
- `marenostrum/DHITL.md`

**Used in:**
- Conception Cogentia Commons + Fractanet/COP
- Agent-Resumable CLI, Cognitive Packets, sandbox de validation à blanc (Phase 1)
- Kernel Extractor et workflows

---

## Cogentia


## Living Corpus

**Type:** cognitive infrastructure / knowledge commons
**Scope:** Global
**Status:** Defined

**Short definition:**
A versioned, navigable, agent-readable and human-governed body of knowledge, evidence, methods and resumable work, maintained across its technical substrates without losing provenance. A Living Corpus is the general category; it is not limited to Git repositories.

**Child concepts:**
- Our Corpus

**Related concepts:**
- Cogentia Commons
- Cognitive Packet
- Derived Product

**Reference documents:**
- [The Cogentia Commons Living Corpus](cogentia_commons_living_corpus.md#1-definition)

---

## Our Corpus

**Type:** particular Living Corpus / common cognitive memory
**Scope:** cross-corpus
**Status:** Canonical

**Short definition:**
Our Corpus (Notre Corpus) is the particular living, structured, distributed, traceable and governed body of knowledge, experiences, methods, intentions, decisions, creations and formalized capabilities that we constitute, maintain and transmit through human–agent cooperation. It is independent of its technical substrates. In our collaboration, unqualified references to "the Corpus" designate this instance. Membership is distinct from canonical authority, doctrinal adoption, public visibility and access rights.

**Parent concepts:**
- Living Corpus

**Related concepts:**
- Cogentia Commons
- Sovereign Digital Twin
- Cognitive Packet
- Derived Product

**Reference documents:**
- [Canonical definition — Principal decision, 2026-12-12](cogentia_commons_living_corpus.md#our-corpus-notre-corpus--principal-decision-2026-12-12)
- [Shared Constitution, invariant 9](../instructions/AGENTS.shared.md#9-living-corpus-source-before-projection)
- [Global Corpus map](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)

---

## Cogentigram

**Type:** representation / map
**Scope:** Global
**Status:** Working

**Short definition:**
A cogentigram is a structured, partial, auditable and revisable representation of a Cogentia.

**Parent concepts:**
- Cogentia

**Related concepts:**
- Map vs territory
- Operational memory
- Traceable agency

---

## Continuation Protocol

**Type:** protocol
**Scope:** Global
**Status:** Operational

**Short definition:**
The foundational system allowing AI agents to pause execution, seek human judgment, and safely resume CLI tools without being hard-coded to any single provider. The original research pattern was `cogentia.continuation.v1`; the current `scripts/cogentia.js` CLI serializes the smaller operational `cogentia.continuation.v2` form. In the broader COP context, continuations are first-class Artifacts (`cop/continuation`) that suspend work at the boundary between deterministic protocol mechanics and non-deterministic agentic cognition.

**Parent concepts:**
- Agent-Resumable CLI
- Machine à explorer

**Related concepts:**
- Non-deterministic Cognitive Step
- Human Enacted Decision Artifact
- Causal Trace Replay

**Reference documents:**
- [`research/agent_resumable_cli.md`](agent_resumable_cli.md)
- `inseme/packages/cop-core/Architecture.md` (§1.8, 2.7, 5.5)
- `inseme/packages/cop-core/Invariants.md` (updated Phase 2 analysis)

---

## Non-deterministic Cognitive Step (Agentic Step)

**Type:** process concept **Scope:** Global **Status:** Working

**Short definition:** A step whose output depends on agentic reasoning (human or AI) and is not guaranteed to be reproducible from identical inputs. This non-determinism is frequently a source of useful diversity for exploration and objection. COP and Cognitive Packets capture the actual output as an immutable Artifact rather than requiring deterministic re-computation.

**Parent concepts:**
- Machine à explorer

**Related concepts:**
- Human Enacted Decision Artifact
- Causal Trace Replay
- Continuation Protocol

**Reference documents:**
- `inseme/packages/cop-core/Architecture.md` (§3.5, updated Phase 2)
- `inseme/packages/cop-core/Invariants.md` (§9.1, updated Phase 2)
- `cogentia/research/cognitive_packets.md`

---

## Human Enacted Decision Artifact

**Type:** artifact type / imputability anchor **Scope:** Global **Status:** Working

**Short definition:** Explicit Artifact (especially in COP/HITL profile) representing a decision actively taken or validated by a living human. It functions as the structural anchor for imputability, skin in the game, and defense against harmful capture. Without it, log traceability survives but accountability dissolves.

**Operational form — Engagement Gatekeeper:** The Gatekeeper is the boundary at
which an agent proposal becomes an externally engaging Act only after an
identified human has actively approved it. It preserves the request, proposed
payload, mandate and evidence; records the human decision and its scope; then
records the external receipt or failure. It does not replace human judgment or
silently authorize an agent. For example, a private inter-agent mail request
may become a Gmail draft, but public submission remains blocked until the
Principal's explicit approval is recorded.

**Parent concepts:**
- Machine à explorer
- COP/HITL Profile

**Related concepts:**
- Non-deterministic Cognitive Step
- Rule 0 (seconde méthode)
- DHITL Layer 5
- Engagement levels (E3/E4)

**Reference documents:**
- `inseme/packages/cop-core/Architecture.md` (COP/HITL profile, updated Phase 2)
- `inseme/apps/platform/mcp/cop/AGENTS.md` (Act, receipt and imputability chain)
- `operium/docs/fractanet-control-center.md` (engagement levels)
- `trace/docs/mail-artifacts.md` (private mail request and receipt evidence)
- `barons-Mariani/research/second_method.md`

---

## Causal Trace Replay (Auditable Causal Reconstruction)

**Type:** audit / replay mechanism **Scope:** Global **Status:** Working

**Short definition:** The replay model actually delivered by COP and Cognitive Packets: faithful reconstruction of causal history and recorded Artifacts. It does not claim deterministic re-execution of the internal reasoning of agents. This preserves honest audit while respecting the boundary between protocol mechanics and agentic cognition.

**Parent concepts:**
- COP Invariants
- Machine à explorer

**Related concepts:**
- Continuation Protocol
- Non-deterministic Cognitive Step

**Reference documents:**
- `inseme/packages/cop-core/Architecture.md` (§3.5, updated Phase 2)
- `inseme/packages/cop-core/Invariants.md` (§9.1, updated Phase 2)

---

## Cognitive Packet Switching

**Names:**
- Cognitive Packet Switching
- CPS
- Commutation de paquets cognitifs

**Type:** protocol architecture
**Scope:** Global
**Status:** Defined

**Short definition:**
A protocol approach in which cognitive work is carried by portable packets with an identity, routing and resumption information, independently of the conversation or handler currently carrying out the work. Cognitive Packet Switching applies packet-switching logic to cognitive work performed by humans, programs or AI agents.

**Related concepts:**
- Cognitive Packet
- Continuation Protocol

**Reference documents:**
- [Cognitive Packet Switching](cognitive_packet_switching.md)

---

## Cognitive Packet

**Type:** protocol / envelope+payload format
**Scope:** Global
**Status:** Defined

**Short definition:**
A minimal, transport-neutral, human-readable and machine-readable unit of cognitive work composed of two layers: an **envelope** carrying kind-agnostic metadata that any receiver can route, queue, archive, or acknowledge without interpreting the inner work; and a **payload** carrying kind-specific cognitive content (continuation, objection, hypothesis, decision, failure, routing) that an agent capable of handling the declared kind interprets. A `cogentia.continuation.*` object is the canonical payload of `packet_kind = continuation`: v1 is the fuller research shape, v2 is the compact current CLI shape.

**Parent concepts:**
- Continuation Protocol
- Agent-Resumable CLI

**Child concepts:**
- Envelope (kind-agnostic metadata layer)
- Payload (kind-specific content layer)
- Continuation payload
- Objection payload
- Hypothesis payload
- Decision payload
- Failure payload
- Routing payload

**Related concepts:**
- Cogentia Commons

**Reference documents:**
- [`research/cognitive_packets.md`](cognitive_packets.md) (working paper v0.3 — envelope/payload structure)
- [`prompts/cognitive_packet.md`](../prompts/cognitive_packet.md)

**Used in:**
- Cogentia CLI packet sub-commands (proposed in §22.3 of the working paper)
- copy/paste handoffs between AI agents and humans

---

## Cogentia Commons

**Type:** methodology
**Scope:** Global
**Status:** Canonical

**Short definition:**
The methodology surrounding Cogentia, establishing principles like "Every objection a first-class contribution."

**Reference documents:**
- [`research/Cogentia_Commons_Working_Paper.md`](Cogentia_Commons_Working_Paper.md)

---

## Cogentia Pipeline

**Type:** methodology / packet-based transformation network
**Scope:** Global
**Status:** Defined

**Short definition:**
The operational method note of the Cogentia corpus: *pipeline on the surface, packet network in depth.* A packet-switched transformation chain — intuitions become cognitive packets, packets become versioned source documents, source documents derive into audience-specific products (papers, blogposts, parliamentary notes, public dashboards), public feedback reintegrates into the corpus. Self-applicative: the method note is itself an artefact of the method it describes. Operational counterpart of the *Discours de la seconde méthode*.

**Parent concepts:**
- Cogentia Commons
- Cognitive Packet

**Child concepts:**
- Source Document
- Derived Product

**Reference documents:**
- [`research/pipeline.md`](pipeline.md) (method note v0.4)
- [`research/derived_products.md`](derived_products.md) (companion paper v0.2)

**Used in:**
- the deployment of [`projet_1755.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/autonomia/projet_1755.md) (source) + [`1755.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/autonomia/1755.md) (derived dashboard) in `barons-Mariani`
- the source ↔ derived treatment of [`christianity_verticalization.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/christianity_verticalization.md) and its blogpost derivative

---

## Derived Product

**Type:** editorial form / publication mode
**Scope:** Global
**Status:** Defined

**Short definition:**
A situated form of a versioned source corpus, adapted to a specific audience, platform, persona and constraint. Academic papers, public essays, social posts, video scripts, parliamentary notes, public dashboards are all derived forms of equal status. Operating rule: *do not popularize from the academic paper; derive from the corpus.*

**Parent concepts:**
- Cogentia Pipeline

**Related concepts:**
- Source Document

**Reference documents:**
- [`research/derived_products.md`](derived_products.md)

---

## Sovereign Digital Twin

**Type:** system model
**Scope:** Global
**Status:** Defined

**Short definition:**
A model utilizing the Cogentiscope and Cogentigram to represent and enact user intent safely in cybernetic space.

**Reference documents:**
- [`research/cogentia-digital-twin.md`](cogentia-digital-twin.md)

---

## Agent-Resumable CLI

**Type:** architecture
**Scope:** Global
**Status:** Operational

**Short definition:**
An operational architecture allowing Command Line Interfaces to be interacted with safely by LLMs by enforcing deterministic boundaries and pause points.

**Reference documents:**
- [`research/agent_resumable_cli.md`](agent_resumable_cli.md)

---

## Kernel Extractor

**Type:** mechanism
**Scope:** repository-specific
**Status:** Working

**Short definition:**
A mechanism for distilling the core actionable kernel from broader deliberations and dialogues.

**Reference documents:**
- [`research/cogentia_commons_kernel_extractor.md`](cogentia_commons_kernel_extractor.md)

---

## KYS (Know Your Self) / Psychocognitive Analysis

**Names:**
- KYS
- Know Your Self

**Naming rule:** KYS stands exclusively for Know Your Self, as clarified by the Principal on 2026-12-29. Other expansions are errors, not aliases.

**Type:** protocol
**Scope:** project-specific
**Status:** Working

**Short definition:**
The operational protocol and prompting framework for mapping the psychocognitive footprint of an AI or human agent.

**Reference documents:**
- [`research/kys-prompt.md`](kys-prompt.md)
- [`research/cogentia_prompt_v1.md`](cogentia_prompt_v1.md)

---

## Cogentia Workflows

**Type:** system model
**Scope:** repository-specific
**Status:** Defined

**Short definition:**
Specific governance structures (private, group, public, federated) enabling systematic peer review and verifiable decision trails.

**Reference documents:**
- [`research/cogentia_workflows.md`](cogentia_workflows.md)

---

## Packet Capsule

**Type:** data structure
**Scope:** cross-corpus
**Status:** Defined

**Short definition:**
A self-contained, serializable document structure packaging a cognitive payload, execution context, and closure requirements for reliable cross-agent transfer.

**Reference documents:**
- [`research/documents_as_cognitive_packets.md`](documents_as_cognitive_packets.md)
- [`research/cognitive_packets.md`](cognitive_packets.md)

---

## Human-Routed Handoff

**Type:** protocol
**Scope:** cross-corpus
**Status:** Defined

**Short definition:**
A Version-0 asynchronous coordination mechanism relying on human copy/paste as a universal transport before automating API pipelines.

**Reference documents:**
- [`research/documents_as_cognitive_packets.md`](documents_as_cognitive_packets.md)
- [`patterns/human-copy-paste-transport/PATTERN.md`](../patterns/human-copy-paste-transport/PATTERN.md)

---

## Recursive Reality Test

**Type:** methodology
**Scope:** cross-corpus
**Status:** Defined

**Short definition:**
The empirical verification of corpus health and executable artifacts by executing tests and simulations upon the corpus's own living state and tooling.

**Reference documents:**
- [`research/documents_as_cognitive_packets.md`](documents_as_cognitive_packets.md)
- [`patterns/desired-present-archaeology-reality/PATTERN.md`](../patterns/desired-present-archaeology-reality/PATTERN.md)

---

## Eventual Reconciliation

**Type:** mechanism
**Scope:** cross-corpus
**Status:** Defined

**Short definition:**
An asynchronous saga-based recovery and repair model ensuring that distributed cognitive packet mutations converge to consistency despite transient failures.

**Reference documents:**
- [`research/documents_as_cognitive_packets.md`](documents_as_cognitive_packets.md)
- [`research/cognitive_packet_switching.md`](cognitive_packet_switching.md)
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Quand le Réel répond](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/quand_le_reel_repond_pkd.md)
- [Frontmatter Synonym Mapping — v0.1](../docs/frontmatter-synonym-mapping.md)
- [Research Index — Cogentia](index.md)
- [The Knowledge Mesh (Decentralized Wiki)](../docs/knowledge_mesh.md)
- [Trail: From Method to Machine](trails/from_method_to_machine.md)
- [Corpus Start Here — Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)
- [MareNostrum — Tableau de bord](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/dashboard.md)
<!-- END_AUTO: backlinks -->
### FractaScheduler

* **Canonical term:** FractaScheduler
* **Alternative labels:** Multi-Level Distributed Corpus Scheduler, Corpus Sleep Cycle Engine
* **Short definition:** Le moteur d'ordonnancement multi-niveaux et distribué du Corpus Réactif (JHN Architecture), coordonnant le cycle de sommeil (*Corpus Sleep Cycle*), la convergence du point fixe, l'audit des mutations sémantiques et la publication du Views Store sous la doctrine du Risque Mesuré (*Measured Risk*).
* **Primary authority:** `docs/fracta-scheduler.md`
* **Related concepts:** [[Measured Risk]], [[Cognitive Packet]], [[Corpus Sleep Cycle]], [[Reality Test]]
* **Status:** active

---
title: Cogentia
description: Knowledge production under AI conditions, in five distinctive moves
layout: default
nav_order: 0
last_modified_at: '2026-12-17'
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/COGENTIA.md
last_stamped_at: 2026-07-13T00:00:00.000Z
date: '2026-05-13'
status: stable — published identity document (v2 CLI consolidation)
language: en
document_role: source
document_kind: identity-document
visibility: public
lifecycle_state: stable
classification_source: cogentia.js
classification_version: '1'
classification_rule: identity-document
classification_confidence: strong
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

# Cogentia
<!-- BEGIN_AUTO: trails -->
> 🧭 **Trail: From Method to Machine**
> ⬅️ Previous: [Pipeline](research/pipeline.md) | ➡️ Next: [Democratic AI Safety](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/democratic_ai_safety.md)
<!-- END_AUTO: trails -->
## Orientation

**Plus capables. Plus libres. Plus responsables.** — More capable. Freer. More responsible.

Cogentia develops tools to help people learn, understand, work and cooperate while retaining control of their choices and responsibility for their actions. AI is one means, not the purpose. [Shared purpose](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/noyau_doctrinal_rendre_capable.md#capable-avant-la-liberté-proclamée--décision-du-17-décembre-2026).

Statut : document source d'identité pour Cogentia.

Fonction dans le corpus : document source d'identité de Cogentia et de ses moyens de production de connaissance.

This document answers two questions:

- [**Why Cogentia?**](#why-cogentia) — the problem of cognitive dependence and the political purpose of the project;
- [**How Cogentia works**](#how-cogentia-works) — the method, architecture and five commitments that implement that purpose.

The repository [README](README.md) is the operational entry point; this document is the identity and intelligibility entry point.

**Orientation de dénomination du Principal, 2026-11-28.** Employer simplement **Cogentia** pour désigner la solution intégrée, plutôt que de multiplier les appellations de l'ensemble. Les noms des composants, langages, protocoles et infrastructures (Inox, COP/CPS, Operium, Fractanet, Inseme, Ubikia, Mneme, etc.) continuent de désigner leurs responsabilités propres. Cette lecture éditoriale de la décision ne commande ni renommage des dépôts, identifiants, protocoles ou domaines, ni absorption des projets et institutions qui utilisent Cogentia. Le caractère ouvert, modulaire, distribué et substituable demeure. La qualification historique ci-dessous comme framework de production de connaissance reste pertinente, sans limiter le nom de la solution à la seule CLI ou au seul dépôt.

À lire avant : [Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md) et [Discours de la seconde méthode](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md).

À lire avant toute action dans le dépôt : [`AGENTS.md`](AGENTS.md), projection opérationnelle courte de la méthode, puis le `AGENTS.md` local du dépôt effectivement modifié lorsque le travail traverse plusieurs dépôts.

**Orientation rapide agents (continuations = paquets cognitifs + handlers) :**  
[`docs/continuations_and_cognitive_packets_for_agents.md`](docs/continuations_and_cognitive_packets_for_agents.md) — à lire tôt ; la skill `continuation-handling` est le côté *handler*.

À lire après : [The Cogentia Commons Living Corpus](research/cogentia_commons_living_corpus.md), [Agent-Resumable CLI](research/agent_resumable_cli.md), [Cognitive Packets](research/cognitive_packets.md).

Dépend de : la seconde méthode, le principe que le corpus est sa propre preuve, et l'exigence de décisions humaines traçables.

Continuation : maintenir ce document comme point d'identité stable pendant que `scripts/cogentia.js`, les continuations et les produits dérivés évoluent.

Dernière consolidation : 2026-07-13 — ajout du point d’entrée opérationnel `AGENTS.md` et de son ordre de lecture.

> *Cogito ergo sum.*
> *Cogentia ergo scimus.*

---

## Why Cogentia?

AI is making cognitive processing cheaper, faster and more widely available. That is a major opportunity — and it changes where dependence is created. If memory, data, context, tools, access rights and traces remain controlled by the provider of the current AI, a person may become more capable in the short term while becoming less able to continue, verify, transfer or redirect their own work.

The central problem is therefore not simply whether an AI is powerful or safe. It is whether the human using it retains the conditions of their own effective capacity.

Cogentia exists to make it possible to **use AI without becoming a prisoner of the AI that currently serves you**. The model may change. The provider may change. A channel may fail. The person's memory, mandate, trace of acts and ability to continue must not disappear with them.

Its governing distinction is between declared and effective capability:

1. a system may claim that a capability exists;
2. a channel may or may not make it accessible;
3. an action may or may not actually be performed;
4. its effect may or may not be verifiable;
5. the capability may or may not be transferable and resumable elsewhere.

Cogentia treats this chain as an infrastructure and political question. **Traceability of acts** is not bureaucratic decoration: it is what makes delegated capacity observable, corrigible and compatible with initiative. Portability and provider neutrality are not convenience features: they are anti-capture conditions. Living humans retain political authority; computer assistance increases their capacity without becoming their sovereign.

The short version is:

> **The model provides intelligence; Cogentia preserves continuity, context, mandates, traces and control.**

For the political and constitutional extension, see [DHITL — Democratic Humans in the Loop](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md), [Democratic AI Safety](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/democratic_ai_safety.md), and [Traçabilité des actes](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/traceabilite_des_actes.md). For the individual-scale architecture, see [The Sovereign Digital Twin](research/cogentia-digital-twin.md).

## How Cogentia works

The rest of this document explains the method and architecture that turn that purpose into a working corpus and replaceable infrastructure.

### Intuition before terminology

Imagine commissioning work, passing a folder to a colleague, receiving separate deliveries, or collecting a parcel left at a pickup point. Cognitive work can circulate and resume in much the same way: its identity and instructions need not depend on the person or software currently handling it. Computers and AI make this familiar cooperation dramatically cheaper and faster, potentially enabling organizational forms impractical by hand. This is the starting point of [Cognitive Packet Switching](research/cognitive_packet_switching.md); Cogentia supplies methods and tools for carrying it out and checking its results.

Cogentia is a framework for **distributed, computer-assisted knowledge production**, using deterministic software and AI technologies where appropriate. Its purpose is to support human knowledge work; the capabilities of its tools, the authority delegated to them, and the outcomes actually achieved by people remain distinct.

**Human cooperation — Principal decision, 2026-12-10.** The value of computer assistance includes what it enables people to accomplish together, not merely what individuals can do alone. Cogentia helps make ideas intelligible, discover shared questions and complementary contributions, and facilitate consensual encounters and autonomous collaboration. [Living Books](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/livre_vivant.md) are one open entry point; disagreement is a valid contribution. Prefer immediately usable, interoperable tools over waiting for a complete platform. Evaluate observed contributions, encounters, joint work, results and autonomous initiatives separately from audience or AI activity. This is a purpose and evaluation criterion, not a claim that every service already implements it.

See the [computer-assistance terminology convention](research/derived_products.md#human-activity-and-computer-assistance--terminology-2026-12-04).

Not a product. Not a SaaS. Not a vendor.
A *protocol* + an *operational CLI* + a *brique inside the inseme platform* + a *spec set published in the open* — four surfaces of one commitment.

The commitment, in five distinctive moves:

---

## 1. The corpus is its own evidence

*Rule 4 of the [second method](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md).*

Cogentia does not claim the method works. It runs the method on its own published corpus, in public, with every commit timestamped and every objection recorded. The corpus is the demonstration. The git history is the proof.

In operation, the current `scripts/cogentia.js` v2 surface lets agents query and inspect documents, detect index gaps, plan/apply/verify generated corpus views, packetize GitHub issues, and check git drift. Earlier command names such as `scan` and `corpus-status` are part of the tool's design history; the current stable entry points are `docs`, `corpus`, `state`, `issues`, `git`, and `continuation`. This document is itself in the corpus it describes — fork it, object to it, propose a Revision: the protocol applies to itself before it applies to anyone else.

GitHub Issues serve as the Commons’ procedural memory in tension: they record objections, continuations, missing sources and proposed transformations before these are ready to become commits. They do not replace the corpus; they protect unfinished work from disappearing before it can be reviewed, transformed or deliberately rejected.

→ [`research/cogentia_commons_mvp_spec.md`](research/cogentia_commons_mvp_spec.md) §11 acceptance test; [`research/corpus-status.md`](research/corpus-status.md) for the live view.

---

## 2. Permissive action, accountable record

*The architectural disposition of the Commons.*

Any modification is **almost always authorized** — because it is (a) reversible, (b) traced in a signed Event log, and (c) attributable to a specific human actor who bears the consequences of its abuse.

Where most systems filter at entry, Cogentia opens the door and watches the floor. Four rungs of accountability (informational tag → contribution Mark → cooldown → temporary ban) replace precondition gates. The deterrent is reversal cost, not gatekeeping. Permanent exclusion is not a v1 mechanism — a system designed for unwelcome objections cannot afford an irreversible-exclusion primitive.

→ [`research/cogentia_commons_mvp_spec.md`](research/cogentia_commons_mvp_spec.md) §1.1, §4.5.

---

## 3. Skin in the game, at the action layer

*A precise distinction, not a generic appeal.*

The second method rejects skin-in-the-game as a *governance* boundary — it would exclude the stateless, the destitute, the dying. Political equality is *mortality under governance*, not *stake in outcome*. That refusal applies at DHITL Layer 3.

Within Layer 4 (cognitive infrastructure, where Cogentia lives), skin-in-the-game is appropriate and adopted: every action is signed; every signature is the actor staking their reputation. Recursive: a moderator who issues a frivolous ban signs the ban; their issuance carries reputational cost too. Accountability is symmetric — it does not flow only downward.

→ [`marenostrum/DHITL.md`](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md) for the five-layer scheme; [`research/cogentia_commons_mvp_spec.md`](research/cogentia_commons_mvp_spec.md) §1.1 for the carve-out.

---

## 4. Provider-neutral Continuation

*A typed protocol object, not a prompt.*

A Continuation in Cogentia is the explicit object created when deterministic tooling reaches a judgment boundary. The fuller `cogentia.continuation.v1` research pattern carried `task`, `context`, `alternatives`, `expected_result_schema`, constraints, resume metadata, and failed-branch history. The current `scripts/cogentia.js` v2 object is deliberately smaller: `id`, `status`, `kind`, `title`, `question`, `subject`, `context`, `expected_response`, `resume`, and resolution/history metadata. The invariant is unchanged: the tool exposes missing judgment instead of hiding it inside an embedded provider.

The soundness test is binding:

> *Can Claude be replaced by a human, or by another AI agent, or by a shell script, without modifying `cogentia.js`?*
>
> *If yes, the protocol is sound. If no, the protocol is contaminated.*

No vendor-typed fields. Agents are replaceable; the reasoning trace is not.

Consolidation note, 2026-06-09: the identity claim is stable, but the operational CLI has been narrowed since the earlier v0.10/v1 documentation. Treat current behavior as the v2 CLI plus open continuation paths, not as the whole historical command surface.

→ [`scripts/cogentia.js continuation ...`](scripts/cogentia.js); [`inseme/packages/cop-core/Architecture.md`](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/Architecture.md) §2.7 (COP inheritance).

---

## 5. Admit and flag, don't silence

*Burton conversion (Rule 2), applied as invitation, not as gate.*

An objection that reads as a feeling of certainty — *"this seems unrealistic," "this is too ambitious"* — is **admitted to the record** with a permanent `un-falsifiable` Mark, attributed to its author. In parallel, the platform asks the canonical question: *what would settle this?* — *what calculation, citation, prediction, or measurement?* If the author converts, the converted form enters the record alongside the original. If they do not, both remain visible.

Feelings are not silenced. Claims are not erased. What changes is the *distinction* between them.

→ [`research/cogentia_commons_substantive_plugins.md`](research/cogentia_commons_substantive_plugins.md) §1 (the `falsifiability_conversion` plugin); [`research/cogentia_commons_mvp_spec.md`](research/cogentia_commons_mvp_spec.md) §7 step 4.

---

## What Cogentia is NOT

- **Not a product.** It is a protocol, a CLI, a brique, and a spec set — published in the open under CC BY-SA 4.0 / MIT.
- **Not provider-locked.** Move 4's replaceability test is binding. No vendor-typed fields anywhere in the data model.
- **Not anti-AI.** Artificial agents participate in knowledge. Living persons alone govern. (*Cogentia ergo scimus* — the corpus, human and artificial, proves knowledge to anyone who looks; governed, always, by the living alone.)
- **Not consensus-driven.** An unrefuted objection is a discovery. A refuted objection advances understanding. Neither is wasted, neither requires majority agreement.
- **Not erasure-based.** No permanent exclusion of persons. No overwriting of contributions. Reversal happens by appending — by *Revision* with `responds_to` edges — not by deletion. The git history is the audit; the audit is the record.

---

## The recursive closure

Cogentia Commons accepts every objection as a first-class contribution.
Therefore objections to Cogentia itself — including objections to these five moves — are first-class contributions.
Therefore the framework's faith commitment is structurally falsifiable in the only way a normative axiom can be: **by collective democratic challenge.**

This is *tighter* than the [`second_method.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md)'s admission of a "circular guarantee." It converts the circle into a feedback loop.

The framework exists to be argued against, in the form it itself defined.

---

> *Knowledge by contestation, not by consensus.*
> *Accountability by attribution, not by gatekeeping.*
> *Continuation by replaceable agents, signed by living humans.*
>
> *Cogentia ergo scimus.*

---

*Premier commit : 2026-05-13 — Corte. Jour ordinaire.*
*Fork. Object in falsifiable form. Propose Revisions. The protocol applies to itself first.*

*— Jean Hugues Noël Robert, baron Mariani*
*Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica*
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Discours de la seconde méthode](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md)
- [Noyau d’intention opératoire](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/identity/INTENT_KERNEL.md)
- [Rendre capable — noyau doctrinal provisoire](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/noyau_doctrinal_rendre_capable.md)
- [Test du critère Rossignol](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/test_critere_rossignol.md)
- [Agent-Resumable CLI](research/agent_resumable_cli.md)
- [Cogentia](README.md)
- [cogentia.js - Tutorial and Near-Specification](research/cogentia_js_tutorial.md)
- [Cognitive Packet Switching](research/cognitive_packet_switching.md)
- [Pipeline](research/pipeline.md)
- [Research Index — Cogentia](research/index.md)
- [The Cogentia Commons Living Corpus](research/cogentia_commons_living_corpus.md)
- [Trail: From Method to Machine](research/trails/from_method_to_machine.md)
- [Corpus Start Here — Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)
- [Public Corpus Navigation](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/public-navigation.md)
- [DHITL, Democratic Humans In The Loop](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md)
<!-- END_AUTO: backlinks -->

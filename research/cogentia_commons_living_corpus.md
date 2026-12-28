---
title: The Cogentia Commons Living Corpus
subtitle: Expected behavior of a multi-repository, agent-readable, versioned corpus
description: 'First consolidation draft for the Living Corpus: the CLI substrate, navigation model, continuation model, source/derived distinction, exploration paths, and future Web interface of Cogentia Commons.'
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-06-09'
status: working-paper — first draft for stabilization
version: '0.2'
last_modified_at: '2026-12-13'
license: CC BY-SA 4.0
language: en
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cogentia_commons_living_corpus.md
document_role: source
generated_by:
  - OpenAI Codex — first drafting and consolidation from local corpus sources and user brief
human_arbitration_by: pending
related_documents:
  - COGENTIA.md
  - research/pipeline.md
  - research/derived_products.md
  - research/agent_resumable_cli.md
  - research/cognitive_packets.md
  - research/cognitive_packet_switching.md
  - research/cogentia_commons_method_packets.md
  - research/ideas_to_explore_as_issues.md
  - research/self_contained_documents.md
  - docs/agent_context_server.md
  - docs/knowledge_mesh.md
  - barons-Mariani/research/second_method.md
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
---

# The Cogentia Commons Living Corpus

## Orientation

Status: sovereign source document in working-paper form.

Function in the corpus: state the expected behavior of the Living Corpus, including source/derived distinction, multi-repository navigation, continuations, generated views, GitHub compatibility, and the future Web interface.

Read before: [Cogentia](../COGENTIA.md), [Discours de la seconde méthode](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md), and [Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md).

Read after: [Agent-Resumable CLI](agent_resumable_cli.md), [Derived Products](derived_products.md), [Cognitive Packets](cognitive_packets.md), and [The Knowledge Mesh](../docs/knowledge_mesh.md).

Depends on: the current `scripts/cogentia.js` CLI, the registry of tracked repositories, the continuation model, and Git as the public source of truth.

Continuation: refine this document into a sharper behavioral specification as the CLI and future Web surface stabilize.

Last consolidation: 2026-12-12 — explicit definition of Our Corpus (Notre Corpus), following the Principal's decision in conversation.

## Status

This document is a first consolidation draft.

Its purpose is to stabilize the expected behavior of the **Cogentia Commons Living Corpus**: the multi-repository Markdown/Git corpus, the current `cogentia.js` CLI that lets agents inspect and maintain it, the continuation mechanism used when judgment is required, and the future Web interface that can make the same workflow easier without replacing Git as the source of truth.

The term **Living Corpus** consolidates several earlier names and partial formulations:

- the **corpus as its own evidence**, from [Cogentia](../COGENTIA.md) and the [second method](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md);
- the **pipeline**, understood as a packet-switched transformation network rather than a linear production line, from [Pipeline](pipeline.md);
- the **reactive corpus**, where generated views and derived products re-react to source changes, from [Derived Products](derived_products.md);
- the **generative corpus**, where cognitive packets and method packets allow work to be resumed, from [Cogentia Commons — Method Packets](cogentia_commons_method_packets.md);
- the **knowledge mesh**, where Markdown links, indexes, backlinks, concepts, and trails make the corpus navigable by humans and agents, from [The Knowledge Mesh](../docs/knowledge_mesh.md).

The document is not yet a formal implementation specification. It is a source document whose job is to make the expected behavior explicit enough that `cogentia.js`, future agents, and a later Web interface can be judged against it.

## Object and Associated Documents

### Object of this document

The Living Corpus is not merely a folder of Markdown files. It is a versioned cognitive infrastructure with the following properties:

1. It is **multi-repository**: the corpus spans several GitHub repositories, each with its own role, branch, local policy, index, concepts, and generated status.
2. It is **source-first**: sovereign source documents carry the substance; derived products adapt the substance to a form, scene, audience, or platform.
3. It is **agent-readable**: an AI agent should be able to query structure before reading everything, discover what is source or derived, inspect links, detect index gaps, and find the next useful continuation.
4. It is **human-governed**: agents participate in knowledge, but living persons govern and arbitrate binding decisions.
5. It is **continuation-aware**: unfinished work is not hidden in conversation memory; it is materialized as a continuation, an issue, an open possibility, an objection, or a work-in-progress document.
6. It is **reactive but not opaque**: mechanical views may be regenerated automatically, while semantic or public-facing refreshes are delegated to agents or humans through explicit continuations.
7. It is **local-first and GitHub-compatible**: it must work on a local filesystem and also map naturally to GitHub URLs, issues, commits, branches, and pull requests.

The [Semantic Propagation Rule](semantic_propagation_rule.md) extends property 6: a material source change exposes its possible consequences across the Corpus, beyond the maintenance of declared derived products. Immediate reactive routing and deferred Sleep Cycle reconciliation are complementary; a semantic consequence may suspend for Judgment. The Carnets review is a bounded first slice, not a general propagation engine.

The current implementation surface is the CLI:

```bash
node scripts/cogentia.js help
```

A Web surface may follow. The Web surface should improve ergonomics; it should not become a second hidden source of truth.

### Associated documents

This document should be read with:

- [Cogentia](../COGENTIA.md) — identity document and five distinctive moves;
- [Discours de la seconde méthode](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md) — founding method and rules;
- [Pipeline](pipeline.md) — operational method for routing ideas through critique, source documents, derived products, and reintegration;
- [Derived Products](derived_products.md) — source/derived distinction and reactive corpus;
- [Agent-Resumable CLI](agent_resumable_cli.md) — continuation pattern for CLI tools;
- [Cognitive Packets](cognitive_packets.md) and [Cognitive Packet Switching](cognitive_packet_switching.md) — packet envelope/payload and routing layer;
- [Ideas to Explore as GitHub Issues](ideas_to_explore_as_issues.md) — issues as memory in tension;
- [Self-Contained Documents](self_contained_documents.md) — anti-circularity principle for documents inside an interconnected corpus;
- [Agent Navigation Guide](../docs/agent_context_server.md) — current operational meta-prompt for agents;
- [The Knowledge Mesh](../docs/knowledge_mesh.md) — navigation, concepts, backlinks, trails, and Web rendering.

## 1. Definition

A **Living Corpus** is a versioned, navigable, agent-readable, human-governed set of documents, links, generated views, continuations, issues, and derived products that can be inspected, resumed, criticized, reorganized, and republished without losing provenance.

Shorter:

> A Living Corpus is a versioned knowledge commons whose structure is alive enough to answer: what exists, what matters, what derives from what, what changed, what remains open, and who or what must judge next.

This definition has an important negative side.

A Living Corpus is not:

- a content dump;
- a CMS database with opaque state;
- a private model memory;
- a backlog where every thought becomes a task;
- an agent that decides doctrine by itself;
- a generated website detached from its sources.

The corpus is alive because its relationships, roles, continuations, and public surfaces are maintained. It is not alive because an AI model is continuously rewriting it.

### Our Corpus (Notre Corpus) — Principal decision, 2026-12-12

> **Our Corpus** is the living, structured, distributed, traceable and governed body of knowledge, experiences, methods, intentions, decisions, creations and formalized capabilities that we constitute, maintain and transmit through cooperation between humans and artificial agents. Independent of its technical substrates, it is a common memory, an instrument of collective cognition and a means of durably increasing our capacity to act.

In our collaboration, unqualified references to "the Corpus" or "Our Corpus" designate this particular Living Corpus, rather than the general class of Living Corpora or the `cogentia` repository alone.

Its membership includes source documents, archives, evidence, software, specifications, methods, Skills, Patterns, work-in-progress, issues and materially relevant comments, Cognitive Packets, decisions, Reality Tests, corrections, derived products and their relationships. Governed references to resources stored elsewhere can belong to it without duplicating those resources. Membership is not canonical authority, doctrinal adoption, public visibility or permission to access or disclose a resource; preserve provenance, epistemic status and effective access boundaries.

The Corpus is the durable cognitive substrate of cooperation, not an agent, an inference provider, a hosting service or a particular storage technology. Cogentia provides infrastructure for constituting and using Living Corpora; Git and GitHub are current implementation substrates; Living Books are situated editorial and interactive projections. Agents and infrastructure can change without losing the continuity of the Corpus. The Corpus may include knowledge of capabilities and their implementations without being identical to the running capabilities themselves.

The compact operational definition belongs in [AGENTS.shared.md, invariant 9](../instructions/AGENTS.shared.md#9-living-corpus-source-before-projection). See also [Cogentigraphic Distillation — Corpus Layer](cogentigraphic_distillation.md#63-corpus-layer) and [Cogentia Commons — The Generative Corpus](cogentia_commons_method_packets.md#6-the-generative-corpus).

### The Wiki Renaissance — programmable and confederated hypertext (Principal direction, 2026-12-13)

The Principal sees the possibility of a revival of the Wiki spirit beyond its successful but narrower use for documentation. The working expression **Confederated AI-Assisted Programmable Wiki** captures a convergence of his historical Wiki work, Inox and the present Cogentia/Fractanet architecture. The Wiki Renaissance is an invitation to cooperate with others pursuing malleable, programmable and distributed information environments, not a requirement to adopt our implementation.

**Historical continuity.** The [D2Lab historical reconstruction](d2lab_wikis_are_here_to_stay.md) records the founder's “Wikis are here to stay” ambition and the connection between Wiki use and distributed storage. SimpliWiki already explored executable WikiPages: the [AngularHello page, dated 2011-01-29](https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularHello) offers interactive data binding and explicitly invites the reader to run the page; [AngularApiExample1](https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularApiExample1) demonstrates code for reading and modifying WikiPages through the Wiki API. These preserved artifacts establish the historical design and examples, not current live execution.

Inox makes the longer ambition explicit. The [historical README, commit 309f050, 2023-01-25](https://github.com/JeanHuguesRobert/Inox/blob/309f050836034535aab28a332ee9612f973a01ca/README.md#why) states:

> The _grand plan_ is an AI driven distributed system, a computerized living organism that evolves according to the _law of evolution_.

Its Dialects section describes a generating machine holding a genotype and a generated target machine as phenotype, envisages AI-generated genotypes from very high-level specifications, and explains how verbs compiled in one dialect can be used in another. This is contemporary documentary evidence of the direction, not a retrospective attribution of today's complete architecture to the earlier implementation. Preserve the historical text.

**From text to executable hypertext.** A WikiPage may contain prose, structured data, reusable verbs, a domain-specific program or an interactive projection. It retains an addressable identity and hyperlinks throughout this continuum. A link may refer to a document, a program, a capability, a source or evidence of an act; resolving a reference is distinct from invoking a governed effect. Inox verbs compose capabilities; dialects make domain vocabularies readable and executable. A dialect can retain general computational expressiveness (including Turing completeness where the necessary control and memory constructs are available), rather than becoming a closed configuration language. Programmability does not imply that every page must execute on every visit: the same source may produce a static manifestation, a server-rendered page or interactive browser behaviour. See [AbstractInox](https://github.com/JeanHuguesRobert/Inox/blob/master/research/abstract-inox-contract.md).

**Organic evolution.** The Principal's lifelong practice of Organic Development, short feedback cycles and early repair now combines with declining code-production costs. An AI-assisted reader can propose a new capability in natural language; an agent can discover, compose or program the means, confront the result with Reality and retain useful executable vocabulary for future use. Generalize from observed uses rather than requiring an exhaustive configuration grammar or a framework before the first useful program. Preserve the finality, program and evidence as separate linked artifacts. The [Programmable Fractanet rationale](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md#222-organic-development-and-the-changing-economics-of-programming--principal-testimony-and-direction-2026-12-13) supplies the economic and engineering connection.

The organism metaphor illuminates a cumulative feedback loop: variation through proposals and programs; selection through evidence and human Judgment; retention through versioned knowledge and executable capabilities; transmission through references, reuse and cooperation. Genotype and phenotype are useful analogies for source programs and their materializations, not an assertion that the system is biologically alive, that all Corpus content is executable, or that agents acquire authority through self-modification.

**Confederation, not centralization.** Each personal or collective Wiki remains a situated, governed environment. Storage, execution and inference may be distributed independently of logical authority. Members may exchange references, programs, capability requests, cognitive packets, projections and evidence without merging their private corpora or surrendering their sovereignty. The [Principle of Locality](locality_principle.md), [Confederation of Fractanets](ia_pour_tous_ia_pour_chacun.md#6-des-jumeaux-personnels-et-collectifs-à-la-confédération) and COP govern the boundaries of that cooperation. The Wiki is a potential general interface to the digital twin; the Corpus remains its durable substrate, not its running manifestation.

**Convergence direction.** SimpliWiki supplies historical executable-hypertext experience; Inox supplies an extensible language; Serra and Reactive Sets supply interface and reactivity research; Fractanet and COP supply distributed capability execution and governed cooperation; Cogentia supplies agent-assisted programming and continuity; Living Books are situated public manifestations. These roles can evolve independently. The Wiki Renaissance is the broader cultural aspiration, the AI-assisted programmable Wiki the paradigm, and Programmable Fractanet our proposed infrastructure. Study adjacent initiatives as potential Friends and sources of reusable ideas.

**First Reality Test.** Extend the Looking for Gaffory directory using a small Inox Web vocabulary, semantic HTML, existing table libraries through thin adapters where useful, and stable links to people and sources. Compare the observable behaviour and lifecycle cost with the current generator before generalizing. Preserve reading without script execution. This is a bounded next experiment, not evidence that the full confederated Wiki already works; no new Living Book is required.

#### Agent Accessibility — observable executable WikiPages (Principal direction, 2026-12-13)

When we control both the application and its testing environment, design for **Agent Accessibility** (working term): make a running WikiPage intelligible and observable to Coding Agents, just as accessible human interfaces make their structure and affordances available through alternative sensory channels. Human accessibility remains independently useful; semantic HTML, accessible names, roles and states are a shared foundation, not a substitute for application-level evidence.

A programmable page should be able to expose a situated machine-readable view of its identity, actual running revision, meaningful elements, available verbs, relevant application state and causal transitions. Browser-side execution may produce structured traces correlated with the initiating test or authorized act: action requested, verb invoked, state transition observed, reactive recomputation, rendering completion, error, and resulting visible effect. Prefer stable semantic identifiers and documented contracts over pixel coordinates, volatile CSS selectors, sleeps and unstructured console logs. Observability may use a local test-session buffer, browser events or a bounded inspection capability; do not make centralized telemetry or permanent logging a prerequisite. Reuse existing browser tooling, event mechanisms and COP correlations where useful; factor a common vocabulary only after concrete use.

The test agent can then operate on the same semantic objects as the application, inspect the intermediate execution and independently verify the reader-visible result. A trace emitted by the code under test is diagnostic evidence, not by itself proof that the intended effect occurred. Keep external DOM/accessibility-tree observations, real input interactions, source-backed expected values and selected visual tests as complementary oracles. Test failure is useful feedback for Organic Development and FixBugsFirst. A stable trace interface also allows an agent to resume an interrupted test without reconstructing the entire execution from screenshots.

This extends the existing [symmetric capability surfaces](nasa_situated_views_and_interactive_surfaces.md#5-symmetric-capability-surfaces) and [Navigation Assistant semantic anchors and event sequence](../docs/navigation-assistant.md) from observation of existing interfaces to co-design of our own programmable interfaces. Inox verbs and Reactive Sets and the Serra event/dataflow model are natural instrumentation points. FractaLog may retain significant governed evidence; ordinary transient UI diagnostics need not become durable COP acts. A trace carries evidence, never authority: reading a capability or observing its execution does not authorize invoking it. Restrict diagnostic visibility to the relevant local session and mandate; do not expose private user inputs in public trace surfaces.

**Next Reality Test:** on the deployed Gaffory annuaire, expose a minimal semantic event/snapshot interface for table initialization, filtering and ordering. Exercise an actual search and sort through browser inputs, inspect the trace, and independently compare visible rows and links against the source-backed expectation. Record the running revision, actual result, test duration and any additional implementation cost. Compare against the existing external Chromium test without instrumentation. Then reuse the same vocabulary on another table before generalizing to full Inox/Serra browser execution. No new kernel primitive, network protocol or telemetry service is required for this first experiment.

The economic objective is to reduce not only code-production cost, but also the cost of discovering, diagnosing and correcting defects. Agent Accessibility is the observability complement of Programmable Fractanet and the Wiki Renaissance.

#### Cooperative Navigation — deterministic assistance and Judgment (Principal direction, 2026-12-13)

Agent Accessibility also supports the user during ordinary navigation, not only Coding Agents during tests. A cooperating WikiPage can expose semantic fields, known constraints, procedural steps, questions, available actions and correlated results. The Navigation Assistant can use the same observation vocabulary to orient the user, explain the current step, supply known answers, propose drafts, ask for missing information, and resume a suspended procedure. The user's own twin may supply information or preferences locally under its mandate; a page need not itself possess that knowledge or call an inference provider.

Separate deterministic assistance (field completeness, format checks, known-value lookup, branching on explicit rules, navigation to a declared next step, replay of validated procedures) from Judgment-bearing assistance (interpret ambiguous intent, resolve conflicting evidence, decide which procedure fits, formulate a contextual answer). Some workflows combine both. Perform the determinate portion first; when Judgment is genuinely required, package the minimum sufficient context and emit a portable Continuation, using an authorized human or inference handler. Resume the procedure from the returned result, without embedding a mandatory model or provider in the page. A question to the human is also a possible continuation. See [Portable Continuations and Judgment Boundaries](portable_continuations_and_judgment_boundaries.md), [Navigation Assistant macro opportunity](navigation_assistant_macro_opportunity.md) and [Lean Mode](../instructions/AGENTS.policy-execution.md#lean-mode--constrained-resource-allocation-principal-decision-2026-12-12). Do not confuse generating a suggested answer, filling a field, submitting a form and performing its consequential act: keep their effects and mandates distinct.

The same semantic observation contract can support user guidance, automated tests, diagnostic replay and assisted execution. Extend it organically from concrete procedures, rather than designing a universal workflow language first. Prefer the cooperative path for our own pages; retain semantic DOM/accessibility observation as a fallback for external pages. First experiment: use the Gaffory directory's ready/filter/result events to guide a search and navigate to a matching fiche deterministically; request Judgment only for a genuinely ambiguous documentary question, then resume with source-linked suggestions. No automatic external submission, new telemetry service, or new mandatory model call is introduced by this direction.

**Lean Mode — asynchronous personal Judgment.** The Principal confirms that Cooperative Navigation should reuse his available conversational inference capacity, initially ChatGPT through the existing Cogentia MCP/CPS loop, then Claude and Mistral after the first real bidirectional route is qualified. A page or Navigation Assistant performs deterministic work immediately, packages a bounded Judgment need with its semantic context and relevant revision, and continues independent work while the result is pending. The user's navigation must not block on a provider response. On receipt, correlate the continuation, attempt, page identity and relevant state; present or apply the result only where still applicable, otherwise retain it for review or re-evaluation. User questions may also be answered later. Use the existing continuation lifecycle and provider-neutral contract; do not create a second queue or embed a provider in each WikiPage. Separate personal assistance (the user's own authorized inference resources) from public services for visitors (their own BYOAI or an admitted public budget). Reserve inference for genuine Judgment; a known answer or explicit rule needs no model.

This is a new consumer and Reality Test of the existing [conversational JudgmentHandler #330](https://github.com/JeanHuguesRobert/cogentia/issues/330) and [ChatGPT bidirectional route #335](https://github.com/JeanHuguesRobert/cogentia/issues/335), not a claim that the resident provider route is already operational. Test on Gaffory: return a source-linked proposed answer through MCP after a documentary ambiguity, allow independent navigation while pending, then verify correct resumption or stale-context handling. Reuse the same contract for Claude and Mistral, with their respective admitted sessions and OAuth qualification (#368). No new runtime or provider activation is authorized by this documentation alone.

**Navigation vocabularies and dialects — Principal clarification, 2026-12-13.** The Navigation Assistant already has a generic browser vocabulary and site-specific libraries of functions/verbs. The Principal explicitly connects this architecture to Inox verbs and dialects. See [Navigation Assistant](../docs/navigation-assistant.md) and the existing [browser stdlib](../browser-stdlib/): generic navigation, Facebook post/feed and editor semantics, Corse-Matin article extraction, form recipes, and the Inox form-planning adapter. Substack and X/Twitter are candidate site vocabularies; their dedicated adapters are not established by this inventory. A site library supplies domain meanings and reusable operations over common browser capabilities; an Inox dialect may additionally adapt syntax and compose those operations into general executable programs. Do not equate every JavaScript adapter with an already implemented Inox dialect.

For third-party pages the site vocabulary translates observed DOM/accessibility structures into stable semantic roles and operations; for our own programmable WikiPages, native Agent Accessibility can expose those semantics directly. Both can offer a congruent vocabulary to Navigation Assistant, tests and cooperating agents. A reusable macro can become a composed verb, and successful site adaptations can be retained as versioned, tested library capabilities. Keep recognition and deterministic execution separate from genuine Judgment, and semantic capability discovery separate from COP authority to act. Prefer the existing daemon-owned site libraries, pinned Inox planner and common browser primitives over new site-specific extension protocols. Factor shared verbs from concrete working adapters; the first cooperative-page vocabulary can emerge from Gaffory. Site changes can invalidate adapters, so keep observed compatibility and regression evidence alongside the implementation.

#### Augmented Contextual Help — situated conversation (Principal direction, 2026-12-13)

The familiar question-mark or information button can become a natural entry point for Cooperative Navigation. Keep immediately available authored help, definitions, examples and source links; additionally let the user ask a question in natural language about the particular field, component, document passage or procedural step. The help invocation carries a stable semantic object reference, the relevant page/program revision, the local state needed to understand the question and references to its supporting knowledge. It does not require the user to reconstruct the context in a separate chat.

Resolve known answers, explicit validation rules and available next steps deterministically. For an open or ambiguous question, request a bounded Judgment through the existing asynchronous Continuation mechanism, allow follow-up questions and resume with source-linked explanations or proposed assistance. The conversation remains associated with the original object even if the user navigates elsewhere; revalidate its applicability before acting on a changed page. In Lean Mode, prefer the user's own authorized assistant (BYOAI / personal twin) where available; public Guide inference uses its own admitted resources. Static help must remain usable without inference. See [BYOAI Commons Service Protocol](byoai_commons_service_protocol.md) and [Public Guide act boundary](public_guide_act_boundary.md). Reuse the Guide's retrieval and answer contracts rather than adding a chatbot per component. Share only relevant context under the user's mandate; clicking for help is not submission or authority to act.

This makes documentation an executable assistance resource: a help surface may explain a concept, ask for a missing fact, guide navigation or propose an operation, using the same semantic vocabulary as tests and the Navigation Assistant. Repeated questions may inform later authored documentation or deterministic verbs after review. The first Gaffory Reality Test can attach contextual help to a disputed date or a search field: immediately explain the notation and link to its evidence; offer a situated follow-up question; route genuine Judgment through the already planned asynchronous loop. Compare latency, source fidelity and inference usage. No additional inference service or automatic capture of private conversations is implied.

**Progressive inference access — alpha clarification, 2026-12-13.** The Principal identifies the current installation friction of the Cogentia MCP and Chromium extension as a material constraint for ordinary visitors. Do not make either a prerequisite to reading a Living Book or obtaining contextual help. Keep four complementary paths: (1) authored/deterministic assistance, available without inference; (2) public Guide conversation using independently admitted service inference resources (currently prioritize Cloudflare Free under Lean Mode, not the Principal's personal entitlements); (3) manual BYOAI using a locally prepared, editable prompt containing the public object context, relevant references and the visitor's question, with optional return by paste; (4) integrated personal assistant through the existing Navigation Assistant/MCP/CPS mechanisms when the visitor has the required capabilities. Paths (2) and (3) are independent choices, not a mandatory account or installation funnel. Manual BYOAI needs neither MCP nor an extension; an integrated route needs only the capabilities actually required. The final default and allocation of public versus personal inference remain open to Reality Tests and the Principal's Judgment. Do not send anything merely on opening help, silently fall back to personal entitlements, or imply that a public inference quota is unlimited. Reuse the Guide's existing optional local conversation, source-linked responses, compose/copy and explicit import facilities (#337); preserve the current semantic context through handoff without a new provider per object.

For Gaffory, implement the smallest visible help surface first: explain the search and documentary date notation; expose a public source/object reference and offer the manual, inspectable handoff. Reuse the book Guide for integrated public conversation after its actual profile and inference route are qualified. FBF observation 2026-12-13: the public Rise & Fall Guide page declares `rise-and-fall`, but the running public resolver rejects it as `unknown_profile` (HTTP 400); the current page is also still the legacy Guide client, not the shared Factory dialogue asset. Repair profile/manifest scope and client convergence in existing Guide work (#195/#337), including admitted Cloudflare synthesis (#350 / Inseme #197), rather than bypassing the profile or introducing a second endpoint. Then evaluate source fidelity, response latency, quota consumption and visitor setup effort. Keep the integrated personal route dependent on the real bidirectional loop (#335/#330/#368). No new public provider, authority or live conversation is activated by this design note.

**Dialogue à trois — Principal decision, 2026-12-13.** For visitors without Cogentia's integrated personal capabilities, the preferred assisted-conversation pattern is the triangular dialogue between the visitor, the site's public documentary Guide, and the visitor's freely chosen personal assistant. Manual BYOAI is not merely an alpha workaround or an enrollment funnel: it is a useful interaction model in its own right. The visitor mediates the exchanges, decides what to transmit, can edit or withhold the prepared prompt, compare or challenge responses, and retains the final Judgment. Neither agent is an authority over the person; the Guide contributes situated documentary knowledge and the personal assistant can offer interpretation, independent criticism and alternatives. A visitor may use the Guide alone or the deterministic help without any personal AI. Integrated assistance for enrolled users should reduce avoidable manipulation without removing observable control, choice, provenance or corrigibility.

This is an expression of computer-assisted human activity, not human replacement. Distinguish experienced control from effective control: the interface should make the latter intelligible and exercisable, not merely reassure. Evidence of a relevant public concern: [Odoxa, 26 May 2026](https://www.odoxa.fr/sondage/61-des-cadres-craignent-detre-remplaces-par-lia/) reports that 45% of surveyed employees and 61% of executives fear at least partial AI replacement; [Pew Research Center, 17 September 2025](https://www.pewresearch.org/science/2025/09/17/ai-in-americans-lives-awareness-experiences-and-attitudes/) reports that 61% of US adults want more control over AI in their lives while 73% would accept at least some day-to-day AI assistance. These surveys support the relevance of the concern, not proof of our design's effect. Test whether actual visitors can understand, choose, correct and discontinue exchanges, and whether they experience useful assistance and genuine control. Reuse the Guide's existing compose/copy, optional history and external-response import (#337), with contextual identity from Cooperative Navigation (#291). No installation, enrollment, automatic disclosure or inference-provider activation follows from this decision.

### Stabilization note: the anti-Ubik function

In this document, **stabilization** does not mean freezing the corpus. It means reducing dislocation while preserving revision.

The Living Corpus is a procedural stabilizer against the **Effet Ubik**: the situation where signs, documents, institutions, identities, sources, and time references still exist, but become increasingly costly to hold together as a shared reality. A stabilizer in this sense is not an authority that declares final truth. It is an infrastructure that lets a claim remain traceable, contestable, versioned, resumable, and reconnectable to its sources.

The anti-Ubik stabilizers of the corpus are practical:

- Git history;
- source/derived distinctions;
- explicit redirects after moves;
- backlinks and indexes;
- concept registries;
- continuations;
- GitHub Issues as memory in tension;
- generated status views;
- human arbitration of semantic decisions.

The test is simple:

> Does this mechanism make it easier for a future human or agent to reconstruct what changed, what was decided, what remains open, and where to resume?

If yes, it stabilizes. If it merely hides uncertainty, imposes closure, or replaces judgment by authority, it does not.

## 2. The Methodological Boundary

The Living Corpus inherits the boundary of the second method:

> Artificial agents participate in knowledge. Living persons alone govern.

For the corpus, this means:

- an agent may read, search, summarize, classify, propose, criticize, draft, and inspect;
- an agent may emit or answer a continuation when it is the delegated judge for a bounded task;
- an agent may not silently replace human arbitration where a binding doctrinal, political, legal, reputational, or public-identity decision is at stake;
- a mechanical tool must not hide semantic judgment inside code.

This is why the CLI design rule matters:

```text
deterministic structure -> handled by cogentia.js
semantic judgment       -> emitted as a continuation
human/public arbitration -> signed by a living person
```

The soundness question remains binding:

> Can the current AI agent be replaced by a human, another AI agent, or a script, without modifying `cogentia.js`?

If yes, the boundary is structurally sound. If no, the tool has absorbed a judgment that should have been externalized.

## 3. Repository Structure

The current Git-backed portion of the Corpus is organized into registered repositories. Today the registry is loaded from a `.cogentia.json` file, usually held by the profile/registry repository. Repository registration is an implementation mechanism, not the conceptual limit of Corpus membership.

A registered repository normally contains:

| Path | Role |
|---|---|
| `README.md` | public entry point or dashboard for the repository |
| `research/` | source documents, index, concepts, corpus status, trails, and research-grade notes |
| `docs/` | operational or public documentation |
| `prompts/` | prompts, agent contracts, review templates, method packets |
| `scripts/` | tooling, especially CLI scripts |
| `derived_products/` or `research/derived_products/` | situated products derived from source material |
| `.cogentia/` | local tool state such as continuations, when present |

This structure is **fractal**. A subproject may contain its own `README.md`, `docs/`, `prompts/`, `scripts/`, or derived-product area. The tool should therefore avoid assuming that only the repository root matters. A subdirectory can become a local corpus neighborhood when it has its own documents, navigation, and maintenance needs.

The current multi-repository corpus includes, at minimum:

| Repository | Corpus role |
|---|---|
| `cogentia` | cognitive infrastructure tooling, continuation protocol, Commons method |
| `barons-Mariani` | political, institutional, and second-method doctrine |
| `marenostrum` | strategic framework, DHITL, CXU, Mediterranean commons |
| `FractaVolta` | engineering, energy, packet networks, Fractanet substrate |
| `inseme` | platform, COP runtime, briques, operational Web substrate |
| `Inox` | language/runtime substrate |
| `JeanHuguesRobert` | profile and registry repository |

The list is not closed. `cogentia.js state --json` is the operational source for the currently tracked list.

## 4. Document Classes

The Living Corpus must distinguish document roles because agents need to know which texts carry substance and which texts adapt, index, or route it.

### 4.1 Sovereign source documents

A **sovereign source document** is a document that carries the substance of a concept, doctrine, argument, method, specification, or operational rule.

It should normally be:

- versioned in Git;
- indexed in the repository's `research/index.md`;
- self-contained enough to be criticized without reading the whole corpus;
- linkable from other repositories;
- eligible to generate derived products;
- explicit about its status, limits, objections, and continuations.

Most important documents under `research/` are presumed source documents unless frontmatter, path, or index context says otherwise. For important cases, the role should be explicit with:

```yaml
document_role: "source"
```

### 4.2 Derived products

A **derived product** is a situated form derived from source material for a specific audience, platform, persona, or function.

Examples:

- public blogpost;
- academic article;
- concept situation brief;
- tutorial generated from code and doctrine;
- social media note;
- website page;
- campaign brief;
- prompt;
- slide deck;
- README when it functions as a public synthesis rather than a mechanical index.

Derived does not mean inferior. It means that the document's authority depends on traceability to the source corpus.

### 4.3 Symmetric derived documents

A derived document may be **symmetric** when it preserves enough structure to reconstruct the source or to serve as the best available source until a better source document exists.

This case matters. A derived academic article, tutorial, or synthesis may temporarily act as a sovereign source when:

- it is structurally faithful to the corpus;
- it preserves the argument, not only the conclusion;
- it cites or names the source lineage;
- no clearer source document exists yet;
- the corpus marks the status as provisional.

Operational rule:

> A symmetric derived document may count as a provisional sovereign source, but this is a judgment, not a regex result.

That judgment does not by itself change `document_role`, the indexed role, or Guide admissibility. Admissibility is the separate serving decision in [`derived_products.md`](derived_products.md) §6.8 and `scripts/lib/retrieval-admissibility-classes.yml`. A document that is latent as a sovereign authority, in the sense proposed in `barons-Mariani/research/le_reel_le_virtuel_et_l_actuel.md`, is not admissible merely for being latent. The mark is `sovereign_status: latent`. `classifyRole` keeps that document `derived`. Materializing it is the continuation kind `latent_sovereign_materialization`: resolution with decision `source` writes `sovereign_status: actual` and `document_role: source`, and keeps `derived_from`. That resolution applies even when the current role confidence is strong. It does not run unless the file is already latent, and this method does not mark any chapter latent or actual.

Therefore `cogentia.js docs judgments` should surface such cases, and `docs judgments --emit-continuations` should ask the invoking agent or human to decide whether the document is:

- a sovereign source;
- an asymmetric derived product;
- a symmetric derived document that temporarily counts as source;
- an alias or redirect;
- operational documentation;
- unknown and requiring human review.

### 4.4 Operational documents

Operational documents explain how to use, run, or maintain a subsystem. They may live in `docs/`, `scripts/`, package directories, or local app folders.

They are important, but they are not automatically sovereign doctrine. Their role is to make the corpus executable and inspectable.

### 4.5 Index and navigation documents

Each repository should maintain:

- `research/index.md` — map of published documents, referenced documents, work in progress, and open possibilities;
- `research/concepts.md` — local concept registry;
- `research/corpus-status.md` — generated or semi-generated status view;
- optional trail files under `research/trails/`;
- optional `research/documents.md` in the registry repository for the global document catalog.

These documents are part of the corpus surface. Some are source-like, some are generated views, and some are mixed. The crucial distinction is whether a block is curated by a human/agent or generated mechanically.

### 4.6 Alias and redirect documents

The corpus has a development history. Some documents were created before the current structure stabilized. Moving them is sometimes necessary, but links should not break.

The corpus therefore needs an equivalent of HTTP `301 Moved Permanently`.

A moved Markdown document may leave a minimal alias file at the old path:

```markdown
---
title: "Old title — moved"
document_role: "alias"
redirect_to: "new/path/document.md"
moved_at: "2026-06-09"
---

# Moved

See [new/path/document.md](new/path/document.md), since 2026-06-09.
```

If a file is moved multiple times, aliases should preferably point to the final canonical target rather than force readers and agents to follow every intermediate hop. A tool may preserve the historical chain in frontmatter or comments, but navigation should be consolidated.

Git can preserve file history across moves when the content similarity is sufficient; GitHub also often displays history across renames. That helps auditability, but it does not replace explicit corpus-level redirects, because Markdown links, agents, and generated catalogs still need a stable semantic signal.

## 5. Generated Views and Curated Content

The Living Corpus distinguishes:

```text
generated view   = deterministic projection of current corpus structure
curated content  = human/agent-authored prose or judgment
```

Generated views may include:

- backlink blocks;
- document catalogs;
- per-repository corpus status;
- concept summaries;
- coupling tables;
- index gap reports;
- dirty/ahead/behind git status.

Curated content includes:

- arguments;
- objections;
- status judgments;
- public identity text;
- doctrinal claims;
- derived products requiring voice, selection, or rhetorical fit;
- decisions about source/derived/symmetric status.

`cogentia.js` may update generated views through a plan/apply/verify cycle:

```bash
node scripts/cogentia.js corpus plan --json
node scripts/cogentia.js corpus apply
node scripts/cogentia.js corpus verify --strict
```

The tool should only write bounded auto-managed regions or known generated files. It should not rewrite curated prose because it can compute a plausible sentence.

## 6. Significant Updates and Maintenance Noise

Agents navigating the corpus need to know both document size and time. But raw file modification time is not enough because a document may be touched by automatic maintenance: backlinks, generated navigation, index refresh, stamping, or bulk frontmatter cleanup.

The corpus should distinguish:

| Metric | Meaning |
|---|---|
| creation age | when the document first entered Git history or first declared a semantic date |
| last modified | filesystem or Git-level last change |
| last significant update | last change that appears to alter curated content, argument, role, title, source lineage, or status |
| last maintenance update | last change limited to generated blocks, backlinks, stamps, formatting, or mechanical metadata |
| size | bytes, lines, words, or approximate tokens |

Current `cogentia.js` already uses maintenance-oriented heuristics when classifying changes. The expected direction is:

- report document size and age in `docs query` / `docs inspect`;
- sort documents by `created`, `updated`, `size`, and link count;
- avoid treating automatic navigation refreshes as substantive intellectual updates;
- expose uncertainty rather than pretending the distinction is perfect.

The rule is pragmatic:

> If a tool cannot know whether a change was semantically significant, it should say so or emit a continuation. It should not fabricate precision.

## 7. Current CLI Contract

The CLI is the current operational surface of the Living Corpus.

Its minimum contract is:

### 7.1 State and health

```bash
node scripts/cogentia.js state --json
node scripts/cogentia.js status
node scripts/cogentia.js git verify --json
```

Expected behavior:

- load the registered repositories;
- show branch, path, existence, local policy, index/concepts/status presence;
- report dirty working trees and ahead/behind drift;
- respect local policies such as `inseme` being scoped to `research/` when the rest is unstable.

### 7.2 Document inventory

```bash
node scripts/cogentia.js docs summary --json
node scripts/cogentia.js docs query all --role source --sort updated --json
node scripts/cogentia.js docs gaps --json
node scripts/cogentia.js docs inspect cogentia/research/pipeline.md --json
```

Expected behavior:

- count active Markdown documents;
- classify roles;
- detect index gaps;
- expose source/derived/operational/index/alias counts;
- report per-repository summaries;
- expose cross-repository coupling through link weights;
- make it cheap for an agent to find likely source documents before reading the corpus.

### 7.3 Search

```bash
node scripts/cogentia.js docs search "continuation" --json
node scripts/cogentia.js docs search "Open Possibilities" --include-generated --json
```

Expected behavior:

- search active Markdown documents;
- return repo/path/title and useful line anchors;
- allow repository restriction;
- exclude generated noise by default when appropriate;
- permit generated content search when the agent explicitly asks.

### 7.4 Concepts

```bash
node scripts/cogentia.js concepts list all --json
node scripts/cogentia.js concepts check all --json
```

Expected behavior:

- parse `research/concepts.md` in each repository;
- ignore auto-managed blocks;
- surface missing fields, duplicate names, and undefined references;
- make concept navigation possible without requiring a database.

### 7.5 Continuations

```bash
node scripts/cogentia.js continuation emit --question "..." --json
node scripts/cogentia.js continuation list --status active --json
node scripts/cogentia.js continuation inspect <ctn_id> --json
node scripts/cogentia.js continuation resolve <ctn_id> result.json
node scripts/cogentia.js continuation cancel <ctn_id> --reason "..."
```

Expected behavior:

- serialize judgment requests under `.cogentia/continuations/`;
- carry a title, kind, question, subject, context, expected response, status, and history;
- deduplicate active requests when the same judgment is already pending;
- let any competent external judge answer;
- validate the answer enough to resume safely;
- preserve the resolution rather than erasing the uncertainty.

### 7.6 Role judgments

```bash
node scripts/cogentia.js docs judgments all --json
node scripts/cogentia.js docs judgments all --emit-continuations --json
```

Expected behavior:

- find documents whose role is ambiguous, weakly inferred, derived, or likely symmetric-derived;
- ask explicitly whether they should count as source, derived, alias, operational, or provisional symmetric source;
- avoid hard-coding semantic classification in the scanner.

## 8. Coupling and Navigation Metrics

The Living Corpus should make inter-repository coupling visible.

A coupling metric is not a judgment of quality. It is a navigational signal.

Useful metrics include:

| Metric | Use |
|---|---|
| directed link weight `A -> B` | how often repository A cites repository B |
| incoming links | which repositories depend on this repository's documents |
| outgoing links | which repositories this repository depends on |
| asymmetry | where one repository cites another much more than the reverse |
| centrality | which repositories serve as hubs |
| stale links | where referenced paths no longer resolve |
| cross-repo source coverage | whether referenced documents have canonical source homes |
| orphan documents | source-like documents not indexed anywhere |

For an agent, these metrics answer practical questions:

- Which repository should I read first?
- Is this document central or peripheral?
- Is a local update likely to affect another repository?
- Is a derived product drifting away from its source?
- Which cross-repo edge deserves consolidation?

The CLI already reports directed coupling weights in `docs summary --json`. Future versions may add richer coupling views, but the basic rule is already clear:

> Coupling metrics guide navigation and maintenance; they do not prove intellectual dependency by themselves.

## 9. Paths of Exploration

The Living Corpus must show the paths of rational exploration that remain open.

An open path may appear as:

- an **Open Possibility** in `research/index.md`;
- a **Work in Progress** entry in `research/index.md`;
- a **Continuation** under `.cogentia/continuations/`;
- a **GitHub Issue** acting as memory in tension;
- an objection not yet answered;
- a TODO that has been promoted into a tracked packet;
- a planned derived product;
- a provisional symmetric-derived source waiting for a clearer source document;
- a broken, moved, or ambiguous document needing redirect or consolidation;
- a concept entry that is missing definition, source, or relation.

These paths should be queryable at three levels:

| Level | Question |
|---|---|
| document | what remains open for this file? |
| repository | what remains open in this project? |
| corpus | what remains open across the tracked repositories? |

The order of exploration belongs to the user. The tool may rank by urgency, coupling, age, risk, or dependency, but it should not silently decide the user's research agenda.

In second-method terms:

```text
possibility -> packet -> issue or continuation -> source document -> critique -> derived product -> feedback -> reintegration -> new possibility
```

No step is mandatory for every idea. The corpus also needs Occam discipline: choose the smallest sufficient container.

## 10. GitHub Issues

GitHub Issues are not merely software tickets in this corpus. They can be procedural memory.

An issue is appropriate when an idea, objection, missing source, possible transformation, or future task is too important to lose but not yet ready to become a source document.

Minimal formula:

```text
Issue = unresolved continuation made addressable.
```

Expected future behavior for `cogentia.js` or the Web interface:

- list relevant open issues by repository;
- connect issues to target documents;
- distinguish issue, continuation, pull request, commit, and source document;
- export an issue as a cognitive packet;
- close the loop when a commit or document update resolves it;
- avoid treating every issue as a binding task.

The issue remains memory in tension until it is resolved, superseded, rejected, or transformed into a source artifact.

## 11. Local Filesystem and GitHub Modes

The Living Corpus must work in two modes.

### 11.1 Local filesystem mode

In local mode:

- the corpus is a set of sibling working trees;
- `cogentia.js` reads local files directly;
- agents may edit files, run checks, inspect git status, and prepare commits;
- the user decides when to commit and push;
- local dirty state is visible and must not be hidden.

This mode is best for deep consolidation because it permits fast search, bulk navigation refresh, and local verification.

### 11.2 GitHub mode

In GitHub mode:

- documents are fetched through GitHub repositories;
- issues, pull requests, branches, commits, and reviews are first-class surfaces;
- agents such as ChatGPT, Claude, Grok, or future tools can operate through GitHub access;
- the corpus can be navigated publicly even without local checkout;
- edits may happen through branches or pull requests.

This mode is best for distributed collaboration and public review.

### 11.3 Shared invariant

Both modes must preserve the same invariant:

> The Markdown/Git document remains the canonical literate artifact.

A Web database, Supabase projection, COP event log, or agent conversation may add structure and traceability. It should not silently become the canonical text.

## 12. Future Web Interface

The future Web interface should be a usability layer over the Living Corpus, not a replacement for it.

The expected per-document workspace has three main windows:

| Window | Role |
|---|---|
| Redactor agent conversation | draft, restructure, propose patches, maintain source/derived fidelity |
| Reviewer agent conversation | criticize, check self-containment, surface objections, test evidence levels |
| Document view/edit | display and edit the current Markdown document, diff, metadata, links, and status |

This workspace is **per document**. The user may work on multiple documents at the same time, so the interface should support multiple active document sessions, each with its own redactor context, reviewer context, document state, continuations, and pending actions.

The Web interface should also provide a corpus navigation window:

- local corpus view when connected to a filesystem workspace;
- public GitHub corpus view when working remotely;
- document search;
- role filters;
- index gaps;
- source/derived lineage;
- coupling graph;
- open continuations;
- related GitHub Issues;
- local or public URLs.

When using local filesystem mode, the interface should offer an explicit path from document acceptance to Git:

```text
edit -> review -> user accepts -> commit -> optional push to GitHub
```

The push must be explicit because publication is an act.

## 13. Agent Roles

The Living Corpus is agent-compatible, but agents should have bounded roles.

### 13.1 Redactor

The Redactor helps produce or revise text.

It may:

- turn a continuation into a draft;
- consolidate scattered material;
- improve structure and self-containment;
- propose frontmatter;
- propose links;
- produce derived products from declared sources;
- update a document after human instructions.

It should not silently invent sources, resolve political decisions, or declare a document stable without review.

### 13.2 Reviewer

The Reviewer tests the document.

It may:

- find internal contradictions;
- check whether claims are self-contained;
- classify evidence levels;
- detect circular references;
- identify missing sources;
- convert feelings of certainty into falsifiable objections;
- recommend continuations or issues.

It should not become a veto authority. An unrefuted objection is a discovery, not a hidden block.

### 13.3 Navigator

The Navigator uses `cogentia.js` to orient work.

It may:

- run `docs summary`, `docs search`, `docs inspect`, and `concepts check`;
- find source documents and derived products;
- detect open paths;
- propose next consolidation targets;
- prepare navigation refreshes.

### 13.4 Maintainer

The Maintainer performs bounded mechanical work.

It may:

- apply generated-view plans;
- update indexes after a source document is added;
- create alias/redirect stubs after moves;
- run verification;
- prepare commits.

The Maintainer should not rewrite doctrine.

## 14. Lifecycle of a Corpus Idea

A typical idea may move through these containers:

```text
conversation fragment
-> local note or continuation
-> GitHub Issue if worth remembering
-> cognitive packet if it needs to travel
-> source document if it stabilizes
-> review and objections
-> derived products
-> publication
-> feedback
-> reintegration
-> new continuations
```

The important part is not that every idea follows every step. The important part is that each transition has a reason.

The smallest sufficient container rule applies:

```text
conversation before note
note before issue
issue before source document
source update before new document
commit after checkpoint
```

This protects the corpus from becoming noise while preserving fertile possibilities.

## 15. Stability Requirements

For the Living Corpus to be considered stable enough for daily agent use, these conditions should hold:

1. `node scripts/cogentia.js state --json` lists the intended repositories and policies.
2. Every registered repository has `research/index.md`, `research/concepts.md`, and `research/corpus-status.md`, unless explicitly exempted.
3. `docs summary --json` gives plausible document counts, role counts, gap counts, and coupling weights.
4. `docs gaps --json` is empty or intentionally explained.
5. Source/derived/alias/operational distinctions are explicit where ambiguity matters.
6. `docs judgments --json` surfaces real judgment candidates and does not flood the user with noise.
7. `continuation list --status active --json` exposes pending external judgments.
8. `corpus plan --json` is read-only and understandable.
9. `corpus apply` writes only planned generated views.
10. `corpus verify --strict` detects stale generated views, gaps, and git drift.
11. Moved documents leave aliases or redirects when links would otherwise break.
12. Generated maintenance does not masquerade as significant intellectual update.
13. The agent navigation guide remains consistent with the actual CLI.

## 16. Failure Modes

The Living Corpus can fail in several recognizable ways.

| Failure mode | Symptom | Correction |
|---|---|---|
| hidden judgment | the tool silently classifies a semantic case | emit a continuation |
| generated drift | status, backlinks, or documents catalog no longer match files | `corpus plan/apply/verify` |
| source/derived confusion | a public article becomes treated as source without trace | document role review |
| link rot | moved files break links | alias/redirect stubs and consolidated targets |
| over-proliferation | every idea becomes a document | smallest sufficient container |
| circularity | documents only justify each other | self-contained document discipline |
| stale issue memory | issues accumulate without closure path | issue-to-continuation review |
| stale tutorial/spec | derived docs describe old CLI behavior | refresh or mark outdated |
| Web capture | UI/database becomes canonical text | restore Markdown/Git primacy |
| agent capture | agent voice replaces human arbitration | require explicit human acceptance |

## 17. Open Continuations

This first draft leaves several continuations open. A first consolidation rule has now been chosen: traverse the corpus from the most recent semantic updates backward, and update each document's continuation section only where the real situation has changed. Each update should distinguish:

- what has been done since the last significant semantic update;
- which paths of rational exploration remain open;
- which apparent tasks are no longer open because they were completed, superseded, or transformed into another container.

Current open continuations:

1. **CLI issue integration** — decide whether `cogentia.js` v2 should regain read-only GitHub Issue commands or leave issue work to a Web/GitHub layer.
2. **Significant-update metric** — implement a more reliable distinction between maintenance changes and semantic updates.
3. **Redirect schema** — stabilize frontmatter names for aliases and moved documents: `document_role: alias`, `redirect_to`, `moved_at`, `previous_paths`, `canonical_target`.
4. **Symmetric-derived policy** — define a short decision schema for documents that are derived but temporarily sovereign.
5. **Web workspace model** — specify the per-document Redactor/Reviewer/Document session state and how it maps to local files and GitHub branches.
6. **Exploration path query** — add a command or view that lists open possibilities, active continuations, issues, work-in-progress docs, and unresolved objections together.
7. **Tutorial upkeep** — keep `cogentia_js_tutorial.md` regenerated from the current v2 CLI source and associated doctrine as the command surface evolves.
8. **Stabilizer concept consolidation** — connect the Living Corpus, Cogentia CLI, COP, DHITL, and source/derived workflow explicitly as procedural anti-Ubik stabilizers.

These should not all become immediate implementation work. They are paths of exploration. The user chooses the order.

## 18. Minimal Formula

The Living Corpus can be summarized as:

```text
Git gives memory.
Markdown gives literate form.
Links give navigation.
Indexes give maps.
Concepts give vocabulary.
Continuations give resumability.
Issues give memory in tension.
Derived products give situated publication.
Agents give acceleration.
Humans give arbitration.
```

And the operational rule:

> `cogentia.js` should make the corpus visible, navigable, checkable, and resumable; it should not pretend that mechanical structure is semantic judgment.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Quand le Réel répond](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/quand_le_reel_repond_pkd.md)
- [Rendre capable — noyau doctrinal provisoire](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/noyau_doctrinal_rendre_capable.md)
- [Code Vivant (Living Code)](living_code.md)
- [Cogentia](../COGENTIA.md)
- [Cogentia Commons — Public by Default, Private by Exception](cogentia_commons_visibility_and_private_modes.md)
- [Cogentia Shared Agent Constitution](../instructions/AGENTS.shared.md)
- [Concept Index — cogentia](concepts.md)
- [Corpus Portal — shared human and machine discovery](../docs/corpus-portal.md)
- [Navigation Assistant — local Brave and hosted browser operations](../docs/navigation-assistant.md)
- [README Topology and Maintenance](../docs/readme-topology.md)
- [Research Index — Cogentia](index.md)
- [Fractanet — Generalized Control Planes for Heterogeneous Packet Networks](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md)
- [AbstractInox — observable semantic contract](https://github.com/JeanHuguesRobert/Inox/blob/master/research/abstract-inox-contract.md)
- [Corpus Start Here — Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)
- [Public Corpus Navigation](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/public-navigation.md)
<!-- END_AUTO: backlinks -->

---
title: Cognitive Packet Switching
subtitle: A Protocol Layer for Routable Ideas, Continuations, and Agent Orchestration
version: '1.3'
status: stable — published
date: '2026-06-01'
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
language: en
tags:
  - cogentia
  - cognitive-packets
  - cognitive-packet-switching
  - tcp-ip-of-ideas
  - agent-orchestration
  - continuations
  - packet-switching
  - generalized-packet-networks
  - human-ai-cooperation
  - workflow-systems
  - traceability
  - cop
  - cognitive-orchestration-protocol
  - cogentia-commons
  - raix
  - capability-array
  - learning-computer
  - ithaca
changelog_policy: omitted from published document; reconstruct from conversation or Git history if needed
last_reviewed_by:
  - Grok — v0.1 critique
  - Grok — v0.2 critique
related_projects:
  - Cogentia
  - Cogentia Commons
  - Fractanet
  - Generalized Packet Networks
  - Cognitive Packets
  - Agent-Resumable CLI
  - Cogentia Pipeline
  - COP — Cognitive Orchestration Protocol
  - Ubikia
derived_from:
  - FractaVolta/research/generalized_packet_networks.md
  - cogentia/research/cognitive_packets.md
  - cogentia/research/agent_resumable_cli.md
  - cogentia/research/pipeline.md
  - cogentia/COGENTIA.md
  - inseme/research/COP_STATE_OF_PLAY.md
  - inseme/packages/cop-core/README.md
  - inseme/packages/cop-core/REACTIVE_COGNITIVE_EXTENSION.md
  - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/the_network_is_the_learning_computer.md
  - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/the_network_is_the_learning_computer_raix_addendum.md
  - https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics_of_compute.md
derived_products_planned:
  - TCP/IP for Ideas — Hacker News optimized post
  - TCP/IP des idées — French public note
  - Agent orchestration by cognitive packets — technical explainer
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cognitive_packet_switching.md
last_modified_at: '2026-12-22'
last_stamped_at: 2026-09-05T00:00:00.000Z
corpus_role: source
document_role: source
document_kind: research-paper
visibility: public
lifecycle_state: stable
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

# Cognitive Packet Switching

## A Protocol Layer for Routable Ideas, Continuations, and Agent Orchestration

**Jean Hugues Noël Robert, baron Mariani**  
Institut Mariani / C.O.R.S.I.C.A.  
1 cours Paoli, F-20250 Corte, Corsica

*Published source document — v1.0 — June 2026*

---

## A familiar starting point: orders, parcels, and cooperation

People already know how to organize work across distance. We place orders, delegate tasks, exchange documents, send parcels, and receive results. One order may involve several workers and produce several deliveries: one arrives directly, another waits at a collection point, and a third is delayed or needs rerouting. Work in progress can pass to a successor if the handoff includes enough context to continue.

Computers did not invent these arrangements. They make their execution and coordination much faster and less costly. **Cognitive Packet Switching (CPS) applies the same familiar logic to cognitive work**, whether performed by humans, ordinary programs, or AI agents. The stable object is the work being carried, not the conversation or worker currently handling it. A *Cognitive Packet* gives that work a portable identity and enough routing and resumption information; a *handler* is whoever can work on it.

At scale, cheaper and faster exchanges do more than accelerate existing tasks: they can make previously impractical forms of cooperation possible. That possible change of organizational nature is the motivating hypothesis, not a guaranteed emergent property. The technical definitions and implementation profiles below make the analogy precise without identifying a cognitive packet with a physical parcel.

## Object and associated documents

### Object of this document

This document defines **Cognitive Packet Switching** as an integrative source concept within the Cogentia / Fractanet corpus.

Its purpose is to connect several lines of work:

1. **Generalized Packet Networks** — the cross-domain idea that operational systems can be studied through bounded packets occupying constrained resources;
2. **Cognitive Packets** — the envelope/payload format for transmitting resumable cognitive work;
3. **Agent-Resumable CLI** — the inversion-of-control pattern by which tools emit continuations instead of embedding AI dependencies;
4. **Cogentia Pipeline** — the method by which cognitive work circulates through critique, transformation, publication, and corpus reintegration;
5. **Cogentia Commons** — the Git / corpus / document implementation profile;
6. **COP — Cognitive Orchestration Protocol** — the event / artifact / continuation implementation profile for durable cognitive orchestration;
7. **Cogentia** — the broader framework for distributed knowledge production under AI conditions.

The document is intentionally self-contained. The associated documents provide traceability and deeper grounding, but should not be required to understand the core argument.

### Associated documents

This document should be read together with:

- [`FractaVolta/research/generalized_packet_networks.md`](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/generalized_packet_networks.md) — general packet framework;
- [`cogentia/research/cognitive_packets.md`](cognitive_packets.md) — cognitive packet envelope/payload format;
- [`cogentia/research/agent_resumable_cli.md`](agent_resumable_cli.md) — continuation-based inversion of control for CLI tools;
- [`cogentia/research/pipeline.md`](pipeline.md) — method note: pipeline on the surface, packet network in depth;
- [`cogentia/COGENTIA.md`](../COGENTIA.md) — identity document for Cogentia as framework, protocol, CLI, and open corpus;
- [`inseme/research/COP_STATE_OF_PLAY.md`](https://github.com/JeanHuguesRobert/inseme/blob/main/research/COP_STATE_OF_PLAY.md) — state of play for COP as asynchronous orchestration and traceability substrate;
- [`inseme/packages/cop-core/README.md`](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/README.md) — COP core specification package (normative Architecture.md and data model);
- [`inseme/packages/cop-core/REACTIVE_COGNITIVE_EXTENSION.md`](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/REACTIVE_COGNITIVE_EXTENSION.md) — reactive cognitive extension for control-plane / data-plane packet circulation.
- Runtime implementation of the COP Bus, per-topic sub-buses, federation, Scheduler, JobScheduler and Task/Continuation helpers lives in `inseme/packages/cop-kernel` (the active substrate for Fractanet packet routing experiments in the bac-à-sable).

---

## Executive Summary

AI-assisted knowledge work increasingly crosses boundaries: humans, AI agents, command-line tools, repositories, workflow engines, publication systems, operational runtimes, governance processes, and future digital twins all need to resume and transform work started elsewhere.

Current systems often model this as a workflow, graph, orchestration layer, trace, memory, or prompt chain. These are useful, but they leave one question under-specified:

> What is the unit of cognitive work that actually circulates?

This document proposes **Cognitive Packet Switching** as an answer.

The core primitive is the **cognitive packet**: a bounded unit of cognitive work with an **envelope** for routing and a **payload** for meaning. The envelope lets a router dispatch the packet without understanding the whole content. The payload is interpreted by a competent handler: human, model, script, tool, repository, review queue, publication process, runtime, or governance process.

The decisive move is **inversion of control**. Instead of embedding AI judgment inside every tool, a tool may emit a continuation packet: “I stopped here; this judgment is missing; here are the alternatives, constraints, expected result, and resumption path.”

This makes agents replaceable handlers rather than the architecture itself.

The proposal is not tied to a single implementation substrate. The corpus already contains two complementary implementation profiles:

1. **Cogentia Commons** — the long-memory corpus/document profile, based on Git, Markdown, issues, commits, source documents, derived products, and reintegration;
2. **COP — Cognitive Orchestration Protocol** — the operational event profile, based on immutable events, durable artifacts, topics, tasks, steps, stateless agents, continuations, stores, schedulers, replay, and auditability.

“**TCP/IP for Ideas**” is the public shorthand for this proposal. It is not a literal claim that cognition obeys TCP/IP. It means: make the unit of circulation explicit, routable, resumable, inspectable, and traceable.

Compact formulation:

> Cognitive Packet Switching is a packet-switched model of knowledge work in which ideas become bounded cognitive packets, envelopes make them routable, payloads preserve meaning, continuations make them resumable, traces make them auditable, and corpus or event reintegration makes them cumulative.

---

## Virtual FractaNodes — continuity without permanent workers (2026-12-03)

Principal decision: prefer packet-based continuity over dependence on persistent
sessions and machines wherever the work permits. The durable unit is the Cognitive
Packet, not its current handler, host, or connection. A virtual FractaNode is a
logical execution environment for packets, backed by dynamically selected resident,
intermittent or opportunistic capabilities. It is an instance of the existing
[Packet/Continuation Machine](packet_continuation_machine.md), not a new protocol.

The permanence of computation does not require the permanence of its computers.
A hosted CI runner can serve as an intermittent execution locality for bounded
project work: acquire pinned resources, execute a genuine program composing
capabilities (MultiMCP, eventually Inox), persist results and any necessary
continuation, then release the machine. Reconstructible caches amortize resource
acquisition and deterministic work across runs; authoritative packet state remains
durable outside the cache. COP preserves mandate, budget, responsibility and
receipts; Magistral resolves capabilities and immutable byte custody.

For the initial implementation, a reasonably available VPS can provide
coordination and durable custody. This is a transitional placement, not a
central authority of Fractanet. Distinguish the execution locality, the
retention of reconstructible caches and the packet's current canonical
custody. Preserve per-packet authority and independent coordinators; a change
of primary requires an explicit fenced handoff, not copying a SQLite cache.
See [the Packet/Continuation Machine's placement rule](packet_continuation_machine.md#311-resident-coordination-is-a-transitional-placement-not-a-center).

TCP already transports packets but exposes connection semantics. Long-lived SSH
and other session-bound capabilities remain useful as specialized localities or
gateways; they do not define the general architecture. A live connection is not
itself a portable continuation. Only explicitly captured sufficient state can
migrate, with effects reconciled before resumption.

The existing [Sleep Cycle](../docs/corpus-sleep-cycle-monte-carlo.md) and
[GitHub Compute Fabric](https://github.com/JeanHuguesRobert/inseme/issues/116)
provide the first concrete integration path. This is a design direction, not a
claim that a distributed virtual node or portable Inox runtime is deployed.

## Crystallize — significant semantic checkpoint, not transport (2026-11-10)

CPS handles two orthogonal dimensions of work continuity:
**semantic consolidation** and **handler participation**.
`crystallize` is the existing checkpoint judgment that promotes a
materially verified or otherwise properly qualified acquired result into
its smallest justified durable Corpus/Packet representation. It does not
transport, suspend, close, claim or duplicate the packet. `park`,
`handoff` and `resume` operate on the participation/continuation side.
A handler SHOULD watch for crystallization thresholds *during* ordinary
work, not only before a handoff. When the semantic threshold is debatable,
refer the substantive judgment to the Principal instead of automatically
publicizing an uncertain result. Visibility/disclosure authority remains
independent from checkpoint recognition.

See [checkpoint discipline and proactive crystallization](ideas_to_explore_as_issues.md#41-proactive-crystallization--recognize-a-threshold-not-every-step-2026-11-10).

## Park / Handoff / Resume — converging on existing CPS primitives (2026-11-10)

**Work, not conversations, is parked, handed off or resumed.** Its durable
identity belongs to one or several existing Cognitive Packets. A conversation
is a transient handler environment and may simultaneously contribute to
several packets; changing conversations is only one instance of changing
handlers. A packet's business lifecycle and a particular handler's
responsibility for it are distinct. Neither parking a handler nor handing
off its participation closes the packet, and neither requires creating a new
judgment Continuation.

- **PARK:** reconcile and persist material work deltas in their canonical
  packets/Issue hop journals, record an actionable next step and relevant
  controls, then suspend/release *this handler's* compatible work scope.
  Other handlers and other compatible scopes may continue.
- **HANDOFF:** perform the same durable reconciliation, identify or leave
  discoverable an admissible successor, verify by-reference cold-start
  sufficiency and applicable control-plane discoverability, then transfer
  the work scope without requiring the successor to know the previous chat.
  Transfer completion and successor acknowledgement are different facts.
- **RESUME:** resolve the packet(s) from durable references and the last
  relevant hop, refresh mutable state, identify actual available handler
  capabilities, resolve applicable COP control, acquire a scoped claim
  **only where necessary**, and continue the first feasible action.
  If work changed during suspension, reconcile rather than overwrite.

**Reuse, do not fork architecture:** packet envelope/identity and source
references; existing COP `cop.packet-claim/v1` for incompatible concurrent
mutation and fencing (not for generic permission); continuation.v2 only
when a missing judgment requires it; existing Issues as canonical hop
journals, `handoff-preflight` for cold-resume verification,
`packet-relate` for tentative existing-packet association and
`continuation-placement` as advisory handler matching. Current
implementation maturity varies: the local claim prototype is not proof
of distributed lease/fencing enforcement, and lexical candidates are not
semantic identity assertions.

**Single-step user intention:** one public utterance, `park`, `handoff`
or `resume`, may orchestrate the above internal stages. The invocation
may refer to the current packet focus or a packet reference, without
creating a second canonical work-context database. Focus is a transient
pointer/projection to packet identities, not a new work object. If several
unrelated packets are plausible, preserve all in the durable reference or
surface the genuine ambiguity rather than choosing arbitrarily.

**Verified continuity is relative, not perfect transcript preservation:**
retain achieved results, governing decisions and evidence, unresolved
hypotheses, dependencies, next feasible act and acceptance/return contract.
Pass verified references instead of replaying chat history. An externally
committing effect still needs its own control-plane admission; the routing
verb itself conveys no additional authority. The source and successor
may observe different MCP tool schemas, so the successor must check the
actual *invocable* capabilities on arrival.

Suggested minimal public CPS surface (not yet implemented):
`packet park [ref|focus]`, `packet handoff [ref|focus]`,
`packet resume [ref|focus]`. These are workflow intentions over existing
packets, **not** three new packet kinds or independent persistence stores.

---

## Execution substrate, planes, and convergence — clarification (2026-11-16)

CPS builds on a **primitive continuation** mechanism rather than making every
suspension a COP-governed judgment. A primitive continuation represents a
resumable computation: its identity, dependencies, memoized intermediate
results, and the state or references sufficient to restart. It may live
entirely in RAM; it needs neither a COP mandate nor a GitHub Issue. A
**governed continuation** composes those primitives with applicable COP
mandate, budget, effect admission, and trace requirements. Governance is
**orthogonal** to execution locality and persistence. An in-process
continuation does not have to be serialized into a routable Cognitive Packet
until a genuine boundary makes materialization useful.

**Internet-like layering is explanatory, not a mandatory OSI stack**:
messaging/transport supports execution continuity; continuation primitives
support CPS work routing and handler cooperation; applications use CPS where
needed. At each scale (RAM, worker/process, host, Fractanet, federation), a
**data plane** executes and carries values, while a **control plane** decides
placement, scheduling, admission and movement; management/observation is
distinguishable from both. A packet **envelope carries control information**;
it is not itself the control plane. COP supplies an optional *governance
profile*, not the entirety of scheduling or control.

Prefer **local progress and optimistic concurrency** over global preventative
locks. Independent attempts may compute against one observed version;
versioned commits/compare-and-set reveal conflicting effects. Reconciliation
may merge compatible results, rerun only invalidated computations, retain
genuinely competing alternatives, or request a governed judgment when one
is actually required. **Optimistic locking is not by itself eventual
consistency**: eventual convergence additionally requires dissemination,
well-defined reconciliation, and appropriate failure assumptions.
Irreversible/non-idempotent external effects need a separate, narrowly
scoped exactly-once-or-reconcile *commit boundary*; do not blindly replay
them.

**Locality without captivity:** work identity, current state residence,
executing handler and authority are separate. A Side-style cached replay
can reconstitute work elsewhere without serializing a live process stack.
Persist operational continuation state locally (SQLite is a suitable host
profile), use explicit verified handoffs across localities, and retain
canonical Cognitive Packet/COP histories in their own appropriate substrate.
A global scheduler, global database, universal COP mandate or universal
claim lock is not a precondition for ordinary CPS progress.

**Generalized operational use of CPS — Principal orientation, 2026-12-22.**
Prefer the existing [Store, Process & Forward model](cogentia_continuation_packet_routing.md#31-store-process--forward--principal-decision-2026-12-03)
as the general decoupling mechanism for resumable work, including deterministic
computations and ordinary infrastructure operations. A queue is a projection
of the eligible work frontier where canonical packet state already exists,
not a second authority over its lifecycle. FIFO is one selection policy;
capability, dependencies, priority, age, deadlines and available resources
can refine it. Preserve fair selection and explicit custody. Buffering and
bounded concurrent admission allow processing capacity to vary with demand
and memory pressure; resident, shared and ephemeral executors are alternative
placements, not different work semantics. Reuse existing schedulers, claims
and receipts. Do not packetize every local function call or mandate every
pure computation: materialize at useful temporal, locality or effect
boundaries. See [Living Code, continuity of work](living_code.md#52-continuité-du-travail-et-disponibilité-des-processus--orientation-du-principal-2026-12-22)
and the existing operational work in [Operium #82](https://github.com/JeanHuguesRobert/operium/issues/82)
and [#87](https://github.com/JeanHuguesRobert/operium/issues/87).

See [Locality Principle](locality_principle.md),
[Packet/Continuation Machine](packet_continuation_machine.md) and
[Fractanet](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md).

---

## Abstract

Most current workflow systems model AI-assisted work as pipelines, graphs, orchestrators, agents, tasks, traces, or durable execution states. These are useful but incomplete. They often leave underspecified the unit of cognitive work that must circulate through the system.

This paper proposes **Cognitive Packet Switching** as a minimal protocol layer for such circulation.

The core idea is simple: treat ideas broadly understood — claims, objections, decisions, tasks, proofs, methods, mandates, continuations, and transformation requests — as **bounded cognitive packets**. Each packet carries an **envelope** for routing and a **payload** for meaning. The envelope can be read by routers without interpreting the whole payload. The payload is handled by a competent human, artificial agent, script, tool, repository, runtime, or publication process.

The proposed layer does not replace workflow engines, agent protocols, tracing systems, Git repositories, event buses, operational runtimes, or human judgment. It defines the semantic unit that can move through them.

---

## Keywords

Cognitive Packet Switching; TCP/IP for Ideas; cognitive packets; continuations; agent orchestration; inversion of control; envelope and payload; routable ideas; human-AI cooperation; Generalized Packet Networks; Fractanet; Cogentia; Cogentia Commons; COP; Cognitive Orchestration Protocol; workflow systems; traceability; corpus reintegration; event orchestration.

---

# 1. The problem

AI-assisted knowledge work often fails in a mundane way:

> The next actor does not know exactly what should be continued.

The next actor may be a human, an AI agent, a local script, a command-line tool, a workflow engine, a GitHub issue, an event bus, a runtime, a publication process, a reviewer, an archive, a governance process, or a future digital twin.

The failure is rarely only a lack of memory. It is a failure of **resumability**.

A summary may say what happened.  
A trace may record what happened.  
A task may request what should be done.  
A workflow graph may define where execution should go.  
A prompt may instruct an agent.

But none of these, by itself, guarantees that another actor can correctly continue the work.

The missing object is a bounded, transmissible, inspectable unit of cognitive work.

---

# 2. From workflows to packets

Most workflow systems begin with the process:

```text
step A → step B → step C
```

Most agent orchestration systems begin with agents:

```text
agent A → tool B → agent C → memory D
```

Cognitive Packet Switching begins with the packet:

```text
packet → router → handler → packet
```

In a pipeline, the path is primary.  
In an agent graph, the agents are primary.  
In a packet-switched cognitive system, the packet is primary.


But a cognitively correct hop requires more than delivery to a capable handler.

A routed packet carries work in the cognitive data plane. The receiving handler must also be able to resolve and activate the **relevant control plane**: the mandate, local rules, method constraints, provenance requirements, review thresholds, stop conditions, and other governance that must guide the next act.

Thus:

```text
packet
→ router
→ handler with required capability
+ resolvable applicable control plane
→ control activation
→ governed handling
→ packet / result
```

Compact invariant:

> **A cognitive packet is not correctly routed merely because it reaches a capable handler. The hop is complete only when the applicable control plane can be resolved and activated for the next cognitive act.**

**Independent dimensions:** the handler’s technical capability belongs to the data-plane routing question; the applicable mandate and budget belong to the control-plane admission question. A missing mandate does not mean that the capability is absent, and a matching capability does not imply authority. Routing and dispatch must report these failures separately and enforce the latter at the semantic effect boundary. See [Capability/Authority ↔ Control/Data Planes](capability_authority_control_data_planes_2026-11-10.md).

This is the routing projection of the FractaCognition coupling:

```text
data plane    ↔ cognition
control plane ↔ metacognition
```

The router need not copy every rule into every packet. Under Minimum Sufficient Locality, the envelope may instead carry stable references or enough locality information for the receiving handler to resolve the relevant control plane. By-copy transmission remains appropriate when those references would not be reliably dereferenceable.

This yields a useful distinction:

```text
packet delivered
≠ packet resumable
≠ packet governed

resumable governed hop
= payload reachable
  + capability available
  + applicable control resolvable
  + control activated
  + return / continuation contract available
```

The packet carries enough structure to be routed, resumed, transformed, rejected, archived, criticized, or reintegrated into a corpus or event substrate.

---

# 3. Generalized packet premise

This document builds on the broader idea of **Generalized Packet Networks**.

A generalized packet is:

> a bounded unit of operational usefulness that occupies constrained resources.

A generalized network is:

> a structure that stores, routes, transforms, delays, amplifies, prioritizes, or governs packets.

This abstraction applies across different substrates only with discipline. A data packet is not an energy packet. A vote is not a parcel. A mandate is not a prompt. A cognitive packet is not a TCP/IP packet.

The point is not physical identity.  
The point is operational recurrence.

Across many domains, useful units circulate through constrained networks.

**Cross-domain research correspondence (20 November 2026).** The ERC Synergy [SAFEr Grid project](https://cordis.europa.eu/project/id/101166783/results) and [Schwarz et al. (2026)](https://doi.org/10.1038/s44287-025-00256-5) apply store-and-forward buffering and routing to asynchronous *electrical* subgrids. This is an instructive, independently pursued physical-domain instance of the recurrence discussed in [Generalized Packet Networks](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/generalized_packet_networks.md), **not** a CPS implementation or evidence that cognitive work obeys electrical-network constraints. CPS concerns resumable, semantically typed work packets, mandates and accountable agent handoffs; energy-router control remains a distinct domain.

In cognitive work, the useful unit is an idea in a broad operational sense.

---

# 4. What counts as an idea?

In this document, “idea” is used broadly.

An idea is not only an abstract concept. It may be a claim, intuition, objection, decision, question, proof fragment, task, method, mandate, narrative fragment, continuation, transformation request, publication draft, correction, warning, route, control signal, or failure report.

The common property is not philosophical abstraction. The common property is operational boundedness.

An idea, in this sense, is:

> a bounded unit of cognitive usefulness that can be formulated, transmitted, routed, resumed, criticized, transformed, executed, or reintegrated.

This is the meaning of “TCP/IP for ideas”: not a literal network protocol, but a minimal protocol layer for the circulation of bounded cognitive work.

---

# 5. Cognitive packets

A **cognitive packet** is a structured unit of cognitive work designed to be transmitted between humans, artificial agents, tools, repositories, runtimes, or publication processes.

It has two layers:

```text
cognitive packet
├── envelope
└── payload
```

The **envelope** contains routing and protocol metadata that can be inspected without interpreting the whole content.

The **payload** contains the cognitive work itself.

The envelope may contain:

- packet kind;
- transmission mode;
- origin;
- provenance;
- status;
- routing target;
- context reference;
- trace references;
- risk level;
- expected handler type;
- validation requirements;
- fallback route;
- durability / freshness / pressure hints.

The payload may contain:

- claim;
- objection;
- continuation;
- decision;
- hypothesis;
- evidence;
- task;
- method;
- transformation request;
- operation;
- control instruction;
- failure report;
- publication draft.

The envelope routes.  
The payload means.

---

# 6. Routing, continuations, and inversion of control

The central routing principle is:

> A cognitive router should not need to understand the whole payload. It should know where the packet can go next.

A router may inspect:

```yaml
packet_kind: continuation
status: active
route_to: technical_review
risk_level: medium
context_mode: copy
```

without interpreting the full intellectual content of the continuation. The handler then interprets the payload.

This enables **inversion of control**.

The weak pattern is:

```text
tool → embedded AI API → hidden judgment → tool continues
```

The stronger pattern is:

```text
tool → continuation packet → external judgment → structured result → tool resumes
```

The tool does not need to know which model, human, script, runtime, or future system will supply the missing judgment.

It only needs to expose:

- where it stopped;
- why deterministic computation is insufficient;
- what alternatives exist;
- what constraints apply;
- what result schema is expected;
- how to resume;
- what risks exist if resumption is incorrect.

This makes intelligence replaceable.

A continuation is therefore not merely a summary. It is the resumable form of unfinished cognitive work.

A continuation packet should answer:

```text
What is being continued?
Where did the work stop?
What has already been decided?
What assumptions remain active?
What constraints must be preserved?
What result is expected?
What would count as invalid resumption?
What should happen next?
```

Summary compresses the past.  
Continuation enables future action.

---

# 7. Cognitive routers

A **cognitive router** is any actor or mechanism that dispatches cognitive packets based on their envelope.

It may be:

- a human editor;
- an AI agent;
- a CLI tool;
- a GitHub issue workflow;
- a local script;
- a repository index;
- a publication queue;
- an event bus;
- a scheduler;
- a control-plane runtime;
- a governance process;
- a future agent orchestration runtime.

A router may receive, inspect, validate, queue, route, reject, escalate, archive, split, merge, transform, mark stale, request by-copy context, or produce successor packets.

A router does not need to be omniscient.

Its competence is not full understanding.  
Its competence is correct dispatch.

---

# 8. Agents as handlers

In this model, agents are not the architecture.

Agents are handlers.

A handler is any actor capable of interpreting and acting on a declared payload kind.

Examples:

| Handler type | Payload kind |
|---|---|
| critic | objection, weakness, falsification |
| researcher | source request, evidence packet |
| editor | transformation request, publication draft |
| engineer | technical continuation, failure report |
| legal reviewer | legal-risk packet |
| human principal | decision, mandate, approval |
| archive agent | provenance, trace, classification |
| router | envelope inspection, dispatch |
| publication agent | derived product request |
| runtime agent | operation, event, continuation, control packet |

The practical consequence is:

> Agent orchestration should start with routable cognitive packets, not with agents.

Agents can change.  
Models can change.  
Tools can change.  
Repositories can move.  
Runtimes can be replaced.  
The packet remains the stable unit of work.

### 8.1 The Hop redefined: from monolithic agent to dynamic capability array (RAIX)

A classical or naive reading of packet switching might assume that each routing step ("hop") dispatches a packet to a single monolithic agent or fixed processor.

As formalized in *The Network is the Learning Computer* ([`the_network_is_the_learning_computer.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/the_network_is_the_learning_computer.md)) and its RAIX capability-array addendum:

> **A hop is not necessarily a single processor; it can be a temporarily composed capability array.**

Rather than routing to an isolated agent, the cognitive router can bind a temporary spatial or systolic cluster of complementary capabilities $C_1, \ldots, C_n$ (e.g., deterministic real-time MCU, neural NPU, edge SBC, frontier reasoning model) whose collective capacity is functional rather than scalar:

$$
C_{\text{collective}}(T) = F_T(C_1, \ldots, C_n)
$$

The target is super-additivity ($G_{\text{RAIX}}(T) > 1$), where the synthesized array achieves tasks that no individual processor nor simple parallel replication could accomplish.

Crucially, the telemetry and trace residue generated as the packet traverses this temporary array return to the originating authority (Ithaca / Ithaque). Through continuous assimilation, the network learns and refines future composition and routing policies:

$$
\text{packets} \longrightarrow \text{telemetry} \longrightarrow \text{policy update (Ithaca)} \longrightarrow \text{improved future arrays}
$$

The network itself thus becomes an evolving Learning Computer, where hops are dynamically synthesized arrays rather than static destinations.

### 8.2 Incarnations, forks, and mission packets

A Cognitive Packet should not be identified with one permanent material or digital carrier. The packet's stable continuity may survive changes of incarnation when identity, provenance, state and resumption references remain explicit.

Candidate incarnations include:

```text
URL / durable reference
digital artifact
printed object
QR- or NFC-addressable physical object
other substrate-specific carrier
```

This introduces several distinct operations that MUST NOT be collapsed conceptually:

```text
MATERIALIZE       logical packet → physical incarnation
DEMATERIALIZE     physical incarnation → durable digital/reference form
CLONE / FORK      create a newly identified descendant
ASSIGN            associate or reference a mission
HANDOFF           change carrier or handler
HANDLE            interpret and act on the payload
```

A fork of an incarnation does not imply a fork of content or mission. Conversely, a mission can be forked or shared without copying the same physical carrier.

A mission can itself be represented as a Cognitive Packet:

```text
incarnation P381 ─┐
incarnation P382 ─┼──→ mission packet M72
incarnation P383 ─┘
```

This preserves the existing control/data-plane separation. Routing may inspect envelope-level identity, mission references, policy, capability requirements and admissible next hops; payload interpretation remains the responsibility of the selected handler.

A human may therefore serve only as a transport or handoff capability without becoming the cognitive handler. An AI may handle a cognitive payload without moving any physical incarnation. An object may carry a stable packet reference without identifying its current holder.

Candidate invariants:

> **A support is not a packet.**

> **A packet may change incarnation without losing its logical continuity.**

> **A fork of incarnation does not imply a fork of content or mission.**

> **Packet identity does not require holder identity.**

These claims are intentionally weaker than a protocol specification and require further Reality Tests across materially different substrates.

---

# 9. Packet-switched cognitive work

A classical linear model of knowledge production looks like this:

```text
idea → draft → final publication
```

A packet-switched model looks more like this:

```text
intuition
→ fragment
→ cognitive packet
→ critique
→ revision
→ source document
→ derived product
→ public feedback
→ corpus reintegration
→ new continuation
```

A more operational model may look like this:

```text
event
→ packet
→ router
→ handler
→ artifact
→ continuation
→ event
```

The difference matters.

Linear workflow tends toward premature closure. Packet-switched workflow preserves alternatives, objections, branches, transformations, runtime events, and future continuations.

In this model, a publication is not the end of the process. It is one delivery form. A runtime artifact is not the end either. Feedback, events, traces, and failures may generate new packets, which may return to the corpus or continue through an operational event substrate.

The system becomes cumulative only if packets are reintegrated somewhere durable.

---

# 10. Two implementation profiles

Cognitive Packet Switching is not tied to one persistence substrate.

The present corpus contains at least two different implementation profiles.

## 10.1 Corpus/document profile — Cogentia Commons

In the corpus/document profile, cognitive packets circulate through a versioned knowledge substrate: Git repositories, Markdown source documents, GitHub Issues, commits, review prompts, objections, derived products, and reintegration notes.

This profile is slow, asynchronous, cumulative, and publication-oriented.

Its strength is long memory.

It is suitable for:

- source documents;
- working papers;
- objections;
- public notes;
- derived products;
- corpus reintegration;
- slow review and critique;
- traceable intellectual genealogy;
- code produced as a derived product.

In this profile, the network is made operational by persistence, versioning, backlinks, issues, explicit continuation packets, and public reintegration.

Cogentia Commons asks:

> How can cognitive work survive, be reviewed, become source, generate derived products, and return to the corpus?

## 10.2 Operational/event profile — COP

In the operational/event profile, cognitive packets circulate through **COP — Cognitive Orchestration Protocol**.

COP provides a protocol surface for durable cognitive processes based on immutable Events, durable Artifacts, Topics, Tasks, Steps, stateless Agents, Continuations, event transport, stores, schedulers, replay, and auditability.

This profile is suitable for operational orchestration, process control, human-in-the-loop systems, multi-agent runtime coordination, and potentially live or near-live applications where packets must be routed through an event substrate.

Its strength is operational responsiveness.

COP asks:

> How can cognitive work be represented, ordered, persisted, replayed, audited, and coordinated across runtime systems?

The current COP corpus prioritizes asynchronous, event-driven, strongly traceable orchestration. Reactive or live applications require runtime profiles and remain distinct from the core protocol.

## 10.3 Same principle, different temporal scales

The two profiles do not compete.

They instantiate the same packet-switching principle at different temporal and operational scales:

| Profile | Substrate | Time scale | Main strength |
|---|---|---|---|
| Cogentia Commons | Git, Markdown, issues, commits, documents | slow / cumulative | memory, publication, genealogy |
| COP | events, artifacts, topics, tasks, steps, continuations | async / operational / potentially live | orchestration, replay, auditability |

Cogentia Commons is the long-memory document profile.  
COP is the operational event profile.

Both instantiate Cognitive Packet Switching.

---

# 11. Corpus and event reintegration

A cognitive packet-switching system requires memory.

Without memory, packets circulate but do not accumulate.

A versioned corpus provides:

- canonical source documents;
- provenance;
- revision history;
- objections;
- decisions;
- derived products;
- reintegration points;
- traceability;
- continuity across sessions;
- resistance to context-window loss.

An event substrate provides:

- immutable event logs;
- durable artifacts;
- topic-local ordering;
- task and step context;
- continuation resumption;
- causal links;
- replay;
- auditability;
- operational coordination.

These two memory forms are complementary.

The corpus preserves meaning over long intellectual cycles.  
The event substrate preserves causality over operational cycles.

Cognitive Packet Switching needs at least one durable reintegration substrate. In richer systems, it may need both.

---

# 12. Derived products

A derived product is a transformation of source material for a particular audience, medium, or operational use.

Examples include Hacker News posts, Substack articles, Facebook posts, GitHub issues, technical READMEs, legal memos, public speeches, grant applications, prompt contracts, CLI tutorials, executable code, runtime schemas, and operational profiles.

A derived product may be faithful without being complete.

This is important. A short public post about “TCP/IP for Ideas” should not require the reader to digest the entire source corpus. Instead, it should expose one route through the source material.

A good derived product is therefore:

```text
self-contained
traceable
audience-specific
faithful to source
clear about non-claims
able to generate feedback packets
```

---

# 13. Governance note: capacity and obscurity

Although this document is technical in form, its implications are not limited to AI workflows.

A system that cannot route, resume, audit, and attribute cognitive work remains vulnerable to opacity. Decisions disappear into conversations, tools, undocumented judgments, untraceable summaries, transient runtime calls, or institutional memory loss.

This connects Cognitive Packet Switching to two broader notions developed elsewhere in the corpus:

- **Autonomy of Capacity**: autonomy should be measured by what a person, institution, or territory can actually do, verify, transmit, and continue.
- **Impunity by Obscurity**: when acts, judgments, transformations, and responsibilities are not traceable, responsibility becomes difficult to assign and capture becomes easier to hide.

Cognitive Packet Switching does not solve governance by itself. It provides a technical and procedural layer through which cognitive acts can become more explicit, routable, attributable, and contestable.

---

# 14. Minimal example

A minimal cognitive packet might look like this:

```yaml
packet_kind: continuation
status: active
origin: draft_note
route_to: technical_review
context_mode: copy
risk_level: medium

envelope:
  protocol: cognitive_packet.v0
  provenance:
    source_documents:
      - "generalized_packet_networks.md"
      - "cognitive_packets.md"
      - "agent_resumable_cli.md"
      - "pipeline.md"
  routing:
    preferred_handler: "technical critic"
    fallback_handler: "human reviewer"

payload:
  object: "TCP/IP for Ideas"
  current_state: >
    We propose cognitive packet switching as a protocol layer
    for routing resumable cognitive work across humans, agents,
    tools, repositories, runtimes, and publications.
  decisions:
    - "Use TCP/IP as analogy, not identity."
    - "Keep the public version self-contained."
    - "Treat agents as replaceable handlers, not as the architecture."
  open_questions:
    - "Is the minimal schema too heavy?"
    - "Can routers safely dispatch packets without reading payloads?"
    - "How should failed continuations be represented?"
  next_action: >
    Produce a critical review focused on novelty, prior art,
    overclaiming, and implementation feasibility.
  resumption_risks:
    - "Confusing analogy with literal TCP/IP."
    - "Overstating novelty."
    - "Underexplaining how routing decisions are made."
```

A minimal operational packet may look like this:

```json
{
  "eventType": "cop.packet.created",
  "topic": "topic:example",
  "task": "task:review",
  "step": "step:technical-critique",
  "packet": {
    "envelope": {
      "packetKind": "continuation",
      "routeTo": "technical-review",
      "riskLevel": "medium",
      "trace": {
        "cause": "event:previous",
        "correlationId": "corr:example"
      }
    },
    "payload": {
      "object": "TCP/IP for Ideas",
      "nextAction": "Review novelty and implementation feasibility"
    }
  }
}
```

The examples show the same architecture across two substrates:

```text
envelope     → route
payload      → interpret
continuation → resume
trace        → audit
```

---

# 15. Relationship to existing systems

Cognitive Packet Switching does not replace existing systems.

It is compatible with:

- workflow engines;
- agent frameworks;
- durable execution systems;
- command-line tools;
- Git repositories;
- issue trackers;
- event buses;
- schedulers;
- process-control runtimes;
- document management systems;
- publication platforms;
- human editorial processes.

Its claim is narrower:

> These systems still need a semantic unit of cognitive circulation.

A workflow engine may execute steps.  
An agent framework may call tools.  
A trace system may record events.  
A repository may store documents.  
An event bus may carry operational events.  
A publication platform may distribute text.

A cognitive packet defines what cognitive work is being moved, resumed, transformed, executed, or reintegrated.

---

# 16. Non-claims

This document does not claim that Cognitive Packet Switching is literally TCP/IP.

It does not claim that cognitive work obeys the same laws as data networking.

It does not claim that all ideas should be packetized.

It does not claim to replace human judgment.

It does not claim to replace workflow engines, agent protocols, orchestration frameworks, Git repositories, or event substrates.

It does not claim complete novelty. It builds on continuations, message passing, workflow callbacks, human-in-the-loop systems, software design patterns, packet switching, Git-based versioning, event sourcing, durable execution, and agent-tool protocols.

It does not claim that envelope-based routing is always safe. Some packets may require payload inspection before routing. Some packets may be malformed, hostile, stale, incomplete, or misleading.

It does not claim that COP is already a mature real-time runtime. COP is a protocol and data model; reactive or live systems require runtime profiles and implementation work.

It does not claim that packet structure validates packet truth.

A well-formed packet may still contain false claims.

---

# 17. Failure modes

Cognitive Packet Switching introduces its own risks.

## 17.1 Over-packetization

Not every thought deserves a packet. Some work is too fluid, private, affective, or exploratory to be immediately formalized.

## 17.2 False routability

A packet may appear routable while lacking enough context for safe handling. This is especially dangerous when context is referenced but not actually available.

## 17.3 Router overreach

A router may silently interpret payloads while pretending only to inspect envelopes. This creates hidden judgment.

## 17.4 Schema bureaucracy

The packet format may become too heavy, discouraging use. A minimal useful schema is preferable to an exhaustive one.

## 17.5 Stale packets

A packet may remain structurally valid while its context, assumptions, route, or operational event state has expired. Freshness must be explicit.

## 17.6 Agent capture

If only one model or vendor can process the packets, the protocol is contaminated. Handler replaceability is a soundness condition.

## 17.7 Loss of responsibility

If agents route and transform packets without attribution, traceability collapses. Every meaningful action should remain attributable.

## 17.8 Runtime/corpus mismatch

A packet produced in a fast operational event substrate may not be suitable for long-term corpus reintegration without condensation, review, or transformation.

Conversely, a corpus document may be too slow or too large for operational orchestration without a derived runtime packet.

---

# 18. Implementation sketch

A minimal implementation does not require a full platform.

## 18.1 Corpus/document implementation

A first corpus implementation can use:

- Markdown;
- YAML frontmatter;
- JSON packets;
- Git repositories;
- GitHub Issues;
- CLI commands;
- static indexes;
- human review;
- ordinary copy/paste.

Minimal commands might include:

```bash
cogentia packet create
cogentia packet inspect
cogentia packet route
cogentia packet resume
cogentia packet archive
cogentia packet derive
cogentia packet reintegrate
```

Consolidation note, 2026-06-09: these `packet` commands describe a possible packet-facing CLI layer, not the current `scripts/cogentia.js` v2 surface. The current CLI implements corpus navigation and verification (`docs`, `corpus`, `state`, `git`) plus explicit external judgment through `cogentia.continuation.v2`. Packet commands should be introduced only after the minimal routing schema and resumption contract stabilize.

## 18.2 Operational/event implementation

A first operational implementation can use:

- immutable events;
- durable artifacts;
- task / step identifiers;
- continuation descriptors;
- event bus;
- store;
- scheduler;
- replay and audit logs;
- stateless agents.

Minimal operations might include:

```text
emit packet event
project packet state
route packet
suspend continuation
resume continuation
store artifact
record causal link
replay topic
audit decision path
```

The first useful implementation should be boring.

If the protocol cannot work with Markdown, JSON, Git, copy/paste, and ordinary event logs, it is probably too complex.

---

# 19. Design principles

| Principle | Meaning |
|---|---|
| Packets before agents | Do not start with agent identity. Start with the unit of work. |
| Envelope before payload | Inspect kind, origin, route, risk, freshness, and durability before interpreting meaning. |
| Continuation before summary | The goal is not only to describe the past, but to enable correct resumption. |
| Replaceable handlers | A handler may be a human, model, script, tool, institution, runtime, or future digital twin. |
| Traceable transformations | Every significant transformation should leave a trace. |
| Durable reintegration | Important results should return to a versioned source layer, an event substrate, or both. |
| Profile-aware implementation | Slow corpus workflows and operational event flows instantiate the same principle under different constraints. |
| Self-contained derived products | Public derivatives should be readable without forcing the whole source corpus on the reader. |
| Protocol humility | Packet structure makes content more inspectable, not automatically true or safe. |

---

# 20. Open questions

1. What is the minimal useful schema for a cognitive packet?
2. Which fields belong in the envelope and which belong in the payload?
3. When must a router inspect payload content before dispatch?
4. How should packet freshness be represented?
5. How should failed continuations be recorded?
6. How should malicious or misleading packets be handled?
7. Can packet routing be made explainable without becoming too heavy?
8. What is the relation between cognitive packets and existing agent protocols?
9. What is the relation between cognitive packets and workflow engine state?
10. What belongs to Cogentia Commons, and what belongs to COP?
11. How should fast operational packets be reintegrated into the long-memory corpus?
12. Can a Git-based implementation scale far enough before a dedicated runtime is needed?
13. How should human responsibility be preserved when agents route or transform packets?
14. Can derived products reliably produce feedback packets for corpus reintegration?

Consolidation note, 2026-06-09:

- The Git/corpus profile is now materially implemented through `scripts/cogentia.js` v2 for document inventory, source/derived role inspection, generated navigation views, gaps, corpus verification, and external-judgment continuations.
- The operational/event profile is being exercised in `inseme/packages/cop-kernel` through SubBus, federation, topic-aware scheduling, packet creation, and a reactive router-agent demo with a lightweight capability registry.
- The missing bridge is still the packet-facing layer: schema validation, `packet route`, failed-continuation semantics, security policy, and reintegration from operational packets back into the long-memory corpus.
- The open questions above should therefore be read as stabilization targets for that bridge, not as evidence that the corpus/document layer is unimplemented.

---

# 21. Transformation Map

| Source element | Transformation in this document |
|---|---|
| Generalized Packet Networks | Recast as the abstract framework from which cognitive packets derive. |
| Cognitive Packets | Elevated from envelope/payload format to the unit of cognitive switching. |
| Agent-Resumable CLI | Generalized from CLI continuation to inversion of control for agent orchestration. |
| Cogentia Pipeline | Reframed as packet-switched cognitive work rather than a linear workflow. |
| Cogentia identity document | Integrated as the broader framework of corpus, traceability, and replaceable agents. |
| Cogentia Commons | Identified as the corpus/document implementation profile of Cognitive Packet Switching. |
| COP | Identified as the operational/event implementation profile of Cognitive Packet Switching. |
| COP Reactive Cognitive Extension | Interpreted as a control-plane / data-plane path toward reactive packet circulation. |
| Autonomy of Capacity | Connected through the ability to route, resume, verify, and continue cognitive work. |
| Impunity by Obscurity | Connected through the need to make cognitive acts attributable and contestable. |
| Public phrase “TCP/IP for Ideas” | Treated as a shorthand and future derived product, not as a literal technical claim. |

---

# 22. Self-evaluation

| Criterion | Evaluation | Comment |
|---|---|---|
| Self-contained readability | Strong | The reader can understand the argument without reading the whole corpus. |
| Corpus fidelity | Strong | The document integrates existing source documents without contradicting them. |
| Technical clarity | Good | Envelope/payload, router/handler, continuation, and implementation-profile distinctions are explicit. |
| Novelty discipline | Good | Non-claims reduce overclaiming; prior-art mapping remains incomplete. |
| Implementation readiness | Stronger (2026-06 restart) | Two implementation profiles identified: Git/corpus and COP event. Key COP switching substrate (SubBus + per-topic + federation + interest propagation, topic-aware COPJobScheduler/Task helpers) in cop-kernel and exercised in bac-à-sable. 2026-06 work: SubBus listener hygiene + proper async delivery (no leaks, reliable routed chains), `resetForTest()` + auto-reset in pipeline (schedulers, jobSchedulers, new CapabilityRegistry) to prevent timer/pending accumulation, `asCognitivePacket` improvements (defaults, validation, cop.packet.created emission), reactive subscribing "Cogentia router agent" demo (`cognitive-packet-router-demo.js`) that also wires a lightweight `CapabilityRegistry` stub for `requiredCapability` decisions (still envelope-only). See `inseme/packages/cop-kernel/docs/SESSION_RESUME_cognitive-packet-router-2026-06.md` + compatibility report. Conceptually aligned and operationally advancing the switching layer while actively avoiding technical debt. |
| Public usability | Strong | “TCP/IP for Ideas” is memorable if kept as analogy, not identity. |
| Governance relevance | Good | Capacity and obscurity links are present but do not dominate the technical paper. |
| Risk handling | Good | Failure modes now include runtime/corpus mismatch. |
| Next derivation potential | Strong | The document can generate HN, Substack, schema, issue-template, and COP-profile derivatives. |

---


# 23. Core formulation

The compact formulation is:

> Cognitive Packet Switching is a packet-switched model of knowledge work in which ideas become bounded cognitive packets, envelopes make them routable, payloads preserve meaning, continuations make them resumable, traces make them auditable, and corpus or event reintegration makes them cumulative.

Or shorter:

> **TCP/IP for ideas: a minimal protocol layer for routing resumable cognitive work.**

---

# 24. Conclusion

AI-assisted work does not only need better agents.

It needs better units of circulation.

If cognitive work continues to move as informal prompts, fragile summaries, hidden traces, opaque tool calls, transient events, vendor-specific memories, and unintegrated runtime artifacts, agent orchestration will remain brittle.

Cognitive Packet Switching proposes a different primitive:

```text
routable cognitive packets
handled by replaceable agents
preserved in a durable substrate
continued through explicit continuations
```

That durable substrate may be a long-memory corpus, an operational event system, or both.

The goal is not to automate thought away.

The goal is to make thought transmissible, criticizable, resumable, operational, and accountable across humans, agents, tools, repositories, runtimes, and publications.

The network gives topology.  
The packet gives operation.  
The continuation gives future.  
The trace gives accountability.  
The corpus gives memory.  
The event substrate gives causality.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Des réseaux aux capacités : continuités et ruptures dans un parcours technique et civique](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/continuite_autonomie_reseaux_representation_coordination.md)
- [Rendre capable — noyau doctrinal provisoire](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/noyau_doctrinal_rendre_capable.md)
- [Agent Navigation Guide (Context Server)](../docs/agent_context_server.md)
- [Agents, travaux, Turns et observation — continuité cognitive gouvernée](agent_work_turn_metacognition.md)
- [Capability and Authority as Orthogonal Data and Control Planes](capability_authority_control_data_planes_2026-11-10.md)
- [Code Vivant (Living Code)](living_code.md)
- [Cogentia](../COGENTIA.md)
- [Cogentia](../README.md)
- [Concept Index — cogentia](concepts.md)
- [Continuations and Cognitive Packets — early agent briefing](../docs/continuations_and_cognitive_packets_for_agents.md)
- [FractaCognition — Carte, Territoire et co-développement de COP](fractacognition_carte_territoire_cop.md)
- [Fractalisation — Une méthode de composition scalable des capacités d'agir](fractalisation_method_hypothesis_2026-11-02.md)
- [FractaXXXX — A Generative Grammar of Possibilities](fractaxxxx.md)
- [Informational Gravity — Contextual Attraction for Cognitive-Packet Routing](informational_gravity.md)
- [Operational Stance](operational_stance.md)
- [Packet/Continuation Machine — distributed branching computation model](packet_continuation_machine.md)
- [Research Index — Cogentia](index.md)
- [The Cogentia Commons Living Corpus](cogentia_commons_living_corpus.md)
- [For researchers](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/docs/for-researchers.md)
- [Fractanet — Generalized Control Planes for Heterogeneous Packet Networks](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md)
- [COOP — Tutorial and Near-Specification](https://github.com/JeanHuguesRobert/inseme/blob/main/research/coop_tutorial.md)
- [COP Zero Draft — Mission-Bearing Cognitive Packet Kernel](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_zero_draft.md)
- [COP/Accounting — Resource, Budget, Mandate, and Ledger Semantics](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_ACCOUNTING.md)
- [Corpus Start Here — Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)
- [Jean Hugues Noël Robert, baron Mariani](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/README.md)
- [L’Ère des Robots](https://github.com/JeanHuguesRobert/ubikia/blob/main/publications/2026-12-21-ere-des-robots.substack.md)
- [L’Ère des Robots — description du document-source](https://github.com/JeanHuguesRobert/ubikia/blob/main/publications/2026-12-21-ere-des-robots.source.md)
<!-- END_AUTO: backlinks -->

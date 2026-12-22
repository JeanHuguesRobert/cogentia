---
title: "Cognitive Packet Closure and Packet-Native Semantics"
subtitle: "Granularity, causal continuity, placement, effects, and the requirements that emerge when packets become the primary unit of cognitive work"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica, France"
date: "2026-08-25"
last_modified_at: "2026-12-22"
version: "0.7"
status: "working-paper — working source note"
license: "CC BY-SA 4.0"
language: "en"
document_role: "source"
document_kind: "research-note"
visibility: "public"
lifecycle_state: "working"
methodology:
  - "Second Method"
  - "Reactive Corpus"
  - "Cognitive Packet Switching"
related_documents:
  - "research/cognitive_packets.md"
  - "research/cognitive_packet_switching.md"
  - "research/documents_as_cognitive_packets.md"
  - "research/semantic_propagation_rule.md"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/Architecture.md"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/src/packet.ts"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_MANDATED_AGENT_SECURITY.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/the_network_is_the_learning_computer.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/jhn_architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/logique_capacitaire_jhr_forth_linkos_fractanet.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics_of_compute.md"
tags:
  - cognitive-packets
  - cognitive-packet-switching
  - packet-closure
  - continuation
  - call-cc
  - packet-granularity
  - causal-frontier
  - packet-placement
  - packet-store
  - event-effect-event
  - effect-intent
  - reactive-corpus
  - jhn-architecture
  - distributed-cognition
  - deterministic-replay
  - side-js
  - l8-tasks-steps
update_policy: "UP-DEFAULT-REVIEWED"
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
changelog:
  - "v0.1 (2026-08-25) — initial formalization of Packet Closure and packet-native semantics."
  - "v0.2 (2026-08-26) — clarified that Closure is relative to a declared admissible-handler environment; separated self-bootstrap from closure conformance; decomposed ambiguous lifecycle `forget`."
  - "v0.3 (2026-09-05) — Integrates VM native closures vs serialized closures (l8) and deterministic replay substitution of serialized state (side.js), linked to master architectural sources (Issue #55)."
  - "v0.5 (2026-09-23) — records bounded cross-provider evidence from inseme#91: a GitHub Issue plus repository references materialized sufficient state for active Codex resume and later terminal Grok resume without predecessor-private session state; no new Packet primitive is inferred."
  - "v0.6 (2026-10-24) — clarifies that l8 and l9 decompose work within one process address space; portable cross-process continuation is a later generalization."
  - "v0.7 (2026-12-22) — preserves the Principal's cognitive coagulation intuition, accounting analogy and bounded Cognitive Backup reality-test conclusions; candidate research, not a new normative protocol."
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# Cognitive Packet Closure and Packet-Native Semantics

## 1. Status

This note records concepts that emerged from implementation and comparison work around Cognitive Packets, COP, the Reactive Corpus, *The Network is the Learning Computer*, and JHN Architecture.

The important methodological observation is that the concepts below were not introduced primarily to enrich a vocabulary. They repeatedly become necessary once the **packet** is treated as the primary unit of cognitive work.

The working hypothesis is therefore:

> **Packet-centric cognition has structural requirements. Closure, identity, lineage, placement, routing, effects, receipts, return, assimilation and lifecycle are not optional decorations; they are consequences of making cognitive work independently movable and continuable.**

The exact schemas remain provisional. The architectural pressures are the object of this note.

---

## 2. From continuation to Packet Closure

A continuation represents what remains of a computation.

In languages exposing `call/cc` or related continuation primitives, capturing a continuation is comparatively cheap conceptually because the continuation normally remains inside a runtime that already has access to the relevant process memory, code, bindings and execution conventions.

The runtime shares an implicit memory universe with the continuation.

Cognitive Packet Switching removes that assumption.

A packet may:

- leave the process that created it;
- leave the machine that created it;
- cross a network partition;
- wait for an arbitrary duration;
- move between heterogeneous runtimes;
- be handled by a human, program, LLM, institution or future system;
- survive replacement of its original provider;
- move through several storage technologies;
- return to an Ithaca that may itself have evolved.

The missing notion is **Packet Closure**.

### 2.1 Definition

> **Packet Closure is the condition under which, relative to a declared admissible-handler class and shared execution environment, a Cognitive Packet carries or can verifiably materialize the complete set of information required for a handler to continue the packet without reconstructing undocumented private context.**

Closure is therefore relational rather than absolute.

A useful notation is:

\[
Closed(p,h,E)=true
\]

where:

```text
p = the Cognitive Packet / Capsule being resumed
h = an admissible handler
E = the declared shared execution environment
```

`E` may legitimately include documented and reachable conventions such as:

```text
protocol version
schemas
handler contract
resolver rules
shared Corpus
public instructions
installed declared Skills
standard runtime / ABI conventions
```

Closure MUST NOT silently depend on:

```text
the previous handler's private session memory
untracked local notes
undocumented conversational context
unstated author intention
private conventions not declared by the packet or environment
```

This distinction matters because a zero-knowledge receiver is not automatically an admissible handler. Requiring every packet to teach an epistemically blank receiver the entire protocol, Corpus and surrounding civilization would make bounded closure impossible in practice.

A separate **self-bootstrap** profile may deliberately test whether a packet can teach enough protocol to a previously foreign handler. That is an additional capability, not the default conformance meaning of Packet Closure.

Closure does not mean that every byte of history is copied into every packet.

A packet can be closed by value, by stable reference, or by a materializable combination of both.

### 2.2 Closure modes

```text
INLINE CLOSURE
    required state travels physically with the packet

REFERENTIAL CLOSURE
    required state is available through stable, verifiable references

MATERIALIZABLE CLOSURE
    the packet declares enough store/location information for a resolver
    to retrieve and verify all required state before handling
```

A practical packet may mix all three modes.

The mode concerns **where required continuation state comes from**. It does not erase the admissible-handler contract. An INLINE packet may still assume a documented protocol or schema; a REFERENTIAL packet may be fully closed for a handler whose declared environment can resolve the references.

### 2.3 Closure versus self-description

Self-description and closure are related but distinct.

```text
self-description:
    how should this packet be interpreted?

closure:
    can the declared handler/environment obtain everything required
    to continue it without undocumented private context?

self-bootstrap:
    can a previously foreign receiver materialize enough protocol
    to become an admissible handler?
```

A packet may describe its schema perfectly while still containing a dangling reference. It is self-describing but not closed.

Conversely, two systems may share documented conventions that make a packet operationally closed without embedding a human-readable explanation of the entire protocol in every capsule.

The boundary should be explicit. For example, an admissible Reviewer handler might be defined as one that:

```text
MUST understand or materialize the declared Reviewer contract
MUST be able to resolve the declared Corpus references
MUST preserve stated markers, constraints and return semantics
NEED NOT know the originating conversation
NEED NOT share the previous model's private state
```

### 2.4 Closure and `call/cc`

The relationship to continuation primitives is structural.

A process-local continuation can rely on implicit shared memory:

```text
call/cc
→ continuation value
→ same runtime / address-space assumptions
```

A Cognitive Packet continuation cannot rely on that hidden process environment:

```text
continuation
→ Packet Closure
→ explicit or materializable dependencies
→ declared handler environment
→ transport
→ heterogeneous handler
→ resumption
```

Packet Closure can therefore be understood as one of the costs of making continuations **location-independent and runtime-independent**.

This does not imply that a Cognitive Packet serializes a native call stack. Closure may be reconstructed from code, inputs, memoized effects, Artifacts, Events, Corpus references, snapshots or other representations.

### 2.5 Genealogy and Realization: VM Native Closures, Serialized Closures (`l8`), and Deterministic Replay (`side.js`)

The distinction between an implicit runtime continuation and Packet Closure reflects a historical and architectural progression in the JHN lineage (see [`logique_capacitaire_jhr_forth_linkos_fractanet.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/logique_capacitaire_jhr_forth_linkos_fractanet.md)):

1. **VM Native Closures vs. Transportable Serialized Closures:**
   In languages like Scheme (`call/cc`), Forth, or JavaScript, a closure captures pointers within a uniform address-space memory heap. The closure is fast and cheap, but strictly process-bound. Once computation is distributed across asynchronous agents, human-AI handoffs, and network boundaries, native VM closures cannot travel. They must become **serialized closures** — encapsulated packets containing explicit inputs, declared dependencies, and expected resumption schemas. The conceptual antecedent in [`l8`](https://github.com/JeanHuguesRobert/l8) (2014) is the decomposition of work into `Tasks` and `Steps`; l8 itself, like l9 in Inox, remains within one process and address space. The later packet and COP architecture generalizes resumable work across process boundaries.

2. **Substitution of Serialized State by Deterministic Replay (`side.js`):**
   Full serialization of an evolving execution stack across heterogeneous machines is notoriously brittle, verbose, and schema-dependent. A powerful alternative pattern, formalized in `side.js` (2016), achieves Packet Closure without heavy state serialization: **deterministic replay from the top**.
   
   Instead of snapshotting every internal variable or heap reference, the packet records:
   - the immutable initial parameters and prompt;
   - the causal sequence of deterministic events, inputs, and step results ($\mathcal{J} = (P, H, S, T)$);
   - a hash of the expected causal frontier.
   
   Resumption is performed by replaying the deterministic pipeline from the beginning against microsecond in-memory caches, writing out to disk or network only asynchronously when mutations settle. This ensures that:
   $$
   \text{Deterministic Replay}(P, H, S) \equiv \text{Materialized Stack State}
   $$
   thereby reducing packet payload size while guaranteeing byte-for-byte state equivalence across independent handlers.

---

### 2.6 Empirical cross-provider resume — `inseme#91`

A 2026-09-23 Reality Test provides bounded evidence for referential/materializable closure across handler substitution.

The work locus was `JeanHuguesRobert/inseme#91`. The carrier instruction to each coding handler was intentionally minimal:

```text
Resume JeanHuguesRobert/inseme issue #91
```

Observed sequence:

1. **OpenAI Codex**, encountering an active Checkpoint 0, materialized the Issue/repository state, executed the bounded validation, committed the regression test at `c559d36a0da5d463815d00e6c38dee0b81680895`, and left a durable Continuation Checkpoint. Its report stated that no load-bearing predecessor-private context was missing.
2. After the Issue was closed, **Grok (xAI)** materialized the same locus, found the later Closure as the latest non-superseded frontier, verified the terminal state, did not replay the completed validation, changed no files, and identified `inseme#90` as the successor active experiment.

For a declared environment roughly characterized as:

```text
h = coding-capable Corpus-aware handler
E = GitHub/repository access
    + readable Issue/comments
    + applicable AGENTS instructions
    + durable Git references
```

the observations support:

```text
Closed(p, h, E) = true
```

for the **bounded continuation represented/materialized by this case**, insofar as both handlers reached the appropriate current frontier without predecessor-private session state.

The evidence does **not** establish:

- closure for arbitrary zero-knowledge handlers;
- universal interpretation of the word `Resume`;
- that GitHub Issue identity equals logical Packet identity;
- that every statement carried by the Issue was independently true;
- that all future frontiers can be reconstructed from the same substrate.

The result is therefore evidence for the existing relational Closure model, not a reason to add a new core schema or ontology.

The richer substrate analysis and RT-005 record live in `research/documents_as_cognitive_packets.md`.

---

## 3. Packet Capsule and causal frontier

A packet that accumulated its complete immutable history at every hop would grow monotonically and eventually become impractical.

The travelling representation should therefore be distinguished from the complete historical truth.

A useful working distinction is:

```text
Packet identity
    stable identity of the cognitive work

Event / Artifact history
    append-only evidence of what happened

Packet snapshot
    current materialized state

Packet Capsule
    the bounded representation needed to move/resume the packet now
```

A Packet Capsule may contain:

```yaml
packet_id: ...
snapshot: ...
causal_frontier: ...
closure: ...
authority_context: ...
lineage: ...
placements: ...
ithaca: ...
```

The **causal frontier** identifies the historical point through which the capsule claims to represent the packet.

A receiver can then determine whether its local view is sufficient, stale, divergent or in need of materialization.

This makes `self-contained` compatible with bounded packet size.

---

## 4. Packet granularity

A packet boundary should not primarily be chosen by byte count, token count or duration.

A Cognitive Packet deserves independent identity when some portion of work can usefully be treated independently along one or more of these dimensions:

```text
routing
resumption
authorization
accounting
failure
retry
cancellation
branching
return
reuse
archival value
```

Working heuristic:

> **Split a Cognitive Packet when a portion of work can reasonably be routed, paused, retried, authorized, accounted for, cancelled, returned or reused independently.**

Conversely, large payload size alone does not require a new Cognitive Packet. A large dataset may remain an externally referenced Artifact inside the closure of one packet.

This makes Cognitive Packet granularity primarily **semantic and governmental**, secondarily computational, and only incidentally physical.

---

## 5. Fractal composition and lineage

Packet handling may create downstream packets whose resolution is necessary, useful or competitive with respect to the upstream packet.

COP already exposes composition patterns analogous to:

```text
fork
all / join
race / any
sequence
cascade cancellation
```

Packet-native reasoning requires at least two different relation structures.

### 5.1 Authority lineage

For responsibility and accounting, there should normally be one privileged upstream authorization path:

```text
Principal
→ mandate
→ root packet
→ downstream packet
→ downstream packet
```

This makes the origin of delegated authority reconstructible.

### 5.2 Semantic relations

Cognitive dependencies are not necessarily a tree. They naturally form a graph.

A result may depend on several packets; one packet may satisfy several others; a packet may supersede, contradict, derive from or cross-pollinate another packet.

Therefore:

```yaml
lineage:
  authority_upstream: packet-A

relations:
  - type: depends_on
    packet: packet-B
  - type: derived_from
    packet: packet-C
  - type: supersedes
    packet: packet-D
```

The authority tree and the semantic DAG must not be collapsed into one structure.

---

## 6. Packet identity is independent of storage

A Cognitive Packet is not a SQLite row, a PostgreSQL row, a GitHub Issue, a Git object or an archive object.

Those are placements or projections of the packet.

The same logical packet may have several placements simultaneously.

```text
Packet X
├── local SQLite placement
├── principal long-term SQL placement
├── Git/GitHub corpus placement
└── cold archive placement
```

The architectural invariant is:

> **Storage location is mutable metadata about a packet; it is not the packet's identity.**

This is required for mobility, replication, failover, sovereignty and long-term preservation.

---

## 7. Logical Packet Stores and physical bindings

Store identity should be separated from the technology implementing it.

For example:

```yaml
store_id: principal:john:longterm
binding:
  adapter: postgres
  provider: supabase
```

may later become:

```yaml
store_id: principal:john:longterm
binding:
  adapter: postgres
  provider: selfhosted
```

without changing packet identity or higher-level COP semantics.

### 7.1 Capability-based stores

A single universal `PacketStore` interface would hide important asymmetries.

Stores should instead advertise capabilities such as:

```text
ObjectStore
EventStore
SnapshotStore
SearchStore
IndexStore
ArchiveStore
TransactionalStore
SubscriptionStore
```

and characteristics such as:

```text
latency
durability
availability
retention
cost
maximum object size
transaction semantics
offline capability
search capability
jurisdiction
trust / sovereignty class
```

A routing or lifecycle policy can then select stores according to required properties rather than vendor names.

---

## 8. Placement, promotion and memory temperature

A Reactive Corpus naturally contains several memory temperatures.

A provisional hierarchy is:

```text
hot volatile memory
→ local working store
→ durable operational store
→ corpus / Git placement
→ cold archive
→ offline / posterity preservation
```

Movement between tiers is a lifecycle operation, but lifecycle vocabulary must not collapse unlike retention semantics:

```text
replicate
promote
cool
archive
restore
supersede
discard
erase
collect
```

In particular:

```text
DISCARD
    remove explicitly transient working state after its useful
    obligations and material residue have been transferred

COOL / ARCHIVE
    reduce active cognitive availability while preserving history

SUPERSEDE
    replace the current reference state while preserving prior history

ERASE
    intentionally destroy durable historical content under distinct authority
```

`ERASE` must not be implemented as an ordinary synonym of `DISCARD` or generic garbage collection. The historical fact of an authorized erasure should normally remain as a proportionate non-reconstructive Event when law, policy and evidence permit.

The important point is that the packet can move or change lifecycle placement without changing logical identity.

Placement and retention policy may consider:

```text
frequency of access
semantic authority
legal/evidentiary value
reconstructibility
cost
privacy
sovereignty
historical value
expected future reuse
```

---

## 9. Event → Effect → Event

A Reactive Corpus changes because something happens, which causes consequences, which generate further observable events.

The minimal loop is often written:

```text
Event → Effect → Event
```

In an implementation, however, the middle term cannot remain opaque.

An external effect may be irreversible, duplicated by retry, denied by a changed mandate, only partially committed, or observed differently from what was intended.

Packet-native execution therefore benefits from a more explicit cycle:

```text
Event
→ handler / rule / decision
→ EffectIntent
→ authority + budget + policy gate
→ Effect execution
→ EffectReceipt
→ Observation / Event
```

### 9.1 EffectIntent

An `EffectIntent` records what a packet is proposing to cause before the consequential boundary is crossed.

It may identify:

```yaml
effect_id: ...
packet_id: ...
caused_by_event: ...
principal_id: ...
mandate_version: ...
capability: ...
idempotency_key: ...
reversibility: ...
expected_effect: ...
```

### 9.2 EffectReceipt

An `EffectReceipt` records what the executor can attest happened:

```yaml
effect_id: ...
status: committed
actor: ...
committed_at: ...
evidence: ...
```

The receipt is not necessarily the final truth about the external world. It is evidence emitted by the executor.

### 9.3 Reality Response

For externally grounded cognition, an observation may still be required after execution:

```text
EffectReceipt
→ Reality
→ independent observation
→ Event
```

This preserves the Corpus principle that **Reality Responds**. An executor saying "done" and Reality actually exhibiting the expected consequence are distinct events.

---

## 10. Four chains that must remain distinguishable

Packet-native cognition repeatedly requires four related but different chains.

### Authority

```text
Principal → authority source → mandate → delegated actor
```

### Causality

```text
Event → decision → EffectIntent → Effect → observation → Event
```

### Execution

```text
node → handler → capability → provider / human / institution
```

### Custody

```text
placement A → placement B → archive → restoration
```

Collapsing these chains destroys useful accountability information.

A future audit should be able to answer independently:

- Who authorized this?
- What caused this?
- Who or what executed it?
- Where was the relevant state held?

---

## 11. Return, Ithaca and assimilation

Solving a packet locally is not the same as returning its yield, and return is not the same as assimilation.

The distinction remains:

```text
solved
→ returned to Ithaca
→ assimilated into durable cognitive state
```

Packet Closure adds an important consequence: the **Ithaca itself becomes part of the packet's closure semantics**.

A handler must know where the meaningful result belongs, or how to materialize that return target.

Assimilation can then generate new Events and new packets:

```text
packet yield
→ Ithaca
→ assimilation
→ corpus delta
→ semantic propagation event
→ downstream Cognitive Packets
```

This is how Cognitive Packet Switching and the Reactive Corpus become one continuous system rather than separate execution and documentation mechanisms.

---

## 12. Bounded propagation and quiescence

A reactive packet system can recursively create unlimited work.

Therefore packet propagation needs explicit boundedness.

Possible controls include:

```yaml
propagation:
  depth: ...
  max_depth: ...
  hop_budget: ...
  compute_budget: ...
  financial_budget: ...
  human_attention_budget: ...
  materiality_threshold: ...
  deduplication_scope: ...
```

A useful closure condition is:

> **A propagation becomes quiescent when every material descendant is assimilated, explicitly deferred, rejected, cancelled, superseded or budget-exhausted.**

Quiescence is not eternal completion. A later Event may awaken a dormant continuation.

### 12.1 Durable priority state

Quiescence requires more than knowing what work exists. Successor handlers must
also be able to reconstruct work that is **ready but deliberately not current**.

A Packet that is parked for priority reasons SHOULD therefore carry enough
durable shared state to distinguish it from both active execution and completed
work:

```yaml
status: parked
reason: ...
resume_condition: ...
priority_relation: ...
```

Canonical rule:

> **A priority or parking decision that must constrain successor handlers must
> be recorded in the Packet's durable shared state.**

A priority decision that exists only in conversational working memory is not
reliably governable across handler replacement. This is the priority analogue
of a verified handoff: the successor can respect only the control state it can
actually retrieve.

```text
logical continuation ≠ global priority

ready + lower priority
→ parked, not lost
```

### 12.2 Closure Contract Integrity

Packet closure is itself a governed claim about state. A handler MUST NOT
silently weaken the closure condition merely because a substantial intermediate
phase succeeded.

If the declared contract is conjunctive:

```text
closure := A ∧ B ∧ C
```

then:

```text
evidence(A ∧ B) ≠ evidence(COMPLETE)
```

An unmet material condition should instead produce one of the honest states
already available to packet semantics:

```text
phase-complete
parked / explicitly deferred
blocked / awaiting mandate
superseded
cancelled
budget-exhausted
```

The Packet may be marked complete only when the declared material closure
conditions are evidenced, or when an authorized Human Principal / authority
explicitly revises the closure contract and that arbitration is durably
recorded.

This distinction is especially important for Reality Tests: deterministic
simulation, tests, or implementation evidence may establish a phase while a
declared live-world observation remains outstanding. A successful laboratory
phase must not silently redefine the live observation out of the contract.

Observed provenance for this refinement: `JeanHuguesRobert/inseme#68`, where
the deterministic R1–R6 implementation succeeded but the explicitly required
live provider-attested step had not occurred. The correct state was therefore
**parked awaiting explicit live mandate**, not completed.

---

## 13. Why these entities are packet-native necessities

Once the packet is made primary, the following questions become unavoidable:

| Question | Required concept |
|---|---|
| What is this work? | Packet Identity |
| Can another declared admissible handler continue it? | Packet Closure + Handler Environment |
| What exactly travels now? | Packet Capsule |
| Which history does this state represent? | Causal Frontier |
| Who authorized it? | Authority Lineage / Mandate |
| What spawned or depends on it? | Lineage + Semantic Relations |
| Where can its state be found? | Placement + Store Resolver |
| Who can handle it? | Capability / Routing / Attractor |
| What resources may it consume? | Budget / Accounting |
| What may it change outside itself? | EffectIntent |
| What was actually attempted/committed? | EffectReceipt |
| What did Reality answer? | Observation Event |
| Where does its result belong? | Ithaca |
| Did the system merely store or actually learn? | Assimilation |
| When may intermediate state disappear? | Lifecycle / GC / Archive |

The table is not claimed as a final ontology.

Its value is methodological: each concept answers a pressure produced by packetization itself.

---

## 14. Relation to the Reactive Corpus

The Reactive Corpus should not be understood as one database or one repository.

It is a durable cognitive environment spanning heterogeneous stores, source documents, events, artifacts, memories, indexes, projections and archives.

Cognitive Packets are active units moving through that environment.

A useful distinction is:

```text
Cognitive Packet Switching
    movement and transformation of bounded cognitive work

COP
    protocol invariants governing that movement, authority, effects,
    continuations, accounting and traceability

Reactive Corpus
    durable semantic environment changed by assimilated packet yields
    and capable of emitting new work when its state changes
```

The resulting loop is:

```text
Corpus state
→ Event
→ Cognitive Packet
→ handlers / branches / effects
→ Reality Response where relevant
→ return to Ithaca
→ assimilation
→ Corpus state'
→ Event
```

This is a computational realization of semantic propagation rather than merely a document build pipeline.

---

## 15. Relation to JHN Architecture

JHN Architecture proposes that the future of a computation should not fundamentally belong to the machine currently executing it.

Packet Closure sharpens that claim.

A location-independent continuation requires that the state needed for resumption be either:

- physically carried;
- stably referenced;
- or reconstructibly materialized.

The admissible handler/runtime may still contribute documented protocol knowledge and declared capabilities. What must disappear is dependence on **the particular previous process's hidden state**, not every shared convention.

Therefore a JHN machine cannot be defined only by active processors and local memory.

Its state must include at least:

```text
active Cognitive Packets
packet closures / causal frontiers
available capabilities
logical stores and placements
persistent Corpus / Artifacts / Events
governance and budgets
external effect state
trace / lineage
```

The classical process-local relation:

```text
PC + RAM + instruction stream
```

is replaced at the architectural level by something closer to:

```text
packet set
+ materializable closure
+ declared handler / capability environment
+ persistent memory field
+ governed effect boundary
```

Von Neumann machines remain efficient local handlers inside this wider machine.

---

## 16. Agile implementation plan

The concepts should be introduced through small Reality Tests rather than a large rewrite.

### Phase 0 — Vocabulary and compatibility

Goal: introduce no behavioral break.

- add `PacketClosure` and `PacketPlacement` provisional types;
- define a causal-frontier field or equivalent;
- document mapping from existing packet fields;
- keep all fields optional/experimental where possible.

Acceptance test: current COP tests pass unchanged plus schema round-trip tests.

### Phase 1 — Closure on one local packet

Goal: prove closure independently of distribution.

- create a packet whose payload references local durable state;
- declare the admissible handler/runtime assumptions;
- materialize the state through a resolver;
- destroy volatile handler state;
- resume from packet + closure + declared handler environment only.

Acceptance test: successful resumption after process restart with no undocumented private context from the previous handler.

### Phase 2 — Store abstraction across SQLite and PostgreSQL

Goal: separate logical store identity from provider binding.

- define logical `store_id`;
- implement SQLite and PostgreSQL/Supabase adapters behind capability interfaces;
- add packet placement registry/search.

Acceptance test: the same packet identity moves from SQLite to PostgreSQL and resumes on a second node.

### Phase 3 — Event/Effect materialization

Goal: make one consequential side effect explicit.

- add experimental `EffectIntent` and `EffectReceipt`;
- wrap one existing effect, preferably a GitHub mutation or another already traceable operation;
- enforce idempotency and mandate re-check before commitment.

Acceptance test: retry does not duplicate the effect; changed/revoked authority blocks commitment; receipt links back to packet and event.

### Phase 4 — Git/GitHub promotion

Goal: test packet granularity versus placement.

- promote a semantically significant operational packet into a Git/GitHub representation;
- retain the same logical packet identity;
- keep operational SQL placement searchable.

Acceptance test: GitHub becomes a durable placement/projection without becoming the packet ontology.

### Phase 5 — Offline Odyssey

Goal: exercise Packet Closure under real mobility.

```text
SQLite node A
→ offline handling
→ downstream packet
→ reconnect
→ PostgreSQL/Supabase
→ node B
→ return to Ithaca
→ assimilation
```

Acceptance test: no hidden state on node A is needed to complete the Odyssey; all additional assumptions are part of the declared handler/environment contract.

### Phase 6 — Archive / Posterity

Goal: prove long-term materializability.

- implement a minimal ArchiveStore interface;
- begin with a local/object-store mock before any Glacier-specific adapter;
- archive an assimilated packet and remove hot copies;
- restore from packet identity + locator metadata.

Acceptance test: closure, authority lineage and provenance remain reconstructible after restoration.

### Phase 7 — Conformance and optimization

Only after the above Reality Tests:

- promote stable concepts into COP Core invariants;
- add conformance tests for closure and stores;
- optimize packet capsules and causal-frontier compaction;
- evaluate content addressing, replication, signatures and cache policies;
- compare native COP mechanisms with reusable algorithms from durable-execution systems.

---

## 17. Research discipline

The architecture should remain packet-first without becoming vocabulary-first.

A new term should survive only if it resolves a recurring operational pressure.

The implementation should therefore continuously ask:

1. Does this concept become necessary because packets move independently?
2. Can the requirement be represented with a smaller existing concept?
3. Is the admissible-handler/environment contract explicit enough to make a closure claim falsifiable?
4. Does the proposed representation survive handler, node and store replacement without relying on predecessor-private state?
5. Does it preserve responsibility and evidence across external effects?
6. Does the implementation produce residue that falsifies or refines the model?

The intended loop is:

```text
packet hypothesis
→ implementation
→ Reality Test
→ residue
→ semantic correction
→ Reactive Corpus propagation
→ next implementation
```

The burden of implementing Cognitive Packet Switching is therefore also an experimental instrument: failures of the runtime can reveal missing concepts in the model of distributed cognition itself.


## Cognitive coagulation and Cognitive Backup (2026-12-22; working synthesis)

The Principal introduced **coagulation cognitive** (cognitive coagulation) in a discussion about the future proliferation of packets: smaller, more detailed packets may be absorbed into a larger, less detailed packet, while an append-only history remains available for an audit, by analogy with an accounting or tax audit. This is a candidate process within the existing assimilation, lifecycle, locality and Corpus Sleep Cycle concepts, not a new wire kind or an instruction to merge packets indiscriminately.

Three dimensions must remain distinct: the number of retained packets, the complexity of their relations, and the attention required to mobilize them. An absorbed packet can cease to claim ordinary operational attention without losing its identity, provenance, evidential history or unresolved obligations. A consolidated representation retains the references needed to recover detail when a question, contradiction or audit warrants deconsolidation. The accounting analogy is source evidence → attributable entry → local journal → consolidation → derived balance → audit. The discipline is traceability, completeness, reconciliation and non-duplication, not artificial numerical valuation of ideas. **Every consolidation should be able to account for what it absorbed.** Operational memory may omit details that evidential memory can recover. Replay reconstructs recorded documentary states, not unrecorded private model reasoning. See [Sleep Cycle §7](memory_and_corpus_sleep_cycle.md#7-consolidation-is-not-compression-alone), [Locality §13.1](locality_principle.md#131-administrative-acts-and-delegated-accounting-2026-11-26), [COP Accounting](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_ACCOUNTING.md), and [FractaLog](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_fractalog_profile.md). A balanced ledger is not by itself proof of exhaustive or truthful observations. The previously declared definitive accounting Instant T remains distinct from experimental epochs.

Implementation restraint: the Principal judged the present packet population manageable. The observed 22 December registry count was 850 GitHub Issues across 21 repositories (659 open, 191 closed), not a count of all cognitive packets or active work. Preserve the abstraction and relevant evidence now; implement additional coagulation machinery only on measured attention, latency or graph-management pressure. Existing packet lifecycle and projection mechanisms have priority over new infrastructure.

### Cognitive Backup and situated packet representations

A Cognitive Backup is a pre-existing, independently recoverable and tested preservation of the substrate of cognitive capability, rather than a mere export of files or conversations. Distinguish voluntary portability, resilience against sudden loss of access, and succession after the death of a Principal. These share a preservation substrate, but succession does not automatically transfer authority or personal identity. The literary intuition is already explicit in the Principal's 2025 [Backup — Virtual, almost Real, Virteal](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/backup_blogpost.md). The loss-of-access scenario comes first; recovery time and actual lost capacities matter. See the [PrivAI Migration-Tested candidate](https://github.com/acorsica/privai/blob/main/conformance/migration_tested_v0.1.md) and [article working draft](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/publications/2026-12-22-pouvez-vous-quitter-votre-ia-substack-draft.md).

A GitHub Issue, an amended document, an email thread or another interaction surface may represent the same packet. The packet's logical identity, content, state, relations and purpose are distinct from both its interaction surface and its physical persistence. Contributions must retain attribution and provenance across representations; an Issue locator is not the entirety of the packet. This is a practical application of the map/territory distinction and surface symmetry.

The bounded [Operium #21 Reality Tests](https://github.com/JeanHuguesRobert/operium/issues/21#issuecomment-7944033842) demonstrate incremental Git replication, content-addressed Issue observation archives, shared COP ArtifactStore bindings, and provider-independent CPS checkpoint readback and cold process resume on three FractaNodes. The actual work on #82 produced a local diagnostic, an evidence-linked checkpoint and a next action, recoverable by packet identifier. The observed local readback is not yet a full Migration-Tested qualification. The common backup abstraction is content identity, evidence and manifests, not a universal payload format. Git may retain its native mechanisms; COP provides the logical artifact contract. Store-and-forward reconciles verified missing objects without a second queue. Replication alone is not protection against every common failure or future mutation.

The next discriminating test is changing the handler, not merely the node: John resolves the packet and admissible context, Magistral supplies reasoning, and COP accounts for actual acts under mandate. A first Worker probe correctly reported missing local perception; context hydration was implemented and locally verified, but successful inference with restored context and separately governed tool execution remain unqualified at this writing. See [operational checkpoint](https://github.com/JeanHuguesRobert/operium/issues/21#issuecomment-7944777268). The public projection is distinct from the private checkpoint and its evidence. Bidirectional contribution transport, reconciliation of divergent continuations and full recovery of capabilities remain further tests, not established guarantees. The current producer can be reassigned; no automatic producer election is claimed.

## Evolutionary cognition research crosswalk (2026-10-24; non-normative)

Recent 2025–2026 studies make evolutionary mechanisms a useful *comparative research lens* for packet-native cognition, without turning a Cognitive Packet into a gene, organism, or biologically reproducing entity.

**Core invariant unchanged:** a Cognitive Packet remains a bounded, routable, inspectable and resumable unit of cognitive work, with envelope/payload separation, declared dependencies, lineage, mandate and effects. Evolutionary mechanisms are **relations and processes involving populations of packet variants and retained experience**, not new mandatory envelope fields or a new COP wire kind.

### Three levels must remain separate

1. **Packet level:** an individual bounded hypothesis, experiment, critique, continuation or candidate method travels and can resume. Fork identity and causal lineage do not by themselves establish an evolutionary offspring.
2. **Population level:** related alternatives form a declared candidate set with provenance, comparable tests, diversity descriptors, evaluation conditions and explicit selection policy.
3. **Ecosystem level:** agents, handlers, tools, environments, memory policies and evaluators change together; these changes may shift apparent fitness or invalidate an earlier selection.

Evolutionary analogues, each subject to reality tests:

| Biological analogy | Packet-native candidate mechanism | Caveat |
|---|---|---|
| Variation / mutation | Explicit branch or revised candidate artifact with preserved ancestry | Not every fork is a mutation; some are mere parallel work |
| Recombination | Qualified synthesis of lessons from distinct candidates | Merge must preserve conflicts/provenance, not average truth |
| Heredity | Cold successor demonstrably reproduces a method from durable references | Hidden session memory is not portable inheritance |
| Selection | Evidence-backed comparison under mandate, task and budget | Popularity, high reuse, fast propagation or a green CI check are not proof of fitness |
| Drift | Change in prevalence without measured advantage | Separate stochastic effects from selection |
| Niche / local adaptation | Different candidates useful in different localities | No global best by default |
| Coevolution | Mutual change of agents, evaluators and tasks | A moving benchmark risks Goodhart/capture |
| Refugia / extinction | Glacial retention of inactive but recoverable diversity | Retention, erasure and active salience are distinct |
| Exaptation | A previously tested capacity used for a new purpose | New mandate and fresh validation remain necessary |

### Relationship to FractaMemory, FractaCache and Sleep Cycle

An experience begins as an attributable trace, may become a qualified lesson, and only then a reproducible transferable heuristic. FractaMemory addresses the governed remembering; FractaCache controls situated materialization, stigmergic evaporation and rehydration cost; Sleep Cycle evaluates and consolidates. Cooling a variant does not refute it, and repeated copying does not validate it. Reviving a cold candidate requires present-time checks including the viscosity/change rate of its assumptions and the validity of its evaluation environment.

### Literature and discriminating experiment

- [AlphaEvolve (DeepMind, 2025; impact update 2026)](https://deepmind.google/blog/alphaevolve-a-gemini-powered-coding-agent-for-designing-advanced-algorithms/): generated programs plus automated evaluation and an evolutionary archive.
- [Darwin Gödel Machine (2025)](https://arxiv.org/abs/2505.22954): self-modified coding agents, benchmarked branches and diversity archive; its subject is an agent population, not packets as such.
- [GEPA (ICLR 2026)](https://proceedings.iclr.cc/paper_files/paper/2026/hash/0e9e708b6f48e14fd0ac29e167413f76-Abstract-Conference.html): textual reflection, proposal, testing and recombination of prompt lessons.
- [FLEX (2025)](https://arxiv.org/abs/2511.06449): transfer of structured experience without weight updates.
- [From Storage to Experience (2026)](https://arxiv.org/abs/2605.06716): memory progresses from trace storage through reflection to transferable abstraction.
- [When Continual Learning Moves to Memory (2026)](https://arxiv.org/abs/2604.27003): external memory shifts rather than eliminates forgetting/negative transfer.
- [Endogenous Observations in Agent Self-Evolution (EMNLP 2026)](https://aclanthology.org/2026.findings-emnlp.1196/): agent-generated feedback is not automatically reliable supervision.
- [Does Failure Feedback Direct Agent Self-Modification? (October 2026)](https://arxiv.org/abs/2610.14662): target repair and held-out generalization must be separately measured.
- [Red Queen Gödel Machine (2026)](https://arxiv.org/abs/2606.26294): evaluators and objectives may coevolve, making scores time-relative.

**Smallest Reality Test:** for one fixed, bounded coding or corpus-maintenance task, produce a modest set of packet-backed alternative heuristics; preserve provenance and ancestry, evaluate on identical held-out cases, recheck after a cold-handler swap, archive nonwinners at low activation, and later rehydrate a candidate under changed conditions. Compare against one unchanged baseline and a last-result-only baseline. Record quality, diversity, transfer, regressions, energy/token/attention costs and present-time validity. Test *selection outcomes*, *lineage fidelity*, *retention/revival*, and *evaluator drift* independently.

**Falsifier:** if ordinary COP forks + durable evidence + existing evaluation and memory mechanisms yield the same measurable outcomes, no evolutionary packet subtype, new protocol or FractaX component is justified.


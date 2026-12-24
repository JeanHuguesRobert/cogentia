---
title: "Locality Principle"
subtitle: "Smallest sufficient locality, explicit crossing, and global reference without global capture"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica, France"
date: "2026-09-19"
last_modified_at: "2026-12-22"
version: "0.14"
status: "working-paper — locality doctrine candidate"
document_role: "source"
document_kind: "architecture-principle"
visibility: "public"
lifecycle_state: "working"
language: "en"
license: "CC BY-SA 4.0"
update_policy: "UP-DEFAULT-REVIEWED"
human_validation_required: true
review:
  status: "unreviewed"
  reviewed_by: []
related_documents:
  - "patterns/packet-backed-projection/PATTERN.md"
  - "research/registry_of_registries.md"
  - "research/mneme_memory_architecture.md"
  - "research/memory_and_corpus_sleep_cycle.md"
  - "research/agent_working_conventions.md"
  - "research/fractacognition_principles.md"
  - "research/propagation_register.md"
  - "docs/frontmatter-schema.md"
  - "https://github.com/JeanHuguesRobert/Inox/blob/master/research/concepts.md#control-data-plane-separation"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_memory_profile.md"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_STORE_AND_PERSISTENCE.md"
  - "https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/Invariants.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/fractacarta.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/the_network_is_the_learning_computer.md"
provenance:
  origin_type: "conversation"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "Locality / COP Memory / FractaCarta exploration — 2026-09-19"
  origin_date: "2026-09-19"
  derived_from:
    - "patterns/packet-backed-projection/PATTERN.md"
    - "research/registry_of_registries.md"
    - "research/agent_working_conventions.md"
    - "https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_memory_profile.md"
    - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/fractacarta.md"
tags:
  - locality
  - local-first
  - anti-capture
  - memory
  - fractacarta
  - cognitive-packets
  - fractanet
  - cop
  - minimum-sufficient-locality
  - federation
  - control-plane
  - data-plane
  - metacognition
  - fractacognition
  - handler-capacity
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
changelog:
  - "v0.14 (2026-12-22) — connects generative resolution to stigmergic signaling, learned paths and FractaCache."
  - "v0.13 (2026-12-22) — connects deterministic, Judgement and mixed redirection paths with cognitive packet routing and Informational Gravity."
  - "v0.12 (2026-12-22) — records reference-first parameter passing and lazy FractaCache resolution as a consequence of generative redirection."
  - "v0.11 (2026-12-22) — records the Principal's observation of reconstruction recipes as generalized redirection."
  - "v0.10 (2026-12-22) — records the Principal's link between content addressing and reconstruction recipes; distinguishes content identity from derivation identity."
  - "v0.9 (2026-12-22) — records the Principal clarification on programmable data-local execution, metered communication and reconstructible cold storage."
  - "v0.8 (2026-12-18) — records the Principal clarification on reconstructible FractaNodes, durable locality, FractaCache and proportionate Damage Control."
  - "v0.7 (2026-11-26) — applies source locality to administrative Acts, delegated budgets and node receipts; separates pre-T accounting experiments from future strict continuity."
  - "v0.6 (2026-10-17) — adds bounded operational continuity under coordinator loss, grounded in FractaX RT-1 deterministic evidence; separates cached reachability from authority and records retry/reconciliation as a Locality Closure consequence."
  - "v0.5 (2026-10-07) — formalizes effective coupling between data plane/cognition and control plane/metacognition; adds Applicable Local Control First and control-plane activation failure as a stigmergic correction."
  - "v0.4 (2026-10-04) — relates locality to FractaCognition: local metacognition, default local retention of validated learning, and distinction between local handler incapacity and network incapacity."
  - "v0.3 (2026-09-20) — makes normative fractality and the meta-control-plane explicit: constitutional invariants, operating mechanisms, local rules, and situated acts preserve their authority boundary at every scale."
  - "v0.2 (2026-09-20) — relates Minimum Sufficient Locality to the control/data-plane distinction; records the authority boundary for Cogentia projections."
  - "v0.1 (2026-09-19) — first cross-Corpus formalization of locality, Minimum Sufficient Locality, locality closure, explicit crossing and global-reference-before-global-state."
---

# Locality Principle

## 1. Purpose

The Corpus already uses locality in several independently convergent forms:

- row-local history in Packet-Backed Projection;
- source-local authority in the Registry of Registries;
- local-first exploratory document placement;
- poly-indexed locality in COP/Memory;
- locality-aware capability resolution in Magistral and Fractanet;
- local caches and reconstructible projections in Cogentia;
- local Maps and recursive navigation in FractaCarta.

This note records the common architectural principle without turning locality prematurely into a new mandatory protocol entity.

The compact intuition is:

> **Keep state, history, interpretation, authority and computation within the smallest sufficient locality. Cross locality boundaries by explicit reference or bounded projection; centralize or replicate only when a demonstrated invariant requires it.**

An even shorter operational form is:

> **Localize knowledge; distribute references.**

---

## 2. Working definition

A **locality** is the smallest domain in which something can be correctly understood, governed or continued without implicit external dependency.

The important word is **implicit**.

A locality may depend on other localities. Such dependencies are legitimate when they are explicit, addressable and inspectable.

For an object or work item x, a useful locality-closure condition is:

~~~text
needed(x)
⊆
locality(x)
∪
explicit_external_refs(x)
~~~

A locality is therefore not necessarily self-contained in bytes. It is self-describing enough to make every dependency required for correctness visible.

---

## 3. Locality is not placement

Do not collapse logical locality into physical location.

Distinguish at least conceptually:

~~~text
Locality
    = domain in which the thing is intelligible / governable / continuable

Placement
    = where one materialization currently resides

Ithaca
    = semantic home to which the yield of a cognitive journey returns

Custody
    = who controls a materialization or access boundary

Handler
    = where processing happens now
~~~

These may coincide. They need not.

One logical locality may have several physical placements. One machine or database may host several independent logical localities.

Therefore:

~~~text
logical locality ≠ physical locality
registry identity ≠ storage identity
semantic home ≠ current execution location
~~~

---

## 4. Locality dimensions

The Corpus already identifies multiple axes along which useful cognitive neighborhood can be local:

- temporal;
- topical;
- causal;
- semantic;
- social;
- spatial;
- procedural;
- salience / consequence.

These axes help answer **where to search around an Anchor**.

A second set of locality concerns answers **where state should remain owned or interpreted**:

- semantic locality — information stays with the thing it describes when possible;
- historical locality — history stays with the thing whose history it is;
- governance locality — authority, privacy and policy remain as local as possible;
- computational locality — computation approaches data or activity when this reduces unnecessary transfer, capture or cost.

The two sets are related but should not be conflated.

---

## 5. Minimum Sufficient Locality

For a question, action or continuation Q, define provisionally:

~~~text
MSL(Q) = the smallest locality sufficient for Q
~~~

Sufficiency is relative to circumstances, including:

~~~text
task
mandate
risk / exposure
privacy
cost
latency
freshness
epistemic requirement
probative requirement
available capabilities
~~~

Examples:

~~~text
private brainstorming
→ shallow local context may suffice

public factual statement
→ assertion + provenance may be required

legal / probative use
→ source traces + custody + temporal context + audit may be required

local document edit
→ target file + local rules + relevant backlinks may suffice

cross-domain architectural decision
→ several localities + explicit correlation may be required
~~~

The purpose of MSL is not to discover an absolute smallest mathematical set. It is an engineering and cognitive criterion for avoiding needless global context while preserving correctness.

---

## 6. Explicit boundary crossing

Crossing a locality boundary is semantically meaningful.

A cross-locality read may change:

- disclosure;
- cost;
- latency;
- jurisdiction;
- trust domain;
- custody;
- authority requirements;
- freshness guarantees;
- failure modes.

Therefore cross-locality dependency should be explicit.

Preferred escalation:

~~~text
local read
→ local projection
→ explicit cross-locality reference
→ remote query / bounded projection
→ replication only when justified
~~~

Compact rule:

> **Ask there before copying here.**

This generalizes the Cogentia retrieval rule:

~~~text
Heavy data stays put.
Small mandates travel.
~~~

---

## 7. Reference, projection and replication are different

Do not collapse:

~~~text
REFERENCE
    I know how to identify / reach X.

PROJECT
    I hold a bounded representation of X for a declared purpose.

REPLICATE
    I hold another materialization of X.
~~~

Default preference:

~~~text
reference
→ projection if needed
→ replication if justified
~~~

### Control / data plane distinction

**Capability/authority refinement (2026-11-10):** the data plane answers *what can technically be done*; the COP control plane answers *what this actor has the right and budget to do*. Their effective coupling occurs at the semantic effect boundary, without collapsing them into one layer. A healthy `gmail.send` is not a permission; a drafts-only mandate is not a technical incapacity. In particular, do not degrade or conceal available capabilities as a surrogate for enforcing mandate/budget checks. See [Capability and Authority as Orthogonal Data and Control Planes](capability_authority_control_data_planes_2026-11-10.md).

The [control/data plane separation](https://github.com/JeanHuguesRobert/Inox/blob/master/research/concepts.md#control-data-plane-separation)
is a complementary distinction. For any operation, the **control plane**
declares or selects what is to be considered, where it belongs, which boundary
applies, and which process may act. The **data plane** holds, transforms, or
delivers the actual values, documents, code, packets, or service effects.

The distinction is functional, not a claim that one repository or file belongs
to only one plane. A README, for example, is a public derived product in the
data plane; its opt-in navigation block is a control-plane projection. A
registry can discover an authoritative source without owning its contents.

For Cogentia, the boundary is practical:

| Function | Plane | Authority boundary |
|---|---|---|
| Repository registry, source references, visibility declarations, and generated-navigation plans | Control | Describe and route; do not become the only source of truth. |
| A `corpus apply` write to an explicit generated block | Data-plane effect under control | May refresh a deterministic projection only; it does not authorize a semantic rewrite. |
| Curated README prose, source documents, code, packets, and live service behavior | Data | Remain governed by their local source, maintainer, and applicable execution mandate. |
| Deployment routing, health, and apply evidence | Operational control | Operium owns this control plane; Cogentia must not create a competing one. |

Thus a control-plane operation may prepare, select, or coordinate a data-plane
effect without acquiring its semantic authority. A plan is not an execution
mandate; a registry reference is not custody; a generated projection is not a
replacement for the local source. When a judgment about meaning, public
commitment, or irreversible effect remains open, the control plane must expose
that boundary — for example through a continuation — rather than silently
cross it.

A global system should not copy a local source merely because it discovered it.

---

## 8. Local history / global reference

Packet-Backed Projection already states the local-history rule:

> **Keep history as local as the thing whose history it is; introduce global ordering or correlation only when a real cross-object invariant requires it.**

Thus:

~~~text
A17 → A16 → A15
B8  → B7
C42 → C41 → C40
~~~

should remain independently intelligible.

When one real Act links them:

~~~text
              Act X
            /   |   \
          A17   B8   C42
~~~

the cross-object invariant is represented by explicit correlation rather than by forcing every entity through one mandatory global history stream.

COP already reinforces this direction by not assuming global ordering and by using explicit causal references.

---

## 9. Global discovery is not global ownership

Distinguish three legitimate global functions:

~~~text
GLOBAL DISCOVERY
    where should I look?

GLOBAL CORRELATION
    which localities genuinely participate in the same phenomenon?

GLOBAL PROJECTION
    which map should I see for this question?
~~~

None implies:

~~~text
GLOBAL OWNERSHIP
~~~

A global index, graph, registry view or search service SHOULD be reconstructible when its inputs are local authoritative sources.

A useful anti-capture test is:

~~~text
destroy global index
→ discovery becomes harder
→ local knowledge remains intact
~~~

If destroying a reconstructible index destroys the only surviving knowledge, the architecture has silently moved authority into the projection layer.

---

## 10. Locality Closure

**Locality Closure** is a working design test, not yet a new COP wire object.

A locality is sufficiently closed for an operation when:

1. local material is enough to understand what is present;
2. every external dependency required for correctness is explicit;
3. a successor handler can discover those dependencies without hidden session state;
4. authority does not travel merely because data or continuity state travels;
5. loss of a global cache or index does not invalidate the local source.

A practical test:

> **If this locality is moved, copied, or handled by a cold replacement handler, which hidden dependencies break?**

Any dependency discovered by that test SHOULD either become local or become an explicit reference.

This connects Locality Closure to Packet Closure without asserting that the two are identical.

### 10.1 Operational continuity under coordinator loss

Minimum Sufficient Locality has an operational consequence: a locality SHOULD retain enough
validated local state to preserve a **bounded continuation** when a global coordination surface
becomes unavailable.

For a bounded operation, loss of a blackboard, registry view, global index, or routing coordinator
should preferentially cause:

~~~text
loss of global coordination
→ degraded discovery / freshness
→ use admissible locally retained knowledge where still valid
→ local execution when sufficient
   or durable local postponement when not
→ explicit retry / reconciliation
→ idempotent convergence
~~~

rather than:

~~~text
loss of global coordination
→ loss of packet identity
→ loss of pending work
→ loss of local source knowledge
→ implicit loss or widening of authority
~~~

This strengthens **Locality Closure** without asserting autonomous sufficiency for every operation.
A sufficiently closed locality need not be able to finish every task offline; it should know what it
can still do, what it must retain, and which explicit missing dependency prevents further progress.

The authority boundary remains strict:

~~~text
cached route / peer / capability observation
= evidence of reachability or prior availability
≠ mandate
≠ current authorization
≠ current control validity
~~~

Loss of connectivity does not create a mandate, extend an expired authorization, or make stale
control valid. Continuity of execution therefore requires continuity of applicable control as well
as continuity of data and routing state.

The 2026-10-17 FractaX RT-1 deterministic experiments provide initial evidence for this corollary:
Cogentia retained and health-checked cached routing knowledge after blackboard loss; Operium
preserved previously learned peer state after failed blackboard synchronization; COP outbox work
survived failed delivery and was retried after recovery; and receiver-side envelope identity
prevented duplicate application. See
[Cogentia #255](https://github.com/JeanHuguesRobert/cogentia/issues/255) and its
[recorded evidence](https://github.com/JeanHuguesRobert/cogentia/issues/255#issuecomment-6240914591).

This evidence is **partial**: it establishes the mechanism deterministically, not yet the continuity
of a governed Cognitive Packet on a real FractaNode during actual hub loss.

---

## 11. FractaCarta relation

FractaCarta provides the cartographic counterpart of locality.

A Map may span several localities without absorbing their Territory.

~~~text
                    Map M
                      │
          ┌───────────┼───────────┐
          │           │           │
      Locality A  Locality B  Locality C
          │           │           │
       refs A       refs B       refs C
~~~

Thus:

> **The scope of a Map does not determine the placement or ownership of its Territory.**

FractaCarta operations can cross locality boundaries explicitly:

- **ZOOM** may remain within one locality or expose a smaller one;
- **PIVOT** may request another projection over the same or federated localities;
- **REANCHOR** may make an element from another locality the Anchor of a new Map.

A REANCHOR may therefore be both a semantic navigation operation and an explicit locality-boundary crossing.

---

## 12. MemoryView relation

A MemoryView is a bounded, task-relative projection.

The locality principle suggests the stronger interpretation:

~~~text
MemoryView(Q)
≈
bounded representation of MSL(Q)
~~~

This does not mean a MemoryView must perfectly compute a unique MSL.

It means retrieval should seek the **smallest cognitively sufficient neighborhood** rather than maximize globally accumulated context.

The optimization target is therefore not merely:

~~~text
maximum semantic similarity under token limit
~~~

but closer to:

~~~text
smallest sufficient context
under mandate, risk, privacy, cost,
freshness and epistemic requirements
~~~

A MemoryView SHOULD expose enough information to expand when insufficient rather than preloading the entire memory graph.

---

### 12.1 FractaCache — situated materialization (candidate)

**FractaCache** is a proposed cross-scale discipline for the **selective, governed, reversible materialization** of information or state close enough to a situated activity to satisfy its needs. Its role is neither to own memory nor to define an additional universal storage protocol. It applies **Minimum Sufficient Locality** to decisions about what to retain or materialize, where, for what purpose, with which validity and cost constraints, and when to refresh or evict it.

Compact formulation:

> Bring what is needed near the activity without needlessly moving its source, ownership or authority.

The distinction is functional:

- **FractaMemory (candidate):** governed memory availability and bounded memory projections; what can be recalled and brought into context.
- **FractaCache (candidate):** the materialization, reuse, validation, refresh and eviction of a bounded representation for a particular locality and activity.
- **Locality Principle (source):** how to choose sufficient scope and cross-locality access, irrespective of physical placement.

A FractaCache materialization may hold a reference, derived projection, index, validated routing observation, or appropriately scoped continuation data. It MUST NOT silently become a sovereign source merely because it is local, fast or resilient. Nor does it confer mandate, custody, fresh truth or permission to execute an effect.

A minimal conceptual cycle is **need → identify sufficient locality → reuse an admissible local materialization → resolve bounded references/projections when necessary → validate provenance, freshness and applicable control → operate or explicitly defer → refresh/reconcile/evict**. The operations and policy remain with existing source, memory, cache, COP and operational contracts. Recursive caches are possible only with finite budgets, bounded dependencies and measurable gains.

Candidate invariants for a later Reality Test:

1. **Recoverability:** removing a derived cache does not destroy the authoritative source, packet identity, local history or essential provenance.
2. **Authority separation:** cached presence/reachability/permissions observations never become fresh authorization; privacy and disclosure gates remain applicable.
3. **Validity:** content has a traceable source or declared epistemic status, version/freshness scope, and an explicit invalidation or reconciliation path; TTL alone is not proof of correctness.
4. **Minimum sufficiency:** materialize only what improves a specified workload after considering latency, transfer, storage, cognitive load, privacy and recovery cost.
5. **Degraded continuity:** during loss of a global index or coordinator, a cold handler can continue within valid local control, or preserve an explicit blocked/deferred state for later reconciliation.
6. **Semantic portability:** logical locality is independent of machine placement; moving materializations does not silently move authority.


### 12.1.1 Message-first locality (clarification, 2026-11-10)

The locality principle applies not only to data retrieval but also to **cooperative work conversations** among actors. Assume the semantics of asynchronous messages, work orders, questions, partial deliveries and negotiated completion even when the actors are physically co-located in one Unix process. Do not replace this cooperative model with transparent RPC; conversely, do not impose remote serialization or durable network transport on each in-RAM exchange.

Use the cheapest admissible materialization: direct immutable reference or RAM mailbox within one trusted process; IPC across processes; explicit packet/continuation closure across persistence, trust or machine boundaries. The need for a recoverable work record depends on consequence and recovery requirements, not on the fact that a message was sent. Actor-local mutable state remains privately governed, and a shared cache never confers authority or disclosure rights.

Canonical semantic discussion: [Packet/Continuation Machine, section 16](packet_continuation_machine.md#16-message-first-cooperative-work-and-locality-2026-11-10). Alan language implications: [Alan, section 19](alan_turing_mcp.md#19-future-actorcooperative-work-semantics-clarification-2026-11-10).

### 12.1.2 Optimistic cooperation and database minimalism (Principal clarification, 2026-11-10)

**Trustful cooperation is the default among identified, collaborating Twins and, a fortiori, among sub-agents operating under a common Principal.** Do not turn the possible deployment of multiple actors in one PostgreSQL/Supabase project into a presumption of mutual hostility. Applying Row Level Security (RLS), separate SQL tenants, independent processes, restrictive per-actor databases or protective copies merely because those mechanisms exist violates Occam, Measured Risk and the Corpus's operational Optimistic Locking doctrine.

Put strong checks where **authority is exercised**: resolve the actual Principal, actor, mandate, purpose, scope, budget, intended disclosure and consequential effect at the relevant COP admission/dispatch boundary. An incoming instruction or cooperation message is a work proposal, not by itself a newly issued mandate. Existing independent confidentiality commitments, third-party rights and actual untrusted ingress still matter; the trust default is not a claim that any authenticated identity may read every secret or perform any effect.

Keep two different uses of "optimistic" distinct:

- **Optimistic collaboration**: allow ordinary cooperative work without prophylactic obstacles; observe and correct demonstrated problems.
- **Optimistic concurrency control**: use versions, conditional compare-and-set updates and explicit reconciliation when concurrent edits conflict; it does not grant authorization.

**Optimistic progress, reconciliation, and eventual convergence (2026-11-16).**
The goal is not to forbid every collision. Independent local handlers may
work from a shared observed version; conditional commits and causal
references reveal incompatible mutations. Reconcile at the smallest
sufficient locality, reusing validated memoized results and preserving
alternatives when semantic disagreement cannot be merged. Escalate only
when the necessary information, capability or judgment is absent locally.
Optimistic locking supplies conflict detection; it does **not** guarantee
eventual consistency without propagation and an actual convergence rule.
For irreversible external effects, use narrowly scoped effect-level
deduplication/admission rather than global preventive work locks.

**Movable work, situated state.** Logical work identity, execution site,
state residence, cached materializations and authority are separate
dimensions. A primitive continuation can remain in RAM, persist in
host-local SQLite, be reconstructed by Side-style replay, or be
handed off to another host. Its move does not require COP governance;
when COP applies, the move cannot expand existing authority. Local
durable state is not permanent ownership: preserve a verifiable handoff
and explicit recovery path instead of introducing a global state owner.

**Keep application and governance semantics outside the database by default.** PostgreSQL/Supabase should primarily provide durable state, indexing, queries, constraints and atomic commits. Prefer explicit application code for agent orchestration, configuration inheritance, mandate resolution, routing and business rules. Avoid stored procedures, triggers and SQL-embedded workflows as routine implementation strategies. Database-native atomicity or integrity constraints are justified when the invariant genuinely requires them, and should remain small and documented rather than becoming a second opaque control plane.

For `instance_config`, do not infer a design flaw solely from a broad non-secret read policy. First identify the actual disclosure contract and whether the row represents ordinary shareable configuration or genuinely restricted material. Protect the latter at a justified boundary; do not automatically add RLS walls between mutually cooperative logical agents. No SQL or RLS change is mandated by this clarification.

See [Optimistic Mainline Governance](optimistic_mainline_governance.md), [Digital Twin Trust Model](digital_twin_trust_model.md), [Packet/Continuation Machine](packet_continuation_machine.md), and [COP authority boundaries](capability_authority_control_data_planes_2026-11-10.md).

### 12.1.3 Reconstructible FractaNodes and proportionate Damage Control (Principal clarification, 2026-12-18)

Fracta2 is a comparatively stable FractaNode, not an indestructible authority. Treat its operational environment as replaceable and, in a functional sense, as a FractaCache: compute, working copies, indexes, derived views, bounded transient work and selective caches may live near execution to reduce latency, transfer and load on durable stores. The loss of the node must not entail loss of crucial information that cannot be reconstructed at an acceptable cost. This is a placement and recovery principle, not a declaration that all state currently on the node is disposable or that every FractaNode is merely a cache.

Preserve Minimum Sufficient Locality. The durable authority belongs to the smallest sufficient governed domain, not to one universal database. Supabase JHN is an appropriate current durable store for John's own registrars; Git is canonical for versioned Corpus sources; other localities may choose their own suitable stores and recovery paths. Use references, selective materialization, replication or recovery copies as justified by the value at stake and actual failure domains. No automatic global aggregation, mandatory multi-provider replication or universal backup schedule follows from this decision.

Acknowledge durable effects (e.g. a 3Code allocation, accepted registration or a required causal journal entry) only after the authoritative commit or an explicitly qualified durable handoff. A local transient write buffer may improve throughput, but must not silently become the only copy of an acknowledged crucial effect. During loss of the authoritative store, serve admissible cached observations with appropriate freshness/validity semantics, and distinguish provisional work from committed state. Cached data is not fresh authority. Protect materialized private data according to its actual disclosure contract. Preserve idempotence and reconciliation at the relevant locality; avoid synchronizing every intermediate computation.

Apply [Measured Risk](measured_risk.md#10-stop-loss-and-damage-control-regimes): assess acceptable loss of work, recovery effort, availability interruption, compromise and propagation. Prefer preventing disproportionate irreversible loss over attempting to eliminate every failure. Choose practical recovery objectives from actual value, cost and dependencies rather than prescribing zero loss and instant recovery everywhere. Loss of cache and recomputation may be entirely acceptable. For crucial material, identify a recoverable authority outside the single node's failure domain, including the minimum configuration and secret recovery path actually required to rebuild the service. In a bounded recovery test, start with an empty replacement working environment, resolve the canonical sources, reconstruct the needed service and verify continuity of acknowledged durable records. Do not destructively test a live host merely to demonstrate the principle. Reuse existing Operium Semantic Backup (#21), Fractanet recovery work and source inventories; no new universal storage system is implied.

### Stigmergic evaporation, cooling and glacial retention

FractaCache must not equate **eviction of an active materialization** with **destruction of memory**. Stigmergic coordination relies on traces that remain salient while useful and gradually lose *operational attraction* when they are no longer reinforced. This evaporation acts on discovery priority, activation, propagation and local caching, not automatically on historical existence.

A bounded working lifecycle is:

~~~text
repeated situated use / verified reinforcement
→ hot trace or local projection
→ declining utility / no reinforcement
→ warm, then cold discovery priority
→ glacial or offline preservation if retention value warrants it
→ deliberate recall / rehydration on demand
~~~

**Glacial** denotes very low-cost, low-activation preservation, potentially offline, for historical, evidentiary or posterity purposes. It is **not** a synonym for erased, obsolete, inaccessible or immutable: these are independent policy dimensions. The term complements the Corpus Sleep Cycle's existing Hot/Warm/Cold/Frozen/Obsolete/Forgettable taxonomy; **Frozen** denotes a preservation constraint, while **Glacial** describes an extreme temperature / placement condition. A legally frozen source can be hot in use; glacial material can be restored into a hot projection without altering source authority.

**Organic cartography (Principal clarification, 2026-12-24).** A map
growing through ordinary exploration is itself a medium of stigmergic
coordination. Preserve the dates of map modifications and distinguish
observation, recording, revision and substantive reinforcement, so that
later evaporation can lower operational salience without rewriting
history or treating an editorial touch as revalidation. Reuse existing
dated events and provenance before adding metadata. See
[COP Memory — Organic cartography](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_memory_map_territory.md#organic-cartography-and-stigmergic-evaporation--2026-12-24).
No universal decay law or automatic deletion is implied.

### Temperature as access effort

**The colder a memory materialization, the more work may be required to make it effectively accessible again.** Temperature therefore describes not only operational salience and likely reuse but an *access-effort profile*: discovery, authorization, retrieval, transfer, decoding, verification, reconstruction, contextualization and reintegration into a task. A hot item may already be in a process context; a glacial item may require locating an offline archive, restoring its representation, checking provenance and rebuilding an admissible local projection.

This is an **engineering ordering and policy target**, not a physical law or a guarantee of monotonic elapsed time. A cold indexed item may be cheaper to retrieve than a corrupted hot item; expensive access may arise from security, distance or missing capabilities independently of temperature. Nor may cooling make required evidence effectively irretrievable.

~~~text
access_effort(item, task, locality, policy)
  = discovery + retrieval + restoration + verification + contextualization
    + required authorization / handling costs

cooling → lower expected maintenance and attention cost
        + generally higher on-demand activation effort
warming → pay justified activation cost
        + restore a task-sufficient accessible projection
~~~

The relevant objective is **minimize total lifecycle cost subject to recoverability, required access guarantees and locality/authority constraints**. Reinforcement can reheat a glacial trace when warranted; cooling must retain a discoverable recovery path whenever preservation is required. Access effort may include latency, compute, energy, network transfer, human attention and external/archive-handling costs; these dimensions should be measured separately rather than hidden inside a single scalar.

### Informational viscosity — expected rate of knowledge change (candidate)

**Informational viscosity** is a provisional measure of how resistant a knowledge claim is to *actual change in its referent or applicability over time*, relative to its domain and context. **Low viscosity** describes rapidly changing or *liquid* information; **high viscosity** describes information expected to remain stable or *solid* over longer periods. This is an analogy and a research hypothesis, not a measured universal physical constant.

Distinguish four independent qualities:

- **Temperature:** situated availability, salience and activation/rehydration effort.
- **Viscosity:** anticipated rate of change of the subject matter and conditions of validity.
- **Epistemic confidence:** evidential support for a particular claim, at a specified time.
- **Informational gravity:** contextual attraction of a mobilizable capacity for a packet, as defined in [Informational Gravity](informational_gravity.md). Gravity is not automatically viscosity or truth.

A long-cold but high-viscosity claim may require relatively inexpensive present-time corroboration. A recently captured low-viscosity fact may already require fresh observation. Strong persistence of *belief* or institutional inertia is not proof that the belief's *referent* is stable: distinguish **world-change viscosity** from **correction/institutional friction** in experiments.

For a claim `k` and present use `q`, a policy may estimate:

~~~text
revalidation_need(k, q)
  ← elapsed time
  + observed/domain-specific change rate (inverse-viscosity proxy)
  + known intervening events and contradictions
  + uncertainty and evidence quality
  + consequences of relying on the claim
~~~

This is a qualitative dependency model, **not an additive numerical formula** or permission to assume independent factors. Even apparently solid claims must be checked against known corrections and supersession; mutable legal status, authorizations, contact details or safety-critical conditions require current control regardless of an assigned viscosity. Immutable *historical events* and revisable *interpretations of those events* may have different viscosities.

Candidate Reality Test: sample time-stamped claims across domains with different observed change frequencies, compare viscosity-aware revalidation policies with fixed TTL and always-refresh baselines, and measure obsolete claims accepted, valid claims unnecessarily refreshed, effort, and consequence-weighted errors. Do not create an independent FractaX component before this discrimination is established.

### Revalidation on reactivation: historical truth is not current validity

A stored trace can be faithful evidence of **what was known, asserted, authorized or observed at its historical time** without remaining true, applicable or actionable now. Warming a cold or glacial memory therefore requires an *as-of-now validity check appropriate to its intended use*, not merely successful byte restoration.

Distinguish:

- **Historical integrity:** provenance, original timestamp, content and meaning at capture remain inspectable.
- **Present epistemic validity:** whether the statement still holds, has been corrected, superseded or remains uncertain.
- **Present normative / operational validity:** whether current law, policy, mandate, capability and effect constraints permit relying on or acting upon it.

A bounded **rehydration gate** is: resolve historical source and original context → identify the task's current claims and consequences → inspect relevant newer evidence and supersession links → apply current local control and authorization → classify `current | historical-only | superseded | contradicted | uncertain | inaccessible` → materialize an appropriately qualified projection or defer when verification is insufficient.

**Never silently rewrite the old trace to match the present.** Preserve the historical statement and attach an attributable present assessment, including the verification date, evidence and unresolved uncertainty. A cache hit is not proof of current truth, and an old permission is not current mandate. The stricter the consequences (external effects, legal or probative reliance), the stronger the necessary freshness and evidence checks. Low-risk historical questions may legitimately use historical-only material without forcing an exhaustive current-world search.

This check is part of **effective access effort** and must be accounted for when comparing cold/glacial storage against hot materialization. It is not a promise that every changing fact can be verified automatically.

Evaporation MAY lower salience or evict reconstructible projections. It MUST NOT silently expire a mandate, delete a sovereign source, erase a causal trace required for COP recovery, or defeat explicit legal/evidentiary retention rules. Conversely, retention MUST NOT force permanent active context. Governed forgetting or erasure is a distinct authorized lifecycle act.

Reality Test candidate: let multiple agents reinforce and neglect the same situated traces; verify that obsolete attractors cease dominating routing, retained glacial evidence remains recoverable, authorized reheating reconstructs usable local projections, and eviction never destroys unrecoverable authoritative information. Compare costs and false recalls against a non-evaporating baseline.

See [Corpus Sleep Cycle](memory_and_corpus_sleep_cycle.md) and [Packet-native memory temperature](cognitive_packet_closure_and_packet_native_semantics.md).

**Smallest discriminating experiment:** resume an existing Cognitive Packet with a cold handler, first with and then without global discovery, comparing reference-only access against bounded local materialization. Measure completeness, correctness, recovered state, latency, exposure and transfer costs; record the explicit blocker when local control is insufficient. If ordinary existing COP/index/Side storage mechanisms already provide these guarantees without a new layer, keep FractaCache as a *named design discipline*, not a new component.

**Side boundary (unverified):** inspect Side's actual data, locality and storage contracts before proposing any implementation or claiming reuse. A matching existing primitive should be adapted, not duplicated. This section does not assert that Side has been inspected.

This is a **research candidate**, not a cache protocol, implementation requirement, global store, or asserted invention. It is indexed in [FractaXXXX](fractaxxxx.md); promotion requires a distinguishing Reality Test and reuse audit.

## 13. Cognitive Packet relation

A Cognitive Packet need not contain the memory it depends on.

It may instead carry enough stable context to work where relevant memory resides:

~~~text
Cognitive Packet
├── mandate
├── intent / question
├── anchor
├── scope
├── budget
├── policy
├── stable references
├── capability requirements
└── return / Ithaca contract
~~~

The Packet travels.

Large or governed memory may remain local.

This supports:

~~~text
move work / query toward memory
rather than
copy all memory toward the handler
~~~

where capability, mandate, privacy and resilience permit.

Portable continuity state MUST NOT imply portable privilege or portable custody.

---

### 13.1 Administrative Acts and delegated accounting (2026-11-26)

Identify the owner of each fact before choosing a store. For work
commissioned to administer a FractaNode, three localities cooperate:
the Principal (mandate, ratification, revocation and budget allocation),
the Packet (preparation, causal work history, local reservations and
settlements), and the resource/node (admission, execution and observations).
Cross boundaries by explicit receipt references and budget summaries.
Do not centralize the entire packet journal merely because a node must
verify authority, or charge the same effect in two independent budgets.

A shared SQLite file is compatible with this rule if logical source topics,
custody and commitments are preserved. The test using three independent
stores in [Cogentia #285](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7199823593)
validates this contract with synthetic execution evidence; production
administrative admission is still incomplete.

The Principal has also clarified that the definitive strict accounting
Instant T is not yet reached. Do not spend development effort reconciling
experimental historical discontinuities simply to obtain a clean balance.
Preserve useful evidence and real obligations; establish explicit epoch
boundaries and correct forward accounting at the budget's natural locality.
See [COP FractaLog Profile](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_fractalog_profile.md#41-administrative-acts-three-source-localities-2026-11-26)
and [Instant Zéro](https://github.com/JeanHuguesRobert/inseme/blob/main/docs/cop-accounting-instant-zero.md).

### 13.2 Programmability and data-local execution (Principal clarification, 2026-12-22)

The Principal explicitly prefers bringing code to data, where feasible, rather than bringing bulk data to a predetermined execution node. Programmability makes the execution site a selectable parameter: a coordinating FractaNode may dispatch a bounded program or program reference, mandate, inputs and return contract to a capable node in the data's physical locality. Only the necessary external inputs, useful outputs and receipts need cross the locality boundary; bulky resident datasets and intermediate materializations stay local unless a concrete need justifies transfer.

The relevant locality may be an entire local network, not just one machine: computation on a workstation may use storage on a neighboring mobile node over the LAN, while a remote server coordinates the work. Select placement using actual capability, authority, available compute/storage, bandwidth, metered transfer budgets, latency and reconstruction costs. Account for both directions of metered traffic; mere remote reachability does not imply a mandate to transfer data. Avoid automatic replication or polling when an explicit on-demand operation suffices.

A useful initial storage class is cold, non-authoritative, reconstructible material (retained copies of obtainable data or reproducible outputs) on unbacked nodes. Preserve reconstruction references or recipes durably elsewhere; loss of that materialization must not destroy unique state. Storage capacity, durability, compute capacity and communication budget are distinct resources. This is a situated application of FractaCache and Minimum Sufficient Locality, not a new protocol or a claim that automatic scheduling is deployed.

**Derivation-addressing refinement (Principal observation, 2026-12-22).** The Principal relates a durable reconstruction recipe or manifest to the extension of content addressing. Distinguish location (where a materialization is), content identity (which exact bytes are sought, verifiable by digest), and derivation (how to obtain or regenerate the intended object from explicit dependencies). A digest does not guarantee availability; a recipe does not guarantee bit-identical output unless the relevant inputs, code, environment and nondeterminism are sufficiently controlled. A versioned recipe can itself be content-addressed. Keep a derivation identity distinct from the digest of its observed output, and distinguish byte-exact reconstruction from explicitly declared functional equivalence. Given an authorized need, reuse a verified local copy, locate another admissible copy or reconstruct where inputs and computation are already available, selecting by actual total cost and communication budget. No automatic reconstruction or eviction follows merely from recording a recipe.

This complements the existing [COP TraceRef and Artifact distinction](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_trace_model.md) and FractaCache's recoverability invariant. Adjacent reusable mechanisms include [Nix derivations and deriving paths](https://nix.dev/manual/nix/2.32/store/derivation/) and [IPFS content identifiers](https://docs.ipfs.tech/concepts/content-addressing/). Prefer reuse of existing manifests and content-addressed artifact contracts over a new universal storage schema. The terminology and automated resolution policy remain candidates, not a deployed capability.

**Generative redirection (Principal observation, 2026-12-22).** A resolver that lacks a materialized object may nevertheless return a useful answer: a locator of an admissible copy, a reference to a reconstruction recipe, or a reference to a capable handler. This generalizes location redirection into resolution by acquisition or computation. The response distinguishes actual bytes, resolution alternatives, and an unresolved request; it does not assert availability merely because a recipe exists, nor authorize its execution. A resolver may offer alternatives with estimated communication, compute, latency and resource costs; the requesting handler selects an admissible path under its mandate and budget. Recursive resolution needs bounded dependencies, cycle detection and final verification against the requested content identity or declared equivalence. HTTP 303 can point to an indirect response such as a manifest (see [RFC 9110 §15.4.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.4.4)); interpreting and executing that manifest belongs to the programmable application layer, not ordinary HTTP redirection semantics. Reuse existing references, FractaCache and handler routing before defining a new protocol.

**Reference-first parameter passing and FractaCache (Principal observation, 2026-12-22).** Generative redirection makes it practical to pass large arguments and results by resolvable reference rather than copying their materialized bytes across a boundary. A reference can denote an existing immutable content identity or an explicit derivation whose output has not yet been materialized. The handler may forward the reference unchanged, resolve only the part needed, or defer resolution until actual use. FractaCache can reuse a verified admissible local materialization, request a bounded projection, locate an existing copy, or reconstruct near the dependencies, according to the actual total cost and mandate. Cache reuse of derivations resembles call-by-need and memoization; it is valid only for the specified input versions, recipe, relevant environment and result equivalence, and must not suppress or replay effects of an impure operation. Results may remain in their execution locality and return by reference as well. This is reference-first transport and lazy materialization, not automatically the aliasing or mutable-variable semantics of conventional pass-by-reference: mutable references need explicit version, freshness, concurrency and write-authority contracts. Reference transport itself grants neither access nor permission to execute a recipe. Prefer existing COP artifact references and handler routing; a cache hit changes cost, not the intended result or applicable control. A useful Reality Test is a reference-only request to process a large locally resident dataset, comparing first resolution, repeated resolution, and eviction/reconstruction with a copy-based baseline, measuring transferred bytes and verified output under the same mandate. No new parameter protocol or cache engine is implied.

**Resolution paths and cognitive routing (Principal observation, 2026-12-22).** A generative redirection may specify a deterministic next step, expose a Judgement boundary, or compose both; it may also offer several alternative paths rather than prescribe one. Distinguish the nature of the routing decision from that of the downstream work: a deterministic router can select a Judgement-capable handler, and Judgement can select a deterministic recipe. A path may be refined hop by hop rather than fully prescribed at origin. This converges with existing [Cognitive Continuation Packet Routing and Store, Process & Forward](cogentia_continuation_packet_routing.md), [Judgment Boundaries](portable_continuations_and_judgment_boundaries.md), and [Informational Gravity](informational_gravity.md). Treat object resolution as a candidate specialization of cognitive routing whose objective is to obtain a specified result, without collapsing immutable artifact identity into the identity of a continuing cognitive work item. Carry the objective, reference, required capabilities, mandate, budget, provenance and return/verification contract; compare eligible alternatives by expected progress and situated total cost. FractaCache can reuse verified materializations and suitably scoped routing observations; neither a prior Judgement nor a route observation is automatically valid for a changed context, authority or budget. A mixed path advances deterministically wherever sufficient and exposes residual Judgement as a continuation. Prefer composing existing route, suspend, resume and return primitives; multiple proposed paths do not imply concurrent execution or a new protocol.

**Stigmergic resolution (research synthesis requested by the Principal, 2026-12-22).** Combine generative redirection with [Packet Attractors](https://github.com/JeanHuguesRobert/inseme/blob/main/research/packet_attractor_fractanet.md), [local path stigmergy](informational_gravity.md#local-path-stigmergy-for-a-mesh-network-learning-computer-2026-11-18) and [COP Mission Stigmergy](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_mission_stigmergy_exploration.md). A resolver may signal a known materialization, a candidate derivation, or an available capability; distinguish these declarations/proposals from observed successful resolution paths. Each actual resolution can leave source-linked, locality-scoped guidance for subsequent packets: identity or result contract, applicable recipe/capability versions, path, observed outcome, resource costs and observation validity. Reuse existing COP source traces and expiring guidance projections rather than introducing a parallel history or universal directory. FractaCache can retain verified results as well as actionable references to their acquisition or derivation paths; the guidance can outlive an evicted materialization, but current availability and admissibility must be reassessed. Reinforce paths on verified useful progress and return to Ithaca, weaken failed or expensive paths, and permit bounded alternative exploration. A cache miss, stale route or unavailable node may yield a new redirection or continuation instead of immediate failure. Judgement-derived paths may become deterministic recipes when their applicability is sufficiently established; popularity or repeated success alone does not establish semantic correctness. The resulting feedback loop (request → admissible path → execution → verified yield → local signal → future routing) is a candidate common substrate for data resolution and cognitive routing. A practical test is to resolve a reference repeatedly across the ThinkPad/POCO local network and Fracta2, then evict the derived result or make a node unavailable; compare actual metered bytes, verification and route changes. No polling, replication, new wire protocol or live deployment is implied.

> Move code toward data; let only necessary inputs, outputs and receipts cross costly boundaries.

---

## 14. Store and federation relation

COPStore is a logical persistence contract. It MUST NOT be interpreted as requiring one global physical or semantic locality.

~~~text
one Store interface
≠ one process
≠ one database
≠ one provider
≠ one machine
≠ one global locality
~~~

A conformant deployment may expose several local stores or cooperate across placements while preserving local authority and local intelligibility.

Federation SHOULD first be expressed through:

~~~text
stable identifiers
explicit references
policy
verified exchange
bounded projections
reconstructible indexes
~~~

before introducing new core ontology such as mandatory MemoryDomain, Replica, Custodian or GlobalRegistry entities.

---

## 15. Mneme and memory lifecycle

The locality principle does not require Mneme to become a new storage silo.

A durable governed memory unit should retain or expose:

~~~text
identity
provenance
epistemic status
governance
lifecycle
locality / semantic home when relevant
explicit external dependencies
~~~

The Corpus Sleep Cycle may promote, cool, archive or forget memory without moving authority into one global memory store.

Locality and temperature are orthogonal:

~~~text
local ≠ hot
global ≠ durable
cold ≠ remote
replicated ≠ authoritative
~~~

---

## 16. Promotion on pressure

Globalization should be earned by observed need.

Generalized from Packet-Backed Projection:

~~~text
local-only
→ discovered / referenced
→ repeatedly queried
→ projected / indexed
→ materially reused
→ replicated or materialized when justified
~~~

This is **promotion on pressure** at the locality level.

Do not globalize an object merely because a global system can see it.

---

## 17. Local metacognition and handler capacity

Locality applies not only to data and domain state, but to the reflexive observation of reasoning itself.

### 17.1 Local cognition includes local metacognition

A locality does not merely execute tasks; it observes, represents, and evaluates how it performs them. [FractaCognition](fractacognition_principles.md) supplies this learning and self-correction dimension.

However, metacognition must itself respect Minimum Sufficient Locality:

> **Metacognition should remain within the Minimum Sufficient Locality until Reality justifies crossing that boundary.**

Validated learning stays local by default. Do not broadcast or promote local operational insights into global rules or central registries without demonstrated recurrence and cross-locality need.

Furthermore:

~~~text
global cognitive capability
≠ global state
≠ global memory
≠ global context
≠ global authority
~~~

A cognitive network achieves collective intelligence through sufficiently closed localities, stable references, bounded projections, routing, and selective propagation—never through totalized global capture.

### 17.2 Effective control-plane coupling

The control/data-plane distinction has a close functional analogue in cognition:

~~~text
data plane    ↔ cognition
control plane ↔ metacognition
~~~

This is not an identity of substance. A checklist, confidence estimate, critique, or control decision may itself become data when another process inspects it. The correspondence concerns **function in the loop**: cognition/data-plane activity produces, transforms, carries, or decides; metacognition/control-plane activity selects, constrains, verifies, routes, and corrects that activity.

The operational invariant is therefore:

> **Every action in a data plane SHOULD be guided by the rules of the relevant control plane.**

For governed cognitive work:

~~~text
situated cognitive act
→ identify its locality
→ load the applicable local control plane
→ identify relevant constraints
→ act
→ verify the result against those constraints
→ expand toward broader control only as needed
~~~

This is **Applicable Local Control First**. It is an activation-order rule, not an authority-precedence rule. Inherited constraints remain in force, and a local control plane cannot widen mandate or cancel a stronger parent constraint. The point is cognitive salience: the rules closest to the situated act must actually be active when that act occurs.

A particularly important failure mode follows:

> **A rule that exists but is not activated when it should govern an act is a control-plane activation failure.**

If an error would have been prevented by an already-existing applicable local rule, the corrective action should not stop at repairing the data-plane artifact. Under stigmergic correction, the loop itself must be changed so that future handlers load and apply the relevant control plane at the point of action.

This gives FractaCognition a concrete coupling requirement:

~~~text
metacognition exists
≠ metacognition governs cognition

effective metacognition
= relevant control
  + timely activation
  + observable effect on the cognitive act
~~~

A control plane with no effective coupling to the data-plane actions it is meant to govern risks becoming documentary bureaucracy rather than operative metacognition.

### 17.3 Local handler incapacity is not system incapacity

A critical failure mode in distributed cognition is confusing the boundary of the current execution environment with the boundary of the system:

> **Local handler incapacity does not imply system incapacity.**

~~~text
capability unavailable here
≠ capability absent from the network
~~~

When an authorized handler encounters a capability barrier local to its environment (for example, inability to execute repository shell scripts, missing private connectors, or lack of interactive authentication), it MUST NOT collapse this into task impossibility.

Under Minimum Sufficient Locality and FractaCognition:

~~~text
current handler cannot perform required act locally
→ identify required semantic capability
→ discover an admissible capable handler / provider / shell / principal
→ package or reference sufficient continuation state
→ delegate under unchanged mandate / authority bounds
→ receive result / receipt
→ verify
→ assimilate useful yield
~~~

This maintains five cardinal invariants:

~~~text
local incapacity ≠ global incapacity
capability discovery ≠ authorization
delegation ≠ authority widening
remote execution ≠ loss of provenance
handler substitution ≠ packet identity change
~~~

A locality that cannot perform an act exports a resumable continuation (Cognitive Packet or resumable GitHub Issue) to an authorized peer; it does not surrender its mandate or assume the work is impossible.

---

## 18. Design invariants

The initial locality invariants are:

1. **Local intelligibility.** A locality SHOULD be understandable without hidden external dependency.
2. **Explicit crossing.** External dependencies required for correctness SHOULD be explicit.
3. **Global reference before global state.** Prefer references and typed correlations to needless centralization.
4. **Projection before replication.** Request the bounded representation before copying the Territory.
5. **Local history / global reference.** Keep history local unless a real cross-object invariant requires correlation.
6. **No implicit global order.** Introduce global ordering only where the domain requires it.
7. **Authority stays local unless delegated.** Data movement, Packet movement or handler substitution MUST NOT silently widen authority.
8. **Indexes are not owners.** Global indexes, graphs and caches SHOULD remain reconstructible projections.
9. **Placement is not locality.** Physical storage and semantic home are distinct.
10. **Global Maps may span local Territory.** Cartographic scope does not imply ownership or replication.
11. **Expansion is explicit.** A bounded view SHOULD expose paths for deeper traversal instead of assuming exhaustive context.
12. **Locality is fractal and situated.** The useful locality may change with the operation and scale.
13. **Applicable local control first.** Every situated data-plane/cognitive act SHOULD be guided by the rules of the relevant local control plane before broader control is consulted as needed; this ordering does not weaken inherited constraints.
14. **Control must be effectively coupled.** A control rule that exists but is not activated at the act it governs has failed operationally; correct both the artifact and the activation loop.
15. **Local incapacity is not network incapacity.** A capability absent in one locality may be routed through an explicit resumable continuation to an authorized locality without global state capture or authority widening.
16. **Coordinator loss should degrade coordination before continuity.** Where Reality has justified local retention, loss of a global discovery or routing surface SHOULD preserve bounded local knowledge, pending work, packet identity and explicit retry state without widening authority.
17. **Optimistic progress before global exclusion.** Detect actual conflicts through versions and causal dependencies, then reconcile locally when possible; do not equate optimistic locking with a guarantee of eventual convergence.
18. **Mobility without captivity.** Execution site, state residence, cache location and authority are distinct; a verified continuation handoff MAY change the first three without silently transferring the fourth.

### Normative fractality and the meta-control plane

The same structure recurs at each scale of governed action. This is analogous
to, but does not substitute for, a legal architecture of constitutional norms,
organic mechanisms, regulations, and situated acts:

| Normative function | Corpus form | Boundary preserved at each scale |
|---|---|---|
| Constitutional invariant | Shared authority, privacy, provenance, and non-capture constraints | No local rule manufactures authority or cancels an inherited protection. |
| Operating mechanism | Mandate schema, update policy, registry, continuation, plan/apply/verify and audit | The mechanism makes a rule inspectable and enforceable; it is not the source of semantic truth. |
| Local rule | Repository, subsystem, or task mandate | It specializes and attenuates the inherited envelope for its own locality. |
| Situated act | Edit, generation, commit, deployment, publication, or continuation resolution | It remains attributable, evidenced, and subject to the effective local mandate. |

This recurrence is an **invariant of scale**, not a demand for identical files
or bureaucracy at every level. Any locality that governs acts should make
explicit: its source of authority, its scope and limits, its rule for change,
and the references from which it derives. Smaller localities may express this
more compactly; they may not make it disappear.

The **meta-control plane** is therefore not a superior central controller. It
is the recursively applicable arrangement that lets a control plane itself be
located, versioned, criticized, audited, and changed without silently crossing
its authority boundary. It protects the distinction between a rule that
coordinates an act and the mandate that can authorize that act.

---

## 19. Non-goals and restraint

This note does **not** yet introduce:

- a normative Locality schema;
- a mandatory locality_id;
- a global locality registry;
- a new replication protocol;
- a new distributed database;
- a new authorization object;
- a requirement that every source be physically local;
- a rule forbidding justified global transactions or ordering.

Each new core noun still carries the burden of proof.

The principle should first be tested through existing COP, Cogentia, FractaCarta and Fractanet primitives.

---

## 20. Reality Test direction

A useful combined Reality Test should start with knowledge retained in Locality A and a cold handler operating from Locality B.

The handler should begin with only a bounded mandate, Anchor and stable references.

Success requires that it can:

1. discover the relevant locality;
2. obtain a bounded MemoryView without copying the whole Territory;
3. identify what is known and its epistemic status;
4. inspect provenance and explicit dependencies;
5. expand by ZOOM, PIVOT or REANCHOR only when necessary;
6. cross locality boundaries explicitly;
7. survive replacement of the original handler and loss of global caches;
8. reach source evidence when the action requires stronger proof;
9. return useful yield to the proper Ithaca;
10. avoid acquiring authority merely because it acquired state.

The test should record residue rather than forcing every observed need into the first schema.

---

## 21. Stable working formula

~~~text
Keep what is locally intelligible local.
Make required external dependencies explicit.
Reference before centralizing.
Project before replicating.
Correlate globally only when Reality requires correlation.
Let Maps span localities without making the Map the owner of the Territory.
~~~

The architectural objective is not maximal decentralization as an end in itself.

It is **minimum necessary dependency under preserved intelligibility, authority, traceability and capacity to act**.

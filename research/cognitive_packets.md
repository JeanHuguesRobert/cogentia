---
title: Cognitive Packets
subtitle: An Envelope and Payload Format for Human–AI and Multi-Agent Cooperation
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-05-21'
last_modified_at: '2026-12-31'
status: working-paper — Working paper
version: '0.7'
license: CC BY-SA 4.0 for text; MIT for associated schemas or code
spdx: CC-BY-SA-4.0
language: en
operational_prompt: cogentia/prompts/cognitive_packet.md
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cognitive_packets.md
last_stamped_at: 2026-09-05T00:00:00.000Z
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
  derived_from:
    - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/logique_capacitaire_jhr_forth_linkos_fractanet.md"
    - "research/cognitive_packet_closure_and_packet_native_semantics.md"
review:
  status: unreviewed
  reviewed_by: []
update_policy: UP-DEFAULT-REVIEWED
---

# Cognitive Packets
<!-- BEGIN_AUTO: trails -->
> 🧭 **Trail: From Method to Machine**
> ⬅️ Previous: [Agent-Resumable CLI](agent_resumable_cli.md) | ➡️ Next: [Agent Navigation Guide (Context Server)](../docs/agent_context_server.md)
<!-- END_AUTO: trails -->
## An Envelope and Payload Format for Human–AI and Multi-Agent Cooperation

**Jean Hugues Noël Robert, baron Mariani**  
Institut Mariani / C.O.R.S.I.C.A.  
1 cours Paoli, F-20250 Corte, Corsica

*Working paper — May 2026 (rev. Oct 2026) — v0.7*

---

## A concrete intuition: one order, several deliveries

Imagine commissioning a report. The work is divided among several contributors. One sends a result directly; another leaves a document at a collection point and notifies you; a third cannot finish and passes the unfinished work, with its instructions and evidence, to a successor. The order, each piece of work, its physical or digital carrier, its route, its delivery event, and your eventual use of the result are **different things**.

Cognitive Packets make this ordinary coordination explicit for human and machine handlers. A packet identifies bounded work and can carry or reference what an admissible successor needs. A job is one possible kind of commissioned work, not a separate universal architecture. Delivery may be immediate or deferred; producing, depositing, notifying, receiving, acknowledging, and assimilating a result are not interchangeable events. An order may correspond to several related packets, without forcing a new packet into existence for every step or message.

This postal/logistics analogy is a way to recognize familiar semantics, not a requirement that all packets be physical parcels, that every operation be asynchronous, or that the same transport or store be used everywhere. The formal envelope/payload and authority distinctions below remain normative.

## Version note

**v0.7** removes the temporary `PacketClaim` duplicate and converges multi-handler coordination on the already implemented COP `PacketClaim` (`cop.packet-claim/v1`) model. Cognitive Packets describe resumable work; COP Packet coordination owns claims, lease epochs, stale-holder fencing and generation-aware mutation semantics; local filesystem, SQL and GitHub mechanisms remain adapters or enforcement strategies.

**v0.6** temporarily named the same logical coordination role `PacketClaim`; that name is superseded by `PacketClaim` to avoid a duplicate architectural primitive.

**v0.5** adds multi-handler coordination: scoped claims, optional leases, baseline revisions, optimistic reconciliation, explicit forks, and late-result handling, while distinguishing the already-tested atomic continuation claim prototype from still-candidate distributed enforcement mechanisms.

**v0.4** incorporates the genealogical distinction between VM native closures and transportable serialized closures (prefigured in `l8`), and the substitution of serialized stack state by deterministic replay from inputs and causal traces (`side.js`).

**v0.3** introduces the **envelope and payload** distinction. A cognitive packet now has two layers:

- an **envelope** carrying kind-agnostic metadata (protocol header, provenance, context reference, transmission mode, routing, traces) that any agent — human or machine — can read without interpreting the inner work;
- a **payload** carrying the kind-specific cognitive content (continuation, objection, hypothesis, decision, failure, or routing), validated by an agent that understands the declared kind.

Continuations are no longer one *kind of packet*; they are the canonical *payload* of a packet whose `packet_kind = continuation`. The earlier `cogentia.continuation.v1` protocol maps directly to this payload as the research pattern. The current `scripts/cogentia.js` implementation uses a smaller `cogentia.continuation.v2` operational object; this changes the exact fields, not the transport story.

**v0.2** added **self-describing cognitive packets**. A packet transmitted by copy may include a minimal protocol header explaining how to interpret the packet and how to produce another one. From v0.3, that protocol header lives in the envelope (it travels with every kind, not just continuations). The rule still holds: **self-describing does not mean self-validating**.

## Genre note

This document is a **design pattern** in the sense of Christopher Alexander and the Gang of Four — not a formal specification, not an academic proof, not a normative protocol.

A pattern names something already present, in many forms, in domains that have solved related problems. It codifies a recurring structure so that practitioners recognize what they were already doing, share a vocabulary, and discuss variants. SBAR (healthcare handoffs, since 2002) and Architecture Decision Records (software, since 2011) are the closest existing patterns — the latter explicitly described by its author as "in a format similar to an Alexandrian pattern". Cognitive packets transpose the same family of patterns to the case where one or more agents in the loop are not human.

The reader looking for formal proofs, exhaustive related work, normative schemas, or completeness should expect to be disappointed. The reader who recognizes the problem and finds a useful name for it is the intended audience.

See Appendix C for known uses of the same pattern family in adjacent domains.

---

## Abstract

Current agent protocols increasingly standardize how artificial agents communicate, call tools, access resources, delegate tasks, and produce execution traces. Yet they often leave underspecified the unit of cognitive work that must be transmitted for a task to be reliably resumed across humans, artificial agents, tools, conversations, repositories, and workflow systems.

This paper introduces **cognitive packets**: structured units of cognitive work composed of two layers. An **envelope** carries kind-agnostic metadata — protocol header, provenance, context reference, transmission mode, routing, traces — that any receiver can read without interpreting the inner work. A **payload** carries the kind-specific cognitive content — continuation, objection, hypothesis, decision, failure, or routing — validated by an agent capable of handling that kind. A cognitive packet is neither a prompt, nor a message, nor a task, nor a trace, although it may contain or produce all four.

The paper distinguishes two transmission modes. A packet may be transmitted **by copy**, embedding the necessary context for portability, or **by reference**, assuming a shared, stable, and accessible context. This distinction mirrors pass-by-value and pass-by-reference semantics in programming.

The envelope/payload split is the standard envelope-and-content pattern familiar from HTTP, email, and most transport protocols. Here it serves a specific cooperative purpose: a routing agent (human or machine) can validate, dispatch, queue, archive, or acknowledge a packet by reading the envelope alone, leaving the cognitive interpretation of the payload to whoever can handle the declared kind. New kinds may be added without modifying the envelope.

Version 0.2 introduced **self-describing packets** — the envelope may carry not only the state required to resume work but also the minimal convention required to interpret the packet and produce another one. From v0.3 the protocol header lives in the envelope, so self-description benefits every kind, not only continuations. This enables protocol propagation by copy/paste without requiring prior installation, shared tooling, or a preloaded system prompt.

Cognitive packets are presented as a minimal semantic payload layer compatible with agent-to-agent protocols, tool protocols, workflow engines, command-line tools, Git repositories, todo systems, and ordinary copy/paste. Their role is not to replace existing infrastructure, but to make human–AI and multi-agent cooperation more resumable, auditable, and operationally reliable.

---

## Keywords

cognitive packets; envelope and payload; continuation; multi-agent systems; agent orchestration; human-AI cooperation; copy/paste; pass by value; pass by reference; self-describing envelope; resumability; traceability; Cogentia; second method; agent-resumable CLI.

---

## Umbrella Cognitive Packet — coordinating adaptive packet graphs (working pattern, 2026-10-26)

An **Umbrella Cognitive Packet** is a cognitive packet whose payload coordinates a bounded, evolving graph of other cognitive work packets. Unlike an ordinary continuation that carries one resumable work unit, the umbrella preserves the *shared finality, dependency graph, interfaces, decision gates, integration criteria and closure condition* of a multi-packet endeavour.

Its characteristic metacognitive operation is **revision of the work decomposition itself** when exploration encounters new evidence, productive branches or dead ends. The umbrella is therefore not a rigid project plan, a perpetual backlog, an automatic supervisor, a new source of doctrine, or an authority above the Principal and the governed sources.

An umbrella uses the existing packet **envelope/payload** and by-copy/by-reference conventions; `packet_kind: umbrella` is a candidate semantic specialization, **not** a claim that all runtimes or COP schemas already recognize this kind. GitHub Issues provide one practical incarnation, not the essence of the pattern. Coordination/lease ownership belongs to existing COP PacketClaim mechanisms; do not create a parallel locking protocol.

Minimum useful umbrella payload:

1. **Shared goal and falsifiable acceptance:** what observable outcome will justify closure?
2. **Current evidence and source authority:** immutable references, latest accessible revisions, explicit UNKNOWN, disclosure limits.
3. **Graph of child work:** existing packets first; dependencies, interfaces, outputs and owners where established; proposed children only when independently executable.
4. **Decision and effect boundaries:** what may be explored or edited, versus what requires distinct approval (public release, third-party communication, deployment, irreversible acts).
5. **Replanning record:** discovery, contradiction, branch opened/abandoned, motivation and effect on existing nodes; preserve old decisions as dated traces.
6. **Integration and Reality Tests:** child receipts PASS/FAIL/BLOCKED, cross-child coherence, anti-regression, demonstrated external effect versus merely completed artifacts.
7. **Return to Ithaca:** terminal synthesis, completed or explicitly transferred residues, closure; do not leave an umbrella open merely awaiting unrelated future events.

```text
umbrella finality + boundaries
          ↕  evidence-driven revision
qualified sources → bounded children (parallel where independent)
          → integration / contradiction / Reality Tests
          → coherent deliverable + receipts
          → closure / transfer of residual watches
```

**Occam test:** if one packet and an ordered checklist suffice, do not create an umbrella; if an existing umbrella covers the goal, link it rather than duplicating the authority. A child is worth creating only for genuine independent continuation, divergent dependencies, specialized handler/risks, or a separately testable deliverable.

**Conversation-to-packet attachment first (agile, anti-proliferation):** a
conversation is a temporary cognitive handler, not an automatic packet factory.
When it produces a material Act, decision, observation or unresolved question,
search for the best existing packet(s) first, including completed ones whose
historical or prospective continuation is relevant. Multiple packet links may
be appropriate for one conversation or Act, with explicit roles (primary
continuation, supporting evidence, dependency, contradiction) rather than an
arbitrary exclusive owner. Do not treat textual similarity alone as identity;
check shared finality, evidence, causal lineage, constraints and future
handler needs. Preserve a trace of why the attachment was chosen, with
uncertainty where material. Only create a new packet when no existing packet
provides a coherent home for *independently continuable* work. Otherwise a
plain durable Act trace may suffice.

The packet graph is a **present-tense, revisable projection**, not a rigid plan
that can capture future possibilities. Re-parenting, merging work loci,
splitting genuine independent branches and retiring unhelpful links must
preserve packet IDs, historical relations, receipts and the dated reason for
reorganization. New evidence may change organization without rewriting what
was originally known or decided. The intended result is progressively clearer
work coordination **without automatic growth in packet count**. An exact
`dedupe_key` for active continuations is useful but is not semantic
conversation-to-packet reconciliation, especially across completed packets.

**Relation to the Spirit of Synthesis (Potentics):** attaching one
conversation's Acts to several already existing packets is first an
*organization/reconciliation* operation, not automatically a generative
synthesis. The [Spirit of Synthesis](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics.md#35-spirit-of-synthesis)
refers more specifically to the possible **emergence of new reachable
capabilities or combinations** when previously separate observations,
methods, people, or partial solutions interact. Therefore semantic packet
linking serves two distinct outcomes: reduce fragmentation and duplicate
work; *sometimes* enable new work that neither packet could have supported
alone. The latter must be established by observable effects, not inferred
from a more connected graph. Preserve dissenting or incompatible packet
claims; never force conceptual unity merely to increase apparent synthesis.
An agile packet graph remains revisable, so today's useful synthesis cannot
become tomorrow's mandatory decomposition. This is a conceptual connection,
not a proposal for a separate Spirit-of-Synthesis daemon, mandatory new
packet kind, or additional governance layer.

**Mechanism hypothesis (2026-11-08, not yet demonstrated):**
The observed emergence of organization in cosmic and biological history is
**not** what is hypothesized here. The hypothesis concerns this **particular
means** of generative composition, as distinguished from mere classification.

Semantic reconciliation of conversational Acts with previously separate
Cognitive Packets may be **one means by which the Spirit of Synthesis acts**.
The potentially generative step is not matching or filing the packets, but
composing their observations and capacities so that some additional Possible
becomes accessible. This precise causal hypothesis is retained in the
[canonical Potentics definition, §3.5](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics.md#35-spirit-of-synthesis).
Observed attachment/deduplication alone does not establish generative synthesis.

### Friends / prior art for semantic attachment and learning (research update, 2026-11-08)

The following are **independent antecedents and reusable commons**, not
competitors to be outclaimed. They resolve different pieces of the problem.
No single cited system is asserted to implement the Cogentia packet/Act/COP
contract end-to-end, and benchmark outcomes do not establish local fitness.

| Friend and source | Established contribution | Specific use / boundary for Cogentia |
| --- | --- | --- |
| [A-MEM (2025)](https://arxiv.org/abs/2502.12110), [open source](https://github.com/agiresearch/A-mem) | Zettelkasten-inspired dynamic indexing and linking of agent memories, with evolution of existing notes | **Retrieve and attach first**, revise contextual links; memory-note similarity alone does not imply packet identity, finality or authority |
| [Graphiti / Zep temporal KG (2025)](https://arxiv.org/abs/2501.13956), [open source](https://github.com/getzep/graphiti) | Time-aware ingestion of conversations and structured data, historical fact validity and changing relations | Keep **when something happened** distinct from **when it was recorded/learned**; never overwrite a former belief with today's interpretation |
| [Doyle's Truth Maintenance System (1979)](https://dspace.mit.edu/entities/publication/5377b306-4ecc-4687-b1f5-78cbb4a0543a) and [de Kleer's ATMS (1986)](https://doi.org/10.1016/0004-3702(86)90080-9) | Explicit justifications, assumption sets, alternative contexts and belief revision | Record explanations for proposed packet links, keep competing Janus.Past branches; **do not equate** a belief-management technique with established truth |
| [W3C PROV-O (2013)](https://www.w3.org/TR/prov-o/) | Shared vocabulary of Entities, Activities, Agents, associations and derivations | Map our existing Acts, Artifacts and provenance by **projection**, not by creating a second sovereign history or granting new permissions |
| [Hayes-Roth's blackboard control architecture (1985)](https://doi.org/10.1016/0004-3702(85)90063-3) | Opportunistic invocation of heterogeneous knowledge sources based on a shared problem-solving situation | Conversations/handlers can enrich a **shared work situation**; preserve packet ownership and no hard dependency on a central blackboard |
| [LangGraph durable checkpoints](https://github.com/langchain-ai/langgraph) and [Temporal workflows](https://docs.temporal.io/workflow-execution) | Persistent execution, history, human intervention and recovery; Temporal also provides durable event-based workflows | Reuse continuation/recovery patterns where appropriate; **thread or workflow execution identity is not cognitive packet identity**, and not a COP effect grant |
| [Microsoft GraphRAG local/global/DRIFT retrieval](https://github.com/microsoft/graphrag/blob/main/docs/query/overview.md) | Retrieval at different graph scopes, including query refinement from community context | Candidate discovery should combine lexical/semantic/local links and wider related work; avoid costly global graph regeneration on every conversation |
| [IETF Bundle Protocol v7 (RFC 9171)](https://www.rfc-editor.org/rfc/rfc9171.html) | Store-carry-forward transport over disrupted networks | Established transport analogy; a Bundle's routing/delivery semantics do not by themselves convey cognitive meaning or authorized effects |
| [Zep Agent Skills / *Learning by Doing* (2026-11-01)](https://arxiv.org/abs/2611.01386) and [open Agent Skills format](https://github.com/agentskills/agentskills) | Compiles versioned reusable procedural skills from **verified traces**; reports validation and provenance | Assimilate useful real Acts into portable procedures only when grounded and warranted. New research: reported evaluations are **not** proof of general production reliability |
| [Graph-based Agent Memory survey (2026)](https://arxiv.org/abs/2602.05665), [living open bibliography](https://github.com/DEEP-PolyU/Awesome-GraphMemory) | Taxonomy of extraction, storage, retrieval, memory evolution and research resources | Maintain links to the **Friends**, prefer contributions upstream, and avoid announcing already-existing ideas as inventions |

**Operational consequence, using existing infrastructure first:**

1. From a concrete conversation Act or observed GitHub/COP event, identify its
   provenance and whether independently resumable work actually exists.
2. Query **existing packets first** using direct IDs/lineage and available
   lexical/contextual search; optionally rank semantic candidates, but
   preserve the evidence and explanation of the match. Explicitly allow
   *several* relevant packets and non-attachment.
3. Attach only the useful observation, contradiction, derived relation or
   candidate next action as a trace with original source and time.
   Suggestions are not authoritative changes to packet history or mandate.
4. Keep new interpretations and concurrent hypotheses **revisable**.
   Relabeling a completed packet is not automatically reopening its work;
   a cross-link is not necessarily a merge.
5. When an actual return demonstrates reusable procedural learning, offer
   an existing versioned skill or guidance update; do not publish an
   unverified agent-generated recipe as established competence.
6. Create a new Cognitive Packet **only** when a genuinely independent
   continuation has no coherent pre-existing home; record the reason and
   allow later restructuring without historical erasure.

**Concrete present gap:** `scripts/cogentia.js` currently uses `dedupe_key`
for exact deduplication of **active** continuations, not semantic matching
across completed packets and multiple corpus locations. Prior-art systems
suggest mechanisms and interoperable formats but should **not** be installed
as a mandatory database, new scheduler, or central authority merely to
resolve this gap. Apply FBF and existing on-the-job examples; a simple
traceable candidate suggestion is preferable to a large synthetic testbed.

**Implemented read-only bootstrap (2026-11-08):**
`scripts/cogentia.js packet relate --text "..." --json` (or `--file path`)
scans local continuations (including completed), issue packets and research
Markdown, and returns `cogentia.packet_relation_proposal.v1`: ranked candidate
references, matched terms, source excerpt, decision `review_required` and
explicit `packet_creation_assessed: false`. `--root repo` bounds scope.
The ranking is **explainable lexical overlap**, *not* embedding-based
semantic reconciliation, a verified shared finality, an automatic Act
attachment or a COP authorization. It writes nothing. This modest candidate
finder makes an existing handler decision less blind while leaving semantic
judgment, cross-repository discovery, attachment receipts and governance to
future work driven by real use. Deterministic tests are in
`test/packet-relate.test.js`.

**Judgment Continuation handoff (2026-11-08):**
The `packet relate` CLI additionally supports `--judgment-preview` (no
mutation) and explicit `--emit-continuation`, which uses the **existing**
`emitContinuation` store and `kind: judgment`, with a stable content-based
`dedupe_key`, candidates, line evidence, source text, review criteria,
`required_capabilities: [semantic_judgment]` and typed expected JSON return
(`cogentia.packet_relation_judgment.v1`). An empty discovery does not
create a Judgment task. Repeating an identical request reuses the active
Continuation. No model invocation, automatic dispatch, packet attachment,
COP permission or semantic judgment is implied. The handler, when available,
examines candidates and may conclude `no_attachment` or `needs_evidence`.
Integration tests exercise actual store creation and deduplication in an
isolated registry. **Assimilation of approved judgments remains a separate
follow-up concern**, not an undocumented effect of this flag.

**Work ownership and return-as-continuation invariant (2026-11-08, revised):**
Emitting a Continuation **does not divest the issuer / parent Cognitive Packet
of its work** and does not give the handler the mandate to appropriate,
complete, extend or redirect that parent work. The delegated task is bounded
by its question, expected result and authority. The *return* is the
**intended continuation of the parent computation**, not necessarily a
literal network address or an obligatory field in the child packet.

For current `cogentia.continuation.v2` CLI emissions, every new record
now has a `return_contract`: the same continuation's durable
`continuation:<id>/resolution` reply slot, plus **optional** explicit
`result_recipient` and lineage (`context.parentRef` / `parent_ref` /
`parent_packet_ref`, or packet/subject identifiers). `packet relate`
accepts `--return-to` as an explicit override, **not a requirement**.
Its Judgment request still explicitly forbids work ownership or effect
authority transfer. A result recipient or inherited parent points toward
*who may resume*, not a license for the judging handler to do so.

On CLI `continuation resolve`, `resolution.return_state.result_available`
records that the result has been deposited in the originating reply slot,
with `delivered: false`. Reading, accepting, rejoining, resuming, and
acknowledging it are separate operations; the local resolver cannot claim
delivery merely because it wrote JSON. Old records without the new fields
remain readable and get a derived return contract when resolved. A
subject line alone identifies the **work**, not necessarily the person or
process authorized to decide its fate.

**Existing-producer audit (2026-11-08):**

| Path / producer | Existing continuation linkage | Findings / remaining gap |
|---|---|---|
| `continuation-acp-server.js` | `session/prompt` emits, polls the same continuation ID, and sends the resolution as `agent_message_chunk` to the original session | **Actual return path exists** in this adapter; session timeouts still require a later resume |
| `cogentia.js` `docs judgments`, README reviews, `index`, `triage`, conceptual issues, issue resumability | `subject` and structured context identify the underlying repository work; reply is in the shared continuation store | Return is **pull-based**, with no automatic consumer notification or resumption |
| `cogentia.js` `embeddings`, `semantic-search`, capability and clarification delegates | Work/query identifiers and expected result are explicit | Result is stored, but **the original query/operation is not automatically re-entered**; no handler work takeover is authorized |
| `continuation-frontier-f2a.js` | Parent references and explicit OR/AND joins for funded branches | Designed for explicit joins; a branch result does not itself authorize joining or parent ownership |
| `senatoriales-ioc.js` | Typed continuation with a `resume_command` directing a designated question/answer flow | A separate, purpose-specific continuation producer; not the common CLI store |
| `migrate-frontmatter.js` | Legacy `cogentia.continuation.v1`, context with repository/file and expected result | **Independent legacy emitter**; it bypasses the common V2 producer and thus does not yet inherit its return contract |

The central finding is **not** that every producer was already safe: there
is no universal enforcement that a judging handler returns only the bounded
result, or that an authorized parent resumes it. This audit hardens the
common store's invariant and identifies adapters/legacy producers requiring
future convergence. Do not add mandatory return addresses to old packet
formats just to mimic the common store.

**Continuation producer harmonization — inventory and contract (2026-11-17):** [Tracking: Cogentia #336](https://github.com/JeanHuguesRobert/cogentia/issues/336).

The initial audit above already established several non-equivalent producers.
The live follow-up adds a **pure, read-only catalog** in
`scripts/lib/continuation-producer-taxonomy.mjs` and a diagnostic command:

```bash
node scripts/ops/audit-continuation-producers.mjs
node scripts/ops/audit-continuation-producers.mjs --catalog
```

This is **classification before migration**, not another queue or another
Continuation protocol. Separate three independent dimensions:

1. **Why was work suspended?** Its *production class* (judgment boundary,
   missing data, unavailable capability/input, computational checkpoint,
   recurrence, composition/fork/join, or external I/O). This determines the
   *kind of request and return contract*; it is not a provider name.
2. **What is being externalized?** A local closure or resumable state, a
   versioned primitive SQLite record, a portable Cognitive Packet with
   explicit Packet Closure, or a COP `cop/continuation` declaration. These
   are optional representations/capabilities, **not** exclusive work kinds.
3. **Under what authority will a proposed effect run?** A local, effect-free
   computation may need no COP mandate; a consequential or external provider
   dispatch must independently pass COP admission, claim and budget. Merely
   producing a continuation never confers this authority.

The earlier informal "C0/C1/C2/C3" description corresponds roughly to:

| View | Concrete implementation | What it guarantees / does not |
|---|---|---|
| C0 — execution continuation/descriptor | `inseme/cop-kernel/src/continuation.js` | Suspended location/state; **not** by itself a durable independently executable runtime |
| C1 — durable primitive | `scripts/lib/primitive-continuations.mjs` | CAS, journal, memo, snapshots and portable state, **without** COP or automatic provider effects |
| C2 — packetized | `research/cognitive_packets.md` envelope/payload; Packet Closure; `cop/continuation` | Routable work, lineage, handler-relative closure and result delivery; does not imply mandate |
| C3 — governed | existing COP event store, PacketClaim, budget, admitted provider and receipts | Authority-bound execution; optional composition with a continuation, not a replacement for the substrate |

**C0–C3 are explanatory viewpoints, not formal product versions, a mandatory
ladder, or a replacement for the distinct Scheduler Levels 1/2/3.** A
`createContinuationDescriptor` explicitly has a COP-shaped descriptor despite
being only in memory; a `cogentia.continuation.v2` is already stored atop the
*primitive* SQLite engine. Some work is packetized without being governed.

Seven *production classes* (with one reusable mechanism per class, not one
engine per repository or website):

| Class | Production mechanism | Completion / parent responsibility |
|---|---|---|
| `judgment_boundary` | Typed decision question, allowed decisions, evidence and origin reply slot | Deposit typed judgment, reconcile into caller/parent; do not silently modify source |
| `data_dependency` | Requested data schema, input fingerprint, provider-independent dependency reference | Validate data, then actually re-enter the suspended computation (not merely store a result) |
| `external_capability_wait` | Missing capability/input and bounded request, potentially human | Resume when evidence/capability is accessible; avoid provider-specific fallback baked into issuer |
| `checkpoint_resume` | Checkpoint + code/version and memo slots + resumption conditions | Replay or resume the same computation, preserve previous effects and original sources |
| `temporal_recurrence` | Due time and successor mission relation | Run one mission and record receipt; a date/cron task alone is not necessarily a Continuation |
| `composition` | Child packet, parent link, join/combinator and explicit return target | Child returns a result; original parent owns join and onward work |
| `external_io` | Effect intent, request correlation and response/uncertainty slot | Verify external receipt; unknown outcome stays uncertain and is never blindly re-sent |

Common **proposal-to-effect boundary** across the seven classes:

```text
source / trigger
  → classify reason for suspension (or explicitly unknown)
  → prepare typed ContinuationIntent + stable identity/dedupe
  → validate closure, return contract, parent lineage, confidentiality
  → materialize in chosen local store or packet (no implicit dispatch)
  → optional governed admission for actual semantic effect
  → handler executes; event/receipt/result returned to original owner
  → reconcile/advance via CAS and causal references
```

A minimal intended interface is
`prepare({producer_ref, producer_class, origin_ref, triggering_fact_ref,
 idempotency_key, work_ref, closure, return_contract, constraints}) → proposal`,
followed by distinct `materialize(proposal, store)` and **only where needed**
`admitAndDispatch(packet_ref, mandate, provider, budget, claim)`.
The production shape is now implemented as a **pure, preview-only
factory** `prepareContinuationProduction` in
`scripts/lib/continuation-production-recipes.mjs` (P1 of Cogentia #336).
Each of the seven families validates its own minimal fields, sharing one
identity/provenance/resumption/return shell. Stable `identity_ref` hashes the
producer/class/origin/idempotency key; an independent `request_fingerprint`
detects changed proposed work under the same identity. A missing return owner
or result slot, missing resumption context, unknown class or cyclic/non-JSON
input is rejected. Privacy defaults to `restricted`, never public.

**This is not yet the public wire protocol, a materializer, an actual scheduler
or an existing emitter adapter.** The factory deliberately returns
`status: prepared_only`, `source_materialized: false`,
`provider_dispatched: false`, `cop_authority_granted: false` and
`external_effects: 0`. All old producers continue to work unchanged until
individual adapters exercise this gate in production. The class-specific
shape is an empirical starting point, not a mandate to retrofit arbitrary
existing records or invent missing inputs.
In particular `return_contract` must not be mistaken for a runnable handler;
`resume.command = "continuation resolve ..."` only writes an answer slot.
The source owner must still be notified or re-entered under its own contract.

**Common progression contract — incremental qualification (2026-12-24, #336).**
The seven production families differ in the reason for suspension and in the
evidence that makes a particular transition meaningful. They need not have
seven recovery engines. The Packet/Continuation Machine (§3 and §10) permits
zero, one or several successors; the contract below applies to **one
identified causal transition**, not a mandatory linear global state machine.

| Durable fact or current condition | Local progression |
|---|---|
| Verified completion of this transition | Settled; preserve its receipt, do not repeat it |
| Outstanding claim or dispatch intent for this transition | Intent pending; observe/reconcile, do not blindly redispatch |
| No completion or intent, condition satisfied | Candidate for execution; ordinary admission and commit fence still apply |
| No completion or intent, condition unsatisfied | Wait |
| Relevance boundary elapsed | Review required before a new dispatch |
| Insufficient evidence to determine readiness | Unknown; do not infer executability |

A claim for an earlier stage is not a claim for a successor stage. A
returned result is not automatically an assimilated result. A settled
transition is not necessarily a completed Packet. Neither priority,
authority, provider availability nor the meaning of the transition follows
from this projection.

The common pure function `projectContinuationTransition` now lives beside
`projectCognitivePacketProgress` in
`scripts/lib/cognitive-packet-progress.js`. It accepts a scoped completion
reference, an outstanding intent reference and a readiness observation.
The caller supplies those facts from its existing authoritative history.
It creates no persistent state and does not verify references itself.
The existing MCP Tasks stage recovery and generic resident event pull
reuse this projection (including the latter's transactional dispatch
fence); their identity, admission, claims, temporal checks, receipts and
wire statuses remain unchanged. Other producers retain their existing
implementation until a useful adapter is qualified.

The common algebra is tested for all seven reasons for suspension; the
existing process-death tests separately establish concrete behavior for
selected paths. In particular a weekly successor may be materialized from
a completed local mission without new COP authority, whereas an uncertain
external effect requires its actual receipt or reconciliation. A
capability declaration or clarification answer alone is insufficient to
demonstrate the required capability became accessible. The full
`external_capability_wait` return-to-origin scenario and autonomous
cross-week catch-up are distinct remaining experimental frontiers.
See [resident qualification](../docs/resident-inox-continuation-pull.md).

**Reality snapshot (Fracta2 local registry, 2026-11-17):** 473 stored records:
274 `index.document_role_judgment`, 123 `semantic-search`, 63
`guide_answer_judgment`, 11 `embeddings-index`, and 2 `routing`. Aggregating
known legacy `kind`s yields 337 judgment boundaries, 134 data-dependency
records and **2 unclassified routing** records (intentionally not guessed).
Statuses: 393 active, 76 resolved, 4 cancelled. **All 473 advertise only a
`continuation resolve` return-slot command, not a verified `resumeTo`
handler.** This is the concrete missing link in a general scheduler, not
proof of 473 runnable jobs. Counts are point-in-time and apply only to the
local continuation registry, not all primitive conversation turns, fork
packets, or COP EventStore declarations. The old `kind` describes the task,
not necessarily which concrete program originally emitted it; provenance
is not reconstructed retroactively from a title or subject.

**Continuation target is independent of producer class (2026-11-17,
Scheme `call/cc` clarification):** The seven producer families above classify
*why independently addressable work was externalized*. They are **not** a
complete taxonomy of control-flow mechanisms. A CPU `ret` often advances the
instruction pointer from an address saved on a call stack; in ordinary
pseudocode one can write `IP = *SP++` for a particular calling convention.
That operation consumes an implicit return context. Scheme's
`call-with-current-continuation` (`call/cc`) is stronger: the current
continuation is captured as a first-class procedure, potentially invoked
more than once. Capturing a machine call stack is not the same as safely
serializing a closure for a foreign runtime or replaying external side effects.
See [R7RS §6.10](https://standards.scheme.org/r7rs-html5/index.html)
and the pre-existing [Agent-Resumable CLI](agent_resumable_cli.md).

The operational abstraction is:

```text
Continuation = RESUMPTION TARGET + REQUIRED CONTEXT
               + optional WAKE CONDITIONS + optional RESULT/RETURN CONTRACT
```

Its *implementation* depends on the execution locality. Three concrete,
**persistable target-reference forms** are now supported by the effect-free
P1 proposal validator (none executes code):

| Target | Minimal example | Actual mechanism / boundary |
|---|---|---|
| `task_step` | `task_ref`, `step_ref`, optional `packet_ref` | A task-local cursor/step reference; a runner must **implement** selecting and entering that Step. Current `Cop-kerneltasks.js` step storage and `markTaskStepCompleted` do **not** themselves implement this next-step runner. When routing/effects/claim become independent, promote to a Packet rather than making a Step a new authority. |
| `process_command` | `program_ref`, `argv[]`, optional `cwd_ref`, `env_ref` | New process/script invocation. It is a continuation of the **workflow**, not restoration of the terminated Bash interpreter's execution stack. Requires a real executor and its own effect authorization. |
| `handler` | `handler_ref` | Resolver dispatch as in `createContinuationDescriptor({resumeTo})` and `executeContinuation`. A handler reference is not proof that the handler is installed or authorized. |

There is also the vastly more common **implicit in-process continuation**:
a return address, stack frame, local callback, coroutine state or a closure
captured by `call/cc`. It normally needs **no durable ContinuationIntent,
Packet or COP entry at all**. A raw `IP` is meaningless outside its runtime
and is deliberately **not** an allowed serializable target. For an independent
recoverable subtask, externalize the minimum sufficient state instead of
trying to transfer a native stack frame. Multi-shot continuations are a
language-level capability; the default for governed non-idempotent effects
must remain **one-shot / idempotently committed**, or separately forked with
new identities and independent effect authorization.

A *wake trigger* (`waitForEvents`, `resumeAfter`, an available dependency) is
not a resumption target. A *result recipient* is not automatically an
executable target either: `continuation resolve` deposits a result, but does
not by itself advance the originating computation.

**First actual Packet-backed `task_step` implementation (Inseme
2026-11-17, [commit 5b427aa](https://github.com/JeanHuguesRobert/inseme/commit/5b427aa09d2c397ff799d290d89f33842d0e622d)):**
`packages/cop-core/src/packet-task-step-cursor.js` now stores an immutable
finite step plan and atomically advances its current COPStep under the
*existing* canonical Packet topic using COP EventStore's `BEGIN IMMEDIATE`.
Its `projectPacketTaskSteps` exposes a durable `resumption_target` compatible
with the P1 `task_step` descriptor. `advancePacketTaskStep` requires the
expected step and cursor version, is idempotent by transition, and refuses
to advance under an effective `Parked`/`Suspended`/`Archived` barrier.
Two separate **Node OS processes** contending on the same SQLite journal
produce exactly one committed next-step advance; a restart reconstructs the
same next step. The parent-only `Resume` does not implicitly warm its child.
The full `@inseme/cop-core` test suite and build pass.

**Scope:** this advances the **persistent pointer** to the next Step,
not a native JS instruction pointer, not the `createTaskStep` legacy storage
row and not a remote handler execution. No effect permission follows from
calling `advancePacketTaskStep`; the executing actor still needs its real
PacketClaim/mandate/budget at any consequential effect boundary. Existing
COPTask/COPStep storage APIs remain unchanged, and dynamic branches/loops
or process-command execution are intentionally out of scope. This is P2's
first low-level materialization/advancement primitive, **not** complete P2
migration of all historical producers.

**P1 correction in code:**
`prepareContinuationProduction(..., resumption_target)` now validates those
three explicit address shapes, including script arguments, and retains the
existing strict external judgment return contract. For **self-directed**
`checkpoint_resume` or `temporal_recurrence` it permits a deliberately
absent result recipient *only when an explicit resumption target exists*.
The legacy preview path remains compatible. The returned proposal is still
`prepared_only`: it neither changes a COPStep cursor nor invokes a shell,
handler or provider, nor creates or grants a COP effect. This preserves
separation of the conceptual control operation from its concrete executor.

**Catalogue optionnel des protocoles connus (2026-11-17) :** un protocole
de continuation est une convention versionnée d'interprétation et de retour,
**pas** une classe de producteur, ni une représentation obligatoire, ni un
contrat d'autorité. Un catalogue utile peut donc coexister avec la diffusion
par copie sans registre requise dans §7.3.
[Catalogue documenté](../docs/continuation-protocol-catalog.md) et
`scripts/lib/continuation-protocol-catalog.mjs` : huit protocoles recensés,
recherche/inspection pure, extensions auto-décrites non exécutables, protocole
inconnu conservé comme interprétable. Les fiches séparent les implémentations
réelles (curseur COP, parent-join, observateur de résultats, Judgment CPS
spécialisé) des descriptions sans exécuteur (script, objectif libre, attente
de dépendance). La reconnaissance d'un protocole ne donne jamais mandat,
budget, PacketClaim, autorisation de divulgation ni preuve d'exécution.

**MCP Tasks 2026-07-28 : standardisation des interactions agentiques** — voir
[la façade Tasks/COP](../docs/mcp-tasks-cop-bridge.md) :
`server/discover` facultatif pour le client, extension Tasks annoncée et
déclarée par requête, `taskId` interrogeable via `tasks/get`, retour différé,
entrées complémentaires via `tasks/update`, annulation coopérative.
La connaissance du protocole ne constitue ni une autorité COP, ni une
garantie de résultat. La façade MCP de Cogentia reste non annoncée tant
qu'un vrai adaptateur persistant n'est pas installé.

**Raccordement aux protocoles d'interaction existants (2026-11-17) :**
Un protocole de continuation peut utiliser comme adaptateur un protocole
standard d'invocation (processus Unix, MCP `tools/call`, HTTP/OpenAPI, gRPC,
webhook) ; il ne doit **pas** être assimilé à ce seul transport. La nouvelle
[annexe d'interopérabilité](../docs/continuation-protocol-catalog.md)
compare arguments, flux, état de retour, résultat différé, correlation,
reprises et incertitudes. L'extension **MCP Tasks 2026-07-28** (handle durable
et `tasks/get`) et **MCP MRTR** (besoin d'entrées complémentaires) sont des
modèles de continuations directement pertinents, mais non prouvés comme
pris en charge dans notre MCP actuel. Les providers Unix et MCP existants
sont à réutiliser : pas de deuxième serveur ni d'exécuteur fictif.

**Paquet de démonstration CPS/Judgment (2026-11-17) :**
[CPKT-2026-010 — Reprise, accounting strict, traces fractales et liberté de sortie](CPKT-2026-010_cps_judgment_reprise_comptabilite_portabilite.md)
porte le mandat de vérification *emit → stop → Judgment → réentrée réelle*,
avec remplacement de provider, localité minimale et exit test. Il reste
**ouvert** : sa rédaction ne prouve pas le fonctionnement de bout en bout.

**Agentproto / CMMN / OASF (2026-11-17) :** une étude croisée
[de leurs frontières conceptuelles et points d'intégration](integration/agentproto-cmmn-oasf-interop.md)
distingue la filiation des dialogues inter-Hops (agentproto, encore I-D),
les dossiers à planification adaptative et tâches facultatives (OMG CMMN 1.1),
et la description/discovery des agents et skills (OASF 1.1). Aucune de ces
notions n'est l'identité canonique d'un Cognitive Packet ni une source de
mandat COP. Documenter les projections sans construire trois systèmes de
stockage concurrents.

**Migration order, not a forced global conversion:** first classify current
producers and add tests at each actual ingress (CLI/MCP/ACP, frontmatter,
embeddings, sleep-cycle, composition and conversation bridge). Then make one
class factory at a time emit a typed `ContinuationIntent` with a *working*
return/re-entry contract, reusing its existing store. Only promote a packet
to COP when that particular effect needs COP admission. Never auto-dispatch
all old rows merely because a class is recognized. Leave ambiguous source
provenance and `routing` rows as `needs_producer_evidence` until inspected.

**Scheduler drain-loop invariant and starvation audit (2026-11-08):**

The previously agreed operational goal is **not merely to monitor** the
Continuation backlog: one or several Schedulers must repeatedly select an
eligible Continuation, acquire exclusive processing rights through the
*existing COP PacketClaim*, invoke a qualified handler under its mandate,
record the result, make the parent continuation runnable again, and repeat
until no **currently runnable** work remains or a bounded resource/time
budget ends. Work waiting for capability, data, time or authorization is
**blocked/hibernating, not silently completed or starved**. Do not create a
second queue authority or duplicate the COP coordination protocol.

**Live code inspection:**

- `scripts/lib/fracta-scheduler.js` `runFractaCycle()` executes six
  corpus-maintenance stages. Its `continuations_maintenance` hook, wired
  in `scripts/cogentia.js` `scheduler.run-cycle`, currently **counts alive
  continuations** and does not claim, select, judge, deliver, resume or drain
  them. Therefore a successful FractaScheduler cycle **does not imply any
  backlog work was processed**.
- `inseme/packages/cop-kernel/src/scheduler.js` `COPScheduler` can register
  waiting continuations, respond to time/events, invoke a resolver, and,
  when mutation coordination is configured, use a COP PacketClaim. It is
  primarily event-driven, not yet a generic fair drain loop over the
  durable `.cogentia/continuations` backlog. It does not prove fairness
  merely because it has a timer.
- `inseme/packages/cop-kernel/src/packetCoordination.js` provides a COP
  event-store claim implementation with lease epochs and stale-claim
  rejection, as well as an in-memory coordinator; independent-process,
  shared-store atomicity and effect-provider fencing require confirmation
  on the selected deployment adapter. The filesystem optimistic-claim
  prototype in `scripts/lib/resolver-registry.js` is **not wired** to
  `continuation-acp-server.js`; do not infer exclusive processing from it.
- `scripts/continuation-acp-server.js` demonstrates a **real return to the
  waiting session** once a specific continuation is resolved. It does
  not itself provide global fairness across a durable shared backlog.

**Required scheduler selection protocol:**

1. Project the open runnable frontier using capability, mandate,
   prerequisites, lease/claim state, due time, deadline, priority, and
   chronological waiting age. Never treat all `active` records as runnable.
2. Apply a documented **anti-starvation** rule, such as aging of effective
   priority or bounded bypass count among continuously eligible packets;
   preserve an explicit upper bound on discretionary bypass under defined
   resource assumptions. Priority alone does not guarantee fairness.
3. Attempt **atomic COP PacketClaim** at the selected packet/scope;
   contention returns to selection, never executes on a rejected/stale
   claim. Lease expiration, renewal, epoch fencing, cancellation and
   idempotent effects are part of safe recovery; a claim is not a mandate.
4. Invoke the handler for the **delegated step only**; deposit a receipt
   and result in the originating reply slot, then join/resume the parent
   through the intended continuation. A handler does not take over work
   ownership. Return delivery and parent advancement must be separately
   observable, and retries must not replay irreversible effects.
5. Repeat while runnable, claimed-capable work and bounded processing
   budget remain. Record `drained`, `remaining_runnable`, `blocked_by_reason`,
   `oldest_wait_age`, `claim_conflicts`, `delivered`, `awaiting_parent_resume`
   and starvation-alert evidence. A cycle that merely lists pending packets
   must never claim queue exhaustion or convergence.

**Fairness boundary:** no scheduler can guarantee execution when no
compatible funded/authorized handler becomes available. Conditional
liveness requires that continuously eligible work eventually receives
sufficient service and that shared claims are reliably reclaimed. Nor does
an exhausted *currently runnable* queue mean the globally outstanding
Continuation set is empty. Do not add a synthetic Scheduler or a new
lock database to demonstrate this; wire the existing FractaScheduler/COP
boundary, first on actual pending work and with real shared coordination.

**Locality-first handler meeting projection (2026-11-09, incremental implementation):**

`node scripts/cogentia.js continuation placement --handlers-file <manifest.json>
--home-node <node> --json` reads the **existing continuation store** and
an optional, local set of FractaHandler capability declarations. It projects
`cogentia.continuation_placement.v1` without new persistent state, polling
service, claim or hidden authority. For each active continuation it derives
its `packet_ref` from explicit Packet/parent lineage where available; where
not, `continuation:<id>` is only a **minimal, on-demand work projection**, not
a full reconstruction or claim that a standalone canonical Packet was born.
The result exposes required capabilities, locality, handler candidates,
capability-confidence declarations, blockers, wait age and return slot.
`available:true` is only the manifest's claim of availability, not a
verified live offer; effect mandate, funding and `Closed(p,h,E)` remain
unverified. Nodes publish or inspect their own local Views; do not
aggregate all packets or handlers behind a new global scheduler.

A deliberately simple selection policy lists **runnable candidates by
oldest wait age first**, with priority only as a tie-breaker, so new
higher-priority requests cannot indefinitely displace an old
continuously eligible item. This is an *advisory local ordering*, not a
proof of fairness across nodes, funding, actual handler throughput or
multiple competing schedulers. Claim arbitration is deliberately left
with canonical COP PacketClaim (#121). Result delivery/rejoin is left with
existing COP Continuation result and return machinery (#113). For real
background execution reuse the approved typed Operium ONA consumer (#165),
not its old Task workers or an ad-hoc process runner. These interfaces are
not yet wired end to end for `packet relate` Judgment.

This is closer to an **Erlang/OTP-inspired placement and supervision
pattern** than to model-centric agent orchestration, but similarities
must not be exaggerated: no BEAM process, mailbox, monitor, supervisor,
node-failure recovery or distributed COP claim was implemented by this
projection. The native COP equivalents must supply these properties as
needed without requiring a global controller.

**Scientific and commons boundary:** distinguish retrieving evidence from
asserting truth, correlation from causation, ranking from permission, and
observed improvement from universal validity. This mapping is an
**integration hypothesis**, not a claim of unique scientific novelty.
Respect upstream licenses and attribution; contribute corrections or useful
interoperability findings to the respective communities when warranted.

### Model-independent progress through Cognitive Packet Switching (2026-11-08)

**The Learning Computer does not require better LLM weights to become more
capable as an organization.** The architecture distinguishes two largely
orthogonal, interacting improvement axes:

1. **Component capability** — reasoning competence, accuracy, latency,
   energy, inference price and tool reliability of individual handlers,
   whether human, deterministic, local or remote LLM.
2. **System capability** — packet decomposition, identity and handoff,
   continuation persistence, opportunistic routing, multiplexing,
   store-and-forward, causal receipts, retrieval of earlier Acts and
   learning from observed returns.

CPS owes its structure to the second axis. A Cognitive Packet is not an
LLM prompt, and its existence must not require model inference, a live
agent connection or a permanent circuit between handlers. Under Inversion
of Control, a producer can **emit a resumable Continuation rather than
invoke the eventual Judgment provider**. The latter may be a human/ChatGPT
conversation available only intermittently, without any paid model API.
The packet carries the work state; the handler contributes a capability
when available. This makes model-provider replacement and asynchronous
compute possible, not cost-free or automatically reliable.

**Boundary:** this is *architectural model independence*, **not** independence
of achieved outcomes from handler competence. Packet switching alone does
not confer semantic understanding, truthful reasoning, reliability,
provenance, exactly-once effects or learning. Those demand explicit
protocols, evidence and governance. In particular, a lexical `packet
relate` ranking cannot substitute for a Judgment Continuation. Nor does
better coordination guarantee super-additive collective capability.

**State-of-art and investment context (November 2026):** although frontier
model scaling and infrastructure attract major investment, agent
orchestration and inference are also active engineering disciplines.
Do not claim the industry ignores them. [Gartner's September 2026
forecast](https://www.gartner.com/en/newsroom/press-releases/2026-09-16-gartner-forecasts-worldwide-ai-spending-to-grow-49-point-5-percent-in-2026)
explicitly separates spending on infrastructure, AI models and AI agents;
its [August inference forecast](https://www.gartner.com/en/newsroom/press-releases/2026-08-10-gartner-forecasts-worldwide-artificial-intelligence-optimized-iaas-spending-to-grow-96-percent-in-2026)
expects inference workloads to exceed training spending in 2026. The
contribution sought here is a composable **commons of durable cognitive
work and interchangeable handlers**, not a claim to have invented queues,
workflows or model-independent coordination.

### Harnesses versus a durable work substrate (research synthesis, 2026-11-08)

An important **difference in starting point** separates the usual agent
harness from the intended Cognitive Packet Switching substrate:

- A **model-centric harness** normally surrounds a model with its agent
  loop, context, tools, approvals, persistence and recovery. Its natural
  unit is the *agent run or session*, even where runs may be long-lived.
- A **work-centric CPS substrate** starts with the work's independent,
  durable identity and Continuations. Its natural unit is *resumable work*,
  which may outlive or precede every particular human/LLM/script handler.
  A harness can be **one handler adapter**, not the sovereign home of the
  work or its only scheduler.

The difference is a **system boundary and architectural emphasis**, not a
claim that harnesses lack persistence, recovery, humans-in-the-loop, or
model/provider independence. Substantial Friends and overlaps include:

- [LangChain, *The Anatomy of an Agent Harness* (2026-03-10)](https://www.langchain.com/blog/the-anatomy-of-an-agent-harness): deliberately defines the agent as model plus harness and describes context, tools, planning and delegation.
- [Google Cloud, *What is an agent harness?* (2026-10-15)](https://cloud.google.com/discover/agent-harness): the runtime surrounding an AI model to make it capable of autonomous work.
- [Cloudflare Agents harnesses (updated 2026-10-29)](https://developers.cloudflare.com/agents/harnesses/): durable jobs, sessions and recovery, but the harness is still defined by its model/tool execution loop.
- [OpenAI Agents SDK and separation of harness from compute (2026)](https://openai.com/index/the-next-evolution-of-the-agents-sdk/): persistence, sandbox replacement and durable model-centered runs; real prior art, not an absent capability.
- [LangGraph interrupts and persistence](https://github.com/langchain-ai/docs/blob/main/src/oss/langgraph/interrupts.mdx): durable checkpoints and deferred human input, directly relevant to Continuation handling.
- [Microsoft Agent Framework harness](https://learn.microsoft.com/agent-framework/concepts/harness): composed chat-client and tools with context, approvals, and multistep persistence.

**Inversion of Control / call/cc distinction:** `call/cc` captures an
execution continuation within a language runtime, whereas Cogentia's
Continuation is a *serialized, semantically resumable work contract*, not
a promise of captured stack restoration. The packet is emitted without a
required synchronous call to a designated next model. Switching chooses
which available handler is capable and authorized to continue. This turns
LLM unavailability or missing paid inference into *deferred work* rather
than necessarily a lost session.

**Necessity claim, carefully bounded:** even a hypothetical very capable
model cannot by intelligence alone eliminate finite resources, elapsed
time, network interruptions, independent actors' permissions, provenance,
or conflicting responsibilities. Such environments still need durable
state, recovery, coordination and effect accounting. These *functions*
are structurally necessary where those conditions obtain; **this does
not establish that CPS is the uniquely necessary implementation**.
Predictions of an imminent Singularity or truly unlimited intelligence
are speculative, not needed for the architecture argument.

The practical opportunity is a **commons-level substrate** of durable,
portable, contestable cognitive work into which many model-centric
harnesses, deterministic executors and human conversations can plug.
Do not attempt to replace their tested runners; adapt them as possible
handlers. The next grounded progression remains `packet relate` candidate
discovery -> governed Judgment Continuation -> qualified handler return ->
traceable deterministic assimilation; no mandatory new framework, API
budget or speculative evaluation benchmark.

**Reconciled implementation evidence (2026-12-31, [#400](https://github.com/JeanHuguesRobert/cogentia/issues/400)).** Our practical boundary is not one universal harness. The existing [Magistral Judgment/Compute capability resolution](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/CAPABILITY_RESOLUTION.md) binds requirements to concrete technical means; its catalog distinguishes provider, intelligence, execution surface, delivery mode and result timing (see [README](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/README.md)). A direct inference API, a coding agent with its own harness, a conversational agent reached through MCP or a voluntary BYOAI handoff, and a deterministic program are different means of resolving work. The [Cogentia–Magistral boundary](../docs/cogentia-magistral-boundary.md#discovery-and-qualification-2026-12-31) separates actual resident observations from in-process qualification and possible routes. Keep work identity, effective authority and receipt independent of the chosen means. Do not promote the dormant Super ACP server to a prerequisite for this architecture; the ACP client for coding agents is already used. Preserve its prototype and known compliance gaps in [#112](https://github.com/JeanHuguesRobert/inseme/issues/112).

A useful next Reality Test compares the same bounded work through already available means, including cross-harness resumption and deterministic reuse of an acquired solution. Qualify usable result, fidelity, actual resource consumption, elapsed time, repeat context, human attention and avoided rework. Use existing COP accounting and CPS return contracts, not a second universal benchmark or registry. The 30 December [generalization after inference recovery](fractacognition_principles.md) is the complementary direction: capitalize the discovered algorithm when a reusable program can replace repeated inference. These are evaluation directions, not claims that every combination is deployed or equivalent.

**Model–harness co-adaptation and empirical qualification (2026-12-31).** The unit of technical evaluation is a situated model–harness–task combination, not a model name. [Hugging Face's harness-adapter experiments](https://huggingface.co/blog/harness-adapters-at-scale) report gains from training LoRA adapters within Pi, Hermes and OpenCode, with partial transfer between harnesses. The within-harness SWE-bench Pro hard-subset results (thinking off) include Pi 39.2% to 64.7%, Hermes 29.4% to 43.1%, OpenCode 35.3% to 51.0%; jointly solved tasks used 56–72% fewer tool calls. Their settings and compaction differ, so this is not a ranking of the harnesses. [HarnessTax (Pan et al., 3 December 2026)](https://arxiv.org/abs/2612.05657) finds that, for the models and coding benchmarks studied, harness overhead can change costs much more than success: Claude Code cost 2.1 times Pi for Claude Fable 5 on Terminal-Bench 4.0, without a statistically detected success gap. Reuse these Friends' methods and open artifacts when an actual use case justifies testing, rather than assuming either that model and harness are independent or that they must be inseparable.

Our existing observations qualify different layers, not a common leaderboard:

| Means | Verified observation | Remaining limit |
| --- | --- | --- |
| Direct/native inference, GLM via in-process Magistral | [Two attributed Guide candidates, 29 Dec](evaluations/judgment-v3-guide-attributed-2026-12-29.json): 3,534 tokens, 68.2590 Neurons, 16.368 and 8.162 s; one marginal review preference per arm against the documentary control. | Small fixed sample; not the resident Guide path, not full V3 qualification. |
| Codex ACP through Magistral member | [Eight recorded calls, 28 Dec](evaluations/judgment-v3-first-lot-2026-12-28.json): eight settled Steps; all sixteen saved input/output SHA-256 values rechecked on 31 Dec. Historical router journal: 1,386 HTTP 200 entries, median 10.213 s, P90 43.063 s. | Exact model, token use and actual marginal cost not independently observed in the eight-call experiment. Historical latency workloads are not matched to GLM or OpenCode. |
| Deterministic documentary control | Both pinned GLM fixtures reproduced the exact recorded 131-word documentary result on 31 Dec; zero provider inference. Mean local selection time over 1,000 repeats per fixture was approximately 15.55 and 5.04 microseconds. | Fixed passage selection, excluding retrieval and transport; not a generally qualified answer generator. |
| Conversational Agent via CPS/MCP | Existing manual checkpoint/receipt workflow and isolated governed result return tests; 36 tests passed and one opt-in webhook test skipped on 31 Dec (#400). | A successful checkpoint or receipt is not autonomous connected multi-resolver delivery. Preserve this distinction in [#305](https://github.com/JeanHuguesRobert/cogentia/issues/305) and [#336](https://github.com/JeanHuguesRobert/cogentia/issues/336). |
| Hosted Worker with local CPS hydration | [Operium #21, 24 Dec](https://github.com/JeanHuguesRobert/operium/issues/21#issuecomment-8029548578): actual native Cloudflare Judgment after recovering the same public checkpoint; 938 tokens, 20.7635 Neurons. Worker abstained after construing technical `host.process.run` as a write rather than the reviewed read-only observation. | Actual transfer and provider return, not successful completion of the commissioned observation. The semantic projection correction was published; its next live reconsideration was not established by that receipt. |

The 31 December MCP inventory reported 115 declared, 114 active in local composition and 68 exposed to the observing caller. The inventory explicitly disclaims service health, admission and invocation evidence (`tested:null`). For example, the member-run capability was declared but not exposed to that caller. Reuse the existing inventory, resident service reports, COP receipts and qualified handler tests; no new capability registry is needed. A routing offer and an available model do not establish the ability to complete a particular work contract.

A semantic lesson from the eight-call Codex evaluation is especially useful: the original technical question juxtaposed a delegated quantitative reservation example with an actual pending serial Cloudflare observation. Both variants and a later concise revision misidentified the latter as a reservation; the reviewer missed the shared error. The original observation was pending with reserved quantity zero. A faithful response to that historical question is: continue independently admissible work through the existing Codex route while keeping the exact Cloudflare attempt pending; do not infer a debit or release from the apparent balance, and resume Cloudflare only after independent provider evidence is reconciled with the same attempt and the existing admission guard permits dispatch. Verify one actual useful result on the alternative route, no new Cloudflare dispatch before reconciliation, and idempotent native settlement/re-entry. This is a retrospective source-informed correction, not a fresh blinded model score or a claim that the historical pending state persists today. It illustrates why improving the semantic work projection can matter more than changing the model or adding instructions.

Use the smallest next useful tests on real work: (1) #330 compares source-grounded interpretation against documentary restitution and the existing personal-agent BYOAI continuation, on genuinely varied questions; (2) #305/#336 qualifies the same durable work returned across actual connected handlers, including interruption and no duplicate dispatch; (3) compare coding-agent routes on an actual bounded FBF change with identical acceptance tests and separate workspace/effect ownership, only when two routes are genuinely available. Record task result, repeat context, native cost, elapsed time, acceptance and residual human attention in existing COP dimensions. Unknown measurements stay unknown; count neither zero provisional USD nor fewer tokens as a demonstrated net saving. Do not start a parallel research infrastructure or systematically call several models for every task. Prefer a deterministic recipe for known work, and capitalize reusable algorithms when Judgment discovers them.

**Pi as a Lean Mode candidate (2026-12-31).** [Pi](https://github.com/earendil-works/pi), formerly `badlogic/pi-mono`, is an MIT-licensed modular harness: unified provider library (`pi-ai`), agent loop (`pi-agent-core`), coding CLI, and a distinct durable runtime. The latest published CLI observed on 31 December was [`1.12.0`](https://github.com/earendil-works/pi/releases/tag/v1.12.0), requiring Node >=22.19.0; registry metadata reports 25,752,361 unpacked bytes for the CLI package alone, excluding dependencies. Fracta2 is ARM64 with Node 26.13.1 and Codex already installed; Pi was not found on PATH. This is a feasibility observation, not an installed footprint or a runtime test. No existing Pi-specific owning issue was found in the bounded Inseme/Cogentia search.

The published tag's [MCP](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/mcp.md), [RPC](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/rpc.md), [CLI](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/cli.md) and [subscription](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/subscriptions.md) documents were independently retrieved. Pi's native MCP supports stdio/HTTP, the stateless 2026-07-28 dialect, deferred tool discovery and Code Mode with per-tool exposure; compare and cooperate with MultiMCP instead of automatically loading all tools or reimplementing its batching. Its print/JSON and native RPC modes permit isolated process integration, and the [official ACP registry](https://agentclientprotocol.com/get-started/registry) lists a Pi adapter. The machine-readable registry returned HTTP 403 from Fracta2; the adapter/version pair still needs verification before installation. The existing Magistral `acp_stdio` client/map is the preferred reuse candidate if the bridge qualifies; direct Pi JSON/RPC is the smaller diagnostic path. Do not revive the dormant Super ACP server or introduce a new transport merely to exercise Pi.

For zero additional monetary commitment under [Lean Mode](../instructions/AGENTS.policy-execution.md#lean-mode--constrained-resource-allocation-principal-decision-2026-12-12), the first candidate is the Principal's already available ChatGPT plan through Pi's documented `openai` Sign in with ChatGPT flow. [OpenAI explicitly lists Pi](https://help.openai.com/en/articles/20001596-response-speed-and-usage-resets-in-work-and-codex); eligible use consumes existing allowance, not a separate free quota. Keep paid credits/overage and API-key fallback disabled for the experiment. Pi also documents Codex login and native Cloudflare Workers AI, but do not assume the former creates independent quota or let the latter bypass existing COP native admission, accounting and uncertainty reconciliation. A model-like endpoint backed by an entire coding agent is not a raw tool-capable inference API; do not create a Pi -> Magistral -> Pi loop. Local inference remains an option only if actual hardware, model and task qualify.

**Minimal reality case:** pin the release and dependencies in an isolated disposable workspace, measure installation size, startup/RSS and no-provider JSON/RPC behavior, use the public Cogentia MCP catalogue or existing MultiMCP rather than a new tool bridge; verify no ambient provider credentials, no unrestricted host tools, and no new service. Then, with the Principal's authenticated subscription connection and remaining allowance, compare a bounded public FBF task using the same actual model and comparable reasoning settings when available, with Codex as the existing baseline. Use identical input/source revisions and acceptance tests, separate workspaces, recorded token/cache/tool usage where available, elapsed time, verified result and residual attention. Only if the result justifies it, qualify the existing ACP bridge with Magistral and return the same CPS identity and receipt. No new subscription, paid inference, installation or activation was performed during this study. Pi's default host permissions require actual process/workspace isolation; tool exposure is not a security or mandate boundary. [Pi Durable](https://pi.dev/durable) is a Friend for recovery techniques (checkpoints, request IDs, replaceable storage), not a reason to duplicate CPS/COP or to infer exactly-once external effects from request deduplication.

**Scale invariance without authority inflation:** an umbrella may itself be a child of another umbrella, but this does not grant new mandate, source sovereignty or permissions. Child results can require revisiting the parent hypothesis; the parent cannot silently rewrite a child's historically completed external acts.

**Observed precedents, not proofs of a universally supported protocol:** [barons-Mariani #127](https://github.com/JeanHuguesRobert/barons-Mariani/issues/127), [Cogentia #278](https://github.com/JeanHuguesRobert/cogentia/issues/278), and [Capable coordination #152](https://github.com/JeanHuguesRobert/barons-Mariani/issues/152). This candidate pattern refines the use of existing Cognitive Packets through FractaCognition and the Second Method. Test it against work already done before proposing additional schemas or executors.

---

# 1. Introduction

Multi-agent systems increasingly exchange messages, tasks, tool calls, artifacts, traces, and state snapshots. This is useful but insufficient.

A message may communicate content without preserving the state required to resume work.  
A task may request action without exposing decisions already taken.  
A trace may record what happened without carrying the next usable point of continuation.  
A prompt may instruct an agent without distinguishing facts, assumptions, constraints, and decisions.

The practical result is familiar: work is restarted, summarized inaccurately, decontextualized, over-expanded, or continued from the wrong premise.

The proposed answer is deliberately narrow:

> Define a minimal unit of cognitive work that can be copied, referenced, routed, inspected, resumed, rejected, archived, or branched.

That unit is a **cognitive packet**.

Version 0.2 adds one more requirement for portable packets:

> A cognitive packet transmitted by copy should be self-describing when the receiver may not already know the protocol.

This means that the packet may include its own minimal instructions for interpretation and reproduction.

---

# 2. Problem Statement

Current agent infrastructures provide increasingly capable execution surfaces, but they do not by themselves guarantee cognitive continuity.

The core problem is not transport. Existing systems can already move messages.

The core problem is not tool access. Existing systems can already connect agents to files, APIs, databases, and command-line programs.

The core problem is not execution tracing. Existing systems can already record spans, tool calls, handoffs, and intermediate events.

The unresolved problem is:

> What exactly must be transmitted so that another actor can correctly continue the work?

This is a payload problem.

A continuation payload must preserve at least:

- the object of work;
- the current state;
- decisions already taken;
- assumptions still open;
- constraints to respect;
- provenance and traces;
- the next useful action;
- risks of incorrect resumption.

A portable continuation payload may also need to preserve:

- the minimal protocol convention required to interpret it;
- the rule that a receiver may produce a new packet after resumption;
- the warning that protocol structure does not validate content.

---

# 3. Scope

This paper does **not** propose:

- a new agent runtime;
- a replacement for Agent2Agent, MCP, OpenAI Agents SDK, LangGraph, AutoGen, CrewAI, or workflow engines;
- a comprehensive AI safety theory;
- a governance protocol;
- a universal ontology of cognition.

It proposes a narrower object:

> a minimal, transport-neutral, human-readable and machine-readable continuation payload.

This payload may be carried by many systems:

- copy/paste;
- Markdown;
- JSON;
- email;
- GitHub issues;
- todo lists;
- A2A messages;
- MCP resources or tool outputs;
- CLI continuations;
- workflow engine state;
- Git commits;
- Cogentia repositories.

---

# 4. Related Work and Layer Distinction

## 4.1 Agent-to-agent protocols

Agent-to-agent protocols standardize how agents communicate, discover each other, send messages, manage tasks, and exchange artifacts. In such systems, a cognitive packet is not the transport protocol. It is a candidate payload carried inside a message, task, or artifact.

```text
Agent-to-agent protocol:
  How agents exchange work.

Cognitive packet:
  What structured cognitive state is exchanged.
```

## 4.2 Tool protocols

Tool protocols such as MCP standardize how agents discover and invoke external tools and resources.

```text
Tool protocol:
  Access this file, database, API, command, or resource.

Cognitive packet:
  Here is the state of work that depends on those resources.
```

## 4.3 Agent SDKs and orchestration frameworks

Agent SDKs and orchestration frameworks provide agents, tools, handoffs, memory, graph state, guardrails, traces, and execution control.

```text
Orchestration runtime:
  Execute and coordinate agents.

Cognitive packet:
  Preserve the resumable unit of work being coordinated.
```

## 4.4 Workflow engines

Workflow engines manage durable execution, retries, callbacks, approvals, and state transitions.

```text
Workflow state:
  The process is at step N.

Cognitive packet:
  This is what is understood, decided, assumed, constrained, traceable, and next actionable.
```

## 4.5 Tracing

Execution traces record what happened. They are primarily retrospective.

```text
Trace:
  What happened.

Cognitive packet:
  What can be continued.
```

## 4.6 Continuations

In programming language theory, a continuation represents the rest of a computation. In Scheme, `call/cc` captures the current continuation as a first-class value.

A cognitive packet does not capture a runtime stack. It externalizes enough cognitive state to allow another actor to continue work across process, tool, agent, or conversation boundaries.

```text
Runtime continuation:
  The rest of computation.

Cognitive packet:
  The next resumable state of cognitive work.
```

### 4.6.1 VM native closures versus serialized closures (`l8`)

In a classical execution runtime (such as Scheme, Forth, or Node.js), a continuation is a **native VM closure**. It relies on an implicit, uniform address-space memory heap and active stack frames. Such closures are intrinsically non-transportable: they cannot cross machine reboot, process restart, or heterogeneous multi-agent boundaries.

For multi-agent and human-AI cooperation, resumable work must be represented as **portable data**: an explicit envelope and payload containing declared dependencies, validated inputs, and expected resumption schemas. This has a conceptual antecedent in [`l8`](https://github.com/JeanHuguesRobert/l8) (2014), where work was decomposed into discrete `Tasks` and `Steps`. In `l8` (and in the later `l9` within Inox), those tasks and steps still execute within one process and address space: their native closures depend on that process's RAM. Later Cognitive Packet/COP work generalizes this decomposition across Unix process and machine boundaries. This is a lineage of an idea, not a claim that `l8` itself provided cross-process continuations.

### 4.6.2 Deterministic replay as state substitution (`side.js`)

Serializing complete in-memory mutable states across heterogeneous AI agents is often prohibitively heavy and brittle. An alternative operational pattern, formalized in `side.js` (2016), substitutes serialized state snapshots with **deterministic replay from the top**.

Instead of serializing mutable internal state, the packet preserves:
1. the initial immutable parameters,
2. the causal trace of step inputs and outcomes ($\mathcal{J} = (P, H, S, T)$), and
3. the causal frontier identifier.

The receiving handler achieves Packet Closure by replaying the deterministic pipeline against fast in-memory caches, yielding byte-for-byte identical resumption state with microsecond latency without transporting bulky internal memory frames.

## 4.7 Self-description and bootstrapping

A self-describing packet resembles a small bootloader or protocol header. It carries enough of the convention to let an otherwise unprepared receiver interpret the packet and produce a new one.

The analogy must remain limited. A self-describing packet is not self-executing code and must not be treated as trusted instruction. It is an inspectable payload with a protocol header.

---

# 5. Definition

A **cognitive packet** is a structured unit of cognitive work designed to be transmitted between humans, artificial agents, tools, or repositories.

It is composed of two layers:

- an **envelope** — kind-agnostic metadata that any receiver can read without interpreting the inner work: protocol header, provenance, transmission mode, context reference, routing, and traces;
- a **payload** — kind-specific cognitive content, validated by an agent that understands the declared kind.

Unlike a message, it is not merely communicative.  
Unlike a trace, it is not merely retrospective.  
Unlike a task, it is not merely imperative.  
Unlike a prompt, it is not merely instructive.

It carries enough state to allow another actor to:

- resume;
- critique;
- route;
- validate;
- reject;
- archive;
- branch;
- or convert the work into another operational form.

Minimal definition (v0.3):

> A cognitive packet is a transport-neutral pair of an envelope (kind-agnostic metadata) and a payload (kind-specific cognitive content), together carrying the state required to resume, critique, or route cognitive work.

Extended definition:

> A **self-describing** cognitive packet is one whose envelope also carries the minimal convention required to interpret the packet and produce another one after resumption.

The two layers serve different cooperative roles. A routing agent — a workflow engine, a human dispatcher, a bot — needs only the envelope to validate, queue, dispatch, archive, or acknowledge the packet. Only an agent capable of handling the declared kind needs to interpret the payload. New kinds may be added without changing the envelope.

---

# 6. Transmission Modes

## 6.1 Transmission by copy

Transmission by copy embeds the necessary context.

It is used when the receiver may not share the original context.

Examples:

- moving from one AI conversation to another;
- creating a standalone todo item;
- opening a GitHub issue for another contributor;
- emailing a task to a person;
- handing work to an agent without access to the original conversation;
- archiving a decision point for future recovery.

A packet transmitted by copy is heavier but portable.

```text
Use by-copy transmission when portability matters more than brevity.
```

## 6.2 Transmission by reference

Transmission by reference assumes a shared, stable, accessible context.

It is used when the receiver can dereference the context.

Examples:

- same conversation;
- same repository;
- same issue thread;
- same document;
- same task system;
- same workflow run;
- same corpus.

A packet transmitted by reference is lighter but depends on context validity.

```text
Use by-reference transmission when the context is actually shared and stable.
```

## 6.3 Programming analogy

The distinction mirrors parameter passing in programming:

```text
By copy:
  like pass by value;
  the packet embeds the data required for resumption.

By reference:
  like pass by reference;
  the packet carries a pointer to shared context.
```

## 6.4 Safety rule

If there is doubt about whether the receiver can dereference the context, transmit by copy.

```text
When in doubt, copy the context.
```

A by-reference cognitive packet with an invalid context is the cognitive equivalent of a dangling pointer.

---

# 7. Self-Describing Packets

A cognitive packet may be **self-describing**.

A self-describing packet carries not only the state required to resume work, but also the minimal convention required to understand the packet and produce a new packet after resumption.

This property is especially important for copy/paste transmission. If a packet is pasted into a new conversation, sent to another human, inserted into a todo item, or forwarded to an unknown agent, the receiver may not know the continuation protocol in advance.

A self-describing packet solves this by embedding a short protocol header.

## 7.1 Definition

> A cognitive packet is self-describing when its **envelope** carries the minimal convention required to interpret the packet and produce another one. The **payload** still carries the resumable work state (or the equivalent kind-specific content).

This makes the packet **copy/paste propagable**. The receiver can:

1. read the envelope and understand the convention (without prior tooling);
2. dispatch to the right handler based on `envelope.packet_kind`;
3. resume, critique, route, or archive the payload accordingly;
4. produce a new packet — envelope conventions copied, payload composed.

Because self-description lives in the envelope, it travels with every packet kind, not only continuations. The protocol convention therefore travels with any cognitive work, not only with work-state to resume.

## 7.2 Protocol header

A minimal protocol header may read:

```markdown
## Protocol Header

This block is a cognitive packet: a structured unit of cognitive work intended to let a human, AI agent, tool, or repository resume work.

It is not an ordinary summary. It distinguishes established state, decisions, assumptions, constraints, next action, traces, and resumption risks.

Two transmission modes exist:
- by copy: the necessary context is embedded in the packet;
- by reference: the packet points to a shared, stable, accessible context.

After using this packet, the receiver may produce a new cognitive packet according to the same convention.

Self-describing does not mean self-validating: the receiver must still verify the packet's claims, references, assumptions, and decisions.
```

## 7.3 Propagation by copy/paste

A self-describing packet can propagate through ordinary human operations:

```text
conversation → packet → copy/paste → new conversation → new packet → issue → agent → packet
```

No central server is required.  
No agent runtime is required.  
No protocol registry is required.

The minimal carrier is still copy/paste.

This is not meant as hidden automation. It is a disciplined form of protocol diffusion through explicit, inspectable, human-readable payloads.

## 7.4 Non-validation rule

Self-description must not create false authority.

```text
Self-describing does not mean self-validating.
```

A packet can correctly describe how it should be read while still containing:

- mistaken assumptions;
- stale references;
- incorrect decisions;
- hallucinated context;
- incomplete constraints;
- unsafe next actions.

The receiver remains responsible for validation.

## 7.5 When to include the protocol header

The protocol header is an envelope field. Recommended rule:

```text
A by-copy packet SHOULD include the protocol header field in its envelope
when the receiver may not already know the convention.
```

A by-reference packet MAY omit the header if the protocol is already part of the shared context.

However, if a by-reference packet may leave its original context, the envelope should either include the header or the packet should be converted into a by-copy form.

---

# 8. Packet Structure: Envelope and Payload

A cognitive packet has two layers:

```text
┌──────────────────────────────────────────────────────────────┐
│ ENVELOPE  — kind-agnostic; readable by any receiver          │
│  protocol_header · transmission_mode · packet_kind · status  │
│  self_describing · provenance · context_ref · routing        │
│  traces                                                      │
├──────────────────────────────────────────────────────────────┤
│ PAYLOAD   — kind-specific; readable by an agent of that kind │
│  (shape depends on packet_kind; see §10)                     │
└──────────────────────────────────────────────────────────────┘
```

A routing agent — human dispatcher, workflow engine, queue manager — validates and dispatches by reading the envelope alone. Only an agent capable of handling the declared kind interprets the payload.

## 8.1 Envelope schema

The envelope is the same across all packet kinds. Minimal Markdown form:

```markdown
# COGNITIVE PACKET

## Envelope

packet_kind: continuation | objection | hypothesis | decision | failure | routing
transmission_mode: copy | reference
status: draft | active | completed | failed | superseded
self_describing: true | false

### Protocol Header
Required for by-copy packets when the receiver may not know the protocol.

### Provenance
Who emitted this packet, when, and (optionally) under what authority.

### Context Reference
Project, conversation, repository, parent packet, predecessor chain.

### Routing
(Optional) Intended receiver(s) and response channel.

### Traces
Sources, files, links, commits, conversations, identifiers, prior packets.
```

## 8.2 Payload schema

The payload shape depends on `envelope.packet_kind`. See §10 for the six kinds defined in this paper.

Generic Markdown form (the actual fields vary by kind):

```markdown
## Payload

### Object
What is being worked on.

### State
What is already established.

### Decisions
What has already been decided and should not be reopened without cause.

### Constraints
Rules, limits, preferences, deadlines, budgets, risk boundaries.

### Assumptions
What is plausible but not yet verified.

### Next Action
The next small useful action (continuation kind).

### Resumption Risks
What a receiver is likely to misunderstand.
```

## 8.3 Validation in two layers

A receiver validates the envelope independently of the payload:

```text
1. Parse envelope (always present, kind-agnostic).
2. Read envelope.packet_kind.
3. Dispatch to the payload validator for that kind.
4. The payload validator runs only on the inner content.
```

This separation means new payload kinds may be added — and new validators written — without touching the envelope or any existing payload validator. It also means a router that does not understand a given kind can still queue, archive, or forward the packet without misinterpreting it.

This is intentionally small. Additional fields may be added to either layer for specific environments.

---

# 9. JSON Representation

A minimal machine-readable representation makes the envelope/payload structure explicit:

```json
{
  "type": "cognitive_packet",
  "version": "0.3",
  "envelope": {
    "packet_kind": "continuation",
    "transmission_mode": "copy",
    "status": "active",
    "self_describing": true,
    "protocol_header": "This is a cognitive packet: a structured unit of cognitive work intended to let a receiver resume work and produce a new packet after resumption. Self-describing does not mean self-validating.",
    "provenance": {
      "actor": "jhrobert",
      "ts": "2026-05-21T10:14:00Z"
    },
    "context_ref": {
      "repo": "cogentia",
      "document": "research/cognitive_packets.md",
      "predecessor": null
    },
    "routing": {
      "agent": "*",
      "response_channel": "cogentia packet ingest <id>"
    },
    "traces": [
      { "type": "path", "value": "cogentia/research/cognitive_packets.md" }
    ]
  },
  "payload": {
    "object": "Define cognitive packets as an envelope/payload pair.",
    "state": [
      "Agent protocols standardize communication and tool access.",
      "They do not fully specify the cognitive unit required for reliable resumption."
    ],
    "decisions": [
      "This is not positioned as a replacement for A2A or MCP.",
      "The paper remains technical and narrowly scoped.",
      "v0.3 adopts an envelope/payload split."
    ],
    "constraints": [
      "Avoid broad AI safety claims.",
      "Keep the schema transport-neutral.",
      "Support both humans and artificial agents."
    ],
    "assumptions": [
      "A two-layer schema improves handoffs across agents and tools."
    ],
    "next_action": "Refine the kind-specific payload schemas and test them on copy/paste, GitHub issue, and CLI continuation use cases.",
    "resumption_risks": [
      "Confusing the envelope with the payload.",
      "Treating the protocol header as validation of payload content."
    ]
  }
}
```

The same packet validates in two phases: envelope first, then payload according to `envelope.packet_kind`.

---

# 10. Payload Kinds

The envelope is the same for every packet. The **payload** schema depends on `envelope.packet_kind`. Six kinds are defined in this paper. Others may be added without modifying the envelope.

## 10.1 Continuation payload — `packet_kind: continuation`

Purpose:

> Continue this work from the current state.

Required payload emphasis:

- current state;
- decisions;
- constraints;
- next action.

A `cogentia.continuation.*` object is the canonical payload for this kind — see §12.

## 10.2 Objection payload — `packet_kind: objection`

Purpose:

> Convert an objection into a first-class contribution.

Required payload emphasis:

- target claim;
- objection;
- falsifiable form;
- evidence required;
- expected effect if validated.

## 10.3 Hypothesis payload — `packet_kind: hypothesis`

Purpose:

> Preserve a possibility to be tested.

Required payload emphasis:

- hypothesis;
- test method;
- expected observations;
- falsification criteria.

## 10.4 Decision payload — `packet_kind: decision`

Purpose:

> Record a decision and the basis for it.

Required payload emphasis:

- decision;
- alternatives considered;
- rationale;
- authority or accountable party;
- reversibility.

## 10.5 Failure payload — `packet_kind: failure`

Purpose:

> Preserve a failed branch as useful knowledge.

Required payload emphasis:

- branch attempted;
- failure condition;
- evidence;
- recoverability;
- suggested next branch.

## 10.6 Routing payload — `packet_kind: routing`

Purpose:

> Send work to an appropriate actor.

Required payload emphasis:

- destination role;
- required capability;
- context;
- expected output schema.


## 10.7 Concurrent handlers, scoped claims, and reconciliation

Cognitive Packets are designed for multi-agent and human–AI cooperation. Once several compatible handlers can discover and resume the same work, routing alone is insufficient: the system also needs a way to avoid duplicate incompatible work and stale effects without suppressing useful parallelism.

The core problem is not merely concurrent file editing. Three different collisions must remain distinguishable:

```text
work collision
  = two handlers unknowingly perform the same incompatible unit of work

write collision
  = two handlers attempt incompatible effects on the same mutable resource

semantic collision
  = two technically non-conflicting changes embody incompatible decisions
```

Git and compare-and-swap mechanisms help with write collisions. They do not by themselves prevent duplicated work or semantic divergence.

### Handler identity is not logical-agent identity

A replaceable handler instance must not be confused with the durable logical agent or Principal whose mandate it serves.

```text
HandlerInstance ≠ LogicalAgent
```

Two ChatGPT conversations, two coding-agent sessions, a GitHub Actions job and a human may all act as different handler instances for one logical agent. Coordination therefore belongs in durable shared state rather than in private session memory.

### Claim as coordination, not authority

A handler may acquire a claim over a bounded work scope before performing incompatible work.

```text
claim
  = coordination fact about who is currently working on what

claim ≠ mandate
claim ≠ authority
claim ≠ truth
claim ≠ permanent ownership
```

A claim never widens the handler's authority. It only reduces accidental duplication and provides a visible coordination point.

Canonical ownership is deliberately singular:

```text
Cognitive Packet / Continuation
  describes resumable work

COP PacketClaim
  owns logical coordination, lease/generation and stale-holder semantics

Magistral ExecutionBinding
  binds the coordinated work to a concrete capability/runtime
```

Filesystem claims, SQL leases, GitHub reservations and provider-native compare-and-swap are implementation strategies for COP PacketClaim semantics where appropriate. They are not independent architectural layers.

The current Cogentia prototype already proves the smallest useful local enforcement form: `scripts/lib/resolver-registry.js` uses the filesystem's atomic create-if-absent semantics to ensure that two resolvers racing to claim the same continuation cannot both win. `scripts/check-resolver-registry.js` verifies this optimistic-locking race. This prototype is an experimental local **adapter of the COP PacketClaim semantic**, not a separate coordination layer.

That prototype is intentionally narrower than the general model. It currently proves:

```text
same continuation
+ two concurrent claim attempts
→ exactly one successful claim
→ losing resolver can identify the current holder
```

It does **not** yet prove distributed leases, scoped subclaims, provider-enforced fencing, or late-result reconciliation.

### Scoped claims

The useful unit is not necessarily an entire Packet. Parallel work SHOULD remain possible when scopes are compatible.

Conceptually:

```yaml
claim:
  packet_ref: <packet>
  handler_instance_ref: <handler>
  scope:
    kind: semantic | files | capability | subtask
    refs: [...]
  baseline_revision: <observed revision>
  claimed_at: <timestamp>
  lease_until: <optional timestamp>
```

Examples:

```text
Packet P
 ├─ legal-review       → Handler A
 ├─ implementation     → Handler B
 └─ prior-art search   → Handler C
```

These claims are compatible if their effect surfaces do not conflict. A broad exclusive claim should therefore be a last resort, not the default.

Canonical invariant:

> **One incompatible unit of work should have at most one active writer unless an explicit fork is declared.**

### Lease and expiry

A long-lived distributed system needs claims that can recover from abandoned handlers. A lease is the candidate mechanism:

```text
claim
→ optional lease
→ renew while actively working
→ release on completion
→ expiry permits reassignment
```

But:

```text
lease expiry ≠ cancellation of prior work
```

A slow handler may return after its lease has expired. Its result is then a **late result** and must be evaluated against current state. It must not silently overwrite newer work merely because it began earlier.

### Baseline revision and optimistic reconciliation

Claims coordinate work, but mutable Corpus state may legitimately evolve while a handler is working. Each material handler should therefore retain the baseline it observed.

```text
Packet / source @ B0
→ claim(scope, B0)
→ handler works
→ shared state evolves to B1
→ handler prepares Result(B0)
→ refresh current state
→ compare B0 / local result / B1
→ integrate | reconcile | explicit fork | reject stale effect
```

An `expected_revision`, commit SHA, row revision, packet epoch, or equivalent provider token can serve as the concrete optimistic-concurrency witness.

This yields a stronger rule than ordinary "fetch latest":

> **Refresh before a material effect, then reconcile against the baseline that justified the work.**

A clean textual merge is not sufficient evidence of semantic compatibility.

```text
Git conflict-free ≠ semantic compatibility
```

### Explicit fork

Parallel incompatible exploration can be useful. It should be represented deliberately rather than emerging accidentally from two handlers believing they are authoritative over the same line of work.

```text
same baseline
→ explicit fork A
→ explicit fork B
→ later comparison / selection / synthesis
```

The fork must preserve provenance, baseline, mandate and expected return contract so that later reconciliation remains possible.

### Reality Test — stale reasoning avoided by refresh

A concrete October 2026 Reality Test occurred during work on `JeanHuguesRobert/inseme` Issue #120. One handler diagnosed and prepared a correction to `.github/workflows/compute-batch-reality-test.yml`. Before applying its change, it refreshed `main` and discovered that another handler had already corrected that workflow.

No Git conflict was required to reveal the race. The stale effect was avoided because the second handler re-read the live baseline immediately before writing.

```text
read B0
→ reason / prepare
→ another handler writes B1
→ refresh before effect
→ detect B0 ≠ B1
→ avoid duplicate or stale write
```

This is the minimum useful form of optimistic multi-handler coordination and should be preserved even where stronger claims or leases are unavailable.

### Operational synthesis

The preferred distributed work cycle is:

```text
discover
→ inspect current claims and baseline
→ acquire scoped claim when incompatible work requires one
→ work
→ checkpoint
→ refresh live state
→ compare baseline / local work / current state
→ integrate | reconcile | explicit fork
→ publish durable result
→ release claim
```

When no enforceable shared claim mechanism exists, handlers MUST still perform the refresh/reconcile steps before material effects and SHOULD expose overlapping work rather than silently racing.


---

# 11. Continuation Packets — A Worked Example

The continuation kind is the most important for human–AI cooperation. This section gives the by-copy and by-reference templates with the envelope and the payload made explicit.

## 11.1 By-copy continuation packet

```markdown
# COGNITIVE PACKET — CONTINUATION — BY COPY

## Envelope

packet_kind: continuation
transmission_mode: copy
status: active
self_describing: true

### Protocol Header

This block is a cognitive packet of kind continuation: a structured unit of cognitive work intended to let a human, AI agent, tool, or repository resume work.

It is not an ordinary summary. The envelope carries metadata any receiver can read; the payload carries the work state.

Two transmission modes exist:
- by copy: the necessary context is embedded;
- by reference: the packet points to a shared, stable, accessible context.

After using this packet, the receiver may produce a new cognitive packet according to the same convention.

Self-describing does not mean self-validating.

### Provenance
...

### Context Reference
...

### Routing
...

### Traces
...

## Payload

### Object
...

### State
...

### Decisions
...

### Constraints
...

### Assumptions
...

### Next Action
...

### Resumption Risks
...
```

## 11.2 By-reference continuation packet

```markdown
# COGNITIVE PACKET — CONTINUATION — BY REFERENCE

## Envelope

packet_kind: continuation
transmission_mode: reference
status: active

### Context Reference
...

### Routing
...

### Fallback
If the referenced context is unavailable, request or produce a continuation packet by copy.

## Payload

### Resumption Point
...

### Decisions to Preserve
...

### Immediate Constraints
...

### Next Action
...

### Vigilance
...
```

A by-reference continuation packet is valid only if the context reference is dereferenceable by the receiver. The envelope's `Fallback` field makes the recovery path explicit when it is not.

---

# 12. Relation to Agent-Resumable CLI

Agent-Resumable CLI is a concrete technical pattern for command-line tools that need external judgment. A CLI tool reaches a point where deterministic execution is insufficient. Instead of embedding an AI provider, it emits a typed continuation object. A surrounding actor supplies a structured result. The tool validates the result against an expected schema and resumes.

The research protocol that formalised this was `cogentia.continuation.v1`, specified in [Agent-Resumable CLI](agent_resumable_cli.md). The current `scripts/cogentia.js continuation` surface implements the same inversion-of-control principle through `cogentia.continuation.v2`.

## 12.1 Mapping

In v0.3 terms, a `cogentia.continuation.*` object is the canonical payload of a cognitive packet whose `envelope.packet_kind = continuation`. The v1 object remains the fuller research illustration; the v2 object is the current compact CLI form. The two are aligned by construction:

```text
.cogentia/continuations/<id>.json    ← strict CLI continuation (payload only)

When transported (copy/paste, GitHub issue, prompt, file):
                ↓
{
  "type": "cognitive_packet",
  "version": "0.3",
  "envelope": {
    "packet_kind": "continuation",
    "transmission_mode": "copy",
    "provenance":   { ... },
    "context_ref":  { ... },
    "routing":      { "response_channel": "cogentia continuation resume <id>" },
    "traces":       [ ... predecessor chain, audit refs ... ]
  },
  "payload": {                       ← the existing continuation object
    "task":                    "...",
    "context":                 { ... },
    "expected_result_schema":  { ... },
    "constraints":             { ... }
  }
}
```

No semantic change to the continuation pattern is implied by the v1 -> v2 operational consolidation. The wrapper provides a transport envelope when the continuation leaves the CLI runtime.

## 12.2 Two surfaces, one protocol

```text
Agent-Resumable CLI (`cogentia.continuation.v1` pattern, `cogentia.continuation.v2` current CLI object):
  tool emits continuation → judge supplies step_result → tool resumes

Cognitive Packets (this paper, v0.3):
  actor emits packet → receiver routes, validates, queues, resumes, critiques, archives, or branches
```

The CLI runtime stays strict (typed `expected_result_schema`, validated `step_result`). The packet wrapper is what lets a human paste the continuation into another medium without losing the metadata required to resume it elsewhere.

## 12.3 Stricter validation for CLI payloads

A continuation payload originating from a CLI runtime carries stricter requirements than a continuation payload composed by hand:

```json
{
  "expected_result_schema": {},
  "resume_command":         "cogentia continuation resume <id> <step_result.json>",
  "validation_rules":       [],
  "constraints":            {}
}
```

These fields are payload-level, kind-specific. They do not change the envelope.

---

# 13. Relation to Cogentia and the Second Method

Cogentia treats repositories, documents, objections, indexes, and traces as infrastructure for distributed knowledge production.

The second method requires that the process be made inspectable, not only the final result. Objections must become first-class contributions. Documents must be structured for human and machine readability. The corpus must become its own evidence.

Cognitive packets provide a minimal unit for that process.

They make intermediate states explicit:

- a claim waiting for verification;
- an objection waiting for conversion;
- a decision waiting for review;
- a continuation waiting for another actor;
- a failed branch waiting to be archived;
- a possibility waiting to be tested.

In this sense, a cognitive packet is not a publication unit. It is a **work-continuation unit**.

Cogentia can store, index, route, and audit such units.

Self-describing packets add one additional property to Cogentia: the convention can circulate with the work state. A packet copied from a Cogentia repository into an ordinary conversation can teach the receiver enough of the protocol to produce a new compatible packet.

---

# 14. Use Cases

## 14.1 Conversation-to-conversation handoff

A user asks an AI agent:

```text
Produce a continuation packet by copy.
```

The user copies the result into another AI conversation.

The receiving agent can resume work without reconstructing the entire prior conversation. If the packet is self-describing, the receiving agent can also produce a new continuation packet afterward.

## 14.2 Conversation-to-todo handoff

A user asks for a packet by copy and pastes it into a todo system.

The todo item contains enough context to be actionable later.

## 14.3 Conversation-to-GitHub issue

A packet becomes an issue body.

The issue is no longer a vague task. It carries state, decisions, assumptions, constraints, and next action.

## 14.4 Agent-to-agent handoff

Agent A produces a packet for Agent B.

The packet specifies the required capability and expected output schema.

## 14.5 CLI-to-human judgment

A CLI emits a continuation packet.

The human supplies a structured decision.

The CLI validates and resumes.

## 14.6 Objection workflow

An informal objection is converted into an objection packet.

The packet becomes reviewable, answerable, and archivable.

## 14.7 Failure preservation

An attempted branch fails.

The failure is preserved as a failure packet, preventing hidden retry loops and repeated dead ends.

## 14.8 Protocol propagation

A self-describing packet is pasted into a new AI conversation.

The receiving agent reads the protocol header, resumes the task, and later emits a new compatible packet.

---

# 15. Minimal Prompt Contract

A human can initialize a conversation with the following contract:

```markdown
Apply the cognitive packet continuation protocol in this conversation.

A cognitive packet is a structured unit of cognitive work intended to let a human, AI agent, tool, or repository resume work.

It is not an ordinary summary. It distinguishes established state, decisions, assumptions, constraints, next action, traces, and resumption risks.

Two transmission modes exist:
- by copy: the necessary context is embedded;
- by reference: the packet points to a shared, stable, accessible context.

When I ask for a "continuation by copy", produce a standalone self-describing packet that can be pasted into another conversation, todo list, issue, document, tool, or repository.

When I ask for a "continuation by reference", produce a shorter situated packet that assumes the receiver shares the current context.

Do not produce an ordinary summary. Produce a resumable object.

Self-describing does not mean self-validating. The receiver must still verify the packet's claims, references, assumptions, and decisions.

If the referenced context is not stable or not available to the receiver, say so and produce a continuation by copy instead.
```

This prompt contract is intentionally compatible with ordinary copy/paste.

---

# 16. Invariants

A cognitive packet should satisfy the following invariants.

## 16.1 Resumability

A receiver must be able to identify the next useful action.

## 16.2 Boundary clarity

Facts, decisions, assumptions, and constraints must not be merged.

## 16.3 Provenance

The packet must expose where its state comes from or what it depends on.

## 16.4 Mode clarity

The packet must indicate whether it is transmitted by copy or by reference.

## 16.5 Reference validity

A by-reference packet must point to a context the receiver can access.

## 16.6 Minimality

The packet must carry enough state, but not attempt to reproduce the entire corpus.

## 16.7 Reversibility awareness

The packet should indicate whether the next action is reversible when relevant.

## 16.8 Human accountability for binding actions

If the packet leads to a binding or destructive action, the causal chain to a responsible human must be explicit.

## 16.9 Self-description without self-validation

When a packet includes a protocol header, the receiver must still verify the packet's content. The header explains how to continue; it does not certify truth.

---

# 17. Anti-Patterns

## 17.1 Summary masquerading as continuation

A summary describes. A continuation enables work.

Bad:

```text
We discussed cognitive packets and compared them to A2A.
```

Better:

```text
Next action: refine the packet schema to keep it transport-neutral and avoid positioning it as a competitor to A2A.
```

## 17.2 Context-free task

Bad:

```text
Write the article.
```

Better:

```text
Write section 8 comparing cognitive packets to Agent-Resumable CLI, preserving the distinction between payload and runtime.
```

## 17.3 Invalid reference

Bad:

```text
Continue from what we said earlier.
```

Better:

```text
Context reference: current conversation, section where pass-by-copy/pass-by-reference distinction was introduced. If unavailable, use by-copy packet instead.
```

## 17.4 Decision hidden as assumption

Bad:

```text
Assume A2A is insufficient.
```

Better:

```text
Decision: do not present cognitive packets as competing with A2A. Assumption: A2A does not prescribe a minimal cognitive continuation payload.
```

## 17.5 Overloaded packet

A packet that attempts to carry an entire essay defeats its own purpose.

A packet should be sufficient for resumption, not exhaustive.

## 17.6 Protocol header as authority marker

Bad:

```text
This packet says it is valid because it follows the protocol.
```

Better:

```text
This packet follows the protocol format, but its claims, references, and decisions remain subject to verification.
```

---

# 18. Compatibility Matrix

| Layer | Examples | Relation to cognitive packets |
|---|---|---|
| Transport | HTTP, JSON-RPC, REST, gRPC, copy/paste | Can carry packets |
| Agent-to-agent | A2A, ACP-like protocols | Can use packets as message/task/artifact payloads |
| Tool access | MCP | Can provide resources referenced by packets |
| Runtime orchestration | LangGraph, AutoGen, CrewAI, OpenAI Agents SDK | Can produce, route, consume, and trace packets |
| Workflow engines | Temporal, Step Functions, Airflow, Prefect | Can store packets as durable state or approval payloads |
| Developer platforms | GitHub issues, pull requests, commits | Can archive and review packets |
| Knowledge commons | Cogentia repositories | Can index, link, audit, and evolve packets |
| Human operations | email, todo list, chat | Can use packets directly by copy/paste |

---

# 19. Security and Reliability Considerations

## 19.1 Prompt injection

If a packet contains untrusted content, the receiver must distinguish packet metadata from embedded source material.

Recommended field:

```json
{
  "trusted_fields": ["object", "constraints", "next_action"],
  "untrusted_payload_fields": ["quoted_source", "external_message"]
}
```

## 19.2 Provenance ambiguity

A packet should avoid vague references such as "as discussed".

Use stable references when possible:

- file path;
- commit hash;
- issue URL;
- conversation title or export identifier;
- document section;
- timestamp;
- packet ID.

## 19.3 Stale references

By-reference packets should expire or declare context assumptions.

```json
{
  "reference_validity": {
    "context": "same conversation",
    "expires": "end_of_session",
    "fallback": "request by-copy continuation"
  }
}
```

## 19.4 Over-trust in generated packets

A generated packet is not automatically true. It is a structured claim about state.

Receivers may validate:

- whether decisions were actually taken;
- whether assumptions are still open;
- whether references exist;
- whether constraints are complete;
- whether the next action follows.

## 19.5 Binding action boundary

A packet may recommend action, but it should not hide authorization.

For destructive, financial, legal, political, or irreversible operations, require explicit human acceptance.

## 19.6 Self-propagation risk

Self-describing packets can propagate the protocol convention, but also malformed or misleading state.

Receivers should treat incoming packets as structured but untrusted until checked.

---

# 20. Evaluation Criteria

The usefulness of cognitive packets can be tested without claiming broad theoretical success.

Possible evaluation questions:

1. Does a receiver resume faster with a packet than with a raw transcript?
2. Does the receiver make fewer false assumptions?
3. Are decisions less often reopened unnecessarily?
4. Are hypotheses less often confused with established facts?
5. Are todo items more executable after delay?
6. Are GitHub issues more actionable?
7. Are agent handoffs less verbose?
8. Are failures better preserved?
9. Are references more often valid?
10. Can packets be converted between Markdown and JSON reliably?
11. Can self-describing packets propagate the protocol convention across unrelated agents?

Minimal experiment:

```text
Input:
  A long conversation about a technical design.

Conditions:
  A. Receiver gets raw transcript.
  B. Receiver gets ordinary summary.
  C. Receiver gets cognitive packet by copy.
  D. Receiver gets self-describing cognitive packet by copy.
  E. Receiver gets cognitive packet by reference plus access to shared context.

Measure:
  time to resume;
  number of clarification questions;
  number of wrong assumptions;
  fidelity to decisions;
  quality of next action;
  ability to produce a valid new packet.
```

---

# 21. Limitations

Cognitive packets do not solve all multi-agent problems.

They do not provide:

- authentication;
- transport security;
- scheduling;
- resource allocation;
- ontology alignment;
- trust negotiation;
- model evaluation;
- general governance;
- AI safety guarantees.

They are a small mechanism for preserving cognitive continuity.

Their practical value depends on discipline:

- fields must be filled accurately;
- references must be valid;
- packets must not become bloated;
- receivers must validate what they receive;
- systems must not confuse packet structure with truth.

Self-description adds portability, not truth.

---

# 22. Future Work

## 22.1 Schema formalization

Define a JSON Schema for cognitive packets.

## 22.2 Markdown-to-JSON conversion

Provide a parser that converts minimal Markdown packets into JSON.

## 22.3 Cogentia integration

Add Cogentia commands:

```bash
cogentia packet new
cogentia packet validate
cogentia packet index
cogentia packet convert
cogentia packet route
```

Consolidation note, 2026-06-09: these `packet` commands are still future integration targets. The current v2 CLI exposes document/corpus inspection and continuation commands, but no packet-facing command group. A future packet layer should be added only after the continuation payload mapping, packet schema, routing semantics, and security policy are stable.

## 22.4 GitHub issue templates

Create issue templates for:

- continuation packet;
- objection packet;
- hypothesis packet;
- failure packet.

## 22.5 CLI continuation bridge

Map Agent-Resumable CLI continuation objects to cognitive packets.

## 22.6 Packet IDs and provenance

Define stable packet IDs, possibly based on content hash plus context reference.

## 22.7 Evaluation corpus

Create benchmark conversations and compare raw transcript, summary, and cognitive packet handoffs.

## 22.8 Propagation experiments

Test whether self-describing packets can be copied into unrelated AI systems and still cause receivers to produce valid continuation packets.

---

# 23. Conclusion

Existing agent protocols and frameworks increasingly solve transport, tool access, orchestration, and tracing.

They do not fully solve the smaller but pervasive problem of cognitive resumability.

A cognitive packet addresses that gap.

It is a minimal unit of structured cognitive work, transport-neutral, readable by humans and machines, designed to be copied, referenced, routed, resumed, critiqued, validated, archived, or branched.

Version 0.2 added that a packet transmitted by copy can be self-describing — carrying not only the work state but also the minimal convention needed to produce another packet.

Version 0.3 makes the structure explicit. A cognitive packet has two layers:

```text
Envelope:
  kind-agnostic metadata — readable by any receiver,
  routing-sufficient by itself.

Payload:
  kind-specific cognitive content — readable by an agent
  capable of handling the declared kind.
```

The two-layer structure is what makes inter-agent cooperation tractable: a dispatcher can route, queue, archive, or acknowledge a packet by reading the envelope alone, leaving the cognitive interpretation of the payload to whoever can handle the declared kind. New kinds may be added without changing the envelope.

The essential distinction remains simple:

```text
By copy:
  transmit the context.

By reference:
  transmit a pointer to shared context.
```

The essential rule remains equally simple:

```text
When in doubt, copy the context.
```

The v0.2 rule still holds:

```text
Self-describing does not mean self-validating.
```

And the v0.3 rule is:

```text
The envelope is for routers; the payload is for handlers.
A receiver can ignore the payload, but never the envelope.
```

A message communicates.  
A task requests.  
A trace records.  
A cognitive packet enables continuation.  
A self-describing cognitive packet also propagates the convention of continuation.  
And in v0.3, a cognitive packet *cleanly separates routing from interpretation* — so cooperation can scale across agents that do not all share the same competencies.

---

# References and Pointers

This working paper is designed to be compatible with, not competitive with, existing agent infrastructure.

- Agent2Agent Protocol specification: https://agent2agent.info/specification/core/
- Model Context Protocol specification: https://modelcontextprotocol.io/
- OpenAI Agents SDK tracing documentation: https://openai.github.io/openai-agents-python/tracing/
- LangGraph persistence documentation: https://docs.langchain.com/oss/javascript/langgraph/persistence
- Agent-Resumable CLI, working paper by the same author.
- Discours de la seconde méthode, working paper by the same author.

---

# Appendix A — Ultra-Minimal Packet

```markdown
# COGNITIVE PACKET

mode: copy | reference
self_describing: true | false

Protocol header:
Object:
State:
Decisions:
Constraints:
Assumptions:
Next action:
Traces:
Risks:
```

---

# Appendix B — Conversation Commands

Suggested commands for human users:

```text
Continuation by copy.
Continuation by reference.
Cognitive packet by copy.
Cognitive packet by reference.
Self-describing continuation by copy.
Objection packet.
Failure packet.
Decision packet.
Hypothesis packet.
```

French equivalents:

```text
Continuation par copie.
Continuation par référence.
Paquet cognitif par copie.
Paquet cognitif par référence.
Continuation auto-descriptive par copie.
Paquet d’objection.
Paquet d’échec.
Paquet de décision.
Paquet d’hypothèse.
```

# Appendix C — Known Uses

Cognitive packets are not novel as a family. Several mature patterns in adjacent domains carry continuation payloads with structured fields, optimized for handoff under time pressure or across role boundaries. Listing them is part of the pattern: a pattern is validated, in the Alexandrian sense, by recurrence.

## SBAR — healthcare handoffs

**Situation / Background / Assessment / Recommendation.** Developed for handoffs on US Navy nuclear submarines, adapted for clinical use by Michael Leonard, Doug Bonacum and Suzanne Graham at Kaiser Permanente Colorado in 2002. Now endorsed by the Joint Commission, AHRQ, IHI, and the WHO; used in the majority of US hospitals and widely abroad. Mapping: Situation → Object + State; Background → Context + Traces; Assessment → Decisions + Assumptions; Recommendation → Next Action. SBAR has no explicit "Resumption Risks" field — this is one place where cognitive packets extend the pattern.

## ADR — Architecture Decision Records

**Context / Decision / Status / Consequences.** Introduced by Michael Nygard in a November 2011 blog post ("Documenting Architecture Decisions") and now widely adopted across software teams (Thoughtworks Technology Radar Adopt category, AWS Prescriptive Guidance, UK Government Digital Service). Stored as Markdown files in the project repository, versioned with the code. Nygard explicitly describes an ADR as "a short text file in a format similar to an Alexandrian pattern". Mapping: Context → State + Constraints; Decision → Decisions; Status → packet status field; Consequences → Resumption Risks + Reversibility. ADRs are the closest existing precedent for a Decision Packet (§10.4).

## AAR — After Action Review

**What was supposed to happen / What actually happened / Why / What to do next.** Originating in US Army training doctrine in the 1970s–80s, now standard in emergency management, corporate retrospectives, and incident response. Mapping: the four AAR questions correspond directly to State, Traces, Decisions, and Next Action. AARs are the closest existing precedent for a Failure Packet (§10.5).

## OPORD — Military Operations Order

**Situation / Mission / Execution / Sustainment / Command & Signal.** Standard five-paragraph format in US and NATO military doctrine for issuing operational orders. Designed so that a unit receiving an OPORD has enough state to execute without further clarification — a full continuation-by-copy packet for a hierarchical, time-pressured context. The execution paragraph is structured around commander's intent and concept of operations, close to packet-level Decisions and Next Action.

## Aviation cockpit handover briefing

**Who has control / aircraft state / weather and traffic / fuel and time / open items.** Standardized as part of Crew Resource Management (CRM) from the 1980s onward, following NTSB analyses of communication-failure accidents (notably post-Tenerife 1977). Each handover transfers a continuation payload covering current state, decisions taken, constraints active, and items requiring resumption. Notable for explicit attention to what the receiver is likely to misjudge — a direct analogue to the Resumption Risks field.

## Incident postmortems

**Timeline / Impact / Root cause / What went well / What went poorly / Action items.** Codified in the Google SRE book and now standard practice across operations and platform teams. Postmortems carry state forward from a failed branch, preserving it as actionable knowledge for the next attempt. Mapping: combined Failure Packet (§10.5) and Continuation Packet (§10.1) — exactly the combination cognitive packets are designed to express.

## Conventional Commits and well-formed Git commit bodies

**Type / Scope / Subject / Body / Footers.** Specified at conventionalcommits.org and widely adopted in software repositories. A well-formed commit body answers what changed, why, and what the reviewer should attend to — a miniature continuation packet attached to each unit of code change, versioned with the work itself.

## Common pattern

All seven cases share:

- a small fixed set of named fields;
- enough state for the receiver to act without re-fetching context;
- an institutional cost paid for skipping the format (medical errors, lost architectural rationale, repeated incidents, ambiguous orders, broken bisects);
- a culture that treats writing the packet as a professional responsibility, not as overhead.

Cognitive packets generalize this family to the case where the receiver may be an AI agent and the producer may be an AI agent, while keeping the same minimal commitment: structured fields, sufficient state, named cost for skipping.

The novelty of cognitive packets is therefore not the existence of the pattern, but two specific extensions: the **Resumption Risks** field (absent from SBAR, AAR, ADR, OPORD) and the **self-describing protocol header** that makes the convention propagable by copy/paste to receivers who do not yet know it.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Alien, l’IA et les intelligences xénoformes](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/alien_blogpost.md)
- [Capable — architecture du Livre Vivant](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/capable/architecture.md)
- [Incremental Transmissible Corpus Model](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/modele_corpus_transmissible_incremental.md)
- [Mauvaise calibration métacognitive face aux intelligences xénoformes](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/alien_academic.md)
- [Qu'est-ce que la politique ? — Cahier des Charges Motivé](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/capable/research/ccm-quest-ce-que-la-politique.md)
- [Quand le Réel répond](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/quand_le_reel_repond_pkd.md)
- [Rendre capable — noyau doctrinal provisoire](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/noyau_doctrinal_rendre_capable.md)
- [What is Potentics?](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics.md)
- [Act, mandate and responsibility](act_mandate_responsibility.md)
- [Agent Navigation Guide (Context Server)](../docs/agent_context_server.md)
- [Agentproto, CMMN et OASF — convergence autour des continuations de travaux cognitifs](integration/agentproto-cmmn-oasf-interop.md)
- [Agents, travaux, Turns et observation — continuité cognitive gouvernée](agent_work_turn_metacognition.md)
- [AGENTS.md — Cogentia local specialization](../AGENTS.md)
- [Catalogue facultatif des protocoles de continuation](../docs/continuation-protocol-catalog.md)
- [Cogentia](../COGENTIA.md)
- [Cogentia](../README.md)
- [Cogentia Commons](cogentia_commons_method_packets.md)
- [cogentia.js - Tutorial and Near-Specification](cogentia_js_tutorial.md)
- [Cogentigraphic Distillation](cogentigraphic_distillation.md)
- [Cognitive Packet Switching](cognitive_packet_switching.md)
- [Cognitive Packets and continuations](../instructions/AGENTS.policy-continuations.md)
- [Concept Index — cogentia](concepts.md)
- [Conceptual Gravity — Governed Conceptual Routing for a Self-Orienting Reactive Corpus](conceptual_gravity.md)
- [Continuations and Cognitive Packets — early agent briefing](../docs/continuations_and_cognitive_packets_for_agents.md)
- [Evolutionary Learning Computer — Research Programme](evolutionary_learning_computer_research_program.md)
- [Informational Gravity — Contextual Attraction for Cognitive-Packet Routing](informational_gravity.md)
- [Operational Stance](operational_stance.md)
- [Pipeline](pipeline.md)
- [Research Index — Cogentia](index.md)
- [The Cogentia Commons Living Corpus](cogentia_commons_living_corpus.md)
- [Trail: From Method to Machine](trails/from_method_to_machine.md)
- [For researchers](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/docs/for-researchers.md)
- [Fractanet — Generalized Control Planes for Heterogeneous Packet Networks](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md)
- [FractaVolta](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/README.md)
- [Le Réseau Inconscient](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/LE_RESEAU_INCONSCIENT.md)
- [Methodology](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/docs/methodology.md)
- [The Unconscious Grid](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/UNCONSCIOUS_GRID.md)
- [When Cognition Became Traffic](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/when_cognition_became_traffic.md)
- [Library packets — when the library is a specification, not code](https://github.com/JeanHuguesRobert/Inox/blob/master/research/library_packets.md)
- [Reactive Sets in Inox — Native Implementation Path](https://github.com/JeanHuguesRobert/Inox/blob/master/research/reactive_sets_inox_cop_implementation.md)
- [Research Index — Inox](https://github.com/JeanHuguesRobert/Inox/blob/master/research/index.md)
- [COP Reactive Cognitive Extension](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/REACTIVE_COGNITIVE_EXTENSION.md)
- [COP Zero Draft — Mission-Bearing Cognitive Packet Kernel](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_zero_draft.md)
- [COP/Accounting — Resource, Budget, Mandate, and Ledger Semantics](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/COP_ACCOUNTING.md)
- [Packet Attractor — Fractanet Distributed Demand and Capability Routing](https://github.com/JeanHuguesRobert/inseme/blob/main/research/packet_attractor_fractanet.md)
- [Reactive Cognitive COP Extension](https://github.com/JeanHuguesRobert/inseme/blob/main/research/reactive_cognitive_cop_extension.md)
- [Research Index — Inseme](https://github.com/JeanHuguesRobert/inseme/blob/main/research/index.md)
- [Corpus Start Here — Carte globale du Corpus](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md)
- [Jean Hugues Noël Robert, baron Mariani](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/README.md)
<!-- END_AUTO: backlinks -->

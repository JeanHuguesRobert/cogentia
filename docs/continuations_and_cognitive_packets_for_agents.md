---
title: Continuations and Cognitive Packets — early agent briefing
author: "Jean Hugues Noël Robert"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: 2026-08-12
last_modified_at: 2027-01-01
status: working-paper
license: CC BY-SA 4.0
document_role: operational
document_kind: agent-orientation
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "012e49c8"
  origin_date: 2026-08-12
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
language: en
related:
  - "../research/cognitive_packets.md"
  - "../research/agent_resumable_cli.md"
  - "../research/cognitive_packet_switching.md"
  - "../skills/continuation-handling/SKILL.md"
  - "../instructions/AGENTS.shared.md"
  - "resumable_github_issues.md"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# Continuations and Cognitive Packets — early agent briefing

**Read this early.** Continuations are not a niche CLI feature. They are the
**operational form of Cognitive Packets** when work is suspended for judgment,
and agents are **handlers** of those packets (and of their CLI twin objects).

## One model (envelope + payload + handler)

```text
Cognitive Packet
  envelope  → who, when, status, routing, transmission (copy|reference), traces
  payload   → kind-specific work

payload kinds include:
  continuation | objection | hypothesis | decision | failure | routing | …

Continuation payload (or CLI cogentia.continuation.v2)
  = suspended computation whose missing input is *judgment*
  ≠ crash, ≠ free-form prompt, ≠ mandate to act in the world

Handler
  = human, agent, twin, script, or fulfiller that inspects / prepares / resolves
  = replaceable; resumability must not depend on one process or MCP session
```

**Continuations are 100% packet-shaped work:** the CLI continuation is the
operational twin of a packet whose `packet_kind` is continuation; the skill
`continuation-handling` is the **handler** procedure.

**Authority is not work.** The Cognitive Packet progresses (and can generate
more continuations) when a Handler returns its judgment. The Handler's
MandateDeclaration merely bounds what it may do while handling these packets.
A packet can finish while the same mandate stays valid for other packets;
the mandate is not a parent task to close. In ChatGPT/CPS integrations,
`result.packet_status` describes work (`continue`, `completed`, `blocked`),
`step_result.status=answered` describes the single completed turn, and
`parent_packet_status` is the derived packet projection. Historical
`mandate_status` / `parent_mandate_status` fields are compatibility reads
only. See the [#330 correction](https://github.com/JeanHuguesRobert/cogentia/issues/330).

## Conversations as agile packet-routing handlers

A conversation may touch **several existing Cognitive Packets**. On a
meaningful Act or new observation, inspect candidate work loci before creating
anything: existing packet with compatible finality and lineage; several links
with different roles; or merely a durable Act receipt when no continuation is
needed. A completed packet remains a valid historical attachment even when a
new successor is justified. New packets are a last resort for work requiring
its own identity, handler, acceptance and return contract.

Do not confuse exact active-continuation `dedupe_key` matching with semantic
identification; the latter is not yet automatically implemented. Keep
attachment evidence and uncertainty explicit, and allow subsequent packet
graph revisions (re-parent, link, split, consolidate) without renumbering or
fabricating past intent. The present organization is a **revisable working
hypothesis**, not a restriction on future routing. Prefer organizing real
conversation Acts over creating simulations or perpetual task backlogs.

**Spirit of Synthesis:** consider connections across several packet
histories when they can genuinely make an additional capability or useful
continuation reachable; do not confuse more tags, links or compressed
summaries with a generative result. See
[Potentics §3.5](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/potentics.md#35-spirit-of-synthesis)
and [the cognitive-packet anti-proliferation rule](../research/cognitive_packets.md).
Existing-packet attachment is preferable to creating a new synthetic umbrella
solely to represent this cross-link.

## Conversation renewal and resumption topology (Principal clarification, 2027-01-01, #341)

Deliberately closing a long working Conversation is a normal way to bound
its context. Before closure, verify that each relevant existing Packet
preserves the material acquisitions, evidence, unique WIP, dependencies,
unresolved work and sufficient cold-resumption instructions. Reuse an
already sufficient checkpoint and verify it; do not generate a second
Packet merely to replace a handler. Use the existing CPS handoff and
situated Navigator cell, including `ready_to_close` and evidence when
available. A native tab's absence is not a closure decision. A deliberately
closed Conversation is thereafter an archive: it remains consultable as
historical evidence, but is not the default destination for resumed work.
The Packet can remain open independently of that Conversation.

Resume by default in a **fresh Conversation**, from authoritative Packet
references and only the useful context, not by restoring the entire old
transcript. One independent Packet normally needs one fresh Conversation;
several independent works may merit parallel handlers. A single handler
may still handle several closely related Packets if that is useful. For an
Umbrella, choose the topology according to actual dependencies and return
conditions: a coordination/consolidation handler for the parent when
needed, child handlers for independent branches, and further recursion as
appropriate. Do not equate opening a Conversation with creating, forking,
commissioning or funding a Packet; reuse existing work and assignments.
Do not require a fixed number of Conversations or a parent handler waiting
in an open browser tab. A coordination handler can itself be archived and
replaced on the next useful continuation.

Use the existing [composition grammar](../research/fractaxxxx.md#composition-grammar--reuse-before-extending)
and [Distributed Promise parent notifications](jhn-chatgpt-remote-turn.md#distributed-promise-parent-notifications--2026-11-15-inseme-186187).
COP's `packet-parent-continuations.js` already defines `all`, `allSettled`,
`race`, `any`, `quorum`, `fallback`, `then`, `catch`, `finally`, and `sequence`.
The topology of conversational handlers is distinct from the topology and
settlement policy of governed Packet lineage. Reuse the existing registered
Join and parent notifications when applicable; do not synthesize a Join
from a mere `depends_on`, or treat all Umbrellas as many-forks/single-join.
A result becoming available and its actual assimilation are distinct.
Choose parallelism by useful work, not the number of open Issues or tabs.

Reality Test: #285 remains open after deliberate closure of its former
Conversation, with verified checkpoint `c290142490780e7d99e8` and preserved
WIP. A fresh handler should recover that checkpoint and later contributions,
not the archived transcript. This is a routing and lifecycle rule, not an
automatic new-conversation creation or provider submission capability.

## Assisted ToDo — conversational pilot (2026-12-31, #341)

The Principal may express a new intention in free natural language prefixed
with `todo:`. Treat it as an intake to CPS, not as a second task registry.
The aim is to release prospective memory, not to make the Principal manage
another backlog. The pilot decision and qualification are tracked in
[#341](https://github.com/JeanHuguesRobert/cogentia/issues/341#issuecomment-8244775421).

1. Preserve the original intention durably before requesting clarification.
   Reuse the owning packet journal when known and appropriate; for a genuine
   missing judgment use an existing addressed clarification continuation
   (restricted visibility unless public disclosure is established). Include
   the original intent in its context and the actual question in its question;
   verify the record. Use the existing identity and retry deduplication contract.
   Do not invent a judgment boundary merely to store a ready task.
2. Recover known context and candidate packets via the shared Navigator brief,
   Corpus/Issue search and `packet relate --text ... --json`. The latter is
   lexical discovery, not semantic identity. Clarify only consequential missing
   information. Attach by finality; use a contribution/Step or several linked
   packets when appropriate, creating a packet only for independently routable
   work. Keep restricted inputs in their appropriate durable locality.
3. Ask when to start only if not already known. Record the decision, deadline
   if relevant, and any resume condition at the authoritative work locus.
   Now: resume or prepare the exact reference-based handler handoff; use the
   existing Navigator route if available. Later: preserve the condition for
   resumption, distinguishing stored intent from actual scheduled dispatch.
4. Return a concise, verified capture receipt with the work reference and
   next action. `todo` without text requests a derived work view, prioritizing
   decisions actually needing the Principal, not every agent Step. The CLI
   `work list`, Issue state, continuations and Navigator evidence are existing
   inputs, with their actual coverage; do not introduce a parallel registry.

### Lazy Packet Creation — prospective work trees (Principal clarification, 2026-12-31)

An existing Packet may contain a hierarchy of intended work in its own
journal or canonical working document. A to-do item is either a reference
to an existing Packet, or a description of a potential work unit that has
not yet been constituted as a separate Packet. Use ordinary nested Markdown
lists in the GitHub Issue pilot; a potential child needs no new Issue, COP
identity, claim, budget or continuation merely to be remembered. Not every
leaf will ever need an independent Packet: some are local work or will be
merged, dropped or satisfied by another Packet. An umbrella Packet may thus
have a partially materialized work tree. Prefer an existing relevant umbrella;
do not create an umbrella per capture or a second global to-do database.

**Revisable Plan — Super Agile (Principal clarification, 2026-12-31).**
« Le Plan, c'est qu'il n'y en pas, car il évolue constament ;) »
The prospective tree is a revisable working hypothesis, not a prescribed
sequence. Describe the next useful steps at the level needed for action;
leave more distant branches coarse until experience makes their decomposition
useful. After each meaningful result or Reality Test, revise, reorder, merge,
remove or add potential work as appropriate, retaining significant intentions
and decisions at their owning locus. Preserve the entrusted finality and
explicit commitments; do not mistake a change of means for a change of ends.
An evolving plan and lazy packet materialization are complementary: neither
requires speculative detailed planning or advance creation of child Packets.
Apply the existing [Super Agile policy](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests).

**Prospective dependencies (Principal observation, 2026-12-31).** Extend
our existing [Umbrella pattern](../research/cognitive_packets.md#umbrella-cognitive-packet--coordinating-adaptive-packet-graphs-working-pattern-2026-10-26)
and semantic `depends_on` relations to potential work as well as constituted
Packets. Decomposition, semantic dependencies, authority/delegation and
preferred execution order are distinct. Only a genuinely necessary missing
result blocks a branch; independent branches can progress, and a shared
prerequisite can satisfy several branches. Preserve dependency intent when
materializing or reusing a Packet, and revise provisional edges when Reality
reveals alternative means or makes a prerequisite obsolete. Use the existing
source-owned relations and derived dependency views (including Janus) where
applicable; do not infer a blocking edge from a mere reference or list order.
This is a semantic extension of the revisable plan, not a new schema or
Scheduler. The existing Issue Graph does not yet project these potential
nodes and edges.

Keep the original intent and applicable temporal decision at its owning
locus; an item can have a different urgency or state from its parent and
siblings. A later intention can refer to an existing Packet without
transferring responsibility. A plain checklist is not proof of dispatch or
completion. When separate addressability is actually needed, identify the
item within its parent (e.g. Issue/comment reference and unambiguous local
label), preserving that identity across edits; do not use list position as
an independent Packet identity. At activation, first check whether an
existing Packet covers the work. Constitute a new one only when independent
routing/continuity or responsibility really warrants it; replace or annotate
the prospective item with the concrete Packet reference and preserve its
origin and prior decisions. Do not copy the full subtree into a competing
canonical registry. A delegated child is admitted and funded through
existing COP mechanisms when applicable, not by a checkbox.

The ToDoList/Work Browser is a derived, expandable view over these work
trees, existing packet links and actual COP/CPS states. Show the portion
that is relevant to the Principal (including potential work in reserve),
without counting every local substep as a new personal obligation. A shared
Packet can appear under several parents without duplicating its work.
Distinguish parent/child decomposition from cross-links; preserve the real
source and observed coverage. The pilot starts with human-readable lists
and reference-based retrieval; introduce more structure only when real
usage demonstrates a need for deterministic projection or routing. The
first real example is the [personal Living Book offer capture in #332](https://github.com/JeanHuguesRobert/cogentia/issues/332#issuecomment-8244889404).

This is a handler convention for the V0 pilot, not a deployed parser, universal
ChatGPT turn hook, or proof of autonomous scheduling. Qualify it using real
intentions and actual receipts before adding a UI or scheduler. A new handler
must be able to retrieve the work without relying on the originating chat.

## Conversation renewal without breaking work continuity (MCP schema freshness)

**Observed FBF case, 2026-11-10:** after deploying a new optional
strategy parameter with local and remote_first values on cogentia_code_search,
and refreshing both Cogentia MCP connectors, an **already-running ChatGPT
conversation** still exposed only query, repo and limit. A **new conversation**
exposed strategy through both connectors. The live daemon already included
the parameter. This is evidence of per-conversation schema staleness in this
case, not proof of universal ChatGPT behavior.

**Normative implication:** renewing a conversation is an ordinary handler
replacement for gaining updated MCP contracts, not a reason to lose ongoing
work or create duplicate Cognitive Packets. Before handoff, update the
**existing authoritative work loci** with material decisions, evidence,
current status, unresolved questions, applicable mandate/budget constraints,
exact next step and acceptance criteria; record the source commit/endpoint,
and which capability signatures were actually advertised, accessible and
tested. The successor must cold-start by verified references, without
requiring the predecessor's private model memory or a full transcript.

**Practical recipe:** identify the active packet(s)/Issue(s) and semantic
relations; persist material deltas and a hop receipt; open a fresh conversation
after connector refresh; resolve packet references; inspect the **new
conversation's actual** offered tool contracts; recheck permissions; resume
from the recorded next action. If the new signature remains stale, report
that precise gap. Renewal alone never grants new authority. One conversation
can involve several packets; never multiply packets solely to replace a
handler. Copy a bounded self-describing continuation only when a durable
reference cannot be accessed.

## CPS first executable profile — existing Issue packet

A bounded CLI profile is available for an **explicit existing GitHub Issue
packet**. Its one-step invocations are:

    node scripts/cogentia.js packet park owner/repo#123 --acquired "verified results" --next "first feasible action" --json
    node scripts/cogentia.js packet handoff owner/repo#123 --acquired "verified results" --next "successor action" --json
    node scripts/cogentia.js packet resume owner/repo#123 --json

The handler, not the human Principal, supplies acquired results and the next
action from its actual known work. Park/handoff append an idempotently
identifiable checkpoint comment **to that Issue**, not a second packet,
per-session file or judgment continuation. Resume reads the latest CPS
checkpoint; if none exists, it says so and does not invent progress.

This is an initial **Issue-backed implementation profile**, not an
end-to-end automatic conversation migration. It does not discover the current
conversation focus, silently extract non-persisted semantic decisions,
acquire/dispose COP claims, verify an incoming handler's capabilities, open a
new ChatGPT conversation or execute the next action. Handler handoff and
successor acknowledgement are distinct. Issue-comment writes remain GitHub
effects subject to their existing authorization plane. For a cold-handler
readiness audit, use existing issues handoff-preflight independently.

### Offline CPS artifact binding (2026-12-22)

The same `packet park`, `packet handoff` and read-only `packet resume` commands support explicit `--offline`. The owning Issue reference remains the packet locator; COP ArtifactStore supplies the last committed provider observation, and append-only local checkpoint artifacts carry the existing CPS receipt, its observed provider baseline, predecessor and verified evidence references. They are **not GitHub comments**, nor a new packet identity or a COP grant. The existing private Cognitive Backup archive is the default binding; `--archive-root` may select another existing authorized archive. Requires the compatible local COP source workspace, not a provider request.

    node scripts/cogentia.js packet handoff owner/repo#123 --offline --evidence artifact:file:sha256:<digest> --acquired "verified results" --next "successor action" --json
    node scripts/cogentia.js packet resume owner/repo#123 --offline --json

On a minimal node without the full Cogentia CLI dependencies, the same binding has a dependency-light entrypoint using Node built-ins and the local COP store:

    node scripts/cps-offline.js resume owner/repo#123 --json

It also accepts `park` and `handoff` with the same evidence, acquired and next arguments. This is a leaf of the same CPS implementation, not a second checkpoint protocol.

The resolver reconstructs the chain by predecessor references, validates the referenced source observation, manifest, sweep and evidence, and reports the checkpoint, evidence and local control references. A changed provider baseline, missing dependency or divergent checkpoint chain must be reconciled explicitly, not resolved by timestamp or silent replacement. Resume is read-only and does not authorize or execute the next action. Local semantic checkpoints do not create participation declarations; current provider freshness is unknown in offline mode. Existing verified Artifact replication transports the new records and their evidence without a second queue. No automatic upstream publication or reconciliation is implied. See Operium #21 for the operational recovery test.

### Hosted member hydration (public-text profile)

The existing John supervised-member mission runtime accepts `resume_local: true` (`agent members run --resume-local`). It resolves the existing local CPS checkpoint under John's checked mandate before inference, without requesting GitHub. The public-text handler receives **only an explicit public projection**, not the private checkpoint or its evidence. A projection in the existing archive references the current checkpoint, an independently retained public comment observation and a verbatim excerpt; missing, ambiguous or stale projections refuse dispatch. The owner-side observer retains public publication evidence separately; an unauthenticated observation is evidence of visibility at that time, not a signature or a grant. The governed invocation records the actual transmitted prompt and local provenance references. This is bounded hydration and reasoning, not autonomous tool execution or an automatic public release of private artifacts. See Operium #21 for the qualification.

### Supervised exact-act reprise (2026-12-22)

The MCP member runtime additionally accepts an exact existing commissioned `work_ref` (`pkt-mcp-…`) alongside `resume_local:true` and the owning Issue packet identity. The first bounded profile is the read-only MCP cgroup observation in Operium #82. The trusted host resolves the immutable, independently owner-commissioned plan and validates its exact command, purpose and public feedback contract. The existing Manual Work Mediator projects a zero-argument native function selection to Magistral; the model cannot construct or replace the reviewed command. The existing commissioned work runner admits, executes and accounts the exact act under the signed John authority and packet-local allocation. Only validated aggregate observations, bound to the provider receipt hash and local accounting, are transmitted back to the Worker for its acceptance judgment. Neither private checkpoint nor raw stdout, private identifiers or authority references are forwarded. The two inference stages each settle one root Step; the exact work settles its own Step and closes its allocation. These are existing ledgers, not a second control plane.

Use the same mission identity and unchanged inputs to recover a completed proposal or feedback from canonical Act/Trace and budget records; the commissioned runner recovers its existing execution receipt. A duplicate unresolved reservation, changed input, missing receipt or inconsistent commitment blocks rather than redispatching. This is a fixed one-observation supervised profile, not a general shell or autonomous subagent mandate; it does not close the owning Issue. Source tests use a signed fixture, injected inference/provider responses and the existing actual COP stores and work runner. Live acceptance requires an independently commissioned real plan and an actual authenticated Magistral function selection and feedback round trip; passing the fixture is not that acceptance. See Operium #21 and #82.

### Handler participation observations (#384)

Use the read-only `packet resume` or `work inspect` before incompatible
work. When explicitly authorized to journal participation on the owning
Issue, reuse a public, independently generated `handler:UUID` alias for the
same handler instance across its turns. Never use a private conversation URL
or provider-native identifier as that alias.

    node scripts/cogentia.js packet resume owner/repo#123 --participate --handler-instance handler:UUID --scope "bounded work" --json
    node scripts/cogentia.js packet park owner/repo#123 --handler-instance handler:UUID --scope "bounded work" --acquired "verified result" --next "next action" --json
    node scripts/cogentia.js work inspect owner/repo#123 --principal principal:jhn --json

A plain resume remains read-only. Participation is a declaration in the
existing Issue journal, not a COP claim or an assignment of responsibility.
An optional `--signal-id signal:UUID` identifies a fresh activity signal
and deduplicates retries of that signal, including late retries after park.
Use a new signal ID only for a new observation, not for a transport retry.
Park/handoff with the instance and scope affects that handler's declaration;
it does not suspend the entire packet or prove successor acknowledgement.
Use only disclosure-authorized scope and label text. Legacy checkpoints
without an instance remain readable but cannot identify a current handler.

`work inspect` and private MCP `cogentia_work_observe` with `source_ref`
combine the existing commissioned-work projection, verified COP assignment,
coordination events and exact binding declarations with the owning Issue's
participation observations when the bounded Corpus Issue reader can retrieve
it. A claim or a declaration does not prove live presence. No observation,
unavailable source, conflicting histories and stale signals are distinct.
Uninstrumented conversations remain outside the observed coverage.

**Situated Self / agent notebooks (2027-01-01, #341).** The existing
authenticated JHN root reader can select a canonically declared logical
Agent of `twin:jhn` as the notebook subject (`identity_ref`), including
`agent:jhn:chatgpt`. Resolve membership and verify the commitment in the
existing root COP journal; unknown or foreign subjects are not accepted.
The observer is still John, not the selected Agent: this projection neither
binds a provider account nor grants member authority or an independent
private read scope. It retains the existing principal and visibility
filters, and observes only commissioned work and explicitly addressed
local judgments. It does not enumerate every CPS participation or infer
ownership from a conversation binding. This is a first composable
self-observation primitive, not a second registry or a claim of a complete
Self. Identity-specific authentication remains a separate integration
with #368/#342.

The exact source lookup now includes `execution_entry`. For one verified match it returns the actual COP `work_ref` (not the GitHub Issue URL), assignment, phase and budget status. A terminal transport with unfinished semantic work directs the handler to review or reconcile its existing result, not replay the Act. An idle funded match is only a candidate for the existing runtime admission, never an authorization. An ambiguous, missing or unverifiable match is not automatically selected. A unique match also exposes the existing narrow result detail (recorded completion criteria and verified receipt references where available); it does not reconstruct missing results. Use the same `cogentia_work_turn` and `cop.work.turn/v1` dispatcher, with its normal current authority, time, claim and accounting checks. The isolated mixed Unix/navigation test now starts from that source lookup, executes on its returned identity, recovers the same receipt after transport loss, and observes terminal result after finish. No new commissioning path or budget was created.


## CPS work handling: park, handoff, resume

These are three **single-step intentions over existing packet identities**,
not actions on a conversation transcript. `park` preserves work and suspends
this handler's participation; `handoff` makes its scope retrievable by a
successor; `resume` resolves current packet state and continues, possibly
with a different handler or MCP schema. Keep packet lifecycle separate from
handler claim state. Use existing COP PacketClaim only for incompatible
concurrent work, and a Judgment Continuation only for an actual judgment
boundary. Do not manufacture a packet or separate session store for each
conversation change. For the canonical convergence, see
[CPS Park/Handoff/Resume](../research/cognitive_packet_switching.md#park--handoff--resume--converging-on-existing-cps-primitives-2026-11-10).

## Why tools emit continuations (IoC)

When a structural tool hits a judgment boundary, it must **not** hide an
OpenAI-compatible call inside itself. It **exposes** the missing judgment:

```text
tool computes → judgment boundary → emit continuation
  → external handler supplies step_result → tool resumes
```

Analogy: a **Promise/Future across process boundaries** (no shared RAM), with
**schema- and judgment-bearing** fulfillment, traveling as a **packet**
(by **copy** or by **reference**).

Deep doctrine: [`research/agent_resumable_cli.md`](../research/agent_resumable_cli.md),
[`research/cognitive_packets.md`](../research/cognitive_packets.md).
A dated path audit of IoC vs embedded OpenAI-compatible calls exists as a
**private** working note under `research/` and is not linked from public views.

## Transmission: by copy vs by reference

| Mode | Data | Use when |
|------|------|----------|
| **by copy** | Context embedded in the packet | Foreign agent, paste, no shared store |
| **by reference** | Ids / paths / store keys | Same registry, daemon, or stable corpus |

If a reference is unreadable → fail packaging; prefer repair **by copy**. Do not invent lore.

## What agents must do when they see one

1. **Do not treat as a mere error** — classify (judgment boundary vs technical failure).  
2. **Inspect envelope first**, then payload.  
3. **Reconstruct constraints** from the object / durable provenance (monotonic attenuation).  
4. **Prepare** a structured `step_result` under mandate; **resolve** only with authority.  
5. **Leave a trace** (id, classification, action, mandate basis).

Operational skill: [`skills/continuation-handling/SKILL.md`](../skills/continuation-handling/SKILL.md).

```bash
node scripts/cogentia.js continuation list
node scripts/cogentia.js continuation inspect <id>
node scripts/cogentia.js continuation schema
# resolve only under mandate:
node scripts/cogentia.js continuation resolve <id> step_result.json
```

## Durable terminal trace

Continuation records are runtime queue state. A terminal decision must also
be recorded in the owner-local append-only journal alongside the operational
SQLite store (database filename plus .audit.jsonl, mode 0600). The journal
contains unredacted subjects and reasons, not a public projection.
The historical registry .cogentia/audit.jsonl remains readable for deduplication
but receives no new continuation terminal events. Preserve the journal through
the Principal's private durable custody and backup process; only reviewed,
appropriately minimized projections belong in a public Git repository.
This change does not erase historical Git objects or alter earlier events.

`continuation resolve` and `continuation cancel` append one typed
`cogentia.continuation.audit.v1` event. The event records the continuation id,
terminal status, subject, decision, reason, and terminal timestamp. For records
resolved by an earlier CLI version, run the explicit, idempotent repair command:

```bash
node scripts/cogentia.js continuation audit-backfill <id>
```

## Conditional review and continuation debt (CALC-P2, 2026-12-14)

A dormant, well-qualified possibility is cognitive capital, not debt merely
because it is old. Debt includes obsolete attention requests, unknown blocking
conditions and unreconciled outcomes. Preserve the historical record.

The Calculette projects `review_candidate` when a fresh observation satisfies an
explicit `review_condition` (source reference, field, expected scalar). A match
is a request for judgment, never a resolution or an execution grant. Unknown
or absent observations remain unknown. See
[`continuation-condition-review.js`](../scripts/lib/continuation-condition-review.js)
and [CALC-P2 #242](https://github.com/JeanHuguesRobert/cogentia/issues/242).

The ordinary configured Corpus Sleep Cycle runs a bounded, local, read-only
review phase before expensive missions; the accelerated embeddings-only cycle
and interactions-only mission do not run it. The initial local observation
adapter reads the Agent John rate-limiter state, not message content. Shared
cycle evidence contains counts, not continuation IDs or bodies.

The routing pilot (CALC-P2, 2026-12-19) reuses the local Operium blackboard.
A declared condition with source
`blackboard:resource://fracta2:operium.node.v1`, field `advertised_online`
and expected value `true` requests review when a matching owner-operated
node advertises fresh online status and the node-status verb. Use the actual
heartbeat timestamp, not file read time. Absent, expired, ambiguous or
unreadable advertisements remain unknown. An advertisement is not evidence
of handler admission, mandate, execution or completion. The configured
registry store and local store share the same 500-row/one-second ceiling;
no new timer, queue or automatic terminal transition is introduced.

To request only this phase on the owning host, from the Cogentia checkout
(optionally pass `--registry /path/to/.cogentia.json`):

```bash
node scripts/run-corpus-sleep-cycle.js --continuation-review-only --json --no-cop-evidence --budget-ms 1000
```

The usual idle qualification applies; an explicit `--force` is available for
bounded foreground inspection. Use the existing `continuation review
--observation-file <json>` for other admitted local observations. The operator
must freshly verify the evidence and use the existing governed terminal or
resumption procedure for any mutation. A missing store, incomplete scan or
unknown condition is not evidence that the debt has disappeared. No parallel
queue or timer is introduced.

## Handler initiative: continue when the next step is obvious

A handler SHOULD NOT stop merely to ask whether it may perform a clearly implied
non-impacting or independently authorized, narrowly recoverable **internal** next step when that step is already within the
inherited mandate, budget, disclosure rules and effect ceiling.

Read-only is not a magic exemption. Retrieval can consume compute, API quota,
attention, privacy budget, or other bounded resources, and some nominal reads
can have hidden side effects. The handler therefore checks the whole operating
envelope, not only the HTTP verb or tool label.

```text
if next_action_is_clear
and within_mandate
and within_budget
and within_disclosure_and_effect_ceiling
and (read_only or trusted_mandate_derived_internal_effect)
and no_material_hidden_side_effect:
    execute the inspection / verification directly
else:
    prepare safely, test the missing gate, and escalate only a material judgment
```

Canonical compression:

> **Do not stop at an obvious continuation. Surface it — or execute it directly
> when it is non-impacting or a strictly controlled, verified recoverable internal effect inside mandate and budget.**

## Verified handoffs

A continuation is not ready to hand off merely because its instructions are
correct. Its declared input must actually exist and be available to the next
handler through the channel that handler can use.

Before issuing a material handoff, verify proportionately:

```text
target exists
∧ target is retrievable by the next handler
∧ target content/version was checked
∧ immutable identity is known when the review or replay requires immutability
```

For Git-backed artifacts, prefer the simplest native model:

```text
stable canonical path
→ evolving content
→ immutable commit checkpoints
```

Routine revisions do not require versioned filenames or branches. Use a branch
only when there is a concrete need for genuinely parallel or incompatible work.
For an external review handoff, the normal sequence is:

```text
edit canonical file
→ required human arbitration
→ commit
→ fetch back from GitHub
→ verify delivered content/version
→ obtain immutable commit SHA
→ issue reviewer handoff using that SHA
```

This is the **Verified Handoff Principle**: a handler must verify the next
handler's actual input, not merely its own intention about what that input
should be.

### Accessible Inputs Gate

Verified handoff includes a harder feasibility condition: the next handler must
be able to perform the first actionable step with the channels and artifacts it
actually has.

```text
required_input_exists
∧ exact_reference_known
∧ target_handler_can_retrieve
∧ retrieval_path_verified
∧ first_step_feasible
```

If any essential term is false, the continuation is not ready. Repair the
reference, copy the smallest sufficient context, expose a verified alternate
retrieval path, or return **BLOCKED** with the missing dependency.

A producer-side artifact is not a delivered artifact. In particular:

```text
visible in current chat
≠ visible to coding agent

present on local disk
≠ present in repository

mentioned in an Issue
≠ retrievable by Issue handler
```

The maxim is operational rather than decorative:

> **Ad impossibilia nemo tenetur** — do not attribute failure to a handler when
> the handoff itself withheld an essential input.

For GitHub-Issue continuations, see
[`docs/resumable_github_issues.md`](resumable_github_issues.md).


## Concurrent handlers: claim, refresh, reconcile

When more than one handler can resume the same Packet or continuation, private session memory is not enough coordination.

The minimum operational sequence is:

```text
observe current claim / baseline
→ acquire a scoped claim when incompatible work requires one
→ work
→ refresh current state before a material effect
→ compare baseline / local work / current state
→ integrate | reconcile | explicit fork
→ publish durable result
→ release claim
```

A claim coordinates work. It never creates mandate or semantic authority.

```text
HandlerInstance ≠ LogicalAgent
claim ≠ authority
Git conflict-free ≠ semantic compatibility
```

Cogentia already contains a tested prototype in
[`scripts/lib/resolver-registry.js`](../scripts/lib/resolver-registry.js):
two resolvers racing to claim the same continuation use atomic create-if-absent,
so exactly one wins. The isolated check is
[`scripts/check-resolver-registry.js`](../scripts/check-resolver-registry.js).

That prototype is only the first enforcement layer. It does not yet provide
distributed lease renewal, sub-packet scopes, provider-side fencing, or automatic
late-result reconciliation. Until those exist, every material effect still
requires a live refresh and reconciliation against the baseline used to begin work.

If an overlapping active claim is observed, do not duplicate blindly. Choose the
smallest appropriate response:

```text
different compatible scope
| cooperate with current holder
| explicit fork
| wait / return
| challenge only a stale or expired claim under the applicable rules
```

Deep doctrine:
[`research/cognitive_packets.md#107-concurrent-handlers-scoped-claims-and-reconciliation`](../research/cognitive_packets.md#107-concurrent-handlers-scoped-claims-and-reconciliation).


## Handlers, not session memory

A packet/continuation must remain answerable by a **different** agent or human
after process restart. Prefer packet id / continuation id / hop log / files —
**not** “I still have the chat context.”

## Read next (depth)

| Order | Document |
|-------|----------|
| 1 | This briefing |
| 2 | [`skills/continuation-handling/SKILL.md`](../skills/continuation-handling/SKILL.md) |
| 3 | [`research/cognitive_packets.md`](../research/cognitive_packets.md) |
| 4 | [`research/agent_resumable_cli.md`](../research/agent_resumable_cli.md) |
| 5 | [`research/cognitive_packet_switching.md`](../research/cognitive_packet_switching.md) |
| 6 | [`docs/resumable_github_issues.md`](resumable_github_issues.md) — GitHub Issues as cold-handler-resumable by-reference packets |


## Producer taxonomy, primitive execution and COP governance (2026-11-17)

A `Continuation` is not a synonym for a pending task, a Cognitive Packet, a
queue entry or a COP permission. Its most primitive meaning is the *rest of a
computation*, with a resumption point and relevant state. Cogentia also has
`primitive-continuations.mjs`: a durable, versioned SQLite substrate with
memoized slots and portable snapshots, usable without COP, MCP or network.
The legacy `cogentia.continuation.v2` repository is implemented **on top of
this primitive substrate**; its `resume.command` `continuation resolve` only
stores a result, it does not establish an executable resume handler.

A Cognitive Packet can carry a continuation with a complete handler-relative
Packet Closure, provenance, lineage and return slot. COP adds optional
governance for execution/effects (mandate, claim, provider permission, budget,
receipts); do not require COP for primitive computation. The **COP Scheduler
Levels 1/2/3** (wake/exploration/reasoning) are a *different classification*
from the above continuation representation/authority views.

For newly produced work, classify the **cause of suspension**, separately
from its `kind`, store, payload format or provider. The class determines the
production/return contract: `judgment_boundary`, `data_dependency`,
`external_capability_wait`, `checkpoint_resume`, `temporal_recurrence`,
`composition` or `external_io`. See the existing producer audit plus
[its 2026-11-17 harmonization](../research/cognitive_packets.md), and the
read-only source inventory in
`scripts/lib/continuation-producer-taxonomy.mjs` (tracked in
[Cogentia #336](https://github.com/JeanHuguesRobert/cogentia/issues/336)).

```bash
node scripts/ops/audit-continuation-producers.mjs
node scripts/ops/audit-continuation-producers.mjs --catalog
```

These report only aggregate metadata or known code locations; neither creates
nor dispatches work. An unknown producer or unverified result consumer must
remain explicit rather than being assigned to a provider by guesswork.

### Catalogue facultatif des protocoles connus

Pour faciliter des usages répétés sans fermer la généralité de `call/cc` ou
du travail humain, voir le
[catalogue des protocoles de continuation](continuation-protocol-catalog.md).
Il distingue une convention d'interprétation (par exemple curseur de Step,
script avec paramètres, prompt à un LLM ou objectif ouvert) de son
implémentation, du support de stockage et de l'autorisation des effets.
`list-continuation-protocols.mjs` fournit une exploration locale sans
création ni exécution de travaux. Les continuations sans protocole connu
restent valides et peuvent se décrire elles-mêmes.

### Execution target versus reason for suspension

A Continuation can be as simple as a local function's implicit return
address (`IP = *SP++`, architecture/calling-convention dependent), or as
rich as Scheme `call/cc`'s first-class captured continuation. Native return
addresses and frames are *runtime-local*: do not serialize raw `IP` as a
Fractanet resume target. The seven producer classes describe why
independently handled work was externalized, **not** the way control resumes.

The pure P1 preview accepts three **explicit**, reference-based targets:
`{kind: 'task_step', task_ref, step_ref, packet_ref?}` for a COPTask-local
next-step cursor; `{kind: 'process_command', program_ref, argv, cwd_ref?,
env_ref?}` for a new script/program with arguments; and
`{kind: 'handler', handler_ref}` for an installed handler to resolve. These
are validated descriptions, **not executors**. An ordinary return does not
require a packet or an event. A script successor is not a snapshot of a
running shell. A COPStep is a local projection; independent work remains
anchored to its Cognitive Packet. Native `call/cc` may allow multi-shot
re-entry, whereas governed external effects need explicit idempotency and
separate authorization before each legitimately distinct attempt.

The first production-independent `task_step` cursor is implemented in
[Inseme's packet-task-step-cursor](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/cop-core/src/packet-task-step-cursor.js).
It declares an immutable linear plan and atomically records each local Step
completion plus the **next** cursor on the existing COP Packet topic. The
cursor is reconstructed by replay after a crash and enforces expected-version
CAS under SQLite transactions across distinct Node VMs. It does **not**
execute the step or confer authority for external effects. The legacy
`createTaskStep` storage APIs are not implicitly migrated.

For a self-directed checkpoint or recurrence, an explicit resumption target
can exist without an awaited result slot. For external judgment, data
requirements or child-parent composition, retain an explicit return
contract; a `continuation resolve` command alone stores a result and
never proves the caller was resumed. See the source-backed explanation in
[the harmonization audit](../research/cognitive_packets.md).

To prototype a **class-specific production recipe** without creating a
Continuation, use the pure
`prepareContinuationProduction` function in
`scripts/lib/continuation-production-recipes.mjs`. It requires a stable
producer/origin/deduplication identity, a declared resumption context, an
owner and reply slot, plus the particular class's fields. It returns only a
fingerprinted proposal, with no provider execution, queue entry, COP mandate
or inferred executable handler. Existing producers do **not** automatically
invoke this new preparer yet; integration is intentionally incremental.

## Resident work graph (#402 / #341)

**Packet Native correction — Principal decision, 2026-12-31.** Entity and
relation types remain code-defined for now. Use `kind: packet` for cognitive
work in this projection, not separate Issue/potential/materialized entity
types. `constitution: potential | constituted` distinguishes a prospective
local packet from one with an independent Issue representation here; this
is a projection convention, not proof of CPS participation, closure or COP
admission. `observation: observed | not_observed` is separate from work
state. An unresolved reference has `kind`, `constitution` and `state` null;
its target nature is not inferred. `url`, `owner_ref` and `materialization`
locate the existing GitHub representations and preserve provenance.
Materializing a potential Packet changes its constitution, not its type
or logical identity. No declaration-journal migration is needed. See
[Packet identity independent of storage](../research/cognitive_packet_closure_and_packet_native_semantics.md#6-packet-identity-is-independent-of-storage).

The operational graph is a reconstructible RAM projection of registered open
GitHub Issues (independent of the cpkt label), prospective local work and
source-owned relations. It starts from the committed CPS Issue archive and
reconciles open lists and changed Issues/comments from GitHub. Coverage and
observation dates are explicit; closed or unobserved referenced nodes are
stubs, not proof of accomplished work. The document-oriented issues graph
is unchanged.

CLI, HTTP and MCP invoke the same v3 work.graph.read/write capabilities:

```sh
node scripts/cogentia.js work graph --detail summary --json
node scripts/cogentia.js work graph --id owner/repo#123 --direction upstream --json
node scripts/cogentia.js work declare owner/repo#123::local-label --label "Potential work" --state reserved --json
node scripts/cogentia.js work relate owner/repo#123::local-label depends_on owner/repo#456 --json
node scripts/cogentia.js work unrelate owner/repo#123::local-label depends_on owner/repo#456 --json
```

GET /api/work/graph and MCP cogentia_work_graph read a summary by default,
or detail=full, an exact id, optional direction/depth, scope=public|private
and refresh. POST /api/ops/work/graph and MCP cogentia_work_graph_write
accept {op,subject,label,state?} for declare or {op,subject,predicate,object}
for relate/unrelate. The owner Issue journal contains the small explicit
declaration; its actual comment is re-read and its URL returned. Existing
JHN/admin admission applies, with both endpoints filtered before exposure.
The existing host-local JHN credential binding is reused, not duplicated.
CLI --local selects the trusted local capability instead of the daemon.
A potential work has a stable local label in its owning Issue; no new
Issue is required. When a new Issue embodies an existing local work, declare
`work relate NEW_ISSUE materializes OWNER_ISSUE::local-label`. The local work
keeps its logical identity and original description; the Issue is its
materialization. An unambiguous admitted declaration resolves both identifiers
to the same work, with the original relation sources and materialization
comment retained. A closed owner is retrieved only when explicitly referenced
and needed. Conflicting or unobserved incarnations remain distinct rather than
being merged by guesswork. Relations may be withdrawn, without erasing history.
**Declaration history (2027-01-01, #402).** An exact entity read without
traversal (`work graph --id owner/repo#N --json`) now includes
`declaration_history`, reconstructed from the visible source-owned `declare`,
`relate` and `unrelate` records. Source creation/update dates and the time of
source observation are distinct; `effective_change` marks a change in the
reconstructed declaration state, not an observed completion or satisfaction.
Retractions, reassertions and duplicate assertions remain inspectable;
Janus traverses only the current active dependency set. Preserve original
endpoints across materialization and report projected aliases separately.
History is scoped to the requested observed entity and available owner rows,
not a global historical scan or reconstruction of deleted/edited versions.
No extra history store. A source comment's edit date is not a semantic
validity interval. No inference of result availability or assimilation from
Issue state, declaration age or retraction. Reality Test: the five actual
#341 declarations of 1 January are reconstructed with their source dates;
four active `depends_on` and one `references` relation.

Prose references are potential_reference, never automatically depends_on.
Janus traverses declared dependencies. No work commissioning, authority
grant, automatic launch or independent persistent graph store is implied.

### Composition and commissioned Packet identity (#402, 2026-12-31)

A source Issue is not necessarily the identity of a commissioned COP Packet.
The existing situated work observation exposes `packet_ref` and `source_ref`
separately. Several distinct commissioned Packets may contribute to the same
Issue; an exact source match is a relation, not an alias or a `materializes`
declaration. Keep their results and lifecycle independent. A real example
is [Inseme #194](https://github.com/JeanHuguesRobert/inseme/issues/194):
11 verified commissioned Packets in the local work journal, eight completed,
two blocked, one unassessed (read-only observation, 2026-12-31).

COP already provides `packetLineageGraph` (both parent and child indexes),
`projectParentJoin` (ordered branch list and settlement policy), and the
packet-local Task/Step cursor. A Join groups links by the existing
`parent_ref` and `join_id`; it is not merely a binary dependency.
The same topology supports different Join policies. A prospective `has_part`
or `depends_on` is not a COP `child_linked` event and must not acquire its
execution or cooling semantics by projection.

The existing Janus traversal accepts a predicate filter and can consume
COP lineage edges as `subject/predicate/object/source` without another
traversal engine. Its `upstream` and `downstream` names describe dependency
orientation: on parent-to-child lineage edges, they traverse outgoing and
incoming links respectively, not COP's parent/child vocabulary. Preserve
source direction. Use the existing COP Join projection for readiness,
not Janus reachability or Issue closure.

Reality probe on the existing local COP journals: 16 actual lineage links
traversed in both directions (32 checks); 13 Join registrations with
verified parent-topic commitments (12 completed, one waiting with parked
parent). All observed links were one-to-one in this sample; multiple-parent
semantics have separate COP tests. The 23 observed commissioned work Packets
had source Issues but none shared an identity with those Join endpoints.
Keep this local coverage distinction; do not infer missing bindings or
publish restricted COP events merely because a source Issue is public.
The Navigator already composes situated COP notebooks with the work graph;
reuse that projection before adding another integration or graph store.

### Navigator conversation graph — 2026-12-31 (#402 / #341)

The authenticated local Navigator composes its existing work graph with the
observed ChatGPT conversation inventory and the existing shared memory cells.
Entity kinds are `conversation`, `tab`, `browser`, `node` and, when the
existing cursor actually records a completed observation, `turn`. The stable
conversation reference is the existing URL-derived memory reference; a tab
ID is browser-scoped and is only a locator in the current inventory. Multiple
tabs with the same canonical conversation URL share one entity. The relations
`worked_on_in` (current declared primary work), `open_in`, `belongs_to`,
`runs_on` (documented hosted installation) and `has_part` (observed cursor)
are derived with provenance and traversable by the existing Janus filter.
An exact Issue alias is resolved to the existing logical Packet identity.
No N:M history or new Turn is inferred from the current `work_ref` or cursor.
Unobserved tabs and missing memory do not fabricate locations or bindings;
retained but unobserved cells remain in the existing durable-memory view.
The host mapping is presently qualified only for the existing hosted Fracta2
installation.

**Turn frontier (31 December).** Retain at most the current completed
response and its explicitly referenced previous observation per observed
conversation. `observed_after` relates the two observations, not the
chronological transcript: revisiting a branch can yield an older response.
Use the exact existing memory revision for provenance and the previous
observation date when available in the bounded recent journal; otherwise
leave that date unknown. `review_state` (`candidate`, `acknowledged`,
`not_requested`) reuses the existing metacognitive opportunity and exact
acknowledgment, not a new workflow or proof of substantive review. An
acknowledgment of another response cannot consume the current opportunity.
Both Navigator surfaces expose this state. No inferred contribution, causal
link, automatic review, full history or transcript duplication. A real
projection on 31 December returned one candidate, its previous observation
and one `observed_after` edge, traversed in both directions by Janus; the
two nodes and edge occupied 1,276 JSON bytes.
 Navigator coverage is separate from the work-source coverage.
The projection remains local/restricted, read-only and reconstructible;
no transcript scan, new credential, database, scheduler or public graph
change. Both Navigator surfaces expose entity selection and relation traversal.

This applies the [style.h maxim and semantic compression](../research/simplicite_action.md#7-la-maxime-de-styleh--compression-sémantique-et-mode-lean):
small references and observed relationships mobilize richer knowledge at
need, rather than copying the sources into the graph. A Reality Probe of
the actual private projection added 23 entities and 26 relations, 17,513
JSON bytes, to the existing 697-entity work projection. Janus reached the
Fracta2 node from Packet #402 and back, without loading a transcript. The
inventory was partial (one unavailable browser), and the observed read took
about four seconds including the remote inventory timeout; this is not a
performance benchmark of full inventory coverage.

### Public visibility — Principal clarification, 2026-12-31 (#402)

Each entity and relation exposes `public_visibility: yes | no | unknown`.
Reuse source visibility; do not turn known public information into a new
publication authorization problem. Keep publicity distinct from epistemic
certainty, workflow state and actual access rights. Public projections include
public facts and public hypotheses alike, with public sources and endpoints.
Private information is available to authorized agents in the appropriate view;
unknown is a correctible observation, not a presumption of secrecy. See the
[Corpus Portal live graph](corpus-portal.md#live-er-graph-402).

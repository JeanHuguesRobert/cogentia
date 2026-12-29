---
title: "John CLI — headless event contract"
date: "2026-08-20"
last_modified_at: '2026-12-28'
author: unknown
affiliation: unknown
license: CC BY-SA 4.0
status: "working-paper — updated for failed-yield reporting"
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/john-cli.md
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: experimental
update_policy: UP-DEFAULT-REVIEWED
language: en
provenance:
  origin_type: unknown
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
related_issues:
  - cogentia#112
  - inseme#54
  - cogentia#113
  - cogentia#80
  - cogentia#110
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# John CLI — headless event contract

`john` is the portable command projection of a Cogentia LogicalAgent. It does
not make a provider, a plugin or a coding CLI into the agent's durable identity.
COP remains the authority boundary for mandate, budget, exposure, accounting,
trace and imputation.

## v0 safe contract smoke & COP Cognitive Packet bridge

The implementation is dependency-free Node.js ESM and accepts one JSON
request file:

```bash
node scripts/john.js run --request request.json --format ndjson
node scripts/john.js run --request request.json --format human
# repository example:
node scripts/john.js run --request scripts/fixtures/john-request-example.json --format ndjson
```

The request follows [`john.request.v1`](../schemas/john.request.v1.schema.json).
Upon admission, the request is bridged to an authoritative COP **Cognitive Packet** (`protocol: "cognitive_packet.v0"`) with:

1. **Ithaca Target**: Durable semantic home & return target (defaults to caller stream/principal, or explicit `ithaca` object).
2. **Hop Chain (Odyssey Trace)**:
   - Hop 0: Ingestion/Admission (`node:workstation:john-cli`, `instance: john:logical-agent`).
   - Hop 1: Capability Handler Execution (`node:handler`, `instance: mock.echo`).
   - Hop 2: Return to Ithaca (`node:ithaca-node`, `instance: return_target`).
3. **Yield Separation**:
   - `semantic_yield`: The result/answer content.
   - `operational_yield`: Execution metrics (`observed_steps`, `elapsed_ms`, `provider_cost`).
4. **Distinct Lifecycle**:
   - `dispatched` → `solved` → `returned`.

Every request declares an `execution_budget`. `max_steps` is the first hard
bound on the loop; the companion limits bound tool calls, sub-agents, elapsed
time and external effects.

NDJSON is canonical. Human rendering is a projection. Every run emits exactly
one terminal event: `john.run.completed`, `john.run.failed`, or
`john.run.cancelled`.

Both success and failure return a packet yield. A failed run keeps its failure
status and code while exposing the semantic yield, operational counters, and
safe handler error name/code when available; callers must not discard that
result merely because execution did not complete successfully.

## Symmetric MCP Projection (`cogentia_john_run`)

Following the Capability Symmetry pattern (#110), `john` is projected into the Cogentia MCP server ([`scripts/cogentia-mcp.js`](../scripts/cogentia-mcp.js)):

- **Tool Name**: `cogentia_john_run`
- **Input Parameters**: `prompt`, `capability`, `principal_id`, `mandate_id`, `budget_id`, `exposure`, `max_steps`, `max_tool_calls`, `max_elapsed_ms`, `handler`, `ithaca`, or full `request` object.
- **Output**: Structured MCP packet response containing `ok`, `packet_id`, `status`, `text`, `yield` (semantic + operational), `accounting`, and reconstructed `odyssey`.

External assistants and clients (Claude Desktop, IDEs, peer agents) can invoke the exact same COP-governed execution without duplicating the loop.

### Deterministic bounded execution (#397)

A `capability_once_bounded` handler executes exactly one
`internal_recoverable` capability after the trusted server-side COP
route has admitted that exact operation. It is capability-neutral:
the registry descriptor establishes the effect class, the server's
admitted capability and allowlist must agree with the request, and the
budget must permit one internal effect, one call, no subagents and no
external effects. A descriptor or a caller's requested allowlist alone
is not admission. The read-only deterministic handler remains read-only.

For the existing bounded form and navigation adapters, callers may use
the same MCP tool with just `prompt`, `capability`, `request_id` and
`bounded_arguments`. The latter contains the already documented exact
operation arguments. The server constructs the deterministic single-effect
envelope with one tool call, one internal effect, zero external effects
and zero subagents. Optional bounds remain `max_steps` (1–8) and
`max_elapsed_ms`. A stable request ID is required for idempotency.
This projection is only available to authenticated JHN callers and cannot
select another identity, mandate, budget, handler or external-effect route.
A raw `request` remains supported. All existing canonical admission and
argument checks apply; in particular this does not add direct navigation
authority to a mandate that lacks it.

The form-assistance route retains its independently verified mandate,
target validation and reserve-before-effect/settlement. Its trusted
`approvedBoundedOnceCapability` option is passed by the server, not the
MCP caller. The shared `john-cop-bounded-execution.js` gate evaluates the
existing mandate and issuer, reserves the existing COP budget before
invocation, passes the exact admitted execution context to the handler,
settles the observed usage and checks the capability and effect counts
in the receipt. The form adapter preserves its existing verifier,
argument contract, budget and idempotency namespace. MCP resolves the
server-registered bounded adapters and projects their receipts through a
shared return path. External effects retain their own governing contracts.

The first additional adapter is `browser.hosted.interact` for opening
an HTTPS tab in an explicit browser instance. It reuses the hosted
navigation capability and the existing tab inventory to confirm the
requested destination on the returned tab ID, without repeating an
uncertain opening. Its direct admission uses the current, independently
verified root mandate; the host-process grant is not a direct navigation
grant. An unknown destination is an unconfirmed effect, not a reason to
replay. Other interaction operations are not yet qualified for this
adapter. The common gate does not grant any additional authority.

### Continuity of commissioned work across compatible amendments (#324)

An existing commission retains its original reviewed plan, version, assignment
and allocation. The worker can use a later current mandate version only when
the committed consecutive amendments since commissioning are exclusively
increases of the Step ceiling or pure additions to the positive capability
list, preserving all other scope and validity fields. The original
commission's reviewed routes do not grow when the root gains a capability.
This is a structural continuity test, not issuer verification.
The existing independent issuer, current-version authority, route,
revocation, local allocation and before-dispatch checks still apply.
Each claimed act pins the current effective version; a change during
the claim invalidates that preflight. Existing receipts and allocation
accounting are not rewritten. Removals, new prohibitions, changes of
operation policy, or other unqualified scope changes remain outside this
compatibility case.

The protected Step-ceiling consent now checks actual compatibility rather
than rejecting every unfinished current-version work. A verified owner
commission on an unchanged normal route, with its original funded
allocation, verified assignment and no outstanding local reservation,
can remain open at an assigned or input-required boundary. Older work
already incompatible with the current root is not repaired by this
extension. Unqualified dependent subwork and in-flight claims still
require reconciliation. The protected pre-commit transaction reuses the
existing topic audit and lookup methods on the same locked store, and
the Principal's authenticated exact-plan decision and atomic funding
remain required. The native-resource amendment preflight is unchanged.
This is not a general mandate migration or a new grant.

The existing daily native-resource pool also preserves its original
grant through a pure capability addition that leaves all other scope
fields unchanged. A new resolver context checks the current independently
verified mandate; an older context is not silently rebound. The original
daily grant, balance and accounting mode remain intact. This is not a
new allowance, a top-up or an extension of a work's reviewed routes.


### Continuity of existing child mandates (#324)

Existing Principal-ratified or canonically delegated child declarations
may retain their original scope across pure additions to the parent
capability list or increases in its Step ceiling. Reuse the same
structural comparisons as commissioned work, alongside the historical
mail-provision-only case. The parent lineage and issuer must still be
verified, the child scope must equal the attenuation computed against
the current parent, and every original capability must remain admitted.
A control event in the intervening history prevents this continuity.
The child receives neither a new capability nor a larger budget.
New proposals and historical reusable signing-key issuer bindings retain
their exact-parent checks. This change does not migrate a subwork's
allocation or issue any new child.

### Documentary consultation (#324)

The existing canonical `browser.hosted.inspect` context read supports
`include_links: true` together with `include_url: true`. The trusted
page-context recipe returns bounded visible HTTPS anchor labels and
destinations alongside text (up to 80 links, with a combined character
limit and a truncation indicator). The server projects only those fields;
the default text-only read is unchanged. This is a read operation, not
a click or a navigation grant. John can select a documentary destination
and use the separately admitted semantic navigation reference to open it.
No new mandate declaration or per-link human confirmation is needed.

For successful canonical bounded executions, the returned John tool
receipt now references the matching durable COP settlement
(`canonical_accounting.receipt_ref` and `cop_spend.receipt_ref`).
This is a projection of the recorded settlement, not another accounting
event or a claim that the entire Cognitive Packet has completed.

### Provenance of documentary tabs (#324)

An ordinary HTTPS opening can opt into `owned: true, active: false`.
This retains the existing opening authority and adds a provenance receipt,
not a new effect or a close grant. The existing extension-owned registry
tracks documentary and ChatGPT tabs separately by kind, using the same
connection lifetime, expiry and capacity. Documentary ownership is
relinquished on activation, and a close can only refer to the current
inactive tab with the exact original URL and matching reference under
a gateway lease. A reconnect invalidates the ephemeral proof. Previously
opened tabs do not acquire this provenance retroactively. The canonical
John close operation is not authorized by the v15 opening policy.

### Navigation purpose/domain pilot (#324)

The first signed semantic reference, `purpose-domain:jhn-hosted-browser:consult-web-document:v1`,
stands for a fixed, versioned domain/purpose contract in the existing positive
scope representation. Its current trusted realization is the canonical
one-shot HTTPS opening contract on `fracta2-hosted`. The client still uses
`browser.hosted.interact` with `action: "open"`; the adapter derives the
semantic reference from the actual operation and bound browser, not a
caller-supplied label. The existing independently verified mandate,
current version, budget reservation and exact receipt gate apply. The
technical capability is not added to the signed scope. The settlement
records the semantic authority reference, mandate version, technical
capability and argument hash. No click, entry, form submission, close
or publication is admitted by this adapter. The operation description
does not prove every remote page-side effect or the caller's full intent.

The protected issuer computes a read-only exact plan; the existing
Supabase Principal interface accepts only its hash, rechecks that plan
in the canonical transaction, and records the existing authenticated
owner direct intent. The agent cannot apply it. No new credit, grant
mechanism, or per-act human approval. This is a migration pilot using a
semantic policy reference in `allowed_actions`, not a generalized
purpose/domain schema or arbitrary capability inference.

### Continuity of subwork commissioning (#324)

The host-internal subwork commissioner may reuse an existing parent work
across the same qualified root amendments as its commissioned runner.
The current parent and child issuers, original reviewed routes,
membership, validity and local funding are still checked. An exact retry
keeps the original creation evidence, including its historical root
version, after checking the compatible lineage and packet commitment.
A new order records the current root version and consumes only the
remaining allocation of the original parent work. Neither case expands
the original routes or creates a root grant. The existing stable
submission and delegated-budget fences remain in force. This qualifies
commissioning and retry; it is not a new exposed subwork execution surface.

### Reconciliation of an expired commission (#324)

The internal `reconcileExpiredOwnerCommission` maintenance function accepts
an explicitly selected, expired owner commission at a verified idle boundary.
It previews the existing allocation and actual settled usage before mutation.
The canonical Task lifecycle records cancellation (not successful work),
then the existing delegated-budget seal and settlement return unused Steps.
No handler is invoked and no original commission or receipt is rewritten.
The operation has no public MCP route. A completed reconciliation is
idempotently observable; an interrupted closure requires reconciliation
before another action. A dependent MultiMCP program or external CPS return
is a separate lifecycle, not declared complete by retiring its funding.
Do not use this function to close an uncertain in-flight effect.

### Mission evidence for commissioned work (#324)

For an already verified commissioned normal-host operation, the existing
packet allocation inspector projects optional mission evidence from the
committed work request and the reviewed route. The existing budget
settlement records the source reference, request and plan hashes, a
purpose reference derived from the committed purpose, and the target
and route hash. It does not duplicate the purpose text or command.
Legacy packets or unbound evidence retain their existing admission and
accounting behaviour; missing projection is not a new refusal condition.
A target reference is not yet a semantic domain, and the evidence
explicitly records that semantic effect classification was not evaluated.


Reality Test of 28 December 2026 (Ubikia #45): the original direct
`browser.hosted.interact(open)` request was rejected by the former
form-specific handler. The independently inspected current COP root
v14 and form-assist v1 do not authorize that direct capability
(`capability_out_of_scope`). The existing normal host route and
`openFacebookPublicationComposer` recipe did open and verify the
intended tab, then canonical form assistance succeeded. Distinguish a
recognized capability, a compatible handler, a granted act and a
confirmed result. Reuse an authorized route instead of inventing a
permission or transferring routine work to the Principal. The
generalized handler by itself neither grants direct browser navigation
nor deploys a new MCP runtime.

## Inter-Machine / Inter-Agent Handoff (`john handoff`)

`john handoff` enables cross-machine delegation between distinct environments that share **no RAM and no raw database files** (each machine maintains its own isolated SQLite cache):

```bash
# 1. Machine A: Pack a request into a sealed Cognitive Packet with Git provenance and Ithaca
node scripts/john.js handoff pack --request request.json --out sealed-packet.json [--target node:remote-worker]

# 2. Machine B: Unpack and inspect provenance without execution
node scripts/john.js handoff unpack --packet sealed-packet.json

# 3. Machine B: Execute locally with local SQLite and produce return yield targeting Ithaca
node scripts/john.js handoff run --packet sealed-packet.json --out return-yield.json
```

- **Sealed Packet**: Combines bounded values (prompt, limits, mandate, Ithaca) with verifiable references (Git commit SHA, branch).
- **Return Yield**: Produces a `john.yield.handoff` packet (`status: "solved"`) addressed to the original caller's Ithaca channel with full Odyssey hop trace.
- **Continuous Availability**: Supports direct next-hop routing optimization with automatic fallback to capability providers, attractor pool broadcast, and store & forward spooling.

## Interactive REPL & Modular Diagnostic Console (`john repl` / `john inspect`)

John provides an interactive console distinguishing **Conversational Mode** (standard execution) from **Diagnostic & Investigation Mode** (deep system introspection):

```bash
# Start interactive REPL console
node scripts/john.js repl [--mode diagnostic|conversational]

# CLI direct inspection commands
node scripts/john.js inspect capabilities [--filter <query>]
node scripts/john.js inspect topology [--probe <nodeId>]
node scripts/john.js inspect continuations [--status alive|all]
node scripts/john.js inspect packet --packet <packet.json>
```

### Modular Inspectors (`scripts/lib/john-diagnostic/inspectors/`)

The architecture decouples diagnostic capabilities into modular inspectors:
- **`CapabilityInspector`**: Introspects the catalogue of mobilizable capabilities, providers, rate cards, and risk classes (`none`, `read_only`, `bounded`, `consequential`).
- **`PacketOdysseyInspector`**: Reconstructs complete Odyssey journey traces, hop chains, residues, and Ithaca settlements.
- **`ContinuationInspector`**: Inspects paused judgment boundaries, pending human review tickets, and arbitration tokens (#80).
- **`AccountingInspector`**: Audits double-entry ledger postings, provisional token rates, and remaining budget headroom.
- **`TopologyInspector`**: Probes Fractanet node reachability, network latency, attractor pools, and spool queues.

### REPL In-Session Commands

Inside the REPL, dot commands provide instantaneous diagnostic inspection:
- `.mode [diagnostic|conversational]` — Toggle between full diagnostic event tracing and clean conversational output.
- `.capabilities [filter]` — List and filter available capabilities.
- `.cap <name>` — Inspect capability detail, audit limits, and rate card.
- `.topology` / `.probe <nodeId>` — Probe network latency and node reachability.
- `.continuations` — Inspect paused judgment boundaries.
- `.eval <prompt>` — Execute a single governed step and display its granular event trace.
- `.exit` / `.quit` — Terminate session.

## Autonomous Packet Attractor & Listener (`john listen`)

Transform any machine, container, or VPS into an autonomous FractaNode packet receiver:

```bash
# Start autonomous packet listener daemon
node scripts/john.js listen [--port 8790] [--host 0.0.0.0] [--node-id <nodeId>]
```

### Endpoints
- `POST /cop/packet` (or `/api/cop/packet`): Ingests sealed Cognitive Packets, appends arrival hop, executes locally under strict budget bounds, and auto-dispatches return yield to Ithaca.
- `GET /health` (or `/cop/health`): Returns node health, uptime, processed packet metrics, and declared capabilities.
- `GET /cop/capabilities`: Returns catalogue of mobilizable capabilities and rate cards.
- `GET /guide/v1/models` & `POST /guide/v1/chat/completions`: Full OpenAI-compatible chat completions with SSE reasoning (`reasoning_content`) and tool calls for Web UIs (Open WebUI, LibreChat, Chatbox).



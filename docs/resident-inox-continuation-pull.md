---
title: Resident Inox continuation composition
language: en
date: '2026-12-03'
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
---

# Resident Inox continuation composition

[Inox #41](https://github.com/JeanHuguesRobert/Inox/issues/41) and
[#42](https://github.com/JeanHuguesRobert/Inox/issues/42).

The existing ONA event-continuation pull (`runScheduledHeartbeat` in
`scripts/ops/ona-chatgpt-cps-reconcile.mjs`) is the composition point. It is
already opt-in and requires a server-owned `eventWorker`. Its existing
`createResidentEventContinuationPull` now accepts an additional optional
`worker.inoxGraph` binding. There is no new resident process, clock, store or
scheduler. Inox must be available as the sibling Corpus checkout containing
its published `graph-chain.mjs`; it is loaded only for a matching configured
root. Production worker provisioning and deployment are separate work.

## Contract

Root entries come from the existing continuation repository, with active
status, `resumeTo: capability:inox.graph.compute`, exactly one required
capability `inox.graph.compute`, a continuation ID and a canonical packet
reference. This is classification, not authorization. These roots never fall
through to the generic event handler path, including when the pure worker is
absent. Runnable slices do not need a registered event wait. A waiting slice
must use the existing `registerEventWait`/`projectEventWait` contract, including
source topic, event type, correlation, sequence, review deadline and cancellation.

The server-owned binding supplies:

- `read({root_id,continuation_id,packet_ref,store})`: projection of the exact
  canonical declaration, input digest, version, return event reference,
  receipt, settled claim, busy claim, cancellation and admission. Identity
  includes the root, packet and capability. Never trust a client-supplied
  receipt or a packet's assertion of purity. `receipt` and `settled` must be
  reconstructed from durable evidence; `settled` also requires the applicable
  budget settlement. Bind a typed returned event to the exact wait and
  snapshot. The adapter independently reprojects the canonical wait and
  both packet/continuation temperatures.
- `admit({root_id,continuation_id,packet_ref,binding,view})`: read-only
  verification of existing authority and funding for the exact slice or its
  recovery. Return `granted:true`, the input `binding`, `authorization_ref`
  and `budget_reservation_ref` only after verification. Do not allocate a new
  reservation in this callback: readiness might change before dispatch.
- `execute({root_id,continuation_id,packet_ref,binding,grant,view})`: existing
  governed scheduler invocation or receipt recovery. Recheck all authority,
  budget, return identity, assignment, cancellation and claim fences at the
  execution/commit boundary. Persist successor and result atomically; settle
  budget and claim durably before the successor becomes traversable.

The adapter re-reads readiness after admission and never launches a VM or
creates a grant itself. It bounds pure slice attempts by the cycle's existing
`max_steps` and gives unused capacity to the generic pull. Parent notification
and the separately governed join handler retain their existing semantics.
The current scan covers up to 100 distinct roots in repository order; the
host must retire completed roots and provide a fair selection policy for
larger active frontiers. `inox_graph.dispatch_attempts` counts admission/
execution attempts, not successful computations or accounting charges.
`work_executed` remains the generic path's metric. No change to generic
ambiguous-effect intent fencing.

## Evidence and remaining work

```bash
node --test scripts/lib/resident-inox-continuation-pull.test.mjs \
  scripts/lib/resident-event-continuation-pull.test.js \
  scripts/lib/continuation-event-wait.test.js \
  scripts/lib/continuation-pull.test.js
```

The fixture injects trusted synthetic authority and a two-Step canonical
budget in an isolated SQLite Store, uses the actual Inox graph handler and
COPScheduler with PacketClaims, and validates a durable wait, normal ledger
settlement, result 52, zero replay computation, shared cycle limit, refusal,
missing worker, mismatch and cancellation during admission. This fixture is
not a production worker and does not prove atomic cross-ledger crash recovery.
Next: extract the real canonical graph worker, bind existing signed mandate
and funding admission, recover committed results/settlements after process
death, test cancellation during execution, and configure the existing ONA
worker explicitly. No production service or authority is activated by this lot.

## Canonical same-primary-store worker

`createCanonicalInoxGraphWorker` in `scripts/lib/canonical-inox-graph-worker.mjs`
implements the binding for a single server-selected root and packet. The
trusted host supplies the exact context (root, packet, primary store identity,
mandate version, budget, handler and review deadline), resolved caller auth,
independently configured issuer verifier and existing artifact store. This is
not an endpoint, a packet discovery mechanism or a grant issuer. It reuses
`assessJohnCopAuthority`, the canonical work assignment, existing budget ledger,
`COPScheduler`, PacketClaim coordinator and registered-event predicate.

The host calls `prepareRoot` only after independently establishing exact
commissioning, primary-store custody and funding. This creates a declaration
and reserves one already-granted Step in a single transaction. Admission is
read-only thereafter. Snapshots are referenced by content-addressed artifacts
and checked against the declared input. A waiting successor uses the existing
wait registration with source topic `continuation:<id>`, event type
`InoxGraphReturn`, exact correlation and review deadline; typed event payload
must match the wait name and snapshot digest. The trusted ingress must verify
source authority before appending that event; this worker is not that ingress.

For this bounded same-store implementation, the result, successor declaration,
wait registration, current reservation settlement and (when funded) successor
reservation are committed atomically. Claim completion follows using the
existing scheduler. Recovery of a committed result verifies its exact binding
and settled budget before returning it to the scheduler; no second computation
or debit is needed. A failed result transaction rolls back every journal change
in that transaction. Content-addressed blobs staged before commit may be
unreferenced; normal artifact retention/collection owns those bytes. The
successor remains declared if the remaining budget cannot fund it; admission
refuses it rather than inventing additional capacity.

The one-Step-per-accepted-slice convention is an experimental accounting
policy, not a declaration that a deterministic VM instruction is a cognitive
Step. The worker uses one-Step reservations in its configured existing budget;
production must select the appropriate funded resource policy. Only the
experimental allowlisted graph computation runs, with bounded instruction
credit and a 256 KiB serialized request limit. This is not a general full VM
sandbox or an OS-level resource isolation guarantee.

```bash
node --test scripts/lib/canonical-inox-graph-worker.test.mjs \
  scripts/lib/resident-inox-continuation-pull.test.mjs \
  scripts/lib/resident-event-continuation-pull.test.js \
  scripts/lib/continuation-event-wait.test.js \
  scripts/lib/continuation-pull.test.js \
  scripts/lib/john-cop-authority-integration.test.js
```

Tests use an actual disposable Ed25519-signed mandate, canonical budget,
SQLite journal and filesystem artifacts. They cover normal completion and
reopen, capability refusal, budget exhaustion, cancellation/revocation,
rollback before result commit and a simulated claim-completion failure after
commit. No live authority or budget is changed. Cross-store delegated budget
integration, independently commissioned root discovery, source-authenticated
return ingress, resource isolation and explicit ONA provisioning remain open.
Actual isolated OS-process-death accounting tests are described below. The lifecycle reconciliation below
addresses pending reservations and cancellation before acceptance. Do not
activate it in production before these bindings and the accounting policy
are verified.


## Transitional deployment topology

Fracta2 is the initial reasonably available VPS for coordination and durable
packet custody. This is not a permanent global coordinator. See the
[Packet/Continuation Machine placement rule](../research/packet_continuation_machine.md#311-resident-coordination-is-a-transitional-placement-not-a-center).
The same-store worker above establishes the acceptance/transaction contract,
not the requirement that the executor run beside the canonical SQLite file.

Principal sequencing decision: first make Fracta2 reliable as the sole
operational orchestrator. Retain the same-primary-store worker as the initial
execution and acceptance implementation; do not make remote execution,
multi-primary coordination or custody transfer prerequisites for this rollout.
Keep the existing placement abstraction and avoid embedding a permanent
Fracta2 address in the protocol.

Immediate work, in order: resolve reservation lifecycle on cancellation and
unfunded successors; prove actual coordinator process death with canonical
accounting; bind exact commissioning, trusted event ingress and the existing
signed authority to ONA; run a bounded operational Reality Test on Fracta2.
Validate the resource accounting policy before production activation. Once
this single-orchestrator baseline is reliable, extract interchangeable local
and ephemeral compute, prove empty-cache and remote execution, then consider
explicit primary-custody transfer with fencing. No new scheduler or global
registry. No remote worker, migration or failover is claimed here.

### Reservation lifecycle reconciliation

The existing resident graph pull now calls the optional trusted
`worker.reconcileFunding({root_id,packet_ref})` before traversing a root.
The worker keeps admission read-only. Reconciliation is a bounded transaction
using the existing canonical budget ledger, not a second accounting system.
It follows verified accepted receipts and deterministic successor identities;
new funding requires every predecessor to have a completed claim. A live
claim fences reconciliation. A durable cancellation or logical deletion of
the packet or an ancestor stops the chain and releases its outstanding,
unaccepted frontier reservation once. Already accepted results and settled
charges are preserved, even if claim settlement is still pending. Cancellation
of an accepted-but-unsettled chain may leave claim completion to explicit
reconciliation; it does not authorize another computation.

An unfunded frontier can reserve one Step only under still-valid signed
authority, assignment, temperature and existing available capacity. A waiting
unfunded slice is not reserved until its canonical return is eligible. A
released reservation is never reopened; a suspension, expired review or
revocation alone does not trigger a speculative refund. Revocation without
explicit cancellation requires a separate disposition policy. The production
worker must continue to expose cancelled roots until cleanup has reconciled;
the current resident scan visits at most 100 roots and obeys the cycle cap.

At admission and acceptance, the worker verifies that the target is reachable
through settled predecessors and has no cancelled or cold ancestor. The
existing claim fence and result/budget transaction protect a cancellation
that occurs after dispatch but before acceptance. This is not preemption of
an executing VM. Tests cover idempotent refund/reopen, resumption after another
reservation releases already granted capacity, live claim fencing, cold
retention, cancellation before acceptance and logical ancestor deletion.
The optional hook is exercised through the resident composition but ONA
production provisioning is still pending. No new mandate or grant is issued.


### Result assimilation across receiver loss (2026-12-24, #108)

The existing CPKT-2026-010 signed fixture exercises actual OS process
death at three MCP result boundaries: after durable observation, after
recognition, and after budget settlement but before the scheduler wake.
At each cut, the local continuation remains suspended awaiting its result
and the resident must not confirm local work prematurely.

The receiver and the existing ONA resident now share the same
recognition/settlement/wake implementation in
`chatgpt-cps-return-wake.js`. It reads the scoped, digest-bound MCP receipt
from the canonical journal, checks the declared continuation and its
execution binding, recognizes under the existing transaction fence,
settles the existing reservation once and records the existing wake.
The resident discovers only committed observations for the ChatGPT
browser observer and verifies current canonical authority using its
independently configured issuer. It does not reconstruct the sender's
authentication or dispatch another browser turn. Recovery advances at
most the configured number of observations per cycle, and exposes
`observation_recovery` counts through the existing ONA report.

The Reality Test runs the existing resident cycle without provider
dispatch, after each SIGKILL and without retransmission by the sender.
An invalid issuer is refused without modifying the journal. The existing
parent join and resident reenter the real public indexer: one resumed
slot, one local confirmation and a searchable index. Subsequent
reconciliation creates no new journal event; a late sender retrieves the
original receipt. Recognition, settlement, wake, assimilation and closure
remain distinct; neither queue drainage nor transport completion proves
parent closure.

The fixture uses an independent signed test mandate, disposable stores and
a synthetic browser answer. It does not dispatch a real browser request.
It qualifies loss of the MCP Core process, not a network-wide migration
or the full HTTP service configuration. The adjacent locality test uses
a copied primitive snapshot and independent destination authority; the
origin remains unchanged. Alan/Inox return tests independently qualify
accepted source receipts, loss of callbacks and scheduling signals.
Other result-provider profiles and arbitrary migration remain separate
qualification frontiers. An uncertain handler dispatch intent is still
reconciled, not blindly replayed.

### Process-death Reality Test and OTP-style supervision

Principal objective: high availability in the Erlang/OTP spirit, initially
on the single operational Fracta2 orchestrator. Let a faulty process die;
recover its work from durable canonical facts rather than preserving its
process memory. Separate supervision, packet admission, computation and
result acceptance. A failed packet must not stop unrelated eligible work.
Reuse existing ONA/systemd supervision; do not build a competing scheduler.

The `canonical-inox-crash-child.mjs` fixture under `scripts/fixtures` executes
one resident pull in a fresh OS process against a disposable SQLite journal
and filesystem artifacts. Each scenario uses a real test Ed25519-signed
mandate and canonical budget; no live service, authority or budget is used.
Fault injection wraps the actual store transaction, not the VM or ledger:
SIGKILL occurs after appending the result inside the uncommitted transaction,
after the result transaction commits, or after claim completion commits.
Each boundary is tested on both the initial slice (including successor and
wait creation) and the returned terminal slice. A seventh scenario cancels
work after the process dies before commit, while its claim remains live.

Before lease expiry a replacement process does not execute. After expiry,
it uses the existing claim epoch fence and a fresh process, with no inherited
VM state. A rolled-back computation is recomputed once; a committed result
is recovered without even loading its input artifact. Previously committed
result identity is preserved, stale completion refused, terminal replay
performs zero dispatches and all canonical commitment audits pass. Normal
scenarios finish at result 52, exactly two settled Steps, zero reservations;
the cancelled scenario finishes at one settled Step and zero reservations.
The lease clock advances 60,001 ms in the fixture; the OS process death is
real, but no real 60-second lease wait is measured. On Fracta2 the six
fresh-process recovery measurements in the 38-test campaign were 127–181 ms
including process startup and journal access. These are isolated test timings,
not a production service availability or recovery-time guarantee.

Read-only observation of `operium-node-agent.service` on Fracta2 at this
checkpoint: active, `Restart=on-failure`, `RestartSec=5s`, start limit 5
starts/10s, watchdog disabled, zero recorded restarts. No unit was changed or
restarted. Production integration must distinguish process liveness from
packet progress: bounded child execution, existing supervisor restart and
health/progress observation, bounded retry/backoff with explicit escalation
for persistent faults, and canonical claim recovery. A process restart alone
cannot prove packet recovery; current 60-second claims can delay recovery
until expiry, and heartbeat cadence adds latency. Measure end-to-end recovery
under the actual ONA configuration before tuning leases, watchdogs or restart
policy. No premature unsafe lease stealing. The restart test's parent is only
a test harness, not a production supervisor. A single VPS is not host-level
HA; host failure and custody failover remain later increments. Power-loss
and filesystem artifact crash consistency are not proven by a process SIGKILL.

Next: bind actual commissioned work, trusted return ingress and resource
accounting to ONA; run a bounded operational Reality Test including service
supervision, restart-to-progress latency and isolation of a persistently failing
packet. Preserve a clear escalation path for committed-but-unsettled claims
whose authority or cancellation state changes before recovery.

### Independent progress across HTTP process death (2026-12-24)

The existing `http-restart-recovery.test.mjs` now qualifies three
independent MCP Tasks in the same actual HTTP process and disposable
canonical COP store. One Task completes durably. A second real read-only
handler returns but its result is deliberately not committed; the third
Task is atomically admitted, then the fixture kills the HTTP process
before scheduling or acknowledging that admission.

A fresh HTTP process recovers the third Task to completion without any
requester resubmission (the test oracle only reads its identity). The
second retains its single claim and gains exactly one reconciliation
requirement, with no second handler invocation. The first retains its
original history. Late submission-key retries recover the same identities;
a third process incarnation preserves all three histories, with three
handler invocations in total and valid journal commitments. The same
permanent release preflight includes this test.

This qualifies independent progress in the presence of a claimed Task
whose result is unknown, not arbitrary failure isolation of a corrupt
shared store or recovery of an unverified external effect. No live
credentials, service, provider or budget are used. Migration to another
FractaNode is not required by this test.

### Data readiness and temporal readiness across process death (2026-12-24, #336)

The existing local continuation repository, canonical event wait, resident
pull and COP Task scheduler are qualified by two additional real OS-process
tests in `continuation-restart-families.test.mjs`, included in the permanent
release preflight. There is no new runtime, scheduler or production grant.

Data fixture: two suspended computations with a persisted accumulator and
input fingerprint; register both source conditions, commit an unrelated
observation and one matching typed observation, then SIGKILL the producer
before any dispatch. A fresh resident reads the persisted continuations,
validates the matched data and fingerprint under explicit fixture
admission, reenters the computation and commits a result of 42. The other
wait remains parked until its own observation arrives; a duplicate
observation cannot repeat the computation. A further incarnation produces
17 for the second input and another pull changes no settled work. The
original result and consumption reference remain durable. This exercises
the actual local repository and event-pull adapter with fixture data,
handler and admission, using a fixed event observation clock.

Temporal fixture: two host-admitted COP Tasks retain their original
absolute windows. SIGKILL follows atomic creation, before timer
registration. Real wall time crosses one review boundary while no
worker exists. The replacement recovers exactly one eligible timer at
its original future due time, without an early claim or a requester
retry, and completes once. The expired task remains parked without a
claim; a third incarnation preserves both histories. These are actual
wall-clock eligibility and review checks, not a proof of recurring
successor-mission creation or its authorization.

Both fixtures use disposable local stores and verify canonical journal
commitments and invocation counts. They qualify independent progress
under selected readiness conditions, not every data provider or
temporal recurrence. Reuse these existing contracts for additional
producer profiles rather than introduce per-profile schedulers.

### Recurring mission handoff across process death (2026-12-24, #336)

The existing weekly consolidation producer illustrates a temporal
recurrence distinct from a single absolute timer. Its durable completion
names the following ISO-week mission, but the original producer wrote
completion and successor in separate transactions. A crash between
these writes previously caused the entire consolidation to run again.

The ordinary same-week invocation now completes only that missing
handoff when the existing five-step completion, registry fingerprint,
required nonempty outputs and exact successor relation qualify it.
Creation reuses the established next-week identity and descriptor;
it preserves an existing successor, including its independent progress.
A conflicting identity is not overwritten. The repaired descriptor
retains the original completion timestamp. Missing outputs or incomplete
completion still follow the existing full-run path.

The existing producer-specific integration check executes the real CLI
and actual consolidation against disposable repositories and SQLite.
SIGKILL is injected after the W39 completion and before W40 creation.
Two concurrent fresh invocations both recover successfully: W40 exists
at revision zero, without rewriting the parent record, any output bytes
or modification times. A later invocation preserves the successor even
after its status changes to dormant.

This qualifies same-week recovery of a local recurring mission descriptor
under the existing producer invocation, not autonomous cross-week
catch-up, a new scheduled job, or a governed COP mandate or budget grant.
The existing timer and admission mechanisms remain unchanged; the
descriptor is not itself authority to execute the successor.

### Commissioned work integration — shared allocation verification

The existing standing mission resolver delegates its packet-local funding
checks to `scripts/lib/commissioned-packet-allocation.js`, without changing
its admission or accounting semantics. This is a read-only verifier of a
host-resolved commissioned context: current primary placement, canonical
history, exact capability and mandate version, assignment, claimed Task,
child grant, active parent reservation and absence of a child budget seal.
It neither grants authority nor reserves resources. Signed issuer and route
checks remain with the existing standing resolver. Existing Unix and
navigation paths retain their existing budgets and dispatch contracts.
The two relevant test suites passed 43/43 on Fracta2.

The next Inox increment must resolve the real commissioned work through
this shared verifier rather than spend the root budget directly. The root
journal provides independently verified mandate and allocation evidence;
the packet journal owns the actual slice reservations, result and claim
history. Use the existing allocation close/summary protocol. Do not copy
root authority into the packet journal. For the local two-store pilot,
consider holding a root read/coordination fence across the short packet
acceptance transaction (root first, then packet; no root writes), and test
concurrent revocation, sealing and assignment changes. This is not a
cross-store distributed transaction. The exact capability route must be
explicitly authorized and the continuation root must be bound to the
reviewed program and commissioned work. The current verifier requires a
claimed MCP Task; a resident continuation after suspension needs an
explicit durable ownership/lifecycle contract, not simply removing that
check or leaving an opaque Task claim open forever. No new public Inox
route or production binding is enabled by this increment.

A preliminary split-store worker adapter passed the unchanged 20-test
single-store regression suite, but the additional split-store fixture
could not be installed/executed in this session. The adapter was therefore
reverted before publication preparation; only the tested shared allocation
verifier and this note are retained. The next acceptance test must exercise
an independently signed test mandate, actual commissioned allocation,
separate root/packet stores, root-budget non-spend during child execution,
exact closure summary, refusal of wrong allocation/scope, and revocation
between computation and acceptance. No claim of working split-store Inox
integration is made yet.

### Commissioned Unix transport — actual two-store compute proof

An incremental integration test now uses the existing reviewed multi-turn
`host.process.run` route, not a new Inox-specific permission or dispatcher.
The real commissioner creates the work under an independently signed fixture
mandate, with a three-Step delegated allocation. Two separate SQLite files
hold authority and packet history. The existing Unix provider executes the
Inox one-shot graph handler in two fresh OS processes, with the first
returning a waiting graph and the second reconstructing that graph from the
retained packet turn receipt, verified code artifacts and a synthetic return.
The result is 52. The root journal remains unchanged during both computations;
the child settles two Steps and has no remaining reservations. Replaying
both turn identifiers returns existing receipts, without another spend.
Existing finish accounting seals the child and settles exactly two Steps at
the root, returning the unused capacity. Both commitment audits pass.

This validates actual deterministic compute through the existing commissioned
transport, not the resident graph-specific worker's two-store acceptance
contract. The fixture explicitly supplies the second turn and return value;
no automatic ONA wake, AI call, independent trusted return ingress or new
production route is claimed. The host command capability is the technical
route and the Inox program is its payload. The current two billed Steps are
technical act units under the fixture's existing allocation, not two cognitive
mobilizations. The existing transport's uncertain-effect replay policy is
unchanged. Next reuse this real route in a single MultiMCP composition or
bind an exact graph-specific continuation lifecycle, depending on the need:
program composition should not require a separate human or cognitive turn
for each deterministic act. Native compute accounting and the automatic
resident wake/acceptance fence remain distinct subsequent work.

### Program composition and cognitive suspension — two integration proofs

The new commissioned MultiMCP JavaScript test runs the same two fresh
Inox Unix subprocesses in one program, deriving the second request from
the actual first result and a synthetic typed event. The existing governed
program dispatcher binds stable program ordinals to commissioned work
turns. Two provider executions and two local technical act Steps produce
52. A second execution of the same program recovers both receipts without
another provider invocation or debit. The root journal remains unchanged
until the existing finish operation settles the delegated allocation. No
extra cognitive turn is needed between deterministic calls. This is the
bounded JS program composition path, not durable JS frame suspension.

A complementary Alan test uses the actual MCP Task service and canonical
ChatGPT CPS return verifier, with a separate signed fixture CPS journal.
A test-only, read-only Inox provider executes two fresh one-shot subprocesses;
the first returns a waiting graph and its code artifacts, which become part
of the persisted Alan slots. The service and CPS store are closed and reopened
while the program awaits Judgment. Existing CPS assignment prepares a
correlated continuation. The synthetic accepted return (answer 42) is refused
before the required source receipts exist; after the canonical source
settlement, the existing assigned-return callback schedules resumption. Alan
passes the saved graph and returned answer to the second Inox call, whose
adapter validates a bounded integer before constructing the typed event.
Result 52, exactly three program calls (two deterministic, one cognitive
slot), first computation not repeated, duplicate callback does not launch
another computation. No live AI request is sent. The cognitive source
settles one fixture Step. The pure read-only Inox adapter is fixture-only,
not a production provider or a demonstration of delegated deterministic
accounting within this same Alan Task.

Together the tests prove the existing composition and continuation seams,
not yet a single production path combining commissioned graph execution,
real cognitive dispatch and automatic ONA recovery. Next connect the two
through a reviewed typed compute capability/adapter and the existing signed
provider admission; retain the canonical return verification and durable
slot semantics. Do not invent a separate scheduler or ledger, or let model
text become an arbitrary command. Test a real authorized Judgment only after
its exact provider, budget, disclosure and dispatch contract are established.

### Unified commissioned Compute / Judgment program

A third integration proof combines the two previous paths in one actual
Alan MCP Task under a commissioned work binding. Both Inox subprocess
invocations go through the existing governed `host.process.run` route,
with the actual delegated packet ledger and stable program ordinals. The
first result is retained in an Alan slot before the CPS suspension. A
fixture-only pure `inox.prepare_resume` helper constructs a bounded second
request from the retained graph and validated integer answer; it performs
no external act. The fixed worker command is built by the fixture, not by
the Judgment provider. The production capability catalog is unchanged.

The fixture uses a single independently signed test root mandate allowing
Unix compute and ChatGPT browser Judgment, with distinct root and packet
SQLite files. The delegated allocation is three technical Steps. The real
MCP runtime is closed and reopened while awaiting CPS; the saved pending
reference and first settlement survive. The existing CPS preparation and
canonical return verifier refuse missing source receipts and an unsettled
return. The synthetic accepted result 42 settles one cognitive Step in
the existing root CPS budget. The assigned-return callback schedules the
Alan continuation, which invokes the second commissioned compute and
returns 52. Four program calls: two governed computations, one Judgment
slot and one pure transformation. The first local settlement retains its
identity; the second has a distinct reservation. The root journal does not
change during either compute stage. Repeated callback adds no spend.
Existing finish closes the packet allocation, settling two technical Steps
and returning one unused Step. Total root usage three of five, remaining
two, zero reservations, both commitment audits pass.

This is one governed program with separate accounting for its deterministic
and cognitive acts, not one shared child budget for both: the existing CPS
assignment currently reserves from the root, while commissioned Unix acts
use the child allocation. No new mandate or capability is issued outside
fixtures, no real AI call, and no production adapter or ONA activation.
The next integration seam is a reviewed typed compute adapter, then
resident discovery/reconciliation of accepted CPS returns (including a
lost callback) using existing Task recovery. Do not equate automatic
resume on a delivered callback with autonomous ONA recovery.

### Recovery without a CPS callback

The existing MultiMCP service now exposes an internal host-only
`reconcileAcceptedCpsReturns({max_tasks=100,max_resumes=3})` operation. It
pages the existing packet topics in key order with a rotating process-local
cursor (no new registry or persisted cursor), restricts itself to its own
program Tasks and current external ChatGPT suspension, skips terminal,
cancellation-requested and already-claimed resume stages, audits the local
packet and resolves the existing effective caller. An absent or incomplete
source is not a result. The ordinary canonical CPS verifier checks source
commitments, correlation, receipt sequence and settlement. Accepted inputs
are committed via the same pilot and verified again at acceptance; the
existing scheduler registers the resulting stage. If an input was committed
but the scheduling signal was lost, the operation schedules that existing
verified stage instead. It never blindly replays a claimed stage. It bounds
resume attempts independently of page size, isolates per-packet failures,
and reports aggregate findings. The discovery operation itself does not
assign a Judgment, invoke a provider, reserve a Step or introduce a timer;
resumed programs remain subject to the existing dispatch and accounting gates.

Startup invokes one bounded recovery pass only when the existing CPS source
is connected and `COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED=1` is explicitly
configured. No production configuration has changed. Tests cover callback
loss before local input acceptance, both startup recovery and explicit host
pull, and loss after the durable input commit but before scheduling. They
also test refusal of incomplete/unsettled source and repeat recovery after
completion. The unified commissioned Inox/Alan test now also restarts the
runtime after the source result is settled, with no callback delivery. It
recovers the original first computation, resumes to 52, settles two child
technical Steps and one root cognitive Step, and preserves both audits.
The Judgment remains synthetic; the deterministic Unix processes are real.

ONA is a separate process from this MCP runtime. The host-owned recovery
entry point is ready for its existing resident clock, but no cross-process
invocation binding or periodic ONA activation is provided by this increment.
Use an existing authenticated local service seam, rather than starting a
second MCP runtime against the live journal or adding an independent timer.
A single bounded startup pass alone is not a full resident scan: repeated
host pulls advance the cursor and wrap. The next test must prove ONA to
MCP delivery and bounded repeated recovery in the actual deployment topology.

### Resident ONA-to-MCP recovery transport

The existing `ona-chatgpt-cps-reconcile.mjs` heartbeat calls the existing
MCP host's fixed local maintenance endpoint, POST
`http://127.0.0.1:8791/ops/local/multimcp/cps-reconcile`, after its CPS and
commissioned event processing. The transport is opt-in on both process
environments through `COGENTIA_MULTIMCP_CPS_RECOVERY_ENABLED=1`; the MCP
runtime and canonical CPS source must also be enabled and configured.
It reuses the already attested JHN service credential and standing
transport label, without creating an authority or propagating the token
into a program. The server requires a loopback socket peer, rejects proxy
forwarding headers and nonempty bodies, authenticates the existing JHN
caller, and fixes the bounds to 100 topics and three resume attempts.
It exposes neither a public MCP tool nor caller-selected Tasks, questions,
answers, commands, or scan parameters. The HTTP response contains only
aggregate counts and status. No redirects or immediate retry are allowed;
a timeout is unconfirmed transport, and the next existing ONA cycle
reconciles journal state. Failure is reported independently of previously
completed CPS work; missing canonical source is not success.

Only the existing MCP service owns the runtime and scheduler. No new
process, timer, canonical journal or live credential is installed. A real
loopback socket test uses a distinct Node OS process running the ONA
maintenance function against the actual commissioned Alan/Inox fixture
runtime and its SQLite sources. The fixture redirects only the port to an
ephemeral listener; production remains pinned to the existing MCP port.
After the CPS result is settled, no callback is delivered. The ONA call
schedules one resume, produces 52, and a repeated call schedules none;
the two local compute settlements and single root Judgment settlement
are unchanged. A five-Task fixture checks pagination past an unresolved
Task, recovery of three ready Tasks in one pass and the remaining Task
on the next, then cursor wrap without duplicate spend. Authorization,
empty-body, forwarded-request, disabled, unavailable, malformed and partial
result cases are tested separately.

This completes the source-level resident transport and its fixture proof,
not production activation. Both the currently deployed ONA and MCP service
must load a reviewed release and the existing owner-approved configuration
before a real resident heartbeat can be observed. No new inference is
initiated by this operation; resumed programs use existing admission and
accounting. The actual provider Judgment remains synthetic in these tests.

### Typed production supplier composition

The optional host composition now declares `inox.compute` and
`inox.resume_integer` (`COGENTIA_MULTIMCP_INOX_ENABLED=1`) only with the
existing commissioned work dispatcher and the experimental Inox worker.
Both are governed, not read-only, and the supplier cannot execute a direct
RPC call. The trusted adapter translates bounded graph data into the
existing exact `host.process.run` normal Fracta2/Unix route, using a fixed
worker, fixed Node executable and fixed 100-step/slice policy; there is no
new signed capability, command from Judgment, or caller-selected target.
It validates the initial graph manifest and state digests, code artifact
hashes, first result/input correlation, waiting descriptor and bounded
integer (0–999). The existing isolated worker validates the actual graph
and performs the computation. The first stdout is data, not a signature:
its custody in this proof is the retained Alan slot and commissioned
receipt. This adapter does not independently establish a canonical graph
root or authenticate arbitrary caller-provided previous results. No general
actor snapshot ABI is claimed. Worker path is resolved from the actual
runtime tree; a changed runtime revision must not silently replay a previous
commissioned turn with a changed command identity.

`COGENTIA_MULTIMCP_CPS_DELEGATE_ENABLED=1` with an existing canonical CPS
source registers `chatgpt.delegate` as a declarative, governed suspension.
It never submits directly. Assignment of a pending slot remains a separate
operation via the existing assigned CPS producer and admission; no automatic
assignment of arbitrary program prompts has been enabled.

The unified commissioned Alan/ONA HTTP fixture now exercises these actual
host-supplied providers instead of a test-only command builder, using three
program calls: `inox.compute`, `chatgpt.delegate`, `inox.resume_integer`.
The two Unix computations and local ledger settlements are real, the CPS
return is synthetic and source-verified; lost callback recovered by the
existing ONA-to-MCP loopback, output 52, duplicate recovery idle. Invalid
snapshot, artifacts, correlation, wait and noninteger return are refused;
no resolved commission means no dispatch. The existing CPS and MultiMCP
resident recovery is live since 21:23 UTC on 2026-12-04; the new typed supplier
flags and actual Judgment Reality Test are not yet activated. Prepare a
fresh reviewed commission under the current mandate, and use the exact
pending slot via the already established CPS assignment route after
publication and supplier activation. Keep provider-channel admission and
actual root/child spending distinct.

### Production Reality Test — pre-submit transport defect (2026-12-04)

The deployed typed supplier program `task:78befac4-6a70-4d67-afeb-a764c47d14a8`
under commissioned work `pkt-mcp-760056d0-08ff-5419-894c-7463ccc717da`
completed its first Inox computation and durably suspended on Alan slot 1.
The child ledger settled exactly one of two allocated technical Steps.
Canonical CPS continuation `ctn_chatgpt_browser_c031d11ad9d2ee1454ad02a34761142f`
was assigned and funded under v9. ONA committed its dispatch intent at
22:54:41.001 UTC, John reserved ensure_tab at 22:54:41.299, HTTP delivery
became unconfirmed at 22:55:16.011 (35 seconds after intent), and the
ensure_tab Step settled at 22:55:41.399 (60.100 seconds after reservation).
There was no status or submit reservation, click receipt, accepted Judgment
or second technical settlement at inspection. This is a timed-out
preparation transport, not proof of a model submission or response.
The exact original request remains in reconciliation. No recovery rule is
changed, no failed attempt is relabelled composer_not_ready, no receipt is
fabricated, and no new provider call is made to reconcile this case.

The gateway bounds each RPC independently, permitting cumulative browser
preparation to exceed John's nominal elapsed budget and the HTTP client
wait. A provisional 24-second total session limit was prepared and then
withdrawn on the Principal's instruction: imposing a still shorter
execution deadline merely hides the synchronous transport design defect.
Keep the existing per-RPC failure detection unchanged. Distinguish the
transport wait, execution resource budget, work relevance/review horizon,
and exclusive PacketClaim lease. Neither disconnection nor the end of a
transport wait proves failure of the work, cancellation of an outstanding
act, expiry of its mandate, or absence of an external effect.

First correction: the existing canonical John browser executor now commits
the actual terminal observation and its accounting settlement atomically
in the existing root SQLite journal. The restricted terminal receipt
binds the exact request digest, attested actor/principal, mandate version,
action, reservation and settled Steps. Only fixed non-extractive protocol
fields needed by the sender (tab identity, composer readiness, confirmed
click or cleanup flags) are retained; no prompt, Output, URL or arbitrary
trace is copied into this receipt. An authenticated host-only inspector
verifies the exact request and both topic commitments, reservation and
settlement. A completed act is not necessarily a delivered Judgment.
Failure and unknown terminal outcomes are distinct. Receipt commit failure
rolls back settlement and leaves the original reservation for reconciliation.
A lost HTTP response can now be distinguished from absent durable evidence;
the original executor's duplicate refusal remains unchanged. Failure events
also retain the diagnostic action without conferring retry authority.

The existing 30-second John envelope and 35-second synchronous HTTP wait
remain unchanged in this increment. Their removal as coupling constraints
requires the next step: use existing durable COP/MCP Tasks for dispatch,
return a handle immediately, and have ONA observe and advance the same
persisted action on subsequent cycles. Reuse its existing clock and the
canonical journal rather than maintaining an open HTTP connection or
introducing another scheduler. Recover by reading a verified terminal
receipt, not by resubmitting the effect. Do not equate transport timeout,
work review or lease expiry with execution failure. The original Reality
Test predates the new receipt format; the absent terminal observation
cannot be reconstructed from accounting alone. It remains in reconciliation,
with the first Inox computation preserved. No live retry, provider call,
mandate or configuration change was made to test this correction.

### Existing COP Tasks as the John action transport

A host-internal `createJohnBrowserCopTask` composition reuses the existing
MCP Tasks pilot and COP scheduler. It is not installed in the production HTTP
composition yet. It admits only a narrow CPS action request (`ensure_tab`,
`status`, `submit`) with a canonical CPS request identity and exact attested
JHN transport. The trusted host must independently verify the canonical CPS
intent, action order, current claim, authority, funding and assignment, and
supply the existing canonical executor; this composition is not an issuer or
an alternative provider. Stable Task identity derives from the owner, action
namespace and exact request ID; the existing pilot binds the complete request
and host-provided admission to that identity. Foreign John Task families are
excluded by the persisted namespace. Admission is rechecked at execution.

The caller receives the Task before the act finishes. On ordinary completion,
the worker reads the canonical terminal receipt instead of trusting a
transport result. A missing receipt leaves the claim in reconciliation, not
terminal failure. The optional host-only `reconcileClaimedResult` pilot port
accepts only a single-stage claim marked for reconciliation, verifies an
independently retained receipt through the injected verifier, then commits
one terminal Task result with the causal receipt reference. The adapter does
not expose that port to client Task updates. Reconciliation must follow
recovery of an interrupted claim, not race an active executor. The original
claim fence is never removed or reissued. No new persistent store or polling
clock is introduced.

Tests exercise the actual MCP core and stable Tasks with a blocked fixture
executor, two independent disposable SQLite journals, and an actual child
process killed after atomic canonical receipt/settlement commit but before
Task completion. Reopening and reconciling records one completed Task,
without a second executor invocation or change to the root journal. Missing
receipt remains unresolved. The two existing flaky test observation helpers were expanded from 1.8s
nominal polling to a monotonic 10s fixture deadline, covering the existing
5s COPScheduler fallback sweep. The first expanded regression had three
legacy scheduler observation timeouts; all nine scheduler tests passed
isolated. Precise timer wake latency remains a separate scheduler question;
this changes no production work, transport or claim budget.

The next host integration must supply exact CPS admission and reconstruct
stages from canonical action receipts on ONA's existing cycle, including
lost Task-creation response, separate current claim/relevance checks for
subsequent actions, and terminal observation of an already-dispatched act.
It must not call the legacy whole three-action synchronous dispatch again.
The original live ambiguous continuation predates these receipts and remains
unresolved; its first computation remains intact. No live browser action,
provider dispatch, deployment, configuration or mandate change in this lot.

The read-only `inspectCpsActionPlan` now derives each exact John request
from an explicitly marked canonical CPS intent and its verified prior
terminal observations. It shares the legacy request recipe rather than
introducing a second one. A new stage requires current independently
verified mandate/version, the existing provider permission and grant refs,
a runnable packet and current original reservation/claim. A previously
reserved action with no receipt remains awaiting evidence; no new action
is inferred. A verified click can be observed independently of a later
lease expiry. Historical synchronous intents are excluded. Fixture tests
exercise all three stages, fixed/dynamic tab selection, missing receipt,
non-ready composer, wrong caller/channel permission and expired claim.
This projection is not yet a production admission/dispatch binding: the
host must still bind the actual assignment provenance, persist the new
intent mode through the existing dispatch path, and wire the Task adapter
and ONA observation. No new public tool or service activation.

### Resident wiring — commissioned MultiMCP rollout

The host now composes `createMcpCpsTaskRuntime` with the actual MCP core,
existing canonical root source, existing local work store and actual
commissioned MultiMCP suspension. The existing ONA assigned worker marks
fresh first-dispatch intents for this cohort (`john-cop-task/v1`) instead of
running the synchronous three-action HTTP chain. This is a staged transport
of an already admitted act, not another Principal commission. The local
Task retains the exact source intent and stable request hash; its creation
and each new execution recheck the actual suspended slot, commissioned
work identity/assignment, current relevance window and canonical authority.
The existing canonical John executor remains the only effect/budget path.
For this host-admitted durable route only, its elapsed budget uses the
existing harness's 120s ceiling, not the legacy 30s HTTP-oriented envelope.
This is still an execution resource bound, not a transport wait or a claim
renewal. The legacy path, existing pre-submit recovery and other CPS
assignments are not migrated by this rollout.

The existing empty, attested loopback maintenance request advances at most
three selected durable intents; no client prompt, tab or operation selector
is accepted. It schedules at most one exact next stage per intent and
returns aggregate counts immediately. ONA's existing cycle observes the
same retained receipts on later calls. The actual verified click is
recorded using the existing CPS click receipt shape, separately from any
Judgment return; a missing receipt never authorizes resubmission. Startup
recovers interrupted Tasks from canonical receipt evidence. A failed stage
is reported for reconciliation without changing automatic retry admission.
The original live ambiguous intent has no durable mode marker and is not
adopted. This does not yet resolve that historical case.

An integrated test exercises the actual signed disposable root, existing
Principal work commission, two actual Unix Inox computations, Alan
suspension, ONA's canonical admission and loopback maintenance handler,
three independent durable Tasks using the real canonical executor and
atomic receipts (synthetic browser observations), CPS return/recovery and
final Inox value 52. Repeated maintenance does not send another action.
The two child computations and four root Judgment-related Steps are
accounted separately; the root grant is 20 fixture Steps. No live provider
call is required for this integration test. Production activation must
reuse the existing reviewed provider permission/configuration and reload
both affected processes; do not treat successful fixture results as a real
model return.

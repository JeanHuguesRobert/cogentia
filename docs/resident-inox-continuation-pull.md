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
integration, independently commissioned root discovery, actual OS-process-death
accounting test, source-authenticated return ingress, resource isolation and
explicit ONA provisioning remain open. The lifecycle reconciliation below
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

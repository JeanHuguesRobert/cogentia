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

---
title: "Corpus Sleep Cycle : Preemptible Monte Carlo Audit on Residual Capacity"
subtitle: "Governed background consistency, contradiction detection, and adaptive exploration without automatic mutation"
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: "2026-08-31"
status: "working-paper — architecture specification"
version: "1.3"
last_modified_at: "2026-12-12"
license: CC BY-SA 4.0
language: en
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/corpus-sleep-cycle-monte-carlo.md
provenance:
  origin_type: unknown
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
document_role: "source"
document_kind: "architecture-specification"
visibility: "public"
lifecycle_state: "working"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "high"
related_documents:
  - "cogentia/research/memory_and_corpus_sleep_cycle.md"
  - "cogentia/research/corpus-consistency/README.md"
  - "operium/research/federated-capacity-registry.md"
  - "cogentia/docs/corpus-responsibility-contract.md"
tags:
  - cogentia
  - corpus-sleep-cycle
  - monte-carlo
  - background-compute
  - preemptible-compute
  - residual-capacity
  - consistency-audit
  - review-queue
  - continuations
---

# Corpus Sleep Cycle : Preemptible Monte Carlo Audit on Residual Capacity

## Distributed Store, Process & Forward — Principal decision, 2026-12-03

Any qualified, temporarily unused capacity available at acceptable marginal cost is an opportunity to improve the Corpus. The Sleep Cycle is a continuous, cumulative, distributed and preemptible process, using the general [cognitive continuation routing architecture](../research/cogentia_continuation_packet_routing.md#31-store-process--forward--principal-decision-2026-12-03).

Algorithmic workers (including GitHub Actions) produce bounded cognitive packets for asynchronous Judgment: both heuristic-selected candidates and independently sampled random pairs, including pairs with no detected anomaly. A worker need not wait for inference. The next Hop may use Cloudflare Workers AI, hosted browser/MultiMCP Judgment or another qualified provider, according to visibility, mandate, budget and availability. John retains ownership of his Vault; remote workers invoke governed capabilities, with federated workload identity (GitHub OIDC is a candidate), not exported credentials. Reuse COP admission, durable queueing, continuations, receipts and scheduler coordination; do not build a parallel Sleep Cycle protocol.

Acceptance: two distinct localities process complementary work, durable handoff survives preemption/retry without duplicate effects, a real LLM Judgment returns with provenance and accounting to the common review queue, and validated cognitive gain is distinguished from heuristic signals. No automatic editorial mutation. The GitHub run [47110524537](https://github.com/JeanHuguesRobert/inseme/actions/runs/47110524537) demonstrated 10 heuristic pairs and two duplication candidates, not LLM Judgment or durable cross-locality restitution.

### GitHub transport checkpoint — 2026-12-03

Inseme [345a962](https://github.com/JeanHuguesRobert/inseme/commit/345a962acc5715636ef3cbad37d884ca1e2f9c59) isolates the runner state using `COGENTIA_SLEEP_STATE_ROOT` and exports the explicit `.cogentia/sleep_cycle_review_queue.jsonl` alongside report and stderr. GitHub artifact retention (14 days) is a transport buffer, not the canonical review store. [Run 47120956552](https://github.com/JeanHuguesRobert/inseme/actions/runs/47120956552) completed successfully; its report states `completed_partial`, 1001 physical documents, 128 exact projections, 873 sampled documents, zero drift/orphan. Artifact 15731550598 was downloaded on Fracta2 after runner termination: report and empty JSONL queue present. This proves file transport, not nonempty cognitive restitution or COP admission.

Reuse `scripts/lib/github-actions-receipt-source.js` for provider-correlated transport evidence (trusted pinned repository/run/job/artifact/commit and digest metadata). This adapter does not validate payload bytes or authenticate a caller. The receiving Hop must separately verify downloaded bytes, validate payload schema and visibility, and admit under an existing mandate and budget through COP. Next acceptance: nonempty signal recovered after producer termination, idempotent admission/replay, then a real asynchronous Judgment receipt returned to the common review queue. Preserve the independent random-pair channel as well as heuristic candidates. No automatic editorial mutation.

## Provider-independent resource acquisition — Principal decision, 2026-12-03

Audit the full admissible Corpus, not only the repositories containing the worker.
Resolve canonical branches from the existing registry (including non-main names),
pin published commit identities, and exclude unpublished worktrees. A worker
acquires shallow, single-branch partial Git clones without checkout when local
objects are unavailable. Enumerate trees without blob sizes, select required
paths, deduplicate object IDs, and fetch missing blobs in batches before reading.
Reuse cached objects across cycles where available. No binary acquisition by
default for a Markdown audit; other formats are acquired when the mission needs
them. A failed acquisition or unavailable pinned revision is explicit evidence,
not a reason to substitute a different version.

**Resource identity is independent of custody.** Cogentia owns logical resource
references, versioned manifests, visibility, selection, and provenance. Reuse
the existing COP content_ref convention (SHA-256 of exact raw bytes) and
[Magistral Object Memory](cogentia-magistral-boundary.md#object-memory-contract-experimental-v0-16-november-2026)
for provider-neutral verified byte custody; do not create a parallel object store.
A Git blob ID identifies a Git object and is not the raw-byte SHA-256 content_ref.
Retain repository, commit, path and blob ID as Git provenance, and derive or
verify the content_ref from the bytes when materialized. Keep locators separate
from identity and recheck visibility, mandate and cost at acquisition time.

The first provider is Git; future large-file manifests may refer to immutable
objects held by S3-compatible or other Object Memory providers. Consumers request
the same resource identity regardless of its physical location. Use existing
Object Memory verified-get and verified-put contracts for migration and caching,
not a provider-specific SDK in the audit engine. Migration is a separate
governed operation: verify destination bytes before changing the versioned
locator manifest, preserve historical resolvability, and do not infer authority
to delete originals or rewrite Git history. S3 integration is not implemented or
required by this increment.

Acceptance for #124: all eligible published branches available to a portable
worker, no worktree writes, selected blobs fetched in bounded batches, binary
blobs absent until requested, identical bytes and provenance on resume, explicit
failure evidence, and measured cold/warm transfer bytes and elapsed time. Test
the Git adapter independently of the future S3 adapter. On Fracta2 the observed
published public corpus totals 413.8 MiB uncompressed, of which about 39.1 MiB
is eligible Markdown before final visibility/projection filtering; the roughly
90% reduction is a logical-byte estimate, not a measured network saving.

## Optional Lean Mode public embedding mission (#124 / #338, 2026-12-12)

The existing Sleep Cycle runner can execute one bounded public-index fill
before repository refresh. No separate timer, queue, checkpoint database,
credential or quota is created. The durable embedding projection (current
chunk hash plus model/dimensions/policy) is the progress frontier.
This realizes the batch side of the [Lean Mode execution policy](../instructions/AGENTS.policy-execution.md#lean-mode--constrained-resource-allocation-principal-decision-2026-12-12).

- Off by default. A host owner enables the phase with
  `COGENTIA_SLEEP_EMBEDDINGS_ENABLED=1` and provisions the service's existing
  JHN identity through the authorized Operium configuration path.
  It does not import credentials from another running process.
- It reuses the canonical standing host router, issuer verification, Vault
  and daily Cloudflare native pool, with zero billable USD and public
  visibility only. The existing root standing budget funds the host call;
  the #338 issue URL is a correlation reference, not a separately
  commissioned COP work allocation.
- The initial default is at most four batches per wake, eight eligible
  chunks per batch, at most 60 seconds within the cycle's own wall budget,
  and at least 2 GiB available on the index filesystem. The optional
  `COGENTIA_SLEEP_EMBEDDINGS_REPO` selects a repository (default `*` for all
  public eligible chunks); `COGENTIA_SLEEP_EMBEDDINGS_MAX_BATCHES` allows 1–16.
  Chunks exceeding the provider recipe's input bounds remain separate
  re-chunking work.
- Recheck the existing local resource qualification and disk headroom
  before every batch. The pool preserves 2,000 neurons of foreground
  headroom, checking the same ledger version as the reservation CAS,
  including conflict retries. A running provider request is bounded, not
  arbitrarily preempted; persist valid results before continuing.
  Unknown or unsettled provider usage is never retried blindly.
- Emit a typed phase receipt and canonical COP references. No successful
  inference is asserted from an absent or unverified receipt. The
  foreground gate is currently the existing host resource qualification
  plus shared quota headroom, not proof of live per-request telemetry.

**FBF, 2026-12-28.** The ordinary 06:19 UTC wake completed the derived-product review (151 ms, 24/24) and Monte Carlo audit, but its embedding phase reported `embedding_receipt_invalid`. The standing COP settlement for trace `hct_024f43d7-5975-4068-925b-9cde523adbbe` binds a failed provider receipt whose hash matches exactly the former `public_embedding_runtime_error` response. The original implementation discarded the internal exception. The 5.077-second reservation-to-settlement interval and absence of a native Cloudflare budget event in that interval are observations, not proof of a specific SQLite lock or other cause. Do not retry an uncertain provider effect merely because its receipt is incomplete.

The provider now preserves the actual failure code, bounded failure phase, exception kind and allowlisted system code / SQLite numeric error when available, plus any already completed batches. The scheduled consumer distinguishes a typed early failure from malformed or truncated progress, and retains uncertainty rather than fabricating zero progress or reporting completion. No raw exception message, stack, input or credential is included in this diagnostic. Tests exercise failure before progress, failure after a completed batch, invalid receipts and unconfirmed COP accounting. Two bounded real lots (eight public embeddings each) succeeded on 28 December, including the scheduled consumer with the service's configured authority and existing resource gate. The original internal exception remains unidentified and was not reproduced. The next ordinary wake must still be observed; no timer, mandate or service configuration was altered.

For a temporary backlog catch-up, the owner can explicitly configure
`COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY=1`, batch size 128 and at most
16 batches per wake, with the same timer temporarily accelerated.
The 110-second host cap remains inside the cycle wall budget. This mode
does not run unrelated local audits at the accelerated cadence. It uses
Operium's current homeostasis memory/I/O classification, at least 1 GiB
MemAvailable, and CPU some PSI avg60 below 75 percent, instead of the
local Monte Carlo load-average threshold. Unknown pressure defers the
work; active-request information, if supplied, must indicate zero.
An absent request counter is reported as unknown, not zero. The existing
disk, mandate, source, quota and foreground-reserve gates still apply.
Once no eligible chunks remain, a read-only check avoids any further
host Step or provider call; the owner restores the normal timer and
clears the temporary backfill-only configuration. Oversized fragments
remain separate work. This is not a second scheduler or a new grant.
A verified standing-budget exhaustion is a deferred phase
(`standing_budget_exhausted`), not a provider failure, completion, or permission
to replenish the budget. The owner should restore the ordinary cadence when
catch-up cannot progress; retained reservations require their own effect
witnesses before release or settlement.

For ongoing incremental convergence, the owner can enroll the event wake
by installing `systemd/cogentia-sleep-cycle-embedding.path` and the
`systemd/cogentia-sleep-cycle-event-embeddings.conf` drop-in for the
existing Sleep Cycle service. ONA's verified documentary-index reconciliation
then checks the current eligible queue and, only while the path unit is active,
creates the coalesced marker `/var/lib/cogentia/.ops/sleep-embedding-wake`.
The same oneshot service consumes the marker once, runs only its existing
embedding phase (at most eight batches of up to 128 chunks, 110 seconds),
and retains all existing resource, identity, quota, foreground-reserve,
source and COP checks. The ordinary two-hour timer is unchanged. No marker
is emitted for an empty eligible queue; a failed or deferred wake can be
reconsidered on a subsequent index reconciliation. A signal supplies no
authority. The owner installs the two systemd files, not a second service
or new credential. Without this enrollment, ONA reports `not_enrolled`
and the existing timer continues normally.

Flag lifecycle owner: [Cogentia #338](https://github.com/JeanHuguesRobert/cogentia/issues/338), with [#124](https://github.com/JeanHuguesRobert/cogentia/issues/124) owning the Sleep Cycle consumer. The temporary backfill-only mode belongs to #338 and exits when catch-up completes or can no longer progress under the current budget (restore normal cadence and clear the temporary setting). The ordinary embeddings enable switch must be explicitly classified at qualification: remove if it is only a rollout gate, or retain as justified durable host configuration if the host-specific admission and resource needs warrant it. Never confuse it with authority or quota controls. Record actual observed settings and receipts in the owning packet.

Activation is an operational effect owned by Operium and the node owner;
a published source or passing fixture does not establish that the real
Sleep Cycle service has been configured or that autonomous inference has
occurred. Reality Test: inspect the service's next actual wake, typed
phase receipt and independent vector counts, verify the existing OpenAI
space is preserved, then observe continued progress on a later wake
without an interactive ChatGPT dispatch.

## Local COP evidence (2026-12-20)

The systemd Sleep Cycle and ONA already run under the same node-owner
Unix identity on Fracta2. Completed runs and the existing candidate-audit
preemption receipt append to the existing ONA calendar event journal
(`/var/lib/cogentia/.ops/node_memory.sqlite`) through Operium's
`appendCopEvent` primitive. Verify the journal's node identity and the
exact persisted envelope. Replaying a historical receipt preserves its
original event ID and timestamp; an identity conflict fails without
overwriting the event. This records evidence, not a calendar obligation,
mandate, provider receipt or privileged effect grant. No remote HTTP
ingress is opened. No new database or schedule is initialized. Missing
or unavailable custody returns `logged_only`, `published:false`,
`ok:false`, retaining the envelope in the ordinary run output.

## Optional interaction-evidence mission

`run-corpus-sleep-cycle.js` runs the observational interaction mission when
`COGENTIA_INTERACTION_CONFIG` points to an authorized configuration. It shares
capacity qualification and the cycle's wall budget; it runs before repository
sync to avoid starvation. It does not require another scheduler. Operium owns
activation and rollback through
[`deploy-cogentia-interactions-fracta.sh`](https://github.com/JeanHuguesRobert/operium/blob/main/scripts/ops/deploy-cogentia-interactions-fracta.sh).

The configuration names a private `stateRoot`, `authorized: true`, a bounded
`maxCases` (at most 50), `readTimeoutMs`, and source `repositories` with `name`
and `root`. `refreshRepositories: true` fetches canonical main revisions into
private reconstructible Git caches, never pulling or resetting source checkouts.
`projectionFiles` may name existing JSON SQL-projection exports (`path`, `name`)
whose rows contain `id`, `date`, `status`; no database is created or modified.
Repository YAML, readable registers and tabular dashboards are compared by
interaction ID. Missing links, malformed rows, conflicting dates, duplicate
rows and status disagreements produce advisory diagnostics.

All source aliases, original locators, metadata caches, normalized snapshots,
findings and decisions stay in the private runtime directory. Public mode
excludes private cases. Source citations pair opaque aliases with a private
resolver containing exact content hashes and observed Git revisions. No source
body or locator appears in service output. Configuration/storage denial and
connector denial yield typed BLOCKED_SECURITY receipts; read failures yield
PARTIAL receipts. The public log contains only status, code and aggregate
counts. `COGENTIA_SLEEP_STATE_ROOT` separates the public Monte Carlo runtime
queue from read-only corpus directories.

The Gmail reader uses Python's standard-library IMAP client, EXAMINE and
BODY.PEEK header reads. It uses exact source-reviewed Gmail message IDs and
provider thread correlation, with at most 80 messages per thread. Each case has
a date-scoped incremental window with a three-day overlap, retaining earlier
metadata evidence. Credentials come from a systemd `gmail-password` credential
and `INTERACTION_GMAIL_USER`; the existing secret is never printed or embedded
in source. Protocol references: [Google IMAP extensions](https://developers.google.com/workspace/gmail/imap/imap-extensions)
and [RFC 9051](https://www.rfc-editor.org/rfc/rfc9051.html).

Coverage is explicit: All Mail excludes Spam/Trash. Unclassified messages remain
unclassified; neither human authorship nor substantive resolution is inferred
from thread membership. Provider INTERNALDATE observations are stored separately
from established send/reply timestamps, and do not fabricate exact reply latency.
Bounded observations therefore return PARTIAL / SOURCE_COVERAGE_LIMITED and
VERIFY advice where classification or coverage is insufficient. They cannot
justify an exhaustive no-reply assertion, legal deadline or automatic follow-up.
An acknowledgment does not contradict an explicitly substantive awaiting claim.

Batch cursors rotate through source-addressable cases first, newest first within
that group, then the remaining cases. A frozen normalized snapshot
and the existing mission checkpoint allow process replacement without losing
or duplicating findings. Earlier rejected advice remains rejected; later
evidence supersedes outdated pending advice. Original sources are preserved.

For an observational activation, use `--skip-repo-sync --skip-consolidation
--no-cop-evidence` so the Sleep Cycle cannot also invoke the independently owned
weekly consolidation or mutate source checkouts. The separately scheduled
weekly task may contribute evidence; source corrections remain a single
separately authorized review/handler pathway. Enabling this reader grants no
send or source-correction authority. Current execution state belongs in the
[owning Packet](https://github.com/JeanHuguesRobert/cogentia/issues/271).

`--interactions-only` is an explicitly selected bounded source probe; it returns
after the interaction phase, without running the Monte Carlo audit or weekly
consolidation. Document discovery in normal audits also checks the wall budget
and emits a preemption continuation when it expires. Operators may temporarily
override CPU idle priority for a budgeted forced probe; scheduled runs retain
residual-capacity qualification and their configured low priority.

Checks: `node --test scripts/check-interaction-evidence.js
scripts/check-interaction-sources.js`, `python scripts/check-gmail-readonly.py`,
and the existing `node scripts/check-corpus-sleep-cycle.js` regression suite.

## 1. Executive Summary

This document specifies the implementation of the **Corpus Sleep Cycle** as a governed consumer of qualified residual capacity (GitHub Issue #124).

The system replaces legacy, un-governed SQLite scanners with a modern, preemptible Monte Carlo document-pair audit engine integrated into the Cogentia v3 capability architecture.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Operium / Local Capacity Qualification                   │
│        (Checks load average, free RAM, active foreground RPC requests)      │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Qualified Idle Capacity
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│               Adaptive Multi-Factor Monte Carlo Pair Sampler                │
│    • Inverse historical sample count (coverage boost)                       │
│    • Semantic / tag distance & proximity balance                            │
│    • Document freshness / modification recency                              │
│    • Cross-repository & branch provenance                                   │
│    • Tension signals (unreviewed, hypotheses, deprecations)                 │
│    • Seedable PRNG (Mulberry32) for reproducible exploration batches        │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Candidate Pairs (Doc A, Doc B)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                       6-Angle Consistency Evaluator                         │
│  1. possible_contradiction: contradictory claims, status/lifecycle mismatch │
│  2. duplication: repeated formulations and near-duplicate paragraphs        │
│  3. semantic_drift: differing definitions of identical concepts/terms       │
│  4. weak_hypothesis: unbacked claims in canonical/source documents          │
│  5. missing_link: high conceptual co-occurrence without cross-references    │
│  6. overgeneralization: universal quantifiers contradicted by qualifiers    │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Candidate Signals (with Citations & Provenance)
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                Governed Append-Only Advisory Review Queue                   │
│                  (.cogentia/sleep_cycle_review_queue.jsonl)                 │
│       INVARIANT: ZERO automatic mutation of source markdown documents       │
│            All outputs remain strictly advisory for human review            │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Checkpoints & Metrics
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                Evaluation Metrics & Resumption Continuations                │
│   • Coverage Progression (pair & document coverage ratios, sampling entropy)│
│   • True Cognitive Gain (signal yield rate, weighted semantic tension)      │
│   • Preemption Checkpoints & Resumable Continuation Packets                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Invariants

1. **Zero Automatic Source Mutation**:
   Under no circumstances does the Corpus Sleep Cycle automatically edit, patch, publish, delete, or reclassify source documents. All findings are structured advisory signals that land exclusively in the governed Review Queue.

2. **Residual Capacity Qualification**:
   Sleep compute executes only when Operium or local telemetry qualifies that residual capacity is available (low CPU load, sufficient RAM, zero active foreground requests) or when explicitly forced by an operator with a designated budget.

3. **Strict Privacy Boundaries**:
   The engine enforces visibility rules (`privacy-views.js`). In public mode or on untrusted nodes, private repositories (such as `registre-mariani`) are completely omitted from sampling and pair analysis to prevent secret exfiltration.

4. **Deterministic Reproducibility & Continuations**:
   Any run can be deterministically reproduced given a seed and budget. If interrupted by timeout or rising foreground demand, the engine saves a checkpoint and emits a `cogentia.continuation.v1` packet allowing seamless resumption without duplicate pair evaluations.

5. **Cognitive Gain vs Raw Coverage Distinction**:
   Evaluation metrics distinguish mere combinatorial coverage (visiting pairs) from real cognitive value (surfacing actionable contradictions, drifts, and missing bridges).

---

## 3. Architecture & Components

The subsequent manual run [47121469540](https://github.com/JeanHuguesRobert/inseme/actions/runs/47121469540) evaluated 500 pairs and returned four distinct duplication candidates in artifact 15730381359. Fracta2 independently verified the ZIP SHA-256 against GitHub metadata. The pure `judgment-proposals.mjs` adapter reused the generic continuation production recipe and produced four identical proposals on replay using test-only work and return references. Eleven combined tests passed. This proves preparation, not persistent COP admission, authority or Judgment execution. One candidate concerns a Platform docs projection whose provenance remains to be established.

### 3.1 Adaptive Pair Sampler (`pair-sampler.js`)

For a corpus with $N$ documents, the pair space contains $N(N-1)/2$ possible combinations. The adaptive sampler uses tournament selection with multi-factor weighting:

$$W(D_A, D_B) = W_{\text{coverage}} \cdot W_{\text{proximity}} \cdot W_{\text{freshness}} \cdot W_{\text{provenance}} \cdot W_{\text{tension}}$$

Where:
- $W_{\text{coverage}} = \frac{1}{1 + 2 \cdot \text{samples}(A, B)} \cdot \frac{1}{1 + \sqrt{\text{samples}(A) \cdot \text{samples}(B)}}$
- $W_{\text{proximity}} = 0.5 + 0.5 \cdot \text{JaccardSimilarity}(D_A, D_B)$
- $W_{\text{freshness}} = \max\left(0.2, \frac{1}{1 + \text{ageDays}_{\min} / 30}\right)$
- $W_{\text{provenance}} = 1.3$ if $\text{repo}(A) \neq \text{repo}(B)$ else $1.0$
- $W_{\text{tension}} = 1.25$ per document with unreviewed status or tension markers (`TODO`, `hypothesis`, `superseded`)

**Projection provenance.** Physical copies are not independent knowledge units when their declared source is byte-identical. COP-Host publishes `packages/cop-host/public-projection-provenance.json` (version 1, brique ID to repository-relative public source directory). Discovery reads this data without executing configuration code. Divergent and declared orphan projections remain visible and generate deterministic review signals, separately from Monte Carlo yield. An incomplete discovery does not establish source absence. Without a manifest, conventional matching sources may be compared, but absence alone does not establish an orphan.

### 3.2 6-Angle Consistency Evaluator (`audit-evaluator.js`)

Each sampled pair $(D_A, D_B)$ is audited across 6 consistency dimensions:

| Angle | Signal Kind | Description |
|---|---|---|
| **1** | `possible_contradiction` | Opposing assertions, conflicting invariant polarities, or lifecycle status mismatches |
| **2** | `duplication` | High n-gram similarity in paragraph text or repeated definitions |
| **3** | `semantic_drift` | Diverging definitions or meanings for the same concept/tag across versions |
| **4** | `weak_hypothesis` | Unbacked speculative assertions in canonical/source documents |
| **5** | `missing_link` | 3+ shared concept tags without cross-reference in `related_documents` |
| **6** | `overgeneralization` | Universal assertions ("always", "never", "all") contradicted by specific exceptions |

### 3.3 Governed Review Queue (`review-queue.js`)

Findings are recorded in `.cogentia/sleep_cycle_review_queue.jsonl`. Each record contains:
- `id`: deterministic SHA-1 signal identifier
- `signal_kind`: one of the 6 kinds
- `severity`: `info` | `warning` | `error`
- `doc_a` & `doc_b`: `{ id, repo, path, title, status, excerpt }`
- `finding`: human-readable explanation of the tension
- `uncertainty` & `confidence`: calibrated confidence score
- `method`: rule/model reference
- `review_status`: `pending_review` (or `accepted` / `rejected` / `quarantined` after operator decision)
- `provenance`: `{ timestamp, run_id, node, capacity_ref }`

The default `sleep-cycle review` is a derived dossier view, not a second
queue. Duplicate observations for the same document pair, method and pinned
versions are grouped; unpinned observations are grouped only within their
original run. Other kinds remain separate. `sleep-cycle review --case <id>
--limit <n> --json` exposes the original pending observations, and
`sleep-cycle list` / `review --raw` retain the raw signal interface. A case
does not carry a decision; review decisions remain per original signal.
The exact historical `test_harness` fixture signature is excluded from
empirical learning counts but its original signal and decision are retained.
Neither a group nor an accepted finding is a validated learning.

### Demand-driven learning validation (2026-12-20)

Observation, judgment, candidate delta, validation and assimilation are
distinct stages. The existing queue retains observations and individual
judgments; CPS tracks an actual proposed reusable change; Git and existing
tests carry its assimilation and evidence. Regression is justified by a
candidate delta; handler substitution is useful when the delta's
transferability is not already established mechanically. A fresh process
replaying a deterministic test is evidence of reproducibility, not a
claim of cross-model cognitive transfer. No inference or autonomous source
mutation is implied by a review case.

First empirical case: `sig_874076d15f43` (see #124 and #242). The historical
detector inferred an overgeneralization from an unrelated counter-condition
matching the word "three". Replay of the original Git-pinned documents
reproduced the signal. Require two distinct substantive whole-token anchors
in a bounded counter-condition before emitting this heuristic candidate.
This is a lexical precision filter, not a semantic adjudication; it can
miss relevant paraphrases. Retain the historical signal, record its
individual judgment, and preserve a regression test with a positive control.
The exact known Inseme build outputs `dist-jhn` and
`dist-fracta-preview` are excluded from local source discovery; fixture
tests isolate their queue and continuation state from production.

### 3.4 Evaluation Metrics (`metrics.js`)

- **Pair Coverage Ratio**: $\frac{\text{unique\_pairs\_sampled}}{\text{total\_possible\_pairs}}$
- **Sampling Entropy**: Normalized Shannon entropy $H / \log_2(N)$ measuring exploration dispersion
- **Signal Yield Rate**: $\frac{\text{signals\_count}}{\text{pairs\_sampled}}$
- **Cognitive Gain Score**: $\left(\sum w_i \cdot \text{confidence}_i\right) \times \sqrt{\text{distinct\_problem\_clusters}}$
- **Marginal Resource Efficiency**: $\frac{\text{Cognitive Gain}}{\text{Elapsed Seconds}}$

---

## 4. Acceptance Criteria Verification

| Criterion | Implementation & Evidence | Status |
|---|---|---|
| **1. Qualification, Budget & Preemption** | `idle-qualification.js` checks CPU/RAM/RPCs; wall-time and pair-count budgets trigger clean preemption. | **PASS** |
| **2. Reproducible Batch & Continuation Resumption** | Seeded PRNG (`createRng`) + `emitSleepCycleContinuation` / checkpoint restoration with zero duplicate re-runs. | **PASS** |
| **3. Traceable Signals with Citations** | Standardized JSON signal records with 2 source citations, line excerpts, uncertainty, and provenance. | **PASS** |
| **4. Strict Review Queue & Zero Mutation** | Append-only storage in `.cogentia/sleep_cycle_review_queue.jsonl`; file mtime verification in tests. | **PASS** |
| **5. Coverage vs Cognitive Gain Metrics** | `evaluateAuditMetrics` reports separate coverage progression, entropy, signal yields, and cognitive gain. | **PASS** |

---

## 5. Usage & CLI Operations

```bash
# Run Monte Carlo Sleep Cycle audit with default bounds (30 pairs, 10s budget)
node scripts/cogentia.js sleep-cycle

# Run on forced mode with custom pair count and seed
node scripts/cogentia.js sleep-cycle --force --max-pairs 50 --seed 42

# Run with machine-readable JSON output
node scripts/cogentia.js sleep-cycle --force --json

# Resume an interrupted / preempted sleep cycle run
node scripts/cogentia.js sleep-cycle --resume cont_sleep_audit_1725055000_1725055010

# Run full test suite
node scripts/test-corpus-sleep-cycle.js
```

## Semantic propagation and reconciliation (#116)

The [Semantic Propagation Rule](../research/semantic_propagation_rule.md) distinguishes immediate routing of material source changes from deferred reconciliation. The Sleep Cycle is the latter: discover missed or unresolved consequences, surface candidates, and use residual capacity to explore less evident semantic relations. It complements, rather than replaces, immediate reactive routing. A changed artifact may reveal new material consequences; an unchanged or merely reobserved artifact need not initiate another propagation. Do not confuse the existing candidate queue with a general propagation engine.

## Deterministic maintenance of living derivatives (#266, 2026-12-28)

The ordinary Sleep Cycle also runs a bounded `book_index_refresh` phase
after the published Git refresh and before the other reviews (#274/#389).
It reads only the configured public Living Book scope, with pinned Git
objects rather than mutable worktrees. It reuses the Living Book Factory
index generator, maintaining one verified generation and the candidate
inbox under `$HOME/.local/state/cogentia/book-indexes`. A 20-second
maximum within the ordinary wall budget, foreground preemption and
dependency-specific refresh failures preserve the previous current
generation. The receipt is included in the cycle's evidence. No
additional timer, inference or automatic semantic promotion.
Targeted local commands: `--book-index-refresh-only`, optionally
`--book-index-check` for a read-only freshness check. See
[the indexing key registry](../research/indexing-key-registry.md).

The ordinary Sleep Cycle now runs one bounded `derived_product_review` phase after the published Git refresh (including a cadenced reuse of already acquired refs), before Monte Carlo sampling. It is the first consumer of the anticipatory-maintenance proposal in [Update Policy Registry](update-policy-registry.md), not a new clock, per-document timer, or restoration of all grouped refreshes.

The Carnets pilot reads the public Ubikia guide and navigation graph at the same pinned published revision, plus the graph at the guide's declared reviewed revision. It uses Ubikia's existing local checker only if its installed bytes match the pinned published script. No execution of a checker downloaded into an audit cache. The phase makes no network calls or lazy fetches, edits no corpus source, and consumes at most six seconds of the remaining cycle budget; it checks residual-capacity eligibility between acquisitions and before any queue write. Missing required objects or an unconverged checker remain partial; a failure on an unrelated repository does not invalidate successfully acquired Ubikia refs. Cache-only workers currently need a different qualified checker delivery route. Embedding-only, interactions-only and explicitly scoped unrelated missions do not run this phase.

A changed registered dependency or incomplete guide coverage produces an advisory `projection_drift` signal with method `reviewed_navigation_dependency_change` in the existing Sleep Cycle review queue. Its identity derives from relevant document fingerprints, graph edges and coverage, not the run timestamp or unrelated commits. Replay does not append another signal. The finding is a need for judgment, not a diagnosis of semantic error or an authorization to change or publish anything. The owning packet is Ubikia #45; the grouped refresh work remains in Cogentia #266. The review handler should decide whether a changed source justifies an editorial revision or a recorded no-op; advance the guide's reviewed graph pin only after that judgment. Older queue observations and decisions remain historical; this increment does not automatically close them.

The typed phase receipt includes counts, pinned source and reviewed revisions and the guide/graph blob identities, without document bodies. It is included in the existing COP sleep-cycle evidence. No separate database, budget, publication permission, or runtime configuration is introduced. This is a reconciliation of **registered observations**, not an external Substack scan; external appearance discovery and reconciliation remain upstream Ubikia duties. A successful scheduled wake and restitution of an actual review candidate still require independent observation; local fixtures and a read-only real-data run do not establish that production has run the new phase.

### Incremental foreground path (#116, 2026-12-28)

After publishing a reconciled Ubikia graph, the current handler can immediately
invoke the same bounded review, without running a full Sleep Cycle:

```sh
node scripts/run-corpus-sleep-cycle.js --derived-review-only --expected-ubikia-revision <published-commit> --budget-ms 6000 --json --no-cop-evidence
```

The expected commit must match the acquired canonical published ref; the
targeted mode does not fetch, change checkouts or consume embedding wake
markers. A mismatch or unavailable object is partial, not a no-op. The
result provides the same candidate identity and, if relevant, its advisory
review payload. This enables the active handler to continue Judgment in the
owning packet (#45), without waiting for the ordinary cycle. The targeted path is read-only by default.

### Owner-local durable admission (next increment, 2026-12-28)

After Ubikia's ledger and navigation graph are reconciled and their commit
published, run the same targeted command with `--admit-derived-review`.
This mode requires the exact published Ubikia revision and uses the same
state root as the ordinary cycle. A candidate is admitted to the existing
advisory queue once; the receipt distinguishes `admitted`,
`already_present` and `not_needed`. It also returns the candidate for the
active handler. This is an explicit step of the existing publication
procedure, not an automatic Git hook or another timer. A deferred or
partial result does not undo the published source or advance the guide's
reviewed frontier; the ordinary cycle can reconcile it later.

On Linux, all writers through SleepCycleReviewQueue now serialize admission
and decisions using flock on the existing append-only queue inode (no second
queue or lock-file lifecycle). Initialization never truncates an existing
file; successful append is synced before returning, and lock ownership ends
with the process/descriptor lifetime. Contention is bounded; derived review
can defer without an append. The queue inode must not be replaced while
writers are active. Other platforms retain the legacy single-writer mode;
foreground concurrent admission is refused there. The owner-local
qualification is not distributed COP admission, nor does the advisory signal
itself confer authority to mutate a product. No automatic dispatch,
Judgment execution or effect settlement is claimed by this increment.
The next slice is the return of Judgment on a real candidate through its
owning Cognitive Packet, with a reviewed frontier and a verified effect or
reasoned no-op.

### Verified Judgment restitution and resource accounting (2026-12-28)

The first Carnets closure is intentionally narrow. After the owning handler
has examined a candidate from the existing review queue, record the
Judgment and its reason in Ubikia #45, publish the reviewed guide through
the ordinary source route, then use:

```sh
node scripts/ops/resolve-derived-review.mjs --signal <candidate-id> --expected-ubikia-revision <published-guide-commit> --outcome applied --reason "<reason>" --reviewer "<handler>"
```

Use `maintained` if no change of guide wording or metadata other than the
reviewed pin is necessary. `applied` requires actual change to the guide
body. The resolver re-reads the immutable candidate guide and graph, checks
the current published graph has not changed, verifies the guide's reviewed
pin and independently re-runs the existing coverage check. It records the
terminal result once in the existing decisions log under the shared lock.
Recovery of the exact prior receipt is read-only even after the tip advances;
a contradictory decision is refused. Generic acceptance cannot substitute
for verified resolution of this signal family. An incomplete effect or newer
graph remains unresolved; use the owning packet/continuation, rather than
advancing the pin or manufacturing a successful decision. The reason remains
the handler's Judgment, not a proof of semantic correctness by the checker.
The CLI is an owner-local restitution step, not a distributed execution
claim or proof that the external packet itself was updated. Older pending
candidates are not automatically superseded in this increment.

The runner now emits `resource_usage` and per-phase `resource_interval`
measurements: monotonic wall time, Node user/system CPU and their sum. When
running inside the named Linux systemd Sleep Cycle service cgroup, it also
samples cgroup v2 `cpu.stat` usage, including child processes, and the mean
percentage of one logical CPU. Otherwise service CPU is unavailable (null),
not inferred from a shared shell cgroup. Phase intervals include orchestration
between phase completions, not only the body of the phase. The final JSON
receipt measures the runner through return; existing COP evidence includes a
snapshot before the evidence publication itself. Systemd's existing
`CPUUsageNSec` remains the independent whole-service measurement, including
startup and descendants. Do not equate time waiting for inference with CPU.
Do not add a CPU budget or change the cadence until observations justify it.
No new timer, metrics database, mandate or systemd configuration.

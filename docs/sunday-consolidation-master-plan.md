---
title: "Sunday Corpus Consolidation Master Plan"
author: "Jean Hugues Noel Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
license: "CC BY-SA 4.0"
date: "2026-09-10"
last_modified_at: "2026-10-24"
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/sunday-consolidation-master-plan.md
status: "stable — active"
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
language: en
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "documentation"
classification_confidence: "medium"
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "6fd4b9a3def33621ee5f93069960e3f0499a4e2c"
  origin_date: "2026-09-10"
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# Sunday Corpus Consolidation Master Plan 📜🧘‍♂️
**Architectural Blueprint for Automated Weekly Corpus De-Entropy & Sprint Wrap-Up**

## Verified implementation boundary (2026-10-24)

The sections below describe the target architecture. They are not evidence
that every phase is implemented, deployed, authorized or currently healthy.
The present weekly runner:

- observes up to 15 Git commit entries per repository, from admitted published refs for the public view and local HEAD for the private view
  over seven days, across all authors; missing/unreadable repositories may be
  skipped;
- scans interaction and continuation records without resolving their judgments;
- emits separate public/private digests, private static projections, a read-only public projection check, a local registry,
  a completion packet and the next weekly packet;
- labels the adapter's fixed index version as a declaration, not a live index
  health check, and does not certify worktree cleanliness or remote freshness;
- skips a repeated week only when both privacy domains, registry, required
  projections and next packet exist and the current completion packet is valid;
  `--force` explicitly regenerates a complete week;
- never fans out public LLM files during consolidation (`--no-fan-out` remains accepted for compatibility);
- never commits, pushes, deploys or synchronizes a remote service itself.

Use `node scripts/cogentia.js consolidate --weekly --no-fan-out` for the
bounded local run. Run `corpus converge` separately when navigation and the
local SQLite index must be regenerated. Temporary folders (`.tmp`, `.local`,
`_tmp`, `_temp`, `_scratch`, `tmp`, `temp`) are excluded from corpus traversal;
copies stored there are recovery material, not source documents.

For an explicit semantic convergence on Fracta2, use the same production registry and data root as the active daemon:

    cd /srv/cogentia/repos/cogentia
    export COGENTIA_REGISTRY=/srv/cogentia/repos/JeanHuguesRobert/.cogentia.json
    export COGENTIA_DATA_DIR=/var/lib/cogentia
    node scripts/cogentia.js corpus converge --dry-run --json
    node scripts/cogentia.js corpus converge --json

A real convergence writes an owner-local receipt in $COGENTIA_DATA_DIR/.cogentia/convergence/ (one JSON file per attempt, mode 0600, no source bodies), starting before writes and recording each applied file, completion/failure, index result, iterations, termination and blocked_count. The fixed point denotes exhaustion of admissible writes; blocked candidates remain a separate unresolved boundary. Dry runs neither write receipts nor update the index. Compare the target bytes with the plan immediately before each write; an unexpected change stops that run. Receipt and local Git changes are not publication evidence.


The weekly public projection check requires the fresh public-origin attestation and a byte-identical published registry. It records output hashes and pending repository pairs in the completion packet and structured result. It never writes public LLM files; the public registry exporter is filtered to admitted repositories. Private projection generation remains local. The weekly run fails closed on invalid published inputs. Normal scoped publication convergence remains separate.

The versioned systemd fragment now invokes that weekly command, rather than
the nonexistent `corpus consolidate` subcommand. Editing the fragment does not
install or activate a timer. The COP wake descriptor remains `authorized: false`.
Live scheduling evidence, activation, ownership and rollback belong to
[Operium](https://github.com/JeanHuguesRobert/operium), under a separately
reviewed execution mandate.

Verification: `node scripts/check-sunday-consolidation.js` covers first run,
complete repeat without writes, missing private outputs/next packet,
malformed completion packet, forced run, unpublished registry rejection, no public fan-out, and public/private separation including unpublished commit subjects.
`node scripts/check-corpus-plan-scope.js` verifies that temporary copies do not
become cross-repository navigation evidence. These checks do not establish
live scheduler availability.

> **Goal**: Automate the weekly Sunday Corpus Consolidation workflow via a single CLI command (`node scripts/cogentia.js consolidate --weekly`) and MCP tool (`cogentia_consolidate_weekly`). This pipeline scans all 10 monorepo repositories, audits index health, triages continuations and interaction traces, and always emits **two privacy domains**:
>
> | Domain | Artifacts | Contents |
> |--------|-----------|----------|
> | **PUBLIC** (publishable) | `research/sprints/weekly_digest_YYYY-WXX.md`, read-only check of published `llms.txt` / `llms-full.txt` | Public repos & commits only; no private repo names as inventory entries; no local Downloads |
> | **PRIVATE** (workspace-only) | `.cogentia/sprints/weekly_digest_full_YYYY-WXX.md`, `.cogentia/projections/llms*.txt` | All repositories, including private ones; high-signal Downloads; never fan-out to public roots |
>
> Private repositories (`visibility: private`) never leak into public digests or public `llms.txt`. Optional Phase 5 synchronizes Fracta VPS **public** views only.

---

## Discoverability review — planned integration

The [public Corpus discovery observer](corpus-portal.md#discoverability-observatory-cps-391) is implemented and deployed. Its weekly consolidation consumer is implemented in scripts/lib/corpus-discovery-weekly.js and called by the existing runner in Phase 4. Both digests receive the same allowlisted public aggregate; the structured result also exposes discovery. It reuses the discovery-report reader, validates category totals and reads the latest persisted public-web snapshot for known portal routes. No parallel tracker, new timer, provider request or publication mandate. The normal Sleep Cycle calls the weekly runner; completed weeks are not forcibly regenerated just for this increment. The first production digest containing the section remains to be verified.

A review covers the previous complete Monday–Sunday UTC week, with an explicit interval, report generation timestamp, source node, schema, available days and gaps. If a day is missing, a source is stale, or observation starts during the week, mark partial coverage. Do not invent zero activity. Aggregate counts within observed days by the existing fixed dimensions; compare with the previous complete, comparable window only. The current v1 observer does not attest continuous coverage, even if all seven dates contain requests; automatic week-on-week comparisons remain disabled. A missing day is not an observed zero. Keep synthetic probes and claimed crawler families separately labelled; do not infer unique visits, authenticated crawler identity, readership or causal referrals. Separate technical HTTP evidence from provider indexation evidence and independently observed cooperation.

The review contract includes the following; the current automated consumer implements the aggregate and the bounded public HTTP snapshot. All other evidence is explicitly unknown or not verified until supplied by its responsible source:
- public entry points and publication convergence (sources versus reachable releases), sitemap health and selected link-resolution failures;
- completed request counts, status families, representations, discovery route and coarse referral classes; no raw requests or per-person histories;
- Search Console or equivalent evidence when actually available, otherwise unknown; no assumption that sitemap submission means indexing;
- independent human/agent discovery and source-retrieval outcomes, contribution evidence when appropriately public, and the proposed next small corrections.

Produce a local, read-only synthesis through the existing weekly pipeline; any public digest must receive only appropriate aggregates and public evidence, never private interaction details. Identify the source report and registry revision when available; review observations before making editorial changes. No automatic judgment, outreach or deployment. CPS [#391](https://github.com/JeanHuguesRobert/cogentia/issues/391) tracks first production consumption and remaining evidence integration; ONA deployment belongs to Operium.

## 🏛️ Architecture Overview

```mermaid
flowchart TD
    A["Sunday Consolidation Trigger<br>(node scripts/cogentia.js consolidate --weekly)"] --> B["Phase 1: Multi-Repo Health & Link Audit"]
    B --> C["Phase 2: Interaction Trace & Continuation Triage"]
    C --> D["Phase 3: Dual Static Projection Emission"]
    D --> E["Phase 4: Weekly Sprint Digest Generation"]
    E --> F["Phase 5: Fracta VPS Public Sync"]

    subgraph Phase 1 ["Phase 1: Multi-Repo Audit"]
        B1["Check Git Status across 10 Repos"]
        B2["Validate FTS & Index Integrity"]
        B3["Audit Markdown Links & Privacy Leaks"]
    end

    subgraph Phase 2 ["Phase 2: Continuation Triage"]
        C1["Scan interaction_packets/*.md"]
        C2["Parse .cogentia/continuations/*.json"]
        C3["Update Status (alive / hibernating / closed)"]
    end

    subgraph Phase 3 ["Phase 3: Dual Static Projections"]
        D1["Build llms.txt (Sitemap & Aliases)"]
        D2["Build llms-full.txt (Full Text RAG)"]
        D3["Emit to all 10 Monorepo Repositories"]
    end

    subgraph Phase 4 ["Phase 4: Digest Generation"]
        E1["Summarize Weekly Commits & Additions"]
        E2["List Closed & Open Issues"]
        E3["Write research/sprints/weekly_digest_YYYY-WXX.md"]
    end

    subgraph Phase 5 ["Phase 5: Fracta VPS Sync"]
        F1["Push Git Commits to GitHub"]
        F2["Sync /srv/views/ on Fracta VPS"]
        F3["Verify Public Endpoint (cogentia.fractavolta.com)"]
    end
```

---

## 📋 5-Phase Implementation Breakdown

### Phase 1: Multi-Repo Health & Link Audit
- **Objective**: Ensure every repository declared by the local monorepo inventory is clean, indexed, and free of broken links or private data leaks.
- **Components**:
  - `gitVerifyCore()` status check.
  - Index status check (`indexStatusCore()`).
  - Privacy and public leakage check (`corpus privacy`).

---

### Phase 2: Interaction Trace & Continuation Triage
- **Objective**: Consolidate loose interaction traces and active continuations into a structured state.
- **Components**:
  - `syncInteractionTracesCore()` scanning `interaction_packets/*.md` (22 trace packets).
  - Triage open continuations into `alive`, `hibernating`, or `resolved`.
  - Package resolved continuations for historical archive.

---

### Phase 3: Dual Static Projection Emission
- **Objective**: Re-generate and distribute fresh sitemaps and RAG projections across the entire monorepo.
- **Components**:
  - `emitStaticProjection(ctx)` emitting:
    - `llms.txt`: Annotated sitemap for 1-hop alias navigation.
    - `llms-full.txt`: Full-text concatenation of canonical specifications.
  - Distribute both files to the root of **all 10 tracked repositories**.

---

### Phase 4: Weekly Sprint Digest Generation (`weekly_digest_YYYY-WXX.md`)
- **Objective**: Produce a clean, structured Markdown executive summary report documenting the week's progress.
- **Output File**: `research/sprints/weekly_digest_YYYY-WXX.md` (e.g. `research/sprints/weekly_digest_2026-W30.md`).
- **Sections**:
  1. **Executive Summary**: Overview of sprint accomplishments.
  2. **Corpus Additions & Updates**: New files, modified specs, commit count per repo.
  3. **GitHub Issue Status**: Closed issues vs. active open issues.
  4. **Active Continuations & Next Sprint Focus**: Carry-over continuations for next week.

---

### Phase 5: Fracta VPS Public Sync & Verification
- **Objective**: Synchronize public deployment on Fracta VPS so the web twin is 100% up to date.
- **Components**:
  - Git push to GitHub (`main` branch).
  - Sync `/srv/views/` and `llms.txt` / `llms-full.txt` on Fracta VPS via SSH.
  - Verify live HTTP health check at `https://cogentia.fractavolta.com/llms.txt`.

---

## 🛠️ CLI & MCP Tool Interface

### CLI Command
```bash
node scripts/cogentia.js consolidate --weekly [--at ISO-8601] [--json] [--push-vps]
```

`--at` replays the digest window ending at an explicit timestamp. It is used
for a deterministic correction of a prior sprint: both the sprint tag and the
seven-day Git history window derive from that timestamp.

### MCP Tool Definition (`cogentia_consolidate_weekly`)
Exposes `cogentia_consolidate_weekly` tool in `scripts/lib/cogentia-mcp-core.js` so AI client agents (Antigravity, Cursor, Claude Desktop) can trigger Sunday Consolidation directly via MCP!

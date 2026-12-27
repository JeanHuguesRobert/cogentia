---
title: Cogentia Index Layer v0.3
document_role: operational
document_kind: guide
visibility: public
lifecycle_state: active
classification_source: cogentia.js
classification_version: '1'
classification_rule: guide
classification_confidence: strong
author: unknown
date: null
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
update_policy: UP-DEFAULT-REVIEWED
---

# Cogentia Index Layer v0.3

Generated automatically by `cogentia.js`.

## Version 0.3 Boundary

Version 0.3 marks the move from a Markdown-only local FTS cache toward an
agent-oriented indexing substrate:

- estimate-first indexing before spending embedding quota;
- broad executable-corpus measurement across Markdown, code, config and text;
- `.cogentia-index.yaml` retrieval policy files;
- explicit non-semantic treatment for logs, secrets, generated outputs,
  binaries, archives and oversized artifacts;
- stable-versus-workspace channel estimates for agent use.

The database schema is still intentionally conservative. Git and Markdown remain
canonical; SQLite remains a local, reconstructible cache.

## Purpose

The Cogentia Index Layer is a local search cache for the Git corpus.

It exists to help humans and agents quickly find relevant Markdown documents and sections without scanning every repository on every query. It does not replace Git, Markdown, `research/index.md`, backlinks, trails, or `research/documents.md`.

Git and Markdown remain canonical. The SQLite database is only a local, reconstructible cache.

## Storage

The default database path is:

```text
.cogentia/index/corpus.sqlite
```

In the current Cogentia checkout this resolves to:

```text
C:\tweesic\cogentia\.cogentia\index\corpus.sqlite
```

The `.cogentia/` directory is ignored by Git. The database is safe to delete. Rebuild it from canonical sources when needed.

For node deployments, set `COGENTIA_DATA_DIR` to keep the cache outside the Git checkout:

```bash
COGENTIA_DATA_DIR=/var/lib/cogentia node scripts/cogentia.js index status
```

With that environment, the database resolves to:

```text
/var/lib/cogentia/.cogentia/index/corpus.sqlite
```

## What Is Indexed

The index stores document metadata and full-text chunks for locally available,
indexable corpus documents. Each chunk carries a `searchable_public` decision;
the daemon and CLI apply that boundary before returning public results.

Document metadata includes:

- repository;
- branch;
- path;
- title;
- role;
- visibility;
- public presence;
- trace level;
- GitHub URL;
- content hash;
- indexed timestamp.

Chunks are built from Markdown headings and include:

- repository;
- path;
- title;
- heading path;
- start line;
- end line;
- text;
- word estimate;
- content hash.

Private, confidential, or secret documents are never exposed by default search.
Since Context Gateway Phase 1, their chunks may exist in the local cache so an
authorized local/full view can retrieve them. They remain excluded from public
queries by `searchable_public`. The cache must therefore stay local and inherit
the filesystem protections of the corpus it indexes.

## CLI

Inspect the index:

```bash
node scripts/cogentia.js index status --json
```

Estimate indexable material before spending embedding quota:

```bash
node scripts/cogentia.js index estimate --profile workspace --dimensions 512,1536 --json
```

Use a broad registry:

```bash
COGENTIA_REGISTRY=/path/to/JeanHuguesRobert/.cogentia.json \
node scripts/cogentia.js index estimate --profile workspace --json
```

### Published Corpus input contract (2026-12-27)

For registries enrolled via `public_corpus_portal`, every ordinary index build or update (CLI, daemon and Corpus convergence) uses the admitted Git objects at the configured canonical `refs/remotes/origin/<branch>` (normally `main`, or `master` for Inox). The existing public-origin attestation, per-file admission, published registry and pinned snapshot are reused. The source bytes, Markdown role evidence, ignore policy, sizes and link inventory come from those objects, not from HEAD, a checkout or untracked issue packets. `--reconcile` no longer requires clean documentary worktrees for this public Corpus. No fallback to worktree bytes if the published snapshot is unavailable; recheck source pins before committing the index transaction. Standalone registries without portal enrollment retain their local index contract.

The index status reports `source_scope: published_git`, a source-observation hash and admitted repository count. The incremental writer retains embeddings for unchanged chunk identities; private, withdrawn and superseded source chunks leave the public index. Public-local exploratory material also derives from the admitted snapshot; working-selection exploration and worktree role-debt review remain separate. Local issue synchronization is not an input to this public index. Source-pinned accepted role decisions remain applicable only when the exact published digest matches. The index is not a deployment/feature-flag inventory; publication and runtime activation are independent.

Rebuild the index from Git and Markdown:

```bash
node scripts/cogentia.js index rebuild --json
```

Refresh the index:

```bash
node scripts/cogentia.js index update --json
```

Search:

```bash
node scripts/cogentia.js index search "autonomie de capacité" --json
```

Limit search to one repository:

```bash
node scripts/cogentia.js index search "autonomie de capacité" --repo barons-Mariani --limit 10 --json
```

In v0.3, `update` still performs the same deterministic refresh as `rebuild`.
This keeps the first durable cache simple and correct. Later versions may add
incremental stable, branch, and workspace channels.

## Index Policy

Cogentia uses an optional `.cogentia-index.yaml` file to decide what is worth
retrieval indexing. This is not a `.gitignore` replacement:

- `.gitignore` controls Git tracking;
- `.cogentiaignore` controls corpus navigation/publication inventory;
- `.cogentia-index.yaml` controls retrieval/index treatment.

Direct reference reading has a separate, deliberately narrow opt-in.
A repository-local `public_direct_read` list names exact Markdown paths
(no glob expansion) that may be read through `/api/context/doc` and
`/api/context/lines` despite a corpus ignore pattern. The repository and
document must be public, with full public presence and explicit
`visibility: public` in the document. Private, hidden, explicitly
unpublished, aliased and scope-excluded documents are not admitted by
this exception. The list does not alter search indexing, navigation,
publication inventory or access to other ignored documents. Registry-level
and estimator override lists cannot expand this direct-read permission.
The public Reviewer prompt contract is listed in Cogentia.

### Immutable review reads (2026-12-09, #368)

The same `cogentia_get_lines` and `cogentia_docs_snippet` tools accept an
optional `revision` parameter: a full Git commit ID, not a branch or tag.
The MCP adapter also accepts `repo:path@full-commit` (or the returned
version-qualified source_id) in the existing ref field, with start/end
still explicit. This works even with older cached tool schemas. Conflicting
revision specifications are rejected. Each call is limited to 200 lines.
The reader returns a bounded interval from a regular Git blob, verifies
its object digest, and emits `source_kind: published_git_blob`, `revision`,
`blob_id`, the SHA-256 of the entire file's original bytes, a line count,
a commit-qualified source_id and an immutable GitHub link. No checkout,
remote fetch, or write occurs. Admission requires ancestry of the locally
observed canonical origin branch, not merely an object present locally.
The API does not assert a fresh remote visibility check at each read.
Markdown must satisfy both current and historical visibility constraints;
private, hidden and scope-excluded documents stay unavailable. Non-Markdown
source paths must be explicitly named in the current repository-local
`public_direct_read` list, and cannot be ignored or symlinked at the
requested revision. The initial code paths are the two OAuth verifier and
identity modules. This does not open arbitrary code or private history.
The historical blobs on the listed public source paths are intentionally
admitted from the observed published branch. A full revision request
never falls back to mutable working-tree text, including when a new MCP
adapter meets an old daemon. Without a revision, the existing Markdown
reader remains compatible and explicitly labels the working-tree source
and its content hash, without attributing it to a Git commit. A pinned
source_id is not an index search result ID.

The estimator loads policy files in this order:

1. beside the active registry file;
2. inside each repository root;
3. the explicit `--index-policy <path>` override.

Supported YAML-style sections are intentionally small:

```yaml
exclude:
  - node_modules/**
  - .cogentia/**
  - "*.pdf"

archive:
  - "*v1-history*"
  - "**/legacy/**"
  - "*.bak"

tool_only:
  - "*.log"
  - logs/**

fts_only:
  - "*.csv"
  - "*.jsonl"

semantic:
  - README.md
  - docs/**/*.md
  - research/**/*.md
  - scripts/**/*.js

metadata_only:
  frontmatter_fields:
    - last_modified_at
    - generated_at
```

`exclude` means no retrieval index by default. `archive` means historical or
legacy material that remains useful for archaeology but is not part of the
default active semantic corpus. `tool_only` means the material should be queried
by a specialized tool rather than embedded. `fts_only` means plain text search
may be useful, but semantic embedding is not the first choice. `semantic` marks
text-like material as worth embedding when the active profile allows it.

Use `index estimate --include-archive` to measure archive material explicitly.

Secret-looking files remain excluded even if a policy tries to mark them
semantic. The policy is for tuning useful retrieval, not for widening security
boundaries.

## Embedding Cache Cleanup

Embedding cache rows are reconstructible. When an experimental embedding profile
is retired, inspect matching rows first:

```bash
node scripts/cogentia.js embeddings prune --dimensions 1024
```

Then delete only after reviewing the dry-run:

```bash
node scripts/cogentia.js embeddings prune --dimensions 1024 --apply
```

For the native OpenAI `text-embedding-3-small` stable profile, the current
target is 1536 dimensions. Use `--not-dimensions 1536` to inspect rows that do
not match the current stable dimensionality.

`embeddings index` emits semantic embedding continuations from the SQLite chunk
cache, but it does not treat every public FTS chunk as semantic material. By
default it skips generated/index, operational, template, example, alias and
archive roles, and skips chunks over 30000 characters. Use `--include-generated`
or `--max-chars <n>` only for deliberate exceptional passes.

The nearest-neighbor search table is an optional derived cache:

```bash
node scripts/cogentia.js embeddings vec-status --json
node scripts/cogentia.js embeddings vec-rebuild --dimensions 1536
```

`sqlite-vec` tables are rebuilt from stored embeddings and tagged with the
current `index_hash`. They are acceleration only: if the extension is absent,
the vector cache is missing, or the hash is stale, semantic retrieval uses the
existing JavaScript vector scan. No provider call is made by the vector layer.
`index status`, `index rebuild`, and `index update` report `vector_cache`
metadata so operators can see when the derived cache needs a rebuild. They do
not auto-rebuild the vector table.

## Daemon Routes

Start the daemon:

```bash
node scripts/cogentia.js daemon --port 8790
```

For a node such as `fracta`, keep the daemon local and place the cache under `/var/lib/cogentia`:

```bash
COGENTIA_REGISTRY=/srv/cogentia/repos/JeanHuguesRobert/.cogentia.json \
COGENTIA_DATA_DIR=/var/lib/cogentia \
node scripts/cogentia.js daemon --host 127.0.0.1 --port 8790
```

Routes:

```text
GET  /api/index/status
POST /api/index/rebuild
POST /api/index/update
GET  /api/index/search?q=autonomie%20de%20capacité&repo=all&limit=25
```

Public HTTP view sanitizes status output and blocks state-changing index routes. Use `view=full` only for local/admin calls behind a trusted boundary.

The daemon returns compact JSON. It does not expose raw SQL.

## Continuations

The indexer is deterministic. It does not call an AI provider and does not make hidden semantic judgments.

If an explicit metadata or governance boundary prevents deterministic indexing,
the tool emits a Cogentia continuation instead of guessing. The ordinary public-serving index retains its role boundary. Local discovery
is a separate projection, not a judgment: a document with unknown role and weak
confidence can be found through the CLI without being admitted to public serving.

The registry field `index_exploration` selects `selected-resources` (the default,
validated Living Book working resource selections) or `public-local` (all
eligible public documents of public repositories). Both respect effective
visibility, ignore rules and the indexing policy. The broader scope rejects
malformed/conflicting visibility metadata and non-local or oversized sources.

The `exploratory_fts` table in the same reconstructible SQLite cache is refreshed
with the ordinary index transaction. Its receipt is separate from the ordinary
index hash. It has no rows in ordinary chunks, embedding selection or Supabase
serving; no public daemon or MCP search route is added. Every result is labeled
unqualified and rechecked against current source and policy/selection evidence.

```bash
node scripts/cogentia.js index explore "query" --json
node scripts/cogentia.js index qualify repo/path.md --json
```

The second command explicitly requests a source-pinned, non-blocking role
judgment via the existing continuation/re-entry contract. No model is called by
discovery. Historical blocking requests can be retired by the governed
reconciliation after verifying the actual projection; claims, COP events and
return contracts remain protected. Role and sovereignty are not changed by
local discovery. Public-serving admissibility remains a separate decision.

Continuation kinds reserved for index work include:

- `index.document_role_judgment`
- `index.visibility_judgment`
- `index.public_exposure_review`
- `index.chunking_policy_judgment`
- `index.source_or_derived_judgment`

Use the existing continuation commands:

```bash
node scripts/cogentia.js continuation list --json
node scripts/cogentia.js continuation inspect <id> --json
node scripts/cogentia.js continuation resolve <id> result.json
```

## Agent Invocation

Agents should use the CLI first:

```bash
node scripts/cogentia.js agent start --json
node scripts/cogentia.js index status --json
node scripts/cogentia.js index update --json
node scripts/cogentia.js index search "query" --json
```

Agents may use the daemon second:

```text
GET /api/index/status
GET /api/index/search?q=query
```

Agents must not query the SQLite database directly. The database schema is an implementation detail of a cache, not a public authority layer.

## Failure Modes

If SQLite or FTS5 is unavailable, the CLI returns a JSON error such as:

```json
{
  "ok": false,
  "code": "sqlite_unavailable",
  "error": "..."
}
```

Delete the cache and rebuild whenever in doubt:

```bash
node scripts/cogentia.js index rebuild --json
```

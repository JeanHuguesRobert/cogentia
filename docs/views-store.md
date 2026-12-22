---
title: "Views Store"
author: unknown
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: null
license: CC BY-SA 4.0
language: en
document_role: source
document_kind: reference
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
status: working-paper
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/views-store.md
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
generated_by: human+agent
last_modified_at: '2026-12-22'
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# Views Store

## Availability — restored 2026-12-22

The original Views Store on `fracta:3423` was omitted during the 2026-11-10 public-IP migration, leaving `/api/views` at HTTP 404. The Principal applied the Operium restoration on Fracta2 on 2026-12-22. The systemd service is enabled and running; independent HTTPS probes returned 200 for `/api/health`, `/api/views`, `/views`, the three installed views and `/guide/`. The Cogentia MCP snapshot confirmed `store.ok: true`.

The initial restored public inventory contains `corpus-state.md`, `corpus-state.json` and `current-issues-list.md`. The latter was regenerated from public GitHub Issues and reconciled with the registry. The detailed continuation exports are operator-private. The public continuation URL is reserved for an aggregate inventory (liveness counts only); it must not contain individual IDs, titles, questions or references. Do not copy stale or unreviewed projections into the public store.

The Guide remains the root landing page. Use `/views` for the Views Store. The separate La Nasa observer remains an operational projection, not a replacement for the generated Views Store.

The local publisher replaces the historical SSH path. The remaining API descriptions describe the service contract, not a guarantee that every historical artifact is installed.

Public HTTP surface for **generated Cogentia views** (issues, continuations, indexes, concepts, env samples, package manifests, …).

| | |
|--|--|
| **UI** | https://cogentia.fractavolta.com/views |
| **API** | https://cogentia.fractavolta.com/api/views |
| **Docs (live)** | https://cogentia.fractavolta.com/docs |
| **Health** | https://cogentia.fractavolta.com/api/health |
| **Host** | `fracta2` · systemd `views-store` · loopback port `3423` behind Caddy |
| **Storage** | Flat directory `/srv/views` (not a Git tree of views) |
| **Server code** | `cogentia/deploy/views-server/views-server.js` in the canonical checkout |
| **Publisher** | `cogentia.js publish list` / `publish push` |
| **Cross-refs** | Each view links **View** ↔ **GitHub source** ↔ optional **site** (`cross_refs` in API + frontmatter) |

Design in the open: files are **public unless** frontmatter sets `visibility: private|confidential|secret` or `public: false` / `published: false`.

---

## UX model (not a folder tree)

The browser is **Gmail-style tags**, not hierarchical directories.

| Concept | Behaviour |
|---------|-----------|
| **Tags** | Multi-label: `kind:…`, `repo:…`, `type:…`. **OR within** a dimension, **AND across** dimensions (empty = any). |
| **Soft hierarchy** | Many names are `repo-kind.ext` (e.g. `cogentia-index.md`). Sorting by **name** clusters by repo prefix. |
| **Default order** | **Attention**: importance (kind) then urgency (recent modified). |
| **Other sorts** | `modified` (urgency only), `produced`, `name` (A→Z hierarchy), `kind`, `ext`/`type`, `size`. |
| **List ordering** | Sidebar: kinds by importance, repos alphabetical, types md/json/txt… Document tables: click to sort; initial A→Z. Importance ≠ urgency. |
| **Flat store** | Disk remains one directory; tags are **derived**, not paths. |

### Tag derivation from filenames

| Pattern | Kind tag | Repo tag |
|---------|----------|----------|
| `{repo}-index.md` | `kind:index` | `repo:{repo}` |
| `{repo}-concepts.md` | `kind:concepts` | `repo:{repo}` |
| `{repo}-package.json` | `kind:package` | `repo:{repo}` |
| `{repo}-env.txt` | `kind:env` | `repo:{repo}` |
| `{repo}-cogentia.json` | `kind:cogentia` | `repo:{repo}` |
| `current-issues*.md` | `kind:issues` | _(none — global)_ |
| `continuations*.md` | `kind:continuations` | _(none — global)_ |

Every file also gets `type:{ext}` (e.g. `type:md`).

### Date fields

| Field | Source | Role |
|-------|--------|------|
| `modified` | filesystem `mtime` | When the published file last landed on the store |
| `produced` | frontmatter `generated_at`, `last_modified_at`, `produced_at`, `updated_at`, or `date`; else falls back to `modified` | Content / generation time |

---

## HTTP API

Base URL (public): `https://cogentia.fractavolta.com`

All JSON responses use `Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store`.

All public Views Store representations accept `HEAD` as the no-body equivalent
of `GET`; other methods return `405 Method Not Allowed`.

### `GET /api/health`

```json
{ "ok": true, "views_dir": "/srv/views" }
```

### `GET /api/docs`

Machine-readable copy of this contract (same shape the server embeds). Also human HTML at `GET /docs`.

### `GET /api/views`

List public views, with the **same filters and sort as the UI**.

#### Query parameters

| Param | Default | Description |
|-------|---------|-------------|
| `tag` or `tags` | _(empty)_ | Comma-separated tag ids. **OR within** kind/repo/type, **AND across** dimensions. Examples: `type:md,type:json`; `kind:index,repo:cogentia` |
| `q` | _(empty)_ | Case-insensitive search over name, title, repo, kind, tag labels/ids |
| `sort` | `attention` | `attention` (importance then urgency), `modified`, `produced`, `name`, `kind`, `ext`/`type`, `size` |
| `dir` | `desc` | `asc` or `desc`. Default pairs with `attention` / recency axes |

#### Response

```json
{
  "views": [ /* ViewObject[] — filtered and sorted */ ],
  "count": 1,
  "total": 41,
  "tags": {
    "kind": { "index": 18, "concepts": 7 },
    "repo": { "cogentia": 3, "inseme": 4 },
    "type": { "md": 29, "json": 8, "txt": 4 }
  },
  "query": {
    "q": "",
    "tag": ["kind:index", "repo:cogentia"],
    "sort": "produced",
    "dir": "desc"
  }
}
```

`tags` catalogues counts over the **full public inventory** (not only the filtered page), so clients can build a Gmail-style sidebar.

#### ViewObject

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Basename in `/srv/views` |
| `title` | string | Frontmatter `title` when present, else `name` |
| `size` | number | Bytes |
| `modified` | string (ISO-8601) | File mtime |
| `produced` | string (ISO-8601) | Content/generation time (see above) |
| `ext` | string | Extension without dot (`md`, `json`, `txt`, …) |
| `repo` | string \| null | Soft repo prefix, or null for global views |
| `kind` | string | Derived kind id |
| `kind_label` | string | Display label for kind |
| `tags` | `{ type, id, label }[]` | Full tag objects |
| `tag_ids` | string[] | e.g. `["kind:index","repo:cogentia","type:md"]` |
| `url` | string | Path to open the view, e.g. `/views/cogentia-index.md` |
| `cross_refs` | object | See below — View / GitHub / site join |
| `visible` | boolean | Always `true` in this list (non-public files are omitted) |
| `visibility_reason` | string | Why it is considered public |

#### `cross_refs`

Same cognitive object across surfaces (different heat / binding):

| Field | Description |
|-------|-------------|
| `view_id` | Stable id (usually filename stem or publish id) |
| `view_url` | Absolute Views Store URL |
| `relation` | `derived_mirror` \| `operational_export` \| `config_sample` |
| `kind` | Tag kind (`index`, `continuations`, …) |
| `repo` | Soft repo name, or null for global views |
| `github` | `{ full_name, path, url }` for tracked source when applicable |
| `site` | `{ url, label }` for FractaVolta / GH Pages / product site when known |

Filled at **publish** time into markdown frontmatter; the server also **derives** fallbacks from the filename so non-md views still get links.

#### Examples

```bash
# Default: all public views, newest modified first
curl -sS 'https://cogentia.fractavolta.com/api/views'

# Continuations only
curl -sS 'https://cogentia.fractavolta.com/api/views?tag=kind:continuations'

# Corpus state (SQLite + embeddings + optional Supabase inventory — metadata only)
curl -sS 'https://cogentia.fractavolta.com/api/views?tag=kind:corpus-state'
curl -sS 'https://cogentia.fractavolta.com/views/corpus-state.json?raw'

# Cogentia index, by production date
curl -sS 'https://cogentia.fractavolta.com/api/views?tag=kind:index,repo:cogentia&sort=produced'

# Soft hierarchy: name ascending
curl -sS 'https://cogentia.fractavolta.com/api/views?sort=name&dir=asc'

# Search
curl -sS 'https://cogentia.fractavolta.com/api/views?q=env'
```

#### Kind tags (non-exhaustive)

`issues` · `work` · `continuations` · `corpus-state` · `index` · `concepts` · `env` · `package` · `config` · `other`

#### `corpus-state.json` (machine summary)

Published next to the markdown report. Shape is a **state document**, not a dump:

| Top-level field | Meaning |
|-----------------|--------|
| `local_sqlite` | Index built?, counts, index_hash, FTS/sqlite-vec, chunks_by_repo |
| `local_embeddings` | Row counts, model/dims, coverage_pct, embeddings_by_repo |
| `remote_supabase` | configured?, row counts, hash sample (if credentials on exporter host) |
| `signals` | `{ level, code, message }[]` health lines |
| `cross_refs` | Where bulk data actually lives |

No embedding vectors and no chunk text bodies are included.

### `GET /views/{filename}`

Serve one published file.

| Mode | How | Result |
|------|-----|--------|
| **HTML** (default) | no query | Rendered markdown, pretty JSON, or monospace text + tag links |
| **Raw** | `?raw` | Original bytes with type-appropriate `Content-Type` |
| **Download** | `?download` | Attachment disposition |

Path traversal is rejected (basename only). Non-public frontmatter → **403**. Missing file → **404**.

Supported extensions in the inventory: `.md`, `.json`, `.txt`, `.yaml`, `.yml`, `.csv`.

### `GET /` · `GET /views`

HTML tag browser (same query params as `/api/views` for shareable UI state: `q`, `sort`, `dir`, `tag`).

### `GET /docs`

Human-readable HTML documentation (this contract, summarized).

---

## Publishing views

The current restoration used the canonical generators and an explicit, reviewed public staging set. See [Operium restoration procedure](https://github.com/JeanHuguesRobert/operium/blob/main/scripts/ops/restore-views-store.sh).

On the Views Store host, with the daemon registry and data directory:

```bash
export COGENTIA_REGISTRY=/srv/cogentia/repos/JeanHuguesRobert/.cogentia.json
export COGENTIA_DATA_DIR=/var/lib/cogentia
node scripts/cogentia.js publish push all --dry-run
node scripts/cogentia.js publish push all
```

`all` regenerates the four qualified core views (corpus-state Markdown and JSON, public Issues, aggregate continuation inventory) before publishing. The destination is local `/srv/views`; the process requires write access to this dedicated public directory. Each file is replaced atomically. An incomplete Issues export stops the batch before publication. The dashboard's own `dashboard refresh` path publishes its three public artifacts locally. `publish list` retains discovery of historical views but distinguishes the ones not yet qualified for the restored publisher. No old remote destination is used. Detailed continuation exports default to a private directory and carry `visibility: private`.

Related generators:

- `dashboard refresh` → `fix-bugs-first-dashboard.html` (human view), `.md` and `.json` (read-only work projection; Operium backlog and native GitHub links remain authoritative). By default, the command reads current public issues and Operium `main`, writes only changed files, and publishes changed views to the local Views Store. It records per-view artifact fingerprints in the ignored `.cogentia/cache/` directory of the registry checkout so an unchanged refresh skips transfers. Use `--dry-run` to preview files and publication, `--local-only` to regenerate without publishing, or `--force-publish` to republish all three artifacts.
- `issues export` → `current-issues-list.md` / `current-issues.md` (open issues focus)
- `continuation export` → private `continuations-list.md` / `continuations.md` (**alive** focus by default); public aggregate is generated separately by `publish push continuations-list`
- `corpus-state export` → `corpus-state.md` / `corpus-state.json` (**metadata only**: local SQLite index + embeddings coverage + optional Supabase inventory — no vectors/bodies)
- Per-repo index / concepts / package / env views as configured in `publish list`

### Corpus state views (caches without dumps)

Local `.cogentia/index/corpus.sqlite` and Supabase `retrieval_chunks` are **large caches / serving layers**. The Views Store does **not** host their full contents. Instead `corpus-state` publishes:

- index built?, document/chunk/edge counts, index hash, FTS/sqlite-vec health
- local embedding row counts, models, per-repo breakdown, coverage % of chunks
- optional Supabase row counts / hash alignment when credentials exist
- explicit **health signals** for ops and agents

Regenerate using `node scripts/cogentia.js corpus-state export` with the daemon registry and data directory. Review the public projection before installation.

Historical transfer used `scp` + remote move to `fracta`; it is retired.

---

## Operations (Fracta2)

The live unit and scoped Caddy route are owned by Operium. See its [systemd profile](https://github.com/JeanHuguesRobert/operium/blob/main/profiles/systemd/views-store.service) and [edge template](https://github.com/JeanHuguesRobert/operium/blob/main/templates/fracta2-public-edge/cogentia.caddy). The service runs as `ubuntu`, reads only `/srv/views`, and binds to loopback.

```bash
systemctl status views-store
curl -fsS https://cogentia.fractavolta.com/api/views
```

See also:

- [operium/decisions/views-store-caddy-service.md](../../operium/decisions/views-store-caddy-service.md) — infrastructure decision
- [operium/decisions/views-store-env-consumption.md](../../operium/decisions/views-store-env-consumption.md) — redacted env views for Operium
- [cogentia/deploy/views-server/README.md](../deploy/views-server/README.md) — runbook next to the code

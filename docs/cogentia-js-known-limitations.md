---
title: "cogentia.js — Known Mechanical Limitations"
author: "Jean Hugues Noël Robert"
date: "2026-08-09"
status: "working-paper"
document_role: "operational"
document_kind: "known-issues"
visibility: "public"
lifecycle_state: "working"
update_policy: "UP-DEFAULT-REVIEWED"
provenance:
  origin_type: "conversation"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "main"
  origin_date: "2026-08-09"
  derived_from: []
review:
  status: "unreviewed"
  reviewed_by: []
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# cogentia.js — Known Mechanical Limitations

Not doctrine bugs, mechanical limits of the current `commit propose` / `apply` DHITL stale-guard.
Git remains the safety valve for cases below; use it directly rather than fighting the tool.

## `commit propose` cannot handle deletions

`cogentia.js commit propose <repo> --all` computes each staged file's SHA-1 for the stale-guard
by reading it from disk. A `git rm`'d file no longer exists on disk, so `propose` fails with
`❌ File not found: <path>` before producing a ref.

**Workaround:** when a changeset includes a deletion alongside modifications, skip
`commit propose` for it — commit directly: `git add <modified files> && git commit && git push`.
If the deletion is isolated, modifications can go through `cogentia.js` separately and the
deletion through a direct commit.

## Historical continuation audit churn — corrected 2026-12-22

The old continuation terminal writer appended into the tracked registry
.cogentia/audit.jsonl. That created Git WIP and could mix private subjects with
public repository history. New terminal events use the owner-local SQLite
store's adjacent .audit.jsonl file. The legacy trace remains a deduplication
input, not an output. Do not publish an unreviewed legacy delta. Archive exact
events in the authorized private register before reconciling its old worktree
copy. Public projection and private trace custody remain separate.

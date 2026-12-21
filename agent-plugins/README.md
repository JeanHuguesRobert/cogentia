---
title: Agent Plugins source projections
author: unknown
affiliation: unknown
date: 2026-12-21
last_modified_at: 2026-12-21
status: working-paper
license: CC BY-SA 4.0
language: en
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/agent-plugins/README.md
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# Agent Plugins source projections

Owner packet: [Cogentia #325](https://github.com/JeanHuguesRobert/cogentia/issues/325). These JSON declarations and the canonical `skills/` packages are the source, not a second registry of MCP capabilities. No ZIP, OAuth token, client secret, or private app binding belongs in Git.

From the canonical checkout:

```sh
node scripts/cogentia.js plugin inspect cogentia-qualification --json
node scripts/cogentia.js plugin build cogentia-qualification --out /tmp/qualification.zip
node scripts/cogentia.js plugin validate cogentia-qualification --archive /tmp/qualification.zip
node scripts/cogentia.js plugin diff cogentia-qualification --against /tmp/plugin-readback.json
```

The `openai` profile (default) includes the OpenAI OAuth extension and aligned Codex compatibility files. `--profile portable` generates the base Agent Plugins 1.0.0 manifest and MCP configuration without provider-specific MCP extensions. The base MCP schema does not accept those extensions; the OpenAI submission contract explicitly does. The portable client must implement its own authentication via resource discovery. Neither profile embeds a static tool catalogue. Source: https://developers.openai.com/plugins/deploy/submission and https://agent-plugins.org/schemas/1.0.0/mcp.schema.json.

ZIP entries are sorted and stored with a fixed timestamp and no compression for byte reproducibility. The receipt contains source and file hashes, the archive SHA-256, version, profile and qualification status. A build requires an explicit output file and refuses to overwrite an existing one. `validate --archive` requires exact bytes. `diff` accepts the Plugin Creator JSON readback `{"contents":{"plugin.json":"...", "mcp.json":"..."}}`; include all files, compare semantically for JSON, and report hashes/status rather than contents. A difference may be host normalization (for example empty headers), not necessarily a functional drift. Retrieve current release identity before a guarded update; verify the new release by readback. The CLI has no provider publishing authority or hidden remote effect.

The qualification package is deliberately read-only. Version 0.4.0 adds the canonical `cogentia-mcp` bootstrap and `qualifier-cogentia` skills. Current OAuth endpoints are those of the live Supabase issuer, which does not advertise CIMD. This is a package qualification candidate, not proof of working OAuth. Replace the source configuration only after the new provider is deployed and verified under acorsica.org#1 and Cogentia#368. The original plugins backed by separately managed `.app.json` bindings remain independent until real parity is established. No private application bindings are repackaged here.

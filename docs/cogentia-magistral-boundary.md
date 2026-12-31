---
document_role: "operational"
document_kind: "documentation"
lifecycle_state: "active"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "documentation"
classification_confidence: "medium"
title: Cogentia and Magistral Boundary
created: 2026-06-28T00:00:00.000Z
last_modified_at: 2026-12-31T00:00:00.000Z
role: operational
visibility: public
public_presence: full
trace_level: standard
author: unknown
affiliation: unknown
license: unknown
language: en
status: working-paper — active operational documentation
date: "2026-06-28"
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

# Cogentia and Magistral Boundary

Cogentia and Magistral cooperate through explicit capability contracts, not by sharing private process internals or SQLite tables. The small HTTP router contract below is one implementation slice. The canonical [Magistral capability-resolution boundary](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/CAPABILITY_RESOLUTION.md) and [Judgment and Compute Fabrics](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/README.md) describe the broader contract. Distinguish the resident service, in-process library bindings, and deferred/agent surfaces; use [Operium's scoped routing evidence](https://github.com/JeanHuguesRobert/operium/blob/main/docs/magistral-coding-agent-routing.md) for deployment state.

Short form:

```text
Cogentia owns the corpus, cognitive memory, mandates and CPS decisions.
Magistral resolves and presents substitutable work capabilities (Judgment, Compute, byte custody).
The boundaries are explicit, minimal contracts; standards are optional facades.
```

## Responsibilities

Cogentia is responsible for:

- tracked repository registry and visibility policy;
- Markdown corpus inventory;
- SQLite corpus index, FTS and chunk metadata;
- corpus embedding provenance and searchable chunk vectors;
- public context search, context packs, source ids and line citations;
- MCP and conversational corpus-facing tools.

Magistral is responsible for:

- model/provider routing;
- capability discovery, selection and invocation binding;
- OpenAI-compatible chat completions;
- OpenAI-compatible embeddings;
- ACP client and provider surfaces for explicitly exposed rich-agent sessions;
- provider failover, local fallback and degraded modes;
- provider health, metrics and traffic logs;
- optional local operational cache;
- provider-neutral custody of immutable, content-addressed bytes, without
  deciding what an agent should remember, forget, infer, or materialize.

The two components may run in separate processes or share a process through explicit library contracts. Keep ownership of their state and authority distinct.

## Discovery and qualification (2026-12-31)

Use the existing [Magistral capability catalog](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/CAPABILITY_RESOLUTION.md) for capability resolution; its offers, ExecutionBindings and receipts are distinct from a process's `/service-info` and Cogentia's MCP/CLI catalog. A local library port or manual external agent can be useful without being advertised by the resident router. Do not infer universal absence or authority from one inventory.

On 31 December the active Fracta2 Magistral instance still declared local Codex ACP and OpenAI embeddings only. The historical traffic journal records actual Codex ACP use through that day and Super ACP only during 26–27 September; the latter is an experimental server, not a current resident capability ([#112 checkpoint](https://github.com/JeanHuguesRobert/inseme/issues/112), receipt `e2d4926d4fa9ef9c2984`). The Principal returned to documentary FBF rather than pursuing speculative server protocol parity.

Cloudflare native Judgment has separately measured in-process evidence ([#197](https://github.com/JeanHuguesRobert/inseme/issues/197#issuecomment-8163009686)); the resident composition and public synthesis qualification remain distinct. The latest Guide comparisons and permanent BYOAI decision are in [#330](https://github.com/JeanHuguesRobert/cogentia/issues/330#issuecomment-8192066251) and [#337](https://github.com/JeanHuguesRobert/cogentia/issues/337#issuecomment-8204472186). Documentary restitution is a candidate ordinary service path, not necessarily a failure; the Guide's best available service and the personal-agent prompt complement each other. No production V3 qualification is inferred.

## Native Cloudflare inference: resident boundary versus library reuse (2026-12-28)

The Principal asks that restoration of the Guides via Cloudflare respect the
Magistral boundary. The desired ordinary service path remains:

```text
Guide / Cogentia: public evidence, service identity, COP admission
  -> Magistral resident service: resolve permitted inference provider
  -> Cloudflare native transport: exact admitted effect
  -> measured provider usage and durable COP settlement
  -> Guide: answer validation and restitution
```

A reviewed provider adapter imported into a Cogentia process is useful for
local qualification, but not proof that the resident Magistral service
selected or executed that inference. Distinguish the three observed paths:
the public Judgment recipe creates a strict Magistral router in the MCP
process; the supervised native Worker resolves the Magistral capability offer
then invokes the native transport directly; governed public embeddings use
the existing Cogentia-side native provider gate. They share the Cloudflare
native COP pool, but do not share the resident router's traffic and health
observations. The deployed resident map did not include the native chat node
on 28 December; its generic invocation function was not wired to the
governed native chat adapter.

Inseme commit `d71b554f` closes the accidental generic HTTP route for native
Cloudflare chat in the reference pilot. An explicitly requested native chat
without a trusted service binding is refused, not substituted with a paid
model. This guard is not a new inference capability. Connect the existing
native Judgment port to an independently admitted service operation before
advertising availability. Keep the existing provider selection, native
pool, exact request admission, settlement and receipt mechanisms; do not
substitute a bearer token, a map entry or a client-asserted mandate for
admission. Preserve the service boundary: do not hand the Guide provider
credentials or an unrestricted John store, or use John's mandate as a public
visitor service mandate. The existing public Guide semantic mandate only
admits query embeddings; public synthesis needs explicit service authority
and bounded funding. No grant or new provider route is issued by this note.

Qualify one resident inference end-to-end before migrating other consumers.
Evidence must distinguish the resident process/loaded revision, chosen
provider and model, causal admission and settled native receipt, and usable
answer. A measured provider success is not a successful Judgment; a health
response or map entry is not an observed inference. Preserve the existing
governed local consumers until their replacement route is qualified.
Follow #195/#337 and Operium #87; reuse the current service composition, not
another autonomous router or quota ledger.

## Object Memory Contract (experimental v0, 16 November 2026)

The first code increment is published in Inseme at
[Magistral Object Memory v0](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/docs/object-memory-v0.md)
(commit fd0d7da). It is a small local Node.js library and CLI, NOT a new
network service or an S3 server.

- Object identity is the existing COP SHA-256 content reference, decoupled
  from the physical storage location.
- Providers only expose byte custody: immutable put and verified get.
  A put can require N verified physical copies, with explicit warnings
  that distinct directories are not independent failure domains.
- v0 rejects paid or unknown-billing providers with mandatory zero
  monetary budget. It requires an explicit absolute local storage path.
- A successful storage receipt is evidence of observed bytes, NOT proof
  of a Cogentia mandate, a cognitive task's completion, permanent storage,
  offsite redundancy, or an authorization to delete an original.
- Object choice, retention, provenance, epistemic assessment, CPS
  continuations, reconciliation, and control-plane authority belong to
  Cogentia/COP. Magistral's technical fallback never replaces these acts.
- This was the initial local scope. Later experimental adapters include [Oracle Object Storage](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/docs/oci-object-memory-v0.md) and [SSH peers](https://github.com/JeanHuguesRobert/inseme/blob/main/packages/magistral/docs/ssh-object-memory-v0.md), with different admission and qualification states. Consult their actual receipts and the Magistral README; the local v0 scope is not an exhaustive provider inventory. Unsupported portions of external standards remain explicitly identified.

This increment does not rewrite historic Git objects or alter existing
COP artifact schemas. Existing content_ref and TraceRef identifiers are
sufficient for future integration.

## AI Router Contract (model-like compatibility surface)

Cogentia expects an AI router to expose this minimum surface:

```text
GET  /health
GET  /v1/models
POST /v1/chat/completions
POST /v1/embeddings
```

The contract is deliberately compatible with OpenAI-style providers. Magistral
is the preferred local implementation because it can route to remote providers,
Ollama, local llama-server and fallback models without Cogentia depending on a
specific provider SDK.

ACP is a separate, richer session surface. Magistral may use ACP as a client
to mobilize a situated local agent such as Codex, and may itself act as an ACP
provider to an external client. The OpenAI-compatible route remains a useful
projection for model-like requests; it does not replace the canonical state or
governance of an ACP coding-agent session.

Cogentia configuration:

```text
COGENTIA_AI_ROUTER_URL=http://127.0.0.1:8880
COGENTIA_AI_ROUTER_API_KEY=
COGENTIA_AI_ROUTER_TIMEOUT_MS=15000
COGENTIA_CHAT_MODEL=magistral
COGENTIA_EMBEDDING_MODEL=text-embedding-3-small
```

The default local URL is intentionally loopback. Public deployments should put a
reverse proxy in front of Cogentia, not expose Magistral control endpoints.

### Operational ownership (stigmergy)

**Who runs Fracta / Magistral map / Guide stack in production** is an
**Operium** concern, not a second doctrine inside this boundary note.

- Desired Magistral → coding-agent routing: Operium
  `docs/magistral-coding-agent-routing.md` and
  `profiles/magistral-map.coding-agents.v1.json`
- Agent anti-pattern note: [`research/operium_owns_operational_deploy.md`](../research/operium_owns_operational_deploy.md)

Do not invent parallel “ssh fracta and edit map” runbooks only under
`cogentia/deploy/`. App fragments may live there; **ops source of truth does not**.

The public website Guide uses the same boundary. It is a public, low-maturity,
read-only instance of the owner-rooted digital twin, not the private
owner-facing core. Locked id: **`fractavolta-public-guide`** (see Inseme
[instance map](https://github.com/JeanHuguesRobert/inseme/blob/main/research/instance_map.md)).
Browser code calls the governed Cogentia HTTP facade, not Magistral and not a
model provider:

```text
POST /guide/chat
```

That facade forces the public Cogentia view, builds a public context pack, then
asks the local AI router for grounded synthesis. If the AI router is not
available, the route degrades to an extractive answer that lists public sources
instead of inventing a conversational response.

**Fail-fast when chat is down:** Guide and the daemon probe AI-router `/health`
and treat explicit `llm: false` (or `capabilities.chat_completions: false`) as
“no chat”. In that state Guide skips intent LLM, planner LLM, and synthesis
(three serial ~15s timeouts) and goes straight to extractive fallback after
retrieval. See `scripts/lib/ai-router-client.js` (`interpretRouterCapabilities`)
and `guideChatCapability` in `scripts/cogentia-mcp-http.js`.
Smoke: `node scripts/test-guide-fail-fast.js`.

The Guide facade also accepts a bounded client-provided conversation `history`
for continuity. That history is conversational context only, not evidence.
Durable claims must still be grounded in public Cogentia context or, for current
external facts, in the optional bounded web-search context.

Optional Guide web search uses Brave Search from the server side. Configure it
with one of:

```text
BRAVE_SEARCH_API_KEY
COGENTIA_BRAVE_SEARCH_API_KEY
COGENTIA_GUIDE_WEB_SEARCH_API_KEY
```

The HTTP MCP/Guide server can load those variables from an explicit `.env` file
before startup reads the configuration:

```text
COGENTIA_GUIDE_ENV_FILE=/path/to/.env
COGENTIA_WEB_SEARCH_ENV_FILE=/path/to/.env
COGENTIA_MCP_ENV_FILE=/path/to/.env
COGENTIA_ENV_FILE=/path/to/.env
```

Existing process environment variables win over values loaded from the file.
Disable it with `COGENTIA_GUIDE_WEB_SEARCH=false`. Web results are exposed as
separate `web:*` sources and must not be confused with corpus authority.

## Storage Boundary

Cogentia SQLite stores corpus state:

- documents;
- chunks;
- FTS;
- corpus embedding rows;
- source ids and citation metadata.

Magistral SQLite may store operational AI-router state:

- provider nodes;
- provider health;
- routing metrics;
- traffic logs;
- model capability cache;
- raw embedding request cache.

Cogentia must not read Magistral SQLite directly. Magistral must not read
Cogentia SQLite directly.

## Embedding Policy

Cogentia decides which embedding policy is authoritative for a corpus index:

```text
provider
model_name
dimensions
embedding_policy_version
content_hash
```

The AI router generates vectors. Cogentia stores and searches them.

The cache rule is:

```text
Do not ask the AI router for an embedding when the selected
content_hash + provider + model_name + dimensions + policy is already stored.
```

Chunk-level search still needs chunk ids, paths and line ranges. A future
content-hash vector cache may deduplicate identical text across chunks while
preserving chunk-level citations.

Context retrieval uses the same policy. `semantic` mode searches stored vectors
only when the matching query vector is already cached with the same provider,
model, dimensions, and policy. `hybrid` mode attempts that cached semantic pass
first and falls back to keyword retrieval on a cache miss, so a missing remote
provider degrades search quality rather than breaking corpus access. Fulfilled
semantic continuations can populate the query cache with `embeddings
search-with <result.json> --cache-query` or `embeddings cache-query
<result.json>`.

Use `node scripts/cogentia.js agent health --check-query --json` for the narrow
end-to-end diagnostic. The plain health check should only verify configuration
and advertised capabilities; the `--check-query` form is the explicit operation
that spends one query embedding request and verifies returned dimensions.

## Local Profile

Local developer machine:

```text
Magistral: http://127.0.0.1:8880
Cogentia: http://127.0.0.1:8790
MCP stdio: scripts/cogentia-mcp.js
```

In this profile, full/admin Cogentia views may be available through loopback or
an admin token. The MCP adapter still calls Cogentia HTTP rather than SQLite.

## Fracta Public Profile

Public VPS profile:

```text
Magistral: loopback only
Cogentia: public reverse proxy
Public endpoints: context, MCP, chat, web UI
Admin endpoints: not public
```

The public Internet face should be read-only by default:

- no index rebuild;
- no filesystem browsing;
- no full/private view;
- no provider-key exposure;
- no Magistral map editing;
- no direct Magistral metrics unless explicitly sanitized.
- browser-facing Guide endpoints must keep provider keys server-side and force
  `X-Cogentia-Entry: public` when calling the daemon.

## Conversational Pipeline

The first corpus agent should use a retrieval-first pipeline:

```text
question
-> context search or context pack
-> prompt with citations and source ids
-> AI router chat completion
-> streamed answer
-> cited sources preserved
```

If no suitable synthesis capacity is available, the extractive context-pack response remains useful. The Guide now also offers a complementary BYOAI continuation to a personal agent, independently of local synthesis availability; see [#330, December 29 evidence](https://github.com/JeanHuguesRobert/cogentia/issues/330#issuecomment-8192691922). Do not confuse a handoff, a grounded extractive answer and a completed local Judgment. Follow #330 and the current Guide owners for qualification.

## Historical first implementation slice

The first shared base is:

- `scripts/lib/ai-router-client.js`;
- `GET /api/agent/health`;
- `node scripts/cogentia.js agent health`;
- tests with a mock OpenAI-compatible router.

The first conversational slice adds:

- `POST /v1/chat/completions`;
- `node scripts/cogentia.js ask "..."`
- retrieval-first grounding through Cogentia context packs;
- OpenAI-style JSON and SSE streaming responses;
- `cogentia_context` metadata with source ids and pack hashes.

The subsequent remote Streamable HTTP MCP and public web surfaces now exist; this is the historical implementation sequence, not a remaining-work list.

### Resident native port qualification — 2026-12-28 (#197)

Inseme `7fc552d7e68abe1cd069f03a0e8bb3fd00721980` connects the
existing native Judgment port to the reference HTTP pilot's single
router. Trusted server composition can supply `resolveNativeOperation`
to `boot()`; this is not a request option or a new authority issuer.
The exact request is bound to an invocation-local operation. The
ordinary transport cannot invoke an unbound Cloudflare node, and
request-specific COP refusal does not exhaust the shared provider.
A native successful response preserves the measured usage and COP
receipt in both its body and header.

The real Deno HTTP pilot was qualified with a simulated provider and
the existing COP native gate, using a temporary durable SQLite event
store. Two independently admitted attempts each consumed the fixture
measurement of 4.8078 Neurons and one Step. After stopping and
restarting the pilot, repeating the first attempt did not cause a
second provider call; the second distinct attempt succeeded. Both
Trace receipts were recovered and the event store commitments audited.
See `scripts/lib/cloudflare-resident-judgment.test.mjs`.
The Inseme HTTP integration also checks concurrent isolation, malformed
input, missing receipt and refusal. These are integration proofs, not
live provider measurements or production authorization.

The production launcher still invokes `boot()` without a trusted
native service operation resolver; its live map has no native chat
node. The new port is not yet a deployed Cloudflare service capability.
Do not enable it by map configuration alone. The protected admission
composition, cross-service transport and credential custody must be
qualified using the existing COP/Vault machinery, not by sharing an
unrestricted John store or borrowing his public recipe authority.

A read-only check of the existing Guide semantic service proof returned
`guide_service_proof_unverified`. The recorded v1 proposal pins the
funding root at v10, while the currently declared root is v14. The
verifier reconstructs the funding reference from the current root and
compares the proposal exactly. Review the signed funding lineage and
compatibility before any restoration; do not silently reinterpret the
signed service scope or issue synthesis authority through a test.
The v1 service scope permits public query embeddings only.

### Funding continuity and separate synthesis proposal — 2026-12-28

The Guide's semantic service declaration is not a delegation of John's
rights. Its signed funding reference is v10. Verified amendments v11–v13
leave the native policy unchanged; v14 changes direct unallocated work to
observed-serial accounting and expressly preserves explicit allocations.
The verifier now checks the exact historical declaration, its policy hash,
the existing independently verified full root lineage, and the current
active authority. Every intervening declaration must retain the supported
allocation policy, host capability and covering validity interval. Only
the known v1 policy and its explicit allocation-preserving v2 successor
are accepted. An incompatible intermediate policy is not healed by merely
restoring the old policy at the tip. Revocation and expiry still refuse.
The original signature and declaration remain unchanged. New issuance
still requires the exact current funding reference; exact existing replay
does not issue a new mandate or credit.

Read-only verification against the real canonical store now returns
verified=true, signed_version=v10, current_version=v14,
mode=preserved_explicit_allocation. This is proof verification, not
evidence of an active embedding allocation or a live Guide turn.

A distinct, deliberately narrow synthesis proposal is now available from
the existing owner-side tool. It does not modify the semantic mandate.
Candidate limits: FractaVolta public sources only, explicit disclosure of
the visitor query, GLM-4.7-Flash exclusively via the resident Magistral
surface, one synthesis (no auxiliary inference, paid fallback or tool
execution), 2000 UTF-16 query units, 24000 serialized request units and
1024 completion tokens for the pilot, no visitor-query caching. Maximum
500 Neurons/day for this service, at most 100 reserved per attempt, parent
headroom 2000, zero USD. These are pilot policy bounds, not a forecast or
a guarantee of the provider's final native charge. The existing semantic
500/day remains separate; neither allocation is created by preparation.

The following read-only preparation was executed on 28 December against
the verified v14 root:

```sh
printf '%s' '{"valid_from":"2026-12-28T00:00:00.000Z","valid_until":"2027-01-11T00:00:00.000Z"}' |
  node scripts/ops/guide-service-mandate.mjs prepare-synthesis
```

Canonical proposal hash at that observation:
`sha256:35dae3e09e0a41d975e56fbc74241aec3c15226dbdcd3ad971bca1a4e7513b3a`.
The initial proposal used an independent SSHSIG ratification path. This was superseded by the Principal correction below on 28 December; use the existing authenticated Principal consent workflow, not a new SSH signature. `verify-synthesis` checks the separate mandate. Preparation is not issuance.
If the root changes before first issuance, prepare again. The dates and
limits are a candidate chosen for this bounded experiment, not a standing
authorization.

The parent observed-serial contract excludes direct inference while a
quantitative reservation is open. Do not reserve the entire Guide daily
allocation indefinitely: that would immobilize John even with remaining
capacity. A new integration test verifies a short delegated attempt on an
observation-mode parent: reserve 100, settle the simulated measured
22.1623, seal the child, return the unused capacity, then admit a direct
observation. Replaying closure does not debit twice. An uncertain effect
must still retain its reservation for reconciliation. The protected
production admission must enforce the cumulative daily service ceiling,
parent headroom, exact request and attempt identity before dispatch.
These per-attempt lifecycle primitives are qualified; no automatic daily
aggregation, service funding, production broker or native dispatch was
enabled by this increment.

### Service admission, cumulative budget and restitution — 2026-12-28

The next slice connects a trusted Guide client to the existing resident
Magistral native port. The components are:

- `guide-synthesis-admission.mjs`: fixed source-grounded request builder,
  scoped request authentication using a dedicated service transport key.
  The short-lived ticket binds the exact request, service identity,
  audience, attempt UUID and expiry, including the UTC budget day.
  Its authenticated assertion is **not** Principal ratification. The
  trusted Guide handler must establish actual visitor disclosure consent
  and public source selection before signing; this is not a public signer.
  The receiver reconstructs the bounded FractaVolta-only request and
  separately verifies the signed synthesis mandate.
- `guide-synthesis-resident.mjs`: resolver for the existing
  Magistral `boot({resolveNativeOperation})` port. It resolves the
  canonical daily pool through the existing root funding verifier, checks
  the service mandate again before reservation and external dispatch,
  restricts the Vault lease to the two Cloudflare credential references,
  and binds the exact native transport body. The provider operation runs
  in the selected resident router, not an embedded alternative router.
- `guide-synthesis-client.mjs`: one loopback HTTP request, no fallback
  or automatic retry; validate the receipt and declared source identifiers,
  return the answer as a candidate, and preserve measured cost even if
  the candidate is invalid. No model tool call is executed.

A separate daily quota database is unnecessary. The existing parent
ledger's tagged delegated reservations and settlements project the
service exposure (settled usage plus unresolved reservation amounts).
The check uses the exact parent version and the same CAS as reservation:
daily service ceiling, parent headroom, unique attempt. A bounded child
allocation is reserved for each attempt, then sealed and settled once
against the parent. The returned receipt identifies the parent
settlement, with the child summary and native settlement recoverable in
COP; no synthetic Step or Trace is invented. An uncertain unmeasured
effect retains its reservation. An interrupted or uncertain attempt is
not replayed blindly. The conservative fixed per-attempt reservation
can refuse admission even if a smaller actual inference would fit.
Reconciliation of stranded allocations still requires a separate
recovery procedure.

Inseme `ef0bc3c` distinguishes admission-local failures from provider
exhaustion at the trusted native adapter: a local service quota 429 does
not exhaust the shared node. Exact admission diagnostics survive the
port. Governed native response text previews are not retained in the
router traffic log.

Qualification on Fracta2: real Deno HTTP pilots, independently SSH-signed
fixture root and synthesis mandates, durable SQLite COP, simulated
Vault/provider only. The client itself obtains a cited candidate and
measured receipt. With a 500-Neuron daily ceiling, five 95-Neuron
simulated effects settle to 475; two independent pilot processes
compete for the last admissible reservation, exactly one wins. Replay
after restart causes no additional POST. Direct observation resumes
after settlement, while uncertain usage retains capacity. Parent
headroom, revocation, altered/expired ticket, absent mandate, invalid
citation and missing receipt are exercised. 42 Magistral tests and 23
Cogentia tests passed in the final suite.

This remains isolated qualification, not a live Guide restoration.
Production still requires provisioning the dedicated transport key
through its existing secret custody, composing the trusted resolver
in the resident launcher with a narrowly bounded canonical store/Vault
access (including verification-only ssh-keygen permissions), wiring the
Guide handler to the client with actual consent and public retrieval,
ratification of the exact synthesis proposal, and deployment/readback.
No production service key, budget grant, mandate, map, configuration
or external inference was created by this slice. No real visitor
request was sent. The existing semantic grant remains unchanged.

### Production composition and activation handoff — 2026-12-28

The production entry point is the existing Magistral launcher with the
explicit `local-codex-acp-guide` map (preserves the ACP node and adds the
exact native Cloudflare node) and the Cogentia
`scripts/ops/magistral-guide-pilot.mjs` pilot composition. It imports the
reference pilot's single `boot()`, with the trusted resolver and observed
published startup sources. No alternate router or public admission issuer.
The composition checks the signed synthesis mandate with the existing
read-only COP reader **before** opening the canonical writer. It refuses
startup when that authority is absent. The protected runtime uses the
existing pinned issuer, canonical store and Vault lease; it does not expose
those through any HTTP tool.

A deployment-local 32-byte transport credential was created once on
Fracta2 in the existing owner-only directory
`/srv/cogentia/secrets/guide-synthesis-transport.key` (ubuntu, mode 0600,
no symlink, single hard link). This is a local IPC credential, not an
issuer key, provider key, grant, or new external account. Do not copy it
to Git, the browser, Vault, or a workstation. Both existing services run
as ubuntu. The trusted local launcher already has the platform bootstrap
environment; no new Supabase service-role credential was granted.
The Deno production composition was tested read-only and correctly refused
the missing signed synthesis authority.

The public Guide now has an explicit
`COGENTIA_GUIDE_SYNTHESIS_PROVIDER=cloudflare_resident` pilot mode with one
shared JSON/SSE path, no auxiliary model or paid fallback, no transmission
of conversation history, and no server answer caching. It is restricted to
the FractaVolta profile. Other Guide profiles and John public OpenAI
surfaces are not admitted to this pilot; selecting this global mode
therefore suspends their legacy conversational synthesis. Do not claim
that other Guides have been restored. Before switching, preserve their
deterministic navigation and draft-preparation surfaces. An explicit
visitor request for this pilot while it is disabled receives an
unavailable response, never a legacy provider substitution.

The visitor explicitly confirms Cloudflare disclosure per question; both
the built-in Guide UI and FractaVolta widget support that confirmation.
The latter does not add pilot questions/answers to its local history.
Retrieval uses the existing local keyword index restricted to FractaVolta,
then rereads only current, admitted published Git blobs, not stale index
snippets or working-tree bytes. Introductory questions use the README and
Seconde Vie introduction; other questions use bounded multi-term then
single-term keyword searches. Actual public retrieval found those two
versioned sources for "Qu’est-ce que FractaVolta ?" and four for "Comment
fonctionne le stockage mobile ?". This is an evidence retrieval test,
not a real inference or general search quality guarantee.

Historical activation plan (not performed in this increment; reconcile with current state before reuse):

1. Resolve the current synthesis mandate and funding from the canonical COP
   store. If an actual grant is missing, use the existing authenticated
   `request-synthesis` consent workflow described in the Principal correction
   below. The historical December 28 proposal and its hash above are evidence,
   not a reusable current grant or signing instruction.
2. Preflight published clean source inputs and existing service state.
   Use the authorized maintenance path for systemd changes, not generic
   host authority. Add only a dedicated new Magistral drop-in, preserving
   all existing settings, with:
   ```ini
   [Service]
   ExecStart=
   ExecStart=/usr/local/bin/node /srv/cogentia/repos/inseme/packages/magistral/scripts/launcher.js --pilot /srv/cogentia/repos/cogentia/scripts/ops/magistral-guide-pilot.mjs --blueprint coding --map local-codex-acp-guide
   ```
   Ensure it follows the existing zzzz-codex-acp.conf in precedence.
   Reload systemd, restart Magistral alone, verify existing node plus
   native service_binding=configured and source_at_startup in
   `http://127.0.0.1:8880/service-info`. An unbound map is not activation.
3. Before changing the public surface, execute one independently admitted
   synthetic-public question via the trusted Guide client from the
   canonical checkout, with actual user/Principal disclosure consent.
   Read back measured native and parent COP receipts, provider choice,
   elapsed time and candidate fidelity. Do not retry an uncertain act.
4. Only after a usable real result, add a separate MCP drop-in setting
   `COGENTIA_GUIDE_SYNTHESIS_PROVIDER=cloudflare_resident` and the existing
   loopback Magistral URL; restart MCP through authorized Living Code
   maintenance and verify loaded sources. Test the public JSON and SSE
   surfaces with fresh explicitly consented questions. Qualify static
   website deployment and actual visitor interaction separately.
5. Rollback removes only the newly added drop-ins, restores preceding
   service configuration and verifies original services. Preserve signed
   authority history and all actual/unknown consumption receipts.
   Do not restart or disable unrelated services.

The existing full HTTP integration suite passed, including the legacy
paths and the new pilot JSON/SSE with a synthetic admitted Git fixture,
mock Magistral provider result, consent and scope refusals, no legacy
provider calls, and no worktree/history disclosure. Dedicated custody and
retrieval tests plus resident/mandate/native-pool regression tests passed.
Real native inference is still unqualified. The new key alone does not
grant authority; no mandate, budget, provider account, systemd drop-in or
live service configuration was altered.

### Principal correction: authority is the mandate, not a new signing key

The Principal explicitly rejected the additional SSH ratification ceremony
on 28 December. This supersedes the signing instructions for the new
synthesis mandate above. The existing semantic mandate and historical root
proofs remain valid, with their original evidence intact. Do not request
a fresh SSH signature to authorize an ordinary service mandate when the
existing authenticated Principal decision channel can express that act.

The transport credential is local IPC authentication only; it confers no
authority, does not identify the Principal, and requires no human action.
The normative authority is the COP mandate, including its scope, budget
and revocability. Distinguish technical authentication of the actor from
authorization of the act. Once a mandate grants discretion, no additional
case-by-case ratification or technical ceremony is required inside it.

The existing canonical Principal consent workflow now supports the exact
Guide service proposal as a single authenticated approval. It appends
decision, consumption and service declaration atomically in the existing
COP store. The existing verifier recognizes this consent evidence on cold
read, including the exact proposal hash and committed request, approval
and consumption chain. No new issuer, key, credential or authority
registry. The historical SSH proof remains readable for old declarations;
the owner-side CLI no longer accepts SSH issuance of new synthesis.

Use `request-synthesis` on the existing CLI with the same validity
interval, then the existing authenticated `/cop/consent/<challenge_id>`
page. A still-pending exact request is reused. The page presents the
service scope, native allocation and funding; a single approval issues
the mandate. A refusal issues nothing. No new funding is granted by this
decision. The browser and listener must converge before asking the
Principal to approve. No additional confirmation after approval.

### Situated civic synthesis activation — 2026-12-31 (Inseme #11)

The shared resident client and COP service admission also support Ophélia.
For the existing civic route only, `COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER=cloudflare_resident` selects that composition without changing the general `COGENTIA_GUIDE_SYNTHESIS_PROVIDER` setting. Both use the same local Magistral URL, transport credential, and resident resolver; the civic service has its own verified authority and allocation in the common COP pool. An explicit civic `off` disables that selection. If no civic override is set, the existing global selection is preserved. No new service, model router, authority issuer or funding store is implied.

The setting is a deployment selection, not a grant. Activate only after the actual consent declaration and resident composition are qualified. Preserve the other Guides' current operation. Before activation, the civic route continues to offer the documentary fallback.

### FractaVolta selective resident pilot — 2026-12-31

The FractaVolta pilot can now be selected independently of the default
Guide policy, using the existing situated activation pattern established
for Ophélia. Set `COGENTIA_FRACTAVOLTA_GUIDE_SYNTHESIS_PROVIDER=cloudflare_resident`
rather than changing `COGENTIA_GUIDE_SYNTHESIS_PROVIDER` globally.
Only an explicit `synthesis_policy: "cloudflare_resident"` request to
the FractaVolta public Guide enters the resident pilot; the existing
disclosure and scope checks remain effective. Other ordinary Guide
requests, including FractaVolta requests without that selection,
retain their previous provider policy. Documentary-only requests
remain independent of either synthesis route.

`/guide/health.context.fractavolta_resident` reports the deployment
selection, configured composition and last actual observation separately
from the default chat policy. Configured does not attest a successful
native inference. The old global setting remains supported for existing
explicit deployments; do not use it to activate this situated pilot.

The authenticated synthesis mandate was verified on 31 December.
The above selection is not a new grant. The remaining deployment and
real-inference qualification in the historical activation plan still
apply, with the selective setting substituted in step 4. No new
credential or model router. The HTTP regression test exercises global
and selective settings with the same mock resident, JSON and SSE,
consent and scope refusals, default free-provider synthesis and an
unrelated profile that does not enter the pilot. No production inference
or configuration change is made by this source increment.

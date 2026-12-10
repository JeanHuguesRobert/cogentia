---
title: Conversational adapters — primitive SQLite continuations and ChatGPT OpenAI provider
date: 2026-11-16
last_modified_at: 2026-12-10
document_role: operational
document_kind: runbook
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
status: experimental — isolated MCP-return pilot verified; continuous production provider not enabled
---

# OpenAI-compatible conversation adapters and primitive continuations

## Current status — 9 December 2026

The public source and documentation describe an experimental provider, not
an available public ChatGPT API. An isolated pilot demonstrated two
concurrent client requests, serial dispatch and correlated native MCP
returns on 7 December. The integrated HTTP/FIFO/lifecycle test subsequently
verified timeout propagation, late-result isolation and ordered recovery
using fixtures. The local consent path for the exact owned-tab operation
has also been exercised successfully in production. These are separate
pieces of evidence, not proof of continuous provider availability.

| Surface | Verified state at this checkpoint |
| --- | --- |
| Public Git repositories and documentation | Source published; GitHub Pages built |
| JHN owner consent interface | Deployed; authenticated consent application verified |
| Cogentia MCP | Production service updated |
| Hosted navigation gateway | New release prepared and fixture-tested; previous release still active |
| Chromium extension | Version 1.0.19 source published; deployment not verified |
| Magistral browser provider | Not enabled as a resident production route |
| Real post-submission timeout | Still to be qualified on an independently permitted channel |

Public documentation, software distribution, an authenticated service
facade and provider access are different publication surfaces. Keep the
private provider, browser control, credentials, personal sessions and
canonical mandate/budget journal outside public ingress. No public model
availability claim is made for this adapter. Public Guide operation is
independent of this experimental route.

Production readiness requires a coherent gateway and extension release,
operator-controlled deployment and observation, verified channel permission,
mandate and budget, and real end-to-end acceptance of idempotence, timeout,
closure and recovery. The [Cogentia–Magistral boundary](cogentia-magistral-boundary.md)
remains the operational contract; [#335](https://github.com/JeanHuguesRobert/cogentia/issues/335)
tracks the remaining work. Later dated checkpoints supersede historical
status statements below, but preserve their evidence.

## Architectural boundary

The OpenAI-compatible HTTP surface, conversational request bridge, primitive
continuation persistence, and conversational service transport are **separate
components**. The generic machinery has no Cogentia MCP or COP dependency.
ChatGPT is the first real browser-specific prompt/runner adapter; tests
exercise generic Claude/Grok-like adapters with injected fake turn runners.

```text
Magistral (or direct client) -> generic OpenAI HTTP bridge
  -> generic per-adapter conversation store -> primitive SQLite continuations
  -> adapter-specific renderer / action transport -> conversation service
```

Ordinary text completion creates a local primitive continuation. It does
**not** create a governed COP packet or mandate. A primitive local *claim*
arbitrates incompatible use of one conversation/browser resource; it is
not a COP PacketClaim. Other work and other adapter scopes continue.
The state machine supports optimistic revisions, per-slot memoization,
immutable transition history, checked portable snapshots, and historical
source variants.

A continuation is a resumable computation, not an entire serialized
JavaScript call stack. Side-style memoized replay and explicitly bounded
effects are suitable primitive mechanisms. A governed continuation is the
composition of such a primitive with **optional** COP authority, budget,
judgment and effect controls. A Cogentia MCP tool that requests a judgment
continues to use the pre-existing Cogentia handler; ordinary OpenAI
completions do not impersonate that handler.

## Provider-neutral interface and locality

- `scripts/lib/primitive-continuations.mjs`: SQLite-local primitive
  identity, versioned compare-and-swap, scoped claims, memo slots, sources,
  event history, checked snapshot export/import and interrupted-runner marking.
- `scripts/lib/conversation-local-store.mjs`: provider-scoped durable
  turn records, idempotency, bounded resource arbitration, and recovery.
- `scripts/lib/openai-conversation-bridge.mjs`: provider-neutral
  text-only OpenAI completion projection, recursion lineage and local
  suspension.
- `scripts/lib/chatgpt-openai-local-store.mjs` and
  `scripts/lib/chatgpt-openai-bridge.mjs`: small ChatGPT-specific adapters.
- `scripts/lib/chatgpt-openai-browser-runner.mjs`: UI observation, send,
  response observation. Requires an injected action callback, not COP.
- `scripts/lib/chatgpt-openai-http.mjs`: generic authenticated loopback
  HTTP server with a ChatGPT compatibility constructor.
- `scripts/ops/serve-chatgpt-openai-provider.mjs`: concrete ChatGPT server.
- `scripts/ops/migrate-json-continuations-sqlite.mjs`: one-way import tool.

The provider stores state in **SQLite on the machine running that provider**,
default `~/.local/state/cogentia/chatgpt-browser-provider.sqlite`,
overridable via `COGENTIA_BROWSER_CHAT_STATE_DB`. There is no global
continuation database, mandatory GitHub Issue, or automatic cross-machine
storage migration. A checked snapshot contains the durable work identity,
causal history, memoized slots and original source variants, and can be
imported elsewhere. **Import is not yet an atomic ownership handoff**:
caller coordination is needed before claiming that execution authority has
moved or that concurrent effects cannot occur across machines.

`X-Client-Request-Id` is the retry identity. The preferred recursion header
is `X-Continuation-Call-Chain`, with
`X-Cogentia-Call-Chain` accepted as a legacy integration spelling.
Magistral forwards the generic header on explicitly pinned
`no_fallback_on_error` providers. When the target adapter token appears
in its inherited call chain, a request is deferred locally and returns
HTTP 409 `local_continuation_required`, not a recursive browser call.
Use `GET /v1/continuations/local_<id>` and then retry the same request
with the same idempotency key after the recursion clears. Unknown browser
delivery stays `uncertain` rather than being blindly replayed.

Local SQLite compare-and-swap detects actual conflicts; it does **not**
guarantee eventual convergence. Reconciling incompatible semantic results
or cross-machine competing effects is a separate higher-level operation.
Non-idempotent external effects require their own admission/deduplication
boundary. A local process lock cannot prevent independent remote callers
from sending into the very same physical browser. The actual browser
executor must enforce access to that shared resource.

## Choosing an action transport (with or without Cogentia)

The ChatGPT server has two mutually exclusive boot routes:

1. `CHATGPT_BROWSER_ACTION_MODULE=/absolute/path/to/adapter.mjs`:
   the operator supplies a local module exporting
   `createBrowserAction({adapter})`. This may be asynchronous and must
   return `invoke(action,request_id,args)`, where results are shaped as
   `{ok:true,observation:{...}}`. Actions are
   `ensure_tab`, `status`, `observe`, and `submit`.
   This route needs **no Cogentia token**. The operator still has to supply
   a separately authorized browser transport; the module is an explicit
   local execution dependency, never a user-input URL.
2. Otherwise, the optional historical John bridge is selected through
   `COGENTIA_MCP_JHN_TOKEN`. Its existing upstream COP controls are
   retained for browser actions; this is an **integration choice**, not
   a core primitive mandate.

Both routes require the separate loopback HTTP bearer credential
`COGENTIA_BROWSER_CHAT_PROVIDER_KEY` (or existing `COGENTIA_API_KEY`).
Do not put credentials in Git, logs or prompts. Port
`127.0.0.1:8898` can be changed through
`COGENTIA_BROWSER_CHAT_PORT`.

## Migration of historical JSON state

The original `.cogentia/continuations/*.json` files are a **different**
legacy operational population, not merely old browser requests. The importer
preserves each original kind, status, entire JSON payload, filename and hash;
when two files refer to the same logical continuation, both are retained as
distinct source versions, **without fabricating a second work identity**.

```bash
node scripts/ops/migrate-json-continuations-sqlite.mjs \
  --source .cogentia/continuations \
  --db /absolute/local/path/continuations.sqlite

# After verifying report and destination, import without deleting originals:
node scripts/ops/migrate-json-continuations-sqlite.mjs \
  --source .cogentia/continuations \
  --db /absolute/local/path/continuations.sqlite --apply
```

### Operational migration state — 16 November 2026

The **live operational readers and writers** in `cogentia.js`, the
embedding and semantic-search workers, the weekly consolidation flow,
the WhatsApp cockpit, packet relations and terminal settlement now
use `continuation-sqlite-repository.mjs` with conditional revisions.
The old `cogentia.v1-history.js` remains historical, not a runtime
entrypoint. The Operium weekly release check also uses SQLite.

On Fracta2, two registry-local SQLite stores were verified using
`continuations-local.mjs health` and `PRAGMA quick_check`:
- Corpus root `/srv/cogentia/repos/JeanHuguesRobert`: **467 logical
  continuations**, 467 historical source versions, integrity `ok`.
- Cogentia root `/srv/cogentia/repos/cogentia`: **20 logical
  continuations**, 21 historical source versions, integrity `ok`.
A separate non-public registry was also checked locally; its path,
identity and counts are deliberately **not published** in this public
runbook. The counts above cover only the two public registry roots.
Three isolated test-only resolver databases were verified by fixture
IDs and removed; no operational continuation database was deleted.

The original JSON snapshots remain readable archival evidence and must
not be treated as concurrently authoritative live records. One
logical ID can have several historical source incarnations; this is
not a reason to manufacture a second work ID. The first migration
was dry-run-first and its apply pass was idempotent.

The legacy local resolver capability registry, its primitive claim
records and the **COP PacketClaim epoch / terminal receipt filesystem
stores** have also been converted to local SQLite tables. The latter
remain COP-governed in semantics; moving the storage does not remove
mandate, budget or effect-boundary controls. Independent tests cover
cross-process claim races, expiry, fencing, interrupted settlement,
recovery and budget reconciliation. The two inspected Fracta2 registry
roots had **zero** legacy `claims-v1` epoch files and zero terminal
receipts awaiting import.

For an additional FractaNode, perform the migrations **locally** and
report only inventories, checksums and provenance across the network.
Do not replicate the entire continuation database by default.

```bash
# On each node, against each *actual* registry root:
node scripts/ops/migrate-json-continuations-sqlite.mjs \
  --source /path/to/registry/.cogentia/continuations
node scripts/ops/migrate-json-continuations-sqlite.mjs \
  --source /path/to/registry/.cogentia/continuations --apply

node scripts/ops/migrate-legacy-resolvers-sqlite.mjs \
  --root /path/to/registry
node scripts/ops/migrate-legacy-resolvers-sqlite.mjs \
  --root /path/to/registry --apply

node scripts/ops/migrate-legacy-cop-claims-sqlite.mjs \
  --root /path/to/registry
node scripts/ops/migrate-legacy-cop-claims-sqlite.mjs \
  --root /path/to/registry --apply

node scripts/ops/continuations-local.mjs health \
  --root /path/to/registry
```

The ThinkPad was verified reachable as `i7-thinkpad-jhr` with
Node.js 24.5 and SQLite 3.50, but no legacy continuation directory or
operational database was found in the principal locations inspected.
That is **not** a claim that an exhaustive full-disk search has
completed. No **pre-existing operational continuation** was copied,
deleted or overwritten. A separate, entirely synthetic continuation
was later created in temporary SQLite stores on both nodes for an
explicit cross-platform migration test; those test artifacts were
removed afterwards. The Android mobile node and the older FractaNode
were not reachable during this check.

The Fracta2 and Operium source checkouts were fast-forwarded to
GitHub `main` without overwriting pre-existing local changes.
The Cogentia daemon was restarted on 2026-11-16 at 18:36:57 UTC
through the governed ThinkPad → owner SSH/sudo maintenance route after
diagnosing recurrent cgroup OOM kills under 250 MB RAM / 50 MB swap.
Systemd's effective persistent limits are now 768 MiB RAM / 192 MiB
swap (`NeedDaemonReload=no`). The daemon returned live MCP cockpit
and continuation-list results after restart. Other long-running
processes must be verified independently when their code changes.

**Remaining boundary:** atomic cross-host ownership transfer,
automatic semantic reconciliation after partitions, and real hosted
browser delivery have not been validated. None is implied by a
successful SQLite import.

## Portable snapshots and causal return (cross-platform test, 2026-11-16)

The primitive kernel now exposes an explicit local CLI with no
transport, mandate or global scheduler dependency:

```bash
# At the source node: export a single named continuation to a private
# snapshot. The file is created mode 0600 and is NEVER overwritten.
node scripts/ops/continuation-snapshot-local.mjs export \
  --db /local/state/continuations.sqlite \
  --id ctn_example --out /private/ctn_example.snapshot.json

# Transfer the snapshot through an independently authenticated transport.
# At the destination node, import a NEW logical identity into local SQLite:
node scripts/ops/continuation-snapshot-local.mjs import \
  --db /local/state/continuations.sqlite \
  --in /private/ctn_example.snapshot.json --scope local-node

# When the successor comes back to a store which ALREADY holds that ID:
node scripts/ops/continuation-snapshot-local.mjs reconcile \
  --db /local/state/continuations.sqlite \
  --in /private/ctn_example.returned.json --scope local-node
```

The reconciliation operation conditionally advances the original state
when the incoming history contains the **exact local causal prefix**,
and unions compatible memo slots and historical sources. A concurrent
branch or conflicting cache input is retained as a content-addressed
`divergent-snapshot:sha256:…` source record, while the live continuation
remains unchanged. A genuinely stale snapshot is rejected, rather than
replaying its earlier state. The operation is idempotent.

**Actual host test:** a synthetic `ctn_crosshost_smoke_20261116`
was exported from an isolated SQLite database on Fracta2,
transported to the ThinkPad using the existing owner-authenticated SSH
route, imported under Windows Node.js/SQLite, resumed from a memoized
result without recalculation, and returned to Fracta2. The **original
Fracta2 database**, not a duplicate empty database, was successfully
advanced from revision 1 to revision 2 by causal reconciliation.
The test also confirmed checksum validation, cache retention,
idempotent repeated merge and stale-state rejection. Original
operational databases were not involved.

**Important boundary:** snapshots and causal reconciliation prove
portable *state*, not atomic transfer of execution custody. Callers
must independently fence simultaneous non-idempotent effects and
preserve the actual COP authority envelope whenever governance applies.
An SHA-256 snapshot checksum is evidence of integrity, not identity or
authorization. Network partition convergence and automatic repair of
`uncertain` effects remain future work.

## Tests and limitations

```bash
node --test scripts/test-primitive-continuations.mjs \
  scripts/test-conversation-adapters.mjs \
  scripts/test-chatgpt-openai-provider.mjs \
  scripts/test-chatgpt-provider-bootstrap.mjs \
  scripts/test-primitive-snapshot-reconciliation.mjs
```

The bootstrap test launches the **actual standalone provider** with
a fake locally injected browser action and no John/Cogentia token.
It tests HTTP request/response handling, not a real ChatGPT login
or real hosted-browser DOM. ChatGPT browser output is not a native
OpenAI API response: model pinning, actual token usage, native tool
calls, role hierarchy and token-by-token streaming remain unsupported.
SSE responses are buffered rather than incremental.

Portable continuation state and memo reuse have now been tested on
two **different physical hosts and operating systems**. Cross-host
*exclusive execution custody*, distributed irreversible effects,
network-partition convergence and automatic `uncertain`-state repair
remain to be implemented and tested.

## Operational checkpoint — 17 November 2026 (#335 under #330)

This is an evidence checkpoint, **not a production activation**. The dated
execution plan is recorded at [Cogentia #335](https://github.com/JeanHuguesRobert/cogentia/issues/335#issuecomment-6948046557),
coordinated by [#330](https://github.com/JeanHuguesRobert/cogentia/issues/330).

### Architecture and authority boundary (P0)

- An **ordinary completion** is an OpenAI-shaped, text-only request to a
  provider-neutral adapter and a **primitive local SQLite continuation**.
  It does not automatically create a COP packet or submit an MCP result.
- A governed **CPS Judgment** is separately assigned under a current COP
  mandate/budget/channel and returns via the existing correlated **MCP result
  receipt** under #330. A successful browser click does not prove a returned
  Judgment result. These mechanisms must not be conflated.
- The existing ChatGPT ordinary-completion runner currently uses browser
  `observe` with the assistant answer to project HTTP content. It is **not**
  the direct-MCP result path used by the governed CPS test. Neither an active
  browser tab nor the signed JHN v5 mandate proves third-party permission.
- The [European OpenAI Terms of Use](https://openai.com/policies/eu-terms-of-use/)
  (updated 16 January 2026, verified 17 November 2026) prohibit automatic or
  programmatic extraction of data or Output. The existing
  [Fair Usage doctrine](../research/integration/conversational_agents_fair_usage_cop_2026-11-13.md)
  already identifies this restriction. No express applicable exception for
  this ChatGPT consumer-browser-to-HTTP-provider use has been established.
  **Do not activate the real consumer-browser extraction path or conduct a
  live automated extraction test in the absence of such permission.**
  Low volume, Principal approval and COP accounting do not themselves grant
  provider permission; do not bypass channel restrictions.

### Verified on Fracta2 (17 November 2026)

| Check | Evidence and state |
| --- | --- |
| Existing runtime | `magistral.service`, `mcp-cogentia.service` and `cogentia.service` active at inspection |
| Active Magistral command | `--map local-codex-acp`; `chatgpt-browser` not enabled in that active map |
| Source locality | Cogentia `main`; dirty/untracked work from other tasks preserved, no reset or forced pull |
| Provider port | No resident listener on `127.0.0.1:8898` at inspection |
| Node tests | 25/25 Cogentia primitive/adapter/provider tests PASS, 10/10 Magistral router tests PASS |
| Isolated actual-port smoke | Real provider process listened on loopback `8898` against injected **fake** browser action and disposable SQLite; health, models and text completion passed |
| Restart/idempotence | Process restarted on the same disposable SQLite; same `X-Client-Request-Id` returned cached answer with **one** synthetic submit in total; changed payload with same key returned HTTP 409 |
| Cleanup | Disposable provider stopped and temporary fixture/state deleted; no real ChatGPT invocation and no real MCP result submission |

### Four independently assessed gates

| Dimension | Ordinary ChatGPT-browser completion | Governed CPS Judgment (#330) |
| --- | --- | --- |
| Advertised | Source adapter and opt-in node descriptor exist | Existing canonical browser/COP/MCP worker exists |
| Reachable | Fake local transport smoke passed; real provider not resident | Previous real MCP-return CPS chain documented under #330, **not** a #335 HTTP E2E test |
| Authorized | JHN mandate is not a provider license; **consumer-browser output extraction not cleared** | JHN v5 capability/COP evidence exists; separate provider/channel permission still required |
| Tested | Unit tests and fake local end-to-end provider smoke only | Three-continuation CPS chain reported with real receipts under #330; unrelated to ordinary Chat Completions acceptance |

### Next admissible execution steps (P1–P5)

1. **P1:** preserve current code/runtime and monitor local preflight. Only after
   independently verified permission for the actual channel, recheck Principal,
   signed mandate, budget, origin, tab, existing browser transport, loopback
   authentication, and SQLite state before a resident startup.
2. **P2:** install only an opt-in **additive** Magistral map after that gate;
   retain `local-codex-acp`, embeddings, client request ID/call chain,
   `no_fallback_on_error=true`, and a tested rollback. Source node descriptor
   is not proof of an installed effective process map.
3. **P3:** require one genuinely authorized client → Magistral → 8898 →
   browser → correlated result → client trace, then same-key replay and
   timeout/ambiguity test with no duplicate send; a synthetic HTTP response
   is insufficient to close this acceptance criterion.
4. **P4:** expose only verified four-dimensional capability statuses. Ordinary
   HTTP response and governed MCP receipt remain distinct, with measured
   latency, rate and accounting evidence where available.
5. **P5:** re-run `research/evaluations/prior-art-navigation-blind.md` only
   **after** the genuine permitted E2E succeeds. Do not invent a reasoning
   benchmark result from fake responses.

Until the permission gate changes, #335 remains **source-tested and locally
smoke-tested but blocked for live browser activation**. A separately permitted
API or a provider-authorized integration is an alternative channel, not a
silent substitution for the browser provider requested in this issue.

## Pilote MCP corrélé : admission des appels concurrents

Le 7 décembre, le pilote isolé a vérifié l’ouverture d’un onglet, la saisie
et le clic automatiques, le retour par le MCP Cogentia et le HTTP 200 reçu
sur le POST initial. L’onglet ciblé a ensuite été fermé sur reçu de
Navigation Assistant et sa disparition vérifiée. Le mode de récupération
différée (HTTP 202 puis HTTP 200 sur la même clé de requête) a également été
vérifié avec un clic manuel. Aucun déploiement n’a été effectué.

Décision pour la première mise en service : **une file FIFO persistante
par instance de navigateur, avec une seule requête active**. Une nouvelle
requête valide rejoint la file même si le navigateur est occupé ; les autres
fournisseurs de Magistral ne sont pas bloqués. Attribuer l’ordre dans une
transaction lors de l’admission, puis prendre le plus ancien élément
éligible sous une réservation atomique partagée par les processus visant
cette instance. Un bail sur un onglet seul ne protège pas contre deux
ouvertures simultanées. Réserver avant de choisir ou d’ouvrir l’onglet ;
libérer après le résultat corrélé et la fermeture confirmée. Un résultat
déjà livré reste acquis si la fermeture échoue.

Si le budget de la connexion synchrone ne permet pas l’attente complète,
renvoyer `202` avec un identifiant de suivi, sans annuler ni remettre en
queue le travail. La même clé et le même contenu rejoignent le travail
existant (`202` en attente, `200` lorsque le résultat est disponible) ;
la même clé avec un contenu modifié reçoit `409`. Ne pas répondre `429`
pour une simple occupation : réserver ce code à une file effectivement
pleine, avec indication de délai. Une demande imbriquée issue du même tour
peut être différée dans la file mais ne doit jamais attendre
synchroniquement son propre créneau. Après rupture ambiguë, ne pas renvoyer
automatiquement : rapprocher reçu MCP, état du navigateur et trace de
fermeture avant la reprise. La file et l’identité des requêtes survivent au
redémarrage ; celui-ci ne recycle pas une tentative dont l’envoi reste
incertain.

L’implémentation `scripts/lib/chatgpt-mcp-fifo.mjs` réutilise le magasin
SQLite des continuations primitives. Le mode opt-in du serveur est
`CHATGPT_BROWSER_MCP_QUEUE_MODULE` : chemin absolu vers un module opérateur
exposant `createMcpBrowserLifecycle({browserInstanceId})` avec `runTurn`
(résultat et reçu MCP vérifié + onglet précis) et `closeTab` (reçu de
fermeture). Ce mode n’utilise pas le lecteur de l’interface de l’ancien
pont ; le module de cycle de vie, les permissions et le branchement du
profil Magistral restent à installer pour une mise en service réelle.

Tous les travailleurs d’une instance partagent **le même fichier SQLite**
et l’identifiant explicite `COGENTIA_HOSTED_BROWSER_INSTANCE` ; deux
fichiers indépendants ne constituent pas une exclusion. Une requête
requiert `X-Client-Request-Id` stable. Les limites sont configurables par
`COGENTIA_BROWSER_CHAT_QUEUE_LIMIT` (32 par défaut) et
`COGENTIA_BROWSER_CHAT_HTTP_WAIT_MS` (65 secondes par défaut). Le délai
d’exécution commence à la prise de la requête, pas à l’entrée dans la file :
`COGENTIA_BROWSER_CHAT_TURN_TIMEOUT_MS` (60 secondes par défaut).
Le client initial reçoit `504 browser_turn_timeout` avec le délai et la
référence de la requête si la connexion attend toujours. Si elle a reçu
`202`, le même POST et la même clé renvoient le même `504`, sans ouvrir
d’onglet ni renvoyer le prompt. Sous Magistral, la route doit rester épinglée
(`no_fallback_on_error`) afin de propager le statut et le corps.

L’adaptateur enregistre l’onglet avec `onTab` avant tout clic et respecte
le signal d’annulation. Le nettoyage dispose d’un délai distinct
(`COGENTIA_BROWSER_CHAT_CLOSE_TIMEOUT_MS`, 10 secondes). Une fermeture
confirmée libère la file. Si l’identité de l’onglet ou la fermeture ne
peuvent pas être prouvées, seule cette instance reste en attente de
rapprochement, sans renvoi aveugle ; les autres instances et fournisseurs
continuent. Un résultat tardif ne renverse pas le `504` déjà livré.
Pas de flux SSE dans ce mode.
Un travail `running` interrompu ou `uncertain` bloque volontairement
la file jusqu’au rapprochement des reçus par l’exécuteur ; un redémarrage
ne requalifie pas automatiquement un clic en échec.

Les tests du pont historique couvrent l’occupation, la réentrance, le conflit
d’idempotence et l’issue inconnue après interruption. Les tests du nouveau trajet (`node --test scripts/test-chatgpt-mcp-fifo.mjs`)
font aussi passer des POST HTTP concurrents par la file vers un adaptateur
MCP/navigateur simulé : admission pendant la fermeture du premier onglet,
ordre FIFO entre travailleurs, dédoublonnage par clé et sûreté au
redémarrage. Un test d’intégration supplémentaire assemble la FIFO HTTP et le cycle de vie MCP
avec un navigateur et un journal de retour simulés : expiration après soumission,
504 persistant malgré un reçu tardif, fermeture avec reçu distinct avant le
tour suivant, et rejeu idempotent sans nouvelle soumission. Ce test local ne
qualifie pas le comportement du fournisseur réel après expiration.
Le pilote isolé du 7 décembre a ensuite fait passer deux POST concurrents
par le vrai Magistral et le vrai ChatGPT : HTTP 202 initial pour les deux,
second travail en file, puis deux HTTP 200 avec deux reçus MCP distincts.
Le premier a rendu ALPHA en 28,4 s après sa prise en charge ; le deuxième
a rendu BETA en 38,0 s. Le journal vérifie l’ordre : clic et retour A,
fermeture A, ouverture et clic B, retour et fermeture B. Pas de lecture
de la réponse affichée ni de second clic pour récupérer le résultat.
La tentative précédente avait expiré avant le clic parce que l’interface
avait restauré un ancien brouillon ; le délai n’a pas provoqué un renvoi.

### Recette HTTP intégrée Magistral — 10 décembre 2026

Le correctif Magistral Inseme
[b990194](https://github.com/JeanHuguesRobert/inseme/commit/b990194ae4ae32f163aa0d73df82262cfcab584d)
préserve les réponses HTTP 202 sans comptabilisation d'une inférence
terminée ; la conversion legacy ne s'applique qu'au HTTP 200.

La recette opt-in lance le véritable pilote HTTP Magistral sur loopback,
avec un répertoire de travail temporaire, une carte et des identifiants
de test, le vrai serveur HTTP de la FIFO, le magasin SQLite et le cycle
de vie MCP avec fixtures de navigateur et de journal COP. Deno utilise
son cache existant et un périmètre réseau limité à 127.0.0.1. Aucun
compte fournisseur ni credential de production n'est utilisé.

```sh
RUN_MAGISTRAL_FIFO_INTEGRATION=1 node --test scripts/test-chatgpt-mcp-fifo.mjs
```

Si Deno n'est pas dans PATH, renseigner MAGISTRAL_TEST_DENO avec son
chemin. Les sept tests de base restent exécutables sans Deno.
Les deux tests supplémentaires couvrent les POST concurrents, le
202 et son absence d'estimation comptable, le conflit de clé,
la reprise avec la même clé après redémarrage du pilote pendant
l'attente, le 200 corrélé y compris via /v1/completions, le 504
après soumission, le retour tardif, la fermeture avant le prochain
tour et l'absence de repli sur le second fournisseur. Recette Fracta2 :
9/9 réussis ; le navigateur et les événements de restitution sont
simulés. Le redémarrage testé concerne le pilote isolé, non le service
Magistral de production. Il ne qualifie ni la permission du fournisseur
ni le comportement d'un navigateur réel après expiration.

### Recette HTTP intégrée Magistral — 10 décembre 2026

Le correctif Magistral Inseme
[b990194](https://github.com/JeanHuguesRobert/inseme/commit/b990194ae4ae32f163aa0d73df82262cfcab584d)
préserve les réponses HTTP 202 sans comptabilisation d'une inférence
terminée ; la conversion legacy ne s'applique qu'au HTTP 200.

La recette opt-in lance le véritable pilote HTTP Magistral sur loopback,
avec un répertoire de travail temporaire, une carte et des identifiants
de test, le vrai serveur HTTP de la FIFO, le magasin SQLite et le cycle
de vie MCP avec fixtures de navigateur et de journal COP. Deno utilise
son cache existant et un périmètre réseau limité à 127.0.0.1. Aucun
compte fournisseur ni credential de production n'est utilisé.

```sh
RUN_MAGISTRAL_FIFO_INTEGRATION=1 node --test scripts/test-chatgpt-mcp-fifo.mjs
```

Si Deno n'est pas dans PATH, renseigner MAGISTRAL_TEST_DENO avec son
chemin. Les sept tests de base restent exécutables sans Deno.
Les deux tests supplémentaires couvrent les POST concurrents, le
202 et son absence d'estimation comptable, le conflit de clé,
la reprise avec la même clé après redémarrage du pilote pendant
l'attente, le 200 corrélé y compris via /v1/completions, le 504
après soumission, le retour tardif, la fermeture avant le prochain
tour et l'absence de repli sur le second fournisseur. Recette Fracta2 :
9/9 réussis ; le navigateur et les événements de restitution sont
simulés. Le redémarrage testé concerne le pilote isolé, non le service
Magistral de production. Il ne qualifie ni la permission du fournisseur
ni le comportement d'un navigateur réel après expiration.

### Mise en service et retour arrière (FIFO MCP)

1. Conserver la déclaration du fournisseur hors du profil actif tant que le
   module autonome n’a pas été qualifié. Épingler la révision applicative et
   celle du profil. Vérifier séparément l’autorisation du canal, le mandat et
   le budget, l’accès au MCP local, l’instance de navigateur et le volume
   SQLite. Le pilote isolé n’est ni une autorisation du fournisseur ni un
   déploiement récurrent.
2. Démarrer l’adaptateur uniquement sur loopback, avec une clé lue depuis le
   service et sans l’écrire dans le profil ou le journal. Le faire en parallèle
   de la route existante : pas de modification des autres modèles. N’ajouter
   la route épinglée, sans repli, qu’après vérification du catalogue, de
   l’authentification et de l’accès au journal.
3. Depuis le client Magistral, lancer deux POST simultanés avec des clés
   distinctes, vérifier reçus corrélés et ordre, puis rejouer les mêmes clés
   sans nouveau clic. Déclencher séparément un délai après envoi d’un tour :
   vérifier le 504 au client, le reçu de fermeture ciblée, puis la prise du
   travail suivant. Confirmer que le délai n’affecte pas les autres routes.
4. Si une requête reçoit 202, reprendre avec le même POST et la même clé.
   Si elle reçoit 504, ne pas recréer automatiquement le travail. Si la file
   reste figée, retirer d’abord la route pour arrêter les admissions, puis
   rapprocher l’état SQLite et le reçu MCP avec l’inventaire de l’instance.
   Ne fermer qu’un onglet dont l’identité est encore vérifiable. Sans preuve
   suffisante ou outil de réconciliation qualifié, laisser la file arrêtée ;
   ne pas modifier la base pour forcer une reprise ou un renvoi.
5. Pour revenir en arrière, restaurer le profil Magistral précédent et
   vérifier les routes préexistantes, arrêter l’adaptateur et conserver la
   base et les reçus pour réconciliation. Aucun redémarrage ne doit annuler
   un résultat ou un 504 déjà rendu.

### Adaptateur de cycle de vie MCP

`scripts/lib/chatgpt-mcp-lifecycle.mjs` assemble le producteur d’une
continuation non assignée (la FIFO est le seul répartiteur de ces tours),
la commande John gouvernée, la lecture restreinte du journal COP et la
fermeture autorisée séparément. Il ne contient pas de raccordement
opérationnel par défaut. La composition exige l’admission du canal, du
mandat et du budget, puis les vérifie avant la préparation et tout appel
navigateur. Ne pas utiliser une configuration de test comme attestation
de permission.

Le mode `ensure_tab` avec `fresh_only: true` crée un onglet inactif neuf
à la racine ChatGPT. Un onglet vide déjà existant n’est ni sélectionné ni
inspecté ni fermé. Après création attestée, la FIFO conserve l’identité
de l’onglet, le numéro de continuation et la référence de création avant
un unique appel `submit`. Aucun retour n’est déduit du clic : la projection
exige un événement MCP natif lié causalement au reçu de retour, sur la
même continuation, tentative et liaison d’exécution. La fermeture ne
réutilise pas le signal du tour expiré et exige son propre reçu. En cas de
rupture ou de reçu de fermeture incertain, l’adaptateur ne recommence ni
le clic ni la fermeture. La reprise reste une opération de rapprochement.

`createCanonicalChatgptMcpLifecycle` (dans `chatgpt-mcp-lifecycle-cop.mjs`)
raccorde cette composition à l’admission ONA existante, au mandat et à
son budget signés, au journal COP et au transport local John. La
déclaration porte un mode spécifique à Magistral pour que le répartiteur
ONA ne soumette pas une seconde fois le même tour. La lecture est
limitée au sujet créé et contrôlée par l’engagement d’intégrité du
journal. Les droits effectifs sont revérifiés avant la réservation.

### Fermeture gouvernée et activation explicite de Fracta2

Le module `scripts/ops/chatgpt-mcp-fifo-fracta2.mjs` se charge via
`CHATGPT_BROWSER_MCP_QUEUE_MODULE` avec son chemin absolu. Il refuse
le démarrage en l’absence de `COGENTIA_MAGISTRAL_MCP_FIFO_ENABLE=1`,
des paramètres de canal et de la référence de permission vérifiée,
ou du mandat signé couvrant **séparément** `close_owned_tab`.
Le mandat `submit_prompt` seul ne l’autorise pas. Le démarrage ne
doit ni créer de mandat ni définir une permission fictive.

L’extension Chromium 1.0.19 crée une preuve éphémère au moment où elle
crée l’onglet. La preuve se perd à la reconnexion, au remplacement ou à la
fermeture de l’onglet et expire après quinze minutes ; une fermeture
ambiguë la consomme. La passerelle impose un bail pour la fermeture et
les opérations liées à la preuve. L’extension contrôle la même preuve
avant la saisie et le clic, et vérifie l’URL courante juste avant de
fermer. L’API Chromium ne rend pas atomiques la lecture de l’URL et la
fermeture ; l’identité de l’onglet est vérifiée séparément. John exige
le reçu COP de création exact avant d’exécuter la fermeture, puis
émet un reçu COP distinct à conserver dans la FIFO.

Déployer une version cohérente de l’extension, de la passerelle et du
MCP avant de configurer l’adaptateur. Vérifier ensemble les versions
et le fonctionnement des routes existantes ; ne pas utiliser l’ancien
script de déploiement épinglé à l’extension 1.0.18. Confirmer l’existence
d’une session de test dédiée à la restitution native et d’un mandat
admis, puis seulement qualifier le scénario réel 504 après envoi. Un
pilotage ponctuel, une prévalidation locale ou une fusion GitHub ne
sont pas la preuve d’une autorisation en service continu.

Pour préparer l’amendement sans modifier le mandat, utiliser
`node scripts/ops/jhn-chatgpt-turn-consent-cli.js --owned-close-plan`.
Il n’ajoute que l’opération `close_owned_tab` au mandat existant.
Le propriétaire peut générer un lien de décision avec
`--owned-close-request` depuis sa session SSH, puis l’approuver dans
son espace authentifié. Cela n’autorise pas à lui seul le canal du
fournisseur et ne démarre aucun service.

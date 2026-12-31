---
title: Cogentia
author: unknown
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-07-15'
last_modified_at: '2026-12-09'
license: CC BY-SA 4.0
language: en
document_role: source
document_kind: documentation
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
status: working-paper
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: '9e92563'
  origin_date: '2026-07-15'
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "strong"
---

# Cogentia

> *Cogito ergo sum.* *Cogentia ergo scimus.*

📖 **Start here →** [**COGENTIA.md**](COGENTIA.md) — first **why Cogentia**, then **how Cogentia works** (the five commitments; ~5 minute read).

Quick route:

- [Why Cogentia?](COGENTIA.md#why-cogentia) — cognitive dependence, effective capacity and the anti-capture purpose;
- [How Cogentia works](COGENTIA.md#how-cogentia-works) — the method, architecture and five commitments;
- [The Sovereign Digital Twin](research/cogentia-digital-twin.md) — the individual-scale architecture;
- [Agent-Resumable CLI](research/agent_resumable_cli.md) — the provider-neutral continuation protocol;
- [DHITL — Democratic Humans in the Loop](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md) — the political layer.

## Quick Orientation

- **Public web service:** [Cogentia Guide](https://cogentia.fractavolta.com/guide) (page d'accueil vérifiée le 13 novembre 2026). La route historique `/docs` retourne actuellement 404 ; suivi [#40](https://github.com/JeanHuguesRobert/cogentia/issues/40).

- [Magistral conversational adapters — current experimental status](docs/chatgpt-browser-openai-provider.md) — architecture, verified pilot and remaining production gates.

- [`AGENTS.md`](AGENTS.md) — **read before modifying this repository**; when working across repositories, also read the target repository's local `AGENTS.md`
- [`research/agentic_commit_transparency.md`](research/agentic_commit_transparency.md) — rule for AI-agent-assisted commits: mandate, provenance, human review, reversibility
- [`research/index.md`](research/index.md) — generated document catalog
- [`research/corpus-status.md`](research/corpus-status.md) — generated status, backlinks, and navigation checks
- [`research/agent_resumable_cli.md`](research/agent_resumable_cli.md) — continuation protocol
- [`research/cognitive_packets.md`](research/cognitive_packets.md) — packet layer above continuations

---

**Cogentia** is also the name of the integrated solution, with distinct reusable components and protocols; see the Principal's naming direction in [the identity document](COGENTIA.md#orientation). In the narrower repository sense, this repository provides the **cognitive infrastructure tooling** of a multi-repository public corpus that operationalizes the [DHITL](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md) AI Safety anti-capture proposal.

Cogentia provides computer assistance for individual and collective knowledge work. It combines deterministic software and AI-enabled tools to support activities such as research, writing, source navigation and task coordination. These technical capabilities are distinct from the outcomes achieved by users and the authority they retain over delegated work. See the [terminology convention](research/derived_products.md#human-activity-and-computer-assistance--terminology-2026-12-04).

One infrastructure, two scales — *I* and *we*:

- **`scripts/cogentia.js`** — the zero-dependency Node.js operational substrate. Version 2 now governs a multi-repository corpus end to end: registry loading, document and role classification, generated navigation, continuations, consolidation, Git/GitHub drift, local search and indexing, daemon-backed context retrieval, and agent-facing gateways. The historical v1 implementation is archived as [`scripts/cogentia.v1-history.js`](scripts/cogentia.v1-history.js).
- **Cogentia Personal** — the *individual* scale. A sovereign cognitive twin: Cogentia (memory + mandate + traces), Cogentigram (structured profile of the Cogentia), Cogentiscope (navigation surface). See [`apps/personal/`](apps/personal/) and [`research/cogentia-digital-twin.md`](research/cogentia-digital-twin.md).
- **Cogentia Commons** — the *collective* scale. The methodology of public, accountable, audit-trailed knowledge: GitHub-anchored, every objection a first-class contribution. It is **public by default, private by exception**: private or restricted community spaces are visibility modes for sensitive, strategic or patent-oriented exploration, not separate product cores. See [`apps/commons/`](apps/commons/), [`research/Cogentia_Commons_Working_Paper.md`](research/Cogentia_Commons_Working_Paper.md), and [`research/cogentia_commons_visibility_and_private_modes.md`](research/cogentia_commons_visibility_and_private_modes.md). The web GUI also ships as **`brique-cogentia-commons`** inside the [inseme](https://github.com/JeanHuguesRobert/inseme) platform (shared COP Event log + Supabase projection).

The CLI is the substrate both scales sit on; Personal and Commons are the two faces of the same cognitive infrastructure, applied to one person or to a community.

Cogentia implements **Layer 4** of the DHITL architecture (cognitive infrastructure, open to agents, auditable). It is the substrate on which Layer 5 — democratic deliberation reserved for living humans — operates.

The architectural axiom lives in [`marenostrum/DHITL.md`](https://github.com/JeanHuguesRobert/marenostrum/blob/main/research/DHITL.md). The method by which the proposal develops lives in [`barons-Mariani/research/second_method.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/second_method.md).



## Public Guide Web Interface & S7 Layered Retrieval (v2.4)

Cogentia exposes a public web interface and real-time streaming endpoint for corpus navigation and Q&A:
- **Public Guide Web UI**: [https://cogentia.fractavolta.com/guide](https://cogentia.fractavolta.com/guide) (Dark mode glassmorphism interface, EN/FR toggles, interactive S7 source badges).
- **Real-Time SSE Streaming**: Emits live progress events (`guide_status`, `guide_plan`, `guide_retrieval`, `guide_answer`, `done`) via `Accept: text/event-stream` over `POST /guide/chat`.
- **S7 Layered Retrieval**:
  - **Layer 1**: Deterministic S7 Alias Resolution (`barons-Mariani:research/potentics.md`).
  - **Layer 2**: Frontmatter Metadata Filtering (`document_role`, `searchable_public`).
  - **Layer 3**: `sqlite-vec` v0.1.9 1536-dimensional vector acceleration index (7,391 pure high-signal vector rows; 1,572 noise chunks pruned).
- **Fine-Grained Embeddings Delta Sync**: `cogentia embeddings export-cache`, `sync-plan`, and `import-cache` commands for 100% hash parity sync across workstation and production VPS nodes.

## The Continuation protocol

Cogentia's load-bearing technical contribution is `cogentia.continuation.v1` — a typed, validated, provider-neutral resumption point for CLI tools. The protocol is specified in [`research/agent_resumable_cli.md`](research/agent_resumable_cli.md). The earlier CLI implementation is preserved in [`scripts/cogentia.v1-history.js`](scripts/cogentia.v1-history.js); the current v2 system combines corpus governance with the indexed, daemon-mediated context layer agents use before issuing or resuming judgment-bearing work.

The soundness test is binding:

> Can the current AI agent be replaced by a human, or by another agent, without modifying `cogentia.js`?
> If yes, the protocol is sound. If no, it is contaminated.

It rides inside COP's `cop/continuation` Artifact (in `inseme/packages/cop-core`) as a profile — they are aligned by construction.

**Cognitive Packets** (v0.3, [`research/cognitive_packets.md`](research/cognitive_packets.md)) generalise the continuation pattern beyond the CLI: a transport-neutral **envelope + payload** structure that lets a continuation travel by copy or by reference across humans, AI agents, GitHub issues, prompts, and tools. The `cogentia.continuation.v1` object is the canonical payload of a packet whose `packet_kind = continuation` — no semantic change to the CLI primitive, only a clearer transport story. Five other payload kinds are defined: objection, hypothesis, decision, failure, routing.

## Layout

```
COGENTIA.md         # Entry-point document — the framework in five moves
AGENTS.md           # Shared operational baseline — read before repository work
scripts/            # cogentia.js — the operational CLI
research/           # Research-grade documents + index.md + corpus-status.md
prompts/            # Operational artefacts (designer + user prompts for the continuation protocol)
apps/
  personal/         # Personal Cogentia — sovereign cognitive twin (Vite + React + Supabase)
  commons/          # Cogentia Commons web GUI scaffold (work-in-progress)
```

## Quickstart with cogentia.js

For private KYS/AMI replies, use `node scripts/cogentia.js memory capture --stdin --json`.
See [governed memory capture](docs/memory-capture.md#cli-and-mcp-surfaces-282)
for stdin examples, MCP authorization, output privacy, size limits and exit codes.
Run `node scripts/cogentia.js memory capture --help` for the command's own help.

```bash
# From any of your registered repositories
node scripts/cogentia.js help                      # show all commands
node scripts/cogentia.js version                   # show the CLI version
node scripts/cogentia.js state --json              # show registered repos and policies
node scripts/cogentia.js agent start               # read-only start summary for humans/agents
node scripts/cogentia.js agent start --task "locality" --json # summary plus bounded orientation packet
node scripts/cogentia.js orient "locality" --json # focused corpus orientation packet
node scripts/cogentia.js status                    # compact corpus health table
node scripts/cogentia.js grep "exergy" --json     # full-text search over active markdown
node scripts/cogentia.js docs summary --json       # numeric corpus summary
node scripts/cogentia.js docs judgments --json     # list cases needing external judgment
node scripts/cogentia.js docs readmes inventory --repo <repo> --json # README facts
node scripts/cogentia.js docs readmes review --repo <repo> --summary --json # idempotent local review
node scripts/cogentia.js docs readmes review --repo <repo> --emit-continuations # evidence-backed review packets
node scripts/cogentia.js continuation list          # inspect active judgment requests
node scripts/cogentia.js corpus plan --json        # inspect generated navigation changes
node scripts/cogentia.js corpus apply              # apply the fresh generated plan
node scripts/cogentia.js corpus verify --strict    # verify generated views, gaps and drift
node scripts/cogentia.js git noise plan            # classify scratch/noise vs substantive edits
node scripts/cogentia.js corpus commit-generated   # dry-run generated-only commit plan
node scripts/cogentia.js issues export            # export consolidated GitHub issues markdown
node scripts/cogentia.js dashboard refresh --dry-run # preview file changes and publication
node scripts/cogentia.js dashboard refresh # refresh and publish public Markdown, JSON and HTML
node scripts/cogentia.js index estimate            # estimate corpus size, policy, vectors and spend
node scripts/cogentia.js index rebuild --json      # rebuild the local SQLite/FTS5 cache
node scripts/cogentia.js daemon --port 8790        # start the local daemon
node scripts/test-context-gateway.js                # verify public RAG and MCP boundaries
node scripts/guide-cli.js ask --q "..."            # ask the public Guide from CLI
node scripts/guide-cli.js advise --q "..."         # get advisory planning without execution
node scripts/guide-cli.js prewarm --q "..."        # emit semantic continuations for Guide queries
node scripts/guide-cli.js prewarm --questions docs/evals/guide-questions.json --dry-run
node scripts/guide-cli.js handoff --q "..."        # build a portable prompt for another agent
node scripts/guide-eval.js run --label current     # capture Guide answers for model/prompt evaluation
node scripts/guide-eval.js report --runs <a,b>     # compare Guide runs and prepare Codex review
```

For repository and nested `README.md` entry points, see
[README Topology and Maintenance](docs/readme-topology.md). It distinguishes
curated README prose from opt-in generated local navigation.

The CLI has zero npm dependencies. Node 20+ recommended. MIT-licensed.

Note: `docs` and `documents` are equivalent top-level commands in this version of `cogentia.js`.

## Run the apps (optional)

The web apps use pnpm workspaces + Turbo (matching the inseme monorepo pattern).

```bash
pnpm install                # installs both workspaces
pnpm personal:dev           # apps/personal on the default Vite port
pnpm commons:dev            # apps/commons on the default Vite port
pnpm dev                    # both via Turbo
```

Applications have their own Vite/Tailwind configuration and instance-specific runtime configuration. Supabase supplies the current managed data services; hosted instances may share a project. Fracta2 is our current principal application server, with publication through Caddy and existing Operium-managed runtimes. Netlify profiles are retained as optional legacy/auxiliary execution profiles, not as the ordinary Super Agile deployment path. See [current publication and auxiliary compute](https://github.com/JeanHuguesRobert/inseme/blob/main/apps/platform/docs/JHN_PUBLICATION_AND_AUXILIARY_COMPUTE.md).

## Research deliverables

All published documents live in `research/` and are catalogued in [`research/index.md`](research/index.md). Headline papers:

- **[Agent-Resumable CLI](research/agent_resumable_cli.md)** — *Externalized Judgment, Continuations, and Provider-Neutral Resumption for AI-Compatible CLI Tools.* The protocol paper. Defines `cogentia.continuation.v1`.
- **[Cognitive Packets](research/cognitive_packets.md)** — *An Envelope and Payload Format for Human–AI and Multi-Agent Cooperation* (v0.3). Generalises continuations beyond the CLI: envelope (kind-agnostic metadata) + payload (kind-specific content). Six packet kinds defined.
- **[Cognitive Packet Switching](research/cognitive_packet_switching.md)** — *A Protocol Layer for Routable Ideas, Continuations, and Agent Orchestration* (published source document v1.0). Extends the envelope/payload model into a switching/routing layer. Companion derived products: [HN-optimized form](research/derived_products/tcp_ip_for_ideas_hacker_news.md) and [Concept Situation Brief](research/derived_products/concept_situation_brief_cognitive_packet_switching.md).
- **[Concept Situation Briefs](research/concept_situation_briefs.md)** — *A Derived Product Category for Locating Ideas in Origin, Lineage, Neighborhood, Current Relevance, and Use* (published source document v1.0). Defines a new derived product category for orienting readers around a concept.
- **[Pipeline](research/pipeline.md)** — *From cognitive packets to source documents and derived products* (method note v0.4). The corpus's operational method: *pipeline on the surface, packet network in depth*. Self-applicative — the document follows the method it describes. Operational counterpart of *Discours de la seconde méthode*.
- **[Derived Products](research/derived_products.md)** — *Versioned Source Corpora, Situated Forms, and Publication Agents* (v0.2). Source ↔ derived split: academic papers, blogposts, parliamentary notes, social posts are *all* derived forms of equal status, each adapted to a specific scene. *Do not popularize from the academic paper; derive from the corpus.*
- **[Agentic Commit Transparency](research/agentic_commit_transparency.md)** — *Mandate, Provenance, Human Review, and Reversibility for AI-Assisted Corpus Work* (v0.1). Requires AI-agent-assisted commits to disclose the acting agent, principal, mandate, review status, and trace.
- **[cogentia.js — Tutorial and Near-Specification](research/cogentia_js_tutorial.md)** — generated v2 tutorial covering current corpus navigation, continuations, trails, GitHub issue packets, consolidation, and command reference. Sufficient detail to orient human and AI agents before operating on the corpus.
- **[Cogentia Commons — Method Packets](research/cogentia_commons_method_packets.md)** — *Method Packets, Continuations, and the Generative Corpus.* Infrastructure for producing, transmitting, criticising, and improving cognitive packets, method packets, and corpus-based continuations across humans, AI agents, tools, and repositories.
- **[The Sovereign Digital Twin](research/cogentia-digital-twin.md)** — Personal Cogentia: Cogentia, Cogentigram, Cogentiscope. The individual-scale foundation.
- **[Cogentia Commons Working Paper](research/Cogentia_Commons_Working_Paper.md)** — Commons methodology, formal specification. The collective-scale foundation.
- **[Cogentia Commons MVP Spec](research/cogentia_commons_mvp_spec.md)** — the v1 architecture for `brique-cogentia-commons`.
- **[Cogentia Commons Visibility Modes](research/cogentia_commons_visibility_and_private_modes.md)** — public by default, private by exception; private spaces as visibility modes for sensitive, strategic or patent-oriented exploration.
- **[Democratic AI Safety](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/democratic_ai_safety.md)** — the political thesis on which both scales rest (canonical in barons-Mariani).
- **[Agent Navigation Guide](docs/agent_context_server.md)** — meta-prompt for AI agents navigating the corpus.
- **[Context Gateway](docs/cogentia-context-gateway.md)** — governed public Markdown RAG routes, citations, visibility and deployment controls.
- **[MCP adapter](docs/cogentia-mcp.md)** — model-facing tools that call the daemon without direct SQLite or filesystem access.
- **[Connect MCP clients to Cogentia](docs/connect-mcp-clients.md)** — practical setup notes for local stdio, local HTTP and Fracta-hosted MCP clients.
- **[Agent Gateway invocation runbook](docs/agent-gateway-invocation.md)** — blackboard-routed action-plane invocation and Fractanet acceptance checks.
- **[Secret-safe operational inspection](docs/secret-safe-inspection.md)** — inspect credential metadata, presence and scope without reading or printing secret values.
- **[Trustable Digital Twin Agile Roadmap](docs/digital-twin-agile-roadmap.md)** — living roadmap for raising an owner-facing digital twin through traceable capability increments.
- **[The Knowledge Mesh](docs/knowledge_mesh.md)** — backlinks, trails, and Jekyll for human navigation.
- **[Corpus Portal](docs/corpus-portal.md)** — public HTTP access, source provenance, discovery and machine-readable representations. [Start reading](docs/corpus-portal-quickstart.md) · [Live portal](https://corpus.fractavolta.com/).

---
title: FractaVolta Guide Eval
author: unknown
affiliation: Institut Mariani / C.O.R.S.I.C.A., Corte, Corsica, France
date: '2026-07-02'
status: working-paper
license: CC BY-SA 4.0
language: en
document_role: source
document_kind: documentation
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: 44915c4
  origin_date: '2026-07-02'
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "explicit-metadata"
classification_confidence: "medium"
---

# FractaVolta Guide Eval

`scripts/guide-eval.js` captures comparable Guide answers so model changes can
be judged instead of guessed.

For day-to-day agent work, use the thin power CLI:

```bash
node scripts/guide-cli.js ask --q "Explain FractaVolta simply." --format markdown
node scripts/guide-cli.js advise --q "What should happen next on the Guide architecture?"
node scripts/guide-cli.js prewarm --q "What should happen next on the Guide architecture?" --dry-run
node scripts/guide-cli.js prewarm --questions docs/evals/guide-questions.json --dry-run
node scripts/guide-cli.js handoff --q "Comment une commune corse peut-elle commencer ?" --locale fr
node scripts/guide-cli.js handoff --q "Explain FractaVolta simply." --format json
node scripts/guide-cli.js handoff --q "Explain FractaVolta simply." --format packet
```

The CLI calls the same `/guide/chat` contract as the website and can target a
local or remote Guide with `--url`.

`advise` is the "the Guide tells more than it does" mode. It asks the Guide to
infer intent, propose a short plan, judge risks, state boundaries, cite public
evidence, and suggest a packet or handoff, while explicitly forbidding mutation,
publication, deployment, unbounded quota spend, private-data exposure,
impersonation, or final authority decisions.

`prewarm` is the retrieval-maintenance mode. It calls the Guide once, extracts
the planned public corpus queries from `context.guide_retrieval.queries`, emits
`embeddings search` continuations for those exact query strings, and can run
`scripts/semantic-search-worker.js` to fulfill them. Use `--dry-run` to inspect
the planned queries and commands without emitting continuations or spending any
provider quota. On deployed nodes, run it with the daemon's active
`COGENTIA_DATA_DIR`; for `fracta`, that is `/var/lib/cogentia`.

Handoff formats:

- `markdown`: human-copyable prompt for ChatGPT, Claude, Grok, or another
  visitor-selected agent.
- `json`: structured `guide_handoff` payload with question, Guide answer,
  sources, excerpts, authority notes, diagnostics, and return instruction.
- `packet`: experimental `cognitive_packet` envelope preparing future COP /
  continuation-compatible routing. It includes intent, authority, permissions,
  evidence, payload, reply route, and trace metadata.

The current handoff is intentionally not a continuation yet. It is an informal
or structured cognitive packet. A continuation is the stronger resumable
workflow form that can be added later when an external agent/tool result must be
validated and resumed by Cogentia.

The intended comparison has three lanes:

1. `legacy` / `current`: the deployed Guide profile (V2 flag off).
2. `v2` / `candidate`: the same questions through Agent John V2
   (`reasoning_loop_v2: true` on the request, or a process with
   `COGENTIA_REASONING_LOOP_V2=true`).
3. `Codex Review`: a human/agent diagnosis over the two captured answers.

Before flipping live V2, run **the same question file** against both lanes and
read the pairwise table (answer equality, source overlap, latency, whether the
V2 body is present). Equal answers with `V2 body = used` still count: they show
the adapter is a silent bridge.

Per-request A/B on one process requires `COGENTIA_GUIDE_ALLOW_V2_PROBE=true`
(does **not** by itself enable V2 for ordinary visitors). Then:

```bash
node scripts/guide-eval.js run --label legacy --legacy --progress
node scripts/guide-eval.js run --label v2 --v2 --progress
node scripts/guide-eval.js report --runs <legacy.json>,<v2.json>
```

For a new rollout, review the comparative report before enabling the global V2 flag. The historical Fracta2 cutover on 2026-10-01 is documented in [Retrieval Resilience and Loop V2](retrieval-resilience-and-loop-v2.md#2-guide-reasoning-loop-v2-cutover); do not replay the pre-cutover instructions as current state. See [Operium #45](https://github.com/JeanHuguesRobert/operium/issues/45), the cognitive packet owning both temporary V2 rollout flags (`COGENTIA_REASONING_LOOP_V2` and `COGENTIA_GUIDE_ALLOW_V2_PROBE`). Activation/qualification requires the packet's comparative evidence and applicable authority. Exit criterion: choose the qualified default, verify the live path and dispose of the temporary global/probe switches (remove, explicitly transfer, or justify a durable evaluation configuration). Actual deployed settings and receipts belong in the packet, not in this normative guide.

The review should decide whether quality changed because of model power,
retrieval, planner behavior, prompt shape, corpus coverage, language quality, or
visitor-facing expectations.

### Candidate structural anchoring

In the V2 candidate, the stage named `corpus.orient` calls the actual public
`cogentia_orient` capability before retrieval. It may prepend one canonical
excerpt only when `read_first` identifies an `explicit` or
`derived_structurally` source. A semantic candidate is still a retrieval hint,
not an assertion that the question has a canonical answer. A bounded profile
does not retrieve or prepend that excerpt when the path is outside its source
scope. The orientation receipt still records `read_first`. The anchor's
queries must not fill the retrieval window before the visitor's question.

The returned `context.guide_retrieval.orientation` receipt records the bounded
orientation; `context.guide_retrieval.s7` records whether that receipt produced
the source anchor. Review at least these deterministic cases alongside the
ordinary question set:

- `DHITL` → `marenostrum/research/DHITL.md`;
- `locality principle` → `cogentia/research/locality_principle.md`;
- `control/data plane separation` → `Inox/research/concepts.md`.

Run `npm run test:guide` for the local end-to-end contract. The test verifies
that each anchored source reaches synthesis before similarity-ranked material.

## Run

```bash
node scripts/guide-eval.js run --label current --progress
node scripts/guide-eval.js run --label candidate --url http://127.0.0.1:8791 --progress
node scripts/guide-eval.js run --label v2 --v2 --progress
```

The default question set is:

```text
docs/evals/guide-questions.json
```

Runs are written under:

```text
.cogentia/evals/guide/
```

The run file is created before the first question and rewritten after every
answer. During a long or interrupted run, inspect `complete`,
`completed_count`, and `results` in the newest JSON file to see how far the
evaluation got. `--progress` prints the current question id to stderr while the
JSON output stays machine-readable.

## Report

```bash
node scripts/guide-eval.js report --runs .cogentia/evals/guide/current.json,.cogentia/evals/guide/candidate.json
```

The report includes one `Codex Review` template per question:

```text
Best answer: current | candidate | neither | mixed
Did model power help: yes | no | partly
Main limitation: retrieval | planner | synthesis | prompt | corpus coverage | language | UI expectation
Recommended tuning action:
```

At first, fill the review manually. Once the rubric is stable, an optional
evaluator model can be added, but the first objective is to make the model
choice legible and auditable.

Each answer section also lists Guide retrieval diagnostics: planner source,
planned queries, semantic/cache/fallback flags, web-search state, sources, and
excerpt samples. Use those fields to decide whether a weak answer is caused by
model power or by retrieval/planner/corpus coverage.


### FBF: free-only Guide and a pinned synthesis benchmark (2026-12-28)

The historic 25 September legacy/V2 evaluation produced substantive public
answers, including both faithful and unsupported operational elaborations
([fidelity incident](../research/guide_confident_elaboration_beyond_source.md)).
The quality-first Magistral map preferred paid GPT-5.6-sol; the later
retrieval RCA documents exhausted OpenAI credits and OpenRouter fallback.
These are evidence of earlier capability, not proof of current service
quality.

In the existing explicitly selected `COGENTIA_GUIDE_SYNTHESIS_PROVIDER=openrouter_free`
mode, the **entire** Guide turn is now constrained: heuristic intent and
planning, local keyword/manifest retrieval, no paid web/embedding call,
one exclusive free synthesis attempt on a cache miss, no paid or agent
gateway fallback even if configured, including JSON and SSE. Only an
explicit `provider/model:free` model is eligible. Health distinguishes
configuration from the last observed synthesis outcome. Report provider
cost only if the response actually supplies it.

A bounded isolated loopback Reality Test against the real public daemon on
28 December found six sources for "Qu’est-ce que FractaVolta ?", but the
configured OpenRouter free model returned HTTP 401 and the result degraded
to an inadequate extractive answer. The tested credential equals the
startup credential of the deployed Guide; no credential value is
published. Trace `hct_e19b9387-b578-48d3-b5c9-e0c1aedc744e`.
Do not enable this failing route as the production default. The retrieval
also included irrelevant DNS/operational excerpts, so synthesis alone is
not the whole quality problem.

The existing authenticated John public Judgment recipe
`cogentia-internal public-judgment-v1 guide-fractavolta-intro`
is a **fixed internal evaluation**, not a new public Guide capability.
It uses two short, pinned public excerpts from FractaVolta revision
`b354fa90d21204d9ef3d91c76106082232f21386`, a bounded single GLM-4.7-Flash
inference and the existing COP native pool. Its typed answer is a candidate:
citation-ID validation does not certify semantic fidelity. No arbitrary
visitor text, tool execution, provider choice or new budget is admitted
by that recipe. The receipt must contain measured tokens and Neurons.
The actual deployed runtime must load the reviewed recipe before it is
invoked. Public service synthesis still requires its own authority;
the current Guide semantic mandate only permits public query embeddings.
Do not reuse John's host mandate as authority for visitors or silently
change the existing service grant.

Follow the existing packets #195/#337 and Operium #87. Qualification of
the recipe via the mock provider is distinct from a real Cloudflare
response and from restoring the public Guide. Next compare the measured
candidate to the source passages, then qualify the public service route
and retrieval separately under explicit bounded service funding.


### First native benchmark observed; resident route not yet qualified

On 28 December the existing Living Code recovery loaded Cogentia
`01906cfb`, Inseme `d71b554f`, Inox `b64da638` and Operium `52ed80c7`.
The MCP restart is observed at 08:26:03 UTC, new PID 999229, health with
all four startup revisions, and the public Carnets JSON endpoint returned
HTTP 200. The initiating host connection lost its terminal return during
recovery; independent readback verified convergence. The resident
Magistral process was not restarted by this action.

The fixed internal recipe ran once using the already reviewed **in-process**
Magistral port, not the resident HTTP service. Cloudflare HTTP 200,
641 prompt tokens + 512 completion tokens = 1153 tokens,
22.16230010986328 Neurons provider-reported, 10.179 seconds elapsed.
COP receipt `cop:event:5afc8e67-e79d-48a7-83d3-0237253b7ad0`,
host trace `hct_9c079738-4b7f-4697-ba09-5fb2c6696b01`,
accounting verified. One tool call, finish reason tool_calls, but the
projector returned invalid_candidate. It does not expose the rejected
arguments; the exact validation failure is not established. The output
cap was reached; do not assert that this proves truncation. No second
attempt, no answer published, no new service authority. Compare future
native evaluation with the same two sources and record bounded diagnostic
of invalid output; do not turn a successful provider call into a quality
pass. The resident service route remains the target specified in
[cogentia-magistral-boundary.md](cogentia-magistral-boundary.md).

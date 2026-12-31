---
schema: cogentia.agent_skill/v1
id: cogentia.cogentia-mcp
version: 6
status: "working-paper — experimental"
author: unknown
affiliation: unknown
date: 2026-12-21
last_modified_at: 2026-12-31
license: CC BY-SA 4.0
language: en
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/skills/cogentia-mcp/SKILL.md
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
classification_source: cogentia.js
classification_version: "1"
classification_rule: skill-procedure
classification_confidence: strong
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
name: cogentia-mcp
title: Cogentia MCP bootstrap
description: >
  Bootstrap a Cogentia MCP session, discover the actual tools and canonical instructions,
  distinguish identity from authority, and resume work only within the effective mandate.
effects: read_only
governance:
  minimum_mandate: read_public
  may_disclose: false
  may_resolve_without_mandate: false
  may_widen_authority: false
  trace_minimum: material
sources:
  - instructions/AGENTS.shared.md
  - docs/agent-skills-contract.md
  - docs/navigation-assistant.md
  - docs/continuations_and_cognitive_packets_for_agents.md
  - skills/continuation-handling/SKILL.md
  - scripts/lib/cogentia-mcp-core.js
---

# Cogentia MCP bootstrap

This Skill is a method, not a mandate. Use the Cogentia server selected for this task; do not silently substitute another connector or private route. A qualification-only task stays read-only.

## Choose the shortest useful path

For ordinary usage (including a new reader without an account or a Twin), start
with the person's actual question or task. Use the existing public search,
orientation and source-reading capabilities directly; do not make a developer
bootstrap, full catalogue inspection or OAuth identity probe a prerequisite for
public reads. Retrieve only the context needed, read relevant passages, answer
in the user's language and cite the sources. Explain an unavailable source
rather than silently replacing it. For users without a connected MCP, the
existing [Avec votre IA](https://cogentia.acorsica.org/assistants.html) page gives
a copyable public context, and the [Guide](https://cogentia.acorsica.org/guide.html)
is available in the browser. The public Corpus navigation and source links are
also usable independently of these assistant surfaces. None of these paths
establishes a personal identity or creates a Twin.

For development, supervision, qualification, or resuming durable work, use the
following existing playbook as needed:

1. Inspect the tools actually available in this client. Use `cogentia_agent_start({})` or `cogentia_views_snapshot({limit:1,include_remote:false,no_store_probe:true})` when the operational situation matters. Do not dump private context. A successful public call is not proof of OAuth, private access, or authority.
2. Read the current [shared constitution](https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.shared.md), local instructions and applicable policies. Use `cogentia_skill_list` and `cogentia_skill_get` to load only methods needed. If MCP is unavailable, use an authorized public read of the canonical Corpus; never infer private access or pretend a tool ran.
3. When authenticated identity is relevant, use `cogentia_identity` if exposed and the user wishes to authenticate. Distinguish authenticated Principal, client registration, logical agent, Twin, destination context, effective mandate and budget. A client name, OAuth scope, Skill or tool listing does not grant authority. Do not request tokens or invent a missing identity. Report any unknown or missing evidence.
4. For a continuation, load `continuation-handling` and inspect the durable work reference, eligibility, assignment, mandate, budget and claim. Use the actual exposed signatures. Prepare a candidate result without claiming authority. Only an admitted, explicitly commissioned worker submits a result through the existing claim-fenced path; a receipt proves observation, not acceptance, resolution or delivery. Do not emit, claim, resolve, delegate or execute an act during a read-only qualification.
5. Report separately: transport and tool discovery, public read, authenticated identity, admissible mandate and budget, performed effect, durable receipt, and remaining blocker. An auth challenge, stale catalogue and COP refusal are different diagnoses. Never report success beyond the observed evidence.


## Personal browser capability discovery

For an authorized personal browser task:

- Load the hosted-browser-fracta Skill.
- If the native client can only list/read tabs, discover our registered browsers
  before reporting inability to prepare a draft. The canonical read convenience
  call is `cogentia_john_run({prompt:"List registered browser instances",capability:"browser.navigation.instances",read_arguments:{},exposure:"read_only"})`.
  Let the authenticated transport supply its mandate and default canonical read
  budget; do not guess mandate labels or override the budget unnecessarily.
- Inspect the selected instance and tab through
  browser.hosted.inspect.
- Distinguish transport limitations, provider availability,
  authenticated identity and effective mandate.
- Do not infer global incapacity from the limitations
  of a single connector.
- Do not widen authority or bypass provider controls.

## Cooperative working-memory discovery

For browser-based agent cooperation or an authorized attention-coordination task,
load the [Cognitive Navigator operating rules](https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.policy-execution.md#cognitive-navigator-operating-rules--principal-decision-2026-12-23-341)
and the [cooperative working-memory pilot](https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/navigation-assistant.md#cooperative-working-memory-pilot--2026-12-23-341).
Use the existing host-process capability if actually exposed and admitted;
this bootstrap Skill remains read-only. At material checkpoints the working agent
maintains its own qualified cell through the separately admitted effect route.
The pilot documents exact tab
lookup, compact contributed-cell briefs and separately authorized patches.
Do not attempt to hydrate provider conversation contents or invent the
current conversation URL to obtain a cell.

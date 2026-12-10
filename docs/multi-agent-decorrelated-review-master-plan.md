---
title: Multi-Agent Decorrelated Adversarial Review Engine Master Plan
author: unknown
affiliation: unknown
date: '2026-07-25'
last_modified_at: '2026-12-10'
license: unknown
language: en
status: working-paper
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/multi-agent-decorrelated-review-master-plan.md
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: c6fa4a4b
  origin_date: '2026-07-25'
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
document_role: "operational"
document_kind: "documentation"
visibility: "public"
lifecycle_state: "active"
classification_source: "cogentia.js"
classification_version: "1"
classification_rule: "documentation"
classification_confidence: "medium"
---

# Multi-Agent Decorrelated Adversarial Review Engine Master Plan 📜🤖🛡️
**Architectural Blueprint for Multi-Model Adversarial Audits & Local CLI Router Interoperability**

> **Goal**: Establish a robust, multi-agent decorrelated review pipeline (`node scripts/run-decorrelated-reviews.js`) that enforces the *Protocole Minimal de Revue Ciblée* ([`review_protocol.md`](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/review_protocol.md)). This pipeline dispatches paper drafts to independent AI models (**Grok**, **Claude**, **Kimi**, **ChatGPT**) via both local CLI launchers (`grok.bat`, `kimi.bat`, `claude-anthropic.bat`) and the **Magistral AI Router Boundary**, collecting standalone 9-point critique files and serving a Human Decision Integration Report for author arbitration.

---

## Extension to ongoing Twin work — Principal direction, 2026-12-09

The Principal wants to connect their own Claude account (Anthropic) to John
soon, alongside their existing ChatGPT interface. The initial preferred
role of Claude is to **comment on work primarily carried out with ChatGPT**.
This extends the Redactor/Reviewer method from documents to research,
architecture, implementation, operational evidence and other governed work.
It is a role allocation within the same Personal Twin, not a second Twin,
not a permanent model-specific capability restriction and not a requirement
for every act to be approved by two models.

**Principal clarification, 2026-12-09 — role allocation, not rank.**
Claude is not an inferior agent to ChatGPT. Reviewer is its initial
functional assignment, reversible when the need arises. The same agent
may produce on one work item and review another; the allocation may be
reversed or distributed among other agents. Keep Principal, TwinRoot,
logical agent, provider/client/session, role, applicable mandate and work
assignment distinct. Role allocation is not an authority grant, and
a narrower current mandate is not a permanent hierarchy of providers.
The producer/reviewer separation applies to the actual review checkpoint,
not to model brands. A genuine human decision conveyed through any
interface has the same Principal; distinguish the provenance of that
decision from an autonomous agent action. The existing web consent
surface's direct-session contract is not a general hierarchy of clients.
This clarification itself issues no mandate.

### Preferred roles of John's assistants — Principal decision, 2026-12-10

The Principal explicitly defines the current preferred roles of the
assistants of the John Personal Twin (`principal:jhn`, `twin:jhn`):

| Assistant | Preferred role |
| --- | --- |
| ChatGPT | Producteur principal (primary producer) |
| Claude | Reviewer |
| Mistral | Non affecté (unassigned) |

**Operational allocation:** adaptable by John according to needs and
applicable mandates. These are preferences for the current organization
of the Twin, not ranks or permanent provider specializations. John may
adapt particular work assignments within existing authority; a change
to the Principal's standing preferences remains a decision of the
Principal. An unassigned assistant has no preferred role yet, which
does not preclude a later authorized assignment.

The Principal's original formulation, expressed in the conversation of
10 December 2026:

> En tant que Principal, je définis les rôles préférentiels suivants :
> ChatGPT : Producteur principal ; Claude : Reviewer ; Mistral : Non affecté.
> Répartition opérationnelle : adaptable par John selon les besoins et les
> mandats. Inscris cette politique dans le Corpus, sans extension implicite
> des mandats.

This dated decision is the current organizational reference for John.
It distinguishes preferred role, applicable mandate and particular work
assignment. It neither issues nor extends a mandate, enrolls a client,
allocates a budget, nor dispatches work. The candidate reviewer defaults
of the historical preparation CLI below do not constitute an assignment
of Mistral or a decision overriding this policy. Future agents must
consult this versioned decision rather than infer preferred roles from
provider names, historical prompts or test fixtures.

### Near-term provider portfolio — Principal decision, 2026-12-10

The Principal explicitly prioritizes **ChatGPT, Claude and Mistral** as the
near-term operational conversational-provider portfolio. Codex remains an
optional, replaceable handler, not a required component, default producer,
or automatic fallback for this portfolio. This complements rather than
changes the preferred roles above: ChatGPT primary producer, Claude
reviewer, Mistral unassigned until a governed work assignment is made.

Qualify both directions independently for each of the three providers:
(1) use of Cogentia's capabilities through the unified MCP with verified
client identity and effective COP authority (#325/#368/#342), and
(2) mobilization of conversational judgment through Magistral and hosted
browser CPS with directly admitted MCP results (#330/#335). Reuse the same
continuation, accounting and transport contracts rather than introduce
provider-specific authority systems. No silent fallback after a possibly
delivered request. A preferred portfolio is not an entitlement to use a
provider, nor an enrollment, mandate, budget, or assignment.

On 10 December, both existing outbound tunnels passed real connected-client
calls with the Codex assistant neutralized (#370). The remaining observed
Codex selections are Magistral's local ACP route, a Codex fallback entry
in the deployed map, and the historical Guide gateway model default.
Treat those as migration targets, not evidence that every Guide call uses
Codex. First qualify replacements and any public Guide workload separately;
then remove mandatory/default Codex selections and preserve an explicit
opt-in adapter only where useful. No withdrawal of an existing live route
until its replacement is qualified. Embedding providers are a separate
capability, not part of this conversational-role decision.

Initial proposal for the workflow: the primary working agent records a
versioned result or checkpoint; the Reviewer receives a bounded, attributable
review packet referencing the objective, relevant sources, change and actual
evidence. It returns independently reasoned findings, questions, alternative
approaches or no findings. The working agent assimilates actionable critique,
records dispositions and verifies corrections. The Principal arbitrates
substantive decisions that require human authority. The Reviewer role itself
confers no authority to alter the reviewed source or execute external effects.
Different model families may improve decorrelation; actual independence and
useful review yield must be evaluated rather than assumed. Do not make
routine reviews a blocking gate or produce comments merely to fill a report.

The first Reality Test should be the Principal's own Claude conversational
account independently enrolled through the unified MCP identity path, then
one useful review of a real, versioned work checkpoint. The two interfaces
resolve to the same Principal and TwinRoot, with independently attributable
connection and agent identities and applicable mandates. Reuse the existing
Reviewer contract (`prompts/reviewer.md`), COP continuations and review
artifacts; do not create a parallel memory or orchestration system. The
first review may be initiated manually from Claude; autonomous dispatch and
recurring review are later extensions, not implied by connecting the account.

OAuth integration belongs to [#325](https://github.com/JeanHuguesRobert/cogentia/issues/325)
and independently authenticated installations to [#368](https://github.com/JeanHuguesRobert/cogentia/issues/368),
with the multi-agent Twin gateway in [#342](https://github.com/JeanHuguesRobert/cogentia/issues/342).
The 4 December checkpoint records a Claude OAuth client candidate but not
verified live enrollment. No Claude connection, review execution or expanded
mandate is claimed by this design note.

---

## FBF and asynchronous review delegation — 2026-12-09

The historical runner could manufacture an offline review labelled with a
provider name, including conclusions unrelated to the requested document.
It also invoked the router with a mismatched request shape. Those generated
texts are not evidence of provider inference. The runner is now a
preparation-only interface: it emits two independently addressed requests
against the same immutable Git revision and file hashes, defaults to Claude
and Mistral as candidate reviewers, never makes provider calls, and leaves
the integration findings empty. The old implicit synchronous invocation and
offline/CLI fallback are retired. Existing historical review artifacts are
not silently rewritten; their provenance must be checked before using them
as independent evidence.

The next execution owner is #330 (CPS/ONA and hosted-browser adapters),
using #335 as the ChatGPT instance and #342/#325/#368 for MCP identity and
return. The following is the target workflow, not a claim of deployment:

1. ChatGPT prepares an exact work checkpoint and bounded review requests.
2. The canonical dispatcher resolves each candidate against a qualified,
   authorized provider/channel, assigns separate continuations and reserves
   the applicable budgets.
3. Independent reviewers receive the same evidence, without the other review.
4. The reviewers return their results via the canonical correlated MCP/COP
   channel; existing CPS validates receipts, settles and wakes the parent.
5. The producer confronts the reviews, records dispositions, corrects and
   verifies. Human arbitration remains for decisions requiring it.

The preparer does not mint a claim, continuation, mandate or provider
identity. A candidate task_ref is a stable correlation key, not an actual
assigned continuation. The two requests must stay pending until a trusted
dispatcher qualifies and assigns them. No automatic fallback after an
ambiguous submission. No provider name inferred from the requested model.

### Preparation CLI

```bash
node scripts/run-decorrelated-reviews.js \
  --repo . --repository https://github.com/JeanHuguesRobert/cogentia \
  --revision "$(git rev-parse HEAD)" \
  --work-ref https://github.com/JeanHuguesRobert/cogentia/issues/72 \
  --file scripts/run-decorrelated-reviews.js \
  --file test/decorrelated-review.test.js
```

The JSON result has status prepared_not_dispatched, two awaiting_assignment
requests and an empty integration report. Source material is referenced by
commit and hash, not copied into a prompt. The source repository must match
the local Git origin; this alone is not proof of permission to disclose.
Run `node --test test/decorrelated-review.test.js` for the local regression
tests. #357 owns the end-to-end Reality Test, including actual provider
identity, independent results, dispositions and verification.

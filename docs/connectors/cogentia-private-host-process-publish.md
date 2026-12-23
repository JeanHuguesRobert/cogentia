---
title: "Cogentia Private host process connector schema publication"
author: "Cogentia contributors"
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: 2026-11-06
license: CC BY-SA 4.0
language: en
status: working-paper
document_role: source
document_kind: runbook
visibility: public
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: conversation
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "issue-300-connector-schema-drift"
  origin_date: 2026-11-06
  derived_from:
    - research/integration/coding_super_and_navigation_extension_architecture_review_2026-11-06.md
review:
  status: unreviewed
  reviewed_by: []
---

# Connector schema parity for Cogentia host process tools

ChatGPT's connected Cogentia_Private tool rejects `execution_mode:super` at client argument validation (`Additional properties are not allowed`). Its observed command and timeout limits (4096 characters, 15 seconds) also differ from the source MCP (32768 characters, 120 seconds). This is a tool publication drift, not a Unix or COP grant error.

`node scripts/ops/export-cogentia-private-host-process-schema.js --write` creates the source-derived canonical definition in `docs/connectors/cogentia-private-host-process-schema.json`. It is an export, NOT a plugin manifest or an authorization grant. `node scripts/ops/check-connected-host-process-contract.js --strict` compares this source with the dated observed tool signature and intentionally fails until the live connector is reconciled. The observation fixture must only be updated after an actual live connector readback.

The connector publisher must determine whether the narrower contract is intentional. If it is, document it as a restricted normal-only interface and publish a separately governed super interface if appropriate. Otherwise republish the canonical tool schemas through the actual plugin publication mechanism. Restarting the MCP server or pushing to GitHub alone will not necessarily refresh ChatGPT's already registered tool definitions.

## Reality-test acceptance

1. From a new ChatGPT connector tool declaration verify both host-process tools accept `execution_mode:super` and intended command/timeout bounds. Don't assume that merely seeing source changes implies updated connected tools.
2. Test `cogentia_host_process_prepare` with harmless `id -un`, `execution_mode:super`, only in EXPOSE mode. Verify `phase:EXPOSE` and an effect hash DIFFERENT from the normal-mode hash; no command execution.
3. Test a privileged effect only after a genuinely Principal-issued, independently verified, payload-bound one-use authorization and a canonical COP budget reservation. Reject a normal grant used for super and reject replay.
4. Then update the dated observed schema fixture, run the contract parity check and close #300. The source-level tests alone cannot close the connected-client incident.

**Security:** never hide an unadvertised parameter inside `command`, `provider`, or another accepted field, contact the broker directly without a legitimate grant, or forge a Principal-issued authority. Independent human approval and a valid plugin schema are different prerequisites.

## Live server verification — 2026-11-07

Fracta2 `mcp-cogentia.service` and `cogentia-private-tunnel.service` are active. `tunnel-client doctor --profile cogentia-private --explain` reports the MCP target `http://127.0.0.1:8791/mcp`, HTTP 200, and `RESULT ok`. A **local authenticated** `tools/list` request to this live target (the tunnel's exact upstream) returned HTTP 200, 86 tools, including BOTH `cogentia_host_process_prepare` and `cogentia_host_process_run`. Both live declarations expose `execution_mode.enum=[normal,super]`, `command.maxLength=32768` and `timeout_ms.maximum=120000` — matching the exported source schema. No bearer token was printed or stored in this document. This establishes **source and live MCP server parity**; the known ChatGPT tool signature remains frozen at `command=4096`, `timeout_ms=15000`, no `execution_mode`.

A subsequent local MCP `tools/call` prepare-only reality probe was blocked by the current tool execution boundary, with no verified result. Do not claim that the super preparation call itself has succeeded. A separate ChatGPT connector refresh and new tool-schema readback is required.

Current OpenAI guidance for a custom MCP connection: go to ChatGPT **Plugins**, open the connected Cogentia Private app, select **Refresh** to fetch updated tool schemas and review changes, then start a fresh conversation for the affected test. Depending on workspace/app publishing type, refresh can require app-management permissions; published Business apps may need to be recreated and republished, Enterprise/Edu admins can review refreshed action definitions. Do not recreate or disconnect this working tunnel unless the app settings specifically require it. Authoritative references:

- https://developers.openai.com/plugins/deploy/connect-chatgpt
- https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt
- https://developers.openai.com/api/docs/guides/secure-mcp-tunnels

After Refresh, verify that the actual **ChatGPT-connected** `cogentia_host_process_prepare` and `cogentia_host_process_run` both expose the optional `execution_mode` argument; this validation must happen on the client, not from the repo. Then test a harmless super EXPOSE proposal with no execution. COP-verified issuer, effect-bound grant and budget remain independent prerequisites for any privileged `run`.

## Recovery across process loss — 2026-12-23 (#108)

For an already commissioned multi-turn work, retain its existing
`work_ref` and choose a unique `work_turn.id` before submitting an act.
The caller may wait synchronously or set `wait_timeout_ms`; waiting is not
part of the act's identity. After a lost response, repeat the same turn
and arguments under the same admitted identity, with the current authority
checks. A committed turn receipt is returned without executing the command
again. If the act was claimed but its terminal receipt was not committed,
the result remains pending or requires reconciliation, not a second dispatch.
An accounting receipt hash alone is not the complete provider output.

The actual connected private MCP declaration observed on 2026-12-23 exposes
`work_ref`, `work_turn`, and `wait_timeout_ms` in host_process_run and the
semantic work_turn tool. This is schema availability, not evidence that
a given client automatically reconnects or retries the same turn.
The regression test in john-commission-existing-work.test.js uses
disposable signed fixture stores and real Unix child processes, with two
SIGKILL boundaries on either side of turn receipt persistence.

The ordinary direct standing route still uses a fresh random key when the
caller does not request durable identity. A lost reply on that legacy route
cannot be made safe by blindly repeating the command.

### Direct standing act identity

The optional tool argument `submission_key` now opts into the existing COP
governed-dispatch journal in the canonical authority store, without creating
a work assignment or child allocation. Choose and retain the key before
sending the first request (1–128 ASCII letters, digits, dot, underscore,
colon or hyphen). It is scoped to the verified Principal, actor and
capability. Normal standing execution only: do not combine this option
with work_ref, a separate effect grant or super. The journal binds the
exact effective arguments and current mandate version, reserves one step,
and serializes dispatch intent before the provider may run.

Repeat the same key and arguments under the same verified current authority
to retrieve the committed result, including the original trace, with
`duplicate:true`. A changed payload or mandate version conflicts; a prior
dispatch intent without a committed result requires reconciliation, never
a second provider call. If the process disappears between intent and
provider invocation, the state is conservatively uncertain as well.
A restricted provider observation retains the bounded result (including
stdout/stderr) by explicit opt-in; ordinary calls do not change their
output retention policy. The budget settlement contains only its existing
hash-bound evidence. Replay needs no additional budget reservation.
A shell judgment request is returned in the result with
`continuation_status:not_emitted_requires_separate_admission`; legacy
automatic emission is a distinct effect, not part of this receipt.

The existing two process-death tests in john-standing-mission-authority.test.js
exercise real Unix effects, exact retrieval and refusal of replay across
SIGKILL before and after the provider result is committed. A separate
concurrency test verifies one dispatch, payload conflict, exhausted-budget
replay and revocation. No new mandate or store. The exported schema is
source-derived; an actual connected client must expose the new argument
before using it. See #295 and #108.

### Packet transport of an existing commissioned turn (#108)

POST the following projection to the existing `/cop/packet` ingress on
the canonical MCP service. The new envelope discriminator selects the
existing semantic `cogentia_work_turn` capability; it is not a second
work protocol or an admission request. For example, with an already
commissioned semantic work and its reviewed Unix route:

```json
{
  "envelope": {"kind":"cop.work.turn/v1","id":"transport-example"},
  "payload": {
    "work_ref": "<canonical pkt-mcp-UUID of existing commissioned work>",
    "work_turn": {"id":"act-example","kind":"act"},
    "capability":"host.process.run",
    "arguments":{"target":"node:fracta2","provider":"unix-process",
      "execution_mode":"normal","timeout_ms":10000,"command":"hostname"}
  }
}
```

Use the existing authenticated JHN transport and responsible-agent
identity; in the HTTP sender pass an explicit caller-selected
`bearerToken`, `actor`, `principal` and `mandate` to the known
authorized destination. The packet may not specify a credential, a new
authority, an arbitrary tool or an outbound return destination. The
canonical Core and work dispatcher recheck assignment, scope, current
mandate, exact arguments and budget. No new store, task, allocation,
capability grant or scheduler is introduced. Work-turn arguments use the
existing semantic schema, not the legacy flattened host-process schema.

An authenticated caller can repeat the same `work_ref`, `work_turn.id`
and effective arguments under the existing authority after a lost reply.
The envelope's transport id may change. The packet projection requires
the canonical `pkt-mcp-UUID` identity, not a GitHub issue or other mutable
work lookup alias. The durable turn receipt is
returned in `cop.work.turn.yield/v1` with its exact upstream transport id;
the original canonical packet and turn identity are checked by the sender.
`status_scope: "work_turn"` explicitly scopes solved/failed (and sender
completed/failed) to this turn, not the underlying Cognitive Packet.
Use the canonical receipt's `work_complete` and, when present,
`packet_status` without inferring closure from transport completion.
Returning a receipt does not establish assimilation at Ithaca. A pending, denied,
conflicting or uncertain act without a verified receipt is not a
successful handoff. No automatic alternate dispatch or legacy mock/queue
downgrade after ambiguous transport; no automatic outbound Yield emission.
The standalone legacy listener does not own this canonical dispatcher and
rejects this packet rather than treating it as a new John request.

Reality Tests: real loopback sockets with loss of the response *after*
the existing canonical turn receipt is committed, exact receipt recovered
via repeated packet and MCP call without any extra journal event, changed
arguments rejected, forged auth refused, no automatic remote return.
Existing process-death tests qualify the shared commissioned work
backend. This is a first governed packet projection, not a claim that the
generic historical `john.request.handoff` receiver is authenticated or
durable, nor that arbitrary inbound Yields can be committed. A legacy Yield
now fails explicitly rather than being misinterpreted as a new request.
For existing assigned continuation results, retain the canonical
`cogentia_continuation_result_submit` admission and result binding.

## Standing mission and exact-grant invocation — 2026-12-09

Reality test during the Cogentia launch dogfooding (#285, #356): the normal
host-process surface successfully admitted both a full minted effect grant
passed programmatically without reconstruction and a standing mission
without a per-effect grant. In the standing case, omit both the optional
`mandate` and `side_effect_authorization` arguments: the authenticated
transport resolves its own mandate label and the server verifies the
canonical signed JHN root mandate and settles its COP budget. The root
mandate reference is not the transport label. When an individual effect
grant is required, pass the returned complete grant object unchanged,
including its packet and accounting fields. Do not copy only selected
fields or rebuild it from prose.

The DNS readback for cogentia.acorsica.org succeeded on the standing
route, reported UNCHANGED, and settled the v10 canonical budget. The
privileged super path remains independently governed. This clarification
changes discovery metadata only; it does not weaken any admission check.

# P0 MCP Events probe (#330)

Experimental, disabled by default. This is a one-notification transport test,
not the CPS scheduler or a public work-triggering tool. The current supported
pilot is the existing admitted `principal:jhn` / `client:chatgpt` relation.

## Reproduction

Run `./scripts/ops/probe-mcp-events.sh` in the canonical checkout. It installs
the locked dependencies into a temporary directory, runs synthetic SDK, OAuth,
CPS and private-store tests and removes the installation. The existing MCP
Tasks tests are separate. A real ChatGPT callback and end-to-end wake are not
proved by the fixtures.

## Activation boundary (not yet qualified)

The app-owned `scripts/ops/check-mcp-release.js` prepares this locked runtime
bundle in a fresh Operium `.convergence-*` candidate with `npm ci --omit=dev
--ignore-scripts` and checks the SDK imports. It does not activate the probe.
Use the existing authorized Operium release and configuration mechanism. Do not
install into the shared symlinked root node_modules or alter a running release.
The runtime is inert unless `COGENTIA_MCP_EVENTS_PROBE_ENABLED=1` is explicitly
configured, with a unique, operator-chosen `COGENTIA_MCP_EVENTS_PROBE_ID` (8–80
letters, digits, hyphens or underscores). Existing Supabase native OAuth,
instance_config admission and JHN operator authentication are required. No new
provider credentials are required. Qualify the integrated runtime before enabling.

The service opens `/var/lib/cogentia/mcp-events-probe/subscriptions.sqlite`
(directory 0700, database 0600, service-owned). It stores callback secrets and
minimal admission evidence privately, never bearer/refresh tokens. This local
one-shot probe store is reconstructible transport state; loss requires a new
probe and subscription, not reallocation of identity or CPS work. Do not expose
or publish the database. The one-hour subscription is renewed by the client.
The currently recorded admission must still be valid at delivery, including
revocation of its originating session; a newly admitted session can renew the
same logical subscription. No grant to call CPS tools is derived from it.

After an authorized deployment: rescan the existing plugin, use an eligible cloud
conversation, and explicitly ask ChatGPT to subscribe to `cogentia.probe.ready`
and report the received probe ID. Check the private, redacted operator status
on GET `/ops/local/mcp-events/probe`, using existing JHN authentication via the
loopback service. POST of the same path, with an empty body, requests the single
configured notification only if exactly one eligible subscription exists. Use the
existing authorized local operator route; never copy credentials into logs, chat,
or command arguments. No arbitrary URL, event body, or probe ID can be supplied
by that request. No forwarded ingress is accepted. A durable attempt receipt is
written before dispatch; an uncertain attempt cannot be automatically replayed.
A callback 2xx is only transport evidence, not proof of an agent turn or CPS return.

Observe a matching probe ID from the actual subscribed conversation. Unsubscribe
after the test. Disable the feature through the same configuration/deployment
mechanism. The historical hosted browser remains unchanged. A subsequent CPS
probe must reuse the existing offer/pickup/result path and funded authority;
this notification contains no work payload and cannot create any work.

---
title: "Service deployment: bounded FractaNode owner delegation"
date: 2026-11-26
last_modified_at: 2026-12-23
document_role: operational
document_kind: runbook
visibility: public
lifecycle_state: active
language: en
license: CC BY-SA 4.0
update_policy: UP-DEFAULT-REVIEWED
author: unknown
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
status: working-paper — operational runbook; restart source checkpoint
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/service-deploy.md
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: aed3efbe9f0aaf8f73c351e70893986a55c88790
  origin_date: '2026-11-26'
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# service.deploy — bounded service descriptors on Fracta2

Owning pilot: [Cogentia #342](https://github.com/JeanHuguesRobert/cogentia/issues/342).
This follows [the active node-owner administration decision](fractanode-owner-administration-2026-11-08.md).
It does not reactivate the retired maintenance issuer or widen generic super execution.

## Contract and authority

The existing root-owned SuperCOP broker accepts a separate typed operation:
`{op:"service.deploy",service:"mcp-cogentia.service",revision:"<40 lowercase hex>",request_id:"<unique ticket>"}`.
No client-provided path, shell, Unix user, service other than the fixed one, or asserted Principal identity is accepted.
The implementation is disabled by default. Only the authenticated node owner can install
the root-owned provider and opt into the fixed local socket role. The policy is
not a second COP grant store and is not a general root grant: it expresses one
OS-level node-owner delegation. The generic `run` operation still requires its
existing exact COP grant. The socket is root-owned, mode 0660, with its existing
local group. **All processes able to access that Ubuntu role can invoke this one
operation**; it is not individual cryptographic authentication of John.
If that scope is not acceptable, do not enable the policy. Named John-only
admission requires an independently authenticated execution identity; do not
pretend a client-supplied actor or a shared Unix group proves it.

The existing John mandate v7 permits normal host execution; that is the
transport for the unprivileged client, not itself privileged authorization.
No mandate amendment is issued by these files. The distinct owner policy must
be installed before the client can act. A future named semantic COP route
must evaluate the relevant canonical mandate and account for its acts; do not
claim a typed COP grant or canonical budget settlement from this provider's
local receipt alone.

## Preparation and deployment

Prepare a release directory at
`/srv/cogentia/releases/mcp-cogentia/<sha>/cogentia` using the exact published
Git tree, a `REVISION` file containing the full SHA and newline, pinned
dependencies, safe import preflight and focused tests.
The revision marker and fixed path are consistency checks, not a cryptographic
attestation of the mutable files owned by Ubuntu. Root never imports or runs
the release as root. The provider changes only the existing
`/etc/systemd/system/mcp-cogentia.service.d/zz-release-330.conf` release slot.
It rejects unexpected unit configuration, non-Ubuntu execution, privileged
ExecStart flags and hooks, and ensures the new release runs with `NoNewPrivileges=yes`, empty capability
bounding and ambient sets.
The verification checks effective unit configuration, PID, actual process
UID/no-new-privs/capabilities and working directory, and the fixed loopback
MCP health endpoint. Other services are not restarted.

Once the owner has installed and enabled the provider, invoke from an
ordinary Unix context with a stable unique ticket:

```sh
node scripts/super/service-deploy-client.mjs mcp-cogentia.service FULL_SHA deploy-342-first
```

If transport is interrupted, query by repeating the **same ticket and same
revision**, not by inventing a new ticket. The broker survives the target MCP
restart and records the before/after state in
`/var/lib/cogentia-super/service-deploy-receipts/<ticket>.json`.
A same-revision repeat returns its existing receipt without another effect.
A distinct ticket for an already active hardened revision verifies without a
restart. Under the Super Agile Principal decision of 2026-11-28, the source
engine is forward-only: an unsuccessful new revision is not restored to an
old version. If the protected drop-in, effective hardened unit and observed
process state agree, the receipt is `forward_repair_required` and the lock
is released. Prepare and deploy a corrected revision with a new ticket.
An ambiguous effect or a broker crash retains the lock for actual-state
reconciliation. Do not automatically delete the lock or retry a new ticket.
This source change becomes operational only when the owner installs and
verifies the pinned new root-owned module; it does not change existing
owner policies or broaden their scope. Older historical receipts remain valid.

## One-time owner activation and revocation

Review the published pinned versions of `scripts/super/broker.mjs`,
`scripts/super/service-deploy.mjs`, and `scripts/super/install-service-deploy.sh`.
Use the already authenticated SSH/sudo owner channel, not the agent's
unprivileged shell. Transfer a Git archive of those three exact files, verify
its SHA256 in a root-owned private staging directory **before extracting**,
and run the staged installer:

```sh
bash ROOT_PRIVATE_STAGE/scripts/super/install-service-deploy.sh \
  --enable-local-ubuntu-role --expected-broker-sha256 CURRENT_BROKER_SHA256
```

The installer installs the two root-owned modules, checks that the current
broker matches the inspected baseline, restarts only the broker and verifies
the new handler refuses deployment before enabling the owner policy. It keeps
a private backup of the old broker and restores it on activation failure.
It neither deploys the MCP release nor changes any COP grant.
Revocation of new deployments is immediate by owner removal of
`/var/lib/cogentia-super/service-deploy-policy.json`; receipts remain.
The currently admitted operation can finish or recover. This is not a general
sudoers entry and does not change the generic super admission.

## Evidence and acceptance

Run:
```sh
node --test scripts/super/service-deploy.test.mjs scripts/super/broker.test.mjs \
  scripts/super/broker-route.test.mjs scripts/super/broker-trust.test.mjs
```
Fixture tests cover rejection, scope, revocation, restart, non-escalation,
idempotency, forward correction and uncertain outcome. Installation and live deployment
are separate evidence: verify the actual broker response, receipt and active
MCP revision before declaring #342 deployed. Re-run the public John corpus
search from the connected MCP afterwards.


## Second Reality Test — ONA (prepared 2026-11-27; not enabled)

The same engine now has a second reviewed descriptor for
`operium-node-agent.service`. It uses its own protected owner policy
`/var/lib/cogentia-super/service-deploy-ona-policy.json` and drop-in
`/etc/systemd/system/operium-node-agent.service.d/zz-release.conf`.
The MCP policy is unchanged and grants no ONA authority. The broker request
still accepts only service, full revision and unique ticket. It accepts no
caller-supplied executable, service definition, root command, health URL
or configuration path. Both services share the receipt and lock protocol.

ONA currently runs from the mutable Operium checkout with
`NoNewPrivileges=no`. Do not bootstrap a versioned baseline through the
ordinary deploy operation: it requires an already hardened ONA release,
an owner-installed drop-in and an independent owner policy. First migration
must be owner-operated, separately reviewed and reversible. Preserve the
existing state directory, registry, service identity, environment and
credentials; test actual ONA jobs, recovery and navigation before enabling
delegation. The current forward-only engine does not automatically restore any
previous release. The root broker module is not updated by preparing sources.

The release layout is
`/srv/cogentia/releases/operium-node-agent/<operium-sha>/operium`.
ONA imports sibling Cogentia and Inseme code; bind those to existing tested
release paths, record all three revision markers plus the lock digest in
a release manifest and do not retarget those links in place. For this pilot
one Operium commit identifies one prepared dependency combination; a later
dependency-only deployment requires an explicit composite release identity,
not silent mutation of that combination.

The first prepared baseline uses Operium `7ce7c20`, Cogentia `91da47a2`,
and Inseme `f4fa82ed`. The health acceptance requires both ONA's loopback
`8794/health` with the expected node identity and the navigation gateway's
`8765/health` with the expected instance. A real deployment additionally
checks fleet and scheduled jobs, preserves SQLite state, and verifies
recovery. The existing #81 preflight and restart receipt work is reused;
no new MCP tool is required. The initial release and the generalized
engine passed focused local tests; no claim of live ONA deployment follows.


### One-time ONA owner activation

The separately reviewed `scripts/super/install-ona-service-deploy.sh` accepts
the digest of the currently installed deployment module and an explicit
`--enable-local-ubuntu-role` owner opt-in. Stage only the installer and the
new deployment module from the exact published revision; verify the archive
digest before extracting into a root-owned private directory. The script
refuses an unexpected unit, an existing ONA drop-in/policy or a pending
deployment lock. It migrates the baseline and waits for **fresh successful
executions of all four currently enabled jobs**, in addition to ONA health,
navigation health and the fleet view. It keeps the former module and a
baseline receipt in a protected backup. Only then does it update the broker
module, observe that ONA is still disabled, verify that the existing MCP
policy is unchanged, and install the separate ONA owner policy. On failure,
it removes its own new policy and drop-in and restores the former module.
The owner must inspect a failed or interrupted migration before repeating it.
This is a one-time owner action, not a new authorization for each release.
After success, the same client can verify the current ONA release without
restarting it, and a subsequent distinct prepared revision provides the
positive autonomous deployment Reality Test.

## Consent service delegation

`cogentia-jhn-consent.service` has a separate owner policy at
`/var/lib/cogentia-super/service-deploy-consent-policy.json`. The fixed release
slot is `99-cpkt011-upload.conf`; the health probe is loopback GET `/health`
on port 8796. The first deployment hardens the existing legacy release slot.
Install the reviewed `service-deploy.mjs` and `install-consent-service-deploy.sh`
from verified root-private staging using `--enable-local-ubuntu-role` followed
by the inspected installed module SHA256. This restarts only the broker;
it does not restart consent, change the mandate, or enable the native pool.
The native pool environment configuration remains a separate owner operation.


## Explicit restart without a new release (source checkpoint, 2026-12-08)

The typed `service.restart` operation reuses the fixed service descriptors,
protected broker, per-service owner policy, receipt store and exclusive lock.
The request contains only `op`, `service` and `request_id`; it neither prepares
a release nor rewrites the systemd drop-in. Restart is disabled unless the
existing protected policy for the selected service explicitly sets
`restart_enabled` to true. A deployment delegation alone is insufficient.

The broker checks the prepared revision, exact hardened unit and drop-in,
then rechecks delegation before dispatch. It verifies the effective process,
health and changed PID before reporting a verified restart. A known unhealthy
state permits forward repair; an uncertain effect retains the lock and the
receipt for reconciliation. Repeating the original ticket never restarts twice.

The client is `scripts/super/service-restart-client.mjs SERVICE REQUEST_ID`.
This checkpoint does not install the root-owned module, enable any policy,
or perform a live restart. Those remain distinct owner-controlled operations.

### Living Code: fixed MCP execution root (2026-12-22, source checkpoint)

The Principal decided that SHA identifies observations, not the software
version selected for execution. See [Living Code](../research/living_code.md).
Once the owner has migrated the existing MCP unit to its exact hardened
configuration rooted at `/srv/cogentia/repos/cogentia`, the existing
`service.restart` request is sufficient. No SHA, client-selected path,
release preparation or systemd rewrite is involved in that request.
A subsequent `service.deploy` request for that unit is refused with
`living_code_uses_restart`; other, not-yet-migrated units retain their
existing contract until their own migration.

The owner-controlled policy and installation route are unchanged.
The protected controller checks the fixed directory and entrypoint,
the exact root-owned drop-in, existing restart delegation, unprivileged
UID and confinement, absence of hooks, changed PID, health and durable
receipt. It never imports checkout code or runs Git as root. The
unprivileged convergence worker remains responsible for source and
dependency qualification; a successful restart receipt is not a proof
of the loaded Git revision. In the source helper, the internal
`main` discriminator identifies a fixed directory, not an accepted
deployment revision.

Do not switch the live unit before its canonical inputs are qualified
and its ONA convergence worker is ready for that mode. The existing
release worker rejects a non-release working directory before preparation;
it must not be made to manufacture releases merely to refresh main.
Install the reviewed controller via the existing owner module updater
below, then reconcile the fixed unit and verify a real MCP call through
the owner-approved route. This source checkpoint performs no owner
installation, policy grant, restart or live unit change.

### Cogentia daemon: restart-only owner delegation (2026-12-23)

The fixed `cogentia.service` descriptor permits `service.restart` only;
`service.deploy` and `service.collect` are deliberately unsupported. It
retains `/var/lib/cogentia` as the working/data directory and the fixed
canonical entrypoint `scripts/cogentia.js daemon --host 127.0.0.1 --port 8790`.
The descriptor checks the real local `/api/status` service identity,
changed PID and confined Ubuntu process, using the existing lock and receipts.
No arbitrary command or client-selected path is admitted.

The reviewed owner module updater accepts the separate explicit
`--enable-daemon-restart` option. Before granting it, the updater verifies
the existing fixed unit, the protected configuration and absence of privileged
hooks; proves that the newly installed broker denies the restart without a
policy; installs the exact `zz-delegated-restart.conf` with empty capability
sets and no-new-privileges; reloads systemd definitions without restarting the
daemon; and creates only `service-deploy-daemon-policy.json` in the protected
state directory. The other three policies remain unchanged. As with the
existing delegation, this grants the local Ubuntu broker-socket role, not
cryptographic individual agent authentication. The owner can revoke the new
policy independently. The source and owner installation are separate effects.

After owner enrollment, the ordinary client uses the existing operation:

```sh
node scripts/super/service-restart-client.mjs cogentia.service UNIQUE_TICKET
```

The unprivileged convergence handler must first reconcile the canonical
checkout and its actual dependencies, and recheck source qualification.
Verify the returned receipt and the real MCP Views snapshot after restart;
never treat an authorization installation or source commit as a live restart.


### MCP sibling release lock (2026-12-09)

The existing service deployment contract identifies a release by the
published Cogentia commit. Its root mcp-release-dependencies.json now
binds the exact Inox, Inseme and Operium source revisions and the SHA-256
of the narrow Inseme runtime npm lock under deploy/mcp-inseme-runtime.
The initial lock reuses the already installed runtime package versions;
no credential or local path is embedded. The worker in Operium
archives changed exact sibling trees from published branch ancestry,
rebuilds the Inseme workspace links locally, and preserves unchanged
runtime dependencies only when their locks match. It must not retarget
an active release. The application-owned scripts/ops/check-mcp-release.js
checks the actual candidate, including the Inseme receipt authority
guard and the child-mandate/OAuth integration tests. A dependency-only
update is a normal new Cogentia lock commit, so the existing broker
needs no composite-identity or authority change. Upstream changes do not
silently rewrite the pins. Prepare before publishing when coordinating
with an older convergence worker; deployment is only from the published
mainline. Existing release paths remain immutable by convention.

The release preflight also qualifies the consent server import. Git archives
do not include the compiled @inseme/cop-core dist entry. A new exact Inseme
tree builds it with the narrow release bundle's pinned TypeScript 5.9.3
compiler (the existing tested build version), before the consent import
and focused tests. Reused sibling releases must already have this output;
the check never builds inside a previous release through a symlink.


### Living Code and CI qualification tuple (2026-12-24, Operium #87)

Living Code uses the current canonical source tuple observed and qualified by
ONA; the archived-release lock remains an exact, reproducible source tuple
for CI and the legacy release path, not an instruction to roll back a live
canonical checkout. When Cogentia adopts a sibling API absent from the pinned
revision, advance the lock in the same scoped publication to a verified
published tuple. Do not silently substitute upstream HEAD during CI. Before
publishing a refreshed lock, verify clean canonical inputs, the relevant
startup observations, required imports and dependency closure. Keep immutable
package locks unchanged unless the dependency requirements actually change.
CI must qualify its pinned tuple independently; the live startup observation
alone is not proof of CI success or of an archived-release installation.

The 24 December failure at 5a57b4d9 exposed missing Inseme interfaces
`createGovernedDispatchJournal` and `resolveLogicalMissionAttempt`. CI now
checks both in its authority/budget import preflight. The lock is refreshed
from the matching MCP/consent startup observations for acd1b232; the narrow
Inseme npm runtime lock digest is unchanged. No archived release is created
by this change. Continued synchronization of qualification and live source
tuples belongs to the existing convergence work, Operium #87/#86.

### Startup readiness and continuous qualification (2027-01-02, #285 / Operium #87)

The existing application-owned `scripts/ops/check-mcp-release.js` offers
two explicit scopes. `--startup-only` checks the actual candidate's
prepared dependencies, authority guard and production imports, and HTTP
entrypoint syntax. It neither executes a regression suite nor establishes
that a running incarnation is healthy. `--qualification-only` executes the
same three regression/Reality Test groups previously bundled into the
release check, independently of any live restart. The existing CI FBF
runner records that suite in its typed result; the default invocation
without arguments retains the complete legacy check.

Living Code consumers should use startup readiness at the deployment
boundary and continuous qualification independently, with effective source
and restart/health observation unchanged. This distinction is not an
authority bypass or a flag permitting incomplete authority/accounting
behavior. Known defects are FBF work and affect the behaviors they actually
invalidate; unrelated fixture failures are not a global deployment lock.
Operium #87 owns the consumer-specific worker adaptation. Until it changes
its invocation, the complete default check still applies.

## Owner update of the already installed broker (#342)

Do not repeat initial delegation installation to update an existing broker.
The owner-only `scripts/super/update-service-deploy.py` consumes a reviewed,
root-private stage containing the updater and the two exact modules. Supply
both installed SHA-256 digests and both independently reviewed candidate
SHA-256 digests. A mixed or changed installed pair is refused; an already
current pair is checked without another restart.

Use the existing authenticated owner SSH/sudo channel. Verify the archive of
all three files against the published revision before running the updater
with Python isolated mode (`python3 -I`). Root-private staging and the exact
candidate digests are required. No agent-writable checkout is executed as
root. Use `--check` first with `--old-broker`, `--old-deploy`, `--new-broker`,
`--new-deploy`; use the same arguments with `--apply` for the reviewed update.
The owner pauses broker callers for the maintenance window: the historical
broker does not expose an atomic drain operation. The updater refuses active
socket peers, child processes and an unresolved deployment lock, and checks
again after stopping the broker.

The updater replaces only the two installed modules, restarts only the
broker, verifies the new fixed route using a deliberately invalid service,
compares the three existing deployment policy files, and checks that the four
application services retain their observed PIDs and working directories.
Without an explicit enrollment option, it neither creates nor enables a restart policy or COP grant. A failed
broker activation restores the prior broker module pair and retains a
root-private receipt under `broker-module-update.*` in the existing state
directory; this is recovery of the administrative route, not a rollback of
an application release. A killed or interrupted installer must be reconciled
against the actual files and receipt before retrying.

The Python fixture suite exercises the update, non-effectful check, busy
refusal, exact-byte validation, repeat and recovery without root effects.
The source checkpoint is not a live installation or an authority change.

### 12 December — bounded source-only collection (Operium #82/#87)

The existing protected deployment broker accepts the fixed
`service.collect` operation for the currently observed MCP revision only.
The node owner must explicitly set `collection_enabled: true` in the
existing MCP owner policy; no grant is inferred from deployment permission.
No path, shell, deletion list or identity is accepted from a client.
The broker holds its existing deployment lock and lends a read-only file
descriptor while launching the ordinary Operium collector as ubuntu with
empty capability sets and no-new-privileges. The child takes the shared
owner-local preparation flock nonblocking. Known terminal outcomes
release the protected lock; uncertain termination retains it for
reconciliation. Collection and deployment receipts are distinct.

The reviewed owner module updater supports the explicit
`--enable-collection` decision. It preserves all other policy fields and
application services, and records the actual installed hashes. A failed
module update is repaired forward from the reviewed old/new pair, not
automatically rolled back. The owner still pauses independent broker
callers for the short module installation window. No new scheduler.

### ONA release collection

The existing collection operation also recognizes the exact
`operium-node-agent.service` target with an `ona-self-gc-` request ID.
It requires the separate ONA owner policy's collection opt-in
(`--enable-ona-collection` in the owner updater), independently of
MCP. It holds the existing global deployment lock, dispatches the same
unprivileged collector with a fixed target, and verifies the selected
service has not changed. Its receipts are target-specific. Consent
collection and arbitrary paths remain unsupported. The owner updater
changes only the selected policy. See Operium #82/#87.

### Reconcile an interrupted collection before deletion

An ended collection can retain the global broker lock even though its
unprivileged worker has exited before creating a deletion journal. The
owner-only `scripts/super/reconcile-release-collection.py` handles precisely
this case. It reads the exact protected lock and original receipt, requires
an ended `attention_required` collection for the expected active revision,
checks the reviewed collector and broker-module hashes, holds the ordinary
lifecycle flock, proves the broker cgroup contains only its main process,
checks the confined runtime and four health endpoints, and verifies that no
deletion journal was created or modified since dispatch. It refuses a
deployment lock, a live worker, a partial journal, or a changed incident.

Run a reviewed root-owned copy with the expected revision and both SHA256
values. Without `--apply` it only diagnoses; with `--apply` it writes a
protected reconciliation intent and result and releases that exact lock,
preserving the original receipt. No service is restarted and no release is
removed by this procedure. The ordinary collector subsequently performs its
normal fresh qualification. A partial deletion journal requires different
actual-state reconciliation and must not be bypassed.

### FBF: protected collection phase and automatic no-effect reconciliation

The collector is started as the existing unprivileged user in a separate
process group, with the fixed `--phase-protocol-v1` option. It declares
readiness and later requests a deletion acknowledgement bound to the exact
plan digest. Before replying, the broker durably records the
`deletion_authorized` phase in the original protected request receipt.
No deletion is authorized by the broker before this boundary. The older
collector rejects the new option instead of silently running the old
protocol.

The supervisor records bounded exit, signal, timeout and protocol
diagnostics. An interrupted qualification is automatically reconciled
only after readiness, disappearance of the worker/process group,
an idle broker cgroup and observation of the unchanged confined service.
Its protected terminal receipt records `reconciled_before_deletion`,
zero removals and `deferred_interrupted`. A nonzero exit, malformed
result or interruption after deletion authorization retains the lock
for actual-effect reconciliation; no automatic rollback. A successful
deletion result requires the matching protected boundary, bounded count
and target-specific receipt name. Neither deployment/restart nor the
owner policies are changed.

The current improvement handles a supervised collection interruption,
not a crash of the broker itself or a partially removed release.
Those require further exact-effect reconciliation.

### FBF: reconcile a protected atomic-retirement interruption

New collection requests are dispatched with the fixed
`--phase-protocol-v2` option and a protected receipt carrying the atomic
retirement protocol identity and the original application PID. The old
protocol is not retroactively treated as atomic. On a subsequent authorized
service operation, serialized broker dispatch may reconcile a surviving
collection lock, including one surviving a broker restart.

Before acknowledgement, the durable phase proves no deletion was granted.
After acknowledgement, the broker launches the fixed unprivileged,
read-only observer with the original lock descriptor, request identity and
protected plan digest. It verifies the original journal, actual intact,
detached or absent paths and inode identity, references and health; no
retirement is replayed. Only the exact matching bounded observation,
disappearance of workers, unchanged confined service and current
collection delegation permit persisting reconciliation and releasing the
original lock. A verified previous receipt is not counted twice. Unknown
or legacy receipts, changed processes, journal mismatch and live workers
remain excluded. The next normal request is separate from reconciliation,
so its deadline does not have to include both operations.

A broker interruption between initial lock acquisition and the first
durable receipt still requires owner reconciliation; an unknown lock is not
automatically erased. This slice does not recover deployment/restart locks.

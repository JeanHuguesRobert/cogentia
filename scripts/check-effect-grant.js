import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  resetEffectAdmissionStore,
  prepareEffectAdmission,
  canonicalPayloadHash,
} from "./lib/effect-admission.js";
import { prepareCommunicationSend } from "./lib/communication-send.js";
import { prepareHostProcessRun } from "./lib/host-process-prepare.js";
import { createMcpCore } from "./lib/cogentia-mcp-core.js";
import { cmdEffectAdmission } from "./lib/cogentia-effect-cli.js";

resetEffectAdmissionStore();
const mailPrepared = prepareCommunicationSend({
  to: ["ext@example.com"],
  subject: "Mint UI",
  body: "exact body",
});
const prepared = prepareHostProcessRun({ command: "printf fixture", target: "node:fracta2", provider: "unix-process" });
const hash = canonicalPayloadHash(prepared.payload);
assert.throws(() => prepareEffectAdmission(mailPrepared, { principal: "principal:test", confirm: canonicalPayloadHash(mailPrepared.payload) }), (e) => e.error_class === "explicit_send_exception_required");

assert.throws(
  () => prepareEffectAdmission(prepared, { principal: "principal:test" }),
  (e) => e.error_class === "confirm_required"
);
assert.throws(
  () => prepareEffectAdmission(prepared, { principal: "principal:test", confirm: "nope" }),
  (e) => e.error_class === "confirm_mismatch"
);
assert.throws(
  () => prepareEffectAdmission({ text: "Envoie-le." }, { principal: "principal:test", confirm: hash }),
  (e) => e.error_class === "invalid_prepare"
);

const admission = prepareEffectAdmission(prepared, {
  principal: "principal:test",
  confirm: hash,
});
assert.equal(admission.status, "admissioned");
assert.equal(admission.payload_hash, hash);
assert.equal(admission.packet.envelope.packet_kind, "decision");

resetEffectAdmissionStore();
const core = createMcpCore({
  COGENTIA_MCP_VIEW: "full",
  COGENTIA_ADMIN_TOKEN: "admin-test",
  COGENTIA_MCP_ALLOW_MUTATE: "1",
});
// The retired dry-run adapters must not be advertised as operational tools.
for (const name of ["cogentia_git_prepare", "cogentia_git_write", "cogentia_github_prepare", "cogentia_github_write"]) {
  assert.equal(core.tools.some(tool => tool.name === name), false, name);
}
await assert.rejects(
  () => core.callTool("cogentia_side_effect_admit", { prepared, confirm: "wrong" }),
  (e) => e.error_class === "confirm_mismatch"
);
const viaMcp = await core.callTool("cogentia_side_effect_admit", {
  prepared,
  confirm: hash,
});
assert.equal(viaMcp.principal, "principal:admin");
assert.equal(viaMcp.authority_origin, "mcp_admin_mutate");
assert.equal(viaMcp.packet.payload.authority.principal, "principal:admin");
assert.ok(viaMcp.authorization_id.startsWith("sea_"));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-mint-"));
const exposePath = path.join(dir, "expose.json");
fs.writeFileSync(exposePath, JSON.stringify(prepared), "utf8");
try {
  assert.throws(
    () => cmdEffectAdmission(["--from", exposePath, "--json"], process.env),
    (e) => e.error_class === "confirm_required"
  );
  const minted = cmdEffectAdmission(
    ["--from", exposePath, "--confirm", hash, "--json", "--principal", "principal:cli",
      "--actor", "agent:cli-test", "--mandate", "mandate:cli-test",
      "--budget-reservation", "budget:cli-test", "--account", "account:cli-test",
      "--treatment", "treatment:cli-test", "--recovery", "recovery:cli-test"],
    process.env
  );
  assert.equal(minted.ok, true);
  assert.ok(minted.admission.authorization_id);
  assert.equal(minted.admission.actor, "agent:cli-test");
  assert.equal(minted.admission.mandate_ref, "mandate:cli-test");
  assert.equal(minted.admission.budget_reservation_id, "budget:cli-test");
  assert.equal(minted.admission.account_id, "account:cli-test");
  assert.equal(minted.admission.treatment_id, "treatment:cli-test");
  assert.equal(minted.admission.recovery_ref, "recovery:cli-test");
} finally {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
}

const cogentiaJs = fileURLToPath(new URL("./cogentia.js", import.meta.url));
const help = spawnSync(process.execPath, [cogentiaJs, "effect", "admission", "--help"], { encoding: "utf8" });
assert.equal(help.status, 0);
assert.match(help.stdout + help.stderr, /confirm/);

console.log(JSON.stringify({ ok: true, test: "effect_admission" }));

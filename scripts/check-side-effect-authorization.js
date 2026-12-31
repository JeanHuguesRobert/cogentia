import assert from "node:assert/strict";
import {
  recordEffectAdmission,
  validateEffectAdmission,
  consumeEffectAdmission,
  resetEffectAdmissionStore,
  isEffectfulCapability,
  canonicalPayloadHash,
  classifyAction,
  executeAdmittedEffect,
} from "./lib/effect-admission.js";

resetEffectAdmissionStore();

assert.equal(isEffectfulCapability("host.fs.read"), false);
assert.equal(isEffectfulCapability("host.fs.write"), true);
assert.equal(isEffectfulCapability("host.process.run"), true);
assert.equal(classifyAction("gmail.send"), "effectful");
assert.equal(classifyAction("agent_gateway.invoke"), "read_only");
assert.equal(classifyAction("host.fs.read"), "read_only");
assert.equal(classifyAction("calendar.publish"), "effectful");

const payload = { capability: "host.fs.write", path: "C:/tmp/x", command: undefined };
const admission = recordEffectAdmission({
  principal: "principal:jhn",
  action_class: "host.fs.write",
  target: { node: "node:local", path: "C:/tmp/x" },
  payload,
});
assert.equal(admission.kind, "cogentia.side_effect_admissionorization/v1");
assert.equal(admission.payload_hash, canonicalPayloadHash(payload));

assert.throws(
  () => validateEffectAdmission(null, { action_class: "host.fs.write" }),
  (e) => e.error_class === "admissionorization_missing"
);

assert.throws(
  () => validateEffectAdmission(admission, { action_class: "host.process.run" }),
  (e) => e.error_class === "admissionorization_action_mismatch"
);

assert.throws(
  () => validateEffectAdmission(admission, {
    action_class: "host.fs.write",
    target: { node: "node:other", path: "C:/tmp/x" },
  }),
  (e) => e.error_class === "admissionorization_target_mismatch"
);

assert.throws(
  () => validateEffectAdmission(admission, {
    action_class: "host.fs.write",
    target: admission.target,
    payload: { capability: "host.fs.write", path: "C:/tmp/changed" },
  }),
  (e) => e.error_class === "admissionorization_payload_mismatch"
);

validateEffectAdmission(admission, {
  action_class: "host.fs.write",
  target: admission.target,
  payload,
});
consumeEffectAdmission(admission);
assert.throws(
  () => validateEffectAdmission(admission, {
    action_class: "host.fs.write",
    target: admission.target,
    payload,
  }),
  (e) => e.error_class === "admissionorization_replay"
);

const sent = [];
async function fakeSend(message) {
  sent.push(message);
  return { message_id: "m1" };
}

await assert.rejects(
  () => executeAdmittedEffect({
    action_class: "gmail.send",
    target: { recipient: "ext@example.com" },
    payload: { subject: "Hello", body: "exact body" },
    admissionorization: null,
    run: () => fakeSend({ to: "ext@example.com" }),
  }),
  (e) => e.error_class === "admissionorization_missing"
);
assert.equal(sent.length, 0);

const mailPayload = { subject: "Hello", body: "exact body" };
assert.throws(() => recordEffectAdmission({
  principal: "principal:jhn",
  action_class: "gmail.send",
  target: { recipient: "ext@example.com" },
  payload: mailPayload,
  direct_send_exception: { approved_by_principal: true, payload_hash: canonicalPayloadHash(mailPayload), justification: "caller-admissionored test claim", approval_reference: "test:explicit" },
}), (e) => e.error_class === "explicit_send_exception_required");
await assert.rejects(() => executeAdmittedEffect({
  action_class: "gmail.send",
  target: { recipient: "ext@example.com" },
  payload: mailPayload,
  admissionorization: null,
  run: () => fakeSend({ to: "ext@example.com", ...mailPayload }),
}), (e) => e.error_class === "admissionorization_missing");
assert.equal(sent.length, 0);

console.log(JSON.stringify({ ok: true, test: "side_effect_admissionorization" }));

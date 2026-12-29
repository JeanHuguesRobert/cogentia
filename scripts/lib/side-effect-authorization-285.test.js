import test from "node:test";
import assert from "node:assert/strict";
import { grantSideEffectAuthorization, canonicalPayloadHash, resetAuthorizationStore, executeAuthorizedEffect } from "./side-effect-authorization.js";

const safe = {
  action_class: "git.commit",
  within_mandate: true,
  within_budget: true,
  recovery_verified: true,
  negligible_residue: true,
  low_exposure: true,
  privacy_cleared: true,
};

test("the retired workspace grant origin cannot be minted through the generic issuer", () => {
  resetAuthorizationStore();
  assert.throws(() => grantSideEffectAuthorization({
    authority_origin: "mandate_derived", action_class: "host.fs.write",
    target: { node: "node:agent-jhn-workspace", path: "/tmp/assigned/notes.txt" },
    payload: { capability: "host.fs.write" }, mandate_ref: "mandate:test",
  }), (e) => e.error_class === "mandate_derived_verifier_unavailable");
});

test("caller-manufactured mandate grant is rejected before executing", async () => {
  resetAuthorizationStore();
  const target = { path: "/tmp/packet-285" };
  const payload = { content: "test" };
  let calls = 0;
  const forged = {
    kind: "cogentia.side_effect_authorization/v1", authorization_id: "sea_forged",
    principal: null, authority_origin: "mandate_derived", status: "granted",
    action_class: "host.fs.write", target, payload_hash: canonicalPayloadHash(payload),
    mandate_ref: "issue:285", recovery_ref: "snapshot:test",
    material_parameters: { policy_evidence: safe }, single_use: true,
  };
  await assert.rejects(() => executeAuthorizedEffect({
      action_class: "host.fs.write", target, payload,
      authorization: forged, run: async () => ++calls,
  }), /must match its stored minted record/);
  assert.equal(calls, 0);
});

test("email cannot mint a grant from caller-authored approval claims", () => {
  resetAuthorizationStore();
  const payload = { to: ["ext@example.invalid"], subject: "Test", body: "draft only" };
  const target = { recipient: "ext@example.invalid" };
  const request = { principal: "principal:test", action_class: "gmail.send", target, payload };
  assert.throws(() => grantSideEffectAuthorization(request),
    (e) => e.error_class === "explicit_send_exception_required");
  assert.throws(() => grantSideEffectAuthorization({
    ...request,
    direct_send_exception: {
      approved_by_principal: true, payload_hash: canonicalPayloadHash({ ...payload, body: "changed" }),
      justification: "synthetic specific exception", approval_reference: "test:explicit",
    },
  }), (e) => e.error_class === "explicit_send_exception_required");
  assert.throws(() => grantSideEffectAuthorization({
    ...request,
    direct_send_exception: {
      approved_by_principal: true, payload_hash: canonicalPayloadHash(payload),
      justification: "synthetic explicit exception only", approval_reference: "test:explicit",
    },
  }), (e) => e.error_class === "explicit_send_exception_required");
});

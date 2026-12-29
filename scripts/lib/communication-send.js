/**
 * Read-only communication preview. No draft storage or send transport.
 */
import { canonicalPayloadHash } from "./side-effect-authorization.js";

export const COMMUNICATION_PREPARE_KIND = "cogentia.communication_prepare/v1";

export function prepareCommunicationSend({
  to,
  subject,
  body,
  cc = [],
  bcc = [],
} = {}) {
  const recipients = Array.isArray(to) ? to.map(String) : (to ? [String(to)] : []);
  if (!recipients.length) {
    const err = new Error("to is required");
    err.error_class = "invalid_communication";
    throw err;
  }
  if (!subject) {
    const err = new Error("subject is required");
    err.error_class = "invalid_communication";
    throw err;
  }
  if (typeof body !== "string") {
    const err = new Error("body is required");
    err.error_class = "invalid_communication";
    throw err;
  }
  const payload = {
    to: recipients,
    cc: Array.isArray(cc) ? cc : [],
    bcc: Array.isArray(bcc) ? bcc : [],
    subject: String(subject),
    body,
  };
  return {
    kind: COMMUNICATION_PREPARE_KIND,
    action_class: "gmail.send",
    target: { recipient: recipients.join(",") },
    payload,
    payload_hash: canonicalPayloadHash(payload),
    exposed_message: {
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      subject: payload.subject,
      body: payload.body,
    },
    phase: "EXPOSE",
    note: "Preview only: no message sent or draft saved. Use the native draft connector; the Principal sends the draft.",
  };
}

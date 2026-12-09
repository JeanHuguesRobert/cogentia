import { createHash } from "node:crypto";
import { isVerifiedMcpOAuthToken } from "./mcp-oauth-token.js";
/**
 * Provider-neutral OAuth identity binding.
 * Operator-managed JSON: [{"issuer":"https://id.example","subject":"opaque-sub","principal":"principal:jhn"}]
 * No implicit identity by email, display name, or unregistered issuer.
 */
export function resolveOAuthIdentity(verifiedToken, bindingsJson, nowMs = Date.now()) {
  // Verification is process-local evidence, not a caller-declared boolean.
  if (!isVerifiedMcpOAuthToken(verifiedToken) || !Number.isFinite(nowMs) ||
      verifiedToken.claims.exp * 1000 <= nowMs) return null;
  const issuer = verifiedToken.issuer;
  const subject = verifiedToken.subject;
  if (typeof issuer !== "string" || !issuer || typeof subject !== "string" || !subject) return null;
  let bindings;
  try {
    bindings = JSON.parse(String(bindingsJson || "[]"));
  } catch {
    return null;
  }
  if (!Array.isArray(bindings)) return null;
  const matches = bindings.filter(item =>
    item && item.issuer === issuer && item.subject === subject &&
    typeof item.principal === "string" && item.principal.length > 0
  );
  if (matches.length !== 1) return null;
  // A declared allowlist narrows every consumer of this binding. An absent
  // list preserves historical scoped issuer/subject contracts; it is not
  // enough for the native conversational identity projection below.
  const allowed = matches[0].client_ids;
  if (allowed !== undefined && (!Array.isArray(allowed) ||
      typeof verifiedToken.claims.client_id !== "string" ||
      !allowed.includes(verifiedToken.claims.client_id))) return null;
  return { principal: matches[0].principal, issuer, subject };
}

// Identity-only projection. A verified OAuth client and its human subject
// are independent. This projection grants neither private read nor effects.
export function resolveVerifiedOAuthContext(token, bindingsJson, nowMs = Date.now()) {
  if (!isVerifiedMcpOAuthToken(token) || !Number.isFinite(nowMs) ||
      token.claims.exp * 1000 <= nowMs) return null;
  const identity = resolveOAuthIdentity(token, bindingsJson, nowMs);
  if (!identity || !token.claims.client_id) return null;
  let bindings;
  try { bindings = JSON.parse(bindingsJson); } catch { return null; }
  const binding = bindings.find(b => b?.issuer === identity.issuer &&
    b.subject === identity.subject && b.principal === identity.principal);
  if (!Array.isArray(binding?.client_ids) ||
      !binding.client_ids.includes(token.claims.client_id)) return null;
  // The issuer's signed client_id identifies an OAuth registration, not
  // necessarily an individual installation. Optional operator-maintained
  // profiles associate that registration with a local interface/agent.
  // Never take these references from request metadata or a client name.
  const clientId = token.claims.client_id;
  const profiles = binding.client_profiles;
  let profile = null;
  if (profiles !== undefined) {
    if (!Array.isArray(profiles)) return null;
    const matches = profiles.filter(p => p?.client_id === clientId);
    if (matches.length !== 1) return null;
    profile = matches[0];
    const ref = (value, prefix) => typeof value === "string" &&
      value.startsWith(prefix) && value.length > prefix.length && !/\s/.test(value);
    if (!ref(profile.client_ref, "client:") ||
        !ref(profile.logical_agent_ref, "agent:") ||
        !ref(binding.twin_root_ref, "twin:")) return null;
  }
  // Supabase supplies a signed UUID session_id. Project an opaque,
  // issuer/subject/client-bound correlation reference, not an installation
  // or a claim that the session still exists in the issuer database.
  const sessionId = token.claims.session_id;
  const sessionRef = typeof sessionId === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(sessionId)
    ? "oauth-session:sha256:" + createHash("sha256").update(JSON.stringify([
      "cogentia.oauth.session/v1", identity.issuer, identity.subject, clientId, sessionId.toLowerCase()
    ])).digest("hex") : null;
  return Object.freeze({ authenticated: true, principal_ref: identity.principal,
    authentication: "oauth", oauth_client_id: clientId,
    ...(profile ? { client_ref: profile.client_ref, logical_agent_ref: profile.logical_agent_ref,
      twin_root_ref: binding.twin_root_ref } : {}),
    oauth_session_ref: sessionRef, installation_ref: null, mandate_ref: null, grants_authority: false });
}

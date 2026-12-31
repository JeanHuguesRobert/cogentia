/**
 * OAuth 2.1 MCP resource-server JWT verification.
 * Fail-closed: requires configured issuer, audience/resource, JWKS URL and scope.
 * No auth-server is invented here: configure values from an actual issuer.
 */
import { createPublicKey, verify as verifySignature } from "node:crypto";

const verifiedTokens = new WeakSet();
export function isVerifiedMcpOAuthToken(token) {
  return !!token && typeof token === "object" && verifiedTokens.has(token);
}

function decodePart(part) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}
function fail(code) {
  const err = new Error(code);
  err.code = code;
  throw err;
}
function containsAudience(aud, expected) {
  return typeof aud === "string" ? aud === expected : Array.isArray(aud) && aud.includes(expected);
}
export async function verifyMcpOAuthToken(token, options = {}) {
  const issuer = String(options.issuer || "");
  const audience = String(options.audience || "");
  const jwksUrl = String(options.jwksUrl || "");
  const requiredScopes = options.requiredScopes || [];
  if (!issuer || !audience || !jwksUrl) fail("oauth_not_configured");
  const jwksUri = new URL(jwksUrl);
  if (jwksUri.protocol !== "https:" || jwksUri.username || jwksUri.password) fail("invalid_jwks_url");
  if (!Array.isArray(requiredScopes)) fail("invalid_scopes");
  const parts = String(token || "").split(".");
  if (parts.length !== 3) fail("invalid_token_format");
  let header, claims;
  try {
    header = decodePart(parts[0]);
    claims = decodePart(parts[1]);
  } catch {
    fail("invalid_token_encoding");
  }
  if (!["RS256", "ES256"].includes(header.alg) || !header.kid) fail("unsupported_token_algorithm");
  if (options.requiredTokenType && header.typ !== options.requiredTokenType) fail("invalid_token_type");
  const now = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (claims.iss !== issuer || !containsAudience(claims.aud, audience)) fail("invalid_token_issuer_or_audience");
  if (!Number.isSafeInteger(claims.exp) || claims.exp <= now) fail("token_expired");
  if (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || claims.nbf > now)) fail("token_not_yet_valid");
  if (typeof claims.sub !== "string" || !claims.sub) fail("missing_token_subject");
  const scopes = new Set(String(claims.scope || "").split(/\s+/).filter(Boolean));
  if (requiredScopes.some(s => !scopes.has(s))) fail("insufficient_scope");

  const response = await (options.fetch || fetch)(jwksUri, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!response.ok) fail("jwks_unavailable");
  const data = await response.json();
  const matches = Array.isArray(data.keys) ? data.keys.filter(k =>
    k.kid === header.kid &&
    (!k.alg || k.alg === header.alg) &&
    (!k.use || k.use === "sig") &&
    (!k.key_ops || k.key_ops.includes("verify"))
  ) : [];
  if (matches.length !== 1) fail("jwks_key_not_found");
  const key = createPublicKey({ key: matches[0], format: "jwk" });
  const input = Buffer.from(parts[0] + "." + parts[1]);
  const sig = Buffer.from(parts[2], "base64url");
  const valid = header.alg === "RS256"
    ? verifySignature("RSA-SHA256", input, key, sig)
    : verifySignature("sha256", input, { key, dsaEncoding: "ieee-p1363" }, sig);
  if (!valid) fail("invalid_token_signature");
  // Only a trusted issuer may attest a human confirmation of a *specific*
  // challenge. Generic MCP access tokens cannot become Principal approvals.
  const binding = options.approvalBinding;
  if (binding) {
    const tx = claims.cogentia_approval;
    const start = Math.floor(Date.parse(binding.issued_at) / 1000);
    if (!/^sha256:[a-f0-9]{64}$/.test(binding.payload_hash || '') ||
        !/^[0-9a-f-]{36}$/i.test(binding.challenge_id || '') ||
        !Number.isFinite(start) || start > now) fail('approval_challenge_invalid');
    if (!tx || tx.challenge_id !== binding.challenge_id ||
        tx.payload_hash !== binding.payload_hash ||
        tx.action_class !== binding.action_class || tx.confirmed !== true)
      fail('approval_transaction_mismatch');
    if (!Number.isSafeInteger(claims.auth_time) ||
        claims.auth_time < start || claims.auth_time > now ||
        !Array.isArray(claims.amr) || !claims.amr.includes('user_presence'))
      fail('approval_human_presence_unverified');
  }

  const result=Object.freeze({ verified:true, subject:claims.sub, issuer, audience,
    scopes:Object.freeze([...scopes]), claims:Object.freeze({sub:claims.sub,iss:claims.iss,
      aud:Array.isArray(claims.aud)?Object.freeze([...claims.aud]):claims.aud,exp:claims.exp,
      ...(typeof claims.client_id==='string'?{client_id:claims.client_id}:{}),
      ...(typeof claims.azp==='string'?{azp:claims.azp}:{}),
      ...(typeof claims.sid==='string'&&claims.sid.length<=256?{sid:claims.sid}:{}),
      ...(typeof claims.session_id==='string'&&claims.session_id.length<=256?{session_id:claims.session_id}:{}),
      ...(typeof claims.role==='string'?{role:claims.role}:{}),
      ...(typeof claims.is_anonymous==='boolean'?{is_anonymous:claims.is_anonymous}:{})}) });
  verifiedTokens.add(result);
  return result;
}


// Better Auth CIMD access-token profile. Normalization is performed only
// after the common cryptographic verifier and provider-specific checks.
// The issuer-attested session is not an installation or a mandate.
const betterAuthTokens = new WeakSet();
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
function httpsUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && !u.hash && u.pathname !== '/' ? u : null;
  } catch { return null; }
}
export function isCimdClientId(value) {
  return typeof value === 'string' && value.length <= 2048 && !!httpsUrl(value);
}
export function isBetterAuthMcpToken(token) {
  return !!token && typeof token === 'object' && betterAuthTokens.has(token);
}
export async function verifyBetterAuthMcpToken(raw, {issuer, audience, jwksUrl, fetch, nowMs} = {}) {
  const issuerUrl = httpsUrl(issuer), resource = httpsUrl(audience);
  if (!issuerUrl || issuerUrl.search || !issuer.endsWith('/api/auth') ||
      !resource || resource.search || audience === issuer || audience === issuer + '/oauth2/userinfo' ||
      jwksUrl !== issuer + '/jwks')
    fail('better_auth_resource_not_configured');
  const verified = await verifyMcpOAuthToken(raw, {issuer, audience, jwksUrl, fetch, nowMs,
    requiredTokenType:'at+jwt', requiredScopes:['openid','mcp.read']});
  const c = verified.claims;
  // Actual Better Auth OIDC access tokens also name its own UserInfo resource.
  // Do not accept any other additional resource, or an ID token.
  const audiences = Array.isArray(c.aud) ? c.aud : [c.aud];
  const userinfo = issuer + '/oauth2/userinfo';
  if (!audiences.includes(audience) || new Set(audiences).size !== audiences.length ||
      audiences.some(a => a !== audience && a !== userinfo) ||
      !uuid(c.sub) || !uuid(c.sid) || !isCimdClientId(c.client_id) || c.azp !== c.client_id)
    fail('better_auth_oauth_client_identity_required');
  const normalized = Object.freeze({...verified, claims:Object.freeze({...c,session_id:c.sid})});
  verifiedTokens.add(normalized);
  betterAuthTokens.add(normalized);
  return normalized;
}
export function isSituatedOAuthProfile(profile) {
  return profile === 'supabase' || profile === 'better-auth';
}
export function situatedOAuthScopes(profile) {
  return profile === 'better-auth' ? ['openid','mcp.read'] : ['openid'];
}

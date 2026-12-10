/**
 * Opt-in production composition for the existing canonical John COP store.
 * No default-enabled tool execution and no provider-channel permission guessed.
 * The server must already possess a signed mandate, funded budget, durable
 * continuation declaration and valid PacketClaim. This code creates none.
 */
import { readFileSync, realpathSync, statSync } from "node:fs";
import { createSqliteCopEventStore } from
  "../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js";
import { sshFingerprint } from "./john-sshsig-approval.js";
import { createOfflineJohnIssuerVerifier } from "./john-offline-issuer-verifier.js";
import { createCanonicalMcpJudgmentResultHost } from "./cogentia-mcp-judgment-result-host.js";
import {createJohnPacketTurnContinuity} from "./john-packet-turn-continuity.js";
import {createJohnDelegatedIssuerVerifier} from "./john-child-mandate.js";
import {createCanonicalOAuthMcpResultHost,hasOAuthResultAuthorityGuard} from "./cogentia-mcp-oauth-result-host.js";
import {createOAuthCpsOfferHost} from "./oauth-cps-offer.js";

const PINNED_STORE = "/var/lib/cogentia/cop/john-root-v1.sqlite";
const PINNED_ISSUER = "SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c";
const fail = (code) => {
  throw Object.assign(new Error(code), { error_class: code });
};

export function createMcpJudgmentResultRuntime(env = process.env,{
  onAcceptedCpsReturn = null,
}={}) {
  if (env.COGENTIA_MCP_JUDGMENT_RESULT_ENABLED !== "1")
    return { enabled: false, extras: {}, close() {} };

  const storePath = String(env.COGENTIA_JHN_CANONICAL_STORE_PATH || "");
  const keyFile = String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS || "");
  if (!storePath || !keyFile) fail("judgment_result_authority_unconfigured");
  try {
    if (realpathSync(storePath) !== PINNED_STORE || !statSync(storePath).isFile())
      fail("judgment_result_canonical_store_untrusted");
  } catch (e) {
    if (e.error_class) throw e;
    fail("judgment_result_canonical_store_unavailable");
  }
  let sshKey;
  try {
    sshKey = readFileSync(keyFile, "utf8").split("\n").find(line => {
      try { return sshFingerprint(line) === PINNED_ISSUER; }
      catch { return false; }
    });
  } catch { fail("judgment_result_trusted_issuer_unavailable"); }
  if (!sshKey) fail("judgment_result_trusted_issuer_unavailable");

  // This list must be explicitly configured after a provider/channel permission
  // review, and is never populated from MCP request metadata or browser state.
  const allowedChannels = new Set(
    String(env.COGENTIA_MCP_JUDGMENT_RESULT_PERMITTED_CHANNELS || "")
      .split(",").map(s => s.trim()).filter(Boolean)
  );
  if (!allowedChannels.size) fail("judgment_result_channels_not_reviewed");

  const store = createSqliteCopEventStore(storePath);
  try {
    const verifyIssuer = createOfflineJohnIssuerVerifier({
      trustedSshPublicKey: sshKey, expectedSshFingerprint: PINNED_ISSUER,
    });
    const provider = createCanonicalMcpJudgmentResultHost({
      store,
      mandate_ref: "mandate:jhn:john-root",
      budget_id: "budget:mandate:jhn:john-root",
      transport_mandate_label: "mandate:chatgpt-corpus-coding",
      verifyIssuer,
      autoProcess: true,
      onAcceptedCpsReturn,
      channelPermission: ({ provider, channel }) =>
        allowedChannels.has(String(provider || "") + ":" + String(channel || "")),
    });
    // Native OAuth result admission remains distinct from the existing
    // legacy JHN channel. Only explicitly reviewed native MCP routes are
    // eligible; this composition does not grant or issue a child mandate.
    const nativeEnabled = env.COGENTIA_MCP_OAUTH_PROFILE === "supabase" &&
      env.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE === "instance_config" &&
      [...allowedChannels].some(x => x.endsWith(":mcp") && x !== "local-fixture:mcp");
    const nativeReady = nativeEnabled && hasOAuthResultAuthorityGuard();
    if (nativeEnabled && !nativeReady)
      console.error("Native OAuth result ingress disabled: Inseme receipt authority guard v1 required");
    const nativeDependencies = nativeReady ? {
      store,
      verifyIssuer: createJohnDelegatedIssuerVerifier({verifyIssuer,
        trustedSshPublicKey:sshKey,expectedSshFingerprint:PINNED_ISSUER}),
      channelPermission: ({provider,channel}) => channel === "mcp" &&
        provider !== "local-fixture" && allowedChannels.has(provider+":"+channel),
    } : null;
    const oauthHost = nativeDependencies ? createCanonicalOAuthMcpResultHost(nativeDependencies) : null;
    const oauthOffers = nativeDependencies ? createOAuthCpsOfferHost(nativeDependencies) : null;
    return {
      enabled: true, extras: { mcpContinuationResultHost: provider,
        ...(oauthHost ? {mcpOAuthContinuationResultHost:oauthHost,
          mcpOAuthCpsOfferPickup:oauthOffers.pickup} : {}),
        packetTurnContinuity: createJohnPacketTurnContinuity({store}) },
      // Internal source handle for a separately governed COP projection,
      // not a credential, MCP API or a duplicated central journal.
      cpsSourceStore:store,
      // Internal registration by a trusted, already funded supervisor only.
      ...(oauthOffers?{registerOAuthCpsOffer:oauthOffers.register}:{}),
      close() { store.close(); },
    };
  } catch (e) {
    store.close();
    throw e;
  }
}

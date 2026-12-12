/**
 * Baileys transport boundary.
 * Knows session, pairing, events, material send.
 * Does not know corpus, models, or editorial policy.
 *
 * Lazy-loads @whiskeysockets/baileys only when connect/pair is invoked.
 * Tests use createMockTransport — no network, no QR, no real account.
 */

import fs from "node:fs";
import path from "node:path";
import { resolveAuthDir } from "./config.js";
import { createReconnectPolicy } from "./reconnect-policy.js";
import { openSQLiteAuthStore, inspectSQLiteAuthStatus } from "./sqlite-auth-store.js";

/**
 * Mock transport for offline tests and dry-run pipelines.
 */
export function createMockTransport(options = {}) {
  const sent = [];
  const typingEvents = [];
  let connected = Boolean(options.connected);
  return {
    kind: "mock",
    async connect() {
      connected = true;
      return { ok: true, connected: true };
    },
    async disconnect() {
      connected = false;
      return { ok: true };
    },
    isConnected() {
      return connected;
    },
    async sendText(jid, text) {
      if (options.failSend) {
        return { ok: false, error: options.failSendMessage || "mock_send_failed" };
      }
      if (!connected) return { ok: false, error: "not_connected" };
      const id = `mock-send-${sent.length + 1}`;
      sent.push({ jid, text, id, at: new Date().toISOString() });
      return { ok: true, id };
    },
    async sendTyping(jid) {
      if (!connected) return { ok: false, error: "not_connected" };
      typingEvents.push({ jid, at: new Date().toISOString() });
      return { ok: true };
    },
    getSent() {
      return [...sent];
    },
    getTypingEvents() {
      return [...typingEvents];
    },
    clearSent() {
      sent.length = 0;
    },
  };
}

/**
 * Create a Baileys-backed transport.
 * Does not connect until connect() is called.
 * pair() is interactive and must only run with human present.
 *
 * @param {object} config loadConfig result
 * @param {object} [hooks]
 * @param {(qr: string) => void} [hooks.onQr] — QR is displayed only; never logged to files by this module
 * @param {(msg: object) => void|Promise<void>} [hooks.onMessage]
 * @param {(update: object) => void} [hooks.onConnectionUpdate]
 */
// Preserve only protocol diagnostics, never the raw error node, credentials or JIDs.
export function describeDisconnect(error) {
  const data = error?.data;
  const numeric = value => /^\d{3}$/.test(String(value ?? "")) ? Number(value) : null;
  const attrs = data?.attrs;
  const tag = ["conflict", "stream:error", "failure", "ack", "xml-not-well-formed"].includes(data?.tag) ? data.tag : null;
  const conflictType = tag === "conflict" && ["device_removed", "replaced"].includes(attrs?.type) ? attrs.type : null;
  const kind = tag === "conflict" ? "stream_conflict" : error?.message === "Connection Failure" ? "connection_failure" : /^Stream Errored \(/.test(error?.message || "") ? "stream_error" : "other";
  return { kind, tag, conflict_type: conflictType, server_code: numeric(attrs?.code ?? data?.code), server_reason: numeric(attrs?.reason ?? data?.reason) };
}

export function createBaileysTransport(config, hooks = {}, dependencies = {}) {
  let sock = null;
  let connected = false;
  let baileysModule = dependencies.baileysModule || null;
  let stopRequested = false;
  let reconnectEnabled = false;
  let suppressQrHooks = false;
  let openSocketOptions = {};
  let pairingCodeIssued = false;
  // Only one socket and reconnect timer may be active for this transport.
  const reconnectPolicy = createReconnectPolicy();
  let reconnectTimer = null;
  let socketGeneration = 0;
  let sqliteStore = null;

  function clearReconnectTimer() {
    if (reconnectTimer !== null) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function scheduleReconnect(generation, delayMs) {
    if (reconnectTimer !== null || stopRequested || !reconnectEnabled) return;
    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;
      if (stopRequested || !reconnectEnabled || generation !== socketGeneration) return;
      try {
        await openSocket(openSocketOptions);
      } catch (err) {
        if (err.code === "pairing_required") {
          requirePairing();
          return;
        }
        if (typeof hooks.onHandlerError === "function") hooks.onHandlerError(err);
        if (!stopRequested && reconnectEnabled) {
          const retry = reconnectPolicy.nextDelay();
          if (typeof hooks.onReconnectScheduled === "function") {
            hooks.onReconnectScheduled({ ...retry, reason: "socket_open_failed" });
          }
          scheduleReconnect(socketGeneration, retry.delayMs);
        }
      }
    }, delayMs);
  }
  function requirePairing(statusCode = null, reason = "missing_signed_identity", diagnostic = null) {
    reconnectEnabled = false;
    clearReconnectTimer();
    connected = false;
    ++socketGeneration;
    const old = sock;
    sock = null;
    old?.end?.(undefined);
    hooks.onConnectionUpdate?.({ connection: "pairing_required", statusCode, reason, diagnostic, willReconnect: false });
  }
  /** @type {((u: object) => void) | null} */
  let connectionWaiter = null;

  async function loadBaileys() {
    if (baileysModule) return baileysModule;
    try {
      baileysModule = await import("@whiskeysockets/baileys");
      return baileysModule;
    } catch (err) {
      throw new Error(
        `Failed to load @whiskeysockets/baileys: ${err.message}. Install dependency first.`,
      );
    }
  }

  async function openSocket(options = {}) {
    openSocketOptions = { ...openSocketOptions, ...options };
    const generation = ++socketGeneration;
    const B = await loadBaileys();
    const authDir = resolveAuthDir(config);
    // Baileys stores private Signal identity and pre-keys in this directory.
    // Default umask is not necessarily private (observed 775 on Fracta2).
    fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(authDir, 0o700);

    // Fail closed: selecting SQLite never falls back to a fresh identity.
    const selectedBackend = process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND || "multifile";
    if (selectedBackend !== "multifile" && selectedBackend !== "sqlite") {
      throw new Error("unsupported WhatsApp auth backend");
    }
    let authState;
    if (selectedBackend === "sqlite") {
      if (!sqliteStore) {
        const file = path.join(path.resolve(config.state_dir), "baileys-sqlite", "state.sqlite");
        const candidate = openSQLiteAuthStore(file); // never create new credentials
        if (!candidate.hasCredentials()) { candidate.close(); throw new Error("SQLite auth credentials missing"); }
        sqliteStore = candidate;
      }
      authState = sqliteStore;
    } else {
      authState = await B.useMultiFileAuthState(authDir);
    }
    const { state, saveCreds } = authState;
    // requestPairingCode already sets me; only the signed device identity
    // from pair-success proves pairing. QR pairing may not set registered.
    const paired = Boolean(state.creds?.me?.id && state.creds?.account?.accountSignature?.length && state.creds?.account?.deviceSignature?.length);
    if (!openSocketOptions.allowPairing && !paired) {
      if (sqliteStore) { sqliteStore.close(); sqliteStore = null; }
      const error = new Error("pairing_required");
      error.code = "pairing_required";
      throw error;
    }
    const version = B.fetchLatestBaileysVersion
      ? (await B.fetchLatestBaileysVersion()).version
      : undefined;

    const makeWASocket = B.default || B.makeWASocket;

    // WhatsApp rejects odd companion platform labels; use a known Baileys browser profile.
    let browser = ["Ubuntu", "Chrome", "22.04.4"];
    try {
      if (B.Browsers?.ubuntu) browser = B.Browsers.ubuntu("Chrome");
      else if (B.Browsers?.macOS) browser = B.Browsers.macOS("Desktop");
    } catch {
      /* keep default */
    }
    if (openSocketOptions.browser) browser = openSocketOptions.browser;

    let silentLogger = undefined;
    try {
      const pino = (await import("pino")).default;
      silentLogger = pino({ level: "silent" });
    } catch {
      silentLogger = {
        level: "silent",
        child: () => silentLogger,
        trace: () => {},
        debug: () => {},
        info: () => {},
        warn: () => {},
        error: () => {},
        fatal: () => {},
      };
    }

    suppressQrHooks = openSocketOptions.suppressQr === true;

    sock = makeWASocket({
      auth: state,
      version,
      printQRInTerminal: false,
      logger: silentLogger,
      browser,
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", (update) => {
      if (generation !== socketGeneration || stopRequested) return;
      const { connection, lastDisconnect, qr } = update;
      if (qr && !openSocketOptions.allowPairing) {
        requirePairing(null, "unexpected_qr");
        return;
      }
      if (qr && typeof hooks.onQr === "function" && !suppressQrHooks) {
        hooks.onQr(qr);
      }
      if (connection === "open") {
        connected = true;
        reconnectPolicy.onOpen();
      }
      if (connection === "close") {
        connected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode ?? null;
        const DisconnectReason = B.DisconnectReason || {};
        const loggedOut = statusCode === (DisconnectReason.loggedOut ?? 401);
        const diagnostic = describeDisconnect(lastDisconnect?.error);
        if (loggedOut && !openSocketOptions.allowPairing) {
          requirePairing(statusCode, "logged_out", diagnostic);
          return;
        }
        if (typeof hooks.onConnectionUpdate === "function") {
          hooks.onConnectionUpdate({
            connection,
            statusCode,
            diagnostic,
            hasQr: Boolean(qr),
            willReconnect: reconnectEnabled && !stopRequested && !loggedOut,
          });
        }
        // A fast open/close cycle must not reset the backoff or spawn a second socket.
        if (reconnectEnabled && !stopRequested && !loggedOut) {
          const retry = reconnectPolicy.nextDelay();
          if (typeof hooks.onReconnectScheduled === "function") {
            hooks.onReconnectScheduled({ ...retry, reason: "connection_closed", statusCode });
          }
          scheduleReconnect(generation, retry.delayMs);
        }
        return;
      }
      if (typeof hooks.onConnectionUpdate === "function") {
        hooks.onConnectionUpdate({
          connection,
          statusCode: lastDisconnect?.error?.output?.statusCode ?? null,
          hasQr: Boolean(qr),
        });
      }
      // Prefer waiting for QR (socket fully ready for multi-device handshake).
      if (connectionWaiter && (qr || connection === "open")) {
        const w = connectionWaiter;
        connectionWaiter = null;
        w(update);
      }
    });

    sock.ev.on("messages.upsert", async (upsert) => {
      if (stopRequested || generation !== socketGeneration) return;
      if (upsert.type !== "notify" && upsert.type !== "append") return;
      const messages = upsert.messages || [];
      for (const msg of messages) {
        if (typeof hooks.onMessage === "function") {
          try {
            await hooks.onMessage(msg);
          } catch (err) {
            if (typeof hooks.onHandlerError === "function") {
              hooks.onHandlerError(err);
            }
          }
        }
      }
    });

    return sock;
  }

  function waitForSocketReady(timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        connectionWaiter = null;
        reject(new Error("timeout waiting for WhatsApp QR/socket ready"));
      }, timeoutMs);
      connectionWaiter = (update) => {
        clearTimeout(timer);
        resolve(update);
      };
    });
  }

  return {
    kind: "baileys",
    /**
     * Interactive pairing. Requires human with phone.
     * Modes:
     * - default: QR/link via hooks.onQr (open/scan ON PHONE)
     * - pairingCode: short code via requestPairingCode
     */
    async pair(options = {}) {
      if (options.confirmHumanPresent !== true) {
        return {
          ok: false,
          error: "pair requires confirmHumanPresent:true — Jean Hugues Robert must be present",
        };
      }
      stopRequested = false;
      clearReconnectTimer();
      reconnectEnabled = true;
      pairingCodeIssued = false;
      const useCode = options.pairingCode === true;

      await openSocket({ suppressQr: useCode, allowPairing: true });

      if (useCode) {
        const phone = normalizePairingPhone(
          options.phoneNumber || options.phone || config.allowed_self_jid,
        );
        if (!phone) {
          return {
            ok: false,
            error:
              "pairing code requires digits with country code (e.g. 33678059481), or ALLOWED_SELF_JID",
          };
        }
        if (!/^\d{10,15}$/.test(phone)) {
          return {
            ok: false,
            error: `phone digits look invalid: ${phone} (want E.164 without +, e.g. 33678059481)`,
          };
        }
        try {
          // Wait until multi-device QR handshake is ready (not just "connecting").
          await waitForSocketReady(35000);
          await sleep(300);
        } catch (err) {
          return { ok: false, error: err.message || "socket_not_ready" };
        }
        if (!sock?.authState?.creds?.registered) {
          try {
            // Issue code only once per pair session; reconnect keeps same auth/pairingCode.
            if (!pairingCodeIssued && !sock.authState.creds.pairingCode) {
              const code = await sock.requestPairingCode(phone);
              pairingCodeIssued = true;
              if (typeof hooks.onPairingCode === "function") {
                hooks.onPairingCode(code, phone);
              }
              return {
                ok: true,
                mode: "pairing_code",
                phone_digits: phone,
                note: "Enter the pairing code now; socket will reconnect if WhatsApp drops the first link.",
                phone_display_hint: formatFrMobileHint(phone),
              };
            }
            const existing = sock.authState.creds.pairingCode;
            if (existing && typeof hooks.onPairingCode === "function") {
              hooks.onPairingCode(existing, phone);
            }
            return {
              ok: true,
              mode: "pairing_code",
              phone_digits: phone,
              note: "Reusing existing pairing code from session auth",
              phone_display_hint: formatFrMobileHint(phone),
            };
          } catch (err) {
            return {
              ok: false,
              error: err.message || "requestPairingCode_failed",
            };
          }
        }
        return {
          ok: true,
          mode: "already_registered",
          note: "Session already registered; no pairing code needed. Use run.",
        };
      }

      return {
        ok: true,
        mode: "qr",
        note: "QR/link must be opened or scanned ON THE PHONE. Prefer --pairing-code when possible.",
      };
    },

    async connect(options = {}) {
      if (options.confirmHumanPresent !== true && options.allowUnattendedReconnect !== true) {
        return {
          ok: false,
          error: "connect requires confirmHumanPresent or allowUnattendedReconnect",
        };
      }
      stopRequested = false;
      clearReconnectTimer();
      reconnectEnabled = true;
      try {
        await openSocket({ allowPairing: false, suppressQr: true });
      } catch (error) {
        if (error.code !== "pairing_required") throw error;
        reconnectEnabled = false;
        return { ok: false, error: "pairing_required" };
      }
      return { ok: true, mode: "connect" };
    },

    async disconnect() {
      stopRequested = true;
      reconnectEnabled = false;
      clearReconnectTimer();
      socketGeneration++;
      connected = false;
      try {
        if (sock) {
          sock.end?.(undefined);
          sock = null;
        }
      } catch {
        sock = null;
      }
      if (sqliteStore) {
        sqliteStore.close();
        sqliteStore = null;
      }
      return { ok: true };
    },

    isConnected() {
      return connected;
    },
    getAuthenticatedSelfIdentity() {
      return connected && sock?.user ? { id: sock.user.id, lid: sock.user.lid } : null;
    },

    // Protocol-level Reality Test, on the existing authenticated socket. No chat message.
    async probeConnection(timeoutMs = 5000) {
      const current = sock;
      const generation = socketGeneration;
      if (!connected || !current) return { ok: false, reason: "not_connected" };
      const started = Date.now();
      try {
        const result = await current.query({ tag: "iq", attrs: { to: "s.whatsapp.net", type: "get", xmlns: "w:p" }, content: [{ tag: "ping", attrs: {} }] }, timeoutMs);
        if (generation !== socketGeneration || !connected || current !== sock) return { ok: false, reason: "connection_changed" };
        return { ok: result?.tag === "iq" && result?.attrs?.type === "result", reason: result?.tag === "iq" && result?.attrs?.type === "result" ? "server_ack" : "invalid_ack", latency_ms: Date.now() - started };
      } catch (error) {
        return { ok: false, reason: "ping_failed", status_code: Number.isInteger(error?.output?.statusCode) ? error.output.statusCode : null, latency_ms: Date.now() - started };
      }
    },

    /**
     * Material send — ONLY call from outbound-gate drain path.
     * Not exported for agents.
     */
    async sendText(jid, text) {
      if (!sock) return { ok: false, error: "socket_not_open" };
      if (!connected) return { ok: false, error: "not_connected" };
      try {
        const result = await sock.sendMessage(jid, { text: String(text) });
        const id = result?.key?.id || null;
        return { ok: true, id };
      } catch (err) {
        return { ok: false, error: err.message || "sendMessage_failed" };
      }
    },

    /**
     * Ephemeral "composing…" presence signal — not a message, carries no
     * text, no disclosure/policy gating needed (nothing is communicated
     * beyond "still working"). WhatsApp auto-clears this after ~25s or on
     * the next real message, so callers doing a long-running synthesis
     * should refresh it periodically rather than sending it once.
     */
    async sendTyping(jid) {
      if (!sock) return { ok: false, error: "socket_not_open" };
      if (!connected) return { ok: false, error: "not_connected" };
      try {
        await sock.sendPresenceUpdate("composing", jid);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message || "presence_update_failed" };
      }
    },

    /**
     * Status without secrets.
     */
    status() {
      const authDir = resolveAuthDir(config);
      const auth = process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND === "sqlite"
        ? inspectSQLiteAuthStatus(path.join(config.state_dir, "baileys-sqlite", "state.sqlite"))
        : { backend: "multifile", session_files_present: fs.existsSync(path.join(authDir, "creds.json")) };
      return {
        kind: "baileys",
        connected,
        auth_dir_configured: Boolean(config.state_dir),
        ...auth,
        // never return creds content
      };
    },

    /**
     * Local session wipe (revocation). Does not call WhatsApp logout unless requested.
     */
    async wipeLocalSession(options = {}) {
      await this.disconnect();
      const authDir = resolveAuthDir(config);
      if (fs.existsSync(authDir)) {
        fs.rmSync(authDir, { recursive: true, force: true });
      }
      if (options.logoutRemote && sock) {
        // remote logout only with explicit flag
        try {
          await sock.logout?.();
        } catch {
          /* ignore */
        }
      }
      return { ok: true, wiped: authDir };
    },
  };
}

/**
 * Normalize to digits-only E.164 without + (Baileys pairing requirement).
 * Accepts JID (336…@s.whatsapp.net) or national forms.
 */
export function normalizePairingPhone(input) {
  if (!input) return "";
  let s = String(input).trim();
  if (s.includes("@")) s = s.split("@")[0];
  if (s.includes(":")) s = s.split(":")[0];
  s = s.replace(/\D/g, "");
  // Drop leading 00 international prefix
  if (s.startsWith("00")) s = s.slice(2);
  // French national 0X… → 33X…
  if (s.length === 10 && s.startsWith("0")) {
    s = `33${s.slice(1)}`;
  }
  return s;
}

/** Human hint for FR mobiles (display only). */
export function formatFrMobileHint(digits) {
  const d = String(digits || "");
  if (d.startsWith("33") && d.length === 11) {
    const n = `0${d.slice(2)}`;
    return `${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)} (compte WhatsApp, pas forcément la SIM active)`;
  }
  return d;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Factory: mock if dry-run / explicit mock, else baileys shell (not connected).
 */
export function createTransport(config, hooks = {}, options = {}) {
  if (options.mock || config.dry_run || options.forceMock) {
    return createMockTransport(options.mockOptions || {});
  }
  return createBaileysTransport(config, hooks);
}

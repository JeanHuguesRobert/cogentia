#!/usr/bin/env node
/** Offline tests for bounded reconnection policy. No WhatsApp access or auth files. */
import assert from 'node:assert/strict';
import { createReconnectPolicy } from './lib/agent-jhn-whatsapp/reconnect-policy.js';

let clock = 0;
const policy = createReconnectPolicy({ now: () => clock, random: () => 0, jitterFraction: 0 });
assert.deepEqual(policy.nextDelay(), { delayMs: 5000, consecutiveFailures: 1 });
assert.deepEqual(policy.nextDelay(), { delayMs: 10000, consecutiveFailures: 2 });
policy.onOpen();
clock += 1000;
assert.deepEqual(policy.nextDelay(), { delayMs: 20000, consecutiveFailures: 3 }, 'short open must not reset backoff');
for (let i = 0; i < 30; i++) {
  assert.ok(policy.nextDelay().delayMs <= 15 * 60_000);
}
policy.onOpen();
clock += 61_000;
assert.deepEqual(policy.nextDelay(), { delayMs: 5000, consecutiveFailures: 1 }, 'stable session resets backoff');
const jitter = createReconnectPolicy({ random: () => 1 });
assert.equal(jitter.nextDelay().delayMs, 4000);
assert.equal(jitter.nextDelay().delayMs, 8000);
console.log('PASS: bounded exponential reconnect policy, short-cycle protection, cap, stable reset, jitter');

// Exercise the real transport with an offline socket stub, not merely the backoff.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createBaileysTransport, describeDisconnect } from './lib/agent-jhn-whatsapp/baileys-transport.js';
import { initFreshSQLiteAuth } from './ops/init-baileys-sqlite-fresh.js';
import { openSQLiteAuthStore } from './lib/agent-jhn-whatsapp/sqlite-auth-store.js';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'whatsapp-reconnect-'));
const previousBackend = process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND;
let socketCount = 0, ended = 0;
const ev = new EventEmitter();
const fake = {
  useMultiFileAuthState: async () => ({ state: { creds: { me: { id: 'fixture@s.whatsapp.net' }, account: { accountSignature: Buffer.from([1]), deviceSignature: Buffer.from([2]) } } }, saveCreds() {} }),
  default: () => { socketCount++; return { ev, end() { ended++; }, query: async (node, timeout) => { assert.equal(node.attrs.xmlns, 'w:p'); assert.equal(timeout, 5000); return {tag:'iq',attrs:{type:'result'}}; } }; },
  DisconnectReason: { loggedOut: 401 },
};
try {
  process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND = 'sqlite';
  initFreshSQLiteAuth(path.join(dir, 'baileys-sqlite', 'state.sqlite'));
  const unpaired = createBaileysTransport({ state_dir: dir }, {}, { baileysModule: fake });
  assert.deepEqual(await unpaired.connect({ allowUnattendedReconnect: true }), { ok: false, error: 'pairing_required' });
  assert.equal(socketCount, 0, 'unpaired SQLite must never open a socket');
  await unpaired.disconnect();
  // requestPairingCode populates me before the signed pair-success handshake.
  const pending = openSQLiteAuthStore(path.join(dir, 'baileys-sqlite', 'state.sqlite'));
  pending.state.creds.me = { id: 'pending@s.whatsapp.net' };
  pending.state.creds.pairingCode = 'TESTONLY';
  await pending.saveCreds();
  pending.close();
  const incomplete = createBaileysTransport({ state_dir: dir }, {}, { baileysModule: fake });
  assert.deepEqual(await incomplete.connect({ allowUnattendedReconnect: true }), { ok: false, error: 'pairing_required' });
  assert.equal(socketCount, 0, 'pending pairing is not a signed device identity');
  await incomplete.disconnect();
  process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND = 'multifile';
  const events = [], retries = [];
  const stale = createBaileysTransport({ state_dir: dir }, { onConnectionUpdate: u => events.push(u), onReconnectScheduled: u => retries.push(u) }, { baileysModule: fake });
  assert.equal((await stale.connect({ allowUnattendedReconnect: true })).ok, true);
  assert.equal((await stale.probeConnection()).ok, false);
  ev.emit('connection.update', { connection: 'open' });
  assert.equal((await stale.probeConnection()).reason, 'server_ack');
  ev.emit('connection.update', { qr: 'synthetic-only' });
  ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 408 } } } });
  assert.equal(events.filter(u => u.connection === 'pairing_required').length, 1);
  assert.equal(retries.length, 0, 'QR after normal connect is terminal, not retryable');
  assert.equal(ended, 1);
  assert.equal(stale.isConnected(), false);
  await stale.disconnect();
  console.log('PASS: unpaired SQLite opens no socket; unexpected QR halts reconnects');
  const revocations = [], revocationRetries = [];
  const revoked = createBaileysTransport({ state_dir: dir }, { onConnectionUpdate: u => revocations.push(u), onReconnectScheduled: u => revocationRetries.push(u) }, { baileysModule: fake });
  await revoked.connect({ allowUnattendedReconnect: true });
  ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { message: 'Stream Errored (conflict)', output: { statusCode: 401 }, data: { tag: 'conflict', attrs: { type: 'device_removed', jid: 'private-fixture' }, content: 'private-fixture' } } } });
  const report = revocations.find(u => u.connection === 'pairing_required');
  assert.equal(report.statusCode, 401);
  assert.equal(report.diagnostic.conflict_type, 'device_removed');
  assert.equal(revocationRetries.length, 0);
  assert.ok(!JSON.stringify(report).includes('private-fixture'));
  await revoked.disconnect();
  assert.deepEqual(describeDisconnect({message:'Connection Failure',data:{reason:'401',jid:'private-fixture'}}),{kind:'connection_failure',tag:null,conflict_type:null,server_code:null,server_reason:401});
  console.log('PASS: 401 retains protocol cause without private fields, never reconnects');
} finally {
  if (previousBackend === undefined) delete process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND;
  else process.env.AGENT_JHN_WHATSAPP_AUTH_BACKEND = previousBackend;
  fs.rmSync(dir, { recursive: true, force: true });
}

// Terminal QR output uses the declared qrcode dependency (not qrcode-terminal).
const { renderPairingQr } = await import('./lib/agent-jhn-whatsapp/pair-display.js');
const qrFixture = 'synthetic-only,' + 'x'.repeat(220);
const rendered = await renderPairingQr(qrFixture);
assert.ok(rendered.includes('█') && rendered.split('\n').length > 15);
assert.ok(!rendered.includes(qrFixture));
console.log('PASS: terminal pairing QR rendered with existing dependency');

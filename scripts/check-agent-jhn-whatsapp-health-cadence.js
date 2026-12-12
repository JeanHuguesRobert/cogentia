import assert from 'node:assert/strict';
import { createHealthCadence, FAST_MS, NOMINAL_MS, STABLE_MS, STABLE_AFTER_MS } from './lib/agent-jhn-whatsapp/health-cadence.js';
let clock = 0, timer = null, ok = true, count = 0, reports = [];
const h = createHealthCadence({ now: () => clock, schedule: (fn, delay) => (timer = { fn, delay }), cancel: () => { timer = null; }, probe: async () => { count++; return { ok, reason: ok ? 'server_ack' : 'ping_failed' }; }, publish: r => reports.push(r) });
async function step() { const t = timer; assert.ok(t); timer = null; clock += t.delay; await t.fn(); }
h.open(); assert.equal(timer.delay, FAST_MS);
await step(); assert.equal(reports.length, 1);
await step(); await step(); assert.equal(reports.length, 1);
await step(); assert.equal(reports.at(-1).samples_since_report, 3);
while (timer.delay === FAST_MS) await step();
assert.equal(timer.delay, NOMINAL_MS); assert.equal(reports.at(-1).next_report_ms, NOMINAL_MS);
while (clock < STABLE_AFTER_MS + FAST_MS) await step();
assert.equal(timer.delay, STABLE_MS); assert.equal(reports.at(-1).next_report_ms, STABLE_MS);
ok = false; await step(); assert.equal(timer.delay, FAST_MS); assert.equal(reports.at(-1).ok, false);
ok = true; await step(); assert.equal(reports.at(-1).ok, true); assert.equal(reports.at(-1).stable_for_ms, 0);
h.stop(); assert.equal(timer, null); h.open(); assert.equal(timer.delay, FAST_MS); h.stop();
// A late result from a closed connection cannot publish or schedule another probe.
let release; const h2 = createHealthCadence({ schedule: (fn, delay) => (timer = { fn, delay }), cancel: () => { timer = null; }, probe: () => new Promise(r => { release = r; }), publish: () => assert.fail('stale result') });
h2.open(); const fired = timer; timer = null; const pending = fired.fn(); h2.stop(); release({ ok:true, reason:'server_ack' }); await pending; assert.equal(timer, null);
console.log('PASS adaptive health cadence: warm-up, aggregation, 5m, 15m, failure recovery, stop and stale result');

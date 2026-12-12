/** Adaptive observation, independent of Baileys' own keep-alive. */
export const FAST_MS = 30_000;
export const WARMUP_MS = 10 * 60_000;
export const NOMINAL_MS = 5 * 60_000;
export const STABLE_MS = 15 * 60_000;
export const STABLE_AFTER_MS = 24 * 60 * 60_000;
export const FAST_REPORT_MS = 90_000;
export function createHealthCadence({ probe, publish, now = Date.now, schedule = setTimeout, cancel = clearTimeout }) {
  let generation = 0, timer = null, active = false;
  let since = null, lastReport = null, lastResult = null, lastInterval = null, samples = 0;
  function stop() {
    active = false; generation++;
    if (timer !== null) cancel(timer);
    timer = null;
  }
  function open() {
    stop(); active = true;
    since = null; lastReport = null; lastResult = null; lastInterval = null; samples = 0;
    arm(generation, FAST_MS);
  }
  function arm(g, delay) {
    timer = schedule(() => { timer = null; return tick(g); }, delay);
  }
  async function tick(g) {
    if (!active || g !== generation) return;
    let result;
    try { result = await probe(); } catch { result = { ok: false, reason: 'ping_failed' }; }
    if (!active || g !== generation) return;
    const at = now();
    const ok = result.ok === true && result.reason === 'server_ack';
    if (!ok) since = null;
    else if (since === null) since = at;
    const age = since === null ? 0 : at - since;
    const interval = age >= STABLE_AFTER_MS ? STABLE_MS : age >= WARMUP_MS ? NOMINAL_MS : FAST_MS;
    const reportMs = interval === FAST_MS ? FAST_REPORT_MS : interval;
    const outcome = `${ok}:${result.reason}:${result.status_code ?? ''}`;
    samples++;
    if (lastReport === null || outcome !== lastResult || interval !== lastInterval || at - lastReport >= reportMs) {
      publish({ ...result, probe_interval_ms: interval, next_report_ms: reportMs, samples_since_report: samples, stable_for_ms: age });
      lastReport = at; lastResult = outcome; lastInterval = interval; samples = 0;
    }
    arm(g, interval);
  }
  return { open, stop };
}

// File: scripts/lib/idle-qualification.js
// Description: Dynamic Resource Availability Qualification Engine for Operium / Cogentia.
// Replaces static hardcoded cron timers (e.g. 03:00 AM) with real-time telemetry qualification.

import os from "node:os";
import fs from "node:fs";
import {observeHomeostasis} from "../../../operium/lib/node-agent/homeostasis.js";

/**
 * Default availability thresholds for background compute (Corpus Sleep Cycle / Monte Carlo).
 */
export const DEFAULT_IDLE_THRESHOLDS = {
  max_load_15min: 1.5,      // Load average (15 min) threshold
  min_free_mem_mb: 250,      // Minimum free memory (MB) required
  max_active_requests: 0,   // Active HTTP/RPC request count
};

/**
 * Qualify whether the system is currently idle and available for background tasks.
 *
 * @param {object} [options]
 * @returns {{ is_idle: boolean, load_15min: number, free_mem_mb: number, active_requests: number, reasons: string[] }}
 */
export function qualifySystemAvailability(options = {}) {
  const thresholds = {
    ...DEFAULT_IDLE_THRESHOLDS,
    ...options.thresholds
  };

  const loadAvg = os.loadavg();
  const load15min = loadAvg[2] || loadAvg[0] || 0;
  const freeMemMb = Math.round(os.freemem() / (1024 * 1024));
  const activeRequests = options.activeRequests || 0;

  const reasons = [];
  let isIdle = true;

  if (load15min > thresholds.max_load_15min) {
    isIdle = false;
    reasons.push(`CPU Load (15min) ${load15min.toFixed(2)} exceeds threshold ${thresholds.max_load_15min}`);
  }

  if (freeMemMb < thresholds.min_free_mem_mb) {
    isIdle = false;
    reasons.push(`Free RAM ${freeMemMb} MB below threshold ${thresholds.min_free_mem_mb} MB`);
  }

  if (activeRequests > thresholds.max_active_requests) {
    isIdle = false;
    reasons.push(`Active HTTP requests ${activeRequests} exceed threshold ${thresholds.max_active_requests}`);
  }

  return {
    is_idle: isIdle,
    load_15min: Number(load15min.toFixed(2)),
    free_mem_mb: freeMemMb,
    active_requests: activeRequests,
    reasons: isIdle ? ["System availability qualified for background tasks."] : reasons,
    checked_at: new Date().toISOString()
  };
}


// #338: remote inference is not local Monte Carlo compute. Reuse Operium's
// live PSI observer; high load average alone is not a remote-inference veto.
// Unknown pressure is a deferral, not an assertion of spare capacity.
export function qualifyRemoteEmbeddingAvailability({
  observe=observeHomeostasis,read=p=>fs.readFileSync(p,"utf8"),
  activeRequests=null,
}={}) {
  const home=observe({read});
  let cpu60=null;
  try {
    const m=read("/proc/pressure/cpu").match(/^some\s+avg10=[\d.]+\s+avg60=([\d.]+)/m);
    if(m){const v=Number(m[1]);if(Number.isFinite(v)&&v>=0&&v<=100)cpu60=v;}
  }catch{}
  const reasons=[];
  if(home.state!=="normal")reasons.push("memory_or_io_pressure_"+home.state);
  if(!Number.isFinite(home.available_bytes)||home.available_bytes<1024**3)reasons.push("memory_headroom");
  if(cpu60===null||cpu60>=75)reasons.push("cpu_pressure");
  if(activeRequests!==null&&(!Number.isSafeInteger(activeRequests)||activeRequests!==0))reasons.push("foreground_requests");
  return {is_idle:reasons.length===0,reasons,available_bytes:home.available_bytes,
    homeostasis:home.state,cpu_some_avg60:cpu60,active_requests:activeRequests,
    checked_at:home.observed_at};
}

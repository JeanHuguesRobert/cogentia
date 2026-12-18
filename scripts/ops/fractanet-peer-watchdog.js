#!/usr/bin/env node
/**
 * Active peer watchdog daemon for Fractanet distributed nodes.
 * Monitors coordinator VPS health and alerts if the coordinator goes offline.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import {
  createChildProcessEvent,
  createDaemonIdentity,
  readPackageVersion,
} from "../lib/daemon-observability.js";

import { probePeer } from "../lib/fractanet-peer-health.js";

// Parse CLI arguments for env files
const args = process.argv.slice(2);
const envFiles = [];
const runOnce = args.includes("--once");
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--blackboard-env-file" && args[i + 1]) {
    envFiles.push(args[i + 1]);
    i++;
  }
}
loadOptionalEnvFiles(envFiles);

// Default settings
const BLACKBOARD_URL = String(process.env.COGENTIA_BLACKBOARD_URL || "https://cogentia.fractavolta.com").trim().replace(/\/$/, "");
const INTERVAL_MS = Number(process.env.FRACTANET_WATCHDOG_INTERVAL_MS) || 60_000;
const FAIL_THRESHOLD = Number(process.env.FRACTANET_WATCHDOG_FAIL_THRESHOLD) || 2;
const SERVICE_VERSION = readPackageVersion(new URL("../../package.json", import.meta.url));

const logPath = path.join(os.homedir(), ".cogentia-peer-watchdog.log");

function logMessage(text) {
  const line = `[${new Date().toISOString()}] ${text}\n`;
  process.stdout.write(line);
  try {
    fs.appendFileSync(logPath, line, "utf8");
  } catch (_) {}
}

// OS Notification Helpers
function triggerAlert(message) {
  logMessage(`!!! ALERT TRIGGERED !!! ${message}`);
  // Auditory warning
  process.stdout.write("\u0007\u0007\u0007");

  const platform = os.platform();
  if (platform === "win32") {
    const script = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show($env:FRACTANET_ALERT_MESSAGE, 'Fractanet Peer Watchdog', 0, 48) | Out-Null";
    const child = execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true,
      env: { ...process.env, FRACTANET_ALERT_MESSAGE: message },
    }, (err) => {
      if (err) logMessage(`Failed to display Windows alert: ${err.message}`);
    });
    logMessage(JSON.stringify(createChildProcessEvent({
      service: "fractanet-peer-watchdog",
      version: SERVICE_VERSION,
      command: "powershell.exe",
      purpose: "desktop_alert",
      childPid: child.pid,
      windowsHide: true,
    })));
  } else if (platform === "android" || fs.existsSync("/data/data/com.termux")) {
    execFile("termux-notification", ["--title", "Fractanet Alert", "--content", message, "--priority", "high"], (err) => {
      if (err) logMessage(`Failed to trigger Termux notification: ${err.message}`);
    });
  } else if (platform === "linux") {
    execFile("notify-send", ["-u", "critical", "Fractanet Alert", message], (err) => {
      if (err) {
        execFile("wall", [`FRACTANET ALERT: ${message}`], () => {});
      }
    });
  }
}

let consecutiveFailures = 0;
let consecutiveInvalid = 0;

async function checkHealth() {
  const probe = await probePeer(BLACKBOARD_URL);
  const detail = probe.guideHealthy === undefined ? "" :
    ` | Guide=${probe.guideHealthy ? "healthy" : "unhealthy"} | Daemon context API=${probe.daemonHealthy ? "healthy" : "unhealthy"}`;
  logMessage(`Status: ${probe.state} (${probe.reason}, ${probe.elapsed}ms)${detail}`);
  if (probe.state === "probe_invalid") {
    consecutiveInvalid++;
    logMessage(`Invalid probe: ${consecutiveInvalid}/${FAIL_THRESHOLD}; coordinator health unknown`);
    if (!runOnce && consecutiveInvalid === FAIL_THRESHOLD)
      triggerAlert("Fractanet watchdog: health probe contract or access invalid; coordinator health unknown.");
    return probe.state;
  }
  consecutiveInvalid = 0;
  if (probe.state !== "healthy") {
    consecutiveFailures++;
    logMessage(`Consecutive failures: ${consecutiveFailures}/${FAIL_THRESHOLD}`);
    if (!runOnce && consecutiveFailures === FAIL_THRESHOLD)
      triggerAlert(`Coordinator health check failed: ${probe.state} (${probe.reason}).`);
  } else {
    if (!runOnce && consecutiveFailures >= FAIL_THRESHOLD) {
      logMessage("Coordinator health verified. Clearing alert state.");
      triggerAlert("Coordinator health check has recovered.");
    }
    consecutiveFailures = 0;
  }
  return probe.state;
}

function loadOptionalEnvFiles(files) {
  const allowedKeys = new Set([
    "COGENTIA_BLACKBOARD_URL",
    "FRACTANET_WATCHDOG_INTERVAL_MS",
    "FRACTANET_WATCHDOG_FAIL_THRESHOLD",
  ]);
  for (const file of files) {
    if (!file) continue;
    const resolved = path.resolve(String(file));
    if (!fs.existsSync(resolved)) continue;
    const content = fs.readFileSync(resolved, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match) continue;
      const key = match[1];
      if (!allowedKeys.has(key)) continue;
      if (process.env[key] != null) continue;
      process.env[key] = unquoteEnvValue(match[2]);
    }
  }
}

function unquoteEnvValue(value) {
  const trimmed = String(value || "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

// Run loop
logMessage(JSON.stringify(createDaemonIdentity({
  service: "fractanet-peer-watchdog",
  version: SERVICE_VERSION,
  target: BLACKBOARD_URL,
  interval_ms: INTERVAL_MS,
  fail_threshold: FAIL_THRESHOLD,
  log_path: logPath,
})));
logMessage(`Peer Watchdog active. Target coordinator: ${BLACKBOARD_URL}`);
logMessage(`Log path: ${logPath}`);

const initial = await checkHealth();
if (runOnce) {
  process.exitCode = initial === "healthy" ? 0 : 1;
} else {
  // Schedule after completion, never overlap checks.
  const next = () => setTimeout(async () => {
    await checkHealth();
    next();
  }, INTERVAL_MS);
  next();
}

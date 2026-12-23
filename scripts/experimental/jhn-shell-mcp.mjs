#!/usr/bin/env node
// Experimental one-tool MCP server for Fracta2. Deliberately separate from
// Cogentia's production MCP service; never expose without transport auth.
// Node.js >= 20. No npm dependencies.
import http from "node:http";
import { spawn } from "node:child_process";
import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { appendFile, open } from "node:fs/promises";
import os from "node:os";
import { pathToFileURL } from "node:url";

const token = process.env.JHN_SHELL_MCP_TOKEN || "";
if (token.length < 32) throw new Error("JHN_SHELL_MCP_TOKEN must have >=32 characters");
const host = process.env.JHN_SHELL_MCP_HOST || "127.0.0.1";
const port = Number(process.env.JHN_SHELL_MCP_PORT || 8798);
const cwd = process.env.JHN_SHELL_MCP_CWD || "/srv/cogentia/repos";
const audit = process.env.JHN_SHELL_MCP_AUDIT || "/tmp/jhn-shell-mcp.audit.jsonl";
const maxOut = 256 * 1024;
// Configurable normal-mode policy within the existing advertised contract.
const contractMaxMs = 120_000;
function configuredMs(name, fallback, ceiling) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value > ceiling)
    throw new Error(name + " must be an integer in 1.." + ceiling);
  return value;
}
const maxMs = configuredMs("JHN_SHELL_MCP_MAX_TIMEOUT_MS", contractMaxMs, contractMaxMs);
const defaultMs = configuredMs("JHN_SHELL_MCP_DEFAULT_TIMEOUT_MS", maxMs, maxMs);
const maxInput = 64 * 1024;
const tool = {
  name: "shell_exec",
  description: "Run a bounded Unix script on Fracta2. Default normal is unprivileged. Explicit super requires an existing canonical COP effect authorization_id plus actor, principal and mandate; sudo must be explicit inside the script. No second broker grants.",
  inputSchema: {
    type: "object",
    properties: {
      command: { type: "string", minLength: 1, maxLength: 32768 },
      execution_mode: { type: "string", enum: ["normal","super"] },
      authorization_id: { type: "string" },
      actor: { type: "string" },
      principal: { type: "string" },
      mandate: { type: "string" },
      timeout_ms: { type: "integer", minimum: 1, maximum: contractMaxMs, description: "Execution limit in ms; normal default "+defaultMs+", normal maximum "+maxMs+". Super uses the existing COP contract." },
      target: { type: "string", enum: ["node:fracta2", "resource://fracta2"] },
    },
    required: ["command"], additionalProperties: false
  }
};
function authenticated(req) {
  const received = (req.headers.authorization || "").replace(/^Bearer /i, "");
  const a = Buffer.from(received), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
function send(res, status, value, extra = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...extra });
  res.end(JSON.stringify(value));
}
function rpc(id, result) { return { jsonrpc: "2.0", id, result }; }
function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } };
}
// Report the actual failed contract without echoing commands or credentials.
function validateCommand(args) {
  const fail = (error_class, field, details = {}) => ({ error_class, phase: "validation", field, ...details });
  if (!args || typeof args !== "object" || Array.isArray(args))return fail("invalid_input", "arguments");
  const allowed=["command","execution_mode","authorization_id","actor","principal","mandate","timeout_ms","target"];
  if (Object.keys(args).some(k=>!allowed.includes(k)))return fail("unknown_argument", "arguments");
  if (typeof args.command !== "string" || !args.command.trim() || args.command.length > 32768)
    return fail("invalid_input", "command", { maximum_length: 32768 });
  const mode=args.execution_mode||"normal";
  if (!["normal","super"].includes(mode))return fail("invalid_input", "execution_mode", { allowed: ["normal","super"] });
  const maximum=mode==="normal"?maxMs:contractMaxMs;
  if (args.timeout_ms!=null && (!Number.isInteger(args.timeout_ms)||args.timeout_ms<1||args.timeout_ms>maximum))
    return fail("execution_timeout_out_of_range", "timeout_ms", {
      requested_timeout_ms: typeof args.timeout_ms==="number"?args.timeout_ms:null,
      minimum_timeout_ms:1, maximum_timeout_ms:maximum, default_timeout_ms:mode==="normal"?defaultMs:contractMaxMs
    });
  if (args.target!=null && !["node:fracta2","resource://fracta2"].includes(args.target))return fail("invalid_input", "target");
  if(mode==="super"){
    const missing_fields=["authorization_id","actor","principal","mandate"].filter(k=>!args[k]);
    if(missing_fields.length)return fail("missing_authorization_inputs","authorization",{missing_fields});
  }
  return null;
}
function systemErrorCode(error) {
  return typeof error?.code==="string" && /^[A-Z0-9_]{1,64}$/.test(error.code)?error.code:null;
}
async function log(receipt) {
  // Audit is mandatory: fail-closed if a receipt cannot be persisted.
  const fh = await open(audit, "a", 0o600);
  try { await fh.writeFile(JSON.stringify(receipt) + "\n"); }
  finally { await fh.close(); }
}
async function run(command, requestedMs) {
  const executionMs = requestedMs ?? defaultMs;
  const startMono = performance.now();
  const id = randomUUID(), started = new Date().toISOString();
  const commandHash = createHash("sha256").update(command).digest("hex");
  const identity = { uid: process.getuid?.(), gid: process.getgid?.(), user: os.userInfo().username, hostname: os.hostname() };
  try {
    await log({ id, event: "started", started, command_sha256: commandHash, identity, cwd, requested_timeout_ms: requestedMs ?? null, execution_timeout_ms: executionMs });
  } catch(e) {
    return {ok:false,invocation_id:id,target:"fracta2",identity,cwd,
      error_class:"audit_write_failed",phase:"before_dispatch",system_code:systemErrorCode(e),
      receipt_status:"unverified",dispatched:false,exit_code:null,signal:null,stdout:"",stderr:"",
      requested_timeout_ms:requestedMs??null,execution_timeout_ms:executionMs};
  }
  const env = { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: os.homedir(), LANG: "C.UTF-8" };
  const child = spawn("/bin/sh", ["-c", command], { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let stdout = "", stderr = "", outSize = 0, clipped = false, timedOut = false;
  let termination = null;
  let observedStdout = 0, observedStderr = 0;
  const terminate = reason => {
    if(termination!==null)return;
    termination=reason;
    try { process.kill(-child.pid, "SIGKILL"); } catch {}
  };
  const collect = (target, buf) => {
    if(target==="stdout")observedStdout+=buf.length;else observedStderr+=buf.length;
    const available = Math.max(0, maxOut - outSize);
    const piece = buf.subarray(0, available);
    outSize += piece.length;
    if (piece.length !== buf.length) clipped = true;
    if (target === "stdout") stdout += piece.toString("utf8");
    else stderr += piece.toString("utf8");
    if (clipped) terminate("output_limit_exceeded");
  };
  child.stdout.on("data", b => collect("stdout", b));
  child.stderr.on("data", b => collect("stderr", b));
  const timer = setTimeout(() => {
    if(termination===null){
      timedOut=true;
      terminate("execution_timeout");
    }
  }, executionMs);
  const outcome = await new Promise(resolve => {
    child.once("error", e => resolve({ code: null, signal: null, error: e.code || "spawn_error" }));
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  clearTimeout(timer);
  const error_class = termination || (outcome.error ? "process_spawn_failed" :
    outcome.signal ? "process_signaled" : outcome.code !== 0 ? "process_exit_nonzero" : null);
  const diagnostic = {
    error_class, phase: outcome.error ? "spawn" : "execution",
    elapsed_ms: Math.round(performance.now()-startMono),
    requested_timeout_ms: requestedMs ?? null, execution_timeout_ms: executionMs,
    output_limit_bytes: maxOut, captured_output_bytes: outSize,
    observed_stdout_bytes: observedStdout, observed_stderr_bytes: observedStderr,
    exit_code: outcome.code, signal: outcome.signal, error: outcome.error || null,
    timeout: timedOut, output_truncated: clipped
  };
  const result = { invocation_id: id, target: "fracta2", identity, cwd,
    ok: error_class===null, ...diagnostic, stdout, stderr };
  // Preserve the causal metadata in the existing receipt. Output bodies
  // remain in the authenticated response, not in a blanket persistent log.
  try {
    await log({ id, event: "finished", completed: new Date().toISOString(),
      command_sha256: commandHash, ...diagnostic });
    result.receipt_status="recorded";
  } catch(e) {
    // The effect may already have occurred. Do not lose that observation
    // or misreport an audit failure as a failure to execute.
    result.ok=false;
    result.receipt_status="unverified";
    result.receipt_error={error_class:"audit_write_failed",phase:"finalization",system_code:systemErrorCode(e)};
  }
  return result;
}
// Same COP authority as host.process.run. This is solely an MCP transport.
async function runSuper(args) {
  const modulePath = process.env.JHN_SHELL_SUPER_CLIENT_PATH
    || "/srv/cogentia/repos/cogentia/scripts/lib/super-cop-client.js";
  const {createSuperCopClient} = await import(pathToFileURL(modulePath).href);
  return createSuperCopClient().invoke({
    command:args.command,execution_mode:"super",
    authorization_id:args.authorization_id,actor:args.actor,
    principal:args.principal,mandate:args.mandate,
    target:args.target||"node:fracta2",provider:"unix-process",
    timeout_ms:args.timeout_ms??null,
  });
}
const server = http.createServer(async (req, res) => {
  if (req.url !== "/mcp" || req.method !== "POST") return send(res, 404, { error: "not_found" });
  if (!authenticated(req)) return send(res, 401, { error: "unauthorized" },
    { "www-authenticate": 'Bearer realm="jhn-shell-mcp"' });
  let raw = "", requestId = null, phase = "request_parse";
  try {
    for await (const part of req) {
      raw += part;
      if (raw.length > maxInput) return send(res, 413, { error: "input_too_large" });
    }
    const msg = JSON.parse(raw);
    requestId = typeof msg?.id==="string" || typeof msg?.id==="number" ? msg.id : null;
    phase="request_dispatch";
    if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return send(res, 400, rpcError(msg.id ?? null, -32600, "Invalid Request"));
    if (msg.method === "notifications/initialized") { res.writeHead(202); return res.end(); }
    if (msg.method === "initialize") return send(res, 200, rpc(msg.id, {
      protocolVersion: "2025-03-26", capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "jhn-fracta2-shell-minimal", version: "0.1.0" }
    }));
    if (msg.method === "ping") return send(res, 200, rpc(msg.id, {}));
    if (msg.method === "tools/list") return send(res, 200, rpc(msg.id, { tools: [tool] }));
    if (msg.method === "tools/call") {
      if (msg.params?.name !== tool.name) return send(res, 200, rpcError(msg.id, -32602, "Unknown tool"));
      const args = msg.params.arguments;
      const invalid = validateCommand(args);
      if(invalid)return send(res,200,rpcError(requestId,-32602,"Invalid governed command",invalid));
      const command=args.command, mode=args.execution_mode||"normal";
      phase="execution";
      const result = mode==="super" ? await runSuper(args) : await run(command,args.timeout_ms);
      return send(res, 200, rpc(msg.id, { content: [{ type: "text", text: JSON.stringify(result) }], isError: result.ok === false || result.exit_code !== 0 }));
    }
    return send(res, 200, rpcError(msg.id, -32601, "Method not found"));
  } catch (e) {
    const malformed=phase==="request_parse" && e instanceof SyntaxError;
    return send(res,200,rpcError(requestId,malformed?-32700:-32603,
      malformed?"Invalid JSON":e.code==="ENOENT"?"Execution environment unavailable":"Internal error",
      {error_class:malformed?"invalid_json":e.code==="ENOENT"?"execution_environment_unavailable":"internal_error",
        phase,system_code:systemErrorCode(e),outcome:phase==="execution"?"unknown":"not_dispatched"}));
  }
});
server.listen(port, host, () => console.log("jhn-shell-mcp ready on " + host + ":" + port));

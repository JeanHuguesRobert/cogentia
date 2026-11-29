/**
 * MultiMCP program composition, first local JS slice (#80 / #233).
 * Providers own their MCP catalogs and authority; no second registry.
 * This does not install an independent scheduler or durable work ledger.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseAlan } from "../../tools/alan-lang/grammar.js";
import { start as startAlan, resume as resumeAlan } from "../../tools/alan-lang/run-reference.js";

const PROVIDER = /^[a-z][a-z0-9_-]{0,50}$/;
const MAX_CODE = 16_384;
const MAX_CALLS = 32;

function method(name, params = {}) {
  return { jsonrpc: "2.0", id: 1, method: name, params };
}

function asJson(value) {
  return JSON.parse(JSON.stringify(value));
}

// Preserve actionable, supplier-declared failure classes across Alan, JS IPC
// and the COP Task message. Do not forward arbitrary provider text: it can
// contain secrets, private arguments, or instructions from an untrusted source.
const FAILURE_HINTS = Object.freeze({
  not_found: "Check the reference and source visibility; discover the correct reference.",
  validation: "Review the live tool schema and correct the arguments.",
  invalid_input: "Review the live tool schema and correct the arguments.",
  unknown_tool: "Refresh the capability catalog and select an available tool.",
  tier_forbidden: "Check the required access tier and current mandate.",
  unauthorized: "Check the current authorized provider identity.",
  forbidden: "Check the current access rights and mandate.",
  mandate_required: "Obtain the necessary governed authorization before dispatch.",
  conflict: "Refresh the source state and reconcile the conflict.",
  daemon_timeout: "Check the execution receipt before deciding whether to retry.",
  daemon_unavailable: "Check provider availability and resume when available.",
  not_implemented: "Discover an available implementation of the capability.",
  tool_failed: "Inspect the source tool and its execution receipt if available.",
});
const RPC_FAILURES = new Map([
  [-32700, "validation"], [-32600, "validation"], [-32601, "unknown_tool"],
  [-32602, "validation"], [-32603, "tool_failed"],
]);
// Known source codes are diagnostic vocabulary, never caller-supplied values.
const SOURCE_CODES = new Set([
  "document_not_found", "result_not_found", "missing_ref", "missing_query",
  "invalid_range", "invalid_mode", "forbidden_public_view",
  "skill_not_found", "continuation_not_found", "pattern_not_found",
]);
function mcpToolFailure(provider, name, response) {
  const structured = response?.result?.structuredContent;
  const declared = structured?.error_class ?? structured?.error?.class;
  const rpcCode = response?.error?.code;
  const errorClass = typeof declared === "string" && Object.hasOwn(FAILURE_HINTS, declared)
    ? declared : RPC_FAILURES.get(rpcCode) || "tool_failed";
  const sourceMessage = structured?.error?.message;
  const match = typeof sourceMessage === "string"
    ? /^Cogentia daemon returned HTTP ([45][0-9]{2}): ([a-z_]+)$/.exec(sourceMessage)
    : null;
  const sourceCode = [structured?.data?.error, structured?.error?.code,
    match?.[2], declared].find(value => SOURCE_CODES.has(value));
  const details = [errorClass,
    ...(RPC_FAILURES.has(rpcCode) ? ["JSON-RPC " + rpcCode] : []),
    ...(match && SOURCE_CODES.has(match[2]) ? ["HTTP " + match[1]] : []),
    ...(sourceCode ? [sourceCode] : []),
  ];
  return new Error("mcp_tool_failed:" + provider + ":" + name +
    " [" + details.join("; ") + "] " + FAILURE_HINTS[errorClass]);
}

async function withinDeadline(promise, deadline) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("program_deadline_exceeded");
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() =>
          reject(new Error("program_deadline_exceeded")), remaining);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function createMultiMcpProgramRuntime({ providers, authorizeCall } = {}) {
  if (!providers || typeof providers !== "object" ||
    Object.keys(providers).length === 0 ||
    Object.entries(providers).some(([name, core]) =>
      !PROVIDER.test(name) || !core || typeof core.handleJsonRpc !== "function"))
    throw new TypeError("MCP providers must have distinct valid names and handleJsonRpc");
  if (authorizeCall != null && typeof authorizeCall !== "function")
    throw new TypeError("authorizeCall must be a function");

  async function catalog() {
    const available = Object.create(null);
    for (const [provider, core] of Object.entries(providers)) {
      const response = await core.handleJsonRpc(method("tools/list"));
      if (response?.error || !Array.isArray(response?.result?.tools))
        throw new Error("mcp_catalog_unavailable:" + provider);
      // Inventory is not authorization. Keep every source-advertised tool
      // visible to search/describe, including ones that require a separately
      // governed effect. Admission is checked only at actual dispatch.
      const entries = response.result.tools.filter(tool =>
        typeof tool.name === "string" && tool.name.length > 0);
      const map = new Map();
      for (const tool of entries) {
        if (map.has(tool.name)) throw new Error("mcp_catalog_duplicate_tool:" + provider);
        map.set(tool.name, {
          provider, name: tool.name, description: tool.description || "",
          inputSchema: tool.inputSchema || { type: "object" },
          annotations: tool.annotations || {},
          executionClass: tool.annotations?.readOnlyHint === true
            ? "read_only" : "governed_effect",
        });
      }
      available[provider] = map;
    }
    return available;
  }

  async function search({ query = "", provider = null, limit = 30 } = {}) {
    if (typeof query !== "string" || !Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new TypeError("invalid_mcp_search_query");
    const snapshot = await catalog();
    const q = query.toLowerCase();
    return Object.entries(snapshot).flatMap(([id, entries]) =>
      provider && provider !== id ? [] :
        [...entries.values()].filter(item =>
          (item.name + " " + item.description).toLowerCase().includes(q))
    ).slice(0, limit).map(asJson);
  }

  async function describe({ provider, name } = {}) {
    if (!PROVIDER.test(String(provider || "")) ||
      typeof name !== "string" || !name)
      throw new TypeError("invalid_mcp_capability_reference");
    const snapshot = await catalog();
    const tool = snapshot[provider]?.get(name);
    if (!tool) throw new Error("mcp_capability_not_found");
    return asJson(tool);
  }

  /**
   * A bounded Alan step returns either a terminal value or a serialized
   * native suspension. In particular, a governed-effect suspension DOES
   * NOT invoke its provider; the COP parent owns its delegated effect.
   * Only a host-verified CPS return may be supplied at resume time.
   */
  async function stepAlan({code,inputs={},context=null,resume=null,
    timeoutMs=5000,maxCalls=MAX_CALLS}={}) {
    if(typeof code!=="string"||!code.trim()||code.length>MAX_CODE)
      throw new TypeError("invalid_program_code");
    if(!Number.isSafeInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000||
       !Number.isSafeInteger(maxCalls)||maxCalls<1||maxCalls>MAX_CALLS)
      throw new TypeError("invalid_program_budget");
    const program=parseAlan(code);
    const snapshot=await catalog();
    const deadline=Date.now()+timeoutMs;
    let state=resume
      ? resumeAlan(program,resume.checkpoint,{
        type:"alan.step_result",
        for_suspension:resume.checkpoint?.suspension_id,
        supplied_by:"caller",
        trace:{caller_mediated:true,direct_invocation_by_alan:false,
          execution_performed:true},
        value:resume.value,
      })
      : startAlan(program,{
        args:inputs,context:context?.alanContext||{},
        bounds:{maxSteps:1000,maxStateBytes:131072},
      });
    // Alan's saved Side slots are the logical history of this program.
    // The program budget spans restarts rather than resetting per stage.
    let calls=resume?.checkpoint?.saved_state?.slots?.length||0;
    if(calls>maxCalls)
      throw new Error("tool_not_available_or_budget_exhausted");
    while(state.type==="alan.suspension") {
      if(Date.now()>=deadline)throw new Error("program_deadline_exceeded");
      const capability=state.pending_call?.capability||"";
      const dot=capability.indexOf(".");
      const provider=capability.slice(0,dot),name=capability.slice(dot+1);
      const tool=snapshot[provider]?.get(name);
      if(!tool)throw new Error("mcp_capability_not_found:"+capability);
      if(calls>=maxCalls)
        throw new Error("tool_not_available_or_budget_exhausted");
      if(tool.executionClass!=="read_only"||
        state.pending_call.policy?.effect!=="read_only") {
        return {type:"cop.task.suspension/v1",
          checkpoint:state,
          pending:{
            provider,name,capability,input:state.pending_call.input,
            slot_ordinal:state.pending_call.slot_ordinal,
            executionClass:tool.executionClass,
            policy:state.pending_call.policy,
          },calls};
      }
      if(calls>=maxCalls)throw new Error("tool_not_available_or_budget_exhausted");
      if(authorizeCall&&await withinDeadline(Promise.resolve(
        authorizeCall({provider,tool,context,args:state.pending_call.input})
      ),deadline)!==true)throw new Error("program_tool_authority_denied");
      if(Date.now()>=deadline)throw new Error("program_deadline_exceeded");
      calls++;
      const response=await withinDeadline(
        providers[provider].handleJsonRpc(method("tools/call",{
          name,arguments:state.pending_call.input,
        })),deadline);
      if(response.error||response.result?.isError)
        throw mcpToolFailure(provider,name,response);
      const result=response.result?.structuredContent??
        response.result?.content?.[0]?.text??response.result;
      state=resumeAlan(program,state,{
        type:"alan.step_result",
        for_suspension:state.suspension_id,
        supplied_by:"caller",
        trace:{caller_mediated:true,direct_invocation_by_alan:false,
          execution_performed:true},
        value:{value:asJson(result??null)},
      });
    }
    if(state.type!=="alan.terminal")
      throw new Error(state.error?.code||"alan_execution_failed");
    return {language:"alan",value:asJson(state.result??null),calls};
  }

  async function execute({ language = "javascript", code, timeoutMs = 5_000,
    maxCalls = MAX_CALLS, context = null, inputs = {} } = {}) {
    if (!["javascript", "alan"].includes(language))
      throw new Error("language_executor_unavailable:" + language);
    if (typeof code !== "string" || !code.trim() || code.length > MAX_CODE)
      throw new TypeError("invalid_program_code");
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000 ||
        !Number.isInteger(maxCalls) || maxCalls < 1 || maxCalls > MAX_CALLS)
      throw new TypeError("invalid_program_budget");
    const snapshot = await catalog();

    if (language === "alan") {
      // Alan's interpreter produces caller-mediated suspensions rather than
      // invoking tools. The same local MCP catalogs and authority check apply.
      const program = parseAlan(code);
      let state = startAlan(program, {
        args: inputs,
        context: context?.alanContext || {},
        bounds: { maxSteps: 1000, maxStateBytes: 131072 },
      });
      let calls = 0;
      const deadline = Date.now() + timeoutMs;
      while (state.type === "alan.suspension") {
        if (Date.now() >= deadline) throw new Error("program_deadline_exceeded");
        if (calls >= maxCalls) throw new Error("tool_not_available_or_budget_exhausted");
        const capability = state.pending_call.capability;
        const dot = capability.indexOf(".");
        const provider = capability.slice(0, dot);
        const name = capability.slice(dot + 1);
        const tool = snapshot[provider]?.get(name);
        if (!tool || tool.executionClass !== "read_only" ||
            state.pending_call.policy?.effect !== "read_only")
          throw new Error("tool_not_available_or_budget_exhausted");
        if (authorizeCall && await withinDeadline(
          Promise.resolve(authorizeCall({
            provider, tool, context, args: state.pending_call.input,
          })), deadline) !== true)
          throw new Error("program_tool_authority_denied");
        if (Date.now() >= deadline) throw new Error("program_deadline_exceeded");
        calls++;
        const response = await withinDeadline(
          providers[provider].handleJsonRpc(
            method("tools/call", {
              name, arguments: state.pending_call.input,
            })
          ), deadline);
        if (response.error || response.result?.isError)
          throw mcpToolFailure(provider, name, response);
        const result = response.result?.structuredContent ??
          response.result?.content?.[0]?.text ?? response.result;
        state = resumeAlan(program, state, {
          type: "alan.step_result",
          for_suspension: state.suspension_id,
          supplied_by: "caller",
          trace: { caller_mediated: true, direct_invocation_by_alan: false,
            execution_performed: true },
          value: { value: asJson(result ?? null) },
        });
      }
      if (state.type !== "alan.terminal")
        throw new Error(state.error?.code || "alan_execution_failed");
      return { language, value: asJson(state.result ?? null), calls };
    }

    const names = Object.fromEntries(Object.entries(snapshot)
      .map(([id, values]) => [id, [...values.values()]
        .filter(tool => tool.executionClass === "read_only")
        .map(tool => tool.name)]));
    const childScript = fileURLToPath(
      new URL("./multimcp-program-worker.mjs", import.meta.url));
    // Do not share credentials, filesystem, network or process spawning
    // with the code interpreter. The parent keeps full authority.
    // Linux bwrap creates a separate filesystem and network namespace.
    // The sandbox only sees node + shared libraries + its own source file.
    // No source repository, host configuration or network is mounted.
    const parts = childScript.split("/").slice(1);
    const parents = parts.slice(0, -1).map((_, i) =>
      "/" + parts.slice(0, i + 1).join("/"));
    const child = spawn("/usr/bin/bwrap", [
      "--unshare-all", "--die-with-parent",
      "--ro-bind", "/usr", "/usr",
      "--ro-bind", "/lib", "/lib",
      "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
      ...parents.flatMap(parent => ["--dir", parent]),
      "--ro-bind", childScript, childScript,
      "--chdir", "/tmp",
      "--",
      process.execPath,
      "--permission", "--allow-fs-read=" + childScript,
      "--max-old-space-size=64", childScript,
    ], {
      env: { PATH: "/usr/bin:/bin", LANG: "C" },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let remaining = maxCalls;
    const outcome = await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(value);
      };
      const timer = setTimeout(() => finish(new Error("program_deadline_exceeded")),
        timeoutMs);
      child.on("message", async message => {
        if (message?.type === "finished") return finish(null, {
          language, value: asJson(message.value ?? null), calls: maxCalls - remaining,
        });
        if (message?.type === "failed") return finish(new Error(message.error));
        if (message?.type !== "invoke" || settled) return;
        const { provider, name, id } = message;
        const tool = snapshot[provider]?.get(name);
        if (!tool || tool.executionClass !== "read_only" || remaining <= 0) {
          if (child.connected) child.send({ type: "tool-result", id,
            error: "tool_not_available_or_budget_exhausted" });
          return;
        }
        remaining--;
        try {
          if (authorizeCall && await authorizeCall({ provider, tool, context,
            args: message.args }) !== true)
            throw new Error("program_tool_authority_denied");
          // Authorization may finish after the program deadline. It never
          // licenses a new provider dispatch after the child was terminated.
          if (settled) return;
          const response = await providers[provider].handleJsonRpc(
            method("tools/call", { name, arguments: message.args || {} }));
          if (response.error || response.result?.isError)
            throw mcpToolFailure(provider, name, response);
          const result = response.result?.structuredContent ??
            response.result?.content?.[0]?.text ??
            response.result;
          if (child.connected && !settled) child.send({ type: "tool-result",
            id, value: asJson(result ?? null) });
        } catch (error) {
          if (child.connected && !settled) child.send({ type: "tool-result",
            id, error: String(error.message || error) });
        }
      });
      child.on("error", error => finish(error));
      child.on("exit", code => {
        if (!settled) finish(new Error("program_child_exited:" + code));
      });
      child.send({ type: "start", code, catalog: names,
        syncTimeoutMs: Math.min(1000, timeoutMs) });
    }).finally(() => {
      // Terminate the entire permission-restricted process, including code
      // with unresolved async work; no live sandbox state survives the call.
      child.kill("SIGKILL");
    });
    return outcome;
  }
  return { search, describe, execute, stepAlan };
}

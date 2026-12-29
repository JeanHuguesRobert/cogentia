/**
 * Host capability router (Cogentia #184).
 *
 * semantic capability != provider != transport != node
 *
 * COP/mandate/budget/trace sit between the requesting agent and the
 * machine effecter. Desktop Commander is one provider, selected by target.
 */
import fs from "node:fs";
import { UnixProcessProvider } from "./unix-process-provider.js";
import { diagnosticMetadata } from "./diagnostic-metadata.js";
import { WindowsSshProcessProvider } from "./windows-ssh-process-provider.js";
import { resolveHostMissionAuthority } from "./host-mission-authority.js";
import { normalHostProviderForTarget } from "./john-standing-host-policy.js";
import { maybeRecordCopEffectSpend } from "./cop-surface-accounting.js";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { hostname } from "node:os";
import { registerModule, invokeCapability } from "./v3-modules.js";
import {
  DesktopCommanderProvider,
  fakeDesktopCommanderSpawn,
  defaultDesktopCommanderSpawn,
  HOST_CAPABILITY_MAP,
} from "./desktop-commander-provider.js";
import {
  isEffectfulCapability,
  validateSideEffectAuthorization,
  recordSideEffectExecution,
  canonicalPayloadHash,
  buildEffectPayload,
  buildHostFsWritePayload,
} from "./side-effect-authorization.js";

export const HOST_CAPABILITIES = Object.keys(HOST_CAPABILITY_MAP);

const providers = new Map();
let modulesRegistered = false;

function normalizeFsPath(p) {
  let norm = path.resolve(p).replace(/\\/g, "/");
  if (process.platform === "win32") {
    norm = norm.toLowerCase();
  }
  return norm;
}

/**
 * Filesystem-aware containment check (Cogentia #192 Finding B).
 * Canonicalizes roots and targets using realpathSync to prevent symlink/junction/traversal escapes.
 * For non-existent files (new writes), canonicalizes the nearest existing ancestor.
 *
 * @param {string} candidate
 * @param {string} root
 * @returns {boolean}
 */
export function pathInsideRoot(candidate, root) {
  if (!candidate || !root) return false;

  try {
    const resolvedCandidate = path.resolve(candidate);
    const resolvedRoot = path.resolve(root);

    // 1. Canonicalize root with realpath
    let canonicalRoot;
    try {
      canonicalRoot = fs.realpathSync.native ? fs.realpathSync.native(resolvedRoot) : fs.realpathSync(resolvedRoot);
    } catch {
      // If root does not exist, fail closed
      return false;
    }

    // 2. Canonicalize candidate target
    let canonicalCandidate;
    if (fs.existsSync(resolvedCandidate)) {
      canonicalCandidate = fs.realpathSync.native ? fs.realpathSync.native(resolvedCandidate) : fs.realpathSync(resolvedCandidate);
    } else {
      // Traverse up to find nearest existing parent directory
      let current = path.dirname(resolvedCandidate);
      const remainingSegments = [path.basename(resolvedCandidate)];
      while (!fs.existsSync(current)) {
        const parent = path.dirname(current);
        if (parent === current) {
          return false;
        }
        remainingSegments.unshift(path.basename(current));
        current = parent;
      }
      const canonicalParent = fs.realpathSync.native ? fs.realpathSync.native(current) : fs.realpathSync(current);
      canonicalCandidate = path.join(canonicalParent, ...remainingSegments);
    }

    // 3. Normalized containment comparison
    const normRoot = normalizeFsPath(canonicalRoot);
    const normCandidate = normalizeFsPath(canonicalCandidate);

    const rel = path.relative(normRoot, normCandidate);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  } catch {
    // Fail closed on any resolution error
    return false;
  }
}

function boundedPath(args, root) {
  if (!args?.path) return args;
  if (!pathInsideRoot(args.path, root)) {
    const err = new Error(`path_outside_root: ${args.path}`);
    err.error_class = "path_outside_root";
    throw err;
  }
  return { ...args, path: path.resolve(args.path) };
}

function argumentHash(capability, args) {
  const copy = { ...args };
  if (typeof copy.content === "string") {
    copy.content_bytes = Buffer.byteLength(copy.content, "utf8");
    copy.content_sha256 = `sha256:${createHash("sha256").update(copy.content).digest("hex")}`;
    delete copy.content;
  }
  return canonicalPayloadHash({ capability, ...copy });
}

export function ensureHostCapabilityModules() {
  if (modulesRegistered) return;
  modulesRegistered = true;
  registerModule({
    id: "host.desktop-commander",
    kind: "capability_provider",
    provider: "desktop-commander",
    provides: { capabilities: HOST_CAPABILITIES },
    governance: {
      requires: (input) => {
        if (isEffectfulCapability(input.capability)) {
          return [{ locker: "private", mode: "write" }];
        }
        return [{ locker: "private", mode: "read" }];
      },
      trace_minimum: "host_capability_trace",
    },
    run: async (input) => {
      const provider = input._providerInstance;
      if (!provider) {
        const err = new Error("host provider instance missing");
        err.error_class = "provider_unavailable";
        throw err;
      }
      return provider.invoke(input.capability, input.args || {});
    },
  });
  registerModule({
    id: "host.windows-ssh",
    kind: "capability_provider",
    provider: "windows-ssh",
    provides: { capabilities: ["host.process.run"] },
    governance: {
      requires: [{ locker: "private", mode: "write" }],
      trace_minimum: "host_capability_trace",
    },
    run: async (input) => input._providerInstance.invoke(input.capability, input.args || {}),
  });
  registerModule({
    id: "host.unix-process",
    kind: "capability_provider",
    provider: "unix-process",
    provides: { capabilities: ["host.process.run"] },
    governance: {
      requires: [{ locker: "private", mode: "write" }],
      trace_minimum: "host_capability_trace",
    },
    run: async (input) => input._providerInstance.invoke(input.capability, input.args || {}),
  });
}

export function createHostCapabilityRouter(options = {}) {
  ensureHostCapabilityModules();
  const traces = [];
  const env = options.env || process.env;
  const fsRoot = options.fsRoot || env.COGENTIA_HOST_FS_ROOT || "";
  const defaultTarget = options.target || env.COGENTIA_HOST_NODE_ID || "node:local";
  const defaultProviderName = options.providerName || env.COGENTIA_HOST_FS_PROVIDER || "desktop-commander";
  const providerFactory = options.providerFactory || null;
  const cacheKey = options.cacheKey || "default";

  async function resolveProvider(providerName) {
    const key = `${cacheKey}:${providerName}`;
    if (providers.has(key)) return providers.get(key);
    if (providerFactory) {
      const created = await providerFactory(providerName);
      providers.set(key, created);
      await created.start();
      return created;
    }
    if (providerName === "windows-ssh") {
      const spawned = new WindowsSshProcessProvider({ timeoutMs: options.timeoutMs });
      providers.set(key, spawned);
      await spawned.start();
      return spawned;
    }
    if (providerName === "unix-process") {
      const spawned = new UnixProcessProvider({ cwd: options.cwd, timeoutMs: options.timeoutMs });
      providers.set(key, spawned);
      await spawned.start();
      return spawned;
    }
    if (providerName === "desktop-commander") {
      const useFake = /^(1|true|yes|fake)$/i.test(String(env.COGENTIA_DC_MCP_FAKE || ""));
      const spawned = new DesktopCommanderProvider({
        spawn: useFake ? fakeDesktopCommanderSpawn() : defaultDesktopCommanderSpawn(env),
        cwd: options.cwd,
        env,
        timeoutMs: options.timeoutMs,
      });
      providers.set(key, spawned);
      await spawned.start();
      return spawned;
    }
    const err = new Error(`provider_not_found: ${providerName}`);
    err.error_class = "provider_not_found";
    throw err;
  }

  async function invoke(capability, rawArgs = {}, ctx = {}) {
    const started = new Date().toISOString();
    const traceId = ctx.trace_id || `hct_${randomUUID()}`;
    const target = ctx.target || rawArgs.target || defaultTarget;
    // Infer only a known normal process route; never switch an explicit
    // provider, select a privileged route, or infer authority from a target.
    const inferredProvider = capability === "host.process.run" &&
      (rawArgs.execution_mode ?? "normal") === "normal"
      ? normalHostProviderForTarget(target) : null;
    const providerName = ctx.provider || rawArgs.provider || inferredProvider || defaultProviderName;
    const argsIn = { ...rawArgs };
    delete argsIn.provider;
    delete argsIn.target;
    delete argsIn.side_effect_authorization;
    delete argsIn.authorization;
    delete argsIn.mandate;
    const submissionKey=argsIn.submission_key;
    delete argsIn.submission_key;

    const actor = ctx.actor || ctx.auth?.actor || null;
    const principal = ctx.principal || ctx.auth?.principal_ref || null;
    const mandate = ctx.mandate || ctx.auth?.mandate_ref || rawArgs.mandate || null;
    const budget = ctx.budget || options.budget || null;
    let effectTarget = null;
    let effectPayload = null;
    let missionAuthority = null;
    let providerAttempted = false;
    let missionFinalized = false;
    let canonicalSettlement = null;
    let providerReceipt = null;
    let providerDiagnostic = null;

    const traceBase = {
      protocol: "cogentia.host_capability_trace/v1",
      trace_id: traceId,
      actor,
      principal,
      mandate,
      capability,
      target,
      provider: providerName,
      argument_hash: argumentHash(capability, argsIn),
      budget: budget ? {
        budget_id: budget.budget_id || "bounded_operations",
        remaining: typeof budget.remaining === "number" ? budget.remaining : undefined,
        used: budget.used_operations || undefined,
      } : null,
      started_at: started,
    };

    const finish = (fields) => {
      const trace = {
        ...traceBase,
        ...fields,
        ended_at: new Date().toISOString(),
      };
      traces.push(trace);
      return trace;
    };

    try {
      if (!HOST_CAPABILITY_MAP[capability] || (["unix-process", "windows-ssh"].includes(providerName) && capability !== "host.process.run")) {
        const err = new Error(`unknown_capability: ${capability}`);
        err.error_class = "unknown_capability";
        throw err;
      }

      // Cogentia #192 Finding C: Identity and Mandate context must not remain optional
      if (!actor && !principal) {
        const err = new Error(`identity_required: capability ${capability} requires authenticated principal or authorized actor`);
        err.error_class = "identity_required";
        throw err;
      }

      if (!mandate) {
        const err = new Error(`mandate_required: capability ${capability} requires explicit or inherited mandate`);
        err.error_class = "mandate_required";
        throw err;
      }

      if (providerName === "windows-ssh" && target !== "node:i7-thinkpad-jhr") {
        const err = new Error(`target_provider_mismatch: windows-ssh cannot route ${target}`);
        err.error_class = "target_provider_mismatch";
        throw err;
      }

      // FBF #318: a local provider cannot claim to execute on an arbitrary
      // remote node merely because the caller supplied a target label.
      // Injected/test providers and separately governed super brokers have
      // their own locality contract; built-in providers run on this host.
      const localNode = hostname().toLowerCase();
      const localTargets = new Set([
        "node:local", `node:${localNode}`, `resource://${localNode}`,
      ]);
      if (!providerFactory && !ctx.providerInstance
          && !(capability === "host.process.run" && argsIn.execution_mode === "super")
          && providerName !== "windows-ssh"
          && !localTargets.has(String(target).toLowerCase())) {
        const err = new Error(`target_provider_mismatch: ${providerName} is local to ${localNode}, not ${target}`);
        err.error_class = "target_provider_mismatch";
        throw err;
      }

      if (providerName === "windows-ssh" && argsIn.execution_mode === "super") {
        const err = new Error("windows_ssh_super_unsupported");
        err.error_class = "privileged_executor_unavailable";
        throw err;
      }

      // Super is a general-purpose script executor behind a distinct
      // privileged broker. Authority comes from COP, not command allowlists.
      const isSuper = capability === "host.process.run" && argsIn.execution_mode === "super";
      if(submissionKey!==undefined&&(typeof submissionKey!=="string"||
        !/^[A-Za-z0-9_.:-]{1,128}$/.test(submissionKey)||capability!=="host.process.run"||
        isSuper||ctx.authorization||ctx.packet_ref!=null||rawArgs.work_ref!=null))
        throw Object.assign(new Error("standing_act_invalid_submission"),{error_class:"standing_act_invalid_submission"});

      if (isSuper && typeof options.privilegedExecutor?.invoke !== "function") {
        const err = new Error("super_requires_independent_privileged_executor");
        err.error_class = "privileged_executor_unavailable";
        throw err;
      }
      if (capability === "host.process.run" && ![undefined, "normal", "super"].includes(argsIn.execution_mode)) {
        const err = new Error("invalid_execution_mode");
        err.error_class = "invalid_execution_mode";
        throw err;
      }

      // FBF 2026-11-18: normal Unix Acts run as the authenticated service
      // operator. Do not deny a mandated Act solely because this account can
      // also write the COP journal. Actual identity/mandate/effect/budget
      // checks, trace and settlement below still apply. Infractions are
      // handled by observation and revocation, not hypothetical UID distrust.

      // Cogentia #192 Finding D: Bounded COP budget enforcement / seam
      if (budget) {
        if (typeof budget.check === "function") {
          const checkResult = budget.check({ capability, actor, principal, mandate, target, args: argsIn });
          if (!checkResult?.allowed) {
            const err = new Error(`budget_exhausted: ${checkResult?.reason || "budget denied"}`);
            err.error_class = "budget_exhausted";
            throw err;
          }
        } else if (typeof budget.remaining === "number") {
          if (budget.remaining <= 0) {
            const err = new Error(`budget_exhausted: budget ${budget.budget_id || "bounded_operations"} has no remaining capacity`);
            err.error_class = "budget_exhausted";
            throw err;
          }
          budget.remaining -= 1;
        } else if (typeof budget.max_operations === "number") {
          budget.used_operations = (budget.used_operations || 0) + 1;
          if (budget.used_operations > budget.max_operations) {
            const err = new Error(`budget_exhausted: operation count exceeded limit (${budget.max_operations})`);
            err.error_class = "budget_exhausted";
            throw err;
          }
        }
      }

      // Super must use a canonical stored COP effect decision. An abstract
      // mission verdict is not itself a spendable effect grant.
      if (isSuper && !ctx.authorization) {
        const err = new Error("super_requires_cop_effect_grant");
        err.error_class = "authorization_missing";
        throw err;
      }
      if (!fsRoot && capability.startsWith("host.fs.")) {
        const err = new Error("COGENTIA_HOST_FS_ROOT is required; refusing blanket filesystem export");
        err.error_class = "fs_root_required";
        throw err;
      }
      const args = argsIn.path ? boundedPath(argsIn, fsRoot) : argsIn;
      const effectful = isEffectfulCapability(capability);
      if (effectful) {
        // Cogentia #192 Finding A: Exact payload binding including content digest, mode, and target
        const payload = buildEffectPayload(capability, argsIn, { target, provider: providerName });
        effectPayload = payload;
        effectTarget = { node: target, path: payload.path || null };
        if (ctx.authorization) {
          validateSideEffectAuthorization(ctx.authorization, { action_class: capability, target: effectTarget, payload });
        } else {
          let denialCode="authorization_missing", denialReason=null;
          missionAuthority = await resolveHostMissionAuthority(options.missionAuthorityResolver, {
            actor, principal, mandate, capability, target, provider: providerName,
            execution_mode: argsIn.execution_mode ?? "normal",
            payload_hash: canonicalPayloadHash(payload),
            effect_target: Object.freeze({ ...effectTarget }),
            ...(submissionKey!==undefined?{submission_key:submissionKey,
              argument_hash:argumentHash(capability,argsIn)}:{}),
            // Never derive the authenticated Principal from tool args.
            // The original branded MCP auth object is kept separate from
            // the lock-enabled router copy, whose spread loses its WeakSet brand.
            caller_auth: ctx.trustedCallerAuth || null,
            command: argsIn.command || null,
            // Internal handler context only; never take a packet ID from tool args.
            packet_ref: ctx.packet_ref ?? null,
          },{onDenied:(code,reason)=>{denialCode=code;denialReason=reason??null;}});
          if (missionAuthority?.replay_only===true){
            const result=missionAuthority.result;
            missionAuthority=null;
            return {...result,duplicate:true};
          }
          if (!missionAuthority) {
            const err = new Error(denialCode==="budget_exhausted"?"budget_exhausted: standing execution budget depleted":denialCode==="authorization_missing"?"authorization_missing: "+(denialReason||"no verified mission or effect grant"):denialCode);
            err.error_class = denialCode;
            throw err;
          }
          if(submissionKey!==undefined&&typeof missionAuthority.recordResult!=="function")
            throw Object.assign(new Error("standing_act_durable_receipt_unavailable"),
              {error_class:"standing_act_durable_receipt_unavailable"});
        }
      }

      if (providerName === "windows-ssh") args.target = target;
      if (args.command && effectful && !ctx.allowProcess) {
        // Process execution is never implicit merely because DC exposes it.
        if (capability === "host.process.run" && !ctx.authorization && !missionAuthority) {
          const err = new Error("host.process.run requires authorization");
          err.error_class = "authorization_missing";
          throw err;
        }
      }

      const admittedRecipe = !isSuper && typeof options.resolveAdmittedRecipe === "function"
        ? await options.resolveAdmittedRecipe({
            command: args.command, capability, target, provider: providerName,
            executionMode: args.execution_mode ?? "normal", timeoutMs: args.timeout_ms,
            missionAuthority, callerAuth: ctx.trustedCallerAuth, packetRef: ctx.packet_ref ?? null,
          })
        : null;
      const providerInstance = isSuper
        ? { invoke: (_capability, governedArgs) => options.privilegedExecutor.invoke({
            command: governedArgs.command,
            timeout_ms: governedArgs.timeout_ms,
            target, actor, principal, mandate,
            payload_hash: canonicalPayloadHash(effectPayload),
            provider: providerName,
            authorization_id: ctx.authorization?.authorization_id,
          }) }
        : admittedRecipe || ctx.providerInstance || await resolveProvider(providerName);
      if (missionAuthority?.beforeDispatch) {
        const current = await missionAuthority.beforeDispatch();
        if (current !== true) {
          throw Object.assign(new Error("standing_authority_revoked_or_changed_before_dispatch"),
            {error_class:"standing_authority_revoked_or_changed_before_dispatch"});
        }
      }
      providerAttempted = true;
      const result = await invokeCapability(
        capability,
        { capability, args, _providerInstance: providerInstance },
        { auth: ctx.auth, provider: providerName }
      );
      // Bind what the provider actually returned, without copying its
      // potentially confidential output into accounting. This is transport
      // evidence, not proof that arbitrary stdout is an authoritative receipt.
      providerDiagnostic = diagnosticMetadata(result);
      providerReceipt = {
        trace_id: traceId,
        receipt_hash: canonicalPayloadHash(result ?? null),
        status: result?.ok === true ? "success" : "failed",
        output_truncated: result?.output_truncated === true,
      };
      if (missionAuthority?.finalize) {
        canonicalSettlement = await missionAuthority.finalize({
          attempted: true, ok: result?.ok === true,
          receipt: providerReceipt,
        });
        missionFinalized = true;
        if (canonicalSettlement?.ok !== true) {
          throw Object.assign(new Error("canonical_standing_budget_settlement_failed"),
            {error_class:"canonical_standing_budget_settlement_failed"});
        }
      }

      if (isSuper && result?.cop_reserved !== true) {
        const error = new Error(result?.error || "broker_did_not_reserve_cop");
        error.error_class = result?.error || "broker_did_not_reserve_cop";
        throw error;
      }

      // The broker has already reserved the same canonical COP grant before
      // running the script. Never revalidate it as unused after execution.
      if (isSuper && result?.cop_reserved === true) {
        if (!ctx.authorization || result.authority_id !== ctx.authorization.authorization_id
            || result.payload_hash !== canonicalPayloadHash(effectPayload)) {
          throw Object.assign(new Error("invalid_broker_cop_receipt"),
            {error_class:"invalid_broker_cop_receipt"});
        }
      }
      const effectVerification = effectful && missionAuthority
        ? await (async () => {
            const receipt = {
              transport: providerName, operation: capability,
              ok: result?.ok === true,
              status: result?.ok === true ? "success" : "failed",
            };
            const cop = canonicalSettlement || (result?.ok === true
              ? await maybeRecordCopEffectSpend({
                  action_class: capability, authorization_id: `mission-effect:${traceId}`,
                  authority_origin: "verified_mission", actor, principal,
                  mandate_id: mandate, payload_hash: canonicalPayloadHash(effectPayload),
                  receipt,
                })
              : { ok: false, reason: "effect_not_verified" });
            return { ok: result?.ok === true, verification: {
              accounting_complete: cop.ok === true, cop_spend: cop,
            } };
          })()
        : isSuper && result?.cop_reserved === true
        ? await (async () => {
            const cop_spend = await maybeRecordCopEffectSpend({
              action_class:capability,authorization_id:ctx.authorization.authorization_id,
              authority_origin:ctx.authorization.authority_origin,principal,actor,
              mandate_id:mandate,payload_hash:canonicalPayloadHash(effectPayload),
              receipt:{transport:providerName,operation:capability,ok:result.ok===true,
                status:result.ok===true?"success":"failed"},
            });
            return {ok:result.ok===true,authorization_id:ctx.authorization.authorization_id,
              verification:{accounting_complete:cop_spend.ok===true,cop_spend}};
          })()
        : effectful
        ? await recordSideEffectExecution({
          authorization: ctx.authorization,
          action_class: capability,
          target: effectTarget,
          payload: effectPayload,
          receipt: {
            transport: providerName,
            operation: capability,
            ok: result?.ok === true,
            status: result?.ok === true ? "success" : "failed",
          },
        })
        : null;

      const trace = finish({
        status: result?.ok === false ? "error" : "ok",
        effect_observation: "provider_result_observed",
        diagnostic: providerDiagnostic,
        upstream_tool: result.upstream_tool,
        observed_host: result.identity?.hostname || null,
        observed_os: result.identity?.os || null,
        exit_code: result.exit_code ?? null,
        authorization_id: ctx.authorization?.authorization_id || missionAuthority?.authority_id || null,
        provider_receipt: providerReceipt,
        authority_origin: missionAuthority ? "verified_mission" : "effect_grant",
        verification: effectVerification
          ? {
            ok: effectVerification.ok === true,
            accounting_complete: effectVerification.verification?.accounting_complete === true,
            cop_spend: effectVerification.verification?.cop_spend || null,
          }
          : { ok: true },
      });
      const response={...result,trace};
      if(missionAuthority?.recordResult){
        const saved=missionAuthority.recordResult(response);
        if(!saved.ok)throw Object.assign(new Error(saved.error||"standing_act_receipt_unresolved"),
          {error_class:saved.error||"standing_act_receipt_unresolved"});
      }
      return response;
    } catch (err) {
      // FBF: a reserved standing mission must not leak its hard budget if a
      // path/provider fails before dispatch. An attempted process may already
      // have had effects even when the receipt is lost: account one step.
      if (missionAuthority?.finalize && !missionFinalized) {
        try {
          const settled = await missionAuthority.finalize({
            attempted: providerAttempted, ok:false,
            receipt:providerReceipt || {trace_id:traceId,status: providerAttempted ? "failed_or_uncertain" : "not_dispatched"},
          });
          missionFinalized=settled?.ok===true;
          if (!missionFinalized) err.canonical_accounting_error="standing_finalize_unconfirmed";
        } catch (accountingError) {
          err.canonical_accounting_error=accountingError.error_class || "standing_finalize_unconfirmed";
        }
      }
      const trace = finish({
        status: "error",
        effect_observation: providerDiagnostic !== null ? "provider_result_observed" :
          providerAttempted ? "dispatch_attempted_result_unknown" : "not_dispatched",
        diagnostic: diagnosticMetadata(err.diagnostic),
        ...(providerDiagnostic ? {provider_diagnostic:providerDiagnostic} : {}),
        error_class: err.error_class || "host_capability_error",
        error: err.message,
        authorization_id: ctx.authorization?.authorization_id || missionAuthority?.authority_id || null,
        provider_receipt: providerReceipt,
        verification: { ok: false, accounting_complete: missionFinalized,
          ...(err.canonical_accounting_error ? {accounting_error:err.canonical_accounting_error} : {}) },
      });
      err.trace = trace;
      throw err;
    }
  }

  async function stop() {
    for (const [key, provider] of providers) {
      if (key.startsWith(`${cacheKey}:`) && provider?.stop) {
        await provider.stop();
        providers.delete(key);
      }
    }
  }

  return {
    invoke,
    stop,
    traces,
    fsRoot,
    defaultTarget,
    defaultProviderName,
  };
}

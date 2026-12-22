/**
 * v3 module/capability seam (Cogentia #80 / #108).
 *
 * Additive-by-policy: this does NOT replace, wrap, or require migrating any
 * existing v2 command in scripts/cogentia.js. v2 keeps running exactly as
 * it is. From v3 onward, *new* capabilities register here instead of being
 * added as another ad-hoc cmd* function -- CLI/daemon/MCP surfaces then
 * call the registered module rather than reimplementing its logic.
 *
 * Kept intentionally small: only what the first real module (corpus.locate)
 * actually needs. Expand only when a second module needs more -- do not
 * pre-build fields nothing calls yet.
 *
 * @typedef {{locker: "public"|"private", mode: "read"|"write"}} AccessRequirement
 *
 * @typedef {Object} ModuleDescriptor
 * @property {string} id - unique module id, e.g. "corpus.locate"
 * @property {string} kind - e.g. "capability_provider"
 * @property {{capabilities: string[]}} provides
 * @property {(input: object) => Promise<object>|object} [run]
 * @property {() => Promise<Function>|Function} [load] - alternative to run;
 *   loads only the implementation, without caller inputs or authority.
 *   Concurrent first calls share one initialization.
 * @property {object} [governance]
 * @property {AccessRequirement[] | ((input: object) => AccessRequirement[])} [governance.requires]
 *   Static list, or a function of the call's own input (e.g. a target repo),
 *   for capabilities whose required locker isn't known until called -- see
 *   "one key, two lockers" in research/intent.md S13.2. Empty/absent means
 *   no permission required (today's public-read baseline).
 * @property {string} [governance.trace_minimum] - e.g. "none" (descriptive only, not yet enforced)
 */

const registry = new Map();

function lazyRun(load) {
  let implementation;
  return async input => {
    if (!implementation) {
      implementation = Promise.resolve().then(() => load()).then(run => {
        if (typeof run !== "function") throw new Error("module.load must return a function");
        return run;
      }).catch(error => {
        // Do not keep a rejected initialization promise. A provider whose
        // loader can recover may be mobilized again by a subsequent call.
        implementation = undefined;
        throw error;
      });
    }
    const run = await implementation;
    return run(input);
  };
}

export function registerModule(descriptor) {
  if (!descriptor || typeof descriptor !== "object") {
    throw new Error("registerModule: descriptor object required");
  }
  if (!descriptor.id) throw new Error("registerModule: descriptor.id required");
  const lazy = descriptor.load !== undefined;
  if (lazy ? (typeof descriptor.load !== "function" || descriptor.run !== undefined)
           : typeof descriptor.run !== "function") {
    throw new Error(`registerModule(${descriptor.id}): descriptor.run must be a function, or provide a single load function instead`);
  }
  if (!descriptor.provides?.capabilities?.length) {
    throw new Error(`registerModule(${descriptor.id}): provides.capabilities (non-empty array) required`);
  }
  const registered = lazy ? { ...descriptor, run: lazyRun(descriptor.load) } : descriptor;
  registry.set(descriptor.id, registered);
  return registered;
}

export function listModules() {
  return [...registry.values()].map(d => ({
    id: d.id,
    kind: d.kind || "capability_provider",
    provider: d.provider || null,
    provides: d.provides,
    governance: d.governance || null,
  }));
}

export function findModulesByCapability(capability) {
  return [...registry.values()].filter(d => d.provides.capabilities.includes(capability));
}

export function getModule(id) {
  return registry.get(id) || null;
}

const DEFAULT_LOCKERS = {
  public: { read: true, write: false },
  private: { read: false, write: false },
};

function resolveRequirements(module, input) {
  const requires = module.governance?.requires;
  if (typeof requires === "function") return requires(input) || [];
  return requires || [];
}

/**
 * Check a module's declared access requirements against the caller's
 * lockers grant (see cogentia-mcp-auth.js: deriveLockers, "one key, two
 * lockers"). Throws error_class "tier_forbidden" -- same shape the MCP
 * layer's requireMutate already throws, so nothing downstream needs to
 * special-case where the check happened.
 */
function checkGovernance(module, input, auth) {
  const requirements = resolveRequirements(module, input);
  if (!requirements.length) return;
  const lockers = auth?.lockers || DEFAULT_LOCKERS;
  for (const { locker, mode } of requirements) {
    const grant = lockers[locker];
    if (!grant?.[mode]) {
      const err = new Error(
        `tier_forbidden: ${module.id} requires ${locker}.${mode}. reason=${auth?.reason || "no_auth_context"}`
      );
      err.error_class = "tier_forbidden";
      throw err;
    }
  }
}

/**
 * Invoke a module providing `capability`.
 *
 * When only one module provides the capability, it is selected (the
 * historical single-provider behaviour). When several providers exist,
 * pass `provider` (descriptor.provider or descriptor.id) or `moduleId`.
 * Ambiguous selection is rejected, including when a provider label matches
 * several modules. Registration order never establishes provider identity.
 *
 * `auth` (optional) is the caller's resolved lockers grant. Every surface
 * (CLI, daemon, MCP) is expected to resolve its own `auth` and pass it here
 * -- this is the one enforcement point all of them share, so none of them
 * has to re-derive permission logic on its own.
 */
export async function invokeCapability(capability, input, { auth, provider, moduleId } = {}) {
  const candidates = findModulesByCapability(capability);
  if (!candidates.length) {
    const err = new Error(`No v3 module provides capability "${capability}"`);
    err.error_class = "capability_not_found";
    throw err;
  }
  const selected = candidates.filter((candidate) =>
    (!moduleId || candidate.id === moduleId) &&
    (!provider || candidate.provider === provider || candidate.id === provider)
  );
  if (!selected.length) {
    const err = new Error(`No v3 module matches the requested provider/module for capability "${capability}"`);
    err.error_class = "provider_not_found";
    throw err;
  }
  if (selected.length > 1) {
    const err = new Error(`Ambiguous v3 capability "${capability}"; select a unique provider or moduleId`);
    err.error_class = "provider_ambiguous";
    throw err;
  }
  const [module] = selected;
  checkGovernance(module, input, auth);
  return module.run({ ...input, auth });
}

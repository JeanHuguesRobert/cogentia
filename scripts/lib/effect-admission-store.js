/**
 * Durable #171 admission store. Cross-process mint / check / consume.
 * Default file: ~/.cogentia/effect-admission.json
 * Tests: resetAdmissionStore() switches to memory.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { withVerifiedHop } from "./effect-admission-packets.js";

export function createMemoryStore() {
  const admissions = new Map();
  return {
    kind: "memory",
    putAdmission(admission) {
      admissions.set(admission.admission_id, structuredClone({ ...admission, consumed_at: admission.consumed_at || null }));
    },
    getAdmission(id) {
      const row = admissions.get(id);
      return row ? structuredClone(row) : null;
    },
    isConsumed(id) {
      const row = admissions.get(id);
      return Boolean(row?.consumed_at);
    },
    markConsumed(id, extra = {}) {
      const row = admissions.get(id) || { admission_id: id };
      row.consumed_at = new Date().toISOString();
      admissions.set(id, withVerifiedHop(row, row.consumed_at, extra));
    },
    reset() {
      admissions.clear();
    },
  };
}

export function resolveAdmissionStorePath(env = process.env) {
  const explicit = String(env.COGENTIA_SEA_STORE_PATH || "").trim();
  if (explicit) return explicit;
  const base = String(env.COGENTIA_OPS_STATE_DIR || env.COGENTIA_STATE_DIR || "").trim()
    || path.join(os.homedir(), ".cogentia");
  return path.join(base, "effect-admission.json");
}

export function createFileStore(filePath) {
  function load() {
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : { admissions: {} };
    } catch {
      return { admissions: {} };
    }
  }
  function save(data) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    // Admission decisions are bearer-capable material: never create a
    // world-readable file, even under a permissive service umask.
    fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    try {
      fs.renameSync(tmp, filePath);
    } catch {
      fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    }
    // Existing files may predate this invariant (or have permissive modes).
    fs.chmodSync(filePath, 0o600);
  }
  return {
    kind: "file",
    path: filePath,
    putAdmission(admission) {
      const data = load();
      data.admissions = data.admissions || {};
      const prev = data.admissions[admission.admission_id] || {};
      data.admissions[admission.admission_id] = {
        ...prev,
        ...admission,
        consumed_at: prev.consumed_at || admission.consumed_at || null,
      };
      save(data);
    },
    getAdmission(id) {
      const row = load().admissions?.[id];
      return row ? { ...row } : null;
    },
    isConsumed(id) {
      return Boolean(load().admissions?.[id]?.consumed_at);
    },
    markConsumed(id, extra = {}) {
      const data = load();
      data.admissions = data.admissions || {};
      const prev = data.admissions[id] || { admission_id: id };
      prev.consumed_at = new Date().toISOString();
      data.admissions[id] = withVerifiedHop(prev, prev.consumed_at, extra);
      save(data);
    },
    reset() {
      save({ admissions: {} });
    },
  };
}

export function createDefaultStore(env = process.env) {
  if (String(env.COGENTIA_SEA_STORE || "").trim().toLowerCase() === "memory") {
    return createMemoryStore();
  }
  return createFileStore(resolveAdmissionStorePath(env));
}

let activeStore = null;

export function setAdmissionStore(store) {
  activeStore = store;
  return store;
}

export function getAdmissionStore(env = process.env) {
  if (!activeStore) activeStore = createDefaultStore(env);
  return activeStore;
}

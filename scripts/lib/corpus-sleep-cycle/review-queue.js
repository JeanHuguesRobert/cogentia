// File: scripts/lib/corpus-sleep-cycle/review-queue.js
// Description: Governed Advisory Review Queue for Corpus Sleep Cycle signals.
//
// Invariants:
// - Zero automatic mutation: NEVER writes to, edits, publishes or deletes source markdown files.
// - All Monte Carlo signals land exclusively in this queue for human or governed review.
// - LLM or heuristic outputs are strictly advisory candidates.
// - Append-only JSONL storage with full provenance and immutable history.

import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";

export const REVIEW_DECISIONS = Object.freeze({
  PENDING: "pending_review",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  QUARANTINED: "quarantined",
});

// Historical test harness wrote this exact fixture into the operational queue.
// Keep the original and decision; never count it as empirical learning.
export function isHistoricalTestSignal(s){
  return /^sig_test_dummy_\d+_[a-z0-9]{4,6}$/.test(s?.id||"")&&
    s.method==="test_harness"&&s.provenance?.run_id==="test"&&
    s.signal_kind==="possible_contradiction"&&s.finding==="Synthetic test contradiction"&&
    s.doc_a?.id==="a"&&s.doc_a?.path==="a.md"&&s.doc_a?.excerpt==="excerpt A"&&
    s.doc_b?.id==="b"&&s.doc_b?.path==="b.md"&&s.doc_b?.excerpt==="excerpt B";
}

// A case is a derived dossier of observations, NOT a merged judgment.
// Unpinned historical evidence is grouped only within its original run.
// Distinct pinned versions, methods and non-duplication findings stay separate.
function reviewCaseKey(s){
  if(s.signal_kind!=="duplication"||!s.method)return JSON.stringify(["signal",s.id]);
  const refs=[s.doc_a,s.doc_b].map(d=>[d?.path||"",d?.revision||"",d?.blob||""]);
  if(refs.some(r=>!r[0]))return JSON.stringify(["signal",s.id]);
  refs.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const pinned=refs.every(r=>r[1]&&r[2]);
  const run=pinned?null:s.provenance?.run_id;
  if(!pinned&&!run)return JSON.stringify(["signal",s.id]);
  return JSON.stringify(["duplication",s.method,refs,pinned?"pinned":run]);
}
export function projectReviewCases(signals){
  const cases=new Map();
  let fixtureCount=0,acceptedReal=0;
  for(const s of signals){
    if(isHistoricalTestSignal(s)){fixtureCount++;continue;}
    if(s.review_status==="accepted")acceptedReal++;
    if(s.superseded_by||s.review_status&&s.review_status!==REVIEW_DECISIONS.PENDING)continue;
    const key=reviewCaseKey(s);
    let c=cases.get(key);
    if(!c){
      c={case_id:"review:"+createHash("sha256").update(key).digest("hex"),
        signal_kind:s.signal_kind,method:s.method||null,
        pair:[s.doc_a?.path||null,s.doc_b?.path||null],
        evidence_basis:s.signal_kind==="duplication"&&s.doc_a?.revision&&s.doc_a?.blob&&s.doc_b?.revision&&s.doc_b?.blob?"pinned_documents":"historical_observations",
        representative_id:s.id,observations:[],findings:new Set(),max_confidence:0};
      cases.set(key,c);
    }
    c.observations.push(s);
    c.findings.add(s.finding||"");
    c.max_confidence=Math.max(c.max_confidence,Number(s.confidence)||0);
  }
  return {fixture_count:fixtureCount,accepted_nonfixture_count:acceptedReal,
    cases:[...cases.values()].map(({findings,...c})=>({...c,observation_count:c.observations.length,distinct_findings:findings.size}))};
}

export class SleepCycleReviewQueue {
  constructor(options = {}) {
    this.root = path.resolve(options.root || process.cwd());
    this.queueDir = path.join(this.root, ".cogentia");
    this.queueFile = path.join(this.queueDir, "sleep_cycle_review_queue.jsonl");
    this.decisionsFile = path.join(this.queueDir, "sleep_cycle_review_decisions.jsonl");

    this._ensureStorage();
  }

  _ensureStorage() {
    fs.mkdirSync(this.queueDir, { recursive: true });
    // Concurrent initialization must never truncate another writer's file.
    for(const file of [this.queueFile,this.decisionsFile]){
      const fd=fs.openSync(file,"a",0o600);fs.closeSync(fd);
    }
  }

  _withWriteLock(work,{requireConcurrent=false,maxWaitMs=1000,beforeWrite=()=>{}}={}){
    // Reuse the append-only queue inode as the lock. Never rename/unlink it
    // while writers exist. The child shares the open file description; the
    // kernel releases its lock when the last descriptor closes, even on death.
    // Other platforms retain the legacy single-writer mode; no new foreground
    // admission there until a shared locking mechanism is qualified.
    if(process.platform!=="linux"){
      if(requireConcurrent)throw Object.assign(Error("review_queue_lock_unavailable"),{code:"REVIEW_QUEUE_LOCK_UNAVAILABLE"});
      beforeWrite();return work(undefined);
    }
    const fd=fs.openSync(this.queueFile,fs.constants.O_APPEND|fs.constants.O_RDWR|fs.constants.O_NOFOLLOW);
    try{
      const st=fs.fstatSync(fd);
      if(!st.isFile())throw Error("review_queue_not_regular");
      const wait=Math.max(0,Math.min(1000,Math.floor(maxWaitMs)));
      const args=wait?["-w",String(wait/1000),"-E","75","3"]:["-n","-E","75","3"];
      const locked=spawnSync("flock",args,{stdio:["ignore","ignore","pipe",fd],timeout:wait+250});
      if(locked.status===75||locked.error?.code==="ETIMEDOUT")
        throw Object.assign(Error("review_queue_busy"),{code:"REVIEW_QUEUE_BUSY"});
      if(locked.error||locked.status!==0)
        throw Object.assign(Error("review_queue_lock_unavailable"),{code:"REVIEW_QUEUE_LOCK_UNAVAILABLE"});
      const current=fs.lstatSync(this.queueFile);
      if(current.dev!==st.dev||current.ino!==st.ino)throw Error("review_queue_inode_changed");
      beforeWrite();return work(fd);
    }finally{fs.closeSync(fd);}
  }

  /**
   * Append candidate signals into the review queue.
   * Duplicates by ID are deduplicated.
   */
  appendSignals(signals = [], options={}) {
    if (!Array.isArray(signals) || signals.length === 0) return { added: 0, total: this.count() };
    return this._withWriteLock(fd=>{

    const existing = this.loadAllSignalsMap();
    let added = 0;
    const linesToAppend = [];

    for (const sig of signals) {
      if (!sig || !sig.id) continue;
      if (!existing.has(sig.id)) {
        existing.set(sig.id, sig);
        linesToAppend.push(JSON.stringify(sig));
        added++;
      }
    }

    if (linesToAppend.length > 0) {
      options.beforeWrite?.();
      fs.appendFileSync(fd??this.queueFile, linesToAppend.join("\n") + "\n", "utf8");
      if(fd!==undefined)fs.fsyncSync(fd);
    }

    return { added, total: existing.size };
    },options);
  }

  /**
   * Load all signals stored in the queue.
   */
  loadAllSignalsMap() {
    const map = new Map();
    if (!fs.existsSync(this.queueFile)) return map;

    const content = fs.readFileSync(this.queueFile, "utf8");
    const lines = content.split("\n").filter((l) => l.trim().length > 0);

    for (const line of lines) {
      try {
        const sig = JSON.parse(line);
        if (sig && sig.id) map.set(sig.id, sig);
      } catch {
        // Skip malformed line
      }
    }

    // Overlay decisions
    const decisions = this.loadAllDecisions();
    for (const dec of decisions) {
      if (map.has(dec.signal_id)) {
        const sig = map.get(dec.signal_id);
        sig.review_status = dec.decision;
        sig.review_decision = dec;
      }
    }

    // #271: supersession is a derived view; immutable findings and human
    // decisions remain intact. Only same-interaction predecessors may be hidden.
    for (const sig of map.values()) {
      if (sig.signal_kind !== "interaction_evidence") continue;
      for (const priorId of sig.supersedes || []) {
        const prior = map.get(priorId);
        if (prior && prior.id !== sig.id && prior.signal_kind === sig.signal_kind && prior.interaction_ref === sig.interaction_ref) prior.superseded_by = sig.id;
      }
    }

    return map;
  }

  loadAllDecisions() {
    const list = [];
    if (!fs.existsSync(this.decisionsFile)) return list;

    const content = fs.readFileSync(this.decisionsFile, "utf8");
    const lines = content.split("\n").filter((l) => l.trim().length > 0);

    for (const line of lines) {
      try {
        const d = JSON.parse(line);
        if (d && d.signal_id) list.push(d);
      } catch {
        // Skip malformed line
      }
    }
    return list;
  }

  /**
   * List pending review signals.
   */
  listPending(options = {}) {
    const all = Array.from(this.loadAllSignalsMap().values());
    let pending = all.filter((s) => !s.superseded_by && (s.review_status === REVIEW_DECISIONS.PENDING || !s.review_status));

    if (options.kind) {
      pending = pending.filter((s) => s.signal_kind === options.kind);
    }
    if (options.minConfidence != null) {
      pending = pending.filter((s) => (s.confidence ?? 0) >= options.minConfidence);
    }
    if (options.limit != null && options.limit > 0) {
      pending = pending.slice(0, options.limit);
    }

    return pending;
  }

  projectReviewCases(){
    return projectReviewCases(this.loadAllSignalsMap().values());
  }

  /**
   * Record a human or governed review decision.
   */
  recordReviewDecision(signalId, { decision, reviewer = "operator", notes = "" } = {}) {
    if (!Object.values(REVIEW_DECISIONS).includes(decision)) {
      throw new Error(`Invalid review decision '${decision}'. Expected one of: ${Object.values(REVIEW_DECISIONS).join(", ")}`);
    }

    return this._withWriteLock(()=>{
    const all = this.loadAllSignalsMap();
    if (!all.has(signalId)) {
      throw new Error(`Signal '${signalId}' not found in review queue.`);
    }
    if(all.get(signalId).review_decision?.derived_resolution)
      throw Error("derived_resolution_requires_explicit_correction");
    if(all.get(signalId).method==="reviewed_navigation_dependency_change"&&decision==="accepted")
      throw Error("derived_resolution_requires_verified_effect");

    const decisionRecord = {
      signal_id: signalId,
      decision,
      reviewer,
      notes,
      decided_at: new Date().toISOString(),
    };

    const fd=fs.openSync(this.decisionsFile,"a");
    try{fs.appendFileSync(fd, JSON.stringify(decisionRecord) + "\n", "utf8");fs.fsyncSync(fd);}
    finally{fs.closeSync(fd);}
    return decisionRecord;
    });
  }

  // Narrow typed restitution. The caller verifies the published effect;
  // the existing queue serializes the terminal decision with other writers.
  recordDerivedResolution(signalId,resolution,{beforeWrite=()=>{}}={}){
    return this._withWriteLock(()=>{
      const signal=this.loadAllSignalsMap().get(signalId);
      if(resolution?.schema!=="cogentia.derived-review-resolution/v1"||
         resolution.candidate_id!==signalId||!["applied","maintained"].includes(resolution.outcome)||
         typeof resolution.reason!=="string"||!resolution.reason.trim()||
         !signal||signal.method!=="reviewed_navigation_dependency_change"||
         signal.doc_a?.blob!==resolution.previous_guide_blob||signal.doc_b?.blob!==resolution.graph_blob||
         signal.maintenance?.packet_ref!==resolution.packet_ref)throw Error("derived_resolution_signal_mismatch");
      const prior=signal.review_decision?.derived_resolution;
      if(prior){
        if(JSON.stringify(prior)===JSON.stringify(resolution))return {changed:false,decision:signal.review_decision};
        throw Error("derived_resolution_conflict");
      }
      if(signal.review_status!=="pending_review")throw Error("derived_resolution_not_pending");
      beforeWrite();
      const record={signal_id:signalId,decision:"accepted",reviewer:resolution.reviewer,notes:resolution.reason,
        decided_at:new Date().toISOString(),derived_resolution:resolution};
      const fd=fs.openSync(this.decisionsFile,"a");
      try{fs.appendFileSync(fd,JSON.stringify(record)+"\n","utf8");fs.fsyncSync(fd);}
      finally{fs.closeSync(fd);}
      return {changed:true,decision:record};
    },{requireConcurrent:true,maxWaitMs:250});
  }

  /**
   * Get queue statistics summary.
   */
  getQueueStats() {
    const all = Array.from(this.loadAllSignalsMap().values());
    const byStatus = {
      pending_review: 0,
      accepted: 0,
      rejected: 0,
      quarantined: 0,
    };
    const byKind = {};

    for (const s of all) {
      const status = s.review_status || "pending_review";
      byStatus[status] = (byStatus[status] || 0) + 1;

      const kind = s.signal_kind || "unknown";
      byKind[kind] = (byKind[kind] || 0) + 1;
    }

    return {
      total_signals: all.length,
      by_status: byStatus,
      by_kind: byKind,
      queue_file: this.queueFile,
    };
  }

  count() {
    return this.loadAllSignalsMap().size;
  }
}

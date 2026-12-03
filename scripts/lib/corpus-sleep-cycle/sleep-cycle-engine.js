// File: scripts/lib/corpus-sleep-cycle/sleep-cycle-engine.js
// Description: Governed Preemptible Monte Carlo Engine for Corpus Sleep Cycle.
//
// Core behaviors:
// - Qualifies residual capacity before and during execution
// - Enforces strict wall-time and pair-count budgets
// - Emits continuation packets on preemption or pause
// - Resumes smoothly from previous continuation tokens without loss of progress
// - All signals land in the Review Queue (Zero automatic source file mutation)
// - Calculates dual metrics: Coverage vs Cognitive Gain

import fs from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import {continuationRepository} from "../continuation-sqlite-repository.mjs";
import path from "node:path";
import { qualifySystemAvailability } from "../idle-qualification.js";
import { PUBLIC_VIEW } from "../privacy-views.js";
import {
  AdaptivePairSampler,
  discoverCorpusDocuments
} from "./pair-sampler.js";
import { evaluateDocumentPair } from "./audit-evaluator.js";
import { SleepCycleReviewQueue } from "./review-queue.js";
import { evaluateAuditMetrics } from "./metrics.js";
import { runInteractionEvidenceMission } from "./interaction-evidence.js";

function nowMs() {
  return Date.now();
}

// A bounded projection of previous exploration, not another scheduler or review queue.
const MAX_HISTORY_PAIRS = 5000;
function historyPath(root, view) {
  return path.join(root, ".cogentia", "sleep_cycle_pair_history_" +
    String(view).replace(/[^a-z0-9_-]/gi, "_") + ".json");
}
function readPairHistory(root, view) {
  try {
    const record = JSON.parse(fs.readFileSync(historyPath(root, view), "utf8"));
    if (record.version !== 1 || !Array.isArray(record.pairs) ||
        record.pairs.some(key => typeof key !== "string")) {
      throw new Error("Unsupported or corrupted Sleep Cycle pair history");
    }
    return record.pairs.slice(-MAX_HISTORY_PAIRS);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error; // A corrupt durable record must not silently reset exploration.
  }
}
function savePairHistory(root, view, priorPairs, sampledPairs) {
  const target = historyPath(root, view);
  const pairs = [...new Set([...priorPairs, ...sampledPairs])].slice(-MAX_HISTORY_PAIRS);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temporary = target + "." + process.pid + ".tmp";
  try {
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, pairs }) + "\n", { flag: "wx" });
    fs.renameSync(temporary, target);
  } finally {
    try { fs.unlinkSync(temporary); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}

/**
 * Main Monte Carlo Audit execution function.
 */
export async function runMonteCarloAudit(options = {}) {
  const root = path.resolve(options.root || process.cwd());
  const queueRoot = path.resolve(options.queueRoot || root);
  const view = options.view || PUBLIC_VIEW;
  const startedAt = nowMs();
  const runId = options.runId || `sleep_audit_${startedAt}`;

  const maxWallTimeMs = Number.isFinite(options.maxWallTimeMs)
    ? Math.max(10, options.maxWallTimeMs)
    : (options.budgetMs ? Math.max(10, options.budgetMs) : 15000);

  const maxPairs = Number.isFinite(options.maxPairs)
    ? Math.max(1, options.maxPairs)
    : 50;

  const reviewQueue = new SleepCycleReviewQueue({ root: queueRoot });

  // 1. Capacity Qualification Gate
  const availability = qualifySystemAvailability(options);
  if (!availability.is_idle && !options.force) {
    return {
      status: "deferred",
      reason: "system_busy",
      availability,
      metrics: null,
      signals: [],
      queue_stats: reviewQueue.getQueueStats()
    };
  }

  // Opt-in mission; the timer, pair sampler and default behavior stay unchanged.
  // A live adapter must be reattached by an authorized handler on each resume.
  if (options.mission === "interaction_evidence") {
    const resumed = typeof options.resume === "string"
      ? loadContinuationFile(queueRoot, options.resume) : options.resume;
    const checkpoint = resumed?.state?.checkpoint || options.checkpoint;
    const receipt = await runInteractionEvidenceMission({
      ...options, root: queueRoot, checkpoint,
      resumeUnavailable: Boolean(options.resume && !resumed?.state?.checkpoint),
      now: checkpoint?.through || options.now,
      from: checkpoint?.from || options.from,
      maxWallTimeMs,
      shouldPreempt: () => options.shouldPreempt?.() || (!options.force && !qualifySystemAvailability(options).is_idle)
    });
    const continuation = receipt.status === "PREEMPTED"
      ? emitSleepCycleContinuation(queueRoot, {
        runId, reason: receipt.code, checkpoint: receipt.checkpoint,
        accumulatedSignals: [], metrics: null,
        options: { mission: "interaction_evidence", from: receipt.checkpoint.from, now: receipt.checkpoint.through, maxCases: options.maxCases, minePatterns: options.minePatterns }
      }) : null;
    return { ...receipt, runId, continuation, queue_stats: reviewQueue.getQueueStats() };
  }

  // 2. Discover Documents (respecting privacy view)
  let discoveryPreempted = false;
  const projections = { exact: 0, drift: 0, orphan: 0 };
  const projectionSignals = [];
  const onProjection = ({ doc, source, sourceId, status }) => {
    projections[status]++;
    if (status === "exact") return;
    const kind = status === "drift" ? "projection_drift" : "projection_orphan";
    const target = source?.id || sourceId;
    const digest = createHash("sha256").update(JSON.stringify([kind, doc.id, target,
      fs.readFileSync(doc.fullPath).toString("base64"), source ? fs.readFileSync(source.fullPath).toString("base64") : null])).digest("hex");
    const ref = d => ({ id: d.id, repo: d.repo, path: d.relPath, title: d.title, status: d.status, excerpt: "" });
    projectionSignals.push({ id: `sig_projection_${digest}`, signal_kind: kind, severity: "warning",
      finding: `${doc.id}: ${status} relative to ${target}`, uncertainty: 0, confidence: 1,
      method: "cop_host_projection_path_and_bytes", doc_a: ref(doc),
      doc_b: source ? ref(source) : { id: target, path: target, excerpt: "" }, review_status: "pending_review",
      provenance: { timestamp: new Date().toISOString(), run_id: runId, node: options.node || "local", audit_version: "cogentia.sleep_cycle.audit.v1" } });
  };
  const documents = discoverCorpusDocuments({ root, view, deadlineMs: startedAt + maxWallTimeMs, onPreempt: () => { discoveryPreempted = true; }, onProjection });
  const projectionAudit = { ...projections, physical_documents: documents.length + projections.exact, sampled_documents: documents.length, new_review_queue_signals: projectionSignals.length ? reviewQueue.appendSignals(projectionSignals).added : 0 };
  if (discoveryPreempted) {
    const continuation = emitSleepCycleContinuation(queueRoot, { runId, reason: "wall_time_budget_exhausted", checkpoint: { discovery_pending: true }, accumulatedSignals: [], metrics: null, options: { seed: options.seed, view } });
    return { status: "preempted", reason: "wall_time_budget_exhausted", phase: "document_discovery", continuation, projection_audit: projectionAudit, metrics: null, queue_stats: reviewQueue.getQueueStats() };
  }
  if (documents.length < 2) {
    return {
      status: "completed_empty",
      reason: "insufficient_documents",
      documents_found: documents.length,
      projection_audit: projectionAudit,
      metrics: null,
      signals: [],
      queue_stats: reviewQueue.getQueueStats()
    };
  }

  // 3. Load Continuation or Initialize Sampler
  let checkpoint = null;
  let priorSignals = [];

  if (options.resume) {
    const continuationData = typeof options.resume === "string"
      ? loadContinuationFile(queueRoot, options.resume)
      : options.resume;

    if (continuationData?.state?.checkpoint) {
      checkpoint = continuationData.state.checkpoint;
      priorSignals = continuationData.state.accumulated_signals || [];
    }
  } else if (options.checkpoint) {
    checkpoint = options.checkpoint;
  }

  // An explicitly seeded run is a reproducible replay, independent of live history.
  // A scheduled fresh cycle gets a new seed and consults durable recent coverage.
  const persistentSampling = options.seed == null && !options.checkpoint;
  const previousPairs = persistentSampling ? readPairHistory(queueRoot, view) : [];
  const seed = options.seed ?? checkpoint?.seed ?? randomBytes(4).readUInt32LE(0);
  const focusedFraction = options.focusedFraction ?? checkpoint?.focusedFraction ?? 0;
  const sampler = new AdaptivePairSampler(documents, {
    seed,
    checkpoint,
    historicalPairs: previousPairs,
    focusedFraction
  });

  const generatedSignals = [...priorSignals];
  const newSignalsThisRun = [];
  let evaluatedPairsThisRun = 0;
  const perChannel = {
    random: { evaluated_pairs: 0, candidate_signals: 0, signal_yielding_pairs: 0 },
    thematic: { evaluated_pairs: 0, candidate_signals: 0, signal_yielding_pairs: 0 }
  };
  let preemptionReason = null;
  const auditLoopStartedAt = nowMs();

  // 4. Preemptible Monte Carlo Sampling Loop
  while (evaluatedPairsThisRun < maxPairs) {
    // Check wall time budget for the sampling loop
    const elapsed = nowMs() - auditLoopStartedAt;
    if (elapsed >= maxWallTimeMs) {
      preemptionReason = "wall_time_budget_exhausted";
      break;
    }

    // Check system availability periodically (every 5 pairs)
    if (evaluatedPairsThisRun > 0 && evaluatedPairsThisRun % 5 === 0 && !options.force) {
      const currentAvail = qualifySystemAvailability(options);
      if (!currentAvail.is_idle) {
        preemptionReason = "foreground_or_system_demand";
        break;
      }
    }

    // Sample next candidate pair
    const pair = sampler.sampleNextPair();
    if (!pair) {
      break;
    }

    evaluatedPairsThisRun++;
    const channel = pair.selectionChannel || "random";
    perChannel[channel].evaluated_pairs++;

    // Evaluate pair across the 6 consistency angles
    const signals = evaluateDocumentPair(pair.docA, pair.docB, {
      runId,
      node: options.node || "local",
      capacityRef: options.capacityRef || "residual_monte_carlo",
      selectionChannel: channel
    });

    perChannel[channel].candidate_signals += signals.length;
    if (signals.length) perChannel[channel].signal_yielding_pairs++;
    for (const sig of signals) {
      newSignalsThisRun.push(sig);
      generatedSignals.push(sig);
    }
  }

  // 5. Append New Signals into Review Queue (Zero automated file mutations)
  const queueAppend = newSignalsThisRun.length > 0
    ? reviewQueue.appendSignals(newSignalsThisRun)
    : { added: 0 };

  const elapsedMs = nowMs() - startedAt;

  // 6. Compute Comprehensive Metrics
  const metrics = evaluateAuditMetrics({
    totalDocuments: sampler.totalDocs,
    totalPossiblePairs: sampler.totalPossiblePairs,
    visitedPairs: sampler.visitedPairs,
    docSampleCounts: sampler.docSampleCounts,
    signals: generatedSignals,
    elapsedMs,
    costUnits: options.costUnits || 0
  });

  const historicalSet = new Set(previousPairs);
  const newlyExplored = [...sampler.visitedPairs].filter(key => !historicalSet.has(key)).length;
  // These are *candidate yields*, never human-validated cognitive gain.
  metrics.selection = {
    strategy: focusedFraction > 0 ? "mixed" : "random",
    requested_thematic_fraction: focusedFraction,
    eligible_thematic_pairs: sampler.thematicPairs.length,
    new_review_queue_signals: queueAppend.added,
    // Acceptance requires a subsequent governed review decision.
    validated_cognitive_gain: null,
    channels: perChannel
  };
  metrics.projection_audit = projectionAudit;
  metrics.coverage.intercycle = {
    recent_pairs_before: previousPairs.length,
    novel_pairs_this_cycle: newlyExplored,
    revisited_recent_pairs_this_cycle: sampler.visitedPairs.size - newlyExplored,
    recent_pairs_after: Math.min(MAX_HISTORY_PAIRS, new Set([...previousPairs, ...sampler.visitedPairs]).size),
    history_limit: MAX_HISTORY_PAIRS,
    history_applied: persistentSampling
  };
  const finalCheckpoint = { ...sampler.exportCheckpoint(), seed };
  if (persistentSampling && evaluatedPairsThisRun > 0) {
    savePairHistory(queueRoot, view, previousPairs, sampler.visitedPairs);
  }

  // 7. Handle Preemption & Emit Continuation
  if (preemptionReason) {
    const continuationPacket = emitSleepCycleContinuation(queueRoot, {
      runId,
      reason: preemptionReason,
      checkpoint: finalCheckpoint,
      accumulatedSignals: generatedSignals,
      metrics,
      options: {
        seed: options.seed,
        focusedFraction,
        view: options.view,
        maxPairs: options.maxPairs,
        maxWallTimeMs: options.maxWallTimeMs
      }
    });

    return {
      status: "preempted",
      reason: preemptionReason,
      runId,
      evaluated_pairs_this_run: evaluatedPairsThisRun,
      new_signals_this_run: newSignalsThisRun.length,
      checkpoint: finalCheckpoint,
      continuation: continuationPacket,
      metrics,
      queue_stats: reviewQueue.getQueueStats()
    };
  }

  return {
    status: "completed",
    runId,
    evaluated_pairs_this_run: evaluatedPairsThisRun,
    new_signals_this_run: newSignalsThisRun.length,
    checkpoint: finalCheckpoint,
    metrics,
    queue_stats: reviewQueue.getQueueStats()
  };
}

function loadContinuationFile(root, continuationRef) {
  // Accept a prior file-style resumption argument as a logical identifier,
  // but never read operational state from a mutable JSON source file.
  const id=path.basename(String(continuationRef||'')).replace(/\.json$/i,'');
  return continuationRepository(root).load(id);
}

function emitSleepCycleContinuation(root, { runId, reason, checkpoint, accumulatedSignals, metrics, options }) {
  const continuationId = `cont_${runId}_${Date.now()}`;
  const store=continuationRepository(root);

  const packet = {
    schema: "cogentia.continuation.v1",
    id: continuationId,
    kind: "corpus_sleep_cycle_continuation",
    title: `Corpus Sleep Cycle Continuation (${reason})`,
    created_at: new Date().toISOString(),
    status: "active",
    priority: 1,
    reason,
    state: {
      run_id: runId,
      reason,
      checkpoint,
      accumulated_signals_count: accumulatedSignals.length,
      accumulated_signals: accumulatedSignals,
      metrics_summary: metrics?.coverage
    },
    resume: {
      command: options.mission === "interaction_evidence" ? null : `node scripts/run-corpus-sleep-cycle.js --resume ${continuationId}`,
      method: "runMonteCarloAudit",
      ...(options.mission === "interaction_evidence" ? { requires: "Reattach the authorized read-only adapter and mission=interaction_evidence; CLI adapter routing is not implemented." } : {}),
      options: {
        ...options,
        resume: continuationId
      }
    }
  };

  store.save(packet);
  return packet;
}

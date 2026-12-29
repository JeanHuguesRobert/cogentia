// File: scripts/run-corpus-sleep-cycle.js
// Description: Preemptible Corpus Sleep Cycle runner with Monte Carlo consistency audit.
// Source doctrine: research/memory_and_corpus_sleep_cycle.md
//
// Progressive implementation rule:
// - never report an unimplemented audit/regression as successful;
// - every semantic phase is either executed with evidence, skipped, planned, or failed;
// - foreground demand, mandate and budget may preempt sleep work at phase boundaries.

import { qualifySystemAvailability, qualifyRemoteEmbeddingAvailability } from "./lib/idle-qualification.js";
import { runWeeklyConsolidation } from "./lib/consolidation.js";
import { runMonteCarloAudit } from "./lib/corpus-sleep-cycle/index.js";
import { emitCopEvidence } from "./lib/cop-evidence-emitter.js";
import {refreshPublishedCorpus} from "./lib/corpus-sleep-cycle/published-corpus.js";
import { cadencedRepoSync, DEFAULT_REPO_SYNC_INTERVAL_MS } from "./lib/repo-sync-cadence.js";
import { assessSleepCycleCompletion, sleepCycleCliExitCode } from "./lib/repo-sync-health.js";
import { runConfiguredInteractions } from "./lib/corpus-sleep-cycle/configured-interactions.js";
import { runConfiguredEmbeddings } from "./lib/corpus-sleep-cycle/configured-embeddings.mjs";
import {consumeEmbeddingWake,embeddingWakeEnvironment} from "./lib/corpus-sleep-cycle/embedding-wake.mjs";
import { runConfiguredBudgetAudit } from "./lib/corpus-sleep-cycle/configured-budget-audit.mjs";
import { runConfiguredContinuationReview } from "./lib/corpus-sleep-cycle/configured-continuation-review.mjs";
import { runDerivedProductReview } from "./lib/corpus-sleep-cycle/derived-product-review.mjs";
import { runConfiguredBookIndexRefresh } from "./lib/corpus-sleep-cycle/configured-book-index-refresh.mjs";
import { runConfiguredIndexKeyJudgment } from "./lib/corpus-sleep-cycle/configured-index-key-judgment.mjs";
import { createSleepCycleMeter } from "./lib/corpus-sleep-cycle/resource-meter.mjs";

function nowMs() {
  return Date.now();
}

function makeBudget(options) {
  const maxWallTimeMs = Number.isFinite(options.maxWallTimeMs)
    ? Math.max(0, options.maxWallTimeMs)
    : (options.budgetMs ? Math.max(0, options.budgetMs) : null);

  return {
    startedAt: nowMs(),
    maxWallTimeMs,
    maxCost: Number.isFinite(options.maxCost) ? Math.max(0, options.maxCost) : null,
    mandateRef: options.mandateRef || null,
    budgetRef: options.budgetRef || null
  };
}

function budgetStatus(budget) {
  const elapsedMs = nowMs() - budget.startedAt;
  const wallTimeExhausted =
    budget.maxWallTimeMs !== null && elapsedMs >= budget.maxWallTimeMs;

  return {
    elapsedMs,
    wallTimeExhausted,
    // Cost accounting is deliberately not invented here. A provider-aware
    // meter must supply evidence before maxCost can be enforced.
    costEnforced: false
  };
}

function assertCanContinue({ availability, budget, options, phase }) {
  const status = budgetStatus(budget);

  if (status.wallTimeExhausted) {
    return {
      ok: false,
      reason: "wall_time_budget_exhausted",
      phase,
      budget: status
    };
  }

  if (!options.force && availability && !availability.is_idle) {
    return {
      ok: false,
      reason: "foreground_or_system_demand",
      phase,
      budget: status
    };
  }

  return { ok: true, budget: status };
}

async function runHookPhase({ name, hook, context, required = false }) {
  if (typeof hook !== "function") {
    return {
      name,
      status: required ? "missing" : "planned",
      evidence: null
    };
  }

  const result = await hook(context);
  return {
    name,
    status: "completed",
    evidence: result ?? null
  };
}

export async function runCorpusSleepCycle(options = {}) {
  const meter=createSleepCycleMeter();
  const result=await runMeasuredCycle(options,meter);
  return {...result,resource_usage:meter.total()};
}

async function runMeasuredCycle(options,meter) {
  const root = options.root || process.cwd();
  const budget = makeBudget(options);
  const phases = [];
  const recordPhase=phase=>phases.push({...phase,resource_interval:meter.interval()});

  if (!options.json) {
    console.log("==========================================================================");
    console.log("             CORPUS SLEEP CYCLE — PREEMPTIBLE RUNNER                     ");
    console.log("==========================================================================");

    console.log("\n[Phase 1] Qualifying dynamic resource availability...");
  }

  const availability = qualifySystemAvailability(options);
  if (!options.json) {
    console.log(`  CPU Load (15min): ${availability.load_15min}`);
    console.log(`  Free Memory: ${availability.free_mem_mb} MB`);
    console.log(`  Active Requests: ${availability.active_requests}`);
    console.log(`  Qualified: ${availability.is_idle ? "yes" : "no"}`);
  }

  recordPhase({
    name: "resource_qualification",
    status: availability.is_idle || options.force ? "completed" : "deferred",
    evidence: availability
  });

  // Foreground reconciliation can request the same public dependency review.
  // Default read-only. Explicit admission uses the ordinary queue and its
  // shared owner-local write lock, with the exact published source revision.
  if (options.admitDerivedReview&&(!options.derivedReviewOnly||!/^[a-f0-9]{40}$/.test(options.expectedUbikiaRevision||""))){
    return {status:"failed",attention_required:true,reason:"published_admission_requires_revision",phases};
  }
  if (options.derivedReviewOnly) {
    const run = options.derivedReviewRunner || runDerivedProductReview;
    const remaining = budget.maxWallTimeMs === null ? 6000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const receipt = await run({root,registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly,
      scope:options.repoSyncScope||"all",view:options.view||"public",reportOnly:!options.admitDerivedReview,includeCandidate:true,
      requireConcurrent:!!options.admitDerivedReview,queueRoot:options.sleepStateRoot||process.env.COGENTIA_SLEEP_STATE_ROOT,
      expectedSourceRevision:options.expectedUbikiaRevision,maxWallTimeMs:Math.min(6000,remaining),
      isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
    recordPhase({name:"derived_product_review",status:receipt.status,evidence:receipt});
    return {status:receipt.status,attention_required:["PARTIAL","failed"].includes(receipt.status),mode:"derived_review_only",phases};
  }

  // Explicit local demand uses published refs without another fetch or
  // unrelated missions; the ordinary cycle below uses the same runner.
  if(options.bookIndexRefreshOnly){
    const run=options.bookIndexRefreshRunner||runConfiguredBookIndexRefresh;
    const remaining=budget.maxWallTimeMs===null?20000:Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const receipt=await run({root,registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly,
      scope:options.repoSyncScope||"all",view:options.view||"public",indexCache:options.bookIndexCache,
      maxWallTimeMs:Math.min(20000,remaining),reportOnly:!!options.bookIndexCheck,
      isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
    recordPhase({name:"book_index_refresh",status:receipt.status,evidence:receipt});
    return {status:receipt.status,attention_required:["PARTIAL","failed"].includes(receipt.status),mode:"book_index_refresh_only",phases};
  }

  // The same governed Judgment is available on demand. A history read
  // never invokes a provider. Targeted review requires a verified current index.
  if(options.indexKeyJudgmentOnly){
    const run=options.indexKeyJudgmentRunner||runConfiguredIndexKeyJudgment;
    const remaining=()=>budget.maxWallTimeMs===null?60000:Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    let generation;
    if(!options.indexKeyJudgmentReport){
      const refresh=await (options.bookIndexRefreshRunner||runConfiguredBookIndexRefresh)({root,registryPath:options.registryPath,indexCache:options.bookIndexCache,
        maxWallTimeMs:Math.min(20000,remaining()),reportOnly:true,isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
      recordPhase({name:"book_index_refresh",status:refresh.status,evidence:refresh});
      if(!refresh.current)return {status:refresh.status==="deferred"?"deferred":"completed_partial",attention_required:refresh.status!=="deferred",mode:"index_key_judgment_only",reason:refresh.code,phases};
      generation=refresh.generation;
    }
    const receipt=await run({root,registryPath:options.registryPath,indexCache:options.bookIndexCache,expectedGeneration:generation,
      reportOnly:!!options.indexKeyJudgmentReport,maxWallTimeMs:Math.min(60000,remaining()),isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
    recordPhase({name:"index_key_judgment",status:receipt.status,evidence:receipt});
    return {status:receipt.status,attention_required:["PARTIAL","failed"].includes(receipt.status),mode:"index_key_judgment_only",phases};
  }

  // Explicit local demand uses the same bounded phase, never the other missions.
  if (options.continuationReviewOnly) {
    const run = options.continuationReviewRunner || runConfiguredContinuationReview;
    const receipt = await run({root,registryPath:options.registryPath||process.env.COGENTIA_REGISTRY,maxWallTimeMs:budget.maxWallTimeMs === null ? 1000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs),
      isIdle:()=>options.force || qualifySystemAvailability(options).is_idle,includeCandidates:true});
    recordPhase({name:"continuation_condition_review",status:receipt.status,evidence:receipt});
    return {status:receipt.status,attention_required:receipt.status==="failed"||receipt.status==="PARTIAL",mode:"continuation_review_only",phases};
  }

  // Explicit temporary catch-up mode on the SAME timer. Do not accelerate
  // unrelated local audits or weekly consolidation at the catch-up cadence.
  // Local load qualification remains in force for the normal cycle.
  const eventWake=options.embeddingWake===true;
  if (!options.interactionsOnly && (eventWake || process.env.COGENTIA_SLEEP_EMBEDDINGS_BACKFILL_ONLY === "1")) {
    const qualify = options.remoteEmbeddingQualification || (() => qualifyRemoteEmbeddingAvailability({
      activeRequests: options.activeRequests ?? null,
    }));
    const remote = qualify();
    recordPhase({name:"remote_embedding_qualification",status:remote.is_idle?"completed":"deferred",evidence:remote});
    const remaining = budget.maxWallTimeMs === null ? 110000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const run = options.embeddingRunner || runConfiguredEmbeddings;
    const receipt = remote.is_idle
      ? await run({...(eventWake?{env:embeddingWakeEnvironment()}:{}),maxWallTimeMs:Math.min(110000,remaining),isIdle:()=>qualify().is_idle})
      : {status:"deferred",code:"remote_resources_busy",phase:"public_embedding_fill"};
    recordPhase({name:"public_embedding_fill",status:receipt.status,evidence:receipt});
    const attention = receipt.status==="failed" || receipt.status==="skipped";
    return {status:attention?"completed_partial":receipt.status,
      attention_required:attention,mode:eventWake?"embedding_event_wake":"embedding_backfill_only",
      complete_eligible:receipt.complete_eligible===true,availability,budget:budgetStatus(budget),phases};
  }

  if (!availability.is_idle && !options.force) {
    if (!options.json) {
      console.log("\nDeferring sleep cycle: residual capacity is not qualified.");
    }
    return {
      status: "deferred",
      reason: "system_busy",
      availability,
      budget: budgetStatus(budget),
      phases
    };
  }

  // Independent full budget audit in the ordinary idle cycle only.
  // Never run this at the temporary embedding backfill cadence.
  if (!options.interactionsOnly && process.env.COGENTIA_MCP_STANDING_MISSION_ENABLED === "1") {
    const remaining = budget.maxWallTimeMs === null ? 10000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const run = options.budgetAuditRunner || runConfiguredBudgetAudit;
    const receipt = await run({maxWallTimeMs:remaining,isIdle:()=>qualifySystemAvailability(options).is_idle});
    recordPhase({name:"cop_budget_integrity",status:receipt.status,evidence:receipt});
    if(receipt.status==="failed")
      return {status:"completed_partial",attention_required:true,reason:receipt.code,availability,budget:budgetStatus(budget),phases};
    if(receipt.status==="deferred")
      return {status:"preempted",reason:receipt.code,availability,budget:budgetStatus(budget),phases};
  }

  // Local review precedes the expensive phases, but is absent from embedding-only
  // and interactions-only missions. No IDs or private payloads in shared evidence.
  if (!options.interactionsOnly && (options.continuationReviewRunner || options.registryPath || process.env.COGENTIA_REGISTRY)) {
    const run = options.continuationReviewRunner || runConfiguredContinuationReview;
    const remaining = budget.maxWallTimeMs === null ? 1000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const receipt = await run({root,registryPath:options.registryPath||process.env.COGENTIA_REGISTRY,maxWallTimeMs:Math.min(1000,remaining),isIdle:()=>options.force || qualifySystemAvailability(options).is_idle});
    recordPhase({name:"continuation_condition_review",status:receipt.status,evidence:receipt});
    if(receipt.status==="deferred")return {status:"preempted",reason:receipt.code,availability,budget:budgetStatus(budget),phases};
  }

  const context = { root, options, availability, budget };

  // An explicitly configured observational mission shares this cycle's capacity
  // gate and wall budget. Run before network repo sync to prevent starvation.
  if (options.interactionConfig || process.env.COGENTIA_INTERACTION_CONFIG) {
    const remaining = budget.maxWallTimeMs === null ? 90000 : Math.max(0, budget.maxWallTimeMs - budgetStatus(budget).elapsedMs);
    if (remaining <= 0) return { status: "preempted", reason: "wall_time_budget_exhausted", phases };
    const receipt = await runConfiguredInteractions({
      configFile: options.interactionConfig, maxWallTimeMs: Math.min(90000, remaining),
      force: options.force, gmailReader: options.interactionGmailReader,
    });
    recordPhase({ name: "interaction_evidence", status: receipt.status, evidence: receipt });
    if (receipt.status === "PREEMPTED") return { status: "preempted", reason: receipt.code, phases };
    if (options.interactionsOnly) return { status: receipt.status === "COMPLETED" ? "completed" : "completed_partial", phases };
  }

  // #124/#338: one bounded, optional residual-capacity consumer, no new clock.
  // Run before network refresh so recurring synchronization cannot starve it.
  if (!options.interactionsOnly && process.env.COGENTIA_SLEEP_EMBEDDINGS_ENABLED === "1") {
    const remaining = budget.maxWallTimeMs === null ? 60000 : Math.max(0, budget.maxWallTimeMs - budgetStatus(budget).elapsedMs);
    const receipt = await runConfiguredEmbeddings({
      maxWallTimeMs: remaining,
      isIdle: () => qualifySystemAvailability(options).is_idle,
    });
    recordPhase({ name: "public_embedding_fill", status: receipt.status, evidence: receipt });
    if (receipt.code === "foreground_or_system_demand") {
      return { status: "preempted", reason: receipt.code, availability, budget: budgetStatus(budget), phases };
    }
  }

  // Phase 2: refresh published Git refs, without checkout/pull or worktree mutation.
  let repoSync = { name: "repo_sync", status: "skipped", evidence: null };
  if (!options.skipRepoSync) {
    if (!options.json) {
      console.log("\n[Phase 2] Published Git refresh (fetch only)...");
    }
    let repoSyncGate = assertCanContinue({ availability, budget, options, phase: "repo_sync" });
    if (!repoSyncGate.ok) {
      return { status: "preempted", reason: repoSyncGate.reason, availability, budget: repoSyncGate.budget, phases };
    }
    const remainingBudgetMs = budget.maxWallTimeMs !== null
      ? Math.max(5000, budget.maxWallTimeMs - budgetStatus(budget).elapsedMs)
      : null;
    const syncResult = await cadencedRepoSync({
      scope: "published:"+(options.view||"public")+":"+(options.repoSyncScope || "all"),
      includePrivate: !!options.repoSyncIncludePrivate,
      intervalMs: options.repoSyncIntervalMs ?? DEFAULT_REPO_SYNC_INTERVAL_MS,
      stateFile: options.repoSyncCadenceFile || (options.cacheRoot ? options.cacheRoot + "/refresh-cadence.json" : undefined),
      force: !!options.repoSyncForce,
      run: () => refreshPublishedCorpus({
      root, registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly, view:options.view||"public", scope: options.repoSyncScope || "all",
      // A full multi-repo network sync genuinely takes minutes, not seconds.
      // Bound it by whatever wall-time budget remains for this cycle when one
      // is set; otherwise fall back to a generous default (this phase is
      // meant to run during idle/background time, not on a tight interactive
      // budget).
      timeoutMs: options.repoSyncTimeoutMs ?? remainingBudgetMs ?? 10 * 60 * 1000,
      }),
    });
    repoSync = { name: "repo_sync", status: syncResult.status, evidence: syncResult.evidence, error: syncResult.error };
  }
  recordPhase(repoSync);
  if (!options.json) {
    console.log(`  Status: ${repoSync.status}${repoSync.error ? ` (${repoSync.error})` : ""}`);
    if (repoSync.evidence?.summary) {
      const s = repoSync.evidence.summary;
      console.log(`  Repos: ${s.repos ?? "?"} total, ${s.ok ?? 0} ok, ${s.dirty ?? 0} dirty, ${s.skipped ?? 0} skipped, ${s.failed ?? 0} failed`);
    }
  }

  // #274/#389: derived indexes from published objects, after the fetch
  // boundary. No worktree mutation, additional scheduler or inference.
  if(!options.interactionsOnly&&(!options.skipRepoSync||options.bookIndexRefreshRunner)&&
     (options.bookIndexRefreshRunner||options.registryPath||process.env.COGENTIA_REGISTRY)){
    const run=options.bookIndexRefreshRunner||runConfiguredBookIndexRefresh;
    const remaining=budget.maxWallTimeMs===null?20000:Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const failed=[repoSync.status,repoSync.evidence?.last_status].some(s=>["failed","completed_with_errors","completed_with_blocks"].includes(s));
    const receipt=await run({root,registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly,
      scope:options.repoSyncScope||"all",view:options.view||"public",indexCache:options.bookIndexCache,
      maxWallTimeMs:Math.min(20000,remaining),isIdle:()=>options.force||qualifySystemAvailability(options).is_idle,
      refreshEvidence:{failed,health:repoSync.evidence?.health}});
    recordPhase({name:"book_index_refresh",status:receipt.status,evidence:receipt});
    if(receipt.status==="deferred"){
      return {status:"preempted",reason:receipt.code,availability,budget:budgetStatus(budget),phases};
    }
  }

  // One small editorial Judgment per UTC day, only on the current
  // verified generation. The existing member runtime owns budget and dispatch.
  const indexRefresh=phases.find(p=>p.name==="book_index_refresh")?.evidence;
  if(!options.interactionsOnly&&indexRefresh?.current===true&&
     (options.indexKeyJudgmentRunner||process.env.COGENTIA_MCP_STANDING_MISSION_ENABLED==="1")){
    const run=options.indexKeyJudgmentRunner||runConfiguredIndexKeyJudgment;
    const remaining=budget.maxWallTimeMs===null?60000:Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const receipt=await run({root,registryPath:options.registryPath,indexCache:options.bookIndexCache,expectedGeneration:indexRefresh.generation,
      maxWallTimeMs:Math.min(60000,remaining),isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
    recordPhase({name:"index_key_judgment",status:receipt.status,evidence:receipt});
    // A nonessential Judgment may defer; don't preempt the rest of the
    // normal maintenance cycle merely because the model is unavailable.
  }

  // #266: deterministic review of a living derivative before Monte Carlo.
  // Read only already-published refs; a cached ref is not a new remote scan.
  if (!options.interactionsOnly && (!options.skipRepoSync || options.derivedReviewRunner)) {
    const run = options.derivedReviewRunner || runDerivedProductReview;
    const remaining = budget.maxWallTimeMs === null ? 6000 : Math.max(0,budget.maxWallTimeMs-budgetStatus(budget).elapsedMs);
    const refreshFailed = [repoSync.status,repoSync.evidence?.last_status].some(s=>["failed","completed_with_errors","completed_with_blocks"].includes(s));
    const blockedRepos = repoSync.evidence?.health?.blocked;
    // Do not starve this independent review because another repository failed.
    // Unknown failure coverage, or an explicit Ubikia failure, stays partial.
    const relevantFailure = refreshFailed && (!Array.isArray(blockedRepos) || !blockedRepos.length || blockedRepos.some(r=>r.repo==="ubikia"));
    const receipt = relevantFailure ? {phase:"derived_product_review",status:"PARTIAL",code:"published_refresh_failed"}
      : await run({root,registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly,
        scope:options.repoSyncScope||"all",view:options.view||"public",queueRoot:options.sleepStateRoot||process.env.COGENTIA_SLEEP_STATE_ROOT,
        maxWallTimeMs:Math.min(6000,remaining),isIdle:()=>options.force||qualifySystemAvailability(options).is_idle});
    recordPhase({name:"derived_product_review",status:receipt.status,evidence:receipt});
    if(receipt.status==="deferred")return {status:"preempted",reason:receipt.code,availability,budget:budgetStatus(budget),phases};
  }

  // Phase 3: Candidate learning & Monte Carlo Consistency Audit
  if (!options.json) {
    console.log("\n[Phase 3] Candidate learning & Monte Carlo consistency audit...");
  }
  let gate = assertCanContinue({ availability, budget, options, phase: "candidate_learning" });
  if (!gate.ok) {
    return { status: "preempted", reason: gate.reason, availability, budget: gate.budget, phases };
  }

  let candidateLearning;
  if (typeof options.candidateLearningHook === "function") {
    candidateLearning = await runHookPhase({
      name: "candidate_learning",
      hook: options.candidateLearningHook,
      context
    });
  } else {
    // Default governed Monte Carlo Audit engine
    let auditResult;
    const failedRefresh = ["failed","completed_with_errors","completed_with_blocks"].includes(repoSync.status) || ["failed","completed_with_errors","completed_with_blocks"].includes(repoSync.evidence?.last_status);
    try {
    auditResult = failedRefresh && !options.resume ? {status:"failed",reason:"published_refresh_failed"} : await runMonteCarloAudit({
      published:!options.skipRepoSync || !!options.cacheRoot || !!options.registryPath,registryPath:options.registryPath,cacheRoot:options.cacheRoot,cacheOnly:options.cacheOnly,repoScope:options.repoSyncScope||"all",
      root,
      view: options.view || "public",
      force: options.force,
      maxPairs: options.maxPairs || 30,
      maxWallTimeMs: budget.maxWallTimeMs === null ? 10000 : Math.max(10, budget.maxWallTimeMs - budgetStatus(budget).elapsedMs),
      resume: options.resume || null,
      seed: options.seed,
      focusedFraction: options.focusedFraction,
      queueRoot: options.sleepStateRoot || process.env.COGENTIA_SLEEP_STATE_ROOT
    });

    } catch(error) {auditResult={status:"failed",reason:error.message};}
    candidateLearning = {
      name: "candidate_learning",
      status: auditResult.status === "preempted" ? "preempted" : auditResult.status === "failed" ? "failed" : "completed",
      evidence: auditResult
    };
  }

  recordPhase(candidateLearning);
  if (!options.json) {
    console.log(`  Status: ${candidateLearning.status}`);
    if (candidateLearning.evidence?.metrics) {
      const { coverage, cognitive_yield } = candidateLearning.evidence.metrics;
      console.log(`  Pairs evaluated: ${coverage.unique_pairs_sampled} / ${coverage.total_possible_pairs} (${(coverage.pair_coverage_ratio * 100).toFixed(4)}% coverage)`);
      console.log(`  Candidate signals: ${cognitive_yield.total_signals} (Cognitive Gain: ${cognitive_yield.cognitive_gain_score})`);
    }
  }

  if (candidateLearning.status === "preempted") {
    const preemptedResult = {
      status: "preempted",
      reason: candidateLearning.evidence?.reason || "phase_preempted",
      availability,
      budget: budgetStatus(budget),
      phases,
      continuation: candidateLearning.evidence?.continuation
    };

    if (!options.noCopEvidence) {
      preemptedResult.cop_evidence = await emitCopEvidence({
        obligationId: "cogentia:sleep-cycle",
        ok: true,
        status: "active",
        evidence: {
          status: "preempted",
          reason: preemptedResult.reason,
          elapsed_ms: preemptedResult.budget?.elapsed_ms || 0,
          preempted: true,
          resource_usage_before_cop: meter.total(),
          phase_resources: phases.map(p=>({name:p.name,...p.resource_interval})),
          continuation: preemptedResult.continuation
        }
      }).catch(() => ({ok:false,published:false,code:"evidence_emission_failed"}));
    }

    return preemptedResult;
  }

  // Phase 4: Cognitive regression suite
  if (!options.json) {
    console.log("\n[Phase 4] Cognitive regression suite...");
  }
  gate = assertCanContinue({ availability, budget, options, phase: "cognitive_regression" });
  if (!gate.ok) {
    return { status: "preempted", reason: gate.reason, availability, budget: gate.budget, phases };
  }
  const regression = await runHookPhase({
    name: "cognitive_regression",
    hook: options.regressionHook,
    context: { ...context, candidateLearning }
  });
  recordPhase(regression);
  if (!options.json) console.log(`  ${regression.status}`);

  // Phase 5: Cold-handler / substitution tests
  if (!options.json) {
    console.log("\n[Phase 5] Cold-handler / substitution tests...");
  }
  gate = assertCanContinue({ availability, budget, options, phase: "handler_substitution" });
  if (!gate.ok) {
    return { status: "preempted", reason: gate.reason, availability, budget: gate.budget, phases };
  }
  const substitution = await runHookPhase({
    name: "handler_substitution",
    hook: options.handlerSubstitutionHook,
    context: { ...context, candidateLearning, regression }
  });
  recordPhase(substitution);
  if (!options.json) console.log(`  ${substitution.status}`);

  // Phase 6: Existing weekly consolidation
  let consolidation = null;
  if (!options.skipConsolidation) {
    if (!options.json) {
      console.log("\n[Phase 6] Existing weekly consolidation...");
    }
    gate = assertCanContinue({ availability, budget, options, phase: "weekly_consolidation" });
    if (!gate.ok) {
      return { status: "preempted", reason: gate.reason, availability, budget: gate.budget, phases };
    }

    consolidation = await runWeeklyConsolidation({ root });
    recordPhase({
      name: "weekly_consolidation",
      status: "completed",
      evidence: consolidation
    });
  } else {
    recordPhase({
      name: "weekly_consolidation",
      status: "skipped",
      evidence: null
    });
  }

  // Phase 7: Candidate assimilation / Review Queue triage
  if (!options.json) {
    console.log("\n[Phase 7] Candidate assimilation & review queue routing...");
  }
  gate = assertCanContinue({ availability, budget, options, phase: "assimilation" });
  if (!gate.ok) {
    return { status: "preempted", reason: gate.reason, availability, budget: gate.budget, phases };
  }
  const assimilation = await runHookPhase({
    name: "assimilation",
    hook: options.assimilationHook,
    context: {
      ...context,
      candidateLearning,
      regression,
      substitution,
      consolidation
    }
  });
  recordPhase(assimilation);
  if (!options.json) console.log(`  ${assimilation.status}`);

  const completion = assessSleepCycleCompletion({phases,repoSync});
  const plannedCount = completion.planned_count;
  const finalBudget = budgetStatus(budget);

  if (!options.json) {
    console.log("\n==========================================================================");
    console.log(
      completion.repo_sync_attention_required
        ? "CORPUS SLEEP CYCLE: REPO SYNC NEEDS RECONCILIATION ("+completion.repo_sync_blocked_count+" BLOCKED)"
        : plannedCount === 0
          ? "CORPUS SLEEP CYCLE COMPLETED"
          : `CORPUS SLEEP CYCLE COMPLETED WITH ${plannedCount} PLANNED PHASE(S)`
    );
    console.log("==========================================================================");
  }

  const result = {
    status: completion.status,
    attention_required: completion.attention_required,
    repo_sync_attention_required: completion.repo_sync_attention_required,
    repo_sync_blocked_count: completion.repo_sync_blocked_count,
    availability,
    budget: finalBudget,
    phases,
    repoSync,
    consolidation,
    candidate_signals: candidateLearning.evidence?.metrics?.cognitive_yield?.total_signals || 0,
    metrics: candidateLearning.evidence?.metrics || null
  };

  if (!options.noCopEvidence) {
    try {
      const copResult = await emitCopEvidence({
        obligationId: "cogentia:sleep-cycle",
        ok: !result.attention_required,
        status: "active",
        evidence: {
          status: result.status,
          attention_required: result.attention_required,
          repo_sync_status: repoSync.status,
          repo_sync_attention_required: result.repo_sync_attention_required,
          repo_sync_blocked_count: result.repo_sync_blocked_count,
          candidate_signals: result.candidate_signals,
          cognitive_gain_score: result.metrics?.cognitive_yield?.cognitive_gain_score || 0,
          elapsed_ms: finalBudget.elapsedMs || 0,
          preempted: false,
          resource_usage_before_cop: meter.total(),
          phase_resources: phases.map(p=>({name:p.name,...p.resource_interval})),
          interaction_evidence: phases.find((p) => p.name === "interaction_evidence")?.evidence || null,
          public_embedding_fill: phases.find((p) => p.name === "public_embedding_fill")?.evidence || null,
          cop_budget_integrity: phases.find((p) => p.name === "cop_budget_integrity")?.evidence || null,
          continuation_condition_review: phases.find((p) => p.name === "continuation_condition_review")?.evidence || null,
          derived_product_review: phases.find((p) => p.name === "derived_product_review")?.evidence || null,
          book_index_refresh: phases.find((p) => p.name === "book_index_refresh")?.evidence || null,
          index_key_judgment: phases.find((p) => p.name === "index_key_judgment")?.evidence || null
        }
      });
      result.cop_evidence = copResult;
    } catch (e) {
      result.cop_evidence = { ok: false, error: e.message };
    }
  }

  return result;
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  const options = {
    force: args.includes("--force"),
    json: args.includes("--json"),
    skipConsolidation: args.includes("--skip-consolidation"),
    skipRepoSync: args.includes("--skip-repo-sync"),
    repoSyncIncludePrivate: args.includes("--repo-sync-include-private"),
    repoSyncForce: args.includes("--repo-sync-force"),
    noCopEvidence: args.includes("--no-cop-evidence"),
    interactionsOnly: args.includes("--interactions-only"),
    continuationReviewOnly: args.includes("--continuation-review-only"),
    derivedReviewOnly: args.includes("--derived-review-only"),
    bookIndexRefreshOnly: args.includes("--book-index-refresh-only"),
    bookIndexCheck: args.includes("--book-index-check"),
    indexKeyJudgmentOnly: args.includes("--index-key-judgment-only"),
    indexKeyJudgmentReport: args.includes("--index-key-judgment-report"),
    admitDerivedReview: args.includes("--admit-derived-review"),
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--expected-ubikia-revision" && args[i+1]) {
      options.expectedUbikiaRevision=args[++i];
    } else if (args[i] === "--published-cache-root" && args[i+1]) {
      options.cacheRoot=args[++i];
    } else if (args[i] === "--published-cache-only") {
      options.cacheOnly=true;
    } else if (args[i] === "--registry" && args[i+1]) {
      options.registryPath=args[++i];
    } else if (args[i] === "--repo-sync-scope" && args[i + 1]) {
      options.repoSyncScope = args[i + 1];
      i++;
    } else if (args[i] === "--repo-sync-interval-hours" && args[i + 1]) {
      options.repoSyncIntervalMs = Math.floor(Number(args[i + 1]) * 3600000);
      i++;
    } else if (args[i] === "--max-pairs" && args[i + 1]) {
      options.maxPairs = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === "--budget-ms" && args[i + 1]) {
      options.maxWallTimeMs = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === "--resume" && args[i + 1]) {
      options.resume = args[i + 1];
      i++;
    } else if (args[i] === "--seed" && args[i + 1]) {
      options.seed = parseInt(args[i + 1], 10) || args[i + 1];
      i++;
    } else if (args[i] === "--focused-fraction" && args[i + 1]) {
      options.focusedFraction = Number(args[i + 1]);
      i++;
    } else if (args[i] === "--view" && args[i + 1]) {
      options.view = args[i + 1];
      i++;
    }
  }
  return options;
}

if (process.argv[1] && process.argv[1].includes("run-corpus-sleep-cycle.js")) {
  const cliOptions = parseCliArgs();
  if([cliOptions.interactionsOnly,cliOptions.continuationReviewOnly,cliOptions.derivedReviewOnly,cliOptions.bookIndexRefreshOnly,cliOptions.indexKeyJudgmentOnly].filter(Boolean).length>1||
    (cliOptions.bookIndexCheck&&!cliOptions.bookIndexRefreshOnly)||
    (cliOptions.indexKeyJudgmentReport&&!cliOptions.indexKeyJudgmentOnly)||
    (cliOptions.expectedUbikiaRevision&&!cliOptions.derivedReviewOnly)||
    (cliOptions.admitDerivedReview&&(!cliOptions.derivedReviewOnly||!/^[a-f0-9]{40}$/.test(cliOptions.expectedUbikiaRevision||"")))){
    console.error("SLEEP CYCLE ERROR: conflicting targeted review options");process.exit(1);
  }
  if(!cliOptions.interactionsOnly&&!cliOptions.continuationReviewOnly&&!cliOptions.derivedReviewOnly&&!cliOptions.bookIndexRefreshOnly&&!cliOptions.indexKeyJudgmentOnly)cliOptions.embeddingWake=consumeEmbeddingWake();
  runCorpusSleepCycle(cliOptions).then((res) => {
    if (cliOptions.json) {
      console.log(JSON.stringify(res, null, 2));
    }
    process.exitCode=sleepCycleCliExitCode(res);
  }).catch((err) => {
    console.error("SLEEP CYCLE ERROR:", err);
    process.exit(1);
  });
}

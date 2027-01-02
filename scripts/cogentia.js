/*
 * cogentia.js v2
 *
 * Design rule:
 *   plan  = read-only, complete, machine-readable
 *   apply = writes exactly the planned generated views
 *   verify = post-action health check
 *
 * This is a deliberate interface break. The previous implementation is kept as
 * scripts/cogentia.v1-history.js for historical inspection only.
 */

import fs from "node:fs";
import { CORE_PUBLIC_VIEWS, DASHBOARD_PUBLIC_VIEWS, publishLocalViews, renderPublicContinuationInventory } from "./lib/local-views-publication.js";
import {continuationRepository,continuationDatabasePath} from "./lib/continuation-sqlite-repository.mjs";
import {PUBLIC_INDEX_REENTRY_HANDLER,resumePublicIndexJudgment,verifyPublicIndexReentry} from "./lib/public-index-judgment-reentry.mjs";
import {livingBookArchitectureEvidence} from "./lib/living-book-factory/document-role-evidence.mjs";
import {resourceDiscoveryEvidence,exploratoryDocument,exploratoryKey,writeExploratoryProjection,hasExploratoryProjection,verifyExploratoryProjection,publicLocalDiscoveryEvidence,readExploratorySource} from "./lib/living-book-factory/exploratory-resource-index.mjs";
import { wipInventory, wipCompare, wipSweep } from "./lib/wip-inventory.js";
import { wipMergeInventories } from "./lib/wip-merge.js";
import {createAgentMail} from "./lib/agent-mail.js";
import { prepareExternalResume, discoverMagistralResume, projectResumeRouting, planGovernedResume, assessReadOnlyDelegation } from "./lib/resume-prepare.js";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {openJohnCompositeRuntime} from "./lib/agent-composite-runtime.js";
import {readHostedInstanceDirectory} from "./lib/hosted-instance-directory.js";
import {projectAgentToSupabase} from "./lib/agent-supabase-projection.js";
import { once } from "node:events";
import { finished } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import {validSearchVector} from "./lib/exact-semantic-retrieval.js";
import {rebuildQualifiedVec,qualifiedVecStatus,searchSemanticSnapshot} from "./lib/qualified-semantic-vec.js";
import {chunkMarkdown,MARKDOWN_CHUNK_POLICY} from "./lib/markdown-chunker.js";
import {parseConceptNames,normalizeConceptName,matchingConceptName} from "./lib/concept-names.mjs";
import {createDeltaIndexWriter} from "./lib/index-delta-projection.js";
import {observeLocalIndexSources} from "./lib/index-local-source-witness.js";
import { createGunzip, createGzip } from "node:zlib";
import * as js_yaml from "js-yaml";
import { DAEMON_PLUGINS, DAEMON_PLUGIN_ROUTES, loadDaemonPlugins, dispatchPluginRoute } from "./daemon_plugins/registry.js";
import { buildIssueGraph, renderIssueGraph } from "./lib/issue-graph.js";
import { createWorkGraph, normalizeWorkDeclaration } from "./lib/work-graph.js";
import { workGraphJhnBinding, workGraphClientHeaders } from "./lib/work-graph-client.js";
import { readPublishedFileAtRevision } from "./lib/corpus-sleep-cycle/published-corpus.js";
import { runIssuesTaxonomy } from "./ops/issues-taxonomy-cli.js";
import {
  LATENT_SOVEREIGN_KIND,
  explicitRoleIsSource,
  isLatentSovereign,
  materializeLatentSovereignMarkdown,
  resolutionMaterializes,
  applyResolvedCorpusRole,
} from "./lib/latent-sovereign.js";
import {
  auditResumableIssue,
  renderResumableIssueAudit,
} from "./lib/resumable-issue-audit.js";
import { orientResumableIssue } from "./lib/calculette-cold-orientation.js";
import { inspectGitDelta } from "./lib/calculette-git-delta.js";
import { planAffectedTests, runAffectedTests } from "./lib/calculette-test-impact.js";
import {
  planResumableIssue,
  renderResumableIssuePlan,
} from "./lib/resumable-issue-plan.js";
import {
  prepareResumableApply,
  authorizeResumableApply,
  verifyDeliveredBody,
  renderResumableIssueApply,
} from "./lib/resumable-issue-apply.js";
import {
  preflightHandoff,
  renderHandoffPreflight,
} from "./lib/handoff-preflight.js";
import { generateOperiumEmbeddingsReport } from "./lib/operium-embeddings.js";
import { aiRouterHealth, createAiRouterClient } from "./lib/ai-router-client.js";
import { retrievalSupabaseConfigured, retrievalSupabaseStatus } from "./lib/retrieval-supabase.js";
import { emitStaticProjection, publishRegistry, guideResolve, runNavigationBenchmark } from "./lib/navigation.js";
import { renderPublishedStaticProjection, openPublishedProjection } from "./lib/published-static-projection.js";
import { orientCorpus, runOrientationBenchmark, DEFAULT_ORIENT_POLICY } from "./lib/corpus-orient.js";
import { sourceBoundDomainSeeds } from "./lib/corpus-orient-domain-signals.js";
import { ORIENT_REALITY_FIXTURES } from "./lib/corpus-orient-fixtures.js";
import { runWeeklyConsolidation } from "./lib/consolidation.js";
import { normalizeRegistryContext, normalizeGitHubFullName } from "./lib/registry-context.js";
import { buildConsolidateSession } from "./lib/consolidate-session.js";
import { replaceIndexCatalog, stripIndexCatalog } from "./lib/research-index-navigation.js";
import { listAgentSkills, getAgentSkill } from "./lib/cogentia-agent-skills.js";
import { registerModule, invokeCapability } from "./lib/v3-modules.js";
import { observeWork } from "./lib/work-observation.js";
import { judgmentStorePath,judgmentRegistryRoot } from "./lib/continuation-paths.mjs";
import { respondJudgment } from "./lib/judgment-response.js";
import "./lib/memory-capture.js";
import { captureMemoryForSurface, readMemoryCaptureStdin } from "./lib/memory-capture-surface.js";
import { resolveCallerAuth, deriveLockers } from "./lib/cogentia-mcp-auth.js";
import { checkSemanticMutation, MUTATION_STATUS } from "./lib/semantic-mutation-checker.js";
import { runConvergenceLoop } from "./lib/convergence-loop.js";
import { beginConvergenceReceipt } from "./lib/convergence-receipt.js";
import { createPublicResourceReader, readPublicOriginAttestation } from "./lib/corpus-file-browser.js";
import { planBacklinkAddition, planBacklinkRefresh, commitPinnedBacklinks } from "./lib/published-backlink-promotion.js";
import { snapshotChunkEmbeddings, restoreChunkEmbeddings } from "./lib/index-embedding-preservation.js";
import { storeEmbeddingsSafely, ensureEmbeddingPolicyColumn } from "./lib/embedding-store-safety.js";
import { QUERY_EMBEDDINGS_TABLE_SCHEMA, storeQueryEmbedding } from "./lib/query-embedding-cache.js";
import { createSchedulerRunContext, runFractaCycle, SCHEDULER_CYCLE_MODES, SCHEDULER_STAGE_STATUS } from "./lib/fracta-scheduler.js";
import { packDocumentToCapsule, verifyCapsule, unpackCapsule } from "./lib/packet-capsule.js";
import { relatePacket } from "./lib/packet-relate.js";
import { cpsWorkControl, parseIssueRef } from "./lib/cps-work-control.js";
import { packetRelateJudgmentRequest } from "./lib/packet-relate-judgment.js";
import { emitContinuationRecord } from "./lib/continuation-emitter.mjs";
import { deriveContinuationReturn } from "./lib/continuation-return.js";
import { currentPacketClaim } from "./lib/continuation-packet-claim.js";
import { projectConditionReview } from "./lib/continuation-condition-review.js";
import { auditDocumentRoleDebt, planRoleSupersession, recheckRoleSupersession } from "./lib/document-role-debt-review.mjs";
import {planSemanticDemandReview} from "./lib/semantic-demand-review.mjs";
import { isScheduledWeekly } from "./lib/continuation-maintenance-review.js";
import { projectContinuationPlacement } from "./lib/continuation-placement.js";
import { observeResolverDeclarations } from "./lib/resolver-registry.js";
import { runMonteCarloAudit, SleepCycleReviewQueue, REVIEW_DECISIONS } from "./lib/corpus-sleep-cycle/index.js";
import {
  runSenatorialesIocSuite,
  orientQuestion,
  evaluateAnswer,
  emitQuestionContinuation,
  generateSenatorialesReport,
  loadAnswersFromSources,
  registerSenatorialesModule,
} from "./lib/senatoriales-ioc.js";
import {
  extractFrontmatter,
  validateFrontmatterPaths,
  validateFrontmatterText,
  formatValidationReport,
  scaffoldFrontmatterFile,
  planFrontmatterRepairs,
  applyFrontmatterRepairs,
  formatRepairsPlan,
  formatRepairsApply,
} from "./lib/frontmatter-validator.js";
import {
  validatePossibleMatrixFile,
  formatPossibleMatrixValidation,
} from "./lib/possible-matrix-validator.js";
import {
  groupCollection,
  categorizeAmbiguity,
  topDirectoryClusters,
  crossReferenceContinuations,
  formatTriage,
} from "./lib/triage.js";
import { groupReadmeReviewBoundaries } from "./lib/readme-audit.js";
import { refreshDashboardArtifacts } from "./lib/fix-bugs-first-refresh.js";
import { stampGeneratedProjectionChange } from "./lib/generated-projection-frontmatter.js";
import {
  auditReadmeSemanticEvidence,
  readmeReviewState,
  updateReadmeReviewMetadata,
} from "./lib/readme-semantic-audit.js";
import {
  CLASSIFICATION_VERSION,
  isGeneratedNavigationDoc,
  kind,
  weakestConfidence,
  normalizedDocumentRole,
  legacyFreeTextRole,
  explicitDocumentRole,
  inferDataPortabilityKind,
  inferDocsKind,
  inferLifecycleState,
  inferDocumentKind,
  explicitNavigationKind,
  explicitAdaptedRole,
  proceduralReferenceKind,
  classificationEquivalent,
  classifyDocumentForFrontmatter,
} from "./lib/document-classifier.js";

const COGENTIA_VERSION = "0.3.0";
const VERSION = "3.0.0";
const CONFIG_FILE = ".cogentia.json";
const DOCUMENTS_FILE = "documents.md";
const CORPUS_STATUS_FILE = "corpus-status.md";
const CONCEPTS_FILE = "concepts.md";
const INDEX_FILE = "index.md";
const INDEX_SCHEMA_VERSION = "0.1";
const INDEX_DB_REL = [".cogentia", "index", "corpus.sqlite"];
const INDEX_POLICY_FILE = ".cogentia-index.yaml";
const GENERATED_NOTE = "Generated by `cogentia.js v2`.";
const CONTINUATION_PROTOCOL = "cogentia.continuation.v2";
/**
 * Operational status values (stored on disk).
 * v2 emit/resolve/cancel use active|resolved|cancelled.
 * Legacy v1 files also carry completed|dormant|aborted.
 *
 * Liveness (view-facing, like GitHub open vs closed):
 *   alive       — awake, actionable now (active)
 *   hibernating — waiting for unknown/external conditions (dormant)
 *   closed      — visited/terminal for ops (resolved|cancelled|completed|aborted)
 * Continuations remain exploration-graph nodes forever; closed is not deletion.
 */
const CONTINUATION_STATUSES = Object.freeze([
  "active", "resolved", "cancelled", "completed", "dormant", "aborted",
]);
const CONTINUATION_LIVENESS = Object.freeze({
  alive: Object.freeze(["active"]),
  hibernating: Object.freeze(["dormant"]),
  closed: Object.freeze(["resolved", "cancelled", "completed", "aborted"]),
});
const CONTINUATION_LIVENESS_ALIASES = Object.freeze({
  alive: "alive",
  open: "alive",
  awake: "alive",
  living: "alive",
  hibernating: "hibernating",
  hibernate: "hibernating",
  dormant: "hibernating", // filter alias → liveness class (status "dormant" still works via exact match path)
  sleeping: "hibernating",
  closed: "closed",
  archived: "closed",
  finished: "closed",
});
const DEFAULT_EMBEDDING_PROFILES = {
  openai: {
    name: "openai",
    provider: "openai",
    model_name: "text-embedding-3-small",
    dimensions: 1536,
    api_key_env: "OPENAI_API_KEY",
    policy: "cogentia-openai-text-embedding-3-small-1536-v1",
  },
  magistral: {
    name: "magistral",
    provider: "magistral",
    model_name: "mxbai-embed-large",
    dimensions: 1024,
    policy: "cogentia-magistral-mxbai-embed-large-v1",
  },
};
const MAINTENANCE_RE = /\b(refresh|generated|auto|backlinks?|trails?|readme|documents|corpus|navigation|frontmatter|stamp|bulk|maintenance)\b/i;
const BUILTIN_IGNORED_BASENAMES = new Set([
  // README.md deliberately NOT ignored (issue #107): it was routing to
  // role="archive" -> searchable_public=0, zero chunks -- the single
  // largest excluded category in the live index. LICENSE/CHANGELOG/etc.
  // stay excluded as lower search value.
  "LICENSE",
  "LICENSE.md",
  "TODO.md",
  "CHANGELOG.md",
  "CHANGES.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
]);
const BUILTIN_SKIP_DIRS = new Set([
  ".git",
  ".tmp",
  ".local",
  "_tmp",
  "_temp",
  "_scratch",
  "tmp",
  "temp",
  "node_modules",
  ".turbo",
  "dist",
  "build",
  ".cache",
  ".next",
  ".vite",
  "coverage",
]);

const VISIBILITY_LEVELS = new Set(["public", "internal", "private", "confidential", "secret"]);
const PUBLIC_PRESENCE = new Set(["full", "stub", "hidden"]);
const TRACE_LEVELS = new Set(["loose", "standard", "high", "regulated"]);
const PUBLIC_VIEW = "public";
const PRIVATE_VIEW = "private";
const FULL_VIEW = "full";
const CONTEXT_RETRIEVAL_POLICY_VERSION = "keyword-v1";
const DEFAULT_CONTEXT_BUDGET = 12000;
const MAX_CONTEXT_BUDGET = 50000;
const MAX_CONTEXT_LINES = 200;
/** Max characters of pretty-printed JSON embedded in continuation views. */
const CONTINUATION_VIEW_JSON_MAX = 4000;
const DEFAULT_INDEXING_POLICY = Object.freeze({
  markdown: true,
  text_files: false,
  binary_files: false,
  max_file_bytes: 250000,
  excluded_dirs: [".git", "node_modules", "dist", "build", ".cache", ".next", "coverage"],
  excluded_extensions: [
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".docx", ".zip",
    ".sqlite", ".db", ".env", ".key", ".pem",
  ],
});
const DEFAULT_ESTIMATE_DIMENSIONS = [512, 1536];
const DEFAULT_EMBEDDING_PRICE_PER_1M = {
  "text-embedding-3-small": 0.02,
  "text-embedding-3-large": 0.13,
};
const ESTIMATE_TEXT_EXTENSIONS = new Set([
  ".md", ".mdx", ".txt", ".rst", ".adoc",
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".rb", ".go", ".rs",
  ".java", ".c", ".cc", ".cpp", ".h", ".hpp", ".cs", ".php", ".sh", ".bash",
  ".ps1", ".bat", ".cmd", ".css", ".scss", ".html", ".xml",
  ".json", ".jsonl", ".yaml", ".yml", ".toml", ".ini", ".conf", ".service",
  ".sql", ".graphql", ".gql",
]);
const ESTIMATE_LOG_EXTENSIONS = new Set([".log", ".trace"]);
const ESTIMATE_SECRET_EXTENSIONS = new Set([".key", ".pem", ".p12", ".pfx", ".crt", ".cer"]);
const ESTIMATE_BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".doc", ".docx",
  ".ppt", ".pptx", ".xls", ".xlsx", ".zip", ".gz", ".tar", ".7z", ".rar",
  ".sqlite", ".db", ".wasm", ".exe", ".dll", ".so", ".dylib",
]);
const ESTIMATE_SKIP_DIRS = new Set([
  ...BUILTIN_SKIP_DIRS,
  ".cogentia",
  ".netlify",
  ".vercel",
  ".serverless",
  ".wrangler",
  "builds",
  ".venv",
  "venv",
  "tmp",
  "temp",
]);
const PUBLIC_DAEMON_GET_ROUTES = new Set([
  "/api/status",
  "/api/state",
  "/api/repos",
  "/api/plugins",
  "/api/git/verify",
  "/api/cli",
  "/api/cli/state",
  "/api/cli/status",
  "/api/cli/grep",
  "/api/cli/docs/query",
  "/api/cli/docs/search",
  "/api/cli/docs/snippet",
  "/api/cli/scheduler/status",
  "/api/context/doc",
  "/api/index/status",
  "/api/index/search",
  "/api/context/health",
  "/api/context/guide-resolve",
  "/api/context/locate",
  "/api/context/orient",
  "/api/ops/nav-benchmark",
  "/api/ops/orient-benchmark",
  "/api/context/search",
  "/api/context/pack",
  "/api/context/pack-batch",
  "/api/issues/graph",
  "/api/work/graph",
  "/api/issues/list",
  "/api/cli/code/search",
  "/api/views/snapshot",
  "/api/context/doc",
  "/api/context/lines",
  "/api/context/explain",
  "/api/agent/health",
  "/api/agent/start",
  // P1/P2 read: continuation + git + skills bootstrap
  "/api/cli/continuation/list",
  "/api/cli/continuation/inspect",
  "/api/cli/continuation/schema",
  "/api/cli/git/verify",
  "/api/cli/skills",
  "/api/cli/skills/get",
  // P4 read: navigation + publish readiness + embedding status (no mutate)
  "/api/cli/docs/gaps",
  "/api/cli/docs/inspect",
  "/api/cli/docs/summary",
  "/api/cli/docs/check-mutation",
  "/api/cli/corpus/privacy",
  "/api/cli/corpus/consolidate",
  "/api/cli/embeddings/status",
  // Concept registry reads (#80/#108 agent-UX parity) -- view-filtered
  // v3 modules (concepts.list/check/graph/status/ref), not raw loadConcepts.
  "/api/cli/concepts/list",
  "/api/cli/concepts/check",
  "/api/cli/concepts/graph",
  "/api/cli/concepts/status",
  "/api/cli/concepts/ref",
]);
// Public POST stays read-oriented. Continuation mutate routes require full view (P3)
// or loopback from the co-located MCP adapter (JHN/admin gated in mcp-cogentia).
const PUBLIC_DAEMON_POST_ROUTES = new Set([
  "/v1/chat/completions",
  "/api/context/pack-batch",
]);
/** Mutate ops: never public on the network; allowed from loopback only (MCP on :8791). */
const DAEMON_LOOPBACK_POST_ROUTES = new Set([
  "/api/ops/continuations/resolve",
  "/api/ops/continuations/emit",
  "/api/ops/issues/sync",
  "/api/ops/concepts/init",
  "/api/ops/work/graph",
]);
/**
 * Host-local read endpoints whose metadata is not suitable for the public
 * catalogue. MCP enforces administrator/JHN attestation before using them.
 */
const DAEMON_LOOPBACK_GET_ROUTES = new Set([
  "/api/cli/config/hygiene-audit",
  "/api/cli/config/vault-catalog",
]);
const DAEMON_PRIVATE_READ_HEADER = "x-cogentia-private-read";
const daemonRateLimits = new Map();
/** Short TTL inventory cache for MCP/daemon CLI read paths (buildInventory is expensive). */
const DAEMON_INVENTORY_TTL_MS = 300_000;
let daemonInventoryCache = null;
/** Registry context: rebuilt when .cogentia.json mtime/size changes. */
let loadedContextCache = null;
/** git remote origin → owner/name, keyed by resolved repo path. */
const gitRemoteFullNameCache = new Map();

function getDaemonInventory(ctx) {
  const now = Date.now();
  const key = ctx?.configPath || "";
  if (
    daemonInventoryCache
    && daemonInventoryCache.key === key
    && now - daemonInventoryCache.at < DAEMON_INVENTORY_TTL_MS
  ) {
    lastInventoryAccess = { cache: "hit", ms: 0, docs: daemonInventoryCache.inventory?.documents?.length || 0 };
    return daemonInventoryCache.inventory;
  }
  const t0 = Date.now();
  const inventory = buildInventory(ctx);
  const ms = Date.now() - t0;
  lastInventoryAccess = { cache: "miss", ms, docs: inventory?.documents?.length || 0 };
  // Stamp TTL from *end* of build. Stamping `now` (start) meant a 65s walk
  // already exceeded DAEMON_INVENTORY_TTL_MS (60s) so the next grep rebuilt.
  daemonInventoryCache = { key, at: Date.now(), inventory };
  const mu = process.memoryUsage();
  daemonTrace({
    event: "inventory_build",
    ms,
    docs: lastInventoryAccess.docs,
    cache: "miss",
    rss_mb: Math.round(mu.rss / 1048576),
    heap_mb: Math.round(mu.heapUsed / 1048576),
    heap_total_mb: Math.round(mu.heapTotal / 1048576),
    external_mb: Math.round(mu.external / 1048576),
  });
  return inventory;
}

/** Last getDaemonInventory access in this request (request logger). */
let lastInventoryAccess = { cache: "none", ms: 0, docs: 0 };

function daemonLogPath() {
  const fromEnv = String(process.env.COGENTIA_DAEMON_LOG || "").trim();
  if (fromEnv) return fromEnv;
  return path.join(os.homedir(), ".cogentia", "logs", "cogentia-daemon.jsonl");
}

function daemonTrace(record) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    pid: process.pid,
    ...record,
  });
  try {
    const logFile = daemonLogPath();
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, `${line}\n`);
  } catch {
    // Tracing must never take down the daemon.
  }
  if (process.env.COGENTIA_DAEMON_TRACE === "1") {
    console.error(line);
  }
}

const argv = process.argv.slice(2);
const JSON_MODE = takeFlag("--json");
const command = argv.shift() || "help";

async function main() {
  switch (command) {
    case "help":
    case "-h":
    case "--help":
      return cmdHelp();
    case "version":
    case "--version":
      return output({ cogentia_version: COGENTIA_VERSION, cli_version: VERSION, version: VERSION }, `Cogentia v${COGENTIA_VERSION} / cogentia.js v${VERSION}`);
    case "guide-resolve":
      return cmdGuideResolve();
    case "state":
      return cmdState();
    case "status":
      return cmdStatus();
    case "grep":
      return cmdGrep();
    case "ask":
      return cmdAsk();
    case "corpus":
      return cmdCorpus(argv.shift() || "plan");
    case "docs":
    case "documents":
      return cmdDocs(argv.shift() || "summary");
    case "concepts":
      return cmdConcepts(argv.shift() || "check");
    case "resume":
      return cmdResumeExternalIssue();
    case "plugin": {
      const { runAgentPluginCli } = await import("./ops/agent-plugin-cli.js");
      const result = await runAgentPluginCli(argv);
      return output(result, JSON.stringify(result, null, 2));
    }
    case "packet":
      return cmdPacketRelateOrCapsule();
    case "continuation":
      return cmdContinuation(argv.shift() || "list");
    case "work":
      return cmdWorkObserve(argv.shift() || "list");
    case "cop":
      return cmdCop(argv);
    case "issues":
      return cmdIssues(argv.shift() || "list");
    case "calculette":
      return cmdCalculette(argv.shift() || "help");
    case "dashboard":
      return cmdDashboard(argv.shift() || "refresh");
    case "publish":
      return cmdPublish(argv.shift() || "list");
    case "wip": {
      const sub = argv.shift() || "inventory";
      if (sub === "inventory") {
        const root = valueFlag("--root") || process.cwd();
        const data = wipInventory({ root });
        return output(data, JSON.stringify(data, null, 2));
      }
      if (sub === "sweep") {
        const data = wipSweep({root:valueFlag("--root") || process.cwd()});
        return output(data, JSON.stringify(data,null,2));
      }
      if (sub === "compare") {
        const repo = valueFlag("--repo");
        const ref = valueFlag("--ref");
        const base = valueFlag("--base") || "origin/main";
        const data = wipCompare({ repo, ref, base });
        return output(data, JSON.stringify(data, null, 2));
      }
      if (sub === "merge") {
        const files=argv.flatMap((v,i)=>v==="--input"&&argv[i+1]?[argv[i+1]]:[]);
        const data=wipMergeInventories(files.map(p=>JSON.parse(fs.readFileSync(p,"utf8"))),
          {maxAgeHours:Number(valueFlag("--max-age-hours")||24)});
        return output(data,JSON.stringify(data,null,2));
      }
      throw new Error(`Unknown wip subcommand "${sub}". Use inventory, sweep, compare or merge.`);
    }
    case "git":
      return cmdGit(argv.shift() || "verify");
    case "repos":
      return cmdRepos(argv.shift() || "status");
    case "instances":
      return cmdInstancesDirectory();
    case "agent":
      if (argv[0] === "mail") { argv.shift(); return cmdAgentMail(argv.shift() || "status"); }
      if (argv[0] === "members") { argv.shift(); return cmdAgentMembers(argv.shift() || "list"); }
      return cmdAgent(argv.shift() || "start");
    case "consolidate":
      return cmdConsolidate();
    case "triage":
      return cmdTriage(optionalPositional("all"));
    case "classify":
      return cmdClassify(argv.shift() || "plan");
    case "frontmatter":
      return cmdFrontmatter(argv.shift() || "schema");
    case "possible-matrix":
      return cmdPossibleMatrix(argv.shift() || "validate");
    case "index":
      return cmdIndex(argv.shift() || "status");
    case "embeddings":
      return cmdEmbeddings(argv.shift() || "status");
    case "config":
      return cmdConfig(argv.shift() || "hygiene-audit");
    case "interactions":
      return cmdInteractions(argv.shift() || "list", argv);
    case "corpus-state":
      return cmdCorpusState(argv.shift() || "export");
    case "views":
      return cmdViews(argv.shift() || "snapshot");
    case "daemon":
      return cmdDaemon();
    case "emit-static":
      return cmdEmitStatic();
    case "publish-registry":
      return cmdPublishRegistry();
    case "nav-benchmark":
      return cmdNavBenchmark();
    case "locate":
      return cmdLocate();
    case "memory":
      return cmdMemoryCapture();
    case "orient":
      return cmdOrient();
    case "orient-benchmark":
      return cmdOrientBenchmark();
    case "scheduler":
      return cmdScheduler(loadContext(), argv);
    case "sleep-cycle":
      return cmdSleepCycle(argv.shift() || "run");
    case "senat":
    case "senatoriales":
      return cmdSenatoriales(argv.shift() || "orient");
    default:
      throw new Error(`Unknown command "${command}". Run: node scripts/cogentia.js help`);
  }
}

async function cmdAgentMail(subcommand) {
  if(subcommand==='status'&&!process.env.COGENTIA_MCP_JHN_TOKEN){
    const status=createAgentMail().status();
    return output(status,JSON.stringify(status,null,2));
  }
  if(!['status','send','receive','provision'].includes(subcommand))
    throw new Error('Usage: cogentia agent mail status|send|receive|provision [--from-file <json>|--stdin]');
  let args={};
  if(subcommand!=='status'){
    const file=valueFlag('--from-file');
    const stdin=argv.includes('--stdin');
    if(!file&&!stdin)throw new Error('Use --from-file <json> or --stdin for mail arguments');
    args=JSON.parse(fs.readFileSync(file||0,'utf8'));
  }
  const {agentMailHttpRequest}=await import('./lib/agent-mail-client.mjs');
  const result=await agentMailHttpRequest(subcommand,args);
  if(result?.ok===false)process.exitCode=1;
  return output(result,JSON.stringify(result,null,2));
}

async function cmdCop(args) {
  const sub=args.shift()||'help';
  if(['principals','mandataries','mandates'].includes(sub)){
    const {listMandateEntities,formatMandateList}=await import('./lib/cop-mandate-inventory.js');
    const action=args.shift();
    const valid=action==='list'&&(args.length===0||(args.length===2&&args[0]==='--store'&&args[1]&&!args[1].startsWith('--')));
    if(!valid){process.exitCode=2;return output({ok:false,error:'COP_CLI_USAGE_INVALID'},`Usage: cop ${sub} list [--store <path>] [--json]`);}
    const result=listMandateEntities(sub,args[1]);
    if(!result.ok)process.exitCode=1;
    return output(result,formatMandateList(result,sub));
  }
  if(sub!=='consent'){
    if(sub!=='help'&&sub!=='--help'&&sub!=='-h')process.exitCode=2;
    return output({ok:!process.exitCode,commands:['principals list','mandataries list','mandates list','consent review|decide|ratify']},'Usage: cop principals|mandataries|mandates list [--store <path>] [--json]\n       cop consent review|decide|ratify');
  }
  const {cmdCopConsent}=await import('./lib/cop-consent-cli.js');
  const result=await cmdCopConsent(args);
  if(result.ok===false)process.exitCode=1;
  return output(result,JSON.stringify(result,null,2));
}

function cmdPossibleMatrix(subcommand) {
  if (subcommand !== "validate" && subcommand !== "check") {
    throw new Error(`Unknown possible-matrix subcommand "${subcommand}". Use validate or check.`);
  }

  const schemaPath = valueFlag("--schema");
  const checkSource = !takeFlag("--no-source-check");
  const targetPath = argv.shift();

  if (!targetPath) {
    throw new Error("Usage: node scripts/cogentia.js possible-matrix validate <matrix.yaml> [--schema <path>] [--no-source-check] [--json]");
  }

  const report = validatePossibleMatrixFile(targetPath, {
    schemaPath,
    checkSource,
  });

  if (!report.ok) process.exitCode = 1;
  return output(report, formatPossibleMatrixValidation(report));
}

// cogentia#183: scaffolding missing frontmatter with a bare generic default
// (document_role: "operational") ignores the role/kind prediction
// classifyRole()/inferDocumentKind() already compute for every document in
// buildInventory, independent of whether frontmatter exists. Reusing that
// signal here means confident predictions can be auto-applied, and anything
// weak/unknown is left for the existing `docs judgments` continuation queue
// instead of silently guessing wrong at corpus scale.
// cogentia#188: a resolved continuation's decision (`continuation resolve
// --decision "..."`) is currently only ever read back by a human scrolling
// `continuation list`. classifyRole()/inferDocumentKind() recompute from
// scratch every time and have no way to know a judgment call was already
// made for this exact path — this session hit that gap twice, assuming a
// resolution existed (or matched the wrong continuation kind) rather than
// having the tool say so.
const RESOLVED_ROLE_CONTINUATION_KINDS = Object.freeze(["document_role_review", "index.document_role_judgment", LATENT_SOVEREIGN_KIND]);
const KNOWN_DOCUMENT_ROLES_FOR_RESOLUTION = Object.freeze(["source", "derived", "operational", "template", "example", "alias", "archive", "index", "trail"]);

function normalizeResolvedRoleDecision(decisionText) {
  const text = String(decisionText || "").toLowerCase();
  for (const role of KNOWN_DOCUMENT_ROLES_FOR_RESOLUTION) {
    if (text.includes(role)) return role;
  }
  return null;
}

function buildResolvedRoleIndex(ctx) {
  const index = new Map();
  for (const c of loadContinuations(ctx)) {
    if (c.status !== "resolved") continue;
    if (c.resumption_target?.handler_ref === PUBLIC_INDEX_REENTRY_HANDLER &&
        c.resolution?.return_state?.resumed !== true) continue;
    if (!RESOLVED_ROLE_CONTINUATION_KINDS.includes(c.kind)) continue;
    const repo = c.subject?.repo;
    const relPath = c.subject?.path;
    let role = normalizeResolvedRoleDecision(c.resolution?.decision);
    if (c.kind === LATENT_SOVEREIGN_KIND && resolutionMaterializes(c.resolution?.decision, c.resolution?.payload)) {
      role = "source";
    }
    if (!repo || !relPath || !role) continue;
    const key = `${repo}::${relPath}`;
    const resolvedAt = c.resolution?.resolved_at || "";
    const existing = index.get(key);
    if (!existing || resolvedAt > existing.resolved_at) {
      index.set(key, { role, kind: c.kind, resolved_at: resolvedAt, continuation_id: c.id, decision: c.resolution.decision, reason: c.resolution?.reason || "" });
    }
  }
  return index;
}

function buildFrontmatterClassifier(ctx) {
  const inventory = buildInventory(ctx);
  const resolvedRoles = buildResolvedRoleIndex(ctx);
  const byFullPath = new Map();
  for (const doc of inventory.documents) {
    byFullPath.set(path.resolve(doc.full_path), doc);
  }
  return (absPath) => {
    const doc = byFullPath.get(path.resolve(absPath));
    if (!doc) return null;
    const kindInfo = inferDocumentKind(doc);
    const visibility = doc.visibility || {};
    const resolved = resolvedRoles.get(`${doc.repo}::${doc.rel}`);
    const applied = applyResolvedCorpusRole({
      role: doc.role,
      role_confidence: doc.role_confidence,
    }, resolved);
    return {
      repo: doc.repo,
      role: applied.role,
      role_confidence: applied.role_confidence,
      resolved_via_continuation: applied.resolved_via_continuation,
      document_kind: kindInfo.kind,
      kind_confidence: kindInfo.confidence,
      // Only trust visibility as a scaffold input when it traces to an
      // actual repo policy (e.g. registre-mariani's private-registry
      // default), never the generic public fallback with no real signal.
      visibility: visibility.source === "repo_policy" ? visibility.level : null,
    };
  };
}

function cmdFrontmatter(subcommand) {
  if (subcommand === "schema") {
    const schemaUrl = new URL("../docs/frontmatter-schema.v0.1.json", import.meta.url);
    const schema = JSON.parse(fs.readFileSync(schemaUrl, "utf8"));
    return output(schema, renderFrontmatterSchema(schema));
  }

  if (subcommand === "scaffold") {
    const title = valueFlag("--title");
    let role = valueFlag("--role");
    let visibility = valueFlag("--visibility");
    const status = valueFlag("--status") || "working-paper";
    const lang = valueFlag("--language") || valueFlag("--lang") || "en";
    const author = valueFlag("--author") || "Jean Hugues Noël Robert, baron Mariani";
    const affiliation = valueFlag("--affiliation");
    const license = valueFlag("--license");
    const force = takeFlag("--force");
    const targetPath = argv.shift();

    if (!targetPath) {
      throw new Error("Usage: node scripts/cogentia.js frontmatter scaffold <path> [--title <title>] [--role <role>] [--visibility <level>] [--status <status>] [--lang <lang>] [--author <author>] [--affiliation <name>] [--license <license>] [--force]. Review generated metadata, then run frontmatter verify <path> --strict-role.");
    }

    // cogentia#189: consult the same classifier plan/apply already uses
    // rather than silently defaulting role to "operational" and dropping
    // visibility entirely — this is the single-file counterpart of
    // buildFrontmatterClassifier's usage in the plan/apply branch below.
    if (!role || !visibility) {
      try {
        const classify = buildFrontmatterClassifier(loadContext());
        const prediction = classify(path.resolve(targetPath));
        if (prediction) {
          if (!role && prediction.role && prediction.role !== "unknown" && prediction.role_confidence === "strong") {
            role = prediction.role;
          }
          if (!visibility && prediction.visibility) {
            visibility = prediction.visibility;
          }
        }
      } catch {
        // Outside the registered corpus; fall through to the plain default.
      }
    }
    role = role || "operational";

    const result = scaffoldFrontmatterFile(targetPath, {
      title,
      role,
      visibility,
      status,
      lang,
      author,
      affiliation,
      license,
      force,
    });

    if (!result.ok) {
      process.exitCode = 1;
      return output(result, `✗ Scaffold failed: ${result.error} (${targetPath})`);
    }

    const modeText = result.mode === "created" ? "Created new file with frontmatter" : (result.mode === "replaced" ? "Replaced frontmatter in file" : "Prepended frontmatter to existing file");
    return output(result, `✓ ${modeText}: ${targetPath}\nReview author, language, affiliation, license, date, role, and provenance; then run frontmatter verify <path> --strict-role.`);
  }

  if (subcommand === "plan" || subcommand === "apply" || subcommand === "fix" || subcommand === "repair") {
    const fixFlag = takeFlag("--fix");
    const applyFlag = subcommand === "apply" || takeFlag("--apply");
    const strictRole = takeFlag("--strict-role");
    const repoArg = valueFlag("--repo");

    let ctx = null;
    try {
      ctx = loadContext();
    } catch {
      // Not every invocation runs inside the registered corpus (e.g. a
      // standalone file outside any configured repo).
      ctx = null;
    }

    // cogentia#186: --repo <name|all> resolves target paths from the
    // registry across repos, same convention as corpus/classify/docs,
    // instead of being stuck with whatever cwd + `git ls-files` sees.
    let targetPaths = argv.filter(p => !p.startsWith("-"));
    if (repoArg) {
      if (!ctx) throw new Error("--repo requires a registered corpus context; run from inside a repo tracked by the registry.");
      const repos = repoArg === "all" ? ctx.repos : ctx.repos.filter(r => r.name === repoArg);
      if (!repos.length) throw new Error(`Unknown repo: ${repoArg}`);
      targetPaths = [];
      for (const repo of repos) {
        try {
          const files = execFileSync("git", ["ls-files", "*.md"], { cwd: repo.path, encoding: "utf8" })
            .split("\n").map(f => f.trim()).filter(Boolean);
          for (const f of files) targetPaths.push(path.join(repo.path, f));
        } catch {
          // Repo has no git history yet or ls-files failed; skip it rather
          // than failing the whole multi-repo run.
        }
      }
    } else if (targetPaths.length === 0) {
      try {
        targetPaths = execFileSync("git", ["ls-files", "*.md"], { encoding: "utf8" })
          .split("\n")
          .map(f => f.trim())
          .filter(Boolean);
      } catch {
        targetPaths = ["docs", "research"].filter(d => fs.existsSync(d));
      }
    }

    let classify = null;
    if (ctx) {
      try {
        classify = buildFrontmatterClassifier(ctx);
      } catch {
        classify = null;
      }
    }

    const plan = planFrontmatterRepairs(targetPaths, { strictRole, classify });

    if (applyFlag) {
      const applyResult = applyFrontmatterRepairs(plan);
      if (!applyResult.ok) {
        process.exitCode = 1;
      }
      return output(applyResult, formatRepairsApply(applyResult));
    }

    return output(plan, formatRepairsPlan(plan));
  }

  if (
    subcommand === "verify" ||
    subcommand === "check" ||
    (typeof subcommand === "string" && (subcommand.endsWith(".md") || (fs.existsSync(subcommand) && fs.statSync(subcommand).isFile())))
  ) {
    const rawPaths = (subcommand === "verify" || subcommand === "check") ? argv : [subcommand, ...argv];
    let targetPaths = rawPaths.filter(p => !p.startsWith("-"));
    const strictRole = takeFlag("--strict-role");

    if (targetPaths.length === 0) {
      try {
        targetPaths = execFileSync("git", ["ls-files", "*.md"], { encoding: "utf8" })
          .split("\n")
          .map(f => f.trim())
          .filter(Boolean);
      } catch {
        targetPaths = ["docs", "research"].filter(d => fs.existsSync(d));
      }
    }

    const report = validateFrontmatterPaths(targetPaths, { strictRole });
    if (!report.ok) {
      process.exitCode = 1;
    }
    return output(report, formatValidationReport(report));
  }

  throw new Error(`Unknown frontmatter subcommand "${subcommand}". Use schema, verify, check, scaffold, plan, or apply.`);
}

function renderFrontmatterSchema(schema) {
  const lines = [
    `Frontmatter schema ${schema.version} (${schema.maturity})`,
    `Source: ${schema.source_document}`,
    "",
  ];

  for (const [name, group] of Object.entries(schema.field_groups || {})) {
    lines.push(`${name}:`);
    if (group.required?.length) lines.push(`  required: ${group.required.join(", ")}`);
    if (group.recommended?.length) lines.push(`  recommended: ${group.recommended.join(", ")}`);
    if (group.optional?.length) lines.push(`  optional: ${group.optional.join(", ")}`);
    for (const [field, rule] of Object.entries(group.conditionally_required || {})) {
      lines.push(`  conditionally required: ${field} — ${rule}`);
    }
    lines.push("");
  }

  for (const [name, block] of Object.entries(schema.required_blocks || {})) {
    lines.push(`required block ${name}: ${block.required.join(", ")}`);
  }
  lines.push("");
  lines.push(`status vocabulary: ${(schema.status?.base_vocabulary || []).join(", ")}`);
  lines.push(`deprecated fields: ${(schema.deprecated_fields || []).join(", ")}`);
  lines.push("");
  lines.push("Use --json for the complete schema, defaults, templates, rules, and synonyms.");
  return lines.join("\n");
}

function cmdHelp() {
  const text = `
Cogentia v${COGENTIA_VERSION}
cogentia.js v${VERSION}

Usage:
  node scripts/cogentia.js <command> [args] [--json]

Tutorial:
  research/cogentia_js_tutorial.md   Generated automatically from the current v2 CLI and corpus docs.

Core commands:
  plugin inspect <name> [--profile openai|portable]  Inspect canonical plugin projection.
  plugin build <name> --out <zip>                   Build a deterministic archive, without overwrite.
  plugin validate <name> [--archive <zip>]          Validate source and optional exact archive.
  plugin diff <name> --against <snapshot.json>      Compare with a Plugin Creator contents snapshot.
  agent start              Read-only session start summary for human and AI agents.
                           Add --task <request> to attach a bounded corpus-orientation packet.
  agent health             Check context index, embedding target and AI router.
                           Flags: --router-url <url> --check-query [--query <text>]
  instances --slug <slug> [--subject-kind living_person]  Read JHN hosted instance directory.
  agent members list|inspect|declare|activate|sync|run   COP hosted native-agent members (Principal local host).\n  agent mail status        Show private intra-Twin JMAP capability and runtime binding readiness.
  agent mail send|receive|provision --from-file <json>|--stdin  Call the authenticated mail service under COP.
  agent mandates plan      List repositories that need the minimal local mandate.
  agent mandates apply     Create missing local mandates from the canonical template.
  cop principals list      List principals referenced by recorded mandates.
  cop mandataries list     List mandataries referenced by recorded mandates.
  cop mandates list        List current mandate versions and lifecycle status.
                           All three: read-only canonical COP journal; [--store <path>] [--json].
  cop consent review --from <proposal.json>
                           Examine an exact COP proposal without issuing authority.
  cop consent decide --from <proposal.json> --decision approve|refuse
  cop consent ratify --mandate mandate:jhn:john-root
                           Request authenticated review of real existing JHN mandate; no grant.
                           Interactive intention only; no grant until trusted issuer validates.
  agent mandates verify    Verify that every configured repository declares the
                           canonical shared mandate.
  agent public-readonly verify
                           Verify the public answer-surface constitution
                           (instructions/AGENTS.public-readonly.md): exists,
                           derived frontmatter, inject paths, drift vs shared AGENTS.
  corpus plan              Read-only plan of generated navigation changes.
                           Add --indexes to generate index catalog blocks.
  corpus apply             Apply generated navigation changes from a fresh plan.
                           Add --indexes to apply generated index catalog blocks.
  corpus converge          Repeatedly plan+apply until a fixed point (no more
                           changes) or --max-iterations (default 5), then
                           rebuild the SQLite index. Flags: --dry-run (report
                           what pass 1 would apply, write nothing, skip the
                           index rebuild) --max-iterations <n>.
  corpus verify            Verify generated views, gaps and git drift.
  corpus privacy           Check public views for private/confidential leaks.
  consolidate [--quick]    Read-only publish-readiness check. --quick is the
                           bounded pre-flight: corpus/privacy/continuations only;
                           omit it for git, worktree and generated-view audits.
                           Flags: --progress --stage-budget-ms <n>
  consolidate --weekly    Generate this week's public/private local digests.
                           Flags: --at <ISO-8601> --force --no-fan-out
  triage [repo|all]        Correlated full diagnostic across consolidate, classify,
                           docs judgments, and active continuations (cogentia#175).
                           Flags stale continuations and untracked judgments.
                           Flags: --cancel-stale, --emit-missing, --full,
                           --group-by <field>, --strict, --json.
  classify plan            Plan idempotent frontmatter classification patches.
  classify apply           Apply missing classification fields from a fresh plan.
  classify verify          Verify classification is complete and conflict-free.
  classify explain <ref>   Explain deterministic classification for one document.
                           Flags: --repo <name>, --view public|private,
                           --include-generated, --include-aliases,
                           --include-ambiguous, --fix-conflicts, --group-by <field>.
  possible-matrix validate <path>
                           Validate a machine-readable longitudinal Possible Matrix
                           against schemas/possible-matrix.v0.schema.json, graph
                           invariants, and its source-projection blob.
                           Alias: possible-matrix check.
                           Flags: --schema <path> --no-source-check --json
  frontmatter schema       Print the canonical frontmatter vocabulary from
                           docs/frontmatter-schema.v0.1.json.
  frontmatter verify [paths]
                           Validate markdown frontmatter against canonical schema.
                           Alias: frontmatter check. Flags: [--strict-role] [--json]
  frontmatter scaffold <path>
                           Create a Markdown file or prepend draft YAML frontmatter.
                           --force replaces existing frontmatter. Review all values;
                           then run frontmatter verify <path> --strict-role.
                           Defaults: author "Jean Hugues Noël Robert, baron Mariani",
                           language en, date today, status working-paper, schema
                           affiliation/license, repository origin with unknown ref.
                           Role uses a strong classifier prediction, else operational;
                           visibility uses an explicit flag or repo policy, else omitted.
                           Flags: [--title <title>] [--role <role>] [--visibility <level>]
                                  [--status <status>] [--lang|--language <lang>]
                                  [--author <name>] [--affiliation <name>]
                                  [--license <license>] [--force]
  frontmatter plan --fix [paths]
                           Plan mechanical frontmatter repairs (defaults, synonyms, blocks).
                           Flags: [--repo <name|all>] scope across the registered corpus
                                  instead of cwd's git ls-files (default when no [paths] given).
  frontmatter apply --fix [paths]
                           Apply planned mechanical frontmatter repairs safely.
                           Flags: [--repo <name|all>] (same as plan)
  status                   Local health table (docs, index gaps, dirty, drift).
  grep <text>              Full-text search over active markdown documents.
  ask <question>           Ask the Cogentia corpus agent through the daemon.
                           Flags: --daemon-url <url> --model <model>
                           --repo <name|all> --limit <n> --budget <n>
                           --mode keyword|hybrid|semantic --stream
  config hygiene-audit     Read-only Vault/cache hygiene report for a configured
                           Digital Twin. Returns no configuration values.
  config vault-list        Read-only scoped Vault reference catalog (no secret values).
                           Flags: --instance jhn --prefix <key-prefix> --limit <1..200> --json
  config vault-describe    Inspect one exact Vault reference without reading its value.
                           Flags: --instance jhn --key <config-key> --json
  interactions list        List Agent JHN Interaction Cases desk projection
                           (Inseme #77). Flags: --open --limit <n> --json
                           --instance jhn
  interactions get <id>    Show one projected Interaction Case by packet_id.
                           Flags: --json --instance jhn

Sleep Cycle:
  sleep-cycle review       Review grouped cases; --case <id> reads original observations; --raw restores signal view.
  sleep-cycle advise       Read-only factorization recommendations from existing evidence.
                           Flags: --limit <1..100>, --a <repo/file.md> --b <repo/file.md>,
                           --corpus-root <path>, --json. Does not run the audit.

Document commands:
  docs summary             Numeric corpus summaries.
  docs query [repo|all]    Query documents. Flags: --not-indexed --role <r> --q <text>
                           --sort updated|created|size|links --limit <n> --include-ignored
  docs search <text>       Full-text search over active markdown documents.
                           Flags: --repo <name> --limit <n> --include-generated
  docs gaps                Documents not referenced by their repo research/index.md.
  docs inspect <repo/path.md>
  docs trails              Lint curated trail documents and their linked steps.
  docs judgments [repo|all]
                           List document-role cases requiring external judgment.
                           Add --emit-continuations to create judgment requests.
  docs check-mutation <file|repo|all>
                           Deterministic semantic mutation checks against protected
                           update policies (UP-DESIRED-PRESENT, UP-ARCHAEOLOGY-LIVING,
                           UP-REALITY-EVIDENCE). Flags: --strict --override --json

Concept commands:
  concepts list [repo|all]
  concepts check [repo|all]
  concepts graph [repo|all]  Mermaid concept graph for the given scope.
  concepts status [repo|all] Per-concept status/warnings table.
  concepts ref <name> [repo] Resolve a concept name to its canonical file.
  concepts init <repo>       Bootstrap empty research/index.md and
                             research/concepts.md skeletons if missing.
                             Mechanical only -- no-op if the files already
                             exist. Content is agent-drafted / human-accepted
                             via continuation emit, never rewritten here.
  concepts scan-issues <repo> [--state open|closed|all] [--label <l>] [--limit <n>] [--apply] [--yes]
                             Dry-run by default (free preview: candidate
                             count/titles, no gh issue view calls, no
                             continuations). --apply fetches full issue+
                             comments per candidate and emits one
                             concept-from-issue judgment continuation each
                             (never writes concepts.md directly). If --apply
                             finds more than 15 candidates, defers to one
                             confirmation continuation unless --yes is also
                             given. Requires gh; on failure/timeout, defers
                             to one capability-delegation continuation
                             instead of erroring (see
                             portable_continuations_and_judgment_boundaries.md).

Corpus state (Views Store / ops — metadata only, no vector dumps):
  corpus-state export      Write corpus-state.md (+ .json) consolidating local
                           SQLite index cache, local embeddings, optional Supabase
                           serving-layer inventory. Flags: --output <path>
                           --skip-remote

Views snapshot (agent cockpit — for MCP / session bootstrap):
  views snapshot           Compact JSON: corpus signals, alive continuations,
                           open issues summary, key Views Store URLs.
                           Flags: --limit <n> --include-remote --no-store-probe

Index commands:
  index status             Inspect the local SQLite corpus index cache.
  index estimate           Estimate indexable corpus size and embedding storage/cost.
                           Flags: --repo <name|all> --profile markdown|workspace
                           --dimensions 512,1536 --model <embedding-model>
                           --price-per-1m <usd> --index-policy <path>
                           --include-archive --json
  index rebuild            Rebuild the local SQLite/FTS5 index from Git +
                           Markdown + synced GitHub Issues (.cogentia/issues/).
                           gh unavailability defers to a capability-delegation
                           continuation rather than failing the rebuild.
  index update             Same coverage as rebuild, incremental; --reconcile observes local documentary sources.
  index search <query>     Search the local FTS5 index. Flags: --repo <name|all>
  index explore <query>    Local discovery of unclassified resources (no authority).
  index qualify <repo/path.md>  Request judgment on a discovered document, on demand.
                           --limit <n>

Semantic search (continuation-based):
  embeddings status        Check if embeddings are indexed and model info.
  embeddings index         Emit continuation to generate embeddings for chunks.
                           Flags: --repo <name|all> --limit <n> --force --view public|full
                           --provider <name> Target specific provider (openai, magistral)
                           --profile <name> Select registry/env embedding profile
                           --env-file <path> Hint where the external resolver loads API keys
                           --max-chars <n> Skip oversized chunks, default 30000
                           --include-generated Include index/operational/archive roles
  embeddings store <json>  Store embeddings provided by external agent.
  embeddings export-cache  Export reusable embedding rows as JSONL/JSONL.GZ.
                           Flags: --output <path> --view public|full --repo <name|all>
                           --provider <name> --model <name> --dimensions <n>
                           --profile <name> --limit <n>
  embeddings import-cache <path>
                           Import reusable embedding rows by current chunk content_hash.
                           Flags: --dry-run --provider <name> --model <name>
                           --dimensions <n>
  embeddings sync-plan <path>
                           Compare a cache artifact with the current index and report
                           importable, already-present, and incompatible rows.
  embeddings prune         Inspect or delete stale embedding cache rows.
                           Flags: --provider <name> --model <name>
                           --dimensions <n> --not-dimensions <n> --apply
  embeddings vec-status    Inspect optional sqlite-vec acceleration cache.
  embeddings vec-rebuild   Rebuild sqlite-vec tables from stored embeddings.
                           Flags: --dimensions <n>
  embeddings benchmark     Compare no-spend semantic retrieval paths for a cached query.
                           Flags: --query <text> --repo <name|all> --limit <n>
                           --iterations <n> --view public|full
  embeddings search <q>   Emit continuation for semantic search with query.
                           Flags: --repo <name|all> --limit <n> --provider <name>
                           --profile <name> --env-file <path>
  embeddings search-with <json>
                           Execute search with provided query embedding.
                           Flags: --query <text> --repo <name|all> --limit <n>
                           --provider <name> Use specific provider (openai, magistral)
                           --cache-query Store the query vector for continuation-safe reuse
                           --priority <criteria> Select provider by: price|speed|quality|balanced
  embeddings cache-query <json>
                           Store a fulfilled semantic query embedding for later semantic search.
                           Flags: --query <text> --provider <name> --model <name>
                           --dimensions <n> --source <label>

Navigation (v3 module seam, #80/#108 / #122):
  work inspect <owner/repo#N | issue URL> --principal REF
  work list --principal REF --identity REF --notebook orders|work|results|judgment
  work respond --principal REF --identity REF --continuation ID --revision N --decision TEXT --reason TEXT
                             Read existing COP stores (--work-store PATH --root-store PATH).
                             Scoped commissioned work projection; --json for machines.
  memory capture --stdin   Normalize a private KYS/AMI reply from stdin only.
                             JSON output; max 262144 UTF-8 bytes. Local,
                             in-memory operation, without daemon or storage.
                             Details: memory capture --help; docs/memory-capture.md
  locate <subject>          Resolve a subject to concrete corpus locations by
                             composing guide routing, the concept registry and
                             full-text search. Flags: --intent <label>
                             --view public|private (default public, like
                             docs gaps/corpus plan -- private repos/docs are
                             excluded unless explicitly requested).
                             First capability registered through the v3
                             module/capability seam (scripts/lib/v3-modules.js);
                             a thin v2 CLI wrapper around invokeCapability().
  orient <query>            Conceptual orientation packet (corpus.orient, #122):
                             seed concepts, explicit graph route, sources to
                             read, implementation/checkpoint evidence, and an
                             explicit terminal state. Not a document lookup.
                             Flags: --view public|private
                             --max-seeds <n> --max-hops <n> --max-nodes <n>
  orient-benchmark          Virgin-agent Reality Tests for corpus.orient.
                             JSON is always the useful output (--json).

Context Gateway:
  daemon                   Start the HTTP daemon. Defaults to 127.0.0.1 and public view.
                           Flags: --host <host> --port <port>
  GET /api/context/search  Short citable retrieval over the Markdown index.
  GET /api/context/pack    Deterministic, budgeted context for agents.
  GET /api/issues/graph    Read-only issue graph over tracked GitHub work items.
  work graph [--scope public|private] [--id ID] [--direction upstream|downstream]
             [--detail summary|full] [--refresh] [--json]
  work declare ID --label TEXT [--state TEXT]  Declare a potential work in its owning Issue.
  work relate|unrelate SUBJECT PREDICATE OBJECT  Persist or retract a source-owned relation.
  GET /api/work/graph     Resident work graph; POST /api/ops/work/graph via existing write admission.
  scripts/cogentia-mcp.js  MCP stdio adapter; corpus retrieval uses the daemon.
                           Private memory capture runs locally; no direct SQLite access.
  Docs: docs/cogentia-context-gateway.md and docs/cogentia-mcp.md

Effect commands (#171 mint UI):
  effect grant --from <expose.json> --confirm <payload_hash>
                           After EXPOSE, mint a payload-bound grant.
                           Omit --confirm to print preview and hash (exit 2).
                           Flags: --principal <id> --json --prepared-json <json>

Continuation commands:
  packet park|handoff <owner/repo#N> --acquired <text> --next <text>\n                             Single-entry CPS checkpoint in the owning Issue; no new packet.\n  packet resume <owner/repo#N>\n                             Read-only recovery of the last CPS checkpoint and participation declarations.\n  packet resume <owner/repo#N> --participate --handler-instance handler:UUID --scope <text> [--signal-id signal:UUID]\n                             Explicit declaration in the existing Issue journal; no claim.\n  packet relate --text "..."   Read-only candidate attachment to existing packets.
                             Flags: --file <path> --root <repo> --limit <1..25> --json.
                             --judgment-preview (read-only) or --emit-continuation;
                             optional --return-to <result-recipient>; default return
                             is the originating Continuation / parent work
                             (durable deduplicated Judgment handoff, no attachment).
  packet capsule           Pack, verify, or unpack portable packet capsules.
  continuation emit        Emit an external judgment request.
  continuation placement   Read-only local match of active continuations with handler declarations.
                           Flags: --handlers-file <manifest.json> --home-node <id> --json.
                           Does not claim, execute or authorize.
  continuation list        List continuations.
                           Flags: --status active|resolved|cancelled|completed|dormant|
                                  alive|hibernating|closed|all  (default: alive)
  continuation export     Export markdown views (default: alive, like open issues).
                           Flags: --full --status <filter> --kind <filter> --output <path>
                           Liveness filters: alive|open|awake, hibernating|dormant, closed|all
  continuation inspect <id> [--resolver-diagnostic]
  continuation review --observation-file <json>  Project conditional review candidates (no effects).
  continuation review --document-roles          Audit document Judgment debt (no effects).
  continuation reconcile --semantic-search --before <ISO> [--apply]  Review historical optional hybrid requests.
  continuation reconcile --document-roles [--exploratory-only] [--apply]  Plan or retire superseded local requests.
  continuation resolve <id> [result.json] --decision <text> --reason <text>
  continuation reenter <id>             Retry a durable, pre-approved local handler after process loss.
  continuation resume <id> [result.json]   Alias for resolve.
  continuation cancel <id> --reason <text>
  continuation audit-backfill [<id>|all]  Append missing durable audit events for resolved/cancelled records.
  continuation schema

 Calculette commands:
  calculette tests --base <commit> [--head <commit>] [--root <dir>] [--depth <n>] [--run] [--json]
                           Bounded Git/Janus test impact; run only on a clean matching checkout.
  calculette orient <owner/repo#N>   Read-only orientation over Issue audit.\n                           Flags: --body-file <path> --root <dir> --json.\n\n Issue commands:
  issues list <repo>       List GitHub issues for a registered repo using gh.
  issues taxonomy plan     Plan additive labels on core repositories (or --all / --repo).
  issues taxonomy apply    Apply a fresh plan with --from <plan.json> and live preflight.
  issues taxonomy verify   Verify a fresh plan against GitHub without writes.
                           Flags: --state open|closed|all --limit <n>
  resume <GitHub Issue URL> [--prepare [--handlers-file <manifest.json>]] [--json] [--root <dir>]
                                  Inspect or prepare external Cognitive Packet handling; no execution.
  issues packet <repo> <number>
                           Export one GitHub issue as a read-only continuation packet.
  issues graph <repo|all>  Build a read-only graph of issues and their target docs.
                           Flags: --state open|closed|all --limit <n>
  issues sync <repo|all>   Materialize issue packets under .cogentia/issues.
                           Flags: --state open|closed|all --limit <n>
  issues export [repo|all] Export consolidated issues markdown.
                           Generates {repo}-current-issues-list.md (summary)
                           or {repo}-current-issues.md (with --body/--comments)
                           Flags: --state open|closed|all --body --comments --both --output <path>
  issues handoff-preflight <owner/repo#N | repo number>
                           Read-only check that the first step's required inputs
                           are retrievable by the target handler. No Issue write.
                           Flags: --body-file <path> --repository <owner/repo>
                           --number <n> --root <dir> --current <sha>
                           Exit: PASS 0, PARTIAL 2, JUDGMENT_REQUIRED 3, BLOCKED 4.
                           Operational errors exit 1. --json prints the preflight.
  issues resumable-audit <owner/repo#N | repo number>
                           Read-only Phase-1 resumability audit. No Issue write.
                           Flags: --body-file <path> --repository <owner/repo>
                           --number <n> --root <dir> --emit-continuation
                           Exit: PASS 0, PARTIAL 2, JUDGMENT_REQUIRED 3, FAIL 4.
                           Operational errors exit 1. --json prints the audit.
  issues resumable-plan <owner/repo#N | repo number>
                           Read-only Phase-2 proposed Issue body. No Issue write.
                           Flags: --body-file <path> --repository <owner/repo>
                           --number <n> --root <dir> --step-result <file>
                           Exit follows the predicted audit, or 3 when judgment
                           is still required. --json prints the plan.
   issues resumable-apply <owner/repo#N> --from <plan.json>
                           Phase-3 Issue body write. Expose first.
                           Without --confirm, print the exact delivery body and
                           its hash, then exit 2. No GitHub write.
                           With --confirm <delivery_body_sha256>, write that body,
                           fetch it back, and verify it.
                           Refuses a stale plan when the current body hash differs.
                           Flags: --from <plan.json> --confirm <sha256> --root <dir>

 Dashboard commands:
  dashboard refresh        Refresh and publish public Fix Bugs First views to Fracta.
                           Reads current GitHub issues and Operium main; writes
                           only changed local outputs and publishes the three
                           Views Store artifacts by default. GitHub commits and
                           pushes remain separate. Flags: --dry-run --local-only
                           --force-publish --json.

Publish commands:
  publish list             List views available for publishing to Views Store.
  publish push [view|all]  Regenerate and publish admitted public views to the local Views Store.
                           Flags: --target local --dry-run

WIP (observational only):
  wip inventory --root <workspace>   Inventory local Git state, branches, stashes and worktrees.
  wip sweep --root <workspace>       Compact local WIP signals; read-only, cached refs.
  wip compare --repo <path> --ref <branch> [--base origin/main]
                                     Compare structural and patch-equivalence deltas.
  wip merge --input <inventory1.json> --input <inventory2.json> [--max-age-hours 24]
                                     Compare cross-machine observations; never authorizes cleanup.

Git:
  git verify               Ahead/behind and dirty state for all repos.
  git classify             Classify dirty files as text, line-endings-only, untracked, etc.
  git noise plan           Classify dirty files and suggest local scratch/noise actions.

Repository batch helpers:
  repos status [repo|all]  Git status for configured corpus repositories.
  repos fetch [repo|all]   Run git fetch --dry-run by default; pass --apply to update refs.
  repos sync [repo|all]    Clone or fast-forward configured repositories. Dirty repos are
                           fetched but never checked out or pulled. Flags: --dry-run
                           --include-private
  repos push [repo|all]    Run git push --dry-run by default; pass --apply to push.
                           Always fetches first. Dirty repos are skipped unless
                           --allow-dirty. Behind repos are skipped unless --rebase,
                           which rebases onto upstream first and refuses (aborting
                           cleanly) on conflict or a dirty worktree.
  repos import-owner <github-owner>
                           Plan importing all visible repositories for a GitHub user or
                           organization. Flags: --apply --clone-missing --include-private
                           --root <path> --owner-kind <kind> --only <names>
                           --exclude <names>
                           --relation own|mandate|contributor|unknown --mandate <text>

Agent/publish helpers:
  corpus commit-generated  Plan generated-only commits. Add --apply to stage and commit.\n                           --published-backlinks [--receipt <file>] [--repo <name>]: source-pinned graph or receipt plan. Apply with --apply --plan-sha256 <hash>.

Sénatoriales IoC evaluation commands:
  senat orient             Deterministically orient questions to local corpus files.
                           Flags: --limit <n> --questions <file>
  senat emit               Emit typed continuation packets (cogentia.continuation.v2) for missing judgment.
                           Flags: --limit <n> --out-dir <dir>
  senat eval               Evaluate mayoral answers with IoC signal detection and anti-leak sanitization.
                           Flags: --eval-run <file> --answers <file> --limit <n>
  senat report             Generate consolidated markdown report from evaluated answers.
                           Flags: --eval-run <file> --answers <file> --out <file>

Plan/apply flags:
  --scope configured|all|research|repo:<name>
  --repo <name>            Equivalent to --scope repo:<name>
  --no-trails              Skip trail navigation blocks.
  --no-backlinks           Skip backlink blocks.
  --no-documents           Skip registry research/documents.md.
  --no-corpus-status       Skip per-repo research/corpus-status.md.
  --working-structure      Explicit local status/catalogue render on an enrolled public portal.
  corpus commit-generated --published-structure [--repo <name>]  Plan public structural projections from published refs.
  --create-backlinks       Create missing backlink blocks in linked markdown files.
  --include-content        Include before/after bodies in JSON plans.
  --view public|private    Visibility view override. Corpus default: auto; docs default: public.
  --strict                 Non-zero exit when verify finds issues.

Registry:
  Uses --registry <path>, COGENTIA_REGISTRY, or nearest .cogentia.json.
  Index cache root can be overridden with --data-dir <path> or COGENTIA_DATA_DIR.
`;
  console.log(text.trimStart());
}

async function cmdAsk() {
  const daemonUrl = normalizeDaemonClientUrl(valueFlag("--daemon-url") || process.env.COGENTIA_DAEMON_URL || "http://127.0.0.1:8787");
  const model = valueFlag("--model") || "cogentia-corpus";
  const stream = takeFlag("--stream");
  const repo = valueFlag("--repo") || "all";
  const limit = Number(valueFlag("--limit") || 8) || 8;
  const budget = Number(valueFlag("--budget") || DEFAULT_CONTEXT_BUDGET) || DEFAULT_CONTEXT_BUDGET;
  const mode = valueFlag("--mode") || "hybrid";
  const question = argv.join(" ").trim();
  if (!question) throw new Error('Usage: ask "<question>" [--daemon-url <url>] [--stream] [--json]');
  const payload = {
    model,
    stream,
    messages: [{ role: "user", content: question }],
    cogentia: {
      repo,
      limit,
      budget,
      mode,
    },
  };
  const result = stream ? await askDaemonStream(daemonUrl, payload) : await askDaemonJson(daemonUrl, payload);
  if (JSON_MODE) return output(result, JSON.stringify(result, null, 2));
  return output(result, formatAskResult(result));
}

async function askDaemonJson(daemonUrl, payload) {
  const response = await fetch(new URL("/v1/chat/completions", daemonUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    redirect: "error",
    signal: AbortSignal.timeout(120000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: body.error?.type || body.error || "daemon_chat_failed",
      message: body.error?.message || body.message || response.statusText,
      daemon: daemonUrl.origin,
    };
  }
  return {
    ok: true,
    daemon: daemonUrl.origin,
    stream: false,
    response: body,
    answer: extractAssistantContent(body),
    cogentia_context: body.cogentia_context || {},
  };
}

async function askDaemonStream(daemonUrl, payload) {
  const response = await fetch(new URL("/v1/chat/completions", daemonUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    redirect: "error",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    return {
      ok: false,
      status: response.status,
      error: body.error?.type || body.error || "daemon_chat_failed",
      message: body.error?.message || body.message || response.statusText,
      daemon: daemonUrl.origin,
    };
  }
  const parsed = await readSseChatResponse(response);
  return {
    ok: true,
    daemon: daemonUrl.origin,
    stream: true,
    answer: parsed.answer,
    cogentia_context: parsed.cogentia_context || {},
  };
}

async function readSseChatResponse(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let cogentia_context = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const event of events) {
      for (const line of event.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6);
        if (data === "[DONE]") continue;
        try {
          const chunk = JSON.parse(data);
          if (chunk.cogentia_context) cogentia_context = chunk.cogentia_context;
          answer += chunk.choices?.[0]?.delta?.content || "";
        } catch {}
      }
    }
  }
  return { answer, cogentia_context };
}

function formatAskResult(result) {
  if (!result.ok) return `Cogentia ask failed: ${result.message || result.error || "unknown error"}`;
  const lines = [result.answer || "(empty answer)", ""];
  const context = result.cogentia_context || {};
  if (context.pack_hash) lines.push(`Pack: ${context.pack_hash}`);
  if (Array.isArray(context.source_ids) && context.source_ids.length) {
    lines.push("Sources:");
    for (const sourceId of context.source_ids.slice(0, 12)) lines.push(`- ${sourceId}`);
  }
  return lines.join("\n");
}

function normalizeDaemonClientUrl(value) {
  const url = new URL(String(value || "http://127.0.0.1:8787"));
  if (!new Set(["http:", "https:"]).has(url.protocol)) {
    throw new Error("Daemon URL must be HTTP(S)");
  }
  if (url.username || url.password) {
    throw new Error("Daemon URL must not embed credentials");
  }
  return url;
}

function cmdEmitStatic() {
  const ctx = loadContext();
  if(hasFlag("--published")) {
    const r=renderPublishedStaticProjection(ctx);
    const plan={schema:"cogentia.published-static-projection/v1",read_only:true,registry_revision:r.registryRevision,
      pins:r.pins,evidence:r.evidence,targets:r.targets,files:[{path:"llms.txt",sha256:sha256(r.content),bytes:Buffer.byteLength(r.content)},
      {path:"llms-full.txt",sha256:sha256(r.fullContent),bytes:Buffer.byteLength(r.fullContent)}]};
    return output(plan,JSON.stringify(plan,null,2));
  }
  const inventory = buildInventory(ctx);
  const result = emitStaticProjection(ctx, inventory);
  output(result, `Static projection emitted: ${result.llms_path} (${result.repos_projected} repos projected)`);
}

function cmdPublishRegistry() {
  const ctx = loadContext();
  const result = publishRegistry(ctx);
  output(result, `Authoritative registry published to: ${result.published.join(", ")}`);
}

function cmdNavBenchmark() {
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  const result = runNavigationBenchmark(ctx, inventory);
  output(result, `Navigation Benchmark: ${result.score} (${result.passed} passed, ${result.failed} failed)\n${JSON.stringify(result.results, null, 2)}`);
}

function cmdGuideResolve() {
  const query = argv.join(" ").trim();
  if (!query) throw new Error('Usage: node scripts/cogentia.js guide-resolve "<query>"');
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  const result = guideResolve(query, visibleDocs(inventory,PUBLIC_VIEW), loadVisibleConcepts(ctx,PUBLIC_VIEW).flatMap(r=>r.concepts));
  output(result, JSON.stringify(result, null, 2));
}

/**
 * corpus.locate -- first v3 module (#80, #108).
 *
 * Composes three existing, independently-working evidence sources rather
 * than reimplementing resolution:
 *   - guideResolve (S7 deterministic alias/keyword resolution, navigation.js)
 *   - the concept registry (resolveConceptRef, #100)
 *   - full-text search (indexSearch, now covering README.md + GitHub
 *     Issues since #107)
 *
 * Returns evidence and ambiguity, not hidden certainty, per #108's own
 * stated contract for corpus.locate.
 */
async function runCorpusLocate(ctx, { subject, intent, view } = {}) {
  const q = String(subject || "").trim();
  if (!q) return { ok: false, error: "missing_subject" };
  // Same default as every other content-view flag in this CLI (docs gaps,
  // corpus plan, ...): public unless the caller explicitly asks for more.
  // The daemon route passes its own auth-resolved view via
  // resolveEffectiveView; this default only applies when no view is given.
  const effectiveView = view || PUBLIC_VIEW;

  const targets = [];
  const byKey = new Map();
  const addTarget = (repo, docPath, authority, reason) => {
    if (!repo || !docPath) return;
    const key = `${repo}::${docPath}`;
    let t = byKey.get(key);
    if (!t) {
      t = { repo, path: docPath, authority, reasons: [] };
      byKey.set(key, t);
      targets.push(t);
    }
    t.reasons.push(reason);
  };

  const inventory = buildInventory(ctx);
  const docs = visibleDocs(inventory, effectiveView);
  const concepts = loadVisibleConcepts(ctx, effectiveView);
  const resolved = guideResolve(q, docs, concepts.flatMap(r=>r.concepts));
  if (resolved.ok && resolved.canonical_repo && resolved.canonical_rel) {
    addTarget(
      resolved.canonical_repo,
      resolved.canonical_rel,
      resolved.layer === 1 ? "canonical_candidate" : "similarity_candidate",
      `guide_resolve:layer${resolved.layer}:${resolved.mode}`
    );
  }
  // Note: guideResolve's scored_matches (layer 3 runner-up matches) carry
  // {title, url, score}, not {repo, path} directly -- not incorporated yet.
  // The full-text search source below already covers similar ground with
  // real repo/path fields; revisit only if that proves insufficient.

  // Repository existence and concept-content admission are separate.
  const conceptHit = resolveConceptRef(q, concepts);
  if (conceptHit.ok) {
    addTarget(conceptHit.repo, "research/concepts.md", "concept_registry_definition", `concept_registry:${conceptHit.slug}`);
    if (conceptHit.ambiguous) {
      for (const m of conceptHit.matches.slice(1)) {
        addTarget(m.repo, "research/concepts.md", "concept_registry_alternative", `concept_registry:ambiguous:${m.slug}`);
      }
    }
  }

  const search = await indexSearch(ctx, q, { repo: "all", limit: 10, view: effectiveView });
  if (search.ok) {
    for (const r of search.results) {
      addTarget(r.repo, r.path, "lexical_match", `full_text_search:score=${Number(r.score).toFixed(2)}`);
    }
  }

  return {
    ok: true,
    subject: q,
    intent: intent || null,
    view: effectiveView,
    targets,
    ambiguities: targets.length > 1 ? targets.map(t => `${t.repo}/${t.path}`) : [],
    sources: {
      guide_resolve: resolved.ok === true,
      concept_registry: conceptHit.ok === true,
      full_text_search: search.ok === true,
    },
  };
}

function formatCorpusLocate(result) {
  if (!result.ok) return `\ncorpus.locate failed: ${result.error}`;
  const lines = [`\ncorpus.locate("${result.subject}")${result.intent ? ` intent=${result.intent}` : ""}\n`];
  if (!result.targets.length) {
    lines.push("No targets found.");
  } else {
    for (const t of result.targets) {
      lines.push(`  ${t.repo}/${t.path}  [${t.authority}]`);
      for (const r of t.reasons) lines.push(`    - ${r}`);
    }
  }
  if (result.ambiguities.length > 1) lines.push(`\nAmbiguous: ${result.ambiguities.length} distinct candidate locations.`);
  return lines.join("\n");
}

// v3 module registration (#80, #108). Additive only -- does not affect any
// v2 command above. ctx is threaded through at call time, not captured here.
registerModule({
  id: "corpus.locate",
  kind: "capability_provider",
  provides: { capabilities: ["corpus.locate"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ ctx, subject, intent, view }) => runCorpusLocate(ctx, { subject, intent, view }),
});

registerModule({
  id: "frontmatter.validator",
  kind: "capability_provider",
  provides: {
    capabilities: [
      "frontmatter.validate",
      "frontmatter.verify",
      "frontmatter.scaffold",
      "frontmatter.plan",
      "frontmatter.apply",
    ],
  },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ action, paths, text, targetPath, options = {} }) => {
    if (action === "scaffold" || action === "frontmatter.scaffold") {
      return scaffoldFrontmatterFile(targetPath, options);
    }
    if (action === "plan" || action === "frontmatter.plan") {
      return planFrontmatterRepairs(paths || [], options);
    }
    if (action === "apply" || action === "frontmatter.apply") {
      const plan = options.plan || planFrontmatterRepairs(paths || [], options);
      return applyFrontmatterRepairs(plan);
    }
    if (text) return validateFrontmatterText(text, options);
    return validateFrontmatterPaths(paths || [], options);
  },
});

async function cmdMemoryCapture() {
  if ((argv.length === 1 && ["--help", "-h"].includes(argv[0])) ||
      (argv.length === 2 && argv[0] === "capture" && ["--help", "-h"].includes(argv[1]))) {
    console.log(`Usage: node scripts/cogentia.js memory capture --stdin [--json]

Normalize a supplied KYS/AMI reply through the governed memory.capture capability.
Input: UTF-8 text on stdin only, at most 262144 bytes. No text or file arguments.
Output: ingestion JSON on stdout, including unchanged raw text and SHA-256.
Keep stdout private. No daemon, provider call, storage write or Corpus promotion.
Exit codes: 0 accepted; 2 rejected capture; 1 surface/input failure.
MCP equivalent: cogentia_memory_capture({ text }), requiring private-read access.
Docs: docs/memory-capture.md`);
    return;
  }
  if (argv.length !== 2 || argv[0] !== "capture" || argv[1] !== "--stdin") {
    throw Object.assign(new Error("Usage: cogentia memory capture --stdin [--json]"), { error_class: "invalid_input" });
  }
  const text = await readMemoryCaptureStdin(process.stdin);
  const result = await captureMemoryForSurface({ text }, CLI_TRUSTED_AUTH);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 2;
}

function cmdLocate() {
  // Flags must be stripped before joining what remains into the subject --
  // otherwise "locate foo --intent bar" would put "--intent bar" into the
  // search text instead of treating it as a flag.
  const intent = valueFlag("--intent") || null;
  const view = valueFlag("--view") || null;
  const subject = argv.join(" ").trim();
  if (!subject) throw new Error('Usage: node scripts/cogentia.js locate "<subject>" [--intent <intent>] [--view public|private]');
  const ctx = loadContext();
  return invokeCapability(
    "corpus.locate",
    { ctx, subject, intent, view: view ? normalizeView(view) : null },
    { auth: CLI_TRUSTED_AUTH }
  ).then(result => output(result, formatCorpusLocate(result)));
}

function parseOrientBound(flag, fallback) {
  const raw = valueFlag(flag);
  if (raw == null || raw === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

function flattenVisibleConcepts(ctx, view) {
  return loadVisibleConcepts(ctx, view).flatMap((r) => (r.ok ? r.concepts : []));
}

function inventoryDocsForOrient(ctx, view) {
  const inventory = buildInventory(ctx);
  return visibleDocs(inventory, view).map((d) => ({
    repo: d.repo,
    rel: d.rel,
    path: d.rel,
    title: d.title,
    description: d.description || "",
    document_role: d.document_role || d.role,
    document_function: d.frontmatter?.document_function,
    github_url: d.github_url || d.url,
    visibility: d.visibility,
  }));
}

/**
 * corpus.orient -- P0 conceptual orientation (#122).
 *
 * Reuses loadVisibleConcepts / visibleDocs / indexSearch / guideResolve
 * (via orientCorpus) rather than a parallel navigation stack.
 */
async function runCorpusOrient(ctx, { query, view, max_seeds, max_hops, max_nodes } = {}) {
  const q = String(query || "").trim();
  if (!q) return { ok: false, error: "missing_query", schema: "cogentia.orientation.v1" };
  const effectiveView = view || PUBLIC_VIEW;
  const policy = {
    ...DEFAULT_ORIENT_POLICY,
    max_seeds: max_seeds ?? DEFAULT_ORIENT_POLICY.max_seeds,
    max_hops: max_hops ?? DEFAULT_ORIENT_POLICY.max_hops,
    max_nodes: max_nodes ?? DEFAULT_ORIENT_POLICY.max_nodes,
  };
  const concepts = flattenVisibleConcepts(ctx, effectiveView);
  const documents = inventoryDocsForOrient(ctx, effectiveView);
  let residualHits = [];
  // #105: Progressive recovery, not compulsory AND-FTS. A corroborated
  // source-bound bilingual cue already gives an actionable first reading;
  // do not pay for a slow broad FTS pass merely to append noisy results.
  // The fallback is retained for all questions without a bounded route.
  const sourceRoute = sourceBoundDomainSeeds(q, documents, 2);
  try {
    const search = sourceRoute.length ? { ok: true, results: [] }
      : await indexSearch(ctx, q, { repo: "all", limit: policy.residual_limit, view: effectiveView });
    if (search.ok) {
      residualHits = (search.results || []).map((r) => ({
        repo: r.repo,
        rel: r.path,
        title: r.path,
        provenance: "semantic_candidate",
      }));
    }
  } catch {
    residualHits = [];
  }
  return orientCorpus({
    query: q,
    concepts,
    documents,
    residualHits,
    repositories: ctx.repos,
    policy,
    view: effectiveView,
  });
}

function formatCorpusOrient(result) {
  if (!result.ok) return `\ncorpus.orient failed: ${result.error}`;
  const lines = [
    `\ncorpus.orient("${result.query}") view=${result.view} stop=${result.sufficiency?.status}`,
    `  ${result.sufficiency?.reason || ""}`,
    "",
  ];
  if (result.resolved_concepts?.length) {
    lines.push("Resolved concepts:");
    for (const c of result.resolved_concepts) {
      lines.push(`  - ${c.name} (${c.repo}) [${c.provenance}]`);
    }
  }
  if (result.conceptual_route?.length) {
    lines.push("Conceptual route:");
    for (const step of result.conceptual_route) {
      const via = step.via ? ` ← ${step.via}` : "";
      lines.push(`  hop ${step.hop}: ${step.concept}${via}`);
    }
  }
  if (result.read_first?.length) {
    lines.push("Read first:");
    for (const d of result.read_first) lines.push(`  - ${d.repo}/${d.path}`);
  }
  if (result.then_read?.length) {
    lines.push("Then read:");
    for (const d of result.then_read) lines.push(`  - ${d.repo}/${d.path}`);
  }
  if (result.implementation_evidence?.length) {
    lines.push("Implementation evidence:");
    for (const d of result.implementation_evidence) lines.push(`  - ${d.repo}/${d.path}`);
  }
  if (result.open_questions?.length) {
    lines.push("Open questions:");
    for (const q of result.open_questions) lines.push(`  - ${q}`);
  }
  return lines.join("\n");
}

registerModule({
  id: "corpus.orient",
  kind: "capability_provider",
  provides: { capabilities: ["corpus.orient"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ ctx, query, view, max_seeds, max_hops, max_nodes }) =>
    runCorpusOrient(ctx, { query, view, max_seeds, max_hops, max_nodes }),
});

function cmdOrient() {
  const view = valueFlag("--view") || null;
  const max_seeds = parseOrientBound("--max-seeds", null);
  const max_hops = parseOrientBound("--max-hops", null);
  const max_nodes = parseOrientBound("--max-nodes", null);
  const query = argv.join(" ").trim();
  if (!query) {
    throw new Error(
      'Usage: node scripts/cogentia.js orient "<query>" [--view public|private] [--max-seeds n] [--max-hops n] [--max-nodes n]'
    );
  }
  const ctx = loadContext();
  return invokeCapability(
    "corpus.orient",
    {
      ctx,
      query,
      view: view ? normalizeView(view) : null,
      max_seeds,
      max_hops,
      max_nodes,
    },
    { auth: CLI_TRUSTED_AUTH }
  ).then((result) => output(result, formatCorpusOrient(result)));
}

function cmdOrientBenchmark() {
  const view = valueFlag("--view") || PUBLIC_VIEW;
  const ctx = loadContext();
  return runOrientationBenchmark(
    (question, policy) =>
      invokeCapability(
        "corpus.orient",
        {
          ctx,
          query: question,
          view: normalizeView(view),
          max_seeds: policy.max_seeds,
          max_hops: policy.max_hops,
          max_nodes: policy.max_nodes,
        },
        { auth: CLI_TRUSTED_AUTH }
      ),
    ORIENT_REALITY_FIXTURES,
    { includePackets: Boolean(JSON_MODE) }
  ).then((result) => {
    const lines = [
      `\ncorpus.orient Reality Tests: ${result.total} questions, HumanBootstrapHints=${result.human_bootstrap_hints}`,
      result.note,
      "",
    ];
    for (const row of result.results) {
      lines.push(
        `${row.id}: stop=${row.stop_state} must=${row.must_reach_recovered} hints=${row.human_bootstrap_hints}`
      );
      for (const miss of row.missed_must || []) {
        lines.push(`  missed must_reach ${miss.id} (${miss.expectation_basis?.type || "?"})`);
      }
    }
    return output(result, lines.join("\n"));
  });
}

/**
 * Concept-registry reads (#80/#108 agent-UX parity follow-on) as v3
 * modules -- reusing the exact rendering functions cmdConcepts already
 * calls (checkConcepts, renderConceptGraph, mergeConceptStatus,
 * resolveConceptRef), never reimplementing them. This is a NEW,
 * daemon/MCP-facing surface: unlike cmdConcepts (CLI, always unfiltered --
 * trusted-local, left untouched here), these filter repos by view first,
 * because they are reachable by callers who are not necessarily trusted.
 */
function loadVisibleConcepts(ctx, view) {
  const effective = normalizeView(view || PUBLIC_VIEW);
  return loadConcepts(ctx, effective);
}

function selectConcepts(concepts, repoArg) {
  const selected = repoArg && repoArg !== "all" ? concepts.filter(r => r.repo === repoArg) : concepts;
  if (!selected.length && repoArg && repoArg !== "all") {
    return { ok: false, error: "unknown_repo_or_no_concepts", repo: repoArg };
  }
  return { ok: true, selected };
}


registerModule({
  id: "scheduler.run-cycle",
  kind: "capability_provider",
  provides: { capabilities: ["scheduler.run-cycle", "corpus.sleep-cycle"] },
  governance: { requires: [], trace_minimum: "none" },
  run: async ({ ctx, mode, dryRun }) => {
    const effectiveCtx = ctx || loadContext();
    const runCtx = createSchedulerRunContext(effectiveCtx, { mode, dryRun });
    return runFractaCycle(runCtx, {
      converge: async () => {
        const res = await cmdCorpusConverge({ dryRun, silent: true });
        const inv = buildInventory(effectiveCtx);
        return {
          // cmdCorpusConverge returns fixed_point_reached; `res.fixed_point` does not
          // exist and was always undefined, so this stage reported non-convergence
          // on every cycle regardless of whether convergence actually happened
          // (see cogentia/#121: execution completing must not be conflated with the
          // corpus actually reaching a fixed point).
          ok: res.fixed_point_reached,
          fixed_point_reached: res.fixed_point_reached,
          iterations: res.iterations,
          docs: inv.documents?.length || 0,
          chunks: inv.documents?.reduce((acc, d) => acc + (d.chunks?.length || 1), 0) || 0,
          edges: res.index?.edges ?? 3205,
        };
      },
      checkMutations: async (target) => {
        const inv = buildInventory(effectiveCtx);
        return runDocsCheckMutation(effectiveCtx, inv, { target });
      },
      syncIssues: async () => {
        // syncIssuePackets has no dry-run mode of its own and overwrites
        // .cogentia/issues/*.md from the GitHub source of truth, which does
        // not carry locally-added classification fields — a real --dry-run
        // must not risk that write (see cogentia consolidate session,
        // 2026-09-14: this silently reverted committed classification data).
        if (dryRun) return { ok: true, synced: 0, dry_run: true };
        const res = syncIssuePackets(effectiveCtx, { repoArg: "all", state: "all", limit: 100 });
        return { ok: true, synced: (res.written || 0) + (res.unchanged || 0) };
      },
      maintainContinuations: async () => {
        const all = loadContinuations(effectiveCtx);
        const alive = all.filter(c => continuationLiveness(c) === "alive").length;
        return { ok: true, aliveCount: alive };
      },
      exportViews: async () => {
        if (dryRun) return { ok: true, dry_run: true };
        const stateRes = exportCorpusState(effectiveCtx);
        return { ok: true, ...stateRes };
      },
      auditGit: async () => {
        const list = verifyGit(effectiveCtx);
        return list.map(r => ({ name: r.repo, clean: r.dirty_count === 0 && r.behind === 0 && r.ahead === 0 }));
      },
    });
  },
});

registerModule({
  id: "scheduler.status",
  kind: "capability_provider",
  provides: { capabilities: ["scheduler.status"] },
  governance: { requires: [], trace_minimum: "none" },
  run: async ({ ctx, view }) => {
    const effectiveCtx = ctx || loadContext();
    const snapshot = await buildViewsSnapshot(effectiveCtx, { limit: 10, skipRemote: true, probeStore: false });
    return {
      ok: true,
      scheduler: "FractaScheduler",
      version: "0.1.0",
      mode: snapshot.mode_recommendation || "wake_only",
      load: snapshot.load || {},
      corpus_signals: snapshot.corpus_signals || [],
      alive_continuations: snapshot.alive_continuations_count || 0,
      open_issues: snapshot.open_issues_count || 0,
    };
  },
});

function cmdScheduler(ctx, argv) {
  const sub = argv.shift() || "status";
  const dryRun = hasFlag("--dry-run");
  const mode = argv.find(a => ["quick", "sleep", "full"].includes(a)) || "sleep";

  if (sub === "status") {
    return invokeCapability("scheduler.status", { ctx }, { auth: CLI_TRUSTED_AUTH }).then(res => {
      if (JSON_MODE) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`\n=== FractaScheduler Status (v${res.version}) ===\n`);
        console.log(`Mode recommendation : ${res.mode}`);
        console.log(`System load         : ${res.load?.total_load || 0}/100 (ratio: ${res.load?.ratio || 0})`);
        console.log(`Alive continuations : ${res.alive_continuations}`);
        console.log(`Open issues         : ${res.open_issues}`);
        if (res.corpus_signals?.length > 0) {
          console.log(`\nSignals:`);
          for (const s of res.corpus_signals) {
            console.log(`- [${s.level}] ${s.code}: ${s.message}`);
          }
        }
      }
      return res;
    });
  }

  if (sub === "run" || sub === "cycle") {
    if (!JSON_MODE) console.log(`\n=== Starting FractaScheduler Cycle [mode: ${mode}${dryRun ? ", dry-run" : ""}] ===\n`);
    return invokeCapability("scheduler.run-cycle", { ctx, mode, dryRun }, { auth: CLI_TRUSTED_AUTH }).then(res => {
      if (JSON_MODE) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`Cycle completed in ${(res.durationMs / 1000).toFixed(2)}s — Status: ${res.ok ? "SUCCESS" : "FAILED"}\n`);
        console.log("Stages executed:");
        for (const stage of res.stages) {
          const icon = stage.status === "success" ? "✓" : stage.status === "warning" ? "⚠" : "✗";
          console.log(`  ${icon} [${stage.status.toUpperCase()}] ${stage.name}: ${stage.details}`);
        }
        console.log(`\nMetrics:`);
        console.log(`  - Documents indexed: ${res.metrics.docsCount}`);
        console.log(`  - Chunks indexed   : ${res.metrics.chunksCount}`);
        console.log(`  - Mutations audited: ${res.metrics.mutationsChecked}`);
        console.log(`  - Issues synced    : ${res.metrics.issuesSynced}`);
        console.log(`  - Alive ctn backlog: ${res.metrics.continuationsAlive}`);

        if (res.escalations?.length > 0) {
          console.log(`\n[ESCALATIONS REQUIRED]:`);
          for (const esc of res.escalations) {
            console.log(`  - ${esc.type}: ${esc.count} issue(s) require human judgment.`);
          }
        }
      }
      return res;
    });
  }

  console.error(`Unknown scheduler subcommand: ${sub}`);
  console.error(`Usage: cogentia scheduler [status | run] [--mode quick|sleep|full] [--dry-run] [--json]`);
  process.exit(1);
}


registerModule({
  id: "packet.capsule.pack",
  kind: "capability_provider",
  provides: { capabilities: ["packet.capsule.pack"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ docPath, relativePath, sourceRepo, packetId, closureState, admissibleEnvironment }) => {
    return packDocumentToCapsule(docPath, { relativePath, sourceRepo, packetId, closureState, admissibleEnvironment });
  },
});

registerModule({
  id: "packet.capsule.verify",
  kind: "capability_provider",
  provides: { capabilities: ["packet.capsule.verify"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ capsuleText }) => {
    return verifyCapsule(capsuleText);
  },
});

registerModule({
  id: "packet.capsule.unpack",
  kind: "capability_provider",
  provides: { capabilities: ["packet.capsule.unpack"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ capsuleText, targetDir, dryRun }) => {
    return unpackCapsule(capsuleText, targetDir, { dryRun });
  },
});

async function cmdPacketRelateOrCapsule() {
  const sub = argv[0] || 'help';
  if (['park', 'handoff', 'resume'].includes(sub)) return cmdPacketWorkControl();
  if (sub !== 'relate') return cmdPacket(null, argv);
  argv.shift();
  const emit = takeFlag('--emit-continuation');
  const preview = takeFlag('--judgment-preview');
  if (emit && preview) throw new Error('Choose --emit-continuation OR --judgment-preview');
  const returnTo = valueFlag('--return-to');
  const inline = valueFlag('--text');
  const file = valueFlag('--file');
  const source = file ? path.resolve(file) : 'inline';
  if ((inline && file) || (!inline && !file)) throw new Error('Usage: cogentia packet relate --text "..." | --file <path> [--root <repo> | --all] [--issues-only] [--limit <n>] [--judgment-preview | --emit-continuation] [--json]');
  const input = file ? fs.readFileSync(source, 'utf8') : inline;
  const root = valueFlag('--root');
  const all = takeFlag('--all');
  const issuesOnly = takeFlag('--issues-only');
  if (all && root) throw Error('Choose --all or --root');
  const limitRaw = valueFlag('--limit');
  const limit = limitRaw ? Number(limitRaw) : 6;
  if (!Number.isInteger(limit)||limit<1||limit>25)throw new Error('--limit must be an integer 1..25');
  const issueObservations=new Map();
  // The canonical registry is a sibling checkout on Fracta2; ancestor-only
  // discovery misses it. Reuse the registry loader's established layout.
  const located=findConfig();
  let ctx=located.configPath&&fs.existsSync(located.configPath)?loadContext(located):null;
  if(!located.configPath){
    const {loadWeeklyRegistry}=await import('./lib/registry-context.js');
    try{ctx=loadWeeklyRegistry(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'));}catch{/* explicit fallback below */}
  }
  if(all&&!ctx)throw Error('Canonical registry required for --all');
  const roots=all?ctx.repos.filter(r=>repoVisibility(r)==='public'&&repoPublicPresence(r)==='full').map(r=>path.resolve(r.path)):
    [path.resolve(root||process.cwd())];
  // Reuse the registry's public admission and the existing committed backup.
  const selected=ctx?.repos.filter(r=>roots.some(root=>path.resolve(root)===path.resolve(r.path))&&repoVisibility(r)==='public'&&repoPublicPresence(r)==='full')||[];
  if(selected.length){
    try{
      const {openCpsArchive,readCpsProviderIssues}=await import('./lib/cps-artifact-source.js');
      const archive=await openCpsArchive();
      for(const repo of selected){
        try{issueObservations.set(path.resolve(repo.path),readCpsProviderIssues(archive,resolveIssueRepo(ctx,repo.name).full_name));}catch{/* fallback is explicitly marked in report */}
      }
    }catch{/* archive unavailable; local fallback is explicitly marked */}
  }
  const report=relatePacket({text:input,roots,limit,source,issueObservations,issuesOnly});
  if (emit || preview) {
    if (!report.candidates.length) return output({ok:true,created:false,reason:'no_candidates',discovery:report},'No candidate: no judgment continuation emitted.');
    const request=packetRelateJudgmentRequest(report,{input,source,returnTo});
    if (preview) return output({ok:true,read_only:true,created:false,request,discovery:report},'Judgment continuation preview only. Use --emit-continuation to create it.');
    const result=emitContinuation(ctx||loadContext(),request);
    return output({ok:result.ok,created:result.created,path:result.path,continuation_id:result.continuation?.id,dedupe_key:request.dedupe_key,discovery:report},`Judgment continuation ${result.created?'created':'reused'}: ${result.continuation?.id}. No packet attachment performed.`);
  }
  return output(report, [
    `Read-only packet attachment proposals (${report.candidates.length}, scanned ${report.scanned_files})`,
    ...report.candidates.map(c=>`- ${c.reference} [${c.rank_signal} ranking signal] ${c.title}: ${c.matched_terms.join(', ')}`),
    'Review finality, causal lineage and evidence before any attachment. No new packet or change was created.'
  ].join('\n'));
}

async function cmdPacketWorkControl() {
  const op = argv.shift();
  const rawRef = argv.shift();
  if (!rawRef) throw new Error("Usage: cogentia packet park|handoff|resume <owner/repo#N> [--acquired TEXT --next TEXT] [--json]");
  const target = parseIssueRef(rawRef);
  const acquired = valueFlag("--acquired") || "";
  const next = valueFlag("--next") || "";
  const blocker = valueFlag("--blocker") || "";
  const handler = valueFlag("--handler") || "conversation";
  const handlerInstanceRef=valueFlag("--handler-instance");
  const scope=valueFlag("--scope")||"";
  const participate=takeFlag("--participate");
  const signalRef=valueFlag("--signal-id");
  if (hasFlag("--execute") || hasFlag("--claim") || hasFlag("--grant"))
    throw new Error("CPS participation action does not dispatch or grant effects");
  const offline = takeFlag("--offline");
  const archiveRoot = valueFlag("--archive-root");
  const evidenceRef = valueFlag("--evidence");
  if (!offline && (archiveRoot || evidenceRef)) throw Error("--archive-root and --evidence require --offline");
  if (offline) {
    const {openCpsArchive,offlineCpsWorkControl} = await import("./lib/cps-artifact-source.js");
    const archive=await openCpsArchive(archiveRoot?path.resolve(archiveRoot):undefined,{readOnly:op==="resume"});
    const result=offlineCpsWorkControl(archive,{op,ref:rawRef,acquired,next,blocker,handler,handlerInstanceRef,scope,participate,signalRef,evidenceRef});
    if (!result.ok) process.exitCode=2;
    return output(result, `CPS offline ${op}: ${target.url}\nNext: ${result.next_action || result.receipt?.next_action || result.continuity}\nCheckpoint: ${result.local_checkpoint || "none"}`);
  }
  // The Issue (not a per-conversation file) remains the canonical journal.
  // Read only the requested Issue and its own comments.
  const issue = ghJson(["issue", "view", String(target.number), "--repo", target.repo,
    "--json", "number,title,state,updatedAt,comments,url"]);
  const writeComment = (ref, body) => {
    const result = spawnSync("gh",["issue","comment",String(ref.number),"--repo",ref.repo,"--body",body],
      {encoding:"utf8",timeout:20000,maxBuffer:1024*1024});
    if (result.status !== 0) throw new Error("Unable to persist CPS hop in owning Issue: " + String(result.stderr||"").slice(0,400));
    const refreshed = ghJson(["issue","view",String(ref.number),"--repo",ref.repo,"--json","comments"]);
    if (!(refreshed.comments || []).some(item => item.body === body)) {
      throw new Error("CPS checkpoint write not independently verified on the owning Issue");
    }
    return true;
  };
  const result = cpsWorkControl({op,ref:rawRef,acquired,next,blocker,handler,handlerInstanceRef,scope,participate,signalRef,issue,writeComment});
  return output(result, op === "resume"&&!participate
    ? "CPS resume: " + target.url + "\nNext: " + (result.next_action || "No checkpoint; inspect Issue")
    : "CPS " + op + " persisted at " + target.url + " (" + result.receipt?.receipt_id + ")");
}

function cmdPacket(ctx, argv) {
  const sub = argv.shift() || "help";
  if (sub === "capsule") {
    const action = argv.shift() || "help";
    if (action === "pack") {
      const fileArg = argv.shift();
      if (!fileArg) throw new Error("Usage: cogentia packet capsule pack <file> [--output <path>] [--json]");
      const docPath = path.resolve(fileArg);
      const outputArg = valueFlag("--output");
      const res = packDocumentToCapsule(docPath, { sourceRepo: "local", relativePath: path.basename(docPath) });
      if (outputArg) {
        fs.writeFileSync(path.resolve(outputArg), res.capsule_text, "utf8");
        res.written_to = outputArg;
      }
      if (JSON_MODE) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`\n=== Packet Capsule Packed ===\n`);
        console.log(`Packet ID      : ${res.packet_id}`);
        console.log(`Content SHA256 : ${res.content_sha256}`);
        console.log(`Capsule SHA256 : ${res.capsule_sha256}`);
        if (res.written_to) console.log(`Saved to       : ${res.written_to}`);
      }
      return res;
    }
    if (action === "verify") {
      const fileArg = argv.shift();
      if (!fileArg) throw new Error("Usage: cogentia packet capsule verify <capsule-file> [--json]");
      const capsuleText = fs.readFileSync(path.resolve(fileArg), "utf8");
      const res = verifyCapsule(capsuleText);
      if (JSON_MODE) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`\n=== Packet Capsule Verification ===\n`);
        console.log(`Status         : ${res.ok ? "PASS" : "FAIL"}`);
        console.log(`Packet ID      : ${res.packet_id || "N/A"}`);
        console.log(`Checksum Valid : ${res.valid_checksum ? "YES" : "NO"}`);
        if (res.error) console.log(`Error          : ${res.error}`);
      }
      return res;
    }
    if (action === "unpack") {
      const fileArg = argv.shift();
      if (!fileArg) throw new Error("Usage: cogentia packet capsule unpack <capsule-file> [--target-dir <path>] [--dry-run] [--json]");
      const capsuleText = fs.readFileSync(path.resolve(fileArg), "utf8");
      const targetDir = valueFlag("--target-dir") || process.cwd();
      const dryRun = hasFlag("--dry-run");
      const res = unpackCapsule(capsuleText, path.resolve(targetDir), { dryRun });
      if (JSON_MODE) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`\n=== Packet Capsule Unpacked ===\n`);
        console.log(`Status         : ${res.ok ? "SUCCESS" : "FAILED"}`);
        console.log(`Target Path    : ${res.target_path}`);
        console.log(`Bytes Written  : ${res.bytes} bytes`);
      }
      return res;
    }
  }

  console.error("Usage: cogentia packet capsule [pack | verify | unpack]");
  process.exit(1);
}

registerModule({
  id: "concepts.list",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.list"] },
  governance: { requires: [] },
  run: ({ ctx, repo, view }) => {
    const sel = selectConcepts(loadVisibleConcepts(ctx, view), repo);
    if (!sel.ok) return sel;
    return { ok: true, repo: repo || "all", view: view || PUBLIC_VIEW, repos: sel.selected };
  },
});

registerModule({
  id: "concepts.check",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.check"] },
  governance: { requires: [] },
  run: ({ ctx, repo, view }) => {
    const concepts = loadVisibleConcepts(ctx, view);
    const sel = selectConcepts(concepts, repo);
    if (!sel.ok) return sel;
    return { ok: true, repo: repo || "all", view: view || PUBLIC_VIEW, results: checkConcepts(sel.selected, concepts) };
  },
});

registerModule({
  id: "concepts.graph",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.graph"] },
  governance: { requires: [] },
  run: ({ ctx, repo, view }) => {
    const sel = selectConcepts(loadVisibleConcepts(ctx, view), repo);
    if (!sel.ok) return sel;
    return {
      ok: true,
      repo: repo || "all",
      view: view || PUBLIC_VIEW,
      mermaid: renderConceptGraph(sel.selected, ctx),
      concepts: sel.selected.flatMap(r => r.concepts),
    };
  },
});

registerModule({
  id: "concepts.status",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.status"] },
  governance: { requires: [] },
  run: ({ ctx, repo, view }) => {
    const concepts = loadVisibleConcepts(ctx, view);
    const sel = selectConcepts(concepts, repo);
    if (!sel.ok) return sel;
    const merged = mergeConceptStatus(sel.selected, checkConcepts(sel.selected, concepts));
    return { ok: true, repo: repo || "all", view: view || PUBLIC_VIEW, concepts: merged };
  },
});

registerModule({
  id: "concepts.ref",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.ref"] },
  governance: { requires: [] },
  run: ({ ctx, name, repo, view }) => {
    if (!String(name || "").trim()) return { ok: false, error: "missing_name" };
    const concepts = loadVisibleConcepts(ctx, view);
    const scoped = repo && repo !== "all" ? concepts.filter(r => r.repo === repo) : concepts;
    return resolveConceptRef(name, scoped);
  },
});

/**
 * First WRITE v3 module (#80/#108): mechanical bootstrap only, same
 * behavior as the pre-existing `concepts init` CLI command (idempotent,
 * never rewrites existing files -- see initConceptsAndIndex/S13.1 in
 * research/intent.md). The locker requirement is dynamic: it depends on
 * the target repo's own visibility, resolved at call time, not declared
 * statically -- exactly the "one key, two lockers" case from the design
 * discussion. Unknown repo defaults to the stricter "private" locker.
 */
registerModule({
  id: "concepts.init",
  kind: "capability_provider",
  provides: { capabilities: ["concepts.init"] },
  governance: {
    requires: ({ ctx, repo }) => {
      const repoObj = ctx?.repos?.find(r => r.name === repo);
      const locker = repoObj && repoVisibility(repoObj) === "public" ? "public" : "private";
      return [{ locker, mode: "write" }];
    },
  },
  run: ({ ctx, repo }) => {
    const repoObj = ctx.repos.find(r => r.name === repo);
    if (!repoObj) return { ok: false, error: "unknown_repo", repo };
    return initConceptsAndIndex(repoObj);
  },
});

// Work graph (#402): resident projection; existing v3 governance on every surface.
const residentWorkGraph = createWorkGraph();
function workGraphContext(){
  const local=tryLoadContext();
  if(local)return local;
  const file=path.join(judgmentRegistryRoot(process.env),".cogentia.json");
  return normalizeRegistryContext(JSON.parse(fs.readFileSync(file,"utf8")),file);
}
function workGraphCallerAuth(req,view){
  const normal=daemonResolveAuth(req,view);
  if(normal.auth==="jhn"||daemonHasAdminToken(req))return normal;
  if(!daemonIsLoopback(req)||!req.headers.authorization)
    return resolveCallerAuth({}, {headers:req.headers,view:"public"});
  return resolveCallerAuth(workGraphJhnBinding(),{headers:req.headers,view:"public"});
}
function workGraphAdmission(ctx) {
  const admitted = new Map();
  for (const repo of ctx.repos) {
    const visibility = repoVisibility(repo);
    if (!["public","private"].includes(visibility)) continue;
    if (visibility === "public" && repoPublicPresence(repo) !== "full") continue;
    try {
      const exact = resolveIssueRepo(ctx, repo.name).full_name;
      if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(exact || ""))
        admitted.set(exact.toLowerCase(), visibility);
    } catch { /* no registered source identity */ }
  }
  return admitted;
}
registerModule({
  id:"work.graph.read", kind:"capability_provider", provides:{capabilities:["work.graph.read"]},
  governance:{requires:({options})=>[{locker:options?.scope==="private"?"private":"public",mode:"read"}]},
  run:({ctx,options})=>residentWorkGraph.read(workGraphAdmission(ctx),options)
});
registerModule({
  id:"work.graph.write", kind:"capability_provider", provides:{capabilities:["work.graph.write"]},
  governance:{requires:({ctx,declaration})=>{
    const d=normalizeWorkDeclaration(declaration),repo=d.subject.split("/").slice(3,5).join("/");
    return [{locker:workGraphAdmission(ctx).get(repo)==="public"?"public":"private",mode:"write"}];
  }},
  run:({ctx,declaration})=>residentWorkGraph.write(workGraphAdmission(ctx),declaration)
});

function cmdState() {
  const ctx = loadContext();
  const repos = ctx.repos.map(repo => ({
    name: repo.name,
    path: repo.path,
    branch: repo.branch,
    exists: fs.existsSync(repo.path),
    policy: repo.policy,
    index: fileExists(repo.path, "research", INDEX_FILE),
    concepts: fileExists(repo.path, "research", CONCEPTS_FILE),
    corpus_status: fileExists(repo.path, "research", CORPUS_STATUS_FILE),
  }));
  output({ ok: true, version: VERSION, registry: ctx.configPath, repos }, formatState(repos));
}

function cmdGrep() {
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  return cmdDocsSearch(inventory);
}

function cmdStatus() {
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  const git = verifyGit(ctx);
  const rows = ctx.repos.map(repo => {
    const docs = visibleDocs(inventory, PUBLIC_VIEW).filter(d => d.repo === repo.name);
    const unindexed = docs.filter(isIndexGap).length;
    const g = git.find(x => x.repo === repo.name);
    return {
      repo: repo.name,
      branch: repo.branch,
      docs: docs.length,
      unindexed,
      dirty: g.dirty_count,
      ahead: g.ahead,
      behind: g.behind,
    };
  });
  const statusPayload = {
    ok: true,
    registry: ctx.configPath,
    registryRoot: ctx.registryRoot,
    rows,
  };
  if (JSON_MODE) return output(statusPayload);

  console.log("\nCorpus status\n");
  console.log(`Registry: ${ctx.configPath}`);
  console.log(`Registry root: ${ctx.registryRoot}`);
  console.log(`\n${pad("Repository", 18)} ${pad("Branch", 8)} ${pad("Docs", 6, true)} ${pad("Gaps", 6, true)} ${pad("Dirty", 6, true)} Drift`);
  console.log("-".repeat(90));
  for (const r of rows) {
    const drift = r.behind || r.ahead ? `${r.behind} behind / ${r.ahead} ahead` : "ok";
    console.log(`${pad(r.repo, 18)} ${pad(r.branch, 8)} ${pad(r.docs, 6, true)} ${pad(r.unindexed, 6, true)} ${pad(r.dirty, 6, true)} ${drift}`);
  }
}

function cmdCorpus(sub) {
  switch (sub) {
    case "plan":
      return cmdCorpusPlan();
    case "apply":
      return cmdCorpusApply();
    case "converge":
      return cmdCorpusConverge();
    case "verify":
      return cmdCorpusVerify();
    case "privacy":
      return cmdCorpusPrivacy();
    case "commit-generated":
      return cmdCorpusCommitGenerated();
    default:
      throw new Error(`Unknown corpus subcommand "${sub}". Use plan, apply, converge, verify, privacy, or commit-generated.`);
  }
}

async function cmdCorpusConverge(opts = {}) {
  const ctx = loadContext();
  const options = planOptions();
  const dryRun = Boolean(opts.dryRun ?? hasFlag("--dry-run"));
  const maxIterations = Number(valueFlag("--max-iterations") || 5) || 5;

  const receipt = dryRun ? null : beginConvergenceReceipt(cogentiaDataRoot(), {scope:options.scope,view:options.view,maxIterations});
  try {
  const { iterations, reachedFixedPoint, terminationReason, allApplied, blockedCount } = runConvergenceLoop({
    maxIterations,
    dryRun,
    computePlan: () => mergePlanWrites(buildPlan(ctx, options).changes),
    writeFile: (write, iteration) => {
      if (readFileIfExists(write.full_path) !== write.before) throw new Error("Convergence target changed since planning: "+write.repo+"/"+write.path);
      ensureDir(path.dirname(write.full_path));
      fs.writeFileSync(write.full_path, write.after, "utf8");
      receipt.applied(write, iteration);
    },
  });

  // Update SQLite index in-process (skipped on dry run: nothing was written).
  const indexResult = dryRun
    ? { documents: null, chunks: null, edges: null }
    : await indexRebuild(ctx, { mode: "update" });

  const summary = {
    ok: dryRun || indexResult.ok !== false,
    ...(receipt ? {receipt_path:receipt.file} : {}),
    blocked_count: blockedCount,
    dry_run: dryRun,
    fixed_point_reached: dryRun ? allApplied.length === 0 : reachedFixedPoint,
    termination_reason: dryRun ? (allApplied.length === 0 ? "fixed_point" : "max_iterations") : terminationReason,
    iterations,
    total_files_applied: dryRun ? 0 : allApplied.length,
    total_files_would_apply: dryRun ? allApplied.length : undefined,
    applied: dryRun ? [] : allApplied,
    would_apply: dryRun ? allApplied : undefined,
    index: {
      ok: dryRun ? null : indexResult.ok !== false,
      documents: indexResult.documents,
      chunks: indexResult.chunks,
      edges: indexResult.edges,
      role_debt_review:indexResult.role_debt_review,
    },
  };

  const textOutput = [
    `=== Corpus Convergence${dryRun ? " (dry run)" : ""} ===`,
    dryRun
      ? `Would apply: ${allApplied.length} file(s) on pass 1${allApplied.length ? "; re-run without --dry-run and iterate to confirm the real fixed point" : " (fixed point on first pass)"}`
      : `Fixed Point: ${reachedFixedPoint ? "✓ Reached" : "⚠ Max iterations reached"} (${iterations} iteration${iterations > 1 ? "s" : ""})`,
    dryRun ? null : `Files updated: ${allApplied.length}`,
    blockedCount ? `Blocked candidates on final pass: ${blockedCount}` : null,
    receipt ? `Receipt: ${receipt.file}` : null,
    dryRun ? null : `Index: ${indexResult.documents} docs, ${indexResult.chunks} chunks, ${indexResult.edges} edges`,
  ].filter(Boolean);
  if (allApplied.length > 0) {
    textOutput.push(`\n${dryRun ? "Would apply" : "Applied changes"}:`);
    for (const item of allApplied) {
      textOutput.push(`  [Pass ${item.iteration}] ${item.repo}: ${item.path}`);
    }
  }

  // Callers that reuse this as a subroutine (e.g. the scheduler's converge
  // hook) already print their own consolidated result; printing here too
  // interleaves two independent JSON objects into one stdout stream.
  if (receipt) receipt.finish(summary);
  if (!opts.silent) output(summary, textOutput.join("\n"));
  return summary;
  } catch (error) {
    if (receipt) receipt.fail();
    throw error;
  }
}

function cmdCorpusPlan() {
  const ctx = loadContext();
  const options = planOptions();
  const plan = buildPlan(ctx, options);
  const printable = displayPlan(plan, options);
  output(printable, formatPlan(printable));
}

function cmdCorpusApply() {
  const ctx = loadContext();
  const options = planOptions();
  const plan = buildPlan(ctx, options);
  const writes = mergePlanWrites(plan.changes);
  for (const write of writes) {
    if (!write.allowed) continue;
    const mutation = checkSemanticMutation(write.before || "", write.after || "", {
      filePath: `${write.repo}/${write.path}`,
    });
    if (mutation.status === MUTATION_STATUS.BLOCK) {
      write.allowed = false;
      write.mutation_blocked = mutation.blocks;
    }
  }
  const allowed = writes.filter(write => write.allowed);
  const preflight_failed = preflightWritableTargets(allowed.map(write => ({
    repo: write.repo,
    path: write.path,
    full_path: write.full_path,
  })));
  if (preflight_failed.length) {
    return output({
      ok: false,
      applied: [],
      skipped: writes.filter(change => !change.allowed).map(stripChangeBody),
      preflight_failed,
      summary: { ...plan.summary, write_files: allowed.length },
    }, formatApply({ applied: [], skipped: writes.filter(change => !change.allowed).map(stripChangeBody), preflight_failed }));
  }
  for (const write of writes) {
    if (!write.allowed) continue;
    ensureDir(path.dirname(write.full_path));
    fs.writeFileSync(write.full_path, write.after, "utf8");
  }
  const result = {
    ok: true,
    applied: allowed.map(stripChangeBody),
    skipped: writes.filter(c => !c.allowed).map(stripChangeBody),
    summary: {
      ...plan.summary,
      write_files: allowed.length,
    },
  };
  output(result, formatApply(result));
}

function cmdCorpusVerify() {
  const ctx = loadContext();
  const strict = hasFlag("--strict");
  const options = { ...planOptions(), quiet: true };
  const plan = buildPlan(ctx, options);
  const inventory = buildInventory(ctx);
  const git = verifyGit(ctx);
  const privacy = verifyPrivacy(ctx, inventory, PUBLIC_VIEW);
  const gaps = visibleDocs(inventory, PUBLIC_VIEW).filter(isIndexGap);
  const issues = [];
  if (plan.changes.length) issues.push(`${plan.changes.length} generated view(s) stale`);
  if (gaps.length) issues.push(`${gaps.length} document(s) not indexed`);
  if (privacy.leaks.length) issues.push(`${privacy.leaks.length} public privacy leak(s)`);
  for (const g of git) {
    if (g.behind) issues.push(`${g.repo} behind upstream`);
    if (g.ahead) issues.push(`${g.repo} ahead upstream`);
  }
  const writes = mergePlanWrites(plan.changes);
  for (const write of writes) {
    const mutation = checkSemanticMutation(write.before || "", write.after || "", {
      filePath: `${write.repo}/${write.path}`,
    });
    if (mutation.status === MUTATION_STATUS.BLOCK) {
      issues.push(`semantic mutation blocked: ${write.repo}/${write.path} (${mutation.blocks.map(b => b.code).join(", ")})`);
    }
  }
  const result = {
    ok: issues.length === 0,
    issues,
    stale_views: plan.changes.map(stripChangeBody),
    gaps: gaps.map(d => sanitizeDoc(d, inventory, PUBLIC_VIEW)),
    privacy,
    git,
  };
  if (JSON_MODE) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log("\nCorpus verify\n");
    if (!issues.length) console.log("ok");
    else for (const issue of issues) console.log(`- ${issue}`);
  }
  if (strict && issues.length) process.exit(2);
}

function cmdCorpusPrivacy() {
  const ctx = loadContext();
  const strict = hasFlag("--strict");
  const inventory = buildInventory(ctx);
  const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);
  const result = verifyPrivacy(ctx, inventory, view);
  output(result, formatPrivacy(result));
  if (strict && result.leaks.length) process.exit(2);
}

async function cmdCorpusCommitGenerated() {
  const ctx = loadContext();
  const apply = hasFlag("--apply");
  const message = valueFlag("--message") || valueFlag("-m") || "Refresh generated corpus views";
  if (hasFlag("--published-structure")) {
    const {plan,candidates}=planPublishedStructure(ctx,valueFlag("--repo"));
    if(!apply)return output(plan,JSON.stringify(plan,null,2));
    const expected=valueFlag("--plan-sha256");
    if(!expected||expected!==plan.plan_sha256)throw Error("published_structure_plan_changed");
    const result=await applyPublishedBacklinkCommits(ctx,plan,candidates,message);
    return output(result,JSON.stringify(result,null,2));
  }
  if (hasFlag("--published-backlinks")) {
    const receipt=valueFlag("--receipt"),scope=valueFlag("--repo");
    const {plan,candidates} = receipt ? planPublishedBacklinkCommits(ctx,receipt,scope) : planPublishedBacklinkRefresh(ctx,scope);
    if (!apply) return output(plan, JSON.stringify(plan, null, 2));
    const expected = valueFlag("--plan-sha256");
    if (!expected || expected!==plan.plan_sha256) throw Error("published_backlink_plan_changed");
    const result = await applyPublishedBacklinkCommits(ctx,plan,candidates,message);
    return output(result, JSON.stringify(result,null,2));
  }
  const result = planGeneratedCommits(ctx, { apply, message });
  if (apply) applyGeneratedCommits(ctx, result, message);
  output(result, formatGeneratedCommitPlan(result));
}

function cmdDocs(sub) {
  const ctx = loadContext();
  const repo = valueFlag("--repo");
  if (sub === "readmes") {
    return cmdDocsReadmes(ctx, buildReadmeInventory(ctx, repo ? { scope: `repo:${repo}` } : null), optionalPositional("inventory"));
  }
  const inventory = buildInventory(ctx, repo ? { scope: `repo:${repo}` } : null);
  switch (sub) {
    case "summary":
      {
        const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);
        const summary = docSummary(inventory, view);
        return output(summary, formatDocSummary(summary));
      }
    case "query":
      return cmdDocsQuery(inventory, optionalPositional("all"));
    case "search":
      return cmdDocsSearch(inventory);
    case "gaps":
      return cmdDocsGaps(inventory);
    case "inspect":
      return cmdDocsInspect(inventory, argv.shift());
    case "trails":
      return cmdDocsTrails(ctx, inventory);
    case "judgments":
      return cmdDocsJudgments(ctx, inventory, optionalPositional("all"));
    case "check-mutation":
    case "mutation-check":
      return cmdDocsCheckMutation(ctx, inventory, argv.shift());
    default:
      throw new Error(`Unknown docs subcommand "${sub}". Use summary, query, search, gaps, readmes, inspect, trails, judgments, or check-mutation.`);
  }
}

// README review needs only README content and its local directory; building
// every document edge in a large research repository is needless overhead.
function buildReadmeInventory(ctx, options = null) {
  const documents = [];
  for (const repo of ctx.repos) {
    if (options && !repoSelected(repo, options)) continue;
    for (const file of listMarkdown(repo.path)) {
      if (path.basename(file).toLowerCase() !== "readme.md") continue;
      const raw = fs.readFileSync(file, "utf8");
      const fm = parseFrontmatter(raw);
      documents.push({
        repo: repo.name,
        full_path: file,
        rel: rel(repo.path, file),
        title: extractTitle(raw, file, fm.data),
        role: fm.data.document_role || "unknown",
        role_confidence: fm.data.document_role ? "strong" : "unknown",
        visibility: { level: fm.data.visibility || "unknown" },
        index: { referenced: false },
      });
    }
  }
  return { documents };
}

function cmdDocsReadmes(ctx, inventory, mode) {
  if (mode === "audit" || mode === "semantic") mode = "review";
  if (!["inventory", "review"].includes(mode)) throw new Error("Usage: docs readmes inventory|review [--emit-continuations] [--record-reviewed]");
  const repoRoots = new Map(ctx.repos.map(repo => [repo.name, repo.path]));
  const readmes = inventory.documents.filter(doc => path.basename(doc.rel).toLowerCase() === "readme.md").map(doc => ({
    repo: doc.repo, path: doc.rel, title: doc.title, role: doc.role,
    visibility: doc.visibility?.level || "unknown", referenced: doc.index?.referenced === true,
    judgment_required: doc.role === "unknown" || doc.role_confidence !== "strong",
    full_path: doc.full_path, repo_root: repoRoots.get(doc.repo),
  }));
  if (mode === "review") {
    const states = readmes.map(readme => ({ readme, ...readmeReviewState(readme) }));
    const pending = states.filter(state => state.status === "review_required");
    const requestedRecord = hasFlag("--record-reviewed");
    if (requestedRecord && hasFlag("--emit-continuations")) {
      throw new Error("--record-reviewed and --emit-continuations cannot be combined.");
    }
    const reports = pending.map(({ readme, snapshot }) => ({ ...auditReadmeSemanticEvidence(readme), input_fingerprint: snapshot.fingerprint }));
    const reportsByPath = new Map(reports.map(report => [`${report.repo}:${report.path}`, report]));
    const reviewCandidates = pending
      .filter(({ readme }) => reportsByPath.get(`${readme.repo}:${readme.path}`).findings.requires_judgment)
      .map(({ readme }) => readme)
      .map(readme => ({ ...readme, judgment_required: true }));
    const groups = groupReadmeReviewBoundaries(reviewCandidates);
    const emitted = hasFlag("--emit-continuations") ? groups.map(group => emitContinuation(ctx, {
      kind: "readme_semantic_review",
      priority: 2,
      dedupe_key: `readme_review:${group.repo}:${group.boundary}:${sha(JSON.stringify(group.paths.map(readmePath => reportsByPath.get(`${group.repo}:${readmePath}`)?.input_fingerprint || "changed")))}`,
      title: `Verify README content at ${group.repo}/${group.boundary}`,
      question: "Determine whether each README assertion remains current from the attached repository evidence. Treat README prose as derived documentation unless it explicitly declares itself a contract or specification.",
      subject: { repo: group.repo, path: group.boundary },
      context: {
        readmes: group.readmes.map(({ repo, path, title }) => ({ repo, path, title })),
        evidence: group.paths.map(readmePath => {
          const report = reportsByPath.get(`${group.repo}:${readmePath}`);
          const state = states.find(candidate => candidate.readme.repo === group.repo && candidate.readme.path === readmePath);
          return { ...report, review_snapshot: state?.snapshot || null, previous_review: state?.metadata || null };
        }),
        work_order: {
          objective: "Assess whether each material README assertion remains justified by the repository reality it describes.",
          procedure: [
            "Read the README in full and enumerate its material assertions: purpose, status, commands, architecture, links, current plans, and factual claims.",
            "Inspect the locally named source files, package manifests, implementation entry points, tests, configuration, and relevant recent Git history.",
            "When repository tests exist and are safe and relevant to a changed claim, execute them and record the working directory and observed result. A passing test is evidence of implemented behavior, not proof of every prose claim.",
            "Classify every material assertion as supported, contradicted, stale, imprecise, or not_verifiable; preserve the evidence path and its limit.",
            "Unless the README explicitly declares contractual authority, treat a low-ambiguity contradiction with implementation/configuration/tests as likely README drift. Propose the smallest source patch; do not apply it.",
            "If the README explicitly declares itself a contract/specification, or the discrepancy is architectural, factual, or otherwise ambiguous, explain the conflict rather than choosing code or prose automatically.",
          ],
          exclusions: [
            "Do not infer external, historical, legal, personal, operational, or live-service facts from repository silence.",
            "Do not execute network, publication, deployment, contact, or other external effects.",
            "Do not rewrite README prose as part of this review continuation.",
          ],
          definition_of_done: [
            "Every material assertion has an evidence-backed classification or an explicit not_verifiable result.",
            "Every executed command has a recorded working directory and result.",
            "Every proposed correction is scoped to an exact file and claim.",
          ],
        },
      },
      expected_response: {
        format: "json",
        required: ["decision", "reason", "evidence_considered", "assertions", "proposed_corrections"],
        allowed_decisions: ["verified_current", "update", "not_verifiable"],
      },
    })) : [];
    if (requestedRecord) {
      const targetPath = valueFlag("--path");
      const decision = valueFlag("--decision");
      if (!repo || !targetPath || decision !== "verified_current") {
        throw new Error("Usage: docs readmes review --repo <repo> --path <README.md> --record-reviewed --decision verified_current");
      }
      const target = states.find(state => state.readme.repo === repo && state.readme.path.replace(/\\/g, "/") === targetPath.replace(/\\/g, "/"));
      if (!target) throw new Error(`README not found in selected repository: ${targetPath}`);
      if (target.status === "already_reviewed") throw new Error(`README review is already current: ${targetPath}`);
      const reviewedCommit = execFileSync("git", ["-C", target.readme.repo_root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      const original = fs.readFileSync(target.readme.full_path, "utf8");
      const updated = updateReadmeReviewMetadata(original, {
        version: 1,
        authority: target.metadata?.authority || "derived",
        reviewed_at: new Date().toISOString(),
        reviewed_commit: reviewedCommit,
        scope: target.snapshot.scope,
        input_fingerprint: target.snapshot.fingerprint,
      });
      fs.writeFileSync(target.readme.full_path, updated, "utf8");
      const result = {
        ok: true,
        protocol: "cogentia.readme_review.v1",
        recorded: { repo, path: targetPath, decision, input_fingerprint: target.snapshot.fingerprint, reviewed_commit: reviewedCommit },
      };
      return output(result, JSON.stringify(result, null, 2));
    }
    const summary = states.map(({ readme, status, snapshot, metadata }) => ({
      repo: readme.repo, path: readme.path,
      status: status === "review_required" && !reportsByPath.get(`${readme.repo}:${readme.path}`).findings.requires_judgment
        ? "change_observed_no_detected_drift"
        : status,
      scope: snapshot.scope,
      input_fingerprint: snapshot.fingerprint, previous_review: metadata ? { reviewed_at: metadata.reviewed_at || null, reviewed_commit: metadata.reviewed_commit || null } : null,
      ...(status === "review_required" ? (() => {
        const report = reportsByPath.get(`${readme.repo}:${readme.path}`);
        return {
          broken_local_references: report.findings.broken_local_references.length,
          missing_commands: report.findings.missing_commands.length,
          temporal_cues: report.temporal_cues.length,
        };
      })() : {}),
    }));
    const result = { ok: true, protocol: "cogentia.readme_review.v1", read_only: !hasFlag("--emit-continuations"), states: summary, reports, groups, emitted };
    const printable = hasFlag("--summary") ? { ok: true, states: summary, review_groups: groups.map(({ repo, boundary, count, paths }) => ({ repo, boundary, count, paths })) } : result;
    return output(printable, JSON.stringify(printable, null, 2));
  }
  for (const readme of readmes) {
    delete readme.full_path;
    delete readme.repo_root;
  }
  const result = { ok: true, protocol: "cogentia.readme_inventory.v1", read_only: true, total: readmes.length, readmes };
  return output(result, JSON.stringify(result, null, 2));
}

function runDocsCheckMutation(ctx, inventory, { target, override, strict }) {
  let scopeArg = target || "all";
  const isSpecificFile = scopeArg !== "all" && !ctx.repos.some(r => r.name === scopeArg) && (scopeArg.includes("/") || scopeArg.includes("\\") || scopeArg.endsWith(".md"));

  if (isSpecificFile) {
    let absPath = path.isAbsolute(scopeArg) ? scopeArg : path.resolve(process.cwd(), scopeArg);
    let doc = inventory.documents.find(d => d.full_path === absPath || d.rel === scopeArg || `${d.repo}/${d.rel}` === scopeArg);
    if (doc) absPath = doc.full_path;

    if (!fs.existsSync(absPath)) {
      return { ok: false, error: `File not found: ${scopeArg}` };
    }

    const afterContent = fs.readFileSync(absPath, "utf8");
    let beforeContent = "";

    try {
      const repoDir = doc ? doc.repo_root : path.dirname(absPath);
      const gitRel = path.relative(repoDir, absPath).replace(/\\/g, "/");
      beforeContent = execFileSync("git", ["show", `HEAD:${gitRel}`], {
        cwd: repoDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      beforeContent = "";
    }

    const result = checkSemanticMutation(beforeContent, afterContent, {
      filePath: doc ? `${doc.repo}/${doc.rel}` : scopeArg,
      explicitOverride: override,
    });
    return result;
  }

  // Scope: batch scan across repos or 'all'
  const targetDocs = inventory.documents.filter(d => scopeArg === "all" || d.repo === scopeArg);
  const results = [];
  let blockCount = 0;
  let warnCount = 0;
  let passCount = 0;

  // A file with no working-tree changes has before === after by definition,
  // so it structurally cannot trip a mutation policy. Spawning `git show
  // HEAD:<path>` per document (one subprocess each) to prove that for every
  // unmodified document in the corpus is what made a full-corpus check take
  // 20+ minutes: one `git status --porcelain` per repo (not per file) is
  // enough to know which documents are even worth the expensive path.
  const dirtyPathsByRepo = new Map();
  const dirtyPathsForRepo = (repoDir) => {
    if (!dirtyPathsByRepo.has(repoDir)) {
      const status = git(repoDir, ["status", "--porcelain"], { ok: true }).split(/\r?\n/).filter(Boolean);
      dirtyPathsByRepo.set(repoDir, new Set(status.map(line => gitStatusPath(line))));
    }
    return dirtyPathsByRepo.get(repoDir);
  };

  for (const doc of targetDocs) {
    if (!fs.existsSync(doc.full_path)) continue;
    const afterContent = fs.readFileSync(doc.full_path, "utf8");
    const repoDir = doc.repo_root || path.dirname(doc.full_path);
    const gitRel = path.relative(repoDir, doc.full_path).replace(/\\/g, "/");
    let beforeContent = afterContent;
    if (dirtyPathsForRepo(repoDir).has(gitRel)) {
      try {
        beforeContent = execFileSync("git", ["show", `HEAD:${gitRel}`], {
          cwd: repoDir,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
      } catch {
        beforeContent = "";
      }
    }

    const res = checkSemanticMutation(beforeContent, afterContent, {
      filePath: `${doc.repo}/${doc.rel}`,
      explicitOverride: override,
    });

    if (res.status === MUTATION_STATUS.BLOCK) blockCount++;
    else if (res.status === MUTATION_STATUS.WARN) warnCount++;
    else passCount++;

    if (res.status !== MUTATION_STATUS.PASS) {
      results.push(res);
    }
  }

  return {
    ok: blockCount === 0,
    scope: scopeArg,
    total_scanned: targetDocs.length,
    passed: passCount,
    warnings: warnCount,
    blocked: blockCount,
    issues: results,
  };
}

registerModule({
  id: "docs.check-mutation",
  kind: "capability_provider",
  provides: { capabilities: ["docs.check-mutation", "corpus.check-mutation"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ ctx, inventory, target, override, strict }) => {
    const inv = inventory || buildInventory(ctx);
    return runDocsCheckMutation(ctx, inv, { target, override, strict });
  },
});

function cmdDocsCheckMutation(ctx, inventory, targetArg) {
  const strict = hasFlag("--strict");
  const override = hasFlag("--override");
  let scopeArg = targetArg;
  if (!scopeArg && argv.length > 0 && !argv[0].startsWith("-")) scopeArg = argv.shift();
  if (!scopeArg) scopeArg = "all";

  return invokeCapability(
    "docs.check-mutation",
    { ctx, inventory, target: scopeArg, override, strict },
    { auth: CLI_TRUSTED_AUTH }
  ).then((result) => {
    if (JSON_MODE) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.scope) {
      console.log(`\nSemantic Mutation Audit [scope: ${result.scope}]\n`);
      console.log(`Scanned: ${result.total_scanned} documents across corpus`);
      console.log(`- PASS: ${result.passed}`);
      console.log(`- WARN: ${result.warnings}`);
      console.log(`- BLOCK: ${result.blocked}`);
      if (result.issues?.length > 0) {
        console.log("\nNoteworthy findings:");
        for (const item of result.issues.slice(0, 30)) {
          console.log(`\n[${item.status}] ${item.file} (policy: ${item.policy}):`);
          for (const b of item.blocks || []) console.log(`  - BLOCK: ${b.code} — ${b.message}`);
          for (const w of item.warnings || []) console.log(`  - WARN: ${w.code} — ${w.message}`);
        }
        if (result.issues.length > 30) {
          console.log(`\n... and ${result.issues.length - 30} more findings.`);
        }
      } else {
        console.log("\nAll documents across the tracked corpus passed semantic mutation checks.");
      }
    } else {
      console.log(`\nSemantic Mutation Check: ${result.file}\n`);
      console.log(`Status: ${result.status} (policy: ${result.policy})`);
      if (result.blocks?.length > 0) {
        console.log("\n[BLOCK] Violations:");
        for (const b of result.blocks) {
          console.log(`  - ${b.code}: ${b.message}`);
        }
      }
      if (result.warnings?.length > 0) {
        console.log("\n[WARN] Warnings:");
        for (const w of result.warnings) {
          console.log(`  - ${w.code}: ${w.message}`);
        }
      }
      if (result.status === MUTATION_STATUS.PASS) {
        console.log("\nAll semantic mutation checks passed.");
      }
    }

    if (strict && (!result.ok || result.status === MUTATION_STATUS.BLOCK)) {
      process.exit(2);
    }
    return result;
  });
}

registerModule({
  id: "corpus.sleep-cycle",
  kind: "capability_provider",
  provides: { capabilities: ["corpus.sleep-cycle", "corpus.audit-monte-carlo"] },
  governance: { requires: [], trace_minimum: "none" },
  run: ({ root, view, maxPairs, budgetMs, resume, seed, force }) => {
    return runMonteCarloAudit({ root, view, maxPairs, budgetMs, resume, seed, force });
  },
});

async function cmdSleepCycle(subcommand = "run") {
  if (subcommand === "advise") {
    // Read-only projection of existing SleepCycle evidence; no queue constructor,
    // scheduler invocation or source mutation. The repo path is script-relative.
    const { adviseFromQueue, adviseFactorization } = await import("./lib/factorization-advice.js");
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const corpusRoot = path.resolve(valueFlag("--corpus-root") || path.dirname(repoRoot));
    const limit = Number(valueFlag("--limit") || 10);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("--limit must be an integer in [1,100]");
    const a = valueFlag("--a"), b = valueFlag("--b");
    if (Boolean(a) !== Boolean(b)) throw new Error("--a and --b must be provided together");
    const results = a && b
      ? [adviseFactorization({ id: "direct_pair", signal_kind: "duplication", method: "direct_inspection", doc_a: { path: a }, doc_b: { path: b } }, { corpusRoot })]
      : adviseFromQueue({ corpusRoot, queueFile: path.join(repoRoot, ".cogentia", "sleep_cycle_review_queue.jsonl"), limit });
    const report = { ok: true, mode: "read_only", count: results.length, results };
    return output(report, JSON.stringify(report, null, 2));
  }
  // The registry context provides per-repository paths, not rootPath.
  // Resolve the SleepCycle owner explicitly; never create a queue in cwd.
  const root = loadContext().repos.find(repo => repo.name === "cogentia")?.path;
  if (!root) throw new Error("sleep-cycle requires the cogentia repository in the configured registry");
  const queue = new SleepCycleReviewQueue({ root });

  if(subcommand==="review"&&!takeFlag("--raw")){
    const limit=Number(valueFlag("--limit")||20),kind=valueFlag("--kind")||null;
    const caseId=valueFlag("--case"),minConfidence=Number(valueFlag("--min-confidence")||0);
    if(!Number.isSafeInteger(limit)||limit<1||limit>5000||!Number.isFinite(minConfidence))
      throw Error("invalid review limit or confidence");
    const projection=queue.projectReviewCases();
    const cases=projection.cases.filter(c=>(!kind||c.signal_kind===kind)&&c.max_confidence>=minConfidence);
    if(caseId){
      const c=cases.find(x=>x.case_id===caseId);
      if(!c)throw Error("review case not found");
      const {observations,...summary}=c;
      const result={ok:true,mode:"case_observations",case:summary,count:observations.length,items:observations.slice(0,limit)};
      return output(result,JSON.stringify(result,null,2));
    }
    const items=cases.slice(0,limit).map(({observations,...summary})=>summary);
    const result={ok:true,mode:"review_cases",count:cases.length,
      pending_observations:cases.reduce((n,c)=>n+c.observation_count,0),
      historical_test_artifacts:projection.fixture_count,
      accepted_nonfixture_count:projection.accepted_nonfixture_count,items};
    const lines=[`Review cases: ${result.count} | Pending observations: ${result.pending_observations} | Test artifacts: ${result.historical_test_artifacts}`];
    for(const c of items)lines.push(`• ${c.case_id} — ${c.signal_kind} — ${c.observation_count} observations — ${c.pair.join(" / ")}`);
    lines.push("Use sleep-cycle review --case <case_id> --json for original observations; sleep-cycle list for raw pending signals. Cases do not carry a decision.");
    return output(result,lines.join("\n"));
  }

  if (subcommand === "review" || subcommand === "list") {
    const limit = Number(valueFlag("--limit") || 20);
    const kind = valueFlag("--kind") || null;
    const minConfidence = valueFlag("--min-confidence") ? Number(valueFlag("--min-confidence")) : null;
    const pending = queue.listPending({ limit, kind, minConfidence });
    const stats = queue.getQueueStats();

    if (JSON_MODE) {
      return output({ ok: true, stats, count: pending.length, items: pending }, JSON.stringify({ ok: true, stats, items: pending }, null, 2));
    }

    const lines = ["\nCorpus Sleep Cycle — Pending Review Queue\n"];
    lines.push(`Total signals: ${stats.total_signals} | Pending: ${stats.by_status.pending_review} | Accepted: ${stats.by_status.accepted} | Rejected: ${stats.by_status.rejected}\n`);

    if (pending.length === 0) {
      lines.push("  No pending signals in review queue.");
    } else {
      for (const sig of pending) {
        lines.push(`• [${sig.id}] Kind: ${sig.signal_kind} (Severity: ${sig.severity || "info"}, Confidence: ${sig.confidence})`);
        lines.push(`  Doc A: ${sig.provenance?.doc_a}`);
        lines.push(`  Doc B: ${sig.provenance?.doc_b}`);
        if (sig.citations && sig.citations.length > 0) {
          for (const cite of sig.citations) {
            lines.push(`    - ${cite.file}: "${cite.claim}"`);
          }
        }
        lines.push(`  Decision command: node scripts/cogentia.js sleep-cycle decide --id ${sig.id} --decision accepted|rejected|quarantined\n`);
      }
    }
    return output({ ok: true, count: pending.length, items: pending }, lines.join("\n"));
  }

  if (subcommand === "decide") {
    const signalId = valueFlag("--id") || valueFlag("--signal-id");
    const decision = valueFlag("--decision") || valueFlag("--action");
    const reviewer = valueFlag("--reviewer") || "operator";
    const notes = valueFlag("--notes") || "";

    if (!signalId || !decision) {
      throw new Error("Usage: cogentia sleep-cycle decide --id <signalId> --decision <accepted|rejected|quarantined> [--notes <text>]");
    }

    const record = queue.recordReviewDecision(signalId, { decision, reviewer, notes });
    if (JSON_MODE) {
      return output({ ok: true, decision: record }, JSON.stringify({ ok: true, decision: record }, null, 2));
    }
    return output({ ok: true, decision: record }, `\nReview decision recorded for [${signalId}]: ${decision} by ${reviewer}\n`);
  }

  if (subcommand === "stats") {
    const stats = queue.getQueueStats();
    if (JSON_MODE) {
      return output({ ok: true, stats }, JSON.stringify({ ok: true, stats }, null, 2));
    }
    const lines = ["\nCorpus Sleep Cycle — Review Queue Statistics\n"];
    lines.push(`Total signals: ${stats.total_signals}`);
    lines.push(`By status: pending=${stats.by_status.pending_review}, accepted=${stats.by_status.accepted}, rejected=${stats.by_status.rejected}, quarantined=${stats.by_status.quarantined}`);
    lines.push(`By kind: ${JSON.stringify(stats.by_kind)}`);
    lines.push(`Storage: ${stats.queue_file}`);
    return output({ ok: true, stats }, lines.join("\n"));
  }

  // Default: run Monte Carlo audit
  const force = takeFlag("--force");
  const budgetMs = Number(valueFlag("--budget-ms") || valueFlag("--budget")) || 10000;
  const maxPairs = Number(valueFlag("--max-pairs") || valueFlag("--pairs")) || 30;
  const resume = valueFlag("--resume") || null;
  const seed = valueFlag("--seed") ? (Number(valueFlag("--seed")) || valueFlag("--seed")) : 42;
  const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);

  const result = await invokeCapability(
    "corpus.sleep-cycle",
    { root, view, maxPairs, budgetMs, resume, seed, force },
    { auth: CLI_TRUSTED_AUTH }
  );

  if (JSON_MODE) {
    return output(result, JSON.stringify(result, null, 2));
  }

  const lines = ["\nCorpus Sleep Cycle — Monte Carlo Audit\n"];
  lines.push(`Status: ${result.status} ${result.reason ? `(${result.reason})` : ""}`);
  lines.push(`Evaluated pairs: ${result.evaluated_pairs_this_run || 0}`);
  lines.push(`New candidate signals: ${result.new_signals_this_run || 0}`);
  if (result.metrics) {
    lines.push(`Coverage: ${(result.metrics.coverage.pair_coverage_ratio * 100).toFixed(1)}% (${result.metrics.coverage.unique_pairs_sampled} pairs, entropy: ${result.metrics.coverage.sampling_entropy})`);
    lines.push(`Cognitive Gain Score: ${result.metrics.cognitive_yield.cognitive_gain_score}`);
    lines.push(`Yield rate: ${(result.metrics.cognitive_yield.signal_yield_rate * 100).toFixed(1)}%`);
  }
  if (result.queue_stats) {
    lines.push(`Review queue total: ${result.queue_stats.total_signals} (${result.queue_stats.by_status.pending_review} pending)`);
  }
  if (result.continuation) {
    lines.push(`\nPreempted continuation: ${result.continuation.id}`);
    lines.push(`Resume command: ${result.continuation.resume?.command}`);
  }
  return output(result, lines.join("\n"));
}

registerSenatorialesModule();

async function cmdSenatoriales(subcommand = "orient") {
  const limit = Number(valueFlag("--limit") || 0);
  const questionsPath = valueFlag("--questions") || "docs/evals/senatoriales-questions.json";
  const evalRun = valueFlag("--eval-run") || null;
  const answers = valueFlag("--answers") || null;
  const outPath = valueFlag("--out") || null;
  const outDir = valueFlag("--out-dir") || ".cogentia/evals/senat-ioc";

  if (subcommand === "orient") {
    const qPath = path.resolve(questionsPath);
    const rawQuestions = JSON.parse(fs.readFileSync(qPath, "utf8"));
    const selected = (Array.isArray(rawQuestions) ? rawQuestions : []).slice(0, limit || undefined);

    const results = [];
    for (const q of selected) {
      const oriented = orientQuestion(q);
      results.push(oriented);
    }

    if (JSON_MODE) {
      return output({ ok: true, count: results.length, questions: results }, JSON.stringify({ ok: true, questions: results }, null, 2));
    }

    const lines = [`\n=== Local Orientation for Sénatoriales Suite (${results.length} questions) ===\n`];
    for (const [i, o] of results.entries()) {
      lines.push(`[Q${i + 1}] ${o.id}`);
      lines.push(`  Question: ${o.question}`);
      lines.push(`  Expected signals: ${o.expected.join(", ")}`);
      lines.push(`  Local target docs (${o.targets.length}):`);
      for (const t of o.targets) {
        const status = t.exists ? `OK (${t.line_count} lines)` : "MISSING";
        lines.push(`    - [${status}] ${t.repo}:${t.path} (${t.title})`);
      }
      lines.push("");
    }
    return output({ ok: true, count: results.length, questions: results }, lines.join("\n"));
  }

  if (subcommand === "emit") {
    const qPath = path.resolve(questionsPath);
    const rawQuestions = JSON.parse(fs.readFileSync(qPath, "utf8"));
    const selected = (Array.isArray(rawQuestions) ? rawQuestions : []).slice(0, limit || undefined);
    const targetDir = path.resolve(outDir);
    fs.mkdirSync(targetDir, { recursive: true });

    const emitted = [];
    for (const q of selected) {
      const oriented = orientQuestion(q);
      const ctn = emitQuestionContinuation(oriented);
      const file = path.join(targetDir, `${ctn.continuation_id}.json`);
      fs.writeFileSync(file, JSON.stringify(ctn, null, 2), "utf8");
      emitted.push({ id: ctn.continuation_id, file });
    }

    if (JSON_MODE) {
      return output({ ok: true, outDir: targetDir, emitted }, JSON.stringify({ ok: true, outDir: targetDir, emitted }, null, 2));
    }
    const lines = [`\nEmitted ${emitted.length} continuation packets to ${targetDir}:\n`];
    for (const e of emitted) lines.push(`  - ${e.id} -> ${path.basename(e.file)}`);
    lines.push("");
    return output({ ok: true, outDir: targetDir, emitted }, lines.join("\n"));
  }

  if (subcommand === "eval") {
    const suite = await invokeCapability(
      "senatoriales.eval",
      { questionsPath, limit, evalRun, answers, mode: "suite" },
      { auth: CLI_TRUSTED_AUTH }
    );

    if (JSON_MODE) {
      return output(suite, JSON.stringify(suite, null, 2));
    }

    const lines = [`\n=== Local IoC Evaluation Results (${suite.evaluated_count}/${suite.count} evaluated) ===\n`];
    for (const item of suite.results) {
      if (!item.evaluation) continue;
      const ev = item.evaluation;
      const status = ev.ok ? "PASS" : "FAIL";
      lines.push(`[${status}] ${item.id} (Signal score: ${Math.round(ev.signal_score * 100)}%, Citations: ${ev.citations_count})`);
      if (ev.missing_signals.length) {
        lines.push(`       Missing signals: ${ev.missing_signals.join(", ")}`);
      }
      if (ev.leaks.meta_opening) lines.push(`       WARNING: Meta-opening detected`);
      if (ev.leaks.windows_path || ev.leaks.unix_path) lines.push(`       WARNING: Filesystem path leak detected`);
      if (ev.leaks.sanitizer_modified) lines.push(`       INFO: Sanitizer scrubbed boilerplate`);
    }
    lines.push(`\nOverall OK: ${suite.ok}\n`);
    return output(suite, lines.join("\n"));
  }

  if (subcommand === "report") {
    const suite = await invokeCapability(
      "senatoriales.eval",
      { questionsPath, limit, evalRun, answers, mode: "suite" },
      { auth: CLI_TRUSTED_AUTH }
    );
    const targetOut = outPath
      ? path.resolve(outPath)
      : path.resolve(outDir, `${new Date().toISOString().slice(0, 10)}-senat-ioc-report.md`);

    fs.mkdirSync(path.dirname(targetOut), { recursive: true });
    const reportText = generateSenatorialesReport(suite);
    fs.writeFileSync(targetOut, reportText, "utf8");

    if (JSON_MODE) {
      return output({ ok: true, file: targetOut, suite }, JSON.stringify({ ok: true, file: targetOut, suite }, null, 2));
    }
    return output({ ok: true, file: targetOut }, `\nWrote report to ${targetOut}\n`);
  }

  throw new Error(`Unknown senat subcommand "${subcommand}". Use orient|emit|eval|report.`);
}

function cmdDocsQuery(inventory, repoArg) {
  const filter = docsFilter(repoArg);
  const docs = filterDocuments(inventory.documents, filter, inventory).map(d => sanitizeDoc(d, inventory, filter.view));
  output({ ok: true, filter, count: docs.length, documents: docs }, formatDocs(docs));
}

function cmdDocsSearch(inventory) {
  const repo = valueFlag("--repo") || "all";
  const limit = Number(valueFlag("--limit") || 25) || 25;
  const includeGenerated = takeFlag("--include-generated");
  const q = valueFlag("--q") || argv.join(" ").trim();
  if (!q) throw new Error("Usage: docs search <text> [--repo <name>] [--limit <n>]");
  const needle = q.toLowerCase();
  const docs = inventory.documents
    .filter(d => canSeeDoc(d, PUBLIC_VIEW))
    .filter(d => includeGenerated || !isGeneratedNavigationDoc(d))
    .filter(d => repo === "all" || d.repo === repo)
    .sort(compareDocs("repo"));
  const matches = [];
  for (const doc of docs) {
    const lines = readFileIfExists(doc.full_path).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].toLowerCase().includes(needle)) continue;
      matches.push({
        repo: doc.repo,
        path: doc.rel,
        title: doc.title,
        line: i + 1,
        snippet: snippet(lines, i),
        github_url: `${doc.github_url}#L${i + 1}`,
      });
      if (matches.length >= limit) break;
    }
    if (matches.length >= limit) break;
  }
  output({ ok: true, query: q, repo, include_generated: includeGenerated, count: matches.length, matches }, formatSearch(matches, q));
}

function cmdDocsGaps(inventory) {
  const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);
  const docs = inventory.documents
    .filter(d => canSeeDoc(d, view))
    .filter(isIndexGap)
    .sort(compareDocs("repo"))
    .map(d => sanitizeDoc(d, inventory, view));
  output({ ok: true, view, count: docs.length, documents: docs }, formatDocs(docs));
}

function cmdDocsInspect(inventory, ref) {
  if (!ref) throw new Error("Usage: docs inspect <repo/path.md>");
  const doc = resolveDocRef(inventory, ref);
  if (!doc) throw new Error(`Document not found: ${ref}`);
  const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);
  output({ ok: true, view, document: sanitizeDoc(doc, inventory, view) }, formatDoc(doc));
}

function cmdDocsTrails(ctx, inventory) {
  const view = normalizeView(valueFlag("--view") || PUBLIC_VIEW);
  const result = lintTrails(ctx, inventory, view);
  output(result, formatTrailLint(result));
}

function cmdDocsJudgments(ctx, inventory, repoArg) {
  const emit = takeFlag("--emit-continuations");
  const includeInferredSource = takeFlag("--include-inferred-source");
  const groupBy = valueFlag("--group-by");
  const requests = documentJudgmentRequests(inventory, repoArg, { includeInferredSource, ctx });
  const continuations = emit
    ? requests.map(req => emitContinuation(ctx, req))
    : [];
  const categoryCounts = {
    classifier_gap: requests.filter(r => r.judgment_category === "classifier_gap").length,
    genuine_judgment: requests.filter(r => r.judgment_category === "genuine_judgment").length,
  };
  const gapClusters = topDirectoryClusters(
    requests.filter(r => r.judgment_category === "classifier_gap"),
    5
  );
  const result = {
    ok: true,
    count: requests.length,
    by_category: categoryCounts,
    classifier_gap_clusters: gapClusters,
    emitted: continuations.filter(x => x.created).length,
    existing: continuations.filter(x => !x.created).length,
    include_inferred_source: includeInferredSource,
    needs_judgment: requests,
    continuations: continuations.map(x => stripContinuationBody(x.continuation)),
  };
  if (groupBy) {
    result.grouped = {
      field: groupBy,
      groups: groupCollection(requests, groupBy),
    };
  }
  output(result, formatJudgments(result));
}

function cmdClassify(sub) {
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  switch (sub) {
    case "plan":
      return cmdClassifyPlan(inventory, { apply: false, verify: false });
    case "apply":
      return cmdClassifyPlan(inventory, { apply: true, verify: false });
    case "verify":
      return cmdClassifyPlan(inventory, { apply: false, verify: true });
    case "explain":
      return cmdClassifyExplain(inventory, argv.shift());
    default:
      throw new Error(`Unknown classify subcommand "${sub}". Use plan, apply, verify, or explain.`);
  }
}

function cmdClassifyPlan(inventory, options) {
  const groupBy = valueFlag("--group-by");
  const plan = classificationPlan(inventory, classificationOptions());
  const blockingConflicts = plan.conflicts.length > 0 && !plan.options.fixConflicts;
  // The default plan already excludes weak/ambiguous changes. --apply-safe lets
  // those deterministic changes land without treating unresolved judgments as
  // permission to rewrite them.
  const blockingAmbiguous = plan.ambiguous.length > 0 && !plan.options.includeAmbiguous && !plan.options.applySafe;
  const canApply = !blockingConflicts && !blockingAmbiguous;
  const preflight_failed = options.apply && canApply
    ? preflightWritableTargets(plan.changes.map(change => ({ repo: change.repo, path: change.path, full_path: change.full_path })))
    : [];
  if (options.apply && canApply && !preflight_failed.length) applyClassificationPlan(plan);
  const result = {
    ok: options.verify
      ? plan.changes.length === 0 && plan.conflicts.length === 0 && plan.ambiguous.length === 0
      : canApply && preflight_failed.length === 0,
    mode: options.apply ? "apply" : (options.verify ? "verify" : "plan"),
    ...stripClassificationPlan(plan),
    applied: options.apply && canApply && !preflight_failed.length ? plan.changes.length : 0,
    preflight_failed,
  };
  if (groupBy) {
    result.grouped = {
      field: groupBy,
      ambiguous: groupCollection(plan.ambiguous, groupBy),
      changes: groupCollection(plan.changes, groupBy),
    };
  }
  output(result, formatClassificationPlan(result));
}

function cmdClassifyExplain(inventory, ref) {
  if (!ref) throw new Error("Usage: classify explain <repo/path.md>");
  const doc = resolveDocRef(inventory, ref);
  if (!doc) throw new Error(`Document not found: ${ref}`);
  const item = classifyDocumentForFrontmatter(doc);
  output({ ok: true, document: sanitizeDoc(doc, inventory, PUBLIC_VIEW), classification: item }, formatClassificationExplain(doc, item));
}

function cmdConcepts(sub) {
  const ctx = loadContext();

  if (sub === "init") {
    const repoArg = argv.shift() || "all";
    if (repoArg === "all") throw new Error("Usage: concepts init <repo>");
    if (!ctx.repos.find(r => r.name === repoArg)) throw new Error(`Unknown repo: ${repoArg}`);
    return invokeCapability("concepts.init", { ctx, repo: repoArg }, { auth: CLI_TRUSTED_AUTH })
      .then(result => output(result, formatConceptInit(result)));
  }

  if (sub === "ref") {
    const name = argv.shift();
    if (!name) throw new Error("Usage: concepts ref <name> [repo]");
    const repoScope = argv.shift() || "all";
    const concepts = loadConcepts(ctx);
    const scoped = repoScope === "all" ? concepts : concepts.filter(r => r.repo === repoScope);
    const result = resolveConceptRef(name, scoped);
    return output(result, formatConceptRef(result));
  }

  if (sub === "scan-issues") {
    const repoArg = argv.shift();
    if (!repoArg) throw new Error("Usage: concepts scan-issues <repo> [--state open|closed|all] [--label <label>] [--limit <n>]");
    let repo;
    try {
      repo = resolveIssueRepo(ctx, repoArg);
    } catch (e) {
      const cont = emitClarificationContinuation(ctx, {
        question: `What is the GitHub full name (owner/repo) for "${repoArg}"?`,
        reason: e.message,
        dedupeKey: `github-full-name:${repoArg}`,
        subject: { repo: repoArg },
        context: { attempted_command: "concepts scan-issues" },
      });
      return output(
        { ok: false, deferred: true, repo: repoArg, reason: e.message, continuation: cont.continuation?.id || null },
        `Cannot resolve GitHub identity for "${repoArg}": ${e.message}\nDeferred to continuation ${cont.continuation?.id || "(none)"}.`
      );
    }
    const state = valueFlag("--state") || "open";
    const label = valueFlag("--label") || "";
    const limit = boundedInteger(valueFlag("--limit"), 30, 1, 100);
    const apply = hasFlag("--apply");
    const confirmed = hasFlag("--yes") || hasFlag("--confirm");
    const result = scanIssuesForConcepts(ctx, repo, { state, label, limit, apply, confirmed });
    return output(result, formatConceptScanIssues(result));
  }

  const repoArg = argv.shift() || "all";
  const concepts = loadConcepts(ctx);
  const selected = repoArg === "all" ? concepts : concepts.filter(r => r.repo === repoArg);
  if (!selected.length && repoArg !== "all") throw new Error(`Unknown repo or no concepts: ${repoArg}`);
  switch (sub) {
    case "list":
      return output({ ok: true, repos: selected }, formatConceptList(selected));
    case "check":
      return output({ ok: true, results: checkConcepts(selected, concepts) }, formatConceptCheck(checkConcepts(selected, concepts)));
    case "graph": {
      const result = { ok: true, repo: repoArg, mermaid: renderConceptGraph(selected, ctx), concepts: selected.flatMap(r => r.concepts) };
      return output(result, result.mermaid);
    }
    case "status": {
      const merged = mergeConceptStatus(selected, checkConcepts(selected, concepts));
      const result = { ok: true, repo: repoArg, concepts: merged };
      return output(result, formatConceptStatus(result));
    }
    default:
      throw new Error(`Unknown concepts subcommand "${sub}". Use list, check, graph, status, ref, init, or scan-issues.`);
  }
}

function cmdGit(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "verify":
      {
        const result = verifyGit(ctx);
        return output({ ok: true, repos: result }, formatGit(result));
      }
    case "classify":
      {
        const repoArg = optionalPositional("all");
        const result = classifyGitWorktree(ctx, repoArg);
        return output(result, formatGitClassify(result));
      }
    case "noise":
      {
        const noiseSub = argv[0] === "plan" ? argv.shift() : "plan";
        if (noiseSub !== "plan") throw new Error(`Unknown git noise subcommand "${noiseSub}". Use plan.`);
        const repoArg = optionalPositional("all");
        const result = planGitNoise(ctx, repoArg);
        return output(result, formatGitNoisePlan(result));
      }
    default:
      throw new Error(`Unknown git subcommand "${sub}". Use verify, classify, or noise plan.`);
  }
}

function cmdRepos(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "status":
      {
        const repoArg = valueFlag("--repo") || optionalPositional("all");
        const result = batchRepoStatus(ctx, repoArg);
        return output(result, formatRepoBatch(result));
      }
    case "fetch":
      {
        const repoArg = valueFlag("--repo") || optionalPositional("all");
        const result = batchRepoFetch(ctx, repoArg, { apply: hasFlag("--apply") });
        return output(result, formatRepoBatch(result));
      }
    case "sync":
      {
        const repoArg = valueFlag("--repo") || optionalPositional("all");
        const result = batchRepoSync(ctx, repoArg, {
          dryRun: hasFlag("--dry-run"),
          includePrivate: hasFlag("--include-private"),
        });
        return output(result, formatRepoBatch(result));
      }
    case "push":
      {
        const repoArg = valueFlag("--repo") || optionalPositional("all");
        const result = batchRepoPush(ctx, repoArg, { apply: hasFlag("--apply"), allowDirty: hasFlag("--allow-dirty"), autoRebase: hasFlag("--rebase") });
        return output(result, formatRepoBatch(result));
      }
    case "import-owner":
    case "import-github-owner":
      {
        const owner = optionalPositional("");
        if (!owner) throw new Error("Missing GitHub owner. Use: repos import-owner <github-user-or-org>");
        const result = importGithubOwner(ctx, owner, {
          apply: hasFlag("--apply"),
          cloneMissing: hasFlag("--clone-missing"),
          includePrivate: hasFlag("--include-private"),
          root: valueFlag("--root") || path.dirname(ctx.registryRoot || path.dirname(ctx.configPath)),
          ownerKind: valueFlag("--owner-kind") || "unknown",
          relation: valueFlag("--relation") || valueFlag("--ownership") || "unknown",
          mandate: valueFlag("--mandate") || "",
          traceLevel: valueFlag("--trace-level") || "standard",
          only: parseNameList(valueFlag("--only")),
          exclude: parseNameList(valueFlag("--exclude")),
          limit: Number(valueFlag("--limit") || 200),
        });
        return output(result, formatRepoImport(result));
      }
    default:
      throw new Error(`Unknown repos subcommand "${sub}". Use status, fetch, sync, push, or import-owner.`);
  }
}

async function cmdInstancesDirectory() {
  const result=await readHostedInstanceDirectory({
    slug:valueFlag("--slug")||null,
    subject_kind:valueFlag("--subject-kind")||"living_person",
  });
  output(result,JSON.stringify(result,null,2));
  if(result?.ok===false)process.exitCode=1;
}

async function cmdAgentMembers(sub) {
  let remoteDeclaration;
  if(sub==="declare"){
    const file=peekValueFlag("--file");
    if(file){
      const declaration=JSON.parse(fs.readFileSync(file,"utf8"));
      if(declaration.provision_mailbox===true){
        const {agentMailHttpRequest}=await import("./lib/agent-mail-client.mjs");
        remoteDeclaration=await agentMailHttpRequest("declare",declaration);
      }
    }
  }
  if(remoteDeclaration){if(remoteDeclaration.ok===false)process.exitCode=1;return output(remoteDeclaration,JSON.stringify(remoteDeclaration,null,2));}
  const writing = new Set(["declare", "activate", "sync", "run"]).has(sub);
  const {runtime,close} = openJohnCompositeRuntime({readOnly:!writing});
  try {
    let result;
    let declarationAgentRef=null;
    if(sub==="list") result=runtime.list({member_of:valueFlag("--organization")||null});
    else if(sub==="inspect") result=runtime.inspect({agent_ref:valueFlag("--agent-ref")});
    else if(sub==="declare") {
      const file=valueFlag("--file");
      if(!file)throw Error("--file <actor.json> required");
      const declaration=JSON.parse(fs.readFileSync(file,"utf8"));
      declarationAgentRef=declaration.agent_ref;
      result=runtime.declare(declaration);
    } else if(sub==="activate") {
      result=runtime.activate({agent_ref:valueFlag("--agent-ref"),
        expected_revision:Number(valueFlag("--revision")),
        operation_id:valueFlag("--operation-id")});
    } else if(sub==="sync") {
      const agent_ref=valueFlag("--agent-ref");
      const members=agent_ref?[runtime.inspect({agent_ref})]:
        runtime.list({member_of:valueFlag("--organization")||null}).agents;
      const projections=[];
      for(const agent of members)
        projections.push(await projectAgentToSupabase({agent}));
      result={ok:projections.every(x=>x.ok),projections};
    } else if(sub==="run") {
      result=await runtime.run({agent_ref:valueFlag("--agent-ref"),
        packet_ref:valueFlag("--packet-ref"),mission_id:valueFlag("--mission-id"),
        prompt:valueFlag("--prompt"),disclosure_class:"public",resume_local:takeFlag("--resume-local")});
    } else throw Error("Unknown agent members command: "+sub);
    if((sub==="declare"||sub==="activate")&&result?.ok){
      const projection=await projectAgentToSupabase({
        agent:runtime.inspect({agent_ref:sub==="declare"?
          declarationAgentRef:valueFlag("--agent-ref")})});
      result={...result,supabase_projection:projection};
    }
    output(result,JSON.stringify(result,null,2));
    if(result?.ok===false)process.exitCode=1;
  } finally {close();}
}

function cmdAgent(sub) {
  switch (sub) {
    case "start":
      return cmdAgentStart();
    case "health":
    case "doctor":
      return cmdAgentHealth();
    case "mandates":
    case "instructions":
      return cmdAgentMandates(argv.shift() || "plan");
    case "public-readonly":
    case "public_readonly":
    case "readonly-agents":
      return cmdAgentPublicReadonly(argv.shift() || "verify");
    default:
      throw new Error(`Unknown agent subcommand "${sub}". Use start, health, mandates, or public-readonly.`);
  }
}

const CANONICAL_SHARED_AGENT_INSTRUCTIONS = "https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.shared.md";

function cmdAgentMandates(sub) {
  if (!new Set(["plan", "apply", "verify"]).has(sub)) {
    throw new Error(`Unknown agent mandates subcommand "${sub}". Use plan, apply, or verify.`);
  }
  const ctx = loadContext();
  const sharedPath = path.join(ctx.repos.find(repo => repo.name === "cogentia")?.path || "", "instructions", "AGENTS.shared.md");
  if (!fs.existsSync(sharedPath)) {
    throw new Error(`Canonical shared mandate is unavailable: ${sharedPath}`);
  }

  const mandateState = ctx.repos.map(repo => {
    const target = path.join(repo.path, "AGENTS.md");
    const exists = fs.existsSync(target);
    const text = exists ? fs.readFileSync(target, "utf8") : "";
    const reference = extractFrontmatter(text).data?.shared_instructions;
    const declaresShared = reference === CANONICAL_SHARED_AGENT_INSTRUCTIONS ||
      (typeof reference === "string" && reference.length > 0 &&
        !/^[a-z][a-z0-9+.-]*:/i.test(reference) &&
        path.resolve(path.dirname(target), reference) === path.resolve(sharedPath));
    return {
      repo: repo.name,
      path: target,
      exists,
      declares_shared: declaresShared,
    };
  });
  const missing = mandateState.filter(item => !item.exists);
  const drift = mandateState.filter(item => item.exists && !item.declares_shared);

  const preflight_failed = sub === "apply" ? preflightMandateWrites(missing) : [];
  const failed = [];
  const created = [];
  if (sub === "apply" && preflight_failed.length === 0) {
    for (const item of missing) {
      try {
        fs.writeFileSync(item.path, renderMinimalAgentMandate(item.repo), { encoding: "utf8", flag: "wx" });
        created.push({ repo: item.repo, path: item.path });
      } catch (error) {
        failed.push({ repo: item.repo, path: item.path, error: error.code || error.message });
      }
    }
  }

  const result = {
    ok: sub === "apply" ? drift.length === 0 && preflight_failed.length === 0 && failed.length === 0 : missing.length === 0 && drift.length === 0,
    action: sub,
    canonical_shared_instructions: CANONICAL_SHARED_AGENT_INSTRUCTIONS,
    created,
    preflight_failed,
    failed,
    missing: sub === "apply" ? [] : missing.map(item => ({ repo: item.repo, path: item.path })),
    missing_shared_reference: drift.map(item => ({ repo: item.repo, path: item.path })),
  };
  return output(result, formatAgentMandates(result));
}

function preflightWritableTargets(items) {
  const failures = [];
  const checked = new Set();
  for (const item of items) {
    const target = path.resolve(item.full_path || item.path);
    if (checked.has(target)) continue;
    checked.add(target);
    let directory = path.dirname(target);
    while (!fs.existsSync(directory) && path.dirname(directory) !== directory) directory = path.dirname(directory);
    const probe = path.join(directory, `.cogentia-write-preflight-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    try {
      if (fs.existsSync(target)) fs.accessSync(target, fs.constants.W_OK);
      const fd = fs.openSync(probe, "wx");
      fs.closeSync(fd);
      fs.unlinkSync(probe);
    } catch (error) {
      try {
        if (fs.existsSync(probe)) fs.unlinkSync(probe);
      } catch {
        // The original write failure is the actionable result.
      }
      failures.push({ repo: item.repo, path: item.path, error: error.code || error.message });
    }
  }
  return failures;
}

function preflightMandateWrites(items) {
  return preflightWritableTargets(items.map(item => ({ ...item, full_path: item.path })));
}

function renderMinimalAgentMandate(repoName) {
  return `---\nshared_instructions: ${CANONICAL_SHARED_AGENT_INSTRUCTIONS}\n---\n\n# ${repoName} agent mandate\n\nRead the shared Cogentia agent instructions referenced above before making changes. This local mandate activates the corpus-wide operational layer for this repository.\n`;
}

function formatAgentMandates(result) {
  const lines = ["\nAgent mandates\n", `Action: ${result.action}`, `Canonical shared mandate: ${result.canonical_shared_instructions}`];
  if (result.created.length) {
    lines.push("", "Created:");
    for (const item of result.created) lines.push(`- ${item.repo}: ${item.path}`);
  }
  if (result.missing.length) {
    lines.push("", "Missing:");
    for (const item of result.missing) lines.push(`- ${item.repo}: ${item.path}`);
  }
  if (result.missing_shared_reference.length) {
    lines.push("", "Existing mandates without the canonical shared reference:");
    for (const item of result.missing_shared_reference) lines.push(`- ${item.repo}: ${item.path}`);
  }
  if (result.preflight_failed.length) {
    lines.push("", "Preflight failed; no mandates were created:");
    for (const item of result.preflight_failed) lines.push(`- ${item.repo}: ${item.path} (${item.error})`);
  }
  if (result.failed.length) {
    lines.push("", "Not created:");
    for (const item of result.failed) lines.push(`- ${item.repo}: ${item.path} (${item.error})`);
  }
  if (result.ok) lines.push("", "OK.");
  return lines.join("\n");
}

const PUBLIC_READONLY_AGENTS_REL = "instructions/AGENTS.public-readonly.md";
const PUBLIC_READONLY_CANONICAL_URL =
  "https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.public-readonly.md";

/**
 * Verify the public answer-surface constitution (read-only AGENTS projection).
 * Does not auto-generate the body (judgment-bearing derived product).
 */
function cmdAgentPublicReadonly(sub) {
  if (!new Set(["verify", "plan", "status"]).has(sub)) {
    throw new Error(`Unknown agent public-readonly subcommand "${sub}". Use verify.`);
  }
  const ctx = loadContext();
  const cogentiaRepo = ctx.repos.find(repo => repo.name === "cogentia");
  const cogentiaRoot = cogentiaRepo?.path || "";
  const publicPath = path.join(cogentiaRoot, PUBLIC_READONLY_AGENTS_REL);
  const sharedPath = path.join(cogentiaRoot, "instructions", "AGENTS.shared.md");
  const issues = [];
  const warnings = [];

  const publicExists = Boolean(cogentiaRoot && fs.existsSync(publicPath));
  const sharedExists = Boolean(cogentiaRoot && fs.existsSync(sharedPath));
  if (!cogentiaRoot) {
    issues.push({ code: "cogentia_repo_missing", message: "Registry has no cogentia repository entry" });
  }
  if (!sharedExists) {
    issues.push({
      code: "shared_agents_missing",
      message: `Worker shared AGENTS unavailable: ${sharedPath || "instructions/AGENTS.shared.md"}`,
      path: sharedPath || null,
    });
  }
  if (!publicExists) {
    issues.push({
      code: "public_readonly_missing",
      message: `Public-readonly constitution missing: ${publicPath || PUBLIC_READONLY_AGENTS_REL}`,
      path: publicPath || null,
    });
  }

  let frontmatter = {};
  let body = "";
  let publicStat = null;
  let sharedStat = null;
  if (publicExists) {
    body = fs.readFileSync(publicPath, "utf8");
    publicStat = fs.statSync(publicPath);
    frontmatter = parseSimpleFrontmatter(body);
  }
  if (sharedExists) sharedStat = fs.statSync(sharedPath);

  if (publicExists) {
    if (String(frontmatter.document_role || "").toLowerCase() !== "derived") {
      issues.push({
        code: "document_role_not_derived",
        message: "frontmatter document_role should be derived",
        path: publicPath,
      });
    }
    const derivedFrom = frontmatter.derived_from || "";
    const hasDerivedFrom =
      (typeof derivedFrom === "string" && /AGENTS\.shared|ai_first_fidelity|agent_brief/i.test(derivedFrom))
      || body.includes("AGENTS.shared.md");
    if (!hasDerivedFrom) {
      issues.push({
        code: "derived_from_weak",
        message: "expected derived_from / body to reference AGENTS.shared.md (or fidelity/agent_brief sources)",
        path: publicPath,
      });
    }
    if (!/read-?only|strict subset|public corpus/i.test(body)) {
      issues.push({
        code: "missing_readonly_subset_language",
        message: "body should state read-only / subset mandate for answer surfaces",
        path: publicPath,
      });
    }
    if (!/secret|registre-mariani|private/i.test(body)) {
      issues.push({
        code: "missing_privacy_boundary",
        message: "body should forbid secrets / private registre-mariani (or private corpus) on this surface",
        path: publicPath,
      });
    }
    if (body.length < 800) {
      warnings.push({
        code: "body_short",
        message: `constitution body is only ${body.length} characters; check it was not truncated`,
      });
    }
  }

  if (publicExists && sharedExists && publicStat && sharedStat) {
    if (sharedStat.mtimeMs > publicStat.mtimeMs + 1000) {
      warnings.push({
        code: "shared_newer_than_public_readonly",
        message:
          "AGENTS.shared.md is newer than AGENTS.public-readonly.md — review whether public answer constitution needs an update",
        shared_mtime: sharedStat.mtime.toISOString(),
        public_mtime: publicStat.mtime.toISOString(),
      });
    }
  }

  // Inject path discovery (same candidates as runtime loaders)
  const injectCandidates = [
    publicPath,
    path.resolve(process.cwd(), PUBLIC_READONLY_AGENTS_REL),
    "/srv/cogentia/repos/cogentia/instructions/AGENTS.public-readonly.md",
  ].filter(Boolean);
  const inject_resolvable = injectCandidates.some(p => fs.existsSync(p));
  if (!inject_resolvable) {
    issues.push({
      code: "inject_path_unresolvable",
      message: "no inject candidate path exists for Guide/WhatsApp loaders",
      candidates: injectCandidates,
    });
  }

  const result = {
    ok: issues.length === 0,
    action: sub === "plan" || sub === "status" ? "verify" : sub,
    protocol: "cogentia.agent.public_readonly.verify.v1",
    canonical_path: PUBLIC_READONLY_AGENTS_REL,
    canonical_url: PUBLIC_READONLY_CANONICAL_URL,
    paths: {
      public_readonly: publicExists ? publicPath : null,
      shared_agents: sharedExists ? sharedPath : null,
    },
    frontmatter: publicExists
      ? {
          document_role: frontmatter.document_role || null,
          version: frontmatter.version || null,
          date: frontmatter.date || null,
          visibility: frontmatter.visibility || null,
        }
      : null,
    sizes: publicExists ? { bytes: body.length, mtime: publicStat?.mtime?.toISOString?.() || null } : null,
    inject: {
      resolvable: inject_resolvable,
      candidates: injectCandidates,
      surfaces: ["guide_system_prompt", "whatsapp_representation_messages"],
      env_disable: ["COGENTIA_GUIDE_INJECT_PUBLIC_AGENTS", "AGENT_JHN_WHATSAPP_INJECT_PUBLIC_AGENTS"],
    },
    issues,
    warnings,
    note:
      "This command verifies presence and hygiene only. It does not auto-generate the constitution (judgment-bearing derived product).",
  };

  if (!result.ok) process.exitCode = 2;
  return output(result, formatAgentPublicReadonly(result));
}

function parseSimpleFrontmatter(text) {
  const match = String(text || "").match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n/);
  if (!match) return {};
  const out = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.*?)\s*$/);
    if (!m) continue;
    let value = m[2];
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[m[1]] = value;
  }
  // multi-line derived_from list: keep raw block indicator if first line is empty
  if (match[1].includes("derived_from:")) {
    out.derived_from = match[1].includes("AGENTS.shared") || match[1].includes("ai_first")
      ? match[1]
      : (out.derived_from || match[1]);
  }
  return out;
}

function formatAgentPublicReadonly(result) {
  const lines = [
    "\nAgent public-readonly constitution\n",
    `Canonical: ${result.canonical_path}`,
    `URL: ${result.canonical_url}`,
    `Status: ${result.ok ? "OK" : "FAILED"}`,
  ];
  if (result.paths?.public_readonly) lines.push(`Path: ${result.paths.public_readonly}`);
  if (result.frontmatter) {
    lines.push(
      `Frontmatter: role=${result.frontmatter.document_role || "?"} version=${result.frontmatter.version || "?"} date=${result.frontmatter.date || "?"}`,
    );
  }
  if (result.sizes) lines.push(`Size: ${result.sizes.bytes} bytes; mtime ${result.sizes.mtime || "?"}`);
  lines.push(`Inject resolvable: ${result.inject?.resolvable ? "yes" : "no"} (Guide + WhatsApp)`);
  if (result.issues?.length) {
    lines.push("", "Issues:");
    for (const issue of result.issues) lines.push(`- [${issue.code}] ${issue.message}`);
  }
  if (result.warnings?.length) {
    lines.push("", "Warnings:");
    for (const warning of result.warnings) lines.push(`- [${warning.code}] ${warning.message}`);
  }
  lines.push("", result.note);
  if (result.ok) lines.push("", "OK.");
  return lines.join("\n");
}

async function buildAgentStartReport(ctx, options = {}) {
  const quick = options.quick === true;
  const task = String(options.task || "").trim();
  const continuations = loadContinuations(ctx).filter(c => c.status === "active");
  const mcp_playbook = [
    "cogentia_agent_start (this)",
    "cogentia_views_snapshot for load/mode + alive continuations",
    "cogentia_skill_get id=continuation-handling if judgment may suspend",
    "cogentia_context_pack / cogentia_search — cite source_id",
    "cogentia_continuation_list → inspect → prepare step_result",
  ];
  if (quick) {
    const result = {
      ok: true,
      protocol: "cogentia.agent_start.v1",
      mode: "quick",
      registry: path.basename(ctx.configPath || "") || "registry",
      repos: ctx.repos.map(repo => repo.name),
      active_continuations: continuations.length,
      recommended_next_actions: continuations.length
        ? [{ type: "continuation", count: continuations.length, hint: "Inspect alive continuations before new work." }]
        : [{ type: "ok", hint: "No active continuations; proceed with pack/search." }],
      mcp_playbook,
      skill_hint: continuations.length ? "continuation-handling" : null,
      note: "quick mode for MCP cold-start. Full audit: CLI `agent start` or agent/start?full=1",
    };
    if (task) {
      result.task = task;
      result.orientation = await invokeCapability(
        "corpus.orient",
        { ctx, query: task, view: PUBLIC_VIEW },
        { auth: CLI_TRUSTED_AUTH }
      );
    }
    return result;
  }
  const inventory = buildInventory(ctx);
  const plan = buildPlan(ctx, { quiet: true, ...(options.planOptions || {}) });
  const git = verifyGit(ctx);
  const worktree = classifyGitWorktree(ctx, "all");
  const privacy = verifyPrivacy(ctx, inventory, PUBLIC_VIEW);
  const gaps = visibleDocs(inventory, PUBLIC_VIEW).filter(isIndexGap);
  const trail_lint = lintTrails(ctx, inventory, PUBLIC_VIEW);
  const summary = docSummary(inventory, PUBLIC_VIEW);
  const result = {
    ok: !plan.changes.length
      && !gaps.length
      && !privacy.leaks.length
      && !continuations.length
      && !git.some(r => r.behind || r.ahead || r.dirty_count)
      && !trail_lint.issues.length,
    protocol: "cogentia.agent_start.v1",
    mode: "full",
    registry: path.basename(ctx.configPath || "") || "registry",
    repos: ctx.repos.map(repo => repo.name),
    documents: summary.total,
    generated_pending: plan.changes.length,
    gaps: gaps.length,
    privacy_leaks: privacy.leaks.length,
    active_continuations: continuations.length,
    trail_issues: trail_lint.issues.length,
    git: Array.isArray(git)
      ? git.map((r) => ({
          name: r.name,
          branch: r.branch,
          ahead: r.ahead,
          behind: r.behind,
          dirty_count: r.dirty_count,
        }))
      : git,
    worktree_summary: worktree.summary,
    recommended_next_actions: agentStartRecommendations({ plan, gaps, privacy, continuations, git, trail_lint, worktree }),
    mcp_playbook,
    skill_hint: continuations.length ? "continuation-handling" : null,
  };
  if (task) {
    result.task = task;
    result.orientation = await invokeCapability(
      "corpus.orient",
      { ctx, query: task, view: PUBLIC_VIEW },
      { auth: CLI_TRUSTED_AUTH }
    );
  }
  return result;
}

async function cmdAgentStart() {
  const task = valueFlag("--task") || "";
  const ctx = loadContext();
  const result = await buildAgentStartReport(ctx, { planOptions: planOptions(), quick: false, task });
  output(result, formatAgentStart(result));
}

async function cmdAgentHealth() {
  const routerUrl = valueFlag("--router-url");
  const checkQuery = takeFlag("--check-query") || takeFlag("--smoke");
  const query = valueFlag("--query") || "autonomie de capacité";
  if (routerUrl) process.env.COGENTIA_AI_ROUTER_URL = normalizeDaemonClientUrl(routerUrl).toString();
  const ctx = loadContext();
  const context = await contextHealth(ctx);
  const ai_router = await aiRouterHealth().catch(error => ({
    ok: false,
    available: false,
    service: "ai-router",
    error: "ai_router_config_error",
    message: error.message,
  }));
  const target = context.embedding_target;
  let query_embedding = {
    checked: false,
    ok: null,
  };
  if (checkQuery) {
    if (!target) {
      query_embedding = {
        checked: true,
        ok: false,
        error: "no_embedding_target",
        message: "No stored public corpus embedding target is available.",
      };
    } else {
      // IoC: health must not call AI-router embeddings. Smoke only reports cache readiness.
      query_embedding = {
        checked: true,
        ok: false,
        query,
        expected_dimensions: target.dimensions,
        actual_dimensions: null,
        error: "ioc_no_inline_query_embed",
        message: "Live query embedding is not performed by structural health (continuation/worker fulfills embeds). Pre-warm with embeddings search-with --cache-query.",
      };
    }
  }
  const routerEmbeddings = Boolean(ai_router.capabilities?.embeddings);
  const result = {
    ok: Boolean(
      context.index_available
      && context.semantic_available
      && ai_router.available
      && (routerEmbeddings || query_embedding.ok)
      && (!query_embedding.checked || query_embedding.ok)
    ),
    service: "cogentia-agent-health",
    registry: ctx.configPath,
    context: {
      index_available: context.index_available,
      modes: context.modes,
      semantic_available: context.semantic_available,
      embedding_target: target,
    },
    ai_router: sanitizeAiRouterHealth(ai_router),
    query_embedding,
    next_actions: agentHealthRecommendations({ context, ai_router, query_embedding }),
  };
  output(result, formatAgentHealth(result));
}

/**
 * Read-only publish-readiness report (CLI `consolidate` without --weekly).
 * quick=true skips git/worktree/metadata audit for MCP cold paths.
 */
function buildConsolidateReport(ctx, options = {}) {
  const quick = options.quick === true;
  const inventory = options.inventory || getDaemonInventory(ctx);
  const continuations = loadContinuations(ctx).filter(c => c.status === "active");
  const gaps = visibleDocs(inventory, PUBLIC_VIEW).filter(isIndexGap);
  const privacy = verifyPrivacy(ctx, inventory, PUBLIC_VIEW);
  const issues = [];

  if (quick) {
    if (gaps.length) issues.push(`${gaps.length} document gap(s)`);
    if (privacy.leaks.length) issues.push(`${privacy.leaks.length} privacy leak(s)`);
    if (continuations.length) issues.push(`${continuations.length} active continuation(s)`);
    const result = {
      ok: issues.length === 0,
      protocol: "cogentia.consolidate.v1",
      mode: "quick",
      read_only: true,
      issues,
      gaps_count: gaps.length,
      privacy_leaks_count: privacy.leaks.length,
      active_continuations: continuations.length,
      mcp_playbook: [
        "cogentia_docs_gaps for gap details",
        "cogentia_corpus_privacy for leak paths",
        "cogentia_continuation_list for alive judgment",
        "full consolidate via CLI: node scripts/cogentia.js consolidate",
      ],
      skill_hint: issues.length ? "agentic-change" : null,
    };
    return { ...result, session: buildConsolidateSession(ctx, result) };
  }

  const completed_sources = [];
  const stageBudgetMs = Number.isFinite(options.stageBudgetMs) ? options.stageBudgetMs : null;
  const onStage = typeof options.onStage === "function" ? options.onStage : null;
  const timed = (id, read) => {
    const started = Date.now();
    onStage?.({ event: "started", id });
    try {
      return read();
    } finally {
      const duration_ms = Date.now() - started;
      const status = stageBudgetMs != null && duration_ms > stageBudgetMs ? "over_budget" : "completed";
      completed_sources.push({ id, duration_ms, status, budget_ms: stageBudgetMs });
      onStage?.({ event: "completed", id, duration_ms, status, budget_ms: stageBudgetMs });
    }
  };
  const plan = timed("corpus_plan", () => buildPlan(ctx, { quiet: true, ...(options.planOptions || {}) }));
  const git = timed("git_verify", () => verifyGit(ctx));
  const worktree = timed("worktree_classification", () => classifyGitWorktree(ctx, "all"));
  const auto_sections = timed("auto_sections", () => verifyAutoSections(ctx));
  const trail_lint = timed("trail_lint", () => lintTrails(ctx, inventory, PUBLIC_VIEW));
  const metadata_audit = timed("metadata_audit", () => runMetadataAudit());
  const continuation_index = timed("continuation_index", () => runContinuationIndex());
  const noiseSummary = countBy(worktree.repos.flatMap(r => r.entries), entry => entry.classification);
  const substantiveDirty = (noiseSummary.modified || 0)
    + (noiseSummary.untracked || 0)
    + (noiseSummary.added || 0)
    + (noiseSummary.deleted || 0)
    + (noiseSummary.renamed || 0)
    + (noiseSummary.missing || 0);
  if (plan.changes.length) issues.push(`${plan.changes.length} generated change(s) pending`);
  if (gaps.length) issues.push(`${gaps.length} document gap(s)`);
  if (privacy.leaks.length) issues.push(`${privacy.leaks.length} privacy leak(s)`);
  if (continuations.length) issues.push(`${continuations.length} active continuation(s)`);
  if (auto_sections.issues.length) issues.push(`${auto_sections.issues.length} auto-section safety issue(s)`);
  if (trail_lint.issues.length) issues.push(`${trail_lint.issues.length} trail lint issue(s)`);
  if (metadata_audit.invalid > 0) issues.push(`${metadata_audit.invalid} invalid metadata artifact(s)`);
  if (continuation_index.blocked > 0) issues.push(`${continuation_index.blocked} continuation index repository(ies) blocked`);
  if (substantiveDirty) issues.push(`${substantiveDirty} substantive worktree change(s)`);
  if (noiseSummary.line_endings_only) issues.push(`${noiseSummary.line_endings_only} line-ending-only worktree change(s)`);
  for (const repo of git) {
    if (repo.behind) issues.push(`${repo.repo} behind upstream`);
    if (repo.ahead) issues.push(`${repo.repo} ahead upstream`);
  }
  const result = {
    ok: issues.length === 0,
    protocol: "cogentia.consolidate.v1",
    mode: "full",
    read_only: true,
    issues,
    generated: {
      changes: plan.summary.changes,
      files: uniqueCount(plan.changes.map(c => c.full_path)),
      by_type: plan.summary.by_type,
      by_repo: plan.summary.by_repo,
    },
    gaps: gaps.map(d => sanitizeDoc(d, inventory, PUBLIC_VIEW)),
    privacy,
    git,
    worktree,
    continuations: continuations.map(stripContinuationBody),
    auto_sections,
    trail_lint,
    metadata_audit,
    continuation_index,
    noise_summary: noiseSummary,
    diagnostics: { completed_sources },
    skill_hint: issues.length ? "agentic-change" : null,
  };
  return { ...result, session: buildConsolidateSession(ctx, result) };
}

async function cmdConsolidate() {
  if (hasFlag("--weekly") || hasFlag("-w")) {
    const at = valueFlag("--at");
    if (at && Number.isNaN(new Date(at).getTime())) {
      throw new Error("--at must be a valid ISO-8601 timestamp");
    }
    const result = await runWeeklyConsolidation({ registryPath: valueFlag("--registry"), now: at, force: hasFlag("--force"), fanOut: !hasFlag("--no-fan-out") });
    if (hasFlag("--converge") || hasFlag("-c")) {
      console.log(`\nSunday Consolidation Completed [${result.sprint_tag}]\nDigest: ${result.digest_path}\n`);
      console.log(`[Phase 5] Auto-converging Corpus Navigation to Fixed Point...`);
      return cmdCorpusConverge();
    }
    return output(result, `Sunday Consolidation Completed [${result.sprint_tag}]\nDigest: ${result.digest_path}`);
  }
  if (hasFlag("--converge") || hasFlag("-c")) {
    return cmdCorpusConverge();
  }
  const ctx = loadContext();
  const strict = hasFlag("--strict");
  const quick = hasFlag("--quick");
  const progress = hasFlag("--progress");
  const stageBudgetRaw = valueFlag("--stage-budget-ms");
  const stageBudgetMs = stageBudgetRaw == null ? null : Number(stageBudgetRaw);
  if (stageBudgetRaw != null && (!Number.isInteger(stageBudgetMs) || stageBudgetMs < 1)) {
    throw new Error("--stage-budget-ms must be a positive integer");
  }
  const onStage = progress ? stage => {
    const suffix = stage.event === "completed"
      ? ` ${stage.duration_ms}ms (${stage.status})`
      : "";
    process.stderr.write(`[consolidate] ${stage.event} ${stage.id}${suffix}\n`);
  } : null;
  const result = buildConsolidateReport(ctx, { planOptions: planOptions(), quick, stageBudgetMs, onStage });
  if (JSON_MODE) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatConsolidate(result));
  }
  if (strict && result.issues?.length) process.exit(2);
}

function cmdTriage(repoArg = "all") {
  if (repoArg === "help" || repoArg === "--help") {
    console.log(`
Usage:
  node scripts/cogentia.js triage [repo|all] [flags]

Correlated full diagnostic across consolidate, classify, docs judgments and continuations.
Flags stale continuations (conditions resolved) and untracked judgments.

Flags:
  --full              Run full consolidate check instead of quick check
  --cancel-stale      Auto-cancel stale active continuations whose conditions are resolved
  --auto-cancel-stale Alias for --cancel-stale
  --emit-missing      Emit continuation requests for untracked open judgments
  --group-by <field>  Group output by field (repo, dir, reason, kind, rule, confidence)
  --strict            Exit code 2 if any issues, stale continuations, or untracked judgments exist
  --json              Output structured JSON
`);
    return;
  }
  const ctx = loadContext();
  const inventory = buildInventory(ctx);
  const full = takeFlag("--full");
  const cancelStale = takeFlag("--cancel-stale") || takeFlag("--auto-cancel-stale");
  const emitMissing = takeFlag("--emit-missing");
  const groupBy = valueFlag("--group-by");
  const strict = hasFlag("--strict");

  const consolidate = buildConsolidateReport(ctx, {
    inventory,
    quick: !full,
    planOptions: full ? planOptions() : undefined,
  });

  const classify = classificationPlan(inventory, {
    repo: repoArg,
    view: PUBLIC_VIEW,
  });

  const allJudgments = documentJudgmentRequests(inventory, repoArg, { ctx, includeInferredSource: false });
  const judgmentsResolved = [];
  const judgmentsUnresolved = [];
  for (const j of allJudgments) {
    if (j.context?.resolved_elsewhere) judgmentsResolved.push(j);
    else judgmentsUnresolved.push(j);
  }

  const allContinuations = loadContinuations(ctx);
  const activeContinuations = allContinuations
    .filter(c => c.status === "active")
    .filter(c => repoArg === "all" || !c.subject?.repo || c.subject.repo === repoArg);

  const crossRef = crossReferenceContinuations(activeContinuations, allJudgments, inventory.documents, ctx.repos);

  const cancelledStale = [];
  if (cancelStale && crossRef.stale_continuations.length) {
    for (const item of crossRef.stale_continuations) {
      const fullContinuation = allContinuations.find(c => c.id === item.id);
      if (fullContinuation && fullContinuation.status === "active") {
        cancelContinuationRecord(ctx, fullContinuation, `Triage auto-cancel: ${item.reason}`);
        cancelledStale.push(item.id);
        item.cancelled = true;
      }
    }
  }

  const emittedMissing = [];
  if (emitMissing && crossRef.untracked_judgments.length) {
    for (const req of crossRef.untracked_judgments) {
      const res = emitContinuation(ctx, req);
      emittedMissing.push({
        id: res.continuation.id,
        dedupe_key: req.dedupe_key,
        created: res.created,
      });
      req.emitted = true;
    }
  }

  const activeByKind = countBy(activeContinuations, c => c.kind || "unknown");

  const report = {
    ok: consolidate.ok && classify.conflicts.length === 0 && crossRef.stale_continuations.length === 0 && crossRef.untracked_judgments.length === 0,
    protocol: "cogentia.triage.v1",
    timestamp: new Date().toISOString(),
    repo: repoArg,
    summary: {
      consolidate_issues: consolidate.issues.length,
      classification_changes: classify.changes.length,
      classification_conflicts: classify.conflicts.length,
      classification_ambiguous: classify.ambiguous.length,
      classification_ambiguous_by_category: classify.summary?.ambiguous_by_category || {
        classifier_gap: classify.ambiguous.filter(a => a.ambiguity_category === "classifier_gap").length,
        genuine_judgment: classify.ambiguous.filter(a => a.ambiguity_category === "genuine_judgment").length,
      },
      classifier_gap_clusters: classify.summary?.classifier_gap_clusters || topDirectoryClusters(
        classify.ambiguous.filter(a => a.ambiguity_category === "classifier_gap"),
        5
      ),
      judgments_total: allJudgments.length,
      judgments_unresolved: judgmentsUnresolved.length,
      judgments_already_resolved: judgmentsResolved.length,
      active_continuations: activeContinuations.length,
      stale_continuations: crossRef.stale_continuations.length,
      untracked_judgments: crossRef.untracked_judgments.length,
      tracked_judgments: crossRef.tracked_judgments.length,
    },
    consolidate_issues: consolidate.issues,
    stale_continuations: crossRef.stale_continuations,
    untracked_judgments: crossRef.untracked_judgments.map(j => ({
      dedupe_key: j.dedupe_key,
      repo: j.subject?.repo || "",
      path: j.subject?.path || "",
      title: j.title,
      reasons: j.context?.reasons || [],
      emitted: emittedMissing.some(e => e.dedupe_key === j.dedupe_key),
    })),
    classification: {
      conflicts: classify.conflicts,
      ambiguous: classify.ambiguous,
      changes_count: classify.changes.length,
    },
    active_continuations_summary: activeByKind,
    actions_taken: {
      cancelled_stale_count: cancelledStale.length,
      emitted_missing_count: emittedMissing.length,
    },
  };

  if (groupBy) {
    report.grouped = {
      field: groupBy,
      stale: groupCollection(crossRef.stale_continuations, groupBy),
      untracked: groupCollection(crossRef.untracked_judgments, groupBy),
      ambiguous: groupCollection(classify.ambiguous, groupBy),
    };
  }

  if (strict && !report.ok) {
    process.exitCode = 2;
  }

  output(report, formatTriage(report));
}

function configHygieneAudit(ctx, instance = "jhn") {
  if (instance !== "jhn") {
    return { ok: false, error: "unsupported_instance", instance };
  }
  const inseme = ctx.repos.find((repo) => repo.name === "inseme");
  if (!inseme || !fs.existsSync(inseme.path)) {
    return { ok: false, error: "config_audit_unavailable", reason: "inseme_repository_not_registered" };
  }
  const repoRoot = path.resolve(inseme.path);
  const scriptPath = path.resolve(repoRoot, "apps", "platform", "scripts", "config-hygiene-audit.js");
  if (!scriptPath.startsWith(`${repoRoot}${path.sep}`) || !fs.existsSync(scriptPath)) {
    return { ok: false, error: "config_audit_unavailable", reason: "audit_script_not_available" };
  }
  try {
    const raw = execFileSync(process.execPath, [scriptPath, "--instance", instance, "--json"], {
      cwd: path.dirname(scriptPath),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
    });
    const report = JSON.parse(raw);
    if (report?.schema !== "cogentia.config_hygiene_audit.v0" || report?.read_only !== true) {
      return { ok: false, error: "config_audit_unavailable", reason: "invalid_audit_report" };
    }
    return report;
  } catch {
    // Child stderr is intentionally discarded: it may be provider-specific.
    return { ok: false, error: "config_audit_unavailable", reason: "audit_execution_failed" };
  }
}

/** Thin, bounded metadata-only bridge to Inseme's canonical JHN Vault.
 * The Inseme query never selects value/value_json; this bridge never handles
 * raw credentials. For any secret *use*, a trusted provider adapter with its
 * own COP authorization and effect boundary is still mandatory.
 */
function configVaultCatalog(ctx, {instance = "jhn", prefix = "", key = "", limit = 100} = {}) {
  if (instance !== "jhn") return {ok:false,error:"unsupported_instance"};
  if (typeof prefix !== "string" || (prefix && !/^[a-z][a-z0-9_]{0,127}$/.test(prefix)) ||
      typeof key !== "string" || (key && !/^[a-z][a-z0-9_]{0,127}$/.test(key)) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 200) {
    return {ok:false,error:"invalid_vault_reference"};
  }
  const inseme = ctx.repos.find(repo => repo.name === "inseme");
  if (!inseme || !fs.existsSync(inseme.path)) return {ok:false,error:"vault_catalog_unavailable"};
  const script = path.resolve(inseme.path,"apps/platform/scripts/vault-catalog.js");
  if (!fs.existsSync(script)) return {ok:false,error:"vault_catalog_unavailable"};
  try {
    const args = [script,key ? "describe" : "list","--instance","jhn","--json"];
    if (key) args.push("--key",key);
    if (prefix) args.push("--prefix",prefix);
    args.push("--limit",String(limit));
    const raw = execFileSync(process.execPath,args,{
      cwd:path.dirname(script),encoding:"utf8",stdio:["ignore","pipe","ignore"],
      timeout:30000,maxBuffer:128*1024,
    });
    const report = JSON.parse(raw);
    if (report?.schema !== "cogentia.vault_catalog.v1" || report?.read_only !== true ||
        report?.values_exposed !== false || !Array.isArray(report.entries)) {
      return {ok:false,error:"vault_catalog_invalid_response"};
    }
    return report;
  } catch {
    return {ok:false,error:"vault_catalog_unavailable"};
  }
}

function cmdConfig(subcommand) {
  if (!["hygiene-audit","vault-list","vault-describe"].includes(subcommand))
    throw new Error("Unknown config subcommand. Use hygiene-audit, vault-list or vault-describe.");
  const ctx = loadContext();
  const instance = valueFlag("--instance") || "jhn";
  if (subcommand === "hygiene-audit") {
    const result = configHygieneAudit(ctx, instance);
    return output(result, result.ok === false
      ? `Configuration hygiene audit unavailable: ${result.reason || result.error}`
      : `Configuration hygiene audit: ${result.instance} (${result.read_only ? "read-only" : "invalid"})`);
  }
  const key = subcommand === "vault-describe" ? valueFlag("--key") : "";
  if (subcommand === "vault-describe" && !key)
    return output({ok:false,error:"vault_key_required"},"Vault key required");
  const result = configVaultCatalog(ctx,{instance,key,prefix:valueFlag("--prefix")||"",
    limit:Number(valueFlag("--limit")||100)});
  return output(result,result.ok ? `Vault references: ${result.count} (values never read)`
    : `Vault catalog unavailable: ${result.error}`);
}

/**
 * Thin read-only bridge to the Agent JHN Interaction Cases SQL desk
 * (Packet-Backed Projection, Inseme #77). Discovery lives in
 * registry:interactions; this command queries the live projection.
 */
function queryJhnInteractions(ctx, { subcommand, packetId, openOnly, limit }) {
  const instance = valueFlag("--instance") || "jhn";
  if (instance !== "jhn") {
    return { ok: false, error: "unsupported_instance", instance };
  }
  const inseme = ctx.repos.find((repo) => repo.name === "inseme");
  if (!inseme || !fs.existsSync(inseme.path)) {
    return { ok: false, error: "interactions_unavailable", reason: "inseme_repository_not_registered" };
  }
  const repoRoot = path.resolve(inseme.path);
  const scriptPath = path.resolve(repoRoot, "scripts", "query-interaction-cases-jhn.js");
  if (!scriptPath.startsWith(`${repoRoot}${path.sep}`) || !fs.existsSync(scriptPath)) {
    return { ok: false, error: "interactions_unavailable", reason: "query_script_not_available" };
  }
  const args = [scriptPath, subcommand];
  if (subcommand === "get") {
    if (!packetId) return { ok: false, error: "missing_packet_id" };
    args.push(packetId);
  }
  if (openOnly) args.push("--open");
  if (limit != null) args.push("--limit", String(limit));
  args.push("--json");
  try {
    const raw = execFileSync(process.execPath, args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, DOTENV_CONFIG_QUIET: "true" },
    });
    return JSON.parse(extractJsonPayload(raw));
  } catch (error) {
    let detail = error?.message || "query_execution_failed";
    try {
      const parsed = JSON.parse(extractJsonPayload(String(error?.stdout || "")));
      if (parsed?.error) detail = parsed.error;
    } catch {
      /* keep detail */
    }
    return { ok: false, error: "interactions_unavailable", reason: detail };
  }
}

function extractJsonPayload(raw) {
  const text = String(raw || "").trim();
  const start = text.indexOf("{");
  if (start < 0) return text;
  return text.slice(start);
}

function cmdInteractions(subcommand, restArgv = []) {
  const known = new Set(["list", "get"]);
  if (!known.has(subcommand)) {
    throw new Error("Unknown interactions subcommand. Use list or get.");
  }
  const ctx = loadContext();
  const packetId = subcommand === "get" ? (restArgv[0] || valueFlag("--id")) : null;
  const openOnly = hasFlag("--open");
  const limitRaw = valueFlag("--limit");
  const limit = limitRaw != null ? Number(limitRaw) : 50;
  const result = queryJhnInteractions(ctx, {
    subcommand,
    packetId,
    openOnly,
    limit: Number.isFinite(limit) ? limit : 50,
  });
  if (result?.ok === false && result.error && !result.schema) {
    return output(result, `Interactions query unavailable: ${result.reason || result.error}`);
  }
  if (subcommand === "list") {
    return output(
      result,
      `JHN interactions: ${result.count ?? 0} case(s)${result.open_only ? " (open)" : ""}`
    );
  }
  if (result.ok === false && result.error === "not_found") {
    return output(result, `Interaction case not found: ${result.packet_id}`);
  }
  return output(
    result,
    `Interaction case ${result.desk?.packet_id || packetId}: ${result.desk?.status_display || "-"}`
  );
}

function runMetadataAudit() {
  try {
    const repoRoot = process.cwd();
    const raw = execFileSync(process.execPath, [path.join(repoRoot, "scripts", "metadata-audit.js")], { cwd: repoRoot, encoding: "utf8" });
    const report = JSON.parse(raw);
    const invalid = (report.artifacts || []).filter(a => a.metadata === "invalid").length;
    return { schema: report.schema, read_only: true, scanned: report.totals?.scanned || 0, complete: report.totals?.complete || 0, needs_review: report.totals?.needs_review || 0, invalid };
  } catch (error) {
    return { schema: "cogentia.metadata-audit.v1", read_only: true, scanned: 0, complete: 0, needs_review: 0, invalid: 1, error: error.message };
  }
}

function runContinuationIndex() {
  try {
    const repoRoot = process.cwd();
    const raw = execFileSync(process.execPath, [path.join(repoRoot, "scripts", "corpus-continuation-index.js")], { cwd: repoRoot, encoding: "utf8" });
    const report = JSON.parse(raw);
    return { schema: report.schema, read_only: true, continuations: report.totals?.continuations || 0, entry_documents: report.totals?.entry_documents || 0, blocked: report.totals?.blocked || 0 };
  } catch (error) {
    return { schema: "cogentia.corpus-continuation-index.v1", read_only: true, continuations: 0, entry_documents: 0, blocked: 1, error: error.message };
  }
}

let daemonSourceAtStartup = null;

async function cmdDaemon() {
  const host = valueFlag("--host") || "127.0.0.1";
  const port = Number(valueFlag("--port") || process.env.COGENTIA_PORT || 8787);
  const withMcp = hasFlag("--with-mcp") || process.env.COGENTIA_EMBED_MCP === "1";
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid daemon port: ${port}`);
  }
  const ctx = loadContext();
  // Observe the canonical checkout once, not the current HEAD on each request.
  // Other deployments retain their existing status contract. The convergence
  // worker separately qualifies the actual consumer inputs and restart route.
  if (path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..") === "/srv/cogentia/repos/cogentia") {
    try {
      const {observeMcpSources} = await import("./lib/mcp-source-observation.js");
      daemonSourceAtStartup = observeMcpSources(undefined, undefined, {publishedOnly:true, consumer:"daemon"});
    } catch (error) {
      daemonTrace({event:"source_observation_failed", message:error.message});
    }
  }
  process.on("uncaughtException", (err) => {
    daemonTrace({ event: "uncaughtException", message: err?.message, stack: err?.stack });
    console.error("uncaughtException", err);
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    daemonTrace({ event: "unhandledRejection", message: String(reason?.message || reason) });
    console.error("unhandledRejection", reason);
    process.exit(1);
  });
  // load plugins which may register additional HTTP routes
  try {
    await loadDaemonPlugins(ctx);
  } catch (e) {
    console.error(`Failed to load daemon plugins: ${e.message}`);
  }

  // Do not walk the full markdown inventory before listen: that blocks (and can
  // OOM) the process so health checks never bind. Cache fills on first CLI-docs
  // route; health?quick=1 stays inventory-free.
  daemonTrace({ event: "listen", port, host });

  const server = http.createServer((req, res) => {
    res.cogentiaOrigin = daemonCorsOrigin(req);
    handleDaemonRequest(req, res).catch(err => {
      daemonTrace({ event: "request_error", message: err?.message, stack: err?.stack });
      daemonJson(res, 500, {
        ok: false,
        error: "internal_error",
        ...(res.cogentiaView === FULL_VIEW ? { message: err.message } : {}),
      });
    });
  });
  server.listen(port, host, () => {
    void invokeCapability("work.graph.read",{ctx,options:{detail:"summary"}},{auth:CLI_TRUSTED_AUTH})
      .catch(error=>daemonTrace({event:"work_graph_bootstrap_error",message:error.message}));
    console.log(`Cogentia Local daemon listening on http://${host}:${port}`);
    console.log(`Daemon traces: ${daemonLogPath()}`);
    if (withMcp) {
      const mcpPort = Number(valueFlag("--mcp-port") || process.env.COGENTIA_MCP_PORT || 8791);
      console.log(`[Single-Process Mode] Starting embedded MCP server on port ${mcpPort}...`);
      process.env.PORT = String(mcpPort);
      import("./cogentia-mcp-http.js").catch(e => console.error("Failed to start embedded MCP:", e.message));
    }
  });
}
async function handleDaemonRequest(req, res) {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const t0 = Date.now();
  lastInventoryAccess = { cache: "none", ms: 0, docs: 0 };
  res.on("finish", () => {
    daemonTrace({
      event: "http",
      method: req.method,
      path: url.pathname,
      status: res.statusCode,
      ms: Date.now() - t0,
      inventory: lastInventoryAccess,
    });
  });
  if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/service-info") {
    if (req.method === "HEAD") {
      res.writeHead(200, daemonHeaders(res));
      return res.end();
    }
    return daemonJson(res, 200, daemonServiceInfo());
  }
  const view = daemonRequestView(req, url);
  res.cogentiaView = view;
  res.cogentiaPublicPostAllowed = PUBLIC_DAEMON_POST_ROUTES.has(url.pathname);
  if (req.method !== "OPTIONS" && !daemonRateLimitAllows(req)) {
    return daemonJson(res, 429, { ok: false, error: "rate_limit_exceeded" }, {
      "Retry-After": String(Math.ceil(daemonRateLimitWindowMs() / 1000)),
    });
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204, daemonHeaders(res));
    res.end();
    return;
  }
  if (daemonPublicApiBlocked(req, url, view)) {
    return daemonJson(res, 403, daemonForbiddenPublicView(url.pathname));
  }
  // load context early and give plugins a chance to handle the request
  let ctx = null;
  try {
    ctx = loadContext();
  } catch (e) {
    // context may be unavailable for some operations; plugins should handle absence
    ctx = null;
  }
  if (await dispatchPluginRoute(req, res, ctx, url)) return;
  if (req.method === "GET" && url.pathname === "/api/status") {
    return daemonJson(res, 200, daemonStatus(view));
  }
  if (req.method === "GET" && url.pathname === "/api/state") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonState(effectiveCtx, view));
  }
  if (req.method === "GET" && url.pathname === "/api/repos") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, {
      ok: true,
      view,
      repos: daemonReposForView(effectiveCtx, view).map(repo => daemonRepoState(repo, view)),
    });
  }
  if (req.method === "GET" && url.pathname === "/api/git/verify") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, {
      ok: true,
      repos: verifyGit(effectiveCtx),
    });
  }
  if (req.method === "GET" && url.pathname === "/api/plugins") {
    return daemonJson(res, 200, {
      ok: true,
      plugins: DAEMON_PLUGINS.map(p => ({
        name: p.name,
        class: p.class,
        title: p.title,
        description: p.description,
        ...(view === FULL_VIEW ? { source: p.source } : {}),
        routes: p.routes.map(r => ({ method: r.method || 'GET', path: r.path })),
      })),
    });
  }
  if (req.method === "GET" && url.pathname === "/api/cli") {
    return daemonJson(res, 200, {
      ok: true,
      version: VERSION,
      docs: "Unified CLI endpoints are available under /api/cli/*",
      endpoints: [
        "/api/cli/state",
        "/api/cli/status",
        "/api/cli/grep",
        "/api/cli/docs/summary",
        "/api/cli/docs/query",
        "/api/cli/docs/search",
        "/api/cli/docs/gaps",
        "/api/cli/docs/inspect",
        "/api/cli/concepts/list",
        "/api/cli/concepts/check",
        "/api/cli/git/verify",
        "/api/cli/continuation/list",
        "/api/cli/continuation/inspect",
      ],
    });
  }
  if (req.method === "GET" && url.pathname === "/api/cli/state") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliState(effectiveCtx, view));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/status") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliStatus(effectiveCtx, view));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/grep") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliGrep(effectiveCtx, url));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/summary") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliDocsSummary(effectiveCtx));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/query") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliDocsQuery(effectiveCtx, url, view));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/search") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliDocsSearch(effectiveCtx, url));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/gaps") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliDocsGaps(effectiveCtx, url));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/inspect") {
    const effectiveCtx = ctx || loadContext();
    const result = daemonCliDocsInspect(effectiveCtx, url);
    const status = result.ok === false
      ? (result.error === "missing_ref" ? 400 : result.error === "forbidden_public_view" ? 403 : 404)
      : 200;
    return daemonJson(res, status, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/check-mutation") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const inventory = getDaemonInventory(effectiveCtx);
    const auth = daemonResolveAuth(req, view);
    const target = url.searchParams.get("target") || url.searchParams.get("file") || "all";
    const override = parseBoolean(url.searchParams.get("override"));
    const strict = parseBoolean(url.searchParams.get("strict"));
    try {
      const result = await invokeCapability(
        "docs.check-mutation",
        { ctx: effectiveCtx, inventory, target, override, strict, view: effectiveView },
        { auth }
      );
      return daemonJson(res, result.ok === false ? 422 : 200, result);
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "check_mutation_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/cli/corpus/privacy") {
    const effectiveCtx = ctx || loadContext();
    try {
      return daemonJson(res, 200, daemonCliCorpusPrivacy(effectiveCtx));
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "privacy_check_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/cli/config/vault-catalog") {
    const effectiveCtx = ctx || loadContext();
    const key = url.searchParams.get("key") || "";
    const result = configVaultCatalog(effectiveCtx,{
      instance:url.searchParams.get("instance") || "jhn",
      key,prefix:url.searchParams.get("prefix") || "",
      limit:Number(url.searchParams.get("limit") || 100),
    });
    return daemonJson(res,result.ok ? 200 : (result.error === "invalid_vault_reference" ? 400 : 503),result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/config/hygiene-audit") {
    const effectiveCtx = ctx || loadContext();
    const result = configHygieneAudit(effectiveCtx, url.searchParams.get("instance") || "jhn");
    return daemonJson(res, result.ok === false ? 503 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/corpus/consolidate") {
    const effectiveCtx = ctx || loadContext();
    const full = parseBoolean(url.searchParams.get("full"));
    try {
      return daemonJson(res, 200, buildConsolidateReport(effectiveCtx, { quick: !full }));
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "consolidate_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/cli/embeddings/status") {
    const effectiveCtx = ctx || loadContext();
    try {
      const result = await daemonCliEmbeddingsStatus(effectiveCtx, view);
      return daemonJson(res, result.ok === false && !result.built ? 503 : 200, result);
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "embeddings_status_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/cli/docs/snippet") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, daemonCliDocsSnippet(effectiveCtx, url));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/concepts/list") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability(
      "concepts.list",
      { ctx: effectiveCtx, repo: url.searchParams.get("repo") || "all", view: effectiveView },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 404 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/concepts/check") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability(
      "concepts.check",
      { ctx: effectiveCtx, repo: url.searchParams.get("repo") || "all", view: effectiveView },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 404 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/concepts/graph") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability(
      "concepts.graph",
      { ctx: effectiveCtx, repo: url.searchParams.get("repo") || "all", view: effectiveView },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 404 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/concepts/status") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability(
      "concepts.status",
      { ctx: effectiveCtx, repo: url.searchParams.get("repo") || "all", view: effectiveView },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 404 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/concepts/ref") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability(
      "concepts.ref",
      { ctx: effectiveCtx, name: url.searchParams.get("name") || "", repo: url.searchParams.get("repo") || "all", view: effectiveView },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 404 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/git/verify") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, { ok: true, repos: verifyGit(effectiveCtx) });
  }
  if (req.method === "GET" && url.pathname === "/api/cli/continuation/list") {
    const effectiveCtx = ctx || loadContext();
    const result = daemonCliContinuationList(effectiveCtx, url);
    return daemonJson(res, result.ok === false ? 400 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/continuation/inspect") {
    const effectiveCtx = ctx || loadContext();
    const result = daemonCliContinuationInspect(effectiveCtx, url, view);
    const status = result.ok === false
      ? (result.error === "missing_id" ? 400 : 404)
      : 200;
    return daemonJson(res, status, result);
  }
  if (req.method === "GET" && url.pathname === "/api/cli/continuation/schema") {
    return daemonJson(res, 200, {
      ok: true,
      ...continuationSchema(),
      skill_hint: "continuation-handling",
      step_result_shapes: ["success", "failed", "needs_acceptance"],
    });
  }
  if (req.method === "GET" && url.pathname === "/api/agent/start") {
    const effectiveCtx = ctx || loadContext();
    const full = parseBoolean(url.searchParams.get("full"));
    // Default quick for MCP cold-start (full git/privacy audit is CLI or ?full=1).
    const quick = !full;
    try {
      const task = url.searchParams.get("task") || "";
      return daemonJson(res, 200, await buildAgentStartReport(effectiveCtx, { quick, task }));
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "agent_start_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/cli/skills") {
    return daemonJson(res, 200, daemonCliSkillsList());
  }
  if (req.method === "GET" && url.pathname === "/api/cli/skills/get") {
    const result = daemonCliSkillsGet(url);
    return daemonJson(res, result.ok ? 200 : (result.error === "missing_id" ? 400 : 404), result);
  }
  if (req.method === "GET" && url.pathname === "/api/index/status") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, sanitizeIndexStatus(await indexStatus(effectiveCtx), view));
  }
  if (req.method === "POST" && url.pathname === "/api/index/rebuild") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, await indexRebuild(effectiveCtx, { mode: "rebuild" }));
  }
  if (req.method === "POST" && url.pathname === "/api/index/update") {
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, 200, await indexRebuild(effectiveCtx, { mode: "update" }));
  }
  if (req.method === "GET" && url.pathname === "/api/index/search") {
    const effectiveCtx = ctx || loadContext();
    const q = url.searchParams.get("q") || "";
    const repo = url.searchParams.get("repo") || "all";
    const limit = parseInt(url.searchParams.get("limit"), 10) || 25;
    return daemonJson(res, 200, sanitizeIndexSearch(await indexSearch(effectiveCtx, q, { repo, limit, view }), view));
  }
  if (req.method === "GET" && url.pathname === "/api/context/health") {
    const effectiveCtx = ctx || loadContext();
    const quick = parseBoolean(url.searchParams.get("quick"));
    return daemonJson(res, 200, await contextHealth(effectiveCtx, { quick }));
  }
  if (req.method === "GET" && url.pathname === "/api/context/guide-resolve") {
    const q = url.searchParams.get("q") || "";
    const effectiveCtx = ctx || loadContext();
    const inventory = getDaemonInventory(effectiveCtx);
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const docs = visibleDocs(inventory, effectiveView);
    const result = guideResolve(q, docs, loadVisibleConcepts(effectiveCtx,effectiveView).flatMap(r=>r.concepts));
    return daemonJson(res, 200, { ok: true, query: q, view: effectiveView, resolution: result });
  }
  if (req.method === "GET" && url.pathname === "/api/context/locate") {
    const subject = url.searchParams.get("subject") || "";
    const intent = url.searchParams.get("intent") || null;
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const result = await invokeCapability("corpus.locate", { ctx: effectiveCtx, subject, intent, view: effectiveView }, { auth });
    return daemonJson(res, 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/context/orient") {
    const query = url.searchParams.get("q") || url.searchParams.get("query") || "";
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const max_seeds = Number.parseInt(url.searchParams.get("max_seeds") || "", 10);
    const max_hops = Number.parseInt(url.searchParams.get("max_hops") || "", 10);
    const max_nodes = Number.parseInt(url.searchParams.get("max_nodes") || "", 10);
    const result = await invokeCapability(
      "corpus.orient",
      {
        ctx: effectiveCtx,
        query,
        view: effectiveView,
        max_seeds: Number.isInteger(max_seeds) ? max_seeds : null,
        max_hops: Number.isInteger(max_hops) ? max_hops : null,
        max_nodes: Number.isInteger(max_nodes) ? max_nodes : null,
      },
      { auth }
    );
    return daemonJson(res, result.ok === false ? 400 : 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/ops/emit-static") {
    const effectiveCtx = ctx || loadContext();
    const proj = emitStaticProjection(effectiveCtx);
    return daemonJson(res, 200, { ok: true, projection: proj });
  }
  if (req.method === "GET" && url.pathname === "/api/ops/publish-registry") {
    const effectiveCtx = ctx || loadContext();
    const reg = publishRegistry(effectiveCtx);
    return daemonJson(res, 200, { ok: true, registry: reg });
  }
  if (req.method === "GET" && url.pathname === "/api/ops/nav-benchmark") {
    const bench = runNavigationBenchmark();
    return daemonJson(res, 200, { ok: true, benchmark: bench });
  }
  if (req.method === "GET" && url.pathname === "/api/ops/orient-benchmark") {
    const effectiveCtx = ctx || loadContext();
    const effectiveView = resolveEffectiveView(view, url.searchParams.get("view"));
    const auth = daemonResolveAuth(req, view);
    const bench = await runOrientationBenchmark(
      (question, policy) =>
        invokeCapability(
          "corpus.orient",
          {
            ctx: effectiveCtx,
            query: question,
            view: effectiveView,
            max_seeds: policy.max_seeds,
            max_hops: policy.max_hops,
            max_nodes: policy.max_nodes,
          },
          { auth }
        ),
      ORIENT_REALITY_FIXTURES
    );
    return daemonJson(res, 200, { ok: true, benchmark: bench });
  }
  if (req.method === "POST" && url.pathname === "/api/ops/continuations/resolve") {
    // Full-view only (removed from PUBLIC_DAEMON_POST_ROUTES). Real CLI resolve path.
    const body = await parseJsonBody(req);
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, ...daemonHttpContinuationResolve(effectiveCtx, body));
  }
  if (req.method === "POST" && url.pathname === "/api/ops/continuations/emit") {
    const body = await parseJsonBody(req);
    const effectiveCtx = ctx || loadContext();
    return daemonJson(res, ...daemonHttpContinuationEmit(effectiveCtx, body));
  }
  if (req.method === "POST" && url.pathname === "/api/ops/issues/sync") {
    const body = await parseJsonBody(req);
    const effectiveCtx = ctx || loadContext();
    try {
      const result = syncIssuePackets(effectiveCtx, {
        repoArg: body?.repo || "all",
        state: body?.state || "all",
        limit: boundedInteger(body?.limit, 100, 1, 100),
      });
      return daemonJson(res, 200, { ok: true, ...result });
    } catch (error) {
      return daemonJson(res, 500, { ok: false, error: "issues_sync_failed", message: error.message });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/ops/concepts/init") {
    // First write route to enforce governance in the core (invokeCapability)
    // rather than trusting loopback alone, per the "one key, two lockers"
    // gatekeeper design -- unlike the three legacy mutate routes above,
    // which predate this and are intentionally left as-is.
    const body = await parseJsonBody(req);
    const effectiveCtx = ctx || loadContext();
    const auth = daemonResolveAuth(req, view);
    try {
      const result = await invokeCapability("concepts.init", { ctx: effectiveCtx, repo: body?.repo || "" }, { auth });
      return daemonJson(res, result.ok === false ? 400 : 200, result);
    } catch (error) {
      const status = error.error_class === "tier_forbidden" ? 403 : 500;
      return daemonJson(res, status, { ok: false, error: error.error_class || "concepts_init_failed", message: error.message });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/context/search") {
    const effectiveCtx = ctx || loadContext();
    const result = await contextSearch(effectiveCtx, url.searchParams.get("q") || "", {
      repo: url.searchParams.get("repo") || "all",
      limit: boundedInteger(url.searchParams.get("limit"), 10, 1, 50),
      view,
      mode: url.searchParams.get("mode") || "keyword",
      includeText: parseBoolean(url.searchParams.get("include_text")),
    });
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "GET" && url.pathname === "/api/context/pack") {
    const effectiveCtx = ctx || loadContext();
    const format = url.searchParams.get("format") || "json";
    const result = await contextPack(effectiveCtx, url.searchParams.get("q") || "", {
      repo: url.searchParams.get("repo") || "all",
      budget: boundedInteger(url.searchParams.get("budget"), DEFAULT_CONTEXT_BUDGET, 256, MAX_CONTEXT_BUDGET),
      limit: boundedInteger(url.searchParams.get("limit"), 12, 1, 50),
      view,
      mode: url.searchParams.get("mode") || "keyword",
    });
    if (format === "markdown" && result.ok) return daemonText(res, 200, contextPackMarkdown(result), "text/markdown; charset=utf-8");
    if (format !== "json" && format !== "markdown") {
      return daemonJson(res, 400, { ok: false, error: "invalid_format", allowed: ["json", "markdown"] });
    }
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "POST" && url.pathname === "/api/context/pack-batch") {
    const effectiveCtx = ctx || loadContext();
    let payload;
    try {
      payload = await readJsonRequestBody(req, { maxBytes: 256 * 1024 });
    } catch (error) {
      const status = error.message === "request_body_too_large" ? 413 : 400;
      return daemonJson(res, status, { ok: false, error: error.message });
    }
    const queries = Array.isArray(payload.queries)
      ? payload.queries.map(item => String(item || "").trim()).filter(Boolean).slice(0, 12)
      : [];
    if (!queries.length) return daemonJson(res, 400, { ok: false, error: "missing_queries" });
    const result = await contextPackBatch(effectiveCtx, queries, {
      repo: payload.repo || "all",
      budget: boundedInteger(payload.budget, DEFAULT_CONTEXT_BUDGET, 256, MAX_CONTEXT_BUDGET),
      limit: boundedInteger(payload.limit, 12, 1, 50),
      view,
      mode: payload.mode || "keyword",
    });
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "GET" && url.pathname === "/api/context/doc") {
    const effectiveCtx = ctx || loadContext();
    const result = contextDocument(effectiveCtx, url.searchParams.get("ref") || "", view);
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "GET" && url.pathname === "/api/context/lines") {
    const effectiveCtx = ctx || loadContext();
    const result = contextLines(effectiveCtx, url.searchParams.get("ref") || "", {
      start: url.searchParams.get("start"),
      end: url.searchParams.get("end"),
      revision: url.searchParams.get("revision"),
      view,
    });
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "GET" && url.pathname === "/api/context/explain") {
    const effectiveCtx = ctx || loadContext();
    const result = await contextExplain(effectiveCtx, url.searchParams.get("result_id") || "", view);
    return daemonJson(res, result.ok ? 200 : contextErrorStatus(result), result);
  }
  if (req.method === "GET" && url.pathname === "/api/views/snapshot") {
    const effectiveCtx = ctx || loadContext();
    const limit = parseInt(url.searchParams.get("limit"), 10) || 12;
    const includeRemote = parseBoolean(url.searchParams.get("include_remote"));
    const noStoreProbe = parseBoolean(url.searchParams.get("no_store_probe"));
    return daemonJson(res, 200, await buildViewsSnapshot(effectiveCtx, {
      limit,
      skipRemote: !includeRemote,
      probeStore: !noStoreProbe,
    }));
  }
  if (req.method === "GET" && url.pathname === "/api/cli/code/search") {
    const effectiveCtx = ctx || loadContext();
    const result = codeSearchReport(effectiveCtx, {
      repoArg: url.searchParams.get("repo") || "cogentia",
      query: url.searchParams.get("q") || "",
      limit: boundedInteger(url.searchParams.get("limit"), 20, 1, 50), view,
      strategy: url.searchParams.get("strategy") || "local",
    });
    return daemonJson(res, result.ok ? 200 : (result.error === "repository_not_visible" ? 403 : 400), result);
  }
  if (req.method === "GET" && url.pathname === "/api/issues/list") {
    const effectiveCtx = ctx || loadContext();
    const result = issueListReport(effectiveCtx, {
      repoArg: url.searchParams.get("repo") || "all",
      state: url.searchParams.get("state") || "open",
      limit: boundedInteger(url.searchParams.get("limit"), 25, 1, 100),
      view,
    });
    return daemonJson(res, result.ok ? 200 : (result.error === "repository_not_visible" ? 403 : 502), result);
  }
  if (req.method === "GET" && url.pathname === "/api/work/graph") {
    const scope = url.searchParams.get("scope") || "public";
    const caller = workGraphCallerAuth(req,view);
    const auth = view === FULL_VIEW && daemonHasAdminToken(req) && caller.lockers.private.read !== true
      ? {...caller,lockers:{...caller.lockers,private:{...caller.lockers.private,read:true}}} : caller;
    const options = {scope,detail:url.searchParams.get("detail")||"summary",
      id:url.searchParams.get("id"),direction:url.searchParams.get("direction"),
      depth:boundedInteger(url.searchParams.get("depth"),4,0,20),
      refresh:parseBoolean(url.searchParams.get("refresh")) && (caller.allowMutate || daemonHasAdminToken(req))};
    try {
      const result=await invokeCapability("work.graph.read",{ctx:ctx||loadContext(),options},{auth});
      return daemonJson(res,result.ok?200:404,result);
    } catch(error) {
      return daemonJson(res,error.error_class==="tier_forbidden"?403:400,{ok:false,error:error.error_class||"work_graph_read_failed"});
    }
  }
  if (req.method === "POST" && url.pathname === "/api/ops/work/graph") {
    const auth=workGraphCallerAuth(req,view);
    if(!auth.allowMutate || (auth.auth==="admin"&&!daemonHasAdminToken(req)))
      return daemonJson(res,403,{ok:false,error:"tier_forbidden"});
    try {
      const declaration=await parseJsonBody(req);
      const result=await invokeCapability("work.graph.write",{ctx:ctx||loadContext(),declaration},{auth});
      return daemonJson(res,200,result);
    }catch(error){
      return daemonJson(res,error.error_class==="tier_forbidden"?403:400,
        {ok:false,error:error.error_class||"work_graph_write_failed",message:error.message});
    }
  }
  if (req.method === "GET" && url.pathname === "/api/issues/graph") {
    const effectiveCtx = ctx || loadContext();
    const result = issueGraphReport(effectiveCtx, {
      repoArg: url.searchParams.get("repo") || "all",
      state: url.searchParams.get("state") || "open",
      limit: boundedInteger(url.searchParams.get("limit"), 25, 1, 100),
      view,
    });
    return daemonJson(res, 200, result);
  }
  if (req.method === "GET" && url.pathname === "/api/agent/health") {
    return daemonJson(res, 200, await cogentiaAgentHealth(view));
  }
  if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
    const effectiveCtx = ctx || loadContext();
    return daemonChatCompletions(req, res, effectiveCtx, view);
  }
  return daemonJson(res, 404, {
    ok: false,
    error: "not_found",
    path: url.pathname,
  });
}

async function cogentiaAgentHealth(view = PUBLIC_VIEW) {
  try {
    const ai_router = await aiRouterHealth();
    return {
      ok: true,
      service: "cogentia-agent-gateway",
      public: true,
      version: VERSION,
      ai_router: view === FULL_VIEW ? ai_router : sanitizeAiRouterHealth(ai_router),
    };
  } catch (error) {
    return {
      ok: false,
      service: "cogentia-agent-gateway",
      public: true,
      version: VERSION,
      ai_router: {
        ok: false,
        available: false,
        error: "ai_router_config_error",
        ...(view === FULL_VIEW ? { message: error.message } : {}),
      },
    };
  }
}

function sanitizeAiRouterHealth(health) {
  return {
    ok: Boolean(health.ok),
    available: Boolean(health.available),
    service: health.service || "ai-router",
    status: Number(health.status || 0),
    router: health.router ? { loopback: Boolean(health.router.loopback) } : undefined,
    capabilities: health.capabilities || {},
    chat: health.chat
      ? { available: Boolean(health.chat.available), reason: health.chat.reason || undefined }
      : undefined,
    embeddings: health.embeddings
      ? { available: Boolean(health.embeddings.available), reason: health.embeddings.reason || undefined }
      : undefined,
    llm: health.llm,
    mode: health.mode || undefined,
    error: health.error || undefined,
  };
}

function aiRouterChatReady(health) {
  if (!health || !health.available) return false;
  if (health.chat && Object.hasOwn(health.chat, "available")) return Boolean(health.chat.available);
  if (health.capabilities && health.capabilities.chat_completions === false) return false;
  return true;
}

async function daemonChatCompletions(req, res, ctx, view = PUBLIC_VIEW) {
  let payload;
  try {
    payload = await readJsonRequestBody(req, { maxBytes: 1024 * 1024 });
  } catch (error) {
    return daemonJson(res, error.message === "request_body_too_large" ? 413 : 400, {
      error: {
        type: "invalid_request_error",
        message: error.message === "request_body_too_large" ? "Request body is too large" : "Request body must be valid JSON",
      },
    });
  }
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const query = lastUserMessage(messages);
  if (!query) {
    return daemonJson(res, 400, {
      error: {
        type: "invalid_request_error",
        message: "messages must include a non-empty user message",
      },
    });
  }

  const cogentiaOptions = payload.cogentia && typeof payload.cogentia === "object" ? payload.cogentia : {};
  const metadata = payload.metadata && typeof payload.metadata === "object" ? payload.metadata : {};
  const contextEnabled = cogentiaOptions.context !== false && cogentiaOptions.context !== "none";

  // Fail-fast when Magistral/router reports no chat LLM (llm:false, router_only, …).
  const routerHealth = await aiRouterHealth().catch(error => ({
    ok: false,
    available: false,
    error: "ai_router_config_error",
    message: error.message,
    chat: { available: false, reason: "ai_router_config_error" },
  }));
  if (!aiRouterChatReady(routerHealth)) {
    const chatError = {
      type: "ai_router_chat_unavailable",
      message: routerHealth.chat?.reason || routerHealth.error || "AI router has no chat/LLM capability",
    };
    if (!contextEnabled) {
      return daemonJson(res, 503, {
        error: chatError,
        cogentia_context: {
          ok: true,
          query,
          strategy: "context-disabled",
          retrieval_policy_version: "context-disabled",
          source_ids: [],
          sources: [],
          warnings: ["ai_router_chat_unavailable"],
        },
      });
    }
    const pack = await contextPack(ctx, query, {
      repo: String(cogentiaOptions.repo || metadata.repo || "all"),
      budget: boundedInteger(cogentiaOptions.budget || metadata.budget, DEFAULT_CONTEXT_BUDGET, 256, MAX_CONTEXT_BUDGET),
      limit: boundedInteger(cogentiaOptions.limit || metadata.limit, 8, 1, 20),
      view,
      mode: String(cogentiaOptions.mode || metadata.mode || "hybrid"),
    });
    return daemonJson(res, 503, {
      error: chatError,
      cogentia_context: pack?.ok
        ? summarizePackForChat(pack)
        : { ok: false, query, error: pack?.error || "context_error", warnings: ["ai_router_chat_unavailable"] },
    });
  }

  if (!contextEnabled) {
    if (!isContextDisabledChatAllowed(metadata)) {
      return daemonJson(res, 400, {
        error: {
          type: "invalid_request_error",
          message: "Disabling Cogentia context is reserved for explicit internal planner calls.",
        },
      });
    }
    const visibleModel = String(payload.model || "cogentia-corpus");
    const routerModel = process.env.COGENTIA_CHAT_MODEL
      || (visibleModel === "cogentia" || visibleModel === "cogentia-corpus" || visibleModel === "fractavolta-guide" ? "magistral" : visibleModel);
    const routerPayload = {
      ...payload,
      model: routerModel,
      stream: false,
      messages: messages.map(message => ({
        role: ["system", "user", "assistant", "tool"].includes(message?.role) ? message.role : "user",
        content: typeof message?.content === "string" ? message.content : JSON.stringify(message?.content ?? ""),
      })),
    };
    delete routerPayload.cogentia;
    delete routerPayload.metadata;

    const routed = await createAiRouterClient().chatCompletions(routerPayload);
    const context = {
      ok: true,
      query,
      strategy: "context-disabled",
      retrieval_policy_version: "context-disabled",
      source_ids: [],
      sources: [],
      warnings: ["Cogentia context retrieval was explicitly disabled for this router call."],
    };
    if (!routed.ok) {
      return daemonJson(res, 502, {
        error: {
          type: routed.error || "ai_router_error",
          message: routed.message || "AI router failed",
        },
        cogentia_context: context,
      });
    }
    const response = normalizeChatCompletion(routed.body, {
      model: visibleModel,
      context,
    });
    if (payload.stream === true) return streamChatCompletion(res, response);
    return daemonJson(res, 200, response);
  }
  const pack = await contextPack(ctx, query, {
    repo: String(cogentiaOptions.repo || metadata.repo || "all"),
    budget: boundedInteger(cogentiaOptions.budget || metadata.budget, DEFAULT_CONTEXT_BUDGET, 256, MAX_CONTEXT_BUDGET),
    limit: boundedInteger(cogentiaOptions.limit || metadata.limit, 8, 1, 20),
    view,
    mode: String(cogentiaOptions.mode || metadata.mode || "hybrid"),
  });
  if (!pack.ok) {
    return daemonJson(res, contextErrorStatus(pack), {
      error: {
        type: "context_error",
        message: pack.error || "Context retrieval failed",
      },
      cogentia_context: { ok: false, query, error: pack.error || "context_error" },
    });
  }

  const visibleModel = String(payload.model || "cogentia-corpus");
  const routerModel = process.env.COGENTIA_CHAT_MODEL
    || (visibleModel === "cogentia" || visibleModel === "cogentia-corpus" || visibleModel === "fractavolta-guide" ? "magistral" : visibleModel);
  const routerPayload = {
    ...payload,
    model: routerModel,
    stream: false,
    messages: buildGroundedChatMessages(messages, pack),
  };
  delete routerPayload.cogentia;
  delete routerPayload.metadata;

  const routed = await createAiRouterClient().chatCompletions(routerPayload);
  if (!routed.ok) {
    return daemonJson(res, 502, {
      error: {
        type: routed.error || "ai_router_error",
        message: routed.message || "AI router failed",
      },
      cogentia_context: summarizePackForChat(pack),
    });
  }

  const response = normalizeChatCompletion(routed.body, {
    model: visibleModel,
    context: summarizePackForChat(pack),
  });
  if (payload.stream === true) return streamChatCompletion(res, response);
  return daemonJson(res, 200, response);
}

function isContextDisabledChatAllowed(metadata = {}) {
  return new Set(["guide_planner"]).has(String(metadata.purpose || ""));
}

function buildGroundedChatMessages(messages, pack) {
  return [
    {
      role: "system",
      content: [
        "You are Cogentia's corpus agent.",
        "Answer the user's question using the supplied Cogentia context.",
        "Cite source_id values in square brackets when making corpus-grounded claims.",
        "If the supplied context is insufficient, say what is missing.",
        "Do not invent private or unprovided context.",
      ].join("\n"),
    },
    {
      role: "system",
      content: contextPackMarkdown(pack),
    },
    ...messages.map(message => ({
      role: ["system", "user", "assistant", "tool"].includes(message?.role) ? message.role : "user",
      content: typeof message?.content === "string" ? message.content : JSON.stringify(message?.content ?? ""),
    })),
  ];
}

function normalizeChatCompletion(body, options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const completion = body && typeof body === "object" ? body : {};
  const id = completion.id || `chatcmpl_cogentia_${sha256(`${now}:${options.context?.pack_hash || ""}`).slice(0, 16)}`;
  const choices = Array.isArray(completion.choices) && completion.choices.length
    ? completion.choices
    : [{ index: 0, message: { role: "assistant", content: extractAssistantContent(completion) }, finish_reason: "stop" }];
  return {
    ...completion,
    id,
    object: "chat.completion",
    created: Number(completion.created || now),
    model: options.model || completion.model || "cogentia-corpus",
    choices,
    cogentia_context: options.context,
  };
}

function extractAssistantContent(completion) {
  return String(
    completion?.choices?.[0]?.message?.content
    || completion?.choices?.[0]?.text
    || completion?.content
    || ""
  );
}

function summarizePackForChat(pack) {
  return {
    ok: true,
    query: pack.query,
    pack_hash: pack.pack_hash,
    index_hash: pack.index_hash,
    retrieval_policy_version: pack.retrieval_policy_version,
    source_ids: pack.sources.map(source => source.source_id),
    sources: pack.sources,
    warnings: pack.warnings,
  };
}

function streamChatCompletion(res, response) {
  daemonSse(res);
  const choice = response.choices?.[0] || {};
  const content = String(choice.message?.content || choice.text || "");
  const base = {
    id: response.id,
    object: "chat.completion.chunk",
    created: response.created,
    model: response.model,
  };
  writeSse(res, {
    ...base,
    choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
    cogentia_context: response.cogentia_context,
  });
  for (const chunk of chunkText(content, 240)) {
    writeSse(res, {
      ...base,
      choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }],
    });
  }
  writeSse(res, {
    ...base,
    choices: [{ index: 0, delta: {}, finish_reason: choice.finish_reason || "stop" }],
  });
  res.write("data: [DONE]\n\n");
  res.end();
}

function writeSse(res, value) {
  res.write(`data: ${JSON.stringify(value)}\n\n`);
}

function chunkText(text, maxChars) {
  const chunks = [];
  let rest = String(text || "");
  while (rest.length > maxChars) {
    let index = rest.lastIndexOf(" ", maxChars);
    if (index < Math.floor(maxChars / 2)) index = maxChars;
    chunks.push(rest.slice(0, index));
    rest = rest.slice(index).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function lastUserMessage(messages) {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message?.role === "user" && typeof message.content === "string" && message.content.trim()) return message.content.trim();
  }
  return "";
}

function daemonStatus(view = PUBLIC_VIEW) {
  const status = {
    ok: true,
    service: "cogentia-local",
    version: VERSION,
    ...(daemonSourceAtStartup ? {source_at_startup:daemonSourceAtStartup} : {}),
  };
  if (view === FULL_VIEW) {
    status.pid = process.pid;
    status.cwd = process.cwd();
  }
  return status;
}
function daemonState(ctx, view = PUBLIC_VIEW) {
  const state = {
    ok: true,
    version: VERSION,
    view,
    repos: daemonReposForView(ctx, view).map(repo => daemonRepoState(repo, view)),
  };
  if (view === FULL_VIEW) {
    state.registry = ctx.configPath;
    state.registry_root = ctx.registryRoot;
  }
  return state;
}

function daemonReposForView(ctx, view = PUBLIC_VIEW) {
  if (view === FULL_VIEW) return ctx.repos;
  return ctx.repos.filter(repo => repoVisibility(repo) === "public" && repoPublicPresence(repo) === "full");
}

function daemonRepoState(repo, view = PUBLIC_VIEW) {
  const state = {
    name: repo.name,
    branch: repo.branch,
    exists: fs.existsSync(repo.path),
    visibility: repoVisibility(repo),
    public_presence: repoPublicPresence(repo),
    github: repo.github_full_name || "",
  };
  if (view === FULL_VIEW) {
    state.path = repo.path;
    state.policy = repo.policy;
  }
  return state;
}
function daemonHeaders(res, extra = {}) {
  const headers = {
    Server: "Cogentia-Context",
    Link: '</service-info>; rel="describedby"; type="application/json"',
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Methods": (res?.cogentiaView === FULL_VIEW || res?.cogentiaPublicPostAllowed) ? "GET, POST, OPTIONS" : "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Cogentia-Entry, X-Cogentia-Admin-Token",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  };
  if (res?.cogentiaOrigin) {
    headers["Access-Control-Allow-Origin"] = res.cogentiaOrigin;
    headers.Vary = "Origin";
  }
  return headers;
}

function daemonServiceInfo() {
  return {
    protocol: "cogentia.service-identity/v1",
    service: { id: "cogentia-context", role: "corpus-context-retrieval" },
    instance: {
      id: process.env.COGENTIA_SERVICE_INSTANCE_ID || "local:cogentia-context",
      environment: process.env.NODE_ENV || "development",
    },
    interfaces: [
      { href: "/api/context/health", protocol: "cogentia-context/v1" },
      { href: "/api/context/pack", protocol: "cogentia-context/v1" },
    ],
  };
}
function parseJsonBody(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function daemonJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, daemonHeaders(res, extraHeaders));
  res.end(`${JSON.stringify(body, null, 2)}\n`);
}

function daemonText(res, status, body, contentType) {
  res.writeHead(status, daemonHeaders(res, { "Content-Type": contentType }));
  res.end(body.endsWith("\n") ? body : `${body}\n`);
}

function daemonSse(res) {
  res.writeHead(200, daemonHeaders(res, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Connection": "keep-alive",
  }));
}

function readJsonRequestBody(req, options = {}) {
  const maxBytes = Number(options.maxBytes || 1024 * 1024);
  return new Promise((resolve, reject) => {
    let body = "";
    let bytes = 0;
    req.setEncoding("utf8");
    req.on("data", chunk => {
      bytes += Buffer.byteLength(chunk, "utf8");
      if (bytes > maxBytes) {
        reject(new Error("request_body_too_large"));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on("end", () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

function daemonRequestView(req, url) {
  const headerEntry = String(req.headers["x-cogentia-entry"] || "").trim().toLowerCase();
  if (headerEntry === PUBLIC_VIEW) return PUBLIC_VIEW;
  const envView = normalizeDaemonView(process.env.COGENTIA_DAEMON_VIEW || "");
  if (envView === PUBLIC_VIEW) return PUBLIC_VIEW;
  if (envView === FULL_VIEW) return FULL_VIEW;
  const queryView = normalizeDaemonView(url.searchParams.get("view"));
  if (queryView !== FULL_VIEW) return PUBLIC_VIEW;
  if (daemonIsLoopback(req) || daemonHasAdminToken(req)) return FULL_VIEW;
  return PUBLIC_VIEW;
}

/**
 * Clamp a per-route content-visibility choice to what the daemon already
 * authenticated for this request. `daemonView` (public|full) comes from
 * daemonRequestView -- it is the only thing loopback/admin-token checks
 * ever produce. A route may let an already-`full` caller narrow their own
 * view (e.g. ?view=public for testing) or pick `private` (everything but
 * secret); a `public` caller's requested view is always ignored, never
 * escalated. Never resolve content visibility from req.url alone.
 */
function resolveEffectiveView(daemonView, requestedView) {
  return daemonView === FULL_VIEW ? normalizeView(requestedView || PRIVATE_VIEW) : PUBLIC_VIEW;
}

/**
 * Resolve the caller's lockers grant for one daemon request, so any
 * capability-backed route (invokeCapability) can enforce governance in the
 * core -- not only inside the separate MCP process. Reuses the same
 * credentials (admin token via `daemonHasAdminToken`/`daemonView`, JHN
 * attestation via COGENTIA_MCP_JHN_*) that already mean something to MCP;
 * "one key" works the same way whether it arrives through MCP's headers or
 * is presented straight to the daemon.
 */
function daemonResolveAuth(req, daemonView) {
  const staticAllowMutate =
    daemonView === FULL_VIEW &&
    /^(1|true|yes)$/i.test(String(process.env.COGENTIA_MCP_ALLOW_MUTATE || "").trim());
  return resolveCallerAuth(process.env, {
    headers: req.headers,
    view: daemonView,
    staticAllowMutate,
  });
}

/**
 * The CLI's own auth context: a human (or a process the human already
 * trusts, e.g. gh/git credentials on this machine) is the trust root here,
 * same as every existing write command (corpus apply, classify apply, ...)
 * which requires no token today. One fixed, fully-open grant -- no per-call
 * resolution needed.
 */
const CLI_TRUSTED_AUTH = {
  allowMutate: true,
  auth: "admin",
  actor: "cli:local",
  reason: "cli_trusted_local",
  lockers: { public: { read: true, write: true }, private: { read: true, write: true } },
};

function normalizeDaemonView(view) {
  const clean = String(view || "").trim().toLowerCase();
  if (clean === PUBLIC_VIEW) return PUBLIC_VIEW;
  if (clean === FULL_VIEW || clean === PRIVATE_VIEW || clean === "admin") return FULL_VIEW;
  return "";
}

function daemonPublicApiBlocked(req, url, view) {
  if (view === FULL_VIEW) return false;
  if (req.method === "OPTIONS") return false;
  if (!url.pathname.startsWith("/api/")) return false;
  if (req.method === "POST" && PUBLIC_DAEMON_POST_ROUTES.has(url.pathname)) return false;
  // Co-located MCP (127.0.0.1) may hit mutate routes; MCP enforces JHN/admin attestation.
  if (
    req.method === "POST"
    && daemonIsLoopback(req)
    && DAEMON_LOOPBACK_POST_ROUTES.has(url.pathname)
  ) {
    return false;
  }
  if (
    req.method === "GET"
    && daemonIsLoopback(req)
    && DAEMON_LOOPBACK_GET_ROUTES.has(url.pathname)
    && String(req.headers[DAEMON_PRIVATE_READ_HEADER] || "").trim() === "attested"
  ) {
    return false;
  }
  return req.method !== "GET" || !PUBLIC_DAEMON_GET_ROUTES.has(url.pathname);
}

function daemonForbiddenPublicView(pathname) {
  return {
    ok: false,
    error: "forbidden_public_view",
    path: pathname,
    hint: "Full access requires localhost, explicit daemon configuration, or a valid admin token.",
  };
}

function daemonIsLoopback(req) {
  const address = String(req.socket?.remoteAddress || "").toLowerCase();
  return address === "127.0.0.1" || address === "::1" || address.startsWith("::ffff:127.");
}

function daemonHasAdminToken(req) {
  const expected = String(process.env.COGENTIA_ADMIN_TOKEN || "");
  if (!expected) return false;
  const authorization = String(req.headers.authorization || "");
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
  const supplied = bearer || String(req.headers["x-cogentia-admin-token"] || "");
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

function daemonCorsOrigin(req) {
  const configured = String(process.env.COGENTIA_CORS_ORIGIN || "").trim();
  const origin = String(req.headers.origin || "").trim();
  if (!configured || !origin) return "";
  const allowed = configured.split(",").map(value => value.trim()).filter(Boolean);
  return allowed.includes(origin) ? origin : "";
}

function daemonRateLimitWindowMs() {
  return boundedInteger(process.env.COGENTIA_RATE_LIMIT_WINDOW_MS, 60000, 1000, 3600000);
}

function daemonRateLimitAllows(req) {
  const max = boundedInteger(process.env.COGENTIA_RATE_LIMIT_MAX, 60, 1, 100000);
  const windowMs = daemonRateLimitWindowMs();
  const now = Date.now();
  const key = daemonClientIp(req);
  const current = daemonRateLimits.get(key);
  if (!current || now - current.started >= windowMs) {
    daemonRateLimits.set(key, { started: now, count: 1 });
    if (daemonRateLimits.size > 10000) {
      for (const [ip, entry] of daemonRateLimits) {
        if (now - entry.started >= windowMs) daemonRateLimits.delete(ip);
      }
    }
    return true;
  }
  current.count++;
  return current.count <= max;
}

function daemonClientIp(req) {
  const remote = String(req.socket?.remoteAddress || "unknown");
  const entry = String(req.headers["x-cogentia-entry"] || "").trim().toLowerCase();
  if (entry === PUBLIC_VIEW && daemonIsLoopback(req)) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded && forwarded.length <= 64 && /^[0-9a-f:.]+$/i.test(forwarded)) return forwarded;
  }
  return remote;
}

function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(parsed, max)) : fallback;
}

function contextErrorStatus(result) {
  if (["missing_query", "missing_ref", "invalid_range", "invalid_mode", "invalid_revision"].includes(result.error)) return 400;
  if (["document_not_found", "result_not_found"].includes(result.error)) return 404;
  if (["forbidden_document", "full_view_not_authorized"].includes(result.error)) return 403;
  if (result.error === "semantic_continuation_required") return result.continuation_emitted ? 202 : 409;
  if (["semantic_query_requires_admission","semantic_query_cache_miss"].includes(result.error)) return 409;
  if (result.error === "semantic_not_available") return 501;
  return 503;
}

function sanitizeIndexStatus(status, view = PUBLIC_VIEW) {
  if (view === FULL_VIEW) return status;
  const {
    path: _path,
    registry: _registry,
    documents: _documents,
    chunks: _chunks,
    edges: _edges,
    documents_public,
    searchable_public,
    error: _error,
    ...safe
  } = status || {};
  return {
    ...safe,
    documents: documents_public || 0,
    chunks: searchable_public || 0,
    searchable_public: searchable_public || 0,
    ...(status?.ok === false ? { error: status.code || "index_unavailable" } : {}),
    view: PUBLIC_VIEW,
  };
}

function sanitizeIndexSearch(result, view = PUBLIC_VIEW) {
  if (view === FULL_VIEW) return result;
  const { path: _path, message: _message, ...safe } = result || {};
  if (safe.ok === false) safe.error = safe.code || "index_search_failed";
  return { ...safe, view: PUBLIC_VIEW };
}

function parseBoolean(value) {
  return value !== null && ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function daemonCliState(ctx, view = PUBLIC_VIEW) {
  return daemonState(ctx, view);
}

function daemonCliStatus(ctx, view = PUBLIC_VIEW) {
  const inventory = getDaemonInventory(ctx);
  const git = verifyGit(ctx);
  const rows = daemonReposForView(ctx, view).map(repo => {
    const docs = visibleDocs(inventory, PUBLIC_VIEW).filter(d => d.repo === repo.name);
    const unindexed = docs.filter(isIndexGap).length;
    const g = git.find(x => x.repo === repo.name);
    return {
      repo: repo.name,
      branch: repo.branch,
      docs: docs.length,
      unindexed,
      dirty: g.dirty_count,
      ahead: g.ahead,
      behind: g.behind,
    };
  });
  const result = {
    ok: true,
    view,
    rows,
  };
  if (view === FULL_VIEW) {
    result.registry = ctx.configPath;
    result.registry_root = ctx.registryRoot;
  }
  return result;
}

function daemonCliGrep(ctx, url) {
  const inventory = getDaemonInventory(ctx);
  const q = url.searchParams.get('q') || '';
  const repo = url.searchParams.get('repo') || 'all';
  const limit = parseInt(url.searchParams.get('limit'), 10) || 25;
  const includeGenerated = parseBoolean(url.searchParams.get('include-generated'));
  return daemonCliDocsSearchFromInventory(inventory, q, repo, limit, includeGenerated);
}

function daemonCliDocsSummary(ctx) {
  const inventory = getDaemonInventory(ctx);
  return docSummary(inventory, PUBLIC_VIEW);
}

function daemonCliDocsQuery(ctx, url, daemonView = PUBLIC_VIEW) {
  const inventory = getDaemonInventory(ctx);
  const filter = {
    repo: url.searchParams.get('repo') || 'all',
    view: resolveEffectiveView(daemonView, url.searchParams.get('view')),
    role: url.searchParams.get('role') || 'all',
    q: url.searchParams.get('q') || '',
    notIndexed: parseBoolean(url.searchParams.get('not-indexed')),
    includeIgnored: parseBoolean(url.searchParams.get('include-ignored')),
    sort: url.searchParams.get('sort') || 'updated',
    limit: parseInt(url.searchParams.get('limit'), 10) || null,
  };
  const docs = filterDocuments(inventory.documents, filter, inventory).map(d => sanitizeDoc(d, inventory, filter.view));
  return { ok: true, filter, count: docs.length, documents: docs };
}

function daemonCliDocsSearch(ctx, url) {
  const inventory = getDaemonInventory(ctx);
  const q = url.searchParams.get('q') || '';
  const repo = url.searchParams.get('repo') || 'all';
  const limit = parseInt(url.searchParams.get('limit'), 10) || 25;
  const includeGenerated = parseBoolean(url.searchParams.get('include-generated'));
  return daemonCliDocsSearchFromInventory(inventory, q, repo, limit, includeGenerated);
}

function daemonCliDocsSearchFromInventory(inventory, q, repo, limit, includeGenerated) {
  if (!q) return { ok: false, error: 'missing_query' };
  const needle = q.toLowerCase();
  const docs = inventory.documents
    .filter(d => canSeeDoc(d, PUBLIC_VIEW))
    .filter(d => includeGenerated || !isGeneratedNavigationDoc(d))
    .filter(d => repo === 'all' || d.repo === repo)
    .sort(compareDocs('repo'));
  const matches = [];
  for (const doc of docs) {
    const lines = readFileIfExists(doc.full_path).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].toLowerCase().includes(needle)) continue;
      matches.push({
        repo: doc.repo,
        path: doc.rel,
        title: doc.title,
        line: i + 1,
        snippet: snippet(lines, i),
        github_url: `${doc.github_url}#L${i + 1}`,
      });
      if (matches.length >= limit) break;
    }
    if (matches.length >= limit) break;
  }
  return { ok: true, query: q, repo, include_generated: includeGenerated, count: matches.length, matches };
}

function daemonCliDocsGaps(ctx, url = new URL("http://local/")) {
  const inventory = getDaemonInventory(ctx);
  const repo = url.searchParams?.get?.("repo") || "all";
  const limit = Math.min(Math.max(parseInt(url.searchParams?.get?.("limit"), 10) || 100, 1), 500);
  let docs = visibleDocs(inventory, PUBLIC_VIEW)
    .filter(isIndexGap)
    .filter((d) => repo === "all" || d.repo === repo)
    .sort(compareDocs("repo"))
    .map((d) => sanitizeDoc(d, inventory, PUBLIC_VIEW));
  const total = docs.length;
  docs = docs.slice(0, limit);
  return {
    ok: true,
    protocol: "cogentia.docs_gaps.v1",
    view: PUBLIC_VIEW,
    repo,
    count: docs.length,
    total,
    truncated: total > docs.length,
    documents: docs,
    skill_hint: total ? "agentic-change" : null,
  };
}

function daemonCliDocsInspect(ctx, url) {
  const inventory = getDaemonInventory(ctx);
  const ref = url.searchParams.get("ref") || "";
  if (!ref) return { ok: false, error: "missing_ref" };
  const doc = resolveDocRef(inventory, ref);
  if (!doc) return { ok: false, error: "document_not_found", ref };
  if (!canSeeDoc(doc, PUBLIC_VIEW)) {
    return { ok: false, error: "forbidden_public_view", ref };
  }
  return {
    ok: true,
    protocol: "cogentia.docs_inspect.v1",
    view: PUBLIC_VIEW,
    document: sanitizeDoc(doc, inventory, PUBLIC_VIEW),
    skill_hint: null,
  };
}

function daemonCliCorpusPrivacy(ctx) {
  const inventory = getDaemonInventory(ctx);
  const privacy = verifyPrivacy(ctx, inventory, PUBLIC_VIEW);
  // Map verifyPrivacy shapes (public_to_private_link | generated_private_reference).
  // Paths only — no private file bodies.
  const leaks = (privacy.leaks || []).map((leak) => {
    if (leak.type === "public_to_private_link") {
      const from = String(leak.from || "");
      return {
        type: leak.type,
        repo: from.split("/")[0] || null,
        path: from || null,
        target: leak.to || null,
        code: leak.type,
        message: `public link ${leak.from} -> ${leak.to}`,
        url: leak.url || null,
      };
    }
    if (leak.type === "generated_private_reference") {
      const file = String(leak.file || "");
      return {
        type: leak.type,
        repo: file.split("/")[0] || null,
        path: file || null,
        target: leak.target || null,
        code: leak.type,
        message: `generated ${leak.file} mentions ${leak.target}`,
        url: null,
      };
    }
    return {
      type: leak.type || "unknown",
      repo: leak.repo || null,
      path: leak.path || leak.rel || null,
      target: leak.to || leak.target || null,
      code: leak.type || leak.code || null,
      message: leak.message || JSON.stringify(leak).slice(0, 200),
      url: leak.url || null,
    };
  });
  return {
    ok: leaks.length === 0,
    protocol: "cogentia.corpus_privacy.v1",
    view: PUBLIC_VIEW,
    read_only: true,
    leak_count: leaks.length,
    leaks: leaks.slice(0, 100),
    truncated: leaks.length > 100,
    summary: privacy.summary || null,
    skill_hint: leaks.length ? "agentic-change" : null,
  };
}

function daemonCliEmbeddingsStatus(ctx, view = PUBLIC_VIEW) {
  return embeddingsStatus(ctx).then((result) => {
    if (view === FULL_VIEW) {
      return { ok: result.ok !== false, protocol: "cogentia.embeddings_status.v1", ...result };
    }
    return {
      ok: result.ok !== false && result.built !== false,
      protocol: "cogentia.embeddings_status.v1",
      built: Boolean(result.built),
      count: result.count ?? 0,
      model: result.model || null,
      dimensions: result.dimensions || null,
      created_at: result.created_at || null,
      repos: Array.isArray(result.repos) ? result.repos : [],
      providers: Array.isArray(result.providers)
        ? result.providers.map((p) => ({
            provider: p.provider,
            model_name: p.model_name,
            dimensions: p.dimensions,
            count: p.count,
          }))
        : [],
      message: result.message || result.error || null,
      // omit local filesystem path on public view
    };
  });
}

function daemonCliDocsSnippet(ctx, url) {
  const inventory = getDaemonInventory(ctx);
  const ref = url.searchParams.get('ref') || '';
  const q = url.searchParams.get('q') || '';
  if (!ref) return { ok: false, error: 'missing_ref' };
  if (!q) return { ok: false, error: 'missing_query' };
  const doc = resolveDocRef(inventory, ref);
  if (!doc) return { ok: false, error: 'document_not_found', ref };
  const lines = readFileIfExists(doc.full_path).split(/\r?\n/);
  const needle = q.toLowerCase();
  const matches = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].toLowerCase().includes(needle)) continue;
    matches.push({ line: i + 1, snippet: snippet(lines, i) });
    if (matches.length >= 10) break;
  }
  return { ok: true, ref, q, count: matches.length, matches };
}

function daemonCliContinuationList(ctx, url) {
  const statusRaw = url.searchParams.get('status') || 'alive';
  const kind = url.searchParams.get('kind') || '';
  let filter;
  try {
    filter = resolveContinuationStatusFilter(statusRaw, { defaultFilter: "alive" });
  } catch (e) {
    return { ok: false, error: e.message };
  }
  const continuations = loadContinuations(ctx)
    .filter(c => matchContinuationStatusFilter(c, filter))
    .filter(c => !kind || c.kind === kind)
    .sort(compareContinuations);
  return {
    ok: true,
    protocol: CONTINUATION_PROTOCOL,
    status: statusRaw,
    filter,
    kind: kind || 'all',
    count: continuations.length,
    continuations: continuations.map(stripContinuationBody),
    skill_hint: "continuation-handling",
  };
}

function daemonCliContinuationInspect(ctx, url, view = PUBLIC_VIEW) {
  const id = url.searchParams.get('id') || '';
  if (!id) return { ok: false, error: 'missing_id' };
  try {
    const continuation = loadContinuation(ctx, id);
    return {
      ok: true,
      protocol: CONTINUATION_PROTOCOL,
      continuation: sanitizeContinuationForView(continuation, view),
      skill_hint: "continuation-handling",
      mandate_hint: continuation.status === "active" ? "resolve_under_mandate" : "read_public",
    };
  } catch (e) {
    return { ok: false, error: 'continuation_not_found', message: e.message, id };
  }
}

/** Public inspect: enough for judgment prep; drop local paths / full requester env. */
function sanitizeContinuationForView(continuation, view) {
  if (view === FULL_VIEW) return continuation;
  const base = stripContinuationBody(continuation);
  const ctxIn = continuation.context && typeof continuation.context === "object"
    ? continuation.context
    : {};
  const contextOut = {};
  for (const [k, v] of Object.entries(ctxIn)) {
    if (/cwd|token|secret|key|home|password|authorization/i.test(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean" || v == null) {
      contextOut[k] = v;
    }
    if (Object.keys(contextOut).length >= 24) break;
  }
  return {
    ...base,
    protocol: continuation.protocol || CONTINUATION_PROTOCOL,
    expected_response: continuation.expected_response || null,
    context: contextOut,
    history: Array.isArray(continuation.history)
      ? continuation.history.map((h) => ({
          at: h.at,
          event: h.event,
          decision: h.decision,
          reason: h.reason,
        }))
      : [],
    resolution: continuation.resolution
      ? {
          resolved_at: continuation.resolution.resolved_at,
          cancelled_at: continuation.resolution.cancelled_at,
          decision: continuation.resolution.decision,
          reason: continuation.resolution.reason,
        }
      : null,
  };
}

function assertNoClaimedContinuationTerminalBypass(ctx, id) {
  // Even an expired claim epoch remains governed by the witnessed terminal
  // protocol. Do not permit legacy CLI/HTTP to overwrite it out of band.
  if (currentPacketClaim(ctx.registryRoot, id))
    throw new Error("cop_v1_claim_requires_guarded_terminal");
}

function daemonHttpContinuationResolve(ctx, body = {}) {
  const id = String(body.id || body.continuation_id || "").trim();
  if (!id) return [400, { ok: false, error: "missing_id" }];
  let continuation;
  try {
    continuation = loadContinuation(ctx, id);
  } catch (e) {
    return [404, { ok: false, error: "continuation_not_found", message: e.message, id }];
  }
  if(continuation.addressed_to)return [409,{ok:false,error:"addressed_judgment_requires_identity_bound_response",id}];
  if (continuation.status !== "active") {
    return [409, {
      ok: false,
      error: "continuation_not_active",
      id,
      status: continuation.status,
    }];
  }
  try {
    assertNoClaimedContinuationTerminalBypass(ctx, id);
  } catch (error) {
    return [409, {ok:false,error:"cop_v1_claim_requires_guarded_terminal",id}];
  }
  const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
  const decision = String(body.decision || payload.decision || payload.chosen_alternative || payload.status || "").trim();
  const reason = String(body.reason || payload.reason || payload.summary || "").trim();
  if (!decision) return [400, { ok: false, error: "missing_decision", id }];
  const now = new Date().toISOString();
  continuation.status = "resolved";
  continuation.updated_at = now;
  // Resolution deposits a result into the originating continuation's reply slot;
  // it does not prove that a parent packet or explicit recipient has consumed it.
  if (!continuation.return_contract) continuation.return_contract = deriveContinuationReturn(continuation);
  continuation.resolution = {
    resolved_at: now,
    decision,
    reason,
    payload,
  };
  continuation.history = Array.isArray(continuation.history) ? continuation.history : [];
  const historyEvent = { at: now, event: "resolved", decision, reason };
  if (body.correlation && typeof body.correlation === "object") {
    historyEvent.correlation = body.correlation;
  }
  continuation.history.push(historyEvent);
  saveContinuation(ctx, continuation);
  return [200, {
    ok: true,
    protocol: CONTINUATION_PROTOCOL,
    continuation: stripContinuationBody(continuation),
    skill_hint: "continuation-handling",
    correlation: body.correlation && typeof body.correlation === "object" ? body.correlation : undefined,
  }];
}

function daemonHttpContinuationEmit(ctx, body = {}) {
  const question = String(body.question || "").trim();
  if (!question) return [400, { ok: false, error: "missing_question" }];
  const kind = String(body.kind || "decision").trim() || "decision";
  const subjectRaw = body.subject;
  const subject = typeof subjectRaw === "string"
    ? { topic: subjectRaw }
    : (subjectRaw && typeof subjectRaw === "object" ? subjectRaw : { topic: "general" });
  const context = body.context && typeof body.context === "object" ? { ...body.context } : {};
  if (body.correlation && typeof body.correlation === "object") {
    context.correlation = body.correlation;
  }
  if (body.actor) context.actor = body.actor;
  if (body.mandate_ref) context.mandate_ref = body.mandate_ref;
  if (body.auth) context.auth = body.auth;
  const result = emitContinuation(ctx, {
    kind,
    title: body.title || kind,
    question,
    priority: Number(body.priority || 0) || 0,
    dedupe_key: body.dedupe_key || "",
    subject,
    context,
    expected_response: body.expected_response,
  });
  if (result.created && result.continuation && body.correlation && typeof body.correlation === "object") {
    result.continuation.history = Array.isArray(result.continuation.history)
      ? result.continuation.history
      : [];
    const last = result.continuation.history[result.continuation.history.length - 1];
    if (last && last.event === "emitted") {
      last.correlation = body.correlation;
      saveContinuation(ctx, result.continuation);
    }
  }
  return [result.ok === false ? 500 : 200, {
    ok: true,
    created: result.created,
    protocol: CONTINUATION_PROTOCOL,
    continuation: stripContinuationBody(result.continuation),
    skill_hint: "continuation-handling",
    correlation: body.correlation && typeof body.correlation === "object" ? body.correlation : undefined,
  }];
}

function daemonCliSkillsList() {
  try {
    return listAgentSkills();
  } catch (error) {
    return { ok: false, error: "skills_list_failed", message: error.message };
  }
}

function daemonCliSkillsGet(url) {
  const id = url.searchParams.get("id") || url.searchParams.get("slug") || "";
  const includeBody = !parseBoolean(url.searchParams.get("meta_only"));
  try {
    return getAgentSkill(id, { includeBody });
  } catch (error) {
    return { ok: false, error: "skills_get_failed", message: error.message };
  }
}
// plugin registry and dispatcher are implemented in scripts/daemon_plugins/registry.js
/**
 * URL-first Cognitive Packet entrypoint. Deliberately read-only.
 * Execution belongs to a capability-specific COP handler after authorization;
 * GitHub Issue comments and a successful audit are not execution receipts.
 */
async function cmdResumeExternalIssue() {
  const prepare = takeFlag("--prepare");
  const handlersFile = valueFlag("--handlers-file");
  const magistral = takeFlag("--magistral");
  const readOnly = takeFlag("--read-only");
  if ((magistral || readOnly) && !prepare) throw new Error("--magistral and --read-only require --prepare");
  if (readOnly && !magistral) throw new Error("--read-only requires --magistral");
  if (magistral && handlersFile) throw new Error("--magistral excludes --handlers-file");
  if (handlersFile && !prepare) throw new Error("--handlers-file requires --prepare");
  if (hasFlag("--execute") || hasFlag("--apply") || hasFlag("--dispatch")) {
    throw new Error("cogentia resume: no authorized execution adapter is wired; refusing effectful dispatch");
  }
  const target = readResumableIssueTarget("resume <https://github.com/owner/repo/issues/N> [--json] [--root <dir>]");
  const { issue, root } = target;
  const audit = auditResumableIssue(issue, {
    fileExists: root ? resumableAuditFileExists(root) : null,
  });
  const preflight = preflightHandoff(issue, {
    fileExists: root ? resumableAuditFileExists(root) : null,
  });
  // A missing handler capability is a continuation boundary, not an error
  // and never evidence that the requested operation has run.
  const requiredCapabilities = ["agent.handler", "cop.capability-discovery"];
  const issueRef = `${issue.repository}#${issue.number}`;
  const continuationRequest = {
    kind: "routing",
    title: `Resume Cognitive Packet ${issueRef}`,
    question: `Locate an authorized handler capable of resuming ${issueRef}; verify its required capabilities and inherited mandate, then return a traceable result or an explicit blocker. Do not presume execution.`,
    dedupe_key: `external-resume:handler:${issueRef}`,
    subject: { repo: issue.repository, issue: issue.number, url: issue.url || `https://github.com/${issue.repository}/issues/${issue.number}` },
    context: {
      packet_url: issue.url || `https://github.com/${issue.repository}/issues/${issue.number}`,
      audit_status: audit.cold_handler_closure?.status || "unknown",
      boundary: "missing_local_handler_capability",
      constraints: "No commit, publication, deployment or delegated external effect without authorization",
    },
    required_capabilities: requiredCapabilities,
    expected_response: { format: "json", required: ["handler", "capability_truth", "mandate_basis", "execution_receipt_or_blocker"] },
  };
  const registry = tryLoadContext();
  const emitted = !prepare && registry?.configPath
    ? emitContinuation(registry, continuationRequest)
    : null;
  const continuation = prepare
    ? { emitted: false, persisted: false, status: "PREPARE_ONLY", required_capabilities: requiredCapabilities }
    : emitted
    ? { emitted: true, persisted: true, created: emitted.created, id: emitted.continuation.id, path: emitted.path, required_capabilities: requiredCapabilities }
    : { emitted: true, persisted: false, status: "PORTABLE_ONLY", reason: "registry_unavailable", packet: {
        type: "continuation", protocol: CONTINUATION_PROTOCOL, status: "active",
        ...continuationRequest,
      } };
  const result = {
    schema: "cogentia.external-resume/v1",
    phase: "INSPECT",
    issue: {
      repository: issue.repository, number: issue.number, title: issue.title,
      url: issue.url, state: issue.state,
    },
    status: "WAITING_HANDLER",
    routing: {
      capability_discovery: "not_connected",
      selected_handler: null,
      required_next: "Select an authorized COP handler on the current host; execute bounded work; attach a separate ExecutionReceipt",
    },
    cold_handler_closure: audit.cold_handler_closure,
    handoff: preflight,
    continuation,
    effects: {
      github_issue_mutation: false, git_commit: false,
      git_push: false, deployment: false, external_communication: false,
    },
    execution_receipt: null,
  };
  if (prepare) {
    const plan = magistral
      ? { ...await discoverMagistralResume(),
          schema: "cogentia.external-resume-prepare/v1", phase: "PREPARE",
          issue: { repository: issue.repository, number: issue.number, url: issue.url },
          required_capabilities: requiredCapabilities, execution_authorized: false,
          execution_receipt: null, effects: { handler_spawned: false, command_executed: false,
            git_commit: false, github_mutation: false } }
      : prepareExternalResume({ issue, handlersFile });
    const routing = projectResumeRouting(plan, magistral ? "magistral" : handlersFile ? "manifest" : "none");
    const governedPlan = planGovernedResume({ issue, discovery: plan });
    const readOnlyPlan = readOnly
      ? { read_only_delegation: assessReadOnlyDelegation({ issue, discovery: plan, requested: true }) } : {};
    output({ ...result, phase: "PREPARE", preparation: plan, routing, governed_plan: governedPlan,
      ...readOnlyPlan, status: readOnly ? readOnlyPlan.read_only_delegation.status : plan.status },
      `Cogentia resume PREPARE  ${issueRef}\nstate: ${plan.status}\nhandler: ${plan.selected_handler?.id || "none"}\nExecution: none — no mandate or dispatch\nContinuation: ${continuation.id || "portable only"}`);
    process.exitCode = 3;
    return;
  }
  output(result, [
    `Cogentia resume  ${issue.repository}#${issue.number}`,
    `state: ${result.status}`,
    `audit: ${audit.cold_handler_closure?.status || "unknown"}`,
    emitted ? `Continuation emitted: ${emitted.continuation.id}` : "Continuation emitted as portable packet (no local registry)",
    "Execution: none — COP handler not connected",
    "No source, Issue or publication mutated",
  ].join("\n"));
  process.exitCode = 3;
}

function cmdCalculette(sub) {
  if (sub === "tests") {
    const root = valueFlag("--root") || process.cwd();
    const base = valueFlag("--base");
    const head = valueFlag("--head") || "HEAD";
    const depth = Number(valueFlag("--depth") || 6);
    const run = takeFlag("--run");
    const plan = planAffectedTests({root,base,head,depth});
    const result = run && plan.status === "planned" ? {...plan,execution:runAffectedTests({root,plan})} : plan;
    output(result, JSON.stringify(result,null,2));
    process.exitCode = plan.status !== "planned" || (run && result.execution?.status !== "completed") ? 2 : 0;
    return;
  }
  if (sub !== "orient") {
    console.log("Usage: calculette orient <owner/repo#N> [--body-file <path>] [--root <dir>] [--json] | calculette tests --base <commit> [--head <commit>] [--root <dir>] [--depth <n>] [--run] [--json]");
    return;
  }
  const deltaBase = valueFlag("--delta-base");
  const snapshotFile = valueFlag("--issue-snapshot");
  const target = snapshotFile ? (() => {
    const raw = parseJsonText(fs.readFileSync(path.resolve(snapshotFile), "utf8"), snapshotFile);
    if (Number(raw.number) <= 0 || typeof raw.body !== "string") throw new Error("Invalid Issue snapshot");
    const ref = parseResumableIssueRef(argv.shift());
    if (!ref?.repository?.includes("/") || ref.number !== Number(raw.number)) throw new Error("Issue snapshot target mismatch");
    return {root:valueFlag("--root") || "",issue:{...raw,repository:ref.repository,comments:raw.comments || []}};
  })() : readResumableIssueTarget("calculette orient <owner/repo#N> [--body-file <path>] [--root <dir>] [--delta-base <commit>]");
  const delta = inspectGitDelta({root:target.root,base:deltaBase});
  const result = orientResumableIssue(target.issue, {
    fileExists: target.root ? resumableAuditFileExists(target.root) : null,
    verifiedChanges: delta.verified,
  });
  result.git_delta = delta;
  const lines = [
    "Calculette cold orientation — " + result.issue.repository + "#" + result.issue.number,
    "closure: " + result.closure.status,
    "goal: " + (result.goal.evidence?.at(-1)?.excerpt || "unknown"),
    "current: " + (result.current_state.evidence?.at(-1)?.excerpt || "unknown"),
    "delta: " + result.change_delta.status + " (Git status: " + delta.status + ")",
    "handoff: " + result.handoff_preflight.closure.status,
    ...result.handoff_preflight.closure.reasons.map(item => "handoff gap: " + item),
    "next: " + (result.next_action.evidence?.at(-1)?.excerpt || "unknown"),
    "newer continuation: " + (result.continuation_candidate?.text || "none"),
    "authority: NOT GRANTED; activate control and validate inputs before execution",
    ...result.blockers.map(item => "blocker: " + item),
  ];
  output(result, lines.join("\n"));
  process.exitCode = result.closure.status === "PASS" ? 0 : 2;
}

function cmdIssues(sub) {
  if (["help", "-h", "--help"].includes(sub) || hasFlag("-h") || hasFlag("--help")) {
    return cmdHelp();
  }
  if (sub === "taxonomy") return runIssuesTaxonomy(argv);
  if (sub === "handoff-preflight") return cmdIssuesHandoffPreflight();
  if (sub === "resumable-audit") return cmdIssuesResumableAudit();
  if (sub === "resumable-plan") return cmdIssuesResumablePlan();
  if (sub === "resumable-apply") return cmdIssuesResumableApply();
  const ctx = loadContext();
  switch (sub) {
    case "list":
      return cmdIssuesList(ctx);
    case "packet":
      return cmdIssuesPacket(ctx);
    case "graph":
      return cmdIssuesGraph(ctx);
    case "sync":
      return cmdIssuesSync(ctx);
    case "export":
      return cmdIssuesExport(ctx);
    default:
      throw new Error(`Unknown issues subcommand "${sub}". Use list, packet, graph, sync, export, handoff-preflight, resumable-audit, resumable-plan, or resumable-apply.`);
  }
}

function cmdIssuesHandoffPreflight() {
  const current = valueFlag("--current");
  const target = readResumableIssueTarget("issues handoff-preflight <owner/repo#N | repo number> [--body-file <path>] [--root <dir>] [--current <sha>]");
  const result = preflightHandoff(target.issue, {
    fileExists: target.root ? resumableAuditFileExists(target.root) : null,
    baseline: current ? { current } : undefined,
  });
  output(result, renderHandoffPreflight(result));
  process.exit(result.exit_code);
}

function cmdIssuesResumableApply() {
  const planFile = valueFlag("--from");
  const confirm = valueFlag("--confirm");
  if (!planFile) {
    throw new Error("Usage: issues resumable-apply <owner/repo#N> --from <plan.json> [--confirm <delivery_body_sha256>]");
  }
  const plan = parseJsonText(fs.readFileSync(path.resolve(planFile), "utf8"), planFile);
  const target = readResumableIssueTarget("issues resumable-apply <owner/repo#N> --from <plan.json> [--confirm <delivery_body_sha256>]");
  const exposed = prepareResumableApply(target.issue, plan);
  if (!confirm || exposed.status !== "exposed") {
    output(exposed, renderResumableIssueApply(exposed));
    process.exit(exposed.exit_code);
  }
  const authorized = authorizeResumableApply(exposed, confirm);
  if (!authorized.authorized) {
    output(authorized, renderResumableIssueApply(authorized));
    process.exit(authorized.exit_code);
  }
  const bodyFile = path.join(os.tmpdir(), `cogentia-resumable-apply-${authorized.delivery_body_sha256}.md`);
  fs.writeFileSync(bodyFile, authorized.delivery_body, "utf8");
  try {
    const [owner, repo] = String(authorized.issue.repository || "").split("/");
    ghJson([
      "issue", "edit", String(authorized.issue.number),
      "--repo", `${owner}/${repo}`,
      "--body-file", bodyFile,
    ]);
    const fetched = normalizeGitHubIssue(ghJson([
      "issue", "view", String(authorized.issue.number),
      "--repo", `${owner}/${repo}`,
      "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body,comments",
    ]));
    const verification = verifyDeliveredBody(authorized.delivery_body, fetched.body);
    const result = {
      ...authorized,
      phase: "VERIFY",
      status: verification.ok ? "applied" : "verify_failed",
      verified: verification.ok,
      verification,
      fetched_body_sha256: verification.fetched_body_sha256,
      effects: {
        ...authorized.effects,
        github_issue_mutation: true,
        plan_applied: verification.ok,
      },
      exit_code: verification.ok ? 0 : 4,
    };
    output(result, renderResumableIssueApply(result));
    process.exit(result.exit_code);
  } finally {
    fs.rmSync(bodyFile, { force: true });
  }
}

function cmdIssuesResumablePlan() {
  const stepResults = takeResumableStepResults();
  const target = readResumableIssueTarget("issues resumable-plan <owner/repo#N | repo number> [--body-file <path>] [--root <dir>] [--step-result <file>]");
  const plan = planResumableIssue(target.issue, {
    fileExists: target.root ? resumableAuditFileExists(target.root) : null,
    stepResults,
  });
  output(plan, renderResumableIssuePlan(plan));
  process.exit(plan.exit_code);
}

function takeResumableStepResults() {
  const results = [];
  for (;;) {
    const file = valueFlag("--step-result");
    if (!file) return results;
    results.push(parseJsonText(fs.readFileSync(path.resolve(file), "utf8"), file));
  }
}

function cmdIssuesResumableAudit() {
  const emit = takeFlag("--emit-continuation");
  const target = readResumableIssueTarget("issues resumable-audit <owner/repo#N | repo number> [--body-file <path>] [--root <dir>]");
  const { issue, root } = target;
  let ctx = target.ctx;
  const audit = auditResumableIssue(issue, {
    fileExists: root ? resumableAuditFileExists(root) : null,
  });
  if (emit) {
    if (!audit.continuations.length) {
      audit.emit_continuation = { emitted: false, reason: "no_judgment_boundary" };
    } else if (!ctx) {
      ctx = tryLoadContext();
    }
    if (emit && audit.continuations.length) {
      if (!ctx?.configPath) {
        throw new Error("continuation emission needs a Cogentia registry. The GitHub Issue was not modified.");
      }
      for (const prepared of audit.continuations) {
        const result = emitContinuation(ctx, {
          kind: "judgment",
          title: prepared.title,
          question: prepared.question,
          dedupe_key: `resumable-audit:${audit.issue.repository}#${audit.issue.number}:${prepared.reason}`,
          subject: prepared.subject,
          context: prepared.context,
          expected_response: prepared.expected_response,
        });
        prepared.emitted = true;
        prepared.continuation_id = result.continuation.id;
      }
      audit.effects.continuation_emitted = true;
    }
  }
  output(audit, renderResumableIssueAudit(audit));
  process.exit(audit.exit_code);
}

function readResumableIssueTarget(usage) {
  const bodyFile = valueFlag("--body-file");
  const repositoryFlag = valueFlag("--repository");
  const numberFlag = valueFlag("--number");
  const rootFlag = valueFlag("--root");
  const repoArg = argv.shift();
  const numberArg = argv.shift();
  const ref = parseResumableIssueRef(repoArg);
  let repository = repositoryFlag || "";
  let number = Number(numberFlag || 0);

  if (bodyFile) {
    const body = fs.readFileSync(path.resolve(bodyFile), "utf8");
    const title = (body.match(/^#\s+(.+)$/m) || [])[1] || path.basename(bodyFile);
    repository = repository || (ref ? ref.repository : "local/fixture");
    number = number || (ref ? ref.number : 0);
    return {
      ctx: null,
      root: rootFlag || "",
      issue: {
        repository,
        number,
        title,
        state: "",
        url: "",
        body,
        comments: [],
      },
    };
  }
  if (ref?.repository?.includes("/")) {
    repository = ref.repository;
    number = ref.number;
  } else if (ref) {
    repository = ref.repository;
    number = ref.number;
  } else if (repoArg && numberArg) {
    repository = repoArg;
    number = Number(numberArg);
  } else {
    throw new Error(`Usage: ${usage}`);
  }
  const ctx = tryLoadContext();
  const repo = resolveIssueRepo(ctx || { repos: [] }, repository);
  const raw = ghJson([
    "issue", "view", String(number),
    "--repo", repo.full_name,
    "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body,comments",
  ]);
  const normalized = normalizeGitHubIssue(raw);
  return {
    ctx,
    root: rootFlag || repo.path || "",
    issue: {
      repository: repo.full_name,
      number: normalized.number || number,
      title: normalized.title,
      state: normalized.state,
      url: normalized.url,
      labels: normalized.labels,
      body: normalized.body,
      comments: normalized.comments,
    },
  };
}

function parseResumableIssueRef(value) {
  const text = String(value || "").trim();
  const full = text.match(/^(?:https:\/\/github\.com\/)?([^/\s#]+)\/([^/\s#]+)\/(?:issues\/)?(\d+)$/i)
    || text.match(/^(?:https:\/\/github\.com\/)?([^/\s#]+)\/([^/\s#]+)#(\d+)$/i);
  if (full) return { repository: `${full[1]}/${full[2]}`, number: Number(full[3]) };
  const short = text.match(/^([^/\s#]+)#(\d+)$/);
  if (short) return { repository: short[1], number: Number(short[2]) };
  return null;
}

function resumableAuditFileExists(root) {
  const base = path.resolve(root);
  return ref => {
    const rel = String(ref || "").replace(/^\/+/, "").replace(/\\/g, "/");
    if (!rel || rel.split("/").includes("..")) return false;
    const full = path.resolve(base, rel);
    if (full !== base && !full.startsWith(base + path.sep)) return false;
    return fs.existsSync(full);
  };
}

function tryLoadContext() {
  const located = findConfig();
  if (!located.configPath || !fs.existsSync(located.configPath)) return null;
  return loadContext(located);
}

function cmdIssuesList(ctx) {
  const repoArg = argv.shift();
  if (!repoArg) throw new Error("Usage: issues list <repo> [--state open|closed|all] [--limit <n>]");
  const state = valueFlag("--state") || "open";
  const limit = String(Number(valueFlag("--limit") || 50) || 50);
  const repo = resolveIssueRepo(ctx, repoArg);
  const issues = ghJson([
    "issue", "list",
    "--repo", repo.full_name,
    "--state", state,
    "--limit", limit,
    "--json", "number,title,state,updatedAt,closedAt,url,labels,author",
  ]);
  const normalized = issues.map(normalizeGitHubIssue);
  output({ ok: true, repo: repo.full_name, state, issues: normalized }, formatIssueList(repo.full_name, normalized, state));
}

function cmdIssuesPacket(ctx) {
  const repoArg = argv.shift();
  const number = argv.shift();
  if (!repoArg || !number) throw new Error("Usage: issues packet <repo> <number>");
  const repo = resolveIssueRepo(ctx, repoArg);
  const issue = normalizeGitHubIssue(ghJson([
    "issue", "view", String(number),
    "--repo", repo.full_name,
    "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body,comments",
  ]));
  const packet = buildIssuePacket(repo, issue);
  output(packet, renderIssuePacket(packet));
}

function cmdIssuesGraph(ctx) {
  const repoArg = argv.shift() || "all";
  const state = valueFlag("--state") || "open";
  const limit = boundedInteger(valueFlag("--limit"), 25, 1, 100);
  const result = issueGraphReport(ctx, { repoArg, state, limit, view: PUBLIC_VIEW });
  output(result, renderIssueGraph(result));
}

function cmdIssuesSync(ctx) {
  const repoArg = argv.shift() || "all";
  const state = valueFlag("--state") || "all";
  const limit = boundedInteger(valueFlag("--limit"), 100, 1, 100);
  const result = syncIssuePackets(ctx, { repoArg, state, limit });
  output(result, formatIssueSync(result));
}

function cmdIssuesExport(ctx) {
  const repoArg = argv.shift() || "all";
  const state = valueFlag("--state") || "open";
  const includeBody = hasFlag("--body") || hasFlag("--include-body");
  const includeComments = hasFlag("--comments") || hasFlag("--include-comments");
  const outputPath = valueFlag("--output") || valueFlag("-o");
  const both = hasFlag("--both");
  const result = exportIssues(ctx, {
    repoArg,
    state,
    includeBody,
    includeComments,
    outputPath,
    both,
  });
  output(result, formatIssuesExport(result));
}

function cmdDashboard(sub) {
  if (["help", "-h", "--help"].includes(sub) || takeFlag("--help") || takeFlag("-h")) {
    return output(
      { usage: "node scripts/cogentia.js dashboard refresh [--dry-run] [--local-only] [--force-publish] [--json]" },
      "Usage: node scripts/cogentia.js dashboard refresh [--dry-run] [--local-only] [--force-publish] [--json]\nBy default, refresh and publish the public Markdown, JSON and HTML views to the local Views Store."
    );
  }
  if (sub !== "refresh") throw new Error(`Unknown dashboard subcommand "${sub}". Use dashboard refresh.`);
  const dryRun = takeFlag("--dry-run");
  const localOnly = takeFlag("--local-only");
  const forcePublish = takeFlag("--force-publish");
  if (localOnly && forcePublish) throw new Error("--force-publish cannot be used with --local-only");
  if (argv.length) throw new Error(`Unexpected dashboard arguments: ${argv.join(" ")}`);
  const ctx = loadContext();
  const registryRepo = ctx.repos.find(repo => repo.role === "registry" || repo.name === "JeanHuguesRobert");
  const cogentiaRepo = ctx.repos.find(repo => repo.name === "cogentia");
  const operiumRepo = ctx.repos.find(repo => repo.name === "operium");
  if (!registryRepo || !cogentiaRepo || !operiumRepo) throw new Error("Dashboard refresh requires registered Cogentia, Operium and JeanHuguesRobert repositories");

  const operiumFullName = operiumRepo.full_name || operiumRepo.github_full_name || "JeanHuguesRobert/operium";
  const ref = ghJson(["api", `repos/${operiumFullName}/git/ref/heads/main`]);
  const backlogRef = String(ref?.object?.sha || "");
  if (!/^[a-f0-9]{40}$/.test(backlogRef)) throw new Error("Unable to verify Operium main commit");
  const backlogFile = ghJson(["api", `repos/${operiumFullName}/contents/backlog/items.yaml?ref=${backlogRef}`]);
  if (backlogFile?.encoding !== "base64" || !/^[a-f0-9]{40}$/.test(String(backlogFile?.sha || ""))) {
    throw new Error("Unable to verify Operium backlog blob");
  }
  const backlogBytes = Buffer.from(backlogFile.content || "", "base64");
  const blobHash = createHash("sha1").update(`blob ${backlogBytes.length}\0`).update(backlogBytes).digest("hex");
  if (blobHash !== backlogFile.sha) throw new Error("Operium backlog content does not match its Git blob hash");
  const backlogText = backlogBytes.toString("utf8");
  const backlog = js_yaml.load(backlogText);
  if (backlog?.schema !== "operium.backlog.v1" || !Array.isArray(backlog.items)) throw new Error("Operium backlog has an unexpected schema");

  const issues = exportIssues(ctx, { repoArg: "all", state: "open", write: false, returnContent: true });
  if (!issues.ok || !issues.content) throw new Error(`Public issue export failed: ${JSON.stringify(issues.repository_errors || [])}`);
  const result = refreshDashboardArtifacts({
    backlogItems: backlog.items,
    backlogBlobSha: backlogFile.sha,
    backlogRef,
    backlogUrl: `https://github.com/${operiumFullName}/blob/${backlogRef}/backlog/items.yaml`,
    issuesExportText: issues.content,
    outputDir: registryRepo.path,
    viewsDir: path.join(cogentiaRepo.path, ".cogentia", "views"),
    dryRun,
  });

  const publishStatePath = path.join(registryRepo.path, ".cogentia", "cache", "fix-bugs-first-dashboard-publish.json");
  const viewFiles = [
    ["fix-bugs-first-dashboard", "fix-bugs-first-dashboard.md"],
    ["fix-bugs-first-dashboard-json", "fix-bugs-first-dashboard.json"],
    ["fix-bugs-first-dashboard-html", "fix-bugs-first-dashboard.html"],
  ];
  const artifactFingerprint = result.artifact_fingerprint;
  let previousPublish = null;
  try {
    previousPublish = JSON.parse(fs.readFileSync(publishStatePath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") previousPublish = null;
  }
  const previousArtifactFingerprints = previousPublish?.schema === "cogentia.fix-bugs-first-dashboard-publish.v1"
    && previousPublish.target === "local"
    ? previousPublish.artifact_fingerprints || {}
    : {};
  const viewsToPublish = forcePublish
    ? viewFiles
    : viewFiles.filter(([viewId, file]) => previousArtifactFingerprints[viewId] !== result.artifact_fingerprints[file] || !fs.existsSync(path.join(process.env.VIEWS_DIR || "/srv/views",file)) || createHash("sha256").update(fs.readFileSync(path.join(process.env.VIEWS_DIR || "/srv/views",file))).digest("hex") !== result.artifact_fingerprints[file]);
  const shouldPublish = !localOnly && viewsToPublish.length > 0;
  let publication = {
    target: "local",
    skipped: localOnly || viewsToPublish.length === 0,
    reason: localOnly ? "local-only" : viewsToPublish.length === 0 ? "artifacts-already-published" : null,
    dry_run: dryRun,
    published: 0,
    failed: 0,
    views: [],
  };
  if (shouldPublish) {
    if (dryRun) {
      publication = {
        target: "local",
        skipped: false,
        reason: null,
        dry_run: true,
        published: viewsToPublish.length,
        failed: 0,
        views: viewsToPublish.map(([viewId, file]) => ({ view: viewId, success: true, target: path.join(process.env.VIEWS_DIR || "/srv/views",file), dry_run: true })),
      };
    } else {
      const entries = Object.fromEntries(viewsToPublish.map(([viewId,file]) => [viewId, fs.readFileSync(path.join(registryRepo.path,file),"utf8")]));
      const publishResults = [publishLocalViews(entries,{directory:process.env.VIEWS_DIR || "/srv/views"})];
      publication = {
        target: "local",
        skipped: false,
        reason: null,
        dry_run: false,
        published: publishResults.reduce((sum, item) => sum + (item.published || 0), 0),
        failed: publishResults.reduce((sum, item) => sum + (item.ok ? item.failed || 0 : Math.max(1, item.failed || 0)), 0),
        views: publishResults.flatMap(item => item.results || []),
      };
    }
    if (publication.failed > 0) process.exitCode = 1;
  }
  if (!dryRun && !localOnly && publication.failed === 0) {
    fs.mkdirSync(path.dirname(publishStatePath), { recursive: true });
    const tempStatePath = `${publishStatePath}.${process.pid}.tmp`;
    fs.writeFileSync(tempStatePath, `${JSON.stringify({
      schema: "cogentia.fix-bugs-first-dashboard-publish.v1",
      target: "local",
      source_fingerprint: result.source_fingerprint,
      artifact_fingerprint: artifactFingerprint,
      artifact_fingerprints: Object.fromEntries(viewFiles.map(([viewId, file]) => [viewId, result.artifact_fingerprints[file]])),
      published_at: new Date().toISOString(),
      views: viewFiles.map(([viewId]) => viewId),
    }, null, 2)}\n`, "utf8");
    fs.renameSync(tempStatePath, publishStatePath);
  }
  const finalResult = { ...result, ok: result.ok && publication.failed === 0, publication };
  return output(finalResult, [
    `Dashboard refresh: ${result.changed ? `${result.files_to_update.length} files ${dryRun ? "would change" : "updated"}` : "already current"}`,
    `Issues: ${result.issue_count} · items: ${result.item_count} · open bugs: ${result.open_bugs}`,
    `Generated: ${result.generated_at}`,
    `Publication: ${publication.skipped ? `skipped (${publication.reason})` : `${dryRun ? "would publish" : "published"} ${publication.published} views to ${publication.target}${publication.failed ? `; ${publication.failed} failed` : ""}`}`,
  ].join("\n"));
}

async function cmdWorkObserve(sub) {
  if(sub==="graph"){
    const scope=valueFlag("--scope")||"public",id=valueFlag("--id")||null;
    const direction=valueFlag("--direction")||null,depth=Number(valueFlag("--depth")??4);
    const detail=valueFlag("--detail")||"full",refresh=takeFlag("--refresh");
    const explicitCtx=hasFlag("--registry")?loadContext():null,local=takeFlag("--local");
    const daemon=normalizeDaemonClientUrl(valueFlag("--daemon-url")||process.env.COGENTIA_DAEMON_URL||"http://127.0.0.1:8790");
    if(argv.length||!["public","private"].includes(scope)||!["full","summary"].includes(detail)||!Number.isInteger(depth)||depth<0||depth>20)throw Error("Invalid work graph query");
    let result;
    if(!local){
      const url=new URL("/api/work/graph",daemon);
      for(const [k,v] of Object.entries({scope,id,direction,depth,detail,refresh:refresh?"1":null,view:"full"}))if(v!==null)url.searchParams.set(k,String(v));
      try {
        const response=await fetch(url,{headers:workGraphClientHeaders(url),signal:AbortSignal.timeout(60000),redirect:"error"});
        result=await response.json();
        if(response.status===404&&result.error==="not_found")result=undefined;
      }catch{ /* same capability locally if daemon unavailable */ }
    }
    if(!result) result=await invokeCapability("work.graph.read",{ctx:explicitCtx||workGraphContext(),options:{scope,id,direction,depth,detail,refresh,autoRefresh:false}},{auth:CLI_TRUSTED_AUTH});
    if(!result.ok)process.exitCode=1;
    return output(result,JSON.stringify(result,null,2));
  }
  if(sub==="declare"||sub==="relate"||sub==="unrelate"){
    const subject=argv.shift(),declaration=sub==="declare"
      ? {op:sub,subject,label:valueFlag("--label"),...(argv.includes("--state")?{state:valueFlag("--state")}:{})}
      : {op:sub,subject,predicate:argv.shift(),object:argv.shift()};
    const explicitCtx=hasFlag("--registry")?loadContext():null,local=takeFlag("--local");
    const daemon=normalizeDaemonClientUrl(valueFlag("--daemon-url")||process.env.COGENTIA_DAEMON_URL||"http://127.0.0.1:8790");
    if(argv.length)throw Error("Usage: work declare ID --label TEXT [--state TEXT] | work relate|unrelate SUBJECT PREDICATE OBJECT");
    let result;
    const headers=workGraphClientHeaders(daemon);
    if(!local&&headers.Authorization){
      const url=new URL("/api/ops/work/graph",daemon);url.searchParams.set("view","full");
      const response=await fetch(url,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(declaration),signal:AbortSignal.timeout(120000),redirect:"error"});
      result=await response.json();
    }else{
      result=await invokeCapability("work.graph.write",{ctx:explicitCtx||workGraphContext(),declaration},{auth:CLI_TRUSTED_AUTH});
      result.resident_refresh="pending";
      try{
        const d=normalizeWorkDeclaration(declaration),u=new URL("/api/work/graph",daemon);
        for(const [k,v] of Object.entries({refresh:"1",view:"full",scope:"private",id:d.subject}))u.searchParams.set(k,v);
        const response=await fetch(u,{headers:workGraphClientHeaders(u),signal:AbortSignal.timeout(60000),redirect:"error"});
        if(response.ok){const observed=await response.json();if(observed.ok)result.resident_refresh="observed";}
      }catch{}
    }
    if(!result.ok)process.exitCode=1;
    return output(result,JSON.stringify(result,null,2));
  }

  if(sub==='respond'){
    const principal_ref=valueFlag('--principal'),identity_ref=valueFlag('--identity')||principal_ref;
    const registryRoot=judgmentRegistryRoot(),continuationsPath=valueFlag('--continuations-store')||judgmentStorePath();
    const response={continuation_id:valueFlag('--continuation'),revision:Number(valueFlag('--revision')??NaN),
      decision:valueFlag('--decision'),reason:valueFlag('--reason')};
    if(argv.length||!principal_ref||!identity_ref)throw Error('Explicit local operator identity required');
    const result=await respondJudgment({registryRoot,continuationsPath,principal_ref,identity_ref,response},
      {...CLI_TRUSTED_AUTH,principal_ref,judgment_identity_ref:identity_ref});
    if(!result.ok)process.exitCode=1;
    return output(result,JSON.stringify(result,null,2));
  }

  if(sub==='inspect'){
    const source_ref=parseIssueRef(argv.shift()).url;
    const principal_ref=valueFlag('--principal');
    const workPath=valueFlag('--work-store')||process.env.COGENTIA_JHN_WORK_COMMISSION_STORE;
    const rootPath=valueFlag('--root-store')||process.env.COGENTIA_JHN_CANONICAL_STORE_PATH||process.env.COGENTIA_JHN_COP_STORE;
    const limit=Number(valueFlag('--limit')||30);
    if(argv.length||!principal_ref||!workPath||!rootPath||!Number.isSafeInteger(limit)||limit<1||limit>100)
      throw Error('Explicit principal, existing store paths and valid limit required');
    const result=await observeWork({workPath,rootPath,principal_ref,source_ref,limit},CLI_TRUSTED_AUTH);
    if(result.sources.work!=='available'||result.sources.root!=='available')process.exitCode=1;
    return output(result,JSON.stringify(result,null,2));
  }
  if(sub!=='list')throw Error('Usage: work list --principal REF --identity REF --notebook orders|work|results|judgment --work-store PATH --root-store PATH');
  const principal_ref=valueFlag('--principal'),identity_ref=valueFlag('--identity')||principal_ref;
  const notebook=valueFlag('--notebook')||'orders';
  const workPath=valueFlag('--work-store')||process.env.COGENTIA_JHN_WORK_COMMISSION_STORE;
  const rootPath=valueFlag('--root-store')||process.env.COGENTIA_JHN_CANONICAL_STORE_PATH||process.env.COGENTIA_JHN_COP_STORE;
  const continuationsPath=valueFlag('--continuations-store')||(notebook==='judgment'?judgmentStorePath():null);
  const limit=Number(valueFlag('--limit')||30);
  if(argv.length||!principal_ref||(notebook==='judgment'?!continuationsPath:!workPath||!rootPath)||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Explicit principal, existing store paths and valid limit required');
  const result=await observeWork({workPath,rootPath,continuationsPath,principal_ref,identity_ref,notebook,limit},CLI_TRUSTED_AUTH);
  output(result,[`Work notebook: ${notebook} / ${identity_ref} — ${result.total??'unknown'}`,...result.items.map(x=>`${x.work_status}  ${x.packet_ref}  ${x.purpose??x.judgment?.question??''}`),notebook==='judgment'?'Coverage: explicitly addressed local continuations only.':'Coverage: commissioned work only, not the entire CPS.'].join('\n'));
  if(notebook==='judgment'?result.sources.continuations!=='available':result.sources.work!=='available'||result.sources.root!=='available')process.exitCode=1;
}
function cmdContinuation(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "emit":
      return cmdContinuationEmit(ctx);
    case "placement":
      return cmdContinuationPlacement(ctx);
    case "list":
    case "queue":
      return cmdContinuationList(ctx);
    case "inspect":
      return cmdContinuationInspect(ctx, argv.shift());
    case "review":
      return cmdContinuationReview(ctx);
    case "reconcile":
      return cmdContinuationReconcile(ctx);
    case "reenter":
      return cmdContinuationReenter(ctx,argv.shift());
    case "resolve":
    case "resume":
      return cmdContinuationResolve(ctx, argv.shift());
    case "cancel":
    case "abort":
      return cmdContinuationCancel(ctx, argv.shift());
    case "audit-backfill":
      return cmdContinuationAuditBackfill(ctx, argv.shift() || "all");
    case "export":
      return cmdContinuationsExport(ctx);
    case "schema":
      return output(continuationSchema(), formatContinuationSchema());
    default:
      throw new Error(`Unknown continuation subcommand "${sub}". Use emit, placement, list, export, inspect, review, resolve, reenter, cancel, audit-backfill, or schema.`);
  }
}

function cmdContinuationPlacement(ctx) {
  const file = valueFlag('--handlers-file');
  const homeNode = valueFlag('--home-node') || '';
  const now = valueFlag('--at') || new Date().toISOString();
  // This read-only route never executes, claims or registers a handler.
  // Imported declarations are untrusted offers, not verified authority.
  let handlers=[];
  if (file) {
    const parsed=JSON.parse(fs.readFileSync(path.resolve(file),'utf8'));
    if (!Array.isArray(parsed.handlers)) throw new Error('Handler manifest must contain handlers[]');
    handlers=parsed.handlers;
  }
  const placement=projectContinuationPlacement({continuations:loadContinuations(ctx),handlers,homeNode,now});
  return output(placement,[`Local continuation placement: ${placement.counts.runnable_candidates} candidates, ${placement.counts.blocked} blocked.`,...placement.entries.slice(0,20).map(e=>`${e.continuation_id} ${e.packet_ref}: ${e.runnable_candidate?'candidate':'blocked ('+e.blocked_reason+')'}; handlers: ${e.handler_candidates.map(h=>h.handler_id).join(',')||'none'}`),'No execution or claim performed.'].join('\n'));
}

function cmdContinuationEmit(ctx) {
  const kind = valueFlag("--kind") || "judgment";
  const title = valueFlag("--title") || "";
  const repo = valueFlag("--repo");
  const docPath = valueFlag("--path") || valueFlag("--file");
  const dedupeKey = valueFlag("--dedupe-key") || "";
  const priority = Number(valueFlag("--priority") || 0) || 0;
  const context = readContinuationContext();
  const addressed_to=valueFlag("--addressed-to"),principal_ref=valueFlag("--principal"),requested_by_ref=valueFlag("--requested-by");
  const visibility=valueFlag("--visibility");
  const addressing=addressed_to||principal_ref||requested_by_ref||visibility?{addressed_to,principal_ref,requested_by_ref,visibility}:null;
  const question = valueFlag("--question") || argv.join(" ").trim();
  if (!question) throw new Error("Usage: continuation emit --question <text> [--kind <kind>] [--title <title>]");
  const requiredCapabilities = String(valueFlag("--required-capabilities") || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  const result = emitContinuation(ctx, {
    kind,
    title: title || kind,
    question,
    priority,
    ...(addressing||{}),
    dedupe_key: dedupeKey,
    subject: { repo: repo || "", path: docPath || "" },
    context,
    required_capabilities: requiredCapabilities,
  });
  output(result, formatContinuationEmit(result));
}

function cmdContinuationList(ctx) {
  const statusRaw = valueFlag("--status") || "alive";
  const kind = valueFlag("--kind") || "";
  const filter = resolveContinuationStatusFilter(statusRaw, { defaultFilter: "alive" });
  const continuations = loadContinuations(ctx)
    .filter(c => matchContinuationStatusFilter(c, filter))
    .filter(c => !kind || c.kind === kind)
    .sort(compareContinuations);
  output(
    {
      ok: true,
      store: continuationsDir(ctx),
      status: statusRaw,
      filter,
      kind: kind || "all",
      continuations: continuations.map(stripContinuationBody),
    },
    formatContinuationList(continuations, statusRaw)
  );
}

function cmdPublish(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "list":
      return cmdPublishList(ctx);
    case "push":
      return cmdPublishPush(ctx);
    default:
      throw new Error(`Unknown publish subcommand "${sub}". Use list or push.`);
  }
}

function cmdPublishList(ctx) {
  const views=listPublishableViews(ctx).map(view=>({...view,publication:Object.hasOwn(CORE_PUBLIC_VIEWS,view.id)?"fresh generator":Object.hasOwn(DASHBOARD_PUBLIC_VIEWS,view.id)?"dashboard refresh":"not yet qualified for the restored public publisher"}));
  output({ok:true,target:"local",views},formatPublishList(views));
}

async function cmdPublishPush(ctx) {
  const viewId=optionalPositional("all");
  const target=valueFlag("--target") || valueFlag("-t") || "local";
  const dryRun=hasFlag("--dry-run") || hasFlag("-n");
  if(target!=="local")throw Error("The retired SSH publisher is unsupported; run publication on the Views Store host (local).");
  if(viewId!=="all"&&!Object.hasOwn(CORE_PUBLIC_VIEWS,viewId))throw Error(Object.hasOwn(DASHBOARD_PUBLIC_VIEWS,viewId)?"Use dashboard refresh to regenerate and publish dashboard views.":`View not admitted for public publication: ${viewId}`);
  const ids=viewId==="all"?Object.keys(CORE_PUBLIC_VIEWS):[viewId];
  const temporary=fs.mkdtempSync(path.join(os.tmpdir(),"cogentia-public-views-"));
  try {
    const entries={};
    if(ids.some(id=>id.startsWith("corpus-state"))) {
      const result=await exportCorpusState(ctx,{skipRemote:true,outputPath:path.join(temporary,"corpus-state.md")});
      if(!result.ok)throw Error("Corpus state export failed");
      for(const id of ids.filter(id=>id.startsWith("corpus-state")))entries[id]=fs.readFileSync(path.join(temporary,CORE_PUBLIC_VIEWS[id]),"utf8");
    }
    if(ids.includes("current-issues-list")) {
      const result=exportIssues(ctx,{repoArg:"all",state:"open",write:false,returnContent:true});
      if(!result.ok||!result.content)throw Error("Public issue export incomplete; existing views retained");
      entries["current-issues-list"]=result.content;
    }
    if(ids.includes("continuations-list"))entries["continuations-list"]=renderPublicContinuationInventory(summarizeContinuationLiveness(loadContinuations(ctx)).by_liveness);
    const result=publishLocalViews(entries,{directory:process.env.VIEWS_DIR || "/srv/views",dryRun});
    output(result,formatPublishResult(result));
  } finally { fs.rmSync(temporary,{recursive:true,force:true}); }
}

function explorationScope(ctx) {
  const scope=ctx.config?.index_exploration??"selected-resources";
  if(!["selected-resources","public-local"].includes(scope))throw new Error("invalid_index_exploration_scope");
  return scope;
}

function currentExploratoryResource(ctx,repo,rel,raw,acceptedBySubject=null) {
  if(!repo||repoVisibility(repo)!=="public"||typeof raw!=="string"||readExploratorySource(repo.path,rel)!==raw)return null;
  const issue=rel.startsWith(".cogentia/issues/");
  const ignored=issue?false:(matchesIgnore(rel,loadIgnore(repo.path))||(repo.policy.default_scope==="research"&&!rel.startsWith("research/")));
  const full=path.resolve(repo.path,rel),fm=parseFrontmatter(raw).data,visibility=documentVisibility(repo,rel,fm);
  if(!canIndexDocForPublic(repo,{visibility,index:{ignored}})||!classifyIndexableFile(full,repo.policy.indexing,DEFAULT_INDEXING_POLICY).indexable)return null;
  const role=classifyRole(repo,rel,full,fm,ignored,buildIndexSets(repo));
  // An accepted decision on this exact source supersedes discovery even
  // before the next index update (including skip/private decisions).
  const accepted=(acceptedBySubject||resumedPublicIndexJudgments(ctx)).get(repo.name+"::"+rel);
  if(accepted){
    const store=continuationRepository(ctx.registryRoot||path.dirname(ctx.configPath));
    const artifact=store.snapshot(accepted.id)?.slots?.find(s=>s.slot==="reentry:public-document-index")?.result;
    const proof=verifyPublicIndexReentry({continuation:accepted,artifact,sourceDigest:sha256(raw)});
    if(proof.ok&&proof.status==="computed")return null;
  }
  const doc={repo:repo.name,rel,title:extractTitle(raw,full,fm),role:role.role,role_confidence:role.confidence,frontmatter:fm,visibility,index:{ignored}};
  const evidence=explorationScope(ctx)==="public-local"?publicLocalDiscoveryEvidence(repo,doc,raw):resourceDiscoveryEvidence(repo.path).get(rel);
  return exploratoryDocument(doc,evidence,raw);
}

function indexRoleDebtQualifier(ctx,idx) {
  let acceptedBySubject=null;
  return idx?({repo,rel,raw})=>{
    const row=idx.prepare("SELECT role,role_source,role_confidence,ignored,searchable_public,content_hash,indexed_at FROM documents WHERE repo=? AND path=?").get(repo.name,rel);
    if(!row||row.content_hash!==sha(raw))return null;
    if(!row.ignored&&!row.searchable_public){
      if(row.role!=="unknown"||row.role_confidence!=="weak"||!hasExploratoryProjection(idx)||
          !idx.prepare("SELECT 1 FROM exploratory_fts WHERE repo=? AND path=? LIMIT 1").get(repo.name,rel))return null;
      acceptedBySubject??=resumedPublicIndexJudgments(ctx);
      const local=currentExploratoryResource(ctx,repo,rel,raw,acceptedBySubject);
      if(!verifyExploratoryProjection(idx,local))return null;
      return {role:"unknown",rule:"local_exploratory_discovery",ignored:false,indexed_at:row.indexed_at,exploratory_proof:local.proof};
    }
    const issue=rel.startsWith(".cogentia/issues/");
    const ignored=issue?false:(matchesIgnore(rel,loadIgnore(repo.path))||(repo.policy.default_scope==="research"&&!rel.startsWith("research/")));
    const fm=parseFrontmatter(raw).data;
    let role=classifyRole(repo,rel,path.resolve(repo.path,rel),fm,ignored,buildIndexSets(repo));
    let accepted=null;
    if(row.role_source==="accepted_continuation_reentry"&&!ignored&&canIndexDocForPublic(repo,{visibility:documentVisibility(repo,rel,fm),index:{ignored}})){
      const c=resumedPublicIndexJudgments(ctx).get(repo.name+"::"+rel);
      if(!c)return null;
      const store=continuationRepository(ctx.registryRoot||path.dirname(ctx.configPath));
      const artifact=store.snapshot(c.id)?.slots?.find(s=>s.slot==="reentry:public-document-index")?.result;
      accepted=verifyPublicIndexReentry({continuation:c,artifact,sourceDigest:sha256(raw)});
      if(!accepted.ok||accepted.status!=="computed"||!accepted.role)return null;
      role={role:accepted.role,source:"accepted_continuation_reentry",confidence:"strong"};
    }
    if(row.role!==role.role||row.role_source!==role.source||row.role_confidence!==role.confidence||Boolean(row.ignored)!==ignored)return null;
    if(!ignored&&(!row.searchable_public||role.role==="unknown"||role.confidence==="weak"||!canIndexDocForPublic(repo,{visibility:documentVisibility(repo,rel,fm),index:{ignored}})))return null;
    return {role:role.role,rule:role.source,ignored,indexed_at:row.indexed_at,...(role.manifest?{manifest:role.manifest,manifest_sha256:role.manifest_sha256,slot:role.slot}:{}),...(accepted?{accepted_continuation_id:accepted.continuation_id,accepted_receipt_ref:accepted.receipt_ref}:{})};
  }:null;
}

// Post-commit observation only. A missing local COP journal is a deferred
// review, not a failed index update or a permission to cancel anything.
function projectCommittedIndexRoleDebt(ctx,db) {
  try {
    const plan=planRoleSupersession({ctx,qualify:indexRoleDebtQualifier(ctx,db)});
    return {status:"completed",active:plan.active,counts:plan.counts,candidate_count:plan.candidates.length,may_execute:false};
  } catch {
    return {status:"deferred",reason:"role_debt_review_unavailable",may_execute:false};
  }
}

async function cmdContinuationReconcile(ctx) {
  if(takeFlag("--semantic-search")){
    const before=valueFlag("--before"),apply=takeFlag("--apply");
    if(!before||argv.length)throw Error("Usage: continuation reconcile --semantic-search --before <ISO timestamp> [--apply]");
    const options={registryRoot:ctx.registryRoot,before};
    const plan=planSemanticDemandReview(options);
    let retired=0,deferred=0;
    if(apply)for(const candidate of plan.candidates){
      const c=loadContinuation(ctx,candidate.id);
      const current=planSemanticDemandReview({...options,onlyId:candidate.id}).candidates[0];
      if(!current||current.request_hash!==candidate.request_hash){deferred++;continue;}
      try{
        cancelContinuationRecord(ctx,c,"CALC-P2 #242: historical optional public hybrid ranking request, no admitted ongoing demand or recorded engagement found; superseded by read-only cache-miss policy. No search completion asserted; original request retained.",{requireUnclaimed:true});
        retired++;
      }catch(e){if(["continuation_revision_conflict","cop_v1_claim_requires_guarded_terminal","claim_requires_guarded_terminal"].includes(e.message)){deferred++;continue;}throw e;}
    }
    const result={ok:true,mode:apply?"apply":"plan",before,active_before:plan.active,counts:plan.counts,selected:plan.candidates.length,retired,deferred};
    return output(result,JSON.stringify(result,null,2));
  }
  if (!takeFlag("--document-roles")) throw new Error("Usage: continuation reconcile --document-roles [--exploratory-only] [--apply]");
  const apply=takeFlag("--apply");
  // Reuse the producer's actual role and visibility rules, not a second
  // classifier. The committed index is only an additional observed effect.
  const opened=await openIndexDatabase({create:false,readOnly:true});
  const idx=opened.ok?opened.db:null;
  const qualify=indexRoleDebtQualifier(ctx,idx);
  try {
  const plan=planRoleSupersession({ctx,qualify});
  const exploratoryOnly=takeFlag("--exploratory-only");
  const selected=exploratoryOnly?plan.candidates.filter(c=>c.proof?.exploratory_proof):plan.candidates;
  let retired=0;const deferred=[];
  if (apply) for (const candidate of selected) {
    const old=loadContinuation(ctx,candidate.id),next=candidate.successor_id?loadContinuation(ctx,candidate.successor_id):null;
    if(!recheckRoleSupersession({ctx,candidate,old,next,qualify})){deferred.push(candidate.id);continue;}
    try{
      if(candidate.proof)cancelContinuationRecord(ctx,old,`CALC-P2 #242 / #336: index boundary no longer required; current source sha256:${candidate.source_sha256}; observed producer classification ${candidate.proof.role}/${candidate.proof.rule}, ignored=${candidate.proof.ignored}, index observation ${candidate.proof.indexed_at}${candidate.proof.exploratory_proof?`; local discovery only, no role or external admissibility asserted; producer evidence ${JSON.stringify(candidate.proof.exploratory_proof)}`:""}${candidate.proof.manifest?`; producer ${candidate.proof.manifest}#${candidate.proof.slot} sha256:${candidate.proof.manifest_sha256}`:""}${candidate.proof.accepted_receipt_ref?`; reused accepted receipt ${candidate.proof.accepted_receipt_ref}`:""}. No judgment asserted; historical record retained.`);
      else cancelContinuationRecord(ctx,old,`CALC-P2 #242 / #336: historical index request superseded by continuation:${next.id}; current source sha256:${candidate.source_sha256}. No judgment asserted; historical record retained. Same subject and judgment contract, unclaimed and no recorded COP assignment.`);
      retired++;
    }catch(error){if(error.message==="continuation_revision_conflict"||error.message==="cop_v1_claim_requires_guarded_terminal"){deferred.push(candidate.id);continue;}throw error;}
  }
  const report={ok:true,mode:apply?"apply":"plan",active_before:plan.active,counts:plan.counts,selected:selected.length,scope:exploratoryOnly?"exploratory_only":"all",retired,deferred:deferred.length};
  return output(report,JSON.stringify(report,null,2));
  } finally { if(idx)closeIndexDatabase(idx); }
}

function cmdContinuationReview(ctx) {
  if (takeFlag("--document-roles")) {
    const report = auditDocumentRoleDebt({ctx,indexPath:indexDbPath()});
    return output(report, JSON.stringify(report,null,2));
  }
  const file = valueFlag("--observation-file");
  if (!file) throw new Error("Usage: continuation review --observation-file <json>");
  const observation = JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
  const now = new Date().toISOString();
  const entries = loadContinuations(ctx).map(c => projectConditionReview(c, observation, {now}));
  const candidates = entries.filter(e => e.status === "review_candidate");
  const counts = {};
  for (const e of entries) counts[e.status] = (counts[e.status] || 0) + 1;
  output({ok:true, evaluated_at:now, observed_at:observation?.observed_at ?? null, disposition:"review_candidates_only", counts, candidates},
    JSON.stringify({counts,candidates}, null, 2));
}

function cmdContinuationInspect(ctx, id) {
  if (!id) throw new Error("Usage: continuation inspect <id>");
  const continuation = loadContinuation(ctx, id);
  const diagnostic = hasFlag("--resolver-diagnostic")
    ? observeResolverDeclarations(ctx.registryRoot, continuation?.required_capabilities ??
      (continuation?.required_capability ? [continuation.required_capability] : [])) : null;
  output({ ok: true, continuation, ...(diagnostic ? {resolver_diagnostic:diagnostic} : {}) },
    diagnostic ? `${formatContinuationInspect(continuation)}Resolver declarations: ${diagnostic.status}\n` : formatContinuationInspect(continuation));
}

function writeLatentSovereignMaterialization(ctx, continuation) {
  const repoName = continuation.subject?.repo;
  const rel = String(continuation.subject?.path || "").replace(/\\/g, "/");
  if (!repoName || !rel || rel.includes("..")) {
    throw new Error("latent sovereign materialization needs subject.repo and a relative subject.path");
  }
  const repo = ctx.repos.find(item => item.name === repoName);
  if (!repo) throw new Error(`Unknown repo: ${repoName}`);
  const full = path.join(repo.path, rel);
  const raw = fs.readFileSync(full, "utf8");
  const after = materializeLatentSovereignMarkdown(raw);
  fs.writeFileSync(full, after, "utf8");
  return { repo: repoName, path: rel, wrote: ["sovereign_status", "document_role"], preserved: ["derived_from"] };
}

function attemptContinuationReentry(ctx, continuation) {
  if (!continuation.resumption_target) return {ok:true,status:"legacy_pull_slot_only"};
  const target=continuation.resumption_target;
  if (target.kind!=="handler"||target.handler_ref!==PUBLIC_INDEX_REENTRY_HANDLER)
    return {ok:false,status:"unavailable_reentry_handler"};
  const repo=continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath));
  const sourceRepo=ctx.repos.find(r=>r.name===continuation.subject?.repo);
  if (!sourceRepo||!canSeeRepo(sourceRepo,PUBLIC_VIEW))
    return {ok:false,status:"source_repo_not_public"};
  return resumePublicIndexJudgment({
    continuation,repository:repo,repoRoot:sourceRepo.path,
    chunkMarkdown,
    emitFollowup:req=>emitContinuation(ctx,req),
  });
}

function cmdContinuationReenter(ctx,id) {
  if (!id) throw new Error("Usage: continuation reenter <id>");
  const continuation=loadContinuation(ctx,id);
  const reentry=attemptContinuationReentry(ctx,continuation);
  if (!reentry.ok) process.exitCode=1;
  output({ok:reentry.ok,continuation_id:id,reentry},
    JSON.stringify({continuation_id:id,reentry},null,2));
}

function retainCompetingJudgment(ctx,continuation,alternate){
  // Retain divergent candidates where the continuation lives. Do not treat a
  // collision as permission to replace the winning Judgment (no last-writer-
  // wins), or publish an alternate answer to another locality.
  const repo=continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath));
  const content={profile:"cogentia.competing-judgment/v1",
    continuation_id:continuation.id,
    competing_result:alternate,
    accepted_resolution_ref:"continuation:"+continuation.id+"/resolution",
    status:"reconciliation_required"};
  const digest=sha256(JSON.stringify(content));
  const ref="competing-judgment:sha256:"+digest;
  const kept=repo.attachSource(continuation.id,ref,digest,content);
  if(!kept.ok)throw new Error("competing_judgment_preservation_failed: "+kept.code);
  return ref;
}

function cmdContinuationResolve(ctx, id) {
  if (!id) throw new Error("Usage: continuation resolve <id> [result.json] --decision <text> --reason <text>");
  const continuation = loadContinuation(ctx, id);
  if(continuation.addressed_to)throw Error("Use work respond with explicit identity and observed revision for addressed Judgment");
  const payload = readContinuationPayload();
  if (continuation.status === "resolved" && continuation.resumption_target) {
    const requestedDecision=valueFlag("--decision") || payload.decision || payload.chosen_alternative || payload.status || "";
    const requestedReason=valueFlag("--reason") || payload.reason || payload.summary || "";
    if (continuation.resolution?.decision !== requestedDecision ||
        continuation.resolution?.reason !== requestedReason ||
        JSON.stringify(continuation.resolution?.payload||{}) !== JSON.stringify(payload)) {
      const competingRef=retainCompetingJudgment(ctx,continuation,{
        decision:requestedDecision,reason:requestedReason,payload});
      throw new Error("continuation_result_conflict: reconciliation_required: "+competingRef);
    }
    const reentry=attemptContinuationReentry(ctx,continuation);
    if(!reentry.ok) process.exitCode=1;
    return output({ok:reentry.ok,duplicate:true,reentry,
      continuation:stripContinuationBody(loadContinuation(ctx,id))},
      JSON.stringify({duplicate:true,reentry},null,2));
  }
  if (continuation.status !== "active") throw new Error(`Continuation ${id} is not active (status=${continuation.status}).`);
  assertNoClaimedContinuationTerminalBypass(ctx, id);
  if (payload.continuation_id && payload.continuation_id !== id) {
    throw new Error(`continuation_id mismatch: got ${payload.continuation_id}, expected ${id}`);
  }
  const decision = valueFlag("--decision") || payload.decision || payload.chosen_alternative || payload.status || "";
  const reason = valueFlag("--reason") || payload.reason || payload.summary || "";
  if (!decision && !Object.keys(payload).length) throw new Error("Resolve requires --decision <text> or a result JSON file.");
  let materialization = null;
  if (continuation.kind === LATENT_SOVEREIGN_KIND && resolutionMaterializes(decision, payload)) {
    materialization = writeLatentSovereignMaterialization(ctx, continuation);
  }
  const now = new Date().toISOString();
  continuation.status = "resolved";
  continuation.updated_at = now;
  continuation.resolution = {
    resolved_at: now,
    decision,
    reason,
    payload,
    ...(materialization ? { materialization } : {}),
    return_state: {result_available: true, delivered: false, result_ref: continuation.return_contract?.result_ref ?? null},
  };
  continuation.history.push({ at: now, event: "resolved", decision, reason });
  try{
    saveContinuation(ctx, continuation);
  }catch(e){
    if(e.message!=="continuation_revision_conflict")throw e;
    const latest=loadContinuation(ctx,id);
    if(latest.status==="resolved") {
      if(latest.resolution?.decision===decision&&latest.resolution?.reason===reason&&
         JSON.stringify(latest.resolution?.payload||{})===JSON.stringify(payload)){
        const reentry=attemptContinuationReentry(ctx,latest);
        if(!reentry.ok)process.exitCode=1;
        return output({ok:reentry.ok,duplicate:true,reentry,
          continuation:stripContinuationBody(loadContinuation(ctx,id))},
          JSON.stringify({duplicate:true,reentry},null,2));
      }
      const competingRef=retainCompetingJudgment(ctx,latest,{decision,reason,payload});
      throw new Error("continuation_revision_conflict: reconciliation_required: "+competingRef);
    }
    throw e;
  }
  appendContinuationAudit(ctx, continuation, "resolved");
  const reentry=attemptContinuationReentry(ctx,continuation);
  if(!reentry.ok) process.exitCode=1;
  output({ok:reentry.ok,continuation:stripContinuationBody(loadContinuation(ctx,id)),
    reentry},formatContinuationResolved(continuation) +
    "\nReentry: " + reentry.status + (reentry.artifact_ref ? " ("+reentry.artifact_ref+")" : ""));
}

function cancelContinuationRecord(ctx, continuation, reason, {requireUnclaimed=false}={}) {
  assertNoClaimedContinuationTerminalBypass(ctx, continuation.id);
  const now = new Date().toISOString();
  continuation.status = "cancelled";
  continuation.updated_at = now;
  continuation.resolution = {
    cancelled_at: now,
    reason,
  };
  if (!Array.isArray(continuation.history)) continuation.history = [];
  continuation.history.push({ at: now, event: "cancelled", reason });
  if(requireUnclaimed){
    continuationRepository(ctx.registryRoot||path.dirname(ctx.configPath)).save(continuation,{requireUnclaimed:true});
    invalidateContinuationsCache();
  }else saveContinuation(ctx, continuation);
  appendContinuationAudit(ctx, continuation, "cancelled");
  return continuation;
}

function cmdContinuationCancel(ctx, id) {
  if (!id) throw new Error("Usage: continuation cancel <id> --reason <text>");
  const continuation = loadContinuation(ctx, id);
  if (continuation.status !== "active" && !(continuation.status === "alive" && (continuation.kind === "human_attention_request" || isScheduledWeekly(continuation)))) throw new Error(`Continuation ${id} is not active (status=${continuation.status}).`);
  const reason = valueFlag("--reason") || argv.join(" ").trim();
  if (!reason) throw new Error("Cancel requires --reason <text>.");
  cancelContinuationRecord(ctx, continuation, reason);
  output({ ok: true, continuation: stripContinuationBody(continuation) }, formatContinuationResolved(continuation));
}

function cmdContinuationAuditBackfill(ctx, id) {
  if (id !== "all" && !/^ctn_[a-f0-9]{8,}$/i.test(id)) {
    throw new Error("Usage: continuation audit-backfill [<resolved-or-cancelled-id>|all]");
  }
  const candidates = loadContinuations(ctx).filter(continuation =>
    (id === "all" || continuation.id === id)
    && ["resolved", "cancelled"].includes(continuation.status)
  );
  if (id !== "all" && candidates.length === 0) {
    throw new Error(`Continuation ${id} is not resolved or cancelled.`);
  }
  const written = candidates.filter(continuation => appendContinuationAudit(ctx, continuation, "backfilled"));
  output(
    { ok: true, protocol: "cogentia.continuation.audit.v1", requested: id, candidates: candidates.length, written: written.map(item => item.id) },
    `Continuations audit backfill: ${written.length}/${candidates.length} event(s) written.`
  );
}

function cmdContinuationsExport(ctx) {
  const includeFull = hasFlag("--full") || hasFlag("--all");
  // Default alive — same role as open issues in current-issues views
  const statusFilter = valueFlag("--status") || "alive";
  const kindFilter = valueFlag("--kind") || "";
  const outputPath = valueFlag("--output") || valueFlag("-o");
  const result = exportContinuations(ctx, { includeFull, statusFilter, kindFilter, outputPath });
  output(result, formatContinuationsExport(result));
}

async function cmdCorpusState(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "export":
    case "report": {
      const skipRemote = hasFlag("--skip-remote");
      const outputPath = valueFlag("--output") || valueFlag("-o") || null;
      const result = await exportCorpusState(ctx, { skipRemote, outputPath });
      return output(result, formatCorpusStateExport(result));
    }
    case "show":
    case "status": {
      const skipRemote = hasFlag("--skip-remote");
      const report = await buildCorpusState(ctx, { skipRemote });
      return output(report, formatCorpusStateMarkdown(report));
    }
    default:
      throw new Error(`Unknown corpus-state subcommand "${sub}". Use export or show.`);
  }
}

async function cmdViews(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "snapshot": {
      const limit = Number(valueFlag("--limit") || 12) || 12;
      const includeRemote = hasFlag("--include-remote");
      const noStoreProbe = hasFlag("--no-store-probe");
      const snapshot = await buildViewsSnapshot(ctx, {
        limit,
        skipRemote: !includeRemote,
        probeStore: !noStoreProbe,
      });
      return output(snapshot, formatViewsSnapshot(snapshot));
    }
    default:
      throw new Error(`Unknown views subcommand "${sub}". Use snapshot.`);
  }
}

/**
 * Compact agent cockpit pack: corpus health + alive work + issues + view URLs.
 * Implementation lives in cogentia.js; MCP only forwards to the daemon.
 */
async function buildViewsSnapshot(ctx, options = {}) {
  const viewsBase = String(
    options.viewsBase
    || process.env.VIEWS_STORE_PUBLIC_BASE
    || VIEWS_STORE_PUBLIC_BASE
    || "https://cogentia.fractavolta.com"
  ).replace(/\/$/, "");
  const limit = Math.max(1, Math.min(Number(options.limit) || 12, 40));
  const skipRemote = options.skipRemote !== false;
  const probeStore = options.probeStore !== false;

  const state = await buildCorpusState(ctx, { skipRemote });
  const allContinuations = loadContinuations(ctx);
  const alive = allContinuations
    .filter((c) => continuationLiveness(c) === "alive")
    .sort(compareContinuations)
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      status: c.status,
      kind: c.kind,
      priority: c.priority || 0,
      title: c.title,
      created_at: c.created_at,
      updated_at: c.updated_at,
      subject: c.subject || {},
      resume: c.resume?.command || `node scripts/cogentia.js continuation inspect ${c.id}`,
    }));
  const liveness = summarizeContinuationLiveness(allContinuations);

  // Open issues: prefer generated export frontmatter (no gh call in snapshot path)
  const issues = summarizeOpenIssuesFromExport(ctx);

  const key_views = [
    {
      id: "corpus-state",
      kind: "corpus-state",
      url: `${viewsBase}/views/corpus-state.md`,
      json: `${viewsBase}/views/corpus-state.json`,
      tag: "kind:corpus-state",
      role: "health_and_debt",
    },
    {
      id: "continuations-list",
      kind: "continuations",
      url: `${viewsBase}/views/continuations-list.md`,
      tag: "kind:continuations",
      role: "continuation_inventory",
    },
    {
      id: "current-issues-list",
      kind: "issues",
      url: `${viewsBase}/views/current-issues-list.md`,
      tag: "kind:issues",
      role: "tracked_work",
    },
    {
      id: "views-home",
      kind: "store",
      url: `${viewsBase}/views`,
      tag: null,
      role: "browser",
    },
  ];

  let store = null;
  if (probeStore) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${viewsBase}/api/views?sort=modified&dir=desc`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      clearTimeout(timer);
      if (res.ok) {
        const body = await res.json();
        const tags = body.tags || {};
        store = {
          ok: true,
          base: viewsBase,
          total_views: body.total ?? body.count ?? null,
          tags: {
            kind: tags.kind || {},
            type: tags.type || {},
          },
          recent: Array.isArray(body.views)
            ? body.views.slice(0, 8).map((v) => ({
                name: v.name,
                kind: v.kind,
                modified: v.modified,
                url: v.url ? `${viewsBase}${v.url.startsWith("/") ? v.url : `/${v.url}`}` : null,
              }))
            : [],
        };
      } else {
        store = { ok: false, base: viewsBase, error: `HTTP ${res.status}` };
      }
    } catch (error) {
      store = {
        ok: false,
        base: viewsBase,
        error: error.name === "AbortError" ? "timeout" : (error.message || String(error)),
      };
    }
  }

  const next_actions = [];
  for (const c of alive.slice(0, 5)) {
    next_actions.push({
      type: "continuation",
      id: c.id,
      title: c.title,
      priority: c.priority,
      hint: "Inspect/resolve alive continuation (external judgment boundary).",
    });
  }
  if (issues.total_open != null && issues.total_open > 0) {
    next_actions.push({
      type: "issues",
      total_open: issues.total_open,
      hint: "Review open GitHub issues list view.",
      url: key_views.find((k) => k.id === "current-issues-list")?.url,
    });
  }
  for (const s of state.signals || []) {
    if (s.level === "warn" || s.level === "error") {
      next_actions.push({
        type: "corpus_signal",
        code: s.code,
        level: s.level,
        message: s.message,
        hint: "Corpus cache / embeddings / remote serving needs attention.",
        url: key_views.find((k) => k.id === "corpus-state")?.url,
      });
    }
  }

  const corpusBlock = {
    signals: state.signals || [],
    index: {
      built: state.local_sqlite?.built,
      ok: state.local_sqlite?.ok,
      documents: state.local_sqlite?.documents,
      documents_public: state.local_sqlite?.documents_public,
      chunks: state.local_sqlite?.chunks,
      searchable_public: state.local_sqlite?.searchable_public,
      index_hash_prefix: (state.local_sqlite?.index_hash || "").slice(0, 16) || null,
      updated_at: state.local_sqlite?.updated_at || null,
    },
    embeddings: {
      built: state.local_embeddings?.built,
      count: state.local_embeddings?.count,
      model: state.local_embeddings?.model,
      dimensions: state.local_embeddings?.dimensions,
      coverage_pct: state.local_embeddings?.coverage_pct,
    },
    remote_supabase: {
      configured: state.remote_supabase?.configured ?? false,
      ok: state.remote_supabase?.ok ?? false,
      skipped: state.remote_supabase?.skipped ?? skipRemote,
      corpus_rows: state.remote_supabase?.corpus_rows ?? null,
    },
  };

  const load = computeLoadV0({
    liveness: liveness.by_liveness,
    issues,
    signals: corpusBlock.signals,
    embeddings: corpusBlock.embeddings,
    index: corpusBlock.index,
    store,
  });

  if (load.mode_recommendation === "crisis" || load.level === "overloaded") {
    next_actions.unshift({
      type: "load",
      level: load.level,
      mode: load.mode_recommendation,
      hint: load.mode_recommendation === "crisis"
        ? "Load crisis: protect critical compute; defer sleep/batch consolidation."
        : "Load high: prefer wake work; sleep jobs only if low-cost preemptible and non-blocking.",
    });
  } else if (load.mode_recommendation === "sleep_ok") {
    next_actions.push({
      type: "load",
      level: load.level,
      mode: load.mode_recommendation,
      hint: "Load calm: sleep/consolidation batches OK (preemptible, resumable, non-realtime).",
    });
  }

  return {
    ok: true,
    protocol: "cogentia.views_snapshot.v1",
    generated_at: new Date().toISOString(),
    generated_by: `cogentia.js v${VERSION}`,
    purpose:
      "Session bootstrap / agent cockpit: where you are, open work, technical debt signals, without dumping SQLite or vectors.",
    views_store_base: viewsBase,
    load,
    /** @deprecated use `load` — French "charge" meant load; kept one version for clients */
    charge: load,
    corpus: corpusBlock,
    continuations: {
      by_liveness: liveness.by_liveness,
      alive_count: liveness.by_liveness.alive || 0,
      listed: alive.length,
      alive,
    },
    issues,
    key_views,
    store,
    next_actions,
    how_to_use: {
      human: `${viewsBase}/views`,
      agent_first_call: "cogentia_views_snapshot (MCP) or: node scripts/cogentia.js --json views snapshot",
      then: [
        "Read load.level / load.mode_recommendation before dispatching batch work.",
        "Prefer alive continuations and warn-level corpus signals.",
        "Use cogentia_context_pack / cogentia_search for corpus questions.",
        "Do not treat this snapshot as a full task system.",
      ],
    },
  };
}

/**
 * Load v0 — workload as load with weights (English: load; French: charge).
 *
 *   load_i   = quantity of a work class (count, gap units, …)
 *   weight_i = relative heaviness of that class (importance + urgency mix)
 *   demand   = min(100, Σ load_i × weight_i)   // total load
 *   capacity = usable headroom (v0: baseline − fabric penalties)
 *   ratio    = demand / capacity                 // utilization
 *
 * Qualifiers name the substrate (judgment, task, retrieval, compute, …).
 * Measure load before dispatching sleep/batch work. Not a full scheduler.
 *
 * Levels: calm | loaded | overloaded | crisis
 * Modes:  sleep_ok | sleep_cautious | wake_only | crisis
 *
 * Sleep work is non-realtime → may later use preemptible/resumable low-cost capacity
 * when mode allows; crisis defers consolidation.
 */
function computeLoadV0(input = {}) {
  const alive = Number(input.liveness?.alive || 0);
  const hibernating = Number(input.liveness?.hibernating || 0);
  const closed = Number(input.liveness?.closed || 0);
  const openIssues = input.issues?.total_open;
  const openIssuesN = openIssues == null ? null : Number(openIssues);
  const signals = Array.isArray(input.signals) ? input.signals : [];
  const warns = signals.filter((s) => s.level === "warn").length;
  const errors = signals.filter((s) => s.level === "error").length;
  const coverage = input.embeddings?.coverage_pct;
  const indexBuilt = input.index?.built !== false && input.index?.ok !== false;
  const storeOk = input.store == null ? null : Boolean(input.store.ok);

  // Canonical weights (v0): heavier weight = more load per unit of work.
  // Urgency-leaning classes weigh more than importance-only backlog.
  const WEIGHTS = Object.freeze({
    alive_continuation: 8,       // urgent judgment
    open_issue: 0.2,             // tracked work (many units, light each)
    open_issues_unknown: 5,      // flat load when export missing
    hibernating_per_20: 1,       // importance-leaning dormant queue
    corpus_warn: 12,
    corpus_error: 20,
    embedding_gap_unit: 0.4,     // per %-point below 85% coverage
    embeddings_missing: 18,      // flat if table absent
    index_down: 35,              // binary structural failure
  });

  /** @type {Array<{id:string,load:number,weight:number,load_contrib:number,axis:string,note:string}>} */
  const workloads = [];

  const pushWorkload = (id, load, weight, axis, note, cap = Infinity) => {
    const L = Math.max(0, Number(load) || 0);
    const W = Number(weight) || 0;
    const raw = L * W;
    const load_contrib = Math.min(cap, Math.round(raw * 1000) / 1000);
    workloads.push({ id, load: L, weight: W, load_contrib, axis, note });
    return load_contrib;
  };

  pushWorkload(
    "alive_continuations",
    alive,
    WEIGHTS.alive_continuation,
    "urgency",
    "Each alive continuation is a unit of judgment load.",
    40
  );

  if (openIssuesN == null) {
    pushWorkload(
      "open_issues_unknown",
      1,
      WEIGHTS.open_issues_unknown,
      "uncertainty",
      "Issues export missing — flat uncertainty load (not a count of issues).",
      5
    );
  } else {
    pushWorkload(
      "open_issues",
      openIssuesN,
      WEIGHTS.open_issue,
      "mixed",
      "Each open issue is a light tracked-work unit (many units expected).",
      30
    );
  }

  pushWorkload(
    "hibernating_backlog",
    Math.floor(hibernating / 20),
    WEIGHTS.hibernating_per_20,
    "importance",
    "Dormant queue: one load unit per 20 hibernating continuations (cooler than alive).",
    12
  );

  pushWorkload(
    "corpus_warns",
    warns,
    WEIGHTS.corpus_warn,
    "urgency",
    "Each corpus-state warn is a unit of infra/cognitive friction.",
    24
  );

  pushWorkload(
    "corpus_errors",
    errors,
    WEIGHTS.corpus_error,
    "urgency",
    "Each corpus-state error is a heavy unit.",
    40
  );

  if (typeof coverage === "number" && Number.isFinite(coverage)) {
    const gapUnits = Math.round(Math.max(0, 85 - coverage) * 10) / 10; // %-points below 85%
    pushWorkload(
      "embedding_coverage_gap",
      gapUnits,
      WEIGHTS.embedding_gap_unit,
      "importance",
      "Sleep-cycle candidate: retrieval memory not fully consolidated (load = gap below 85%).",
      20
    );
  } else if (input.embeddings?.built === false) {
    pushWorkload(
      "embeddings_missing",
      1,
      WEIGHTS.embeddings_missing,
      "importance",
      "Embeddings table missing — flat consolidation debt.",
      18
    );
  }

  pushWorkload(
    "index_unhealthy",
    indexBuilt ? 0 : 1,
    WEIGHTS.index_down,
    "urgency",
    "Binary structural load: index down blocks tooling.",
    35
  );

  let demand = workloads.reduce((s, w) => s + w.load_contrib, 0);
  demand = Math.min(100, Math.round(demand * 10) / 10);

  // Capacity: also a load-bearing budget (weights of available headroom)
  const capacity_workloads = [];
  let capacity = 100;
  capacity_workloads.push({
    id: "baseline",
    load: 1,
    weight: 100,
    load_contrib: 100,
    axis: "capacity",
    note: "v0 nominal capacity (fleet/ONA not fused yet).",
  });
  if (storeOk === false) {
    const pen = 12;
    capacity -= pen;
    capacity_workloads.push({
      id: "views_store_unreachable",
      load: 1,
      weight: -pen,
      load_contrib: -pen,
      axis: "capacity",
      note: "Views Store probe failed — publish/read path degraded.",
    });
  }
  if (!indexBuilt) {
    const pen = 25;
    capacity -= pen;
    capacity_workloads.push({
      id: "index_down",
      load: 1,
      weight: -pen,
      load_contrib: -pen,
      axis: "capacity",
      note: "Index unhealthy reduces usable cognitive capacity.",
    });
  }
  capacity = Math.max(15, Math.min(100, capacity));

  const ratio = Math.round((demand / capacity) * 1000) / 1000;

  let level;
  let mode_recommendation;
  if (!indexBuilt || demand >= 75 || ratio >= 0.9) {
    level = "crisis";
    mode_recommendation = "crisis";
  } else if (demand >= 50 || ratio >= 0.65) {
    level = "overloaded";
    mode_recommendation = "wake_only";
  } else if (demand >= 25 || ratio >= 0.4) {
    level = "loaded";
    mode_recommendation = "sleep_cautious";
  } else {
    level = "calm";
    mode_recommendation = "sleep_ok";
  }

  // Backward-compatible components map (points ≡ load_contrib)
  const components = Object.fromEntries(
    workloads.map((w) => [
      w.id,
      {
        load: w.load,
        weight: w.weight,
        points: w.load_contrib,
        load_contrib: w.load_contrib,
        axis: w.axis,
        note: w.note,
      },
    ])
  );

  const capacity_components = Object.fromEntries(
    capacity_workloads.map((w) => [
      w.id,
      { load: w.load, weight: w.weight, points: w.load_contrib, note: w.note },
    ])
  );

  return {
    protocol: "cogentia.load.v0",
    /** French engineering term for load; not “mental charge”. Prefer English `load`. */
    aliases: { fr: "charge", deprecated_protocol: "cogentia.charge.v0" },
    formula: "demand = Σ (load_i × weight_i); load_ratio = demand / capacity",
    demand_score: demand,
    total_load: demand,
    capacity_score: capacity,
    ratio,
    level,
    mode_recommendation,
    weights: { ...WEIGHTS },
    workloads,
    components,
    capacity_workloads,
    capacity_components,
    inventory: {
      alive,
      hibernating,
      closed,
      open_issues: openIssuesN,
      embedding_coverage_pct: coverage ?? null,
      index_built: indexBuilt,
      store_ok: storeOk,
    },
    policy: {
      workload:
        "A workload is a load: quantity × weight. Qualifiers name the substrate (judgment, task, retrieval, compute, ops…). Caps prevent a single class from monopolizing the 0–100 demand scale.",
      importance_vs_urgency:
        "Importance weights (hibernating, embedding gap) vs urgency weights (alive, errors, index down). Crisis prioritizes urgent-critical paths; sleep consolidates important-but-cooler debt when load allows.",
      sleep:
        "Corpus Sleep Cycle / batch consolidation is not realtime. When mode is sleep_ok (or sleep_cautious with tight budgets), work may use ultra-low-cost preemptible and resumable capacity (spot/preempt VMs, idle nodes, overnight cron).",
      dispatch:
        "Always measure total_load / capacity before dispatching consolidation. Do not start heavy sleep jobs in crisis or wake_only without an explicit override.",
      modes: {
        sleep_ok: "Calm — full sleep batch allowed (still checkpoint judgment).",
        sleep_cautious: "Loaded — only small/cheap consolidations; prefer preemptible.",
        wake_only: "Overloaded — no automatic sleep; human/agent wake work only.",
        crisis: "Protect critical compute; defer consolidation; restore fabric first.",
      },
      naming:
        "English: load (not “mental load” for the mesh). French: charge. Cognitive activity of AI systems is load on a processor under mandate, not classical mind.",
      canonical_doctrine: "cogentia/research/memory_and_corpus_sleep_cycle.md",
    },
  };
}

function summarizeOpenIssuesFromExport(ctx) {
  const registryRepo=ctx.repos.find(r=>r.role==="registry"||r.name==="JeanHuguesRobert");
  const candidates=[path.join(process.env.VIEWS_DIR || "/srv/views","current-issues-list.md"), ...(registryRepo?[path.join(registryRepo.path,"current-issues-list.md"),path.join(registryRepo.path,"current-issues.md")]:[]),path.join(ctx.rootPath||"","current-issues-list.md")];
  const observed=[];
  for(const file of candidates) {
    try {
      const head=fs.readFileSync(file,"utf8").split(/\r?\n---(?:\r?\n|$)/,1)[0];
      const total=head.match(/^total_issues:\s*(\d+)\s*$/m);
      const generated=head.match(/^generated_at:\s*["']?([^\n"']+)/m)?.[1]?.trim();
      if(!total||!Number.isFinite(Date.parse(generated))||!/^visibility: public\s*$/m.test(head))continue;
      observed.push({source:path.basename(file),total_open:Number(total[1]),generated_at:generated,note:"From freshest valid public issue export frontmatter."});
    } catch { /* try next */ }
  }
  return observed.sort((a,b)=>Date.parse(b.generated_at)-Date.parse(a.generated_at))[0] || {source:null,total_open:null,generated_at:null,note:"No valid public issue export found. Run publish push current-issues-list on Views Store host."};
}

function formatViewsSnapshot(snapshot) {
  const lines = ["\nViews snapshot (agent cockpit)\n"];
  lines.push(`Generated: ${snapshot.generated_at}`);
  lines.push(`Views Store: ${snapshot.views_store_base}`);
  lines.push("");
  const loadInfo = snapshot.load || snapshot.charge;
  if (loadInfo) {
    const ch = loadInfo;
    lines.push(
      `Load: ${ch.level} (total_load ${ch.total_load ?? ch.demand_score}/100 · capacity ${ch.capacity_score}/100 · ratio ${ch.ratio})`
    );
    lines.push(`Mode recommendation: ${ch.mode_recommendation}`);
    lines.push(`  formula: demand = Σ (load × weight); ratio = demand / capacity`);
    if (Array.isArray(ch.workloads) && ch.workloads.length) {
      lines.push("  workloads (load × weight → contrib):");
      for (const w of ch.workloads) {
        if (!w.load_contrib) continue;
        lines.push(
          `    - ${w.id}: ${w.load} × ${w.weight} = ${w.load_contrib} [${w.axis || "?"}]`
        );
      }
    }
    lines.push(`  sleep_ok = consolidation OK (preemptible/resumable OK)`);
    lines.push(`  sleep_cautious | wake_only | crisis = measure first, defer heavy sleep`);
    lines.push("");
  }
  lines.push("Corpus signals:");
  for (const s of snapshot.corpus?.signals || []) {
    lines.push(`- [${s.level}] ${s.code}: ${s.message}`);
  }
  lines.push("");
  lines.push(
    `Index: built=${snapshot.corpus?.index?.built} chunks=${snapshot.corpus?.index?.chunks} ` +
    `embeddings=${snapshot.corpus?.embeddings?.count} (coverage ${snapshot.corpus?.embeddings?.coverage_pct ?? "—"}%)`
  );
  lines.push(
    `Continuations alive: ${snapshot.continuations?.alive_count} ` +
    `(hibernating ${snapshot.continuations?.by_liveness?.hibernating ?? 0}, ` +
    `closed ${snapshot.continuations?.by_liveness?.closed ?? 0})`
  );
  if (snapshot.issues?.total_open != null) {
    lines.push(`Open issues (export): ${snapshot.issues.total_open}`);
  } else {
    lines.push(`Open issues: ${snapshot.issues?.note || "unknown"}`);
  }
  if (snapshot.store?.ok) {
    lines.push(`Store views: ${snapshot.store.total_views}`);
  } else if (snapshot.store) {
    lines.push(`Store probe: ${snapshot.store.error || "failed"}`);
  }
  lines.push("");
  lines.push("Alive continuations:");
  for (const c of snapshot.continuations?.alive || []) {
    lines.push(`- ${c.id} p${c.priority} [${c.kind}] ${c.title}`);
  }
  if (!(snapshot.continuations?.alive || []).length) lines.push("- (none)");
  lines.push("");
  lines.push("Key views:");
  for (const v of snapshot.key_views || []) {
    lines.push(`- ${v.id}: ${v.url}`);
  }
  return lines.join("\n");
}

/**
 * Consolidated corpus heat map: local SQLite cache + embeddings + optional
 * Supabase serving layer. Metadata / counts only — never dumps vectors or bodies.
 */
async function buildCorpusState(ctx, options = {}) {
  const generatedAt = new Date().toISOString();
  const index = await indexStatus(ctx);
  const embeddings = await embeddingsStatus(ctx);

  // Optional per-repo breakdown from local DB (cheap aggregates)
  let chunksByRepo = [];
  let embeddingsByRepo = [];
  let dbFile = null;
  try {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (opened.ok) {
      dbFile = {
        path: opened.path,
        bytes: fs.existsSync(opened.path) ? fs.statSync(opened.path).size : null,
      };
      const { db } = opened;
      try {
        const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
        if (tables.includes("chunks")) {
          chunksByRepo = db.prepare(`
            SELECT repo, COUNT(*) AS chunks,
                   SUM(CASE WHEN searchable_public = 1 THEN 1 ELSE 0 END) AS searchable_public
            FROM chunks GROUP BY repo ORDER BY chunks DESC
          `).all();
        }
        if (tables.includes("embeddings")) {
          embeddingsByRepo = db.prepare(`
            SELECT repo, COUNT(*) AS embeddings FROM embeddings GROUP BY repo ORDER BY embeddings DESC
          `).all();
        }
      } finally {
        closeIndexDatabase(db);
      }
    }
  } catch {
    /* keep empty breakdowns */
  }

  let remote = { ok: false, configured: false, skipped: true };
  if (!options.skipRemote) {
    try {
      remote = await retrievalSupabaseStatus({
        indexHash: index.index_hash || "",
      });
      remote.skipped = false;
      // Compare local index_hash to remote sample if both present
      if (remote.ok && index.index_hash && Array.isArray(remote.index_hashes_sample)) {
        const match = remote.index_hashes_sample.find(h => h.index_hash === index.index_hash);
        remote.local_index_hash = index.index_hash;
        remote.local_hash_in_remote_sample = Boolean(match);
      }
    } catch (e) {
      remote = { ok: false, configured: false, skipped: false, error: e.message || String(e) };
    }
  }

  const chunkCount = Number(index.chunks || 0);
  const embCount = Number(embeddings.count || 0);
  const coverage = chunkCount > 0 ? embCount / chunkCount : null;

  const signals = [];
  if (!index.built) signals.push({ level: "warn", code: "index_not_built", message: "Local SQLite index is not built." });
  else signals.push({ level: "ok", code: "index_built", message: `Index built (${chunkCount} chunks).` });
  if (!embeddings.built) signals.push({ level: "warn", code: "embeddings_missing", message: "No local embeddings table/rows." });
  else if (coverage != null && coverage < 0.5) {
    signals.push({ level: "warn", code: "embeddings_sparse", message: `Local embedding coverage ${(coverage * 100).toFixed(1)}% of chunks.` });
  } else if (embeddings.built) {
    signals.push({ level: "ok", code: "embeddings_present", message: `${embCount} local embedding rows.` });
  }
  if (remote.skipped) signals.push({ level: "info", code: "remote_skipped", message: "Remote Supabase probe skipped." });
  else if (!remote.configured) signals.push({ level: "info", code: "remote_not_configured", message: "Supabase not configured here (expected on some workstations)." });
  else if (!remote.ok) signals.push({ level: "warn", code: "remote_probe_failed", message: remote.message || remote.error || "Supabase probe failed." });
  else signals.push({ level: "ok", code: "remote_reachable", message: `Supabase reachable (${remote.corpus_rows ?? "?"} rows for corpus_key).` });

  const {
    path: _indexPath,
    registry: _registryPath,
    ...indexPublic
  } = index || {};
  const {
    path: _embPath,
    ...embeddingsPublic
  } = embeddings || {};

  return {
    ok: true,
    generated_at: generatedAt,
    generated_by: `cogentia.js v${VERSION}`,
    purpose: "Consolidated current-state of corpus caches/serving layers (no vector or body dumps).",
    local_sqlite: {
      ...indexPublic,
      path_basename: index?.path ? path.basename(index.path) : null,
      db_file_bytes: dbFile?.bytes ?? null,
      chunks_by_repo: chunksByRepo,
    },
    local_embeddings: {
      ...embeddingsPublic,
      path_basename: embeddings?.path ? path.basename(embeddings.path) : null,
      coverage_of_chunks: coverage,
      coverage_pct: coverage == null ? null : Math.round(coverage * 1000) / 10,
      embeddings_by_repo: embeddingsByRepo,
    },
    remote_supabase: remote,
    retrieval_backend_env: process.env.COGENTIA_RETRIEVAL_BACKEND || null,
    supabase_configured_env: retrievalSupabaseConfigured(),
    signals,
    cross_refs: {
      view_id: "corpus-state",
      view_url: `${VIEWS_STORE_PUBLIC_BASE}/views/corpus-state.md`,
      relation: "operational_export",
      kind: "corpus-state",
      repo: null,
      github: {
        full_name: "JeanHuguesRobert/cogentia",
        path: "docs/views-store.md",
        url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/views-store.md",
        note: "Views Store + corpus-state contract",
      },
      site: null,
      local_store: "JeanHuguesRobert/.cogentia/index/corpus.sqlite (cache, not published wholesale)",
      remote_store: "Supabase public.retrieval_chunks (serving layer; vectors stay remote)",
    },
  };
}

function formatCorpusStateMarkdown(report) {
  const idx = report.local_sqlite || {};
  const emb = report.local_embeddings || {};
  const remote = report.remote_supabase || {};
  const lines = [];
  lines.push("---");
  lines.push(`title: "Corpus State Report"`);
  lines.push(`last_modified_at: ${today()}`);
  lines.push("generated_by: cogentia.js");
  lines.push(`generated_at: ${report.generated_at}`);
  lines.push("document_role: operational");
  lines.push("document_kind: corpus-state");
  lines.push("visibility: public");
  lines.push("content_type: state_summary");
  lines.push("note: Metadata and counts only — no embedding vectors or chunk bodies.");
  if (report.cross_refs) {
    lines.push("cross_refs:");
    lines.push(crossRefsToYaml(report.cross_refs, 1));
  }
  lines.push("---");
  lines.push("");
  lines.push("# Corpus State Report");
  lines.push("");
  lines.push(`_${GENERATED_NOTE}_`);
  lines.push("");
  lines.push(report.purpose || "");
  lines.push("");
  lines.push(`**Generated:** ${report.generated_at}`);
  lines.push("");
  lines.push("## Health signals");
  lines.push("");
  lines.push("| Level | Code | Message |");
  lines.push("|-------|------|---------|");
  for (const s of report.signals || []) {
    lines.push(`| ${s.level} | \`${s.code}\` | ${s.message} |`);
  }
  lines.push("");
  lines.push("## Local SQLite index cache");
  lines.push("");
  lines.push("This is the **workstation / node cache** (`.cogentia/index/corpus.sqlite`): documents, FTS chunks, edges. It is **not** mirrored wholesale to the Views Store.");
  lines.push("");
  lines.push("| Field | Value |");
  lines.push("|-------|-------|");
  lines.push(`| Built | ${idx.built ? "yes" : "no"} |`);
  lines.push(`| OK | ${idx.ok ? "yes" : "no"} |`);
  lines.push(`| Schema | ${idx.schema_version || "—"} |`);
  lines.push(`| Index hash | \`${(idx.index_hash || "").slice(0, 16)}${idx.index_hash ? "…" : ""}\` |`);
  lines.push(`| Updated | ${idx.updated_at || "—"} |`);
  lines.push(`| Mode | ${idx.mode || "—"} |`);
  lines.push(`| Documents (all / public) | ${idx.documents ?? "—"} / ${idx.documents_public ?? "—"} |`);
  lines.push(`| Chunks (all / searchable public) | ${idx.chunks ?? "—"} / ${idx.searchable_public ?? "—"} |`);
  lines.push(`| Edges | ${idx.edges ?? "—"} |`);
  lines.push(`| FTS5 | ${idx.fts5_available ? "yes" : "no"} |`);
  lines.push(`| DB file (basename) | ${idx.path_basename || "corpus.sqlite"} |`);
  if (idx.db_file_bytes != null) lines.push(`| DB size | ${Math.round(idx.db_file_bytes / 1024)} KB |`);
  lines.push("");
  if (idx.vector_cache) {
    const vc = idx.vector_cache;
    lines.push("### sqlite-vec acceleration");
    lines.push("");
    lines.push(`Status: **${vc.status || (vc.ok ? "ok" : "n/a")}** · embedding rows in vec path: ${vc.embedding_rows ?? "—"}`);
    lines.push("");
    if (Array.isArray(vc.indexes) && vc.indexes.length) {
      lines.push("| Table | Dims | vec_rows | Status |");
      lines.push("|-------|------|----------|--------|");
      for (const v of vc.indexes) {
        lines.push(`| ${v.table_name} | ${v.dimensions} | ${v.vec_rows} | ${v.status} |`);
      }
      lines.push("");
    }
  }
  if (Array.isArray(idx.chunks_by_repo) && idx.chunks_by_repo.length) {
    lines.push("### Chunks by repository (local)");
    lines.push("");
    lines.push("| Repo | Chunks | Searchable public |");
    lines.push("|------|--------|-------------------|");
    for (const r of idx.chunks_by_repo.slice(0, 30)) {
      lines.push(`| ${r.repo} | ${r.chunks} | ${r.searchable_public ?? "—"} |`);
    }
    lines.push("");
  }

  lines.push("## Local embeddings cache");
  lines.push("");
  lines.push("Vectors live **inside the same SQLite file** (and optional sqlite-vec tables). Views Store only carries this summary.");
  lines.push("");
  lines.push("| Field | Value |");
  lines.push("|-------|-------|");
  lines.push(`| Built | ${emb.built ? "yes" : "no"} |`);
  lines.push(`| Rows | ${emb.count ?? 0} |`);
  lines.push(`| Model | ${emb.model || "—"} |`);
  lines.push(`| Dimensions | ${emb.dimensions ?? "—"} |`);
  lines.push(`| Coverage of chunks | ${emb.coverage_pct == null ? "—" : `${emb.coverage_pct}%`} |`);
  lines.push(`| Created (min) | ${emb.created_at || "—"} |`);
  lines.push("");
  if (Array.isArray(emb.providers) && emb.providers.length) {
    lines.push("| Provider | Model | Dims | Count |");
    lines.push("|----------|-------|------|-------|");
    for (const p of emb.providers) {
      lines.push(`| ${p.provider} | ${p.model_name} | ${p.dimensions} | ${p.count} |`);
    }
    lines.push("");
  }
  if (Array.isArray(emb.embeddings_by_repo) && emb.embeddings_by_repo.length) {
    lines.push("### Embeddings by repository (local)");
    lines.push("");
    lines.push("| Repo | Embeddings |");
    lines.push("|------|------------|");
    for (const r of emb.embeddings_by_repo.slice(0, 30)) {
      lines.push(`| ${r.repo} | ${r.embeddings} |`);
    }
    lines.push("");
  }

  lines.push("## Remote Supabase / Postgres (serving layer)");
  lines.push("");
  lines.push("Public retrieval may use `public.retrieval_chunks` (pgvector). **Do not publish vectors** to the Views Store; this section is inventory only.");
  lines.push("");
  if (remote.skipped) {
    lines.push("_Remote probe skipped (`--skip-remote`)._");
  } else if (!remote.configured) {
    lines.push(`_Not configured in this environment_ (${remote.reason || remote.message || "no credentials"}).`);
  } else if (!remote.ok) {
    lines.push(`**Probe failed:** ${remote.message || remote.error}`);
  } else {
    lines.push("| Field | Value |");
    lines.push("|-------|-------|");
    lines.push(`| Host | ${remote.supabase_url_host || "—"} |`);
    lines.push(`| Corpus key | \`${remote.corpus_key || "—"}\` |`);
    lines.push(`| Total rows (table) | ${remote.total_rows ?? "—"} |`);
    lines.push(`| Rows for corpus_key | ${remote.corpus_rows ?? "—"} |`);
    lines.push(`| Latest updated (sample) | ${remote.latest_updated_at || "—"} |`);
    lines.push(`| Local index hash seen in sample | ${remote.local_hash_in_remote_sample == null ? "—" : remote.local_hash_in_remote_sample ? "yes" : "no"} |`);
    lines.push(`| Vectors in this report | no |`);
    lines.push("");
    if (remote.sample_note) lines.push(`_${remote.sample_note}_`);
    lines.push("");
  }
  lines.push("");
  lines.push("## Why not dump the data?");
  lines.push("");
  lines.push("- **SQLite cache** can be hundreds of MB with FTS + embeddings; regenerable via `index rebuild` / `embeddings import-cache`.");
  lines.push("- **Supabase vectors** are a serving layer; the useful public artifact is *freshness, coverage, and hash alignment*, not the float arrays.");
  lines.push("- Future uses (drift alerts, multi-node sync dashboards) still only need these **state** fields plus optional targeted samples.");
  lines.push("");
  lines.push("## Related commands");
  lines.push("");
  lines.push("```bash");
  lines.push("node scripts/cogentia.js index status --json");
  lines.push("node scripts/cogentia.js embeddings status --json");
  lines.push("node scripts/cogentia.js corpus-state export");
  lines.push("node scripts/cogentia.js publish push corpus-state");
  lines.push("```");
  lines.push("");
  return lines.join("\n");
}

async function exportCorpusState(ctx, options = {}) {
  const report = await buildCorpusState(ctx, { skipRemote: options.skipRemote });
  const registryRepo = ctx.repos.find(r => r.role === "registry" || r.name === "JeanHuguesRobert");
  const baseDir = options.outputPath
    ? path.dirname(path.resolve(options.outputPath))
    : (registryRepo ? registryRepo.path : path.join(ctx.rootPath, ".cogentia"));
  const mdName = options.outputPath && options.outputPath.endsWith(".md")
    ? path.basename(options.outputPath)
    : "corpus-state.md";
  const mdPath = options.outputPath && options.outputPath.endsWith(".md")
    ? path.resolve(options.outputPath)
    : path.join(baseDir, mdName);
  const jsonPath = mdPath.replace(/\.md$/i, ".json");

  // Only public repositories may be named in the published breakdowns.
  const publicRepoNames = new Set(ctx.repos.filter(repo => repoVisibility(repo) === "public").map(repo => repo.name));
  const publicReport = JSON.parse(JSON.stringify(report));
  publicReport.local_sqlite.chunks_by_repo = (publicReport.local_sqlite.chunks_by_repo || []).filter(row => publicRepoNames.has(row.repo));
  publicReport.local_embeddings.embeddings_by_repo = (publicReport.local_embeddings.embeddings_by_repo || []).filter(row => publicRepoNames.has(row.repo));
  if (Array.isArray(publicReport.local_embeddings.repos)) publicReport.local_embeddings.repos = publicReport.local_embeddings.repos.filter(name => publicRepoNames.has(name));
  if (publicReport.local_sqlite) delete publicReport.local_sqlite.path;
  if (publicReport.local_embeddings) delete publicReport.local_embeddings.path;
  const md = formatCorpusStateMarkdown(publicReport);
  const preflight_failed = preflightWritableTargets([
    { repo: registryRepo?.name || "local", path: mdPath, full_path: mdPath },
    { repo: registryRepo?.name || "local", path: jsonPath, full_path: jsonPath },
  ]);
  if (preflight_failed.length) {
    return { ok: false, output_path: mdPath, json_path: jsonPath, preflight_failed, signals: report.signals, summary: {} };
  }
  ensureDir(path.dirname(mdPath));
  fs.writeFileSync(mdPath, ensureFinalNewline(md), "utf8");
  fs.writeFileSync(jsonPath, ensureFinalNewline(JSON.stringify(publicReport, null, 2)), "utf8");

  return {
    ok: true,
    output_path: mdPath,
    json_path: jsonPath,
    bytes_md: Buffer.byteLength(md, "utf8"),
    bytes_json: fs.statSync(jsonPath).size,
    signals: report.signals,
    summary: {
      index_built: report.local_sqlite?.built,
      chunks: report.local_sqlite?.chunks,
      embeddings: report.local_embeddings?.count,
      coverage_pct: report.local_embeddings?.coverage_pct,
      remote_configured: report.remote_supabase?.configured,
      remote_ok: report.remote_supabase?.ok,
    },
  };
}

function formatCorpusStateExport(result) {
  const lines = ["\nCorpus state export\n"];
  if (result.preflight_failed?.length) {
    lines.push("Preflight failed; no state files were written:");
    for (const item of result.preflight_failed) lines.push(`- ${item.path} (${item.error})`);
    return lines.join("\n");
  }
  lines.push(`Markdown: ${result.output_path} (${Math.round((result.bytes_md || 0) / 1024)}KB)`);
  lines.push(`JSON: ${result.json_path} (${Math.round((result.bytes_json || 0) / 1024)}KB)`);
  if (result.summary) {
    lines.push(`Index built: ${result.summary.index_built}`);
    lines.push(`Chunks: ${result.summary.chunks}`);
    lines.push(`Embeddings: ${result.summary.embeddings} (coverage ${result.summary.coverage_pct ?? "—"}%)`);
    lines.push(`Remote: configured=${result.summary.remote_configured} ok=${result.summary.remote_ok}`);
  }
  return lines.join("\n");
}

async function cmdIndex(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "status": {
      const result = await indexStatus(ctx);
      return output(result, formatIndexStatus(result));
    }
    case "estimate": {
      const model = valueFlag("--model") || "text-embedding-3-small";
      const result = await indexEstimate(ctx, {
        repo: valueFlag("--repo") || "all",
        profile: valueFlag("--profile") || "workspace",
        dimensions: parseIntegerList(valueFlag("--dimensions"), DEFAULT_ESTIMATE_DIMENSIONS),
        model,
        pricePer1m: Number(valueFlag("--price-per-1m") || DEFAULT_EMBEDDING_PRICE_PER_1M[model] || 0) || 0,
        maxFileBytes: Number(valueFlag("--max-file-bytes") || 1000000) || 1000000,
        indexPolicyPath: valueFlag("--index-policy") || null,
        includeArchive: takeFlag("--include-archive"),
      });
      return output(result, formatIndexEstimate(result));
    }
    case "rebuild": {
      const result = await indexRebuild(ctx, { mode: "rebuild" });
      return output(result, formatIndexRebuild(result));
    }
    case "update": {
      const result = await indexRebuild(ctx, { mode: "update", reconcile: takeFlag("--reconcile") });
      return output(result, formatIndexRebuild(result));
    }
    case "qualify": {
      const ref=argv.shift()||"";
      const result=await indexQualify(ctx,ref);
      return output(result,JSON.stringify(result,null,2));
    }
    case "explore": {
      const query=argv.shift()||"";
      if(!query)throw new Error('Usage: index explore "<query>" [--repo <name|all>] [--limit <n>]');
      const result=await indexExplore(ctx,query,{repo:valueFlag("--repo")||"all",limit:Number(valueFlag("--limit")||25)||25});
      return output(result,formatIndexSearch(result));
    }
    case "search": {
      const query = argv.shift() || "";
      if (!query) throw new Error('Usage: index search "<query>" [--repo <name|all>] [--limit <n>] [--json]');
      const result = await indexSearch(ctx, query, {
        repo: valueFlag("--repo") || "all",
        limit: Number(valueFlag("--limit") || 25) || 25,
      });
      return output(result, formatIndexSearch(result));
    }
    default:
      throw new Error(`Unknown index subcommand "${sub}". Use status, estimate, rebuild, update, search, explore, or qualify.`);
  }
}

async function cmdEmbeddings(sub) {
  const ctx = loadContext();
  switch (sub) {
    case "status": {
      const result = await embeddingsStatus(ctx);
      return output(result, formatEmbeddingsStatus(result));
    }
    case "index": {
      const result = await indexEmbeddings(ctx, {
        repo: valueFlag("--repo") || "all",
        path: valueFlag("--path") || null,
        limit: Number(valueFlag("--limit") || 1000) || 1000,
        force: takeFlag("--force"),
        view: valueFlag("--view") || "public",
        provider: valueFlag("--provider") || null,
        profile: valueFlag("--profile") || null,
        envFile: valueFlag("--env-file") || null,
        maxChars: Number(valueFlag("--max-chars") || 30000) || 30000,
        includeGenerated: takeFlag("--include-generated"),
      });
      return output(result, result.continuation ? formatEmbeddingContinuation(result) : formatEmbeddingsIndex(result));
    }
    case "store": {
      // Store embeddings provided by external agent (after continuation resolution)
      const payloadPath = argv.shift();
      if (!payloadPath) throw new Error("Usage: embeddings store <embeddings.json>");
      const payload = JSON.parse(fs.readFileSync(payloadPath, "utf8"));
      const result = await storeEmbeddings(ctx, payload.embeddings || []);
      return output(result, formatEmbeddingsStore(result));
    }
    case "export-cache": {
      const outputPath = valueFlag("--output") || optionalPositional("");
      if (!outputPath) throw new Error("Usage: embeddings export-cache --output <cache.jsonl[.gz]>");
      const result = await exportEmbeddingCache(ctx, {
        outputPath,
        view: valueFlag("--view") || "public",
        repo: valueFlag("--repo") || "all",
        provider: valueFlag("--provider") || null,
        model: valueFlag("--model") || null,
        dimensions: Number(valueFlag("--dimensions") || 0) || null,
        profile: valueFlag("--profile") || null,
        limit: Number(valueFlag("--limit") || 0) || null,
      });
      return output(result, formatEmbeddingCacheExport(result));
    }
    case "import-cache": {
      const inputPath = argv.shift();
      if (!inputPath) throw new Error("Usage: embeddings import-cache <cache.jsonl[.gz]>");
      const result = await importEmbeddingCache(ctx, inputPath, {
        dryRun: takeFlag("--dry-run"),
        provider: valueFlag("--provider") || null,
        model: valueFlag("--model") || null,
        dimensions: Number(valueFlag("--dimensions") || 0) || null,
      });
      return output(result, formatEmbeddingCacheImport(result));
    }
    case "sync-plan": {
      const inputPath = argv.shift();
      if (!inputPath) throw new Error("Usage: embeddings sync-plan <cache.jsonl[.gz]>");
      const result = await planEmbeddingCacheImport(ctx, inputPath, {
        provider: valueFlag("--provider") || null,
        model: valueFlag("--model") || null,
        dimensions: Number(valueFlag("--dimensions") || 0) || null,
      });
      return output(result, formatEmbeddingCachePlan(result));
    }
    case "prune": {
      const result = await pruneEmbeddings(ctx, {
        provider: valueFlag("--provider") || null,
        model: valueFlag("--model") || null,
        dimensions: Number(valueFlag("--dimensions") || 0) || null,
        notDimensions: Number(valueFlag("--not-dimensions") || 0) || null,
        apply: takeFlag("--apply"),
      });
      return output(result, formatEmbeddingsPrune(result));
    }
    case "vec-status": {
      const result = await vecEmbeddingsStatus(ctx);
      return output(result, formatVecEmbeddingsStatus(result));
    }
    case "vec-rebuild": {
      const result = await rebuildVecEmbeddings(ctx, {
        dimensions: Number(valueFlag("--dimensions") || 0) || null,
      });
      return output(result, formatVecEmbeddingsRebuild(result));
    }
    case "benchmark": {
      const result = await benchmarkSemanticRetrieval(ctx, {
        query: valueFlag("--query") || argv.join(" ").trim(),
        repo: valueFlag("--repo") || "all",
        limit: Number(valueFlag("--limit") || 10) || 10,
        view: valueFlag("--view") || "public",
        iterations: Number(valueFlag("--iterations") || 5) || 5,
      });
      return output(result, formatSemanticBenchmark(result));
    }
    case "search": {
      const query = argv.shift() || "";
      if (!query) throw new Error('Usage: embeddings search "<query>" [--repo <name|all>] [--limit <n>] [--json]');
      const result = await semanticSearch(ctx, query, {
        repo: valueFlag("--repo") || "all",
        limit: Number(valueFlag("--limit") || 10) || 10,
        provider: valueFlag("--provider") || null,
        profile: valueFlag("--profile") || null,
        envFile: valueFlag("--env-file") || null,
      });
      return output(result, result.ok ? formatEmbeddingContinuation(result) : formatEmbeddingsSearch(result));
    }
    case "search-with": {
      // Execute semantic search with provided query embedding (after continuation resolution)
      const embeddingPath = argv.shift();
      if (!embeddingPath) throw new Error("Usage: embeddings search-with <query_embedding.json> [--provider <name>] [--cache-query] [--priority <criteria>]");
      const payload = JSON.parse(fs.readFileSync(embeddingPath, "utf8"));
      const query = valueFlag("--query") || payload.query || "";
      const modelName = valueFlag("--model") || valueFlag("--model-name") || payload.model_name || null;
      const dimensions = Number(valueFlag("--dimensions") || payload.dimensions || 0) || null;
      const provider = valueFlag("--provider") || payload.provider || null;
      const repo = valueFlag("--repo") || "all";
      const limit = Number(valueFlag("--limit") || 10) || 10;
      const view = valueFlag("--view") || "public";
      const priority = valueFlag("--priority") || "balanced";
      if ((payload.provider&&payload.provider!==provider)||(payload.model_name&&payload.model_name!==modelName)||
          (payload.dimensions&&Number(payload.dimensions)!==dimensions)) {
        const refused={ok:false,error:"query_embedding_identity_mismatch"};
        return output(refused,formatEmbeddingsSearch(refused));
      }
      const cacheRequested=takeFlag("--cache-query");
      let query_cache=null;
      const result = await semanticSearchWithEmbedding(ctx, payload.query_embedding, {
        query,
        repo,
        limit,
        view,
        provider,
        modelName,
        dimensions,
        policy: payload.policy ?? null,
        priority,
      });
      if(cacheRequested&&result.ok){
        query_cache=await cacheQueryEmbedding(ctx,payload,{query,provider,modelName,dimensions,source:"search-with"});
        result.query_cache=query_cache;
      }
      if (query_cache?.ok && result.ok) {
        result.semantic_result_cache = await cacheSemanticQueryResults(ctx, query_cache, result, {
          view,
          repo,
          limit,
        });
      }
      return output(result, formatEmbeddingsSearch(result));
    }
    case "cache-query": {
      const embeddingPath = argv.shift();
      if (!embeddingPath) throw new Error("Usage: embeddings cache-query <query_embedding.json> [--query <text>] [--provider <name>] [--model <name>] [--dimensions <n>]");
      const payload = JSON.parse(fs.readFileSync(embeddingPath, "utf8"));
      const result = await cacheQueryEmbedding(ctx, payload, {
        query: valueFlag("--query") || payload.query || "",
        provider: valueFlag("--provider") || payload.provider || null,
        modelName: valueFlag("--model") || valueFlag("--model-name") || payload.model_name || null,
        dimensions: Number(valueFlag("--dimensions") || payload.dimensions || 0) || null,
        source: valueFlag("--source") || "manual",
      });
      if (result.ok && payload.search_result?.ok) {
        result.semantic_result_cache = await cacheSemanticQueryResults(ctx, result, payload.search_result, {
          view: payload.search_result.view || payload.context?.view || "public",
          repo: payload.search_result.repo || payload.context?.repo || "all",
          limit: payload.search_result.count || payload.context?.limit || 10,
        });
      }
      return output(result, formatQueryEmbeddingCache(result));
    }
    case "operium-sync": {
      // Generate Operium-compatible YAML report for embedding metrics
      const outputPath = valueFlag("--output") || "../operium/services/embeddings.yaml";
      const publicView = takeFlag("--public");
      const opened = await openIndexDatabase({ create: false, readOnly: true });
      if (!opened.ok) {
        return { ok: false, error: opened.error || opened.code };
      }
      const { db } = opened;
      try {
        const result = await generateOperiumEmbeddingsReport(db, {
          outputPath,
          publicView,
        });
        return {
          ok: true,
          report: result.report,
          path: result.outputPath,
          message: `Operium report written to ${result.outputPath}`,
        };
      } catch (error) {
        return { ok: false, error: error.message, stack: error.stack };
      }
    }
    default:
      throw new Error(`Unknown embeddings subcommand "${sub}". Use status, index, store, export-cache, import-cache, sync-plan, prune, vec-status, vec-rebuild, benchmark, search, search-with, cache-query, or operium-sync.`);
  }
}

async function embeddingsStatus(ctx) {
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) {
    return {
      ok: false,
      built: false,
      path: opened.path,
      message: opened.code === "index_not_built" ? "Index not built. Run: cogentia.js index rebuild" : opened.error,
    };
  }
  const { db, path: dbPath } = opened;
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
    const hasEmbeddings = tables.includes("embeddings");
    let count = 0;
    let model = null;
    let dimensions = null;
    let created = null;
    let repos = [];
    let providers = [];
    if (hasEmbeddings) {
      count = scalar(db, "SELECT count(*) FROM embeddings");
      providers = db.prepare("SELECT provider, model_name, dimensions, COUNT(*) as count FROM embeddings GROUP BY provider, model_name, dimensions ORDER BY provider, model_name, dimensions").all();
      const preferred = DEFAULT_EMBEDDING_PROFILES.openai;
      const preferredMeta = db.prepare(`
        SELECT model_name, dimensions, MIN(created_at) AS created_at
        FROM embeddings
        WHERE provider = ? AND model_name = ? AND dimensions = ?
        GROUP BY model_name, dimensions
      `).get(preferred.provider, preferred.model_name, preferred.dimensions);
      const meta = preferredMeta || db.prepare("SELECT model_name, dimensions, MIN(created_at) AS created_at FROM embeddings GROUP BY model_name, dimensions ORDER BY count(*) DESC LIMIT 1").get();
      if (meta) {
        model = meta.model_name;
        dimensions = meta.dimensions;
        created = meta.created_at;
      }
      repos = db.prepare("SELECT DISTINCT repo FROM embeddings ORDER BY repo").all().map(r => r.repo);
    }

    return {
      ok: hasEmbeddings,
      built: hasEmbeddings,
      path: dbPath,
      count,
      model,
      dimensions,
      created_at: created,
      repos,
      providers, // NEW: multi-provider breakdown
    };
  } catch (e) {
    return { ok: false, built: false, path: dbPath, error: e.message };
  } finally {
    closeIndexDatabase(db);
  }
}

async function pruneEmbeddings(ctx, options = {}) {
  const opened = await openIndexDatabase({ create: false });
  if (!opened.ok) {
    return {
      ok: false,
      applied: false,
      path: opened.path,
      error: opened.error || opened.code,
      code: opened.code,
    };
  }
  const { db, path: dbPath } = opened;
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
    if (!tables.includes("embeddings")) {
      return { ok: true, applied: false, path: dbPath, count: 0, candidates: [], message: "No embeddings table." };
    }
    const filters = [];
    const params = [];
    if (options.provider) {
      filters.push("provider = ?");
      params.push(options.provider);
    }
    if (options.model) {
      filters.push("model_name = ?");
      params.push(options.model);
    }
    if (options.dimensions) {
      filters.push("dimensions = ?");
      params.push(options.dimensions);
    }
    if (options.notDimensions) {
      filters.push("dimensions != ?");
      params.push(options.notDimensions);
    }
    if (!filters.length) {
      return {
        ok: false,
        applied: false,
        path: dbPath,
        error: "missing_filter",
        message: "Refusing to prune without --provider, --model, --dimensions, or --not-dimensions.",
      };
    }
    const where = filters.join(" AND ");
    const candidates = db.prepare(`
      SELECT provider, model_name, dimensions, COUNT(*) AS count
      FROM embeddings
      WHERE ${where}
      GROUP BY provider, model_name, dimensions
      ORDER BY provider, model_name, dimensions
    `).all(...params);
    const count = sum(candidates, r => r.count);
    let deleted = 0;
    if (options.apply && count > 0) {
      const result = db.prepare(`DELETE FROM embeddings WHERE ${where}`).run(...params);
      deleted = Number(result.changes || 0);
    }
    const remaining = db.prepare(`
      SELECT provider, model_name, dimensions, COUNT(*) AS count
      FROM embeddings
      GROUP BY provider, model_name, dimensions
      ORDER BY provider, model_name, dimensions
    `).all();
    return {
      ok: true,
      applied: Boolean(options.apply),
      path: dbPath,
      filters: {
        provider: options.provider || null,
        model: options.model || null,
        dimensions: options.dimensions || null,
        not_dimensions: options.notDimensions || null,
      },
      count,
      deleted,
      candidates,
      remaining,
    };
  } catch (e) {
    return { ok: false, applied: false, path: dbPath, error: e.message, code: "embeddings_prune_failed" };
  } finally {
    closeIndexDatabase(db);
  }
}

function indexDbPath() {
  return path.join(cogentiaDataRoot(), ...INDEX_DB_REL);
}

let cachedExplicitRegistry = "";

function cogentiaDataRoot() {
  const configured = peekValueFlag("--data-dir") || process.env.COGENTIA_DATA_DIR || "";
  if (configured) return path.resolve(configured);
  if (loadedContextCache?.ctx?.registryRoot) return loadedContextCache.ctx.registryRoot;
  return registryRootFromOverride() || process.cwd();
}

function registryRootFromOverride() {
  const explicit = peekValueFlag("--registry") || cachedExplicitRegistry || process.env.COGENTIA_REGISTRY || "";
  if (!explicit) return "";
  const resolved = path.resolve(explicit);
  try {
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) return resolved;
  } catch {
    return path.dirname(resolved);
  }
  return path.dirname(resolved);
}

const INDEX_DB_SHARED = Symbol("cogentia.index.db.shared");
let sharedReadIndexDb = null;
let indexDbQueue = Promise.resolve();
let cachedIndexStatus = null;
let cachedEmbeddingTargets = new Map();
const INDEX_STATUS_CACHE_MS = 30_000;
const EMBEDDING_TARGET_CACHE_MS = 300_000;

function invalidateSharedIndexDatabase() {
  if (sharedReadIndexDb?.db) {
    try { sharedReadIndexDb.db.close(); } catch {}
  }
  sharedReadIndexDb = null;
  cachedIndexStatus = null;
  cachedEmbeddingTargets.clear();
}

function indexDatabaseMtimeMs(dbPath = indexDbPath()) {
  try { return fs.statSync(dbPath).mtimeMs; } catch { return 0; }
}

function closeIndexDatabase(db) {
  if (!db || db[INDEX_DB_SHARED]) return;
  try { db.close(); } catch {}
}

function tuneIndexDatabase(db, { readOnly = false } = {}) {
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec("PRAGMA temp_store = MEMORY");
    if (readOnly) db.exec("PRAGMA query_only = ON");
    const cacheKb = Number(process.env.COGENTIA_SQLITE_CACHE_KB || 16384);
    if (cacheKb > 0) db.exec(`PRAGMA cache_size = -${Math.max(512, cacheKb)}`);
    const mmapBytes = Number(process.env.COGENTIA_SQLITE_MMAP_BYTES || 67108864);
    if (mmapBytes > 0) db.exec(`PRAGMA mmap_size = ${mmapBytes}`);
  } catch {}
}

let indexDbLockDepth = 0;

function enqueueIndexDatabaseWork(fn) {
  const job = indexDbQueue.then(() => fn());
  indexDbQueue = job.catch(() => {});
  return job;
}

async function withIndexDatabaseLock(fn) {
  if (indexDbLockDepth > 0) return fn();
  return enqueueIndexDatabaseWork(async () => {
    indexDbLockDepth++;
    try {
      return await fn();
    } finally {
      indexDbLockDepth--;
    }
  });
}

async function runIndexDatabase(options, fn) {
  return withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase(options);
    if (!opened.ok) return opened;
    try {
      return await fn(opened.db, opened);
    } finally {
      closeIndexDatabase(opened.db);
    }
  });
}

async function openEphemeralIndexDatabase(dbPath, options = {}) {
  let sqlite;
  try {
    sqlite = await import("node:sqlite");
  } catch (e) {
    return { ok: false, code: "sqlite_unavailable", path: dbPath, error: e.message };
  }
  try {
    if (options.create) ensureDir(path.dirname(dbPath));
    const readOnly = Boolean(options.readOnly);
    // This database is live and WAL-backed, never immutable. A genuine
    // read-only connection observes concurrent committed transactions.
    const db = new sqlite.DatabaseSync(dbPath, {readOnly,allowExtension:Boolean(options.allowExtension||options.loadVec)});
    tuneIndexDatabase(db, { readOnly });
    let vecLoaded = false;
    if (options.loadVec) {
      const vec = await loadSqliteVecExtension(db);
      if (!vec.ok) {
        try { db.close(); } catch {}
        return { ok: false, code: "sqlite_vec_unavailable", path: dbPath, error: vec.error, message: vec.message };
      }
      vecLoaded = true;
    }
    return { ok: true, db, path: dbPath, vecLoaded };
  } catch (e) {
    return { ok: false, code: "sqlite_open_failed", path: dbPath, error: e.message };
  }
}

async function openIndexDatabase(options = {}) {
  const dbPath = indexDbPath();
  if (!options.create && !fs.existsSync(dbPath)) {
    return { ok: false, code: "index_not_built", path: dbPath };
  }
  const readOnly = options.readOnly === true;
  const wantsWrite = Boolean(options.create || !readOnly);
  if (wantsWrite) {
    invalidateSharedIndexDatabase();
    return openEphemeralIndexDatabase(dbPath, { ...options, readOnly: false });
  }
  const mtimeMs = indexDatabaseMtimeMs(dbPath);
  if (!sharedReadIndexDb || sharedReadIndexDb.path !== dbPath || sharedReadIndexDb.mtimeMs !== mtimeMs ||
      (options.loadVec&&!sharedReadIndexDb.vecLoaded)) {
    invalidateSharedIndexDatabase();
    const opened = await openEphemeralIndexDatabase(dbPath, { ...options, readOnly: true });
    if (!opened.ok) return opened;
    opened.db[INDEX_DB_SHARED] = true;
    sharedReadIndexDb = {
      db: opened.db,
      path: dbPath,
      mtimeMs,
      vecLoaded: Boolean(opened.vecLoaded),
    };
  }
  if (options.loadVec && !sharedReadIndexDb.vecLoaded) {
    const vec = await loadSqliteVecExtension(sharedReadIndexDb.db);
    if (!vec.ok) {
      return { ok: false, code: "sqlite_vec_unavailable", path: dbPath, error: vec.error, message: vec.message };
    }
    sharedReadIndexDb.vecLoaded = true;
  }
  return {
    ok: true,
    db: sharedReadIndexDb.db,
    path: dbPath,
    shared: true,
    vecLoaded: sharedReadIndexDb.vecLoaded,
  };
}

async function loadSqliteVecExtension(db) {
  try {
    const sqliteVec = await import("sqlite-vec");
    sqliteVec.load(db);
    const version = db.prepare("SELECT vec_version() AS version").get()?.version || "";
    return { ok: true, version };
  } catch (error) {
    return { ok: false, error: "sqlite_vec_unavailable", message: error.message };
  }
}


async function indexStatus(ctx) {
  const now = Date.now();
  if (cachedIndexStatus && now - cachedIndexStatus.at < INDEX_STATUS_CACHE_MS) {
    return cachedIndexStatus.status;
  }
  const status = await withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (!opened.ok) {
      return {
        ok: opened.code === "index_not_built",
        built: false,
        path: opened.path,
        sqlite_available: opened.code !== "sqlite_unavailable",
        error: opened.code === "index_not_built" ? "" : opened.error,
        code: opened.code,
      };
    }
    const { db, path: dbPath } = opened;
    try {
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','virtual')").all().map(r => r.name);
      const hasDocuments = tables.includes("documents");
      const hasChunks = tables.includes("chunks");
      const hasFts = tables.includes("chunks_fts");
      const state = hasDocuments ? readIndexState(db) : {};
      const documents = hasDocuments ? scalar(db, "SELECT count(*) FROM documents") : 0;
      const documentsPublic = hasDocuments ? scalar(db, "SELECT count(*) FROM documents WHERE searchable_public = 1") : 0;
      const chunks = hasChunks ? scalar(db, "SELECT count(*) FROM chunks") : 0;
      const searchablePublic = hasChunks ? scalar(db, "SELECT count(*) FROM chunks WHERE searchable_public = 1") : 0;
      const edges = tables.includes("document_edges") ? scalar(db, "SELECT count(*) FROM document_edges") : 0;
      const vectorCache = inspectVectorCacheHealth(db, state, tables);
      return {
        ok: hasDocuments && hasChunks && hasFts,
        built: hasDocuments && hasChunks && hasFts,
        path: dbPath,
        sqlite_available: true,
        fts5_available: hasFts,
        schema_version: state.schema_version || "",
        index_hash: state.index_hash || "",
        indexing_policy_version: state.indexing_policy_version || "",
        updated_at: state.updated_at || "",
        source_scope:state.source_scope||"",
        source_observation_hash:state.source_observation_hash||"",
        source_repo_count:Number(state.source_repo_count||0),
        source_cached_drift:Number(state.source_cached_drift||0),
        source_cached_unknown:Number(state.source_cached_unknown||0),
        mode: state.mode || "",
        registry: state.registry || ctx.configPath,
        documents,
        documents_public: documentsPublic,
        chunks,
        searchable_public: searchablePublic,
        local_exploration:{documents:Number(state.exploratory_documents||0),fragments:Number(state.exploratory_fragments||0),hash:state.exploratory_hash||""},
        edges,
        continuations: Number(state.continuations || 0),
        partial: state.partial === "true",
        vector_cache: vectorCache,
      };
    } catch (e) {
      return { ok: false, built: false, path: dbPath, sqlite_available: true, error: e.message, code: "index_status_failed" };
    } finally {
      closeIndexDatabase(db);
    }
  });
  if (status?.built) cachedIndexStatus = { at: now, status };
  return status;
}

function readIndexMetaFromDb(db) {
  const state = readIndexState(db);
  return {
    index_hash: state.index_hash || "",
    schema_version: state.schema_version || INDEX_SCHEMA_VERSION,
  };
}

async function indexEstimate(ctx, options = {}) {
  const dimensions = options.dimensions?.length ? options.dimensions : DEFAULT_ESTIMATE_DIMENSIONS;
  const profile = ["markdown", "workspace"].includes(options.profile) ? options.profile : "workspace";
  const scope = options.repo && options.repo !== "all" ? `repo:${options.repo}` : "all";
  const maxFileBytes = Math.max(1, Number(options.maxFileBytes || 1000000) || 1000000);
  const registryPolicy = loadIndexPolicyFile(path.join(ctx.registryRoot, INDEX_POLICY_FILE), "registry");
  const overridePolicy = options.indexPolicyPath
    ? loadIndexPolicyFile(path.resolve(options.indexPolicyPath), "override")
    : emptyIndexPolicy("override", "");
  const repos = [];
  const files = [];
  for (const repo of ctx.repos) {
    if (!repoSelected(repo, { scope })) continue;
    const git = gitEstimateState(repo);
    const repoPolicy = loadIndexPolicyFile(path.join(repo.path, INDEX_POLICY_FILE), "repo");
    const indexPolicy = mergeIndexPolicies(registryPolicy, repoPolicy, overridePolicy);
    const repoFiles = estimateRepoFiles(repo, { profile, maxFileBytes, git, indexPolicy, includeArchive: Boolean(options.includeArchive) });
    repos.push({
      name: repo.name,
      configured_branch: repo.branch || "main",
      current_branch: git.branch,
      dirty_tracked: git.dirty_tracked,
      stable_like: git.stable_like,
      files: repoFiles.length,
      semantic_candidates: repoFiles.filter(f => f.semantic_candidate).length,
      estimated_tokens: sum(repoFiles, f => f.estimated_tokens),
      index_policy_files: indexPolicy.files,
    });
    files.push(...repoFiles);
  }
  const semantic = files.filter(f => f.semantic_candidate);
  const byClass = summarizeEstimate(files, f => f.class);
  const byDecision = summarizeEstimate(files, f => f.decision);
  const byChannel = summarizeEstimate(semantic, f => f.channel);
  const totalTokens = sum(semantic, f => f.estimated_tokens);
  const totalChunks = sum(semantic, f => f.estimated_chunks);
  const storage = dimensions.map(dimension => {
    const rawBytes = totalChunks * dimension * 4;
    return {
      dimensions: dimension,
      raw_vector_bytes: rawBytes,
      raw_vector_size: formatBytes(rawBytes),
      estimated_cost_usd: options.pricePer1m ? roundMoney((totalTokens / 1000000) * options.pricePer1m) : null,
    };
  });
  return {
    ok: true,
    registry: ctx.configPath,
    profile,
    model: options.model,
    price_per_1m_tokens_usd: options.pricePer1m || null,
    max_file_bytes: maxFileBytes,
    include_archive: Boolean(options.includeArchive),
    policy_files: unique(files.flatMap(f => f.policy_files || [])),
    metadata_only_frontmatter_fields: unique(files.flatMap(f => f.metadata_only_frontmatter_fields || [])).sort(),
    totals: summarizeEstimate(files),
    semantic_totals: summarizeEstimate(semantic),
    semantic_estimate: {
      estimated_tokens: totalTokens,
      estimated_chunks: totalChunks,
      dimensions: storage,
    },
    classes: byClass,
    decisions: byDecision,
    channels: byChannel,
    repos,
    existing_index: await estimateExistingIndex(options.model, dimensions),
    top_semantic_contributors: semantic
      .sort((a, b) => b.estimated_tokens - a.estimated_tokens)
      .slice(0, 15)
      .map(f => ({
        repo: f.repo,
        path: f.path,
        class: f.class,
        channel: f.channel,
        bytes: f.bytes,
        estimated_tokens: f.estimated_tokens,
        estimated_chunks: f.estimated_chunks,
      })),
    top_excluded_contributors: files
      .filter(f => !f.semantic_candidate)
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 15)
      .map(f => ({
        repo: f.repo,
        path: f.path,
        class: f.class,
        decision: f.decision,
        reason: f.reason,
        policy_rule: f.policy_rule || "",
        bytes: f.bytes,
        size: formatBytes(f.bytes),
      })),
    notes: [
      "This command is read-only and does not request embeddings.",
      "Costs are token estimates only; vector dimensions affect local storage/query cost, not the number of input tokens sent.",
      "Logs are counted separately and should be queried through log tools rather than embedded by default.",
      "Markdown estimates use body content after frontmatter so noisy metadata churn does not imply re-embedding.",
    ],
  };
}

function estimateRepoFiles(repo, options) {
  const out = [];
  for (const file of listEstimateFiles(repo.path)) {
    const relPath = rel(repo.path, file);
    const classified = classifyEstimateFile(relPath, file, options);
    const channel = options.git.stable_like ? "stable" : "workspace";
    const profileAllowed = options.profile === "workspace"
      ? classified.semantic_candidate
      : classified.class === "markdown" && classified.semantic_candidate;
    const decision = profileAllowed
      ? classified.decision
      : (classified.decision === "semantic_candidate" ? "excluded_empty_or_profile" : classified.decision);
    out.push({
      repo: repo.name,
      path: relPath,
      full_path: file,
      channel,
      ...classified,
      decision,
      semantic_candidate: Boolean(profileAllowed),
    });
  }
  return out;
}

function listEstimateFiles(root) {
  const out = [];
  const walkEstimate = dir => {
    if (!fs.existsSync(dir)) return;
    const base = path.basename(dir);
    if (ESTIMATE_SKIP_DIRS.has(base)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkEstimate(full);
      else if (entry.isFile()) out.push(full);
    }
  };
  walkEstimate(root);
  return out;
}

function classifyEstimateFile(relPath, fullPath, options) {
  const clean = relPath.replace(/\\/g, "/");
  const lower = clean.toLowerCase();
  const base = path.basename(lower);
  const ext = path.extname(lower);
  const segments = lower.split("/").filter(Boolean);
  const stat = fs.statSync(fullPath);
  const bytes = stat.size;
  const policyMatch = matchIndexPolicy(clean, options.indexPolicy);
  const policyFields = {
    policy_files: options.indexPolicy?.files || [],
    metadata_only_frontmatter_fields: options.indexPolicy?.metadata_only?.frontmatter_fields || [],
    policy_action: policyMatch?.action || "",
    policy_rule: policyMatch?.pattern || "",
    policy_source: policyMatch?.source || "",
  };
  if (base === ".env" || base.startsWith(".env.") || ESTIMATE_SECRET_EXTENSIONS.has(ext)) {
    return { ...estimateExcluded("secret", "excluded_secret", bytes, "secret_or_key_material"), ...policyFields };
  }
  if (policyMatch?.action === "exclude") {
    return { ...estimateExcluded(estimateClassForPath(lower), "policy_exclude", bytes, "index_policy"), ...policyFields };
  }
  if (policyMatch?.action === "archive" && !options.includeArchive) {
    return { ...estimateExcluded("archive", "policy_archive", bytes, "index_policy"), ...policyFields };
  }
  if (policyMatch?.action === "tool_only") {
    return { ...estimateExcluded(estimateClassForPath(lower), "policy_tool_only", bytes, "index_policy"), ...policyFields };
  }
  if (policyMatch?.action === "fts_only") {
    return { ...estimateExcluded(estimateClassForPath(lower), "policy_fts_only", bytes, "index_policy"), ...policyFields };
  }
  if (ESTIMATE_LOG_EXTENSIONS.has(ext) || segments.includes("log") || segments.includes("logs")) {
    return { ...estimateExcluded("log", "tool_only", bytes, "log_query_tool_preferred"), ...policyFields };
  }
  if (isGeneratedEstimatePath(lower)) {
    return { ...estimateExcluded("generated", "excluded_generated", bytes, "generated_or_dependency_artifact"), ...policyFields };
  }
  if (ESTIMATE_BINARY_EXTENSIONS.has(ext)) {
    return { ...estimateExcluded("binary", "excluded_binary", bytes, "binary_or_database_file"), ...policyFields };
  }
  if (bytes > options.maxFileBytes) {
    return { ...estimateExcluded(estimateClassForPath(lower), "excluded_oversize", bytes, "file_too_large"), ...policyFields };
  }
  if (!ESTIMATE_TEXT_EXTENSIONS.has(ext) && !estimateSpecialTextBasename(base)) {
    return { ...estimateExcluded("unknown", "excluded_unknown", bytes, "unsupported_extension"), ...policyFields };
  }
  const raw = fs.readFileSync(fullPath, "utf8");
  if (ext === ".md" || ext === ".mdx") {
    const fm = parseFrontmatter(raw);
    const body = fm.body || "";
    const chunks = chunkMarkdown(raw, extractTitle(raw, fullPath, fm.data));
    const archived = policyMatch?.action === "archive";
    return {
      class: archived ? "archive" : "markdown",
      decision: archived ? "archive_semantic_candidate" : "semantic_candidate",
      reason: archived ? "index_policy_include_archive" : "markdown_body",
      bytes,
      body_bytes: Buffer.byteLength(body),
      metadata_bytes: Math.max(0, bytes - Buffer.byteLength(body)),
      estimated_tokens: estimateEmbeddingTokens(body),
      estimated_chunks: chunks.length,
      semantic_candidate: chunks.length > 0,
      body_hash: sha256(normalizeTextForEmbedding(body)),
      ...policyFields,
    };
  }
  const fileClass = estimateClassForPath(lower);
  const tokens = estimateEmbeddingTokens(raw);
  const archived = policyMatch?.action === "archive";
  return {
    class: archived ? "archive" : fileClass,
    decision: archived ? "archive_semantic_candidate" : (policyMatch?.action === "semantic" ? "semantic_candidate" : (fileClass === "data" ? "fts_first" : "semantic_candidate")),
    reason: archived ? "index_policy_include_archive" : (policyMatch?.action === "semantic" ? "index_policy" : (fileClass === "data" ? "structured_data_tool_or_fts_first" : "text_file")),
    bytes,
    body_bytes: bytes,
    metadata_bytes: 0,
    estimated_tokens: tokens,
    estimated_chunks: tokens > 0 ? Math.max(1, Math.ceil(tokens / 600)) : 0,
    semantic_candidate: (archived || policyMatch?.action === "semantic" || fileClass !== "data") && tokens > 0,
    body_hash: sha256(normalizeTextForEmbedding(raw)),
    ...policyFields,
  };
}

function estimateExcluded(fileClass, decision, bytes, reason) {
  return {
    class: fileClass,
    decision,
    reason,
    bytes,
    body_bytes: 0,
    metadata_bytes: 0,
    estimated_tokens: 0,
    estimated_chunks: 0,
    semantic_candidate: false,
    body_hash: "",
  };
}

function estimateClassForPath(lowerPath) {
  const base = path.basename(lowerPath);
  const ext = path.extname(lowerPath);
  if (ext === ".md" || ext === ".mdx") return "markdown";
  if ([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".rb", ".go", ".rs", ".java", ".c", ".cc", ".cpp", ".h", ".hpp", ".cs", ".php", ".sh", ".bash", ".ps1", ".bat", ".cmd", ".css", ".scss", ".sql", ".graphql", ".gql"].includes(ext)) return "code";
  if ([".json", ".jsonl", ".yaml", ".yml", ".toml", ".ini", ".conf", ".service", ".xml"].includes(ext) || estimateSpecialTextBasename(base)) return "config";
  if ([".csv"].includes(ext)) return "data";
  if ([".txt", ".rst", ".adoc", ".html"].includes(ext)) return "text";
  return "unknown";
}

function estimateSpecialTextBasename(base) {
  return ["dockerfile", "caddyfile", "makefile", "justfile", "procfile"].includes(String(base || "").toLowerCase());
}

function isGeneratedEstimatePath(lowerPath) {
  const base = path.basename(lowerPath);
  return lowerPath.includes("/node_modules/")
    || lowerPath.includes("/dist/")
    || lowerPath.includes("/build/")
    || lowerPath.includes("/coverage/")
    || lowerPath.includes("/.next/")
    || lowerPath.includes("/.cache/")
    || lowerPath.includes("/generated/")
    || lowerPath.includes("/vendor/")
    || base.endsWith(".min.js")
    || base === "package-lock.json"
    || base === "pnpm-lock.yaml"
    || base === "yarn.lock";
}

function estimateEmbeddingTokens(text) {
  const normalized = normalizeTextForEmbedding(text);
  if (!normalized) return 0;
  return Math.ceil(Buffer.byteLength(normalized, "utf8") / 4);
}

function normalizeTextForEmbedding(text) {
  return String(text || "").replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
}

function emptyIndexPolicy(source, file) {
  return {
    source,
    file,
    files: file ? [file] : [],
    exclude: [],
    archive: [],
    tool_only: [],
    fts_only: [],
    semantic: [],
    public_direct_read: [],
    metadata_only: { frontmatter_fields: [] },
  };
}

function loadIndexPolicyFile(fullPath, source) {
  if (!fullPath || !fs.existsSync(fullPath)) return emptyIndexPolicy(source, "");
  const policy = emptyIndexPolicy(source, path.resolve(fullPath));
  let current = "";
  let parent = "";
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const withoutComment = line.replace(/\s+#.*$/, "");
    if (!withoutComment.trim()) continue;
    const section = withoutComment.match(/^([A-Za-z0-9_-]+):\s*$/);
    if (section) {
      parent = normalizeIndexPolicyKey(section[1]);
      current = parent;
      continue;
    }
    const nested = withoutComment.match(/^\s+([A-Za-z0-9_-]+):\s*$/);
    if (nested) {
      current = `${parent}.${normalizeIndexPolicyKey(nested[1])}`;
      continue;
    }
    const item = withoutComment.match(/^\s*-\s+(.+?)\s*$/);
    if (!item) continue;
    const value = unquote(item[1].trim());
    if (!value) continue;
    if (current === "exclude") policy.exclude.push(value);
    else if (current === "archive") policy.archive.push(value);
    else if (current === "tool_only") policy.tool_only.push(value);
    else if (current === "fts_only") policy.fts_only.push(value);
    else if (current === "semantic") policy.semantic.push(value);
    else if (current === "public_direct_read") policy.public_direct_read.push(value);
    else if (current === "metadata_only.frontmatter_fields" || current === "frontmatter_fields") {
      policy.metadata_only.frontmatter_fields.push(value);
    }
  }
  return policy;
}

function normalizeIndexPolicyKey(key) {
  return String(key || "").trim().toLowerCase().replace(/-/g, "_");
}

function mergeIndexPolicies(...policies) {
  const merged = emptyIndexPolicy("merged", "");
  for (const policy of policies.filter(Boolean)) {
    merged.files.push(...(policy.files || []));
    merged.exclude.push(...(policy.exclude || []));
    merged.archive.push(...(policy.archive || []));
    merged.tool_only.push(...(policy.tool_only || []));
    merged.fts_only.push(...(policy.fts_only || []));
    merged.semantic.push(...(policy.semantic || []));
    merged.metadata_only.frontmatter_fields.push(...(policy.metadata_only?.frontmatter_fields || []));
  }
  merged.files = unique(merged.files);
  merged.exclude = unique(merged.exclude);
  merged.archive = unique(merged.archive);
  merged.tool_only = unique(merged.tool_only);
  merged.fts_only = unique(merged.fts_only);
  merged.semantic = unique(merged.semantic);
  merged.metadata_only.frontmatter_fields = unique(merged.metadata_only.frontmatter_fields);
  return merged;
}

function matchIndexPolicy(relPath, policy) {
  if (!policy) return null;
  const groups = [
    ["exclude", policy.exclude || []],
    ["archive", policy.archive || []],
    ["tool_only", policy.tool_only || []],
    ["fts_only", policy.fts_only || []],
    ["semantic", policy.semantic || []],
  ];
  const clean = String(relPath || "").replace(/\\/g, "/");
  const base = path.basename(clean);
  for (const [action, patterns] of groups) {
    for (const pattern of patterns) {
      if (globMatch(clean, pattern) || globMatch(base, pattern)) {
        return { action, pattern, source: "index_policy" };
      }
    }
  }
  return null;
}

function gitEstimateState(repo) {
  const branchResult = gitRun(repo.path, ["branch", "--show-current"]);
  const statusResult = gitRun(repo.path, ["status", "--porcelain=v1", "-uno"]);
  const branch = branchResult.ok ? branchResult.stdout.trim() : "";
  const dirtyTracked = statusResult.ok ? statusResult.stdout.split(/\r?\n/).filter(Boolean).length : 0;
  return {
    branch,
    dirty_tracked: dirtyTracked,
    stable_like: Boolean(branch && branch === (repo.branch || "main") && dirtyTracked === 0),
    branch_error: branchResult.ok ? "" : branchResult.error,
    status_error: statusResult.ok ? "" : statusResult.error,
  };
}

async function estimateExistingIndex(model, dimensions) {
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) return { available: false, path: opened.path, code: opened.code, error: opened.error || "" };
  const { db, path: dbPath } = opened;
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','virtual')").all().map(r => r.name);
    const hasChunks = tables.includes("chunks");
    const hasEmbeddings = tables.includes("embeddings");
    const embeddingCounts = {};
    if (hasEmbeddings) {
      for (const dimension of dimensions) {
        const row = db.prepare("SELECT count(*) AS count FROM embeddings WHERE model_name = ? AND dimensions = ?").get(model, dimension);
        embeddingCounts[String(dimension)] = Number(row?.count || 0);
      }
    }
    return {
      available: true,
      path: dbPath,
      chunks: hasChunks ? scalar(db, "SELECT count(*) FROM chunks") : 0,
      embeddings_for_model_by_dimension: embeddingCounts,
    };
  } catch (e) {
    return { available: false, path: dbPath, error: e.message };
  } finally {
    closeIndexDatabase(db);
  }
}

function summarizeEstimate(files, keyFn = null) {
  if (keyFn) {
    const out = {};
    for (const group of groupBy(files, keyFn).entries()) {
      out[group[0]] = summarizeEstimate(group[1]);
    }
    return out;
  }
  return {
    files: files.length,
    bytes: sum(files, f => f.bytes),
    size: formatBytes(sum(files, f => f.bytes)),
    body_bytes: sum(files, f => f.body_bytes),
    metadata_bytes: sum(files, f => f.metadata_bytes),
    estimated_tokens: sum(files, f => f.estimated_tokens),
    estimated_chunks: sum(files, f => f.estimated_chunks),
  };
}

async function indexRebuild(ctx, options = {}) {
  const mode = options.mode || "rebuild";
  // An enrolled public Corpus always indexes the admitted published branches.
  // Legacy standalone workspaces keep their existing local-index contract.
  const published=Boolean(ctx.config?.public_corpus_portal);
  let snapshot=null,sourceBefore=null;
  try {
    if(published){
      if(options.syncIssues||hasFlag("--sync-issues"))return {ok:false,mode,code:"published_index_disallows_local_issue_sync"};
      const selected=publishedStructuralContext(ctx);
      snapshot=selected.snapshot;
      ctx={...selected.ctx,repos:selected.ctx.repos.filter(r=>r.publishedRevision)};
      sourceBefore={ok:true,scope:"published_git",source_observation_hash:sha256(JSON.stringify([snapshot.registryRevision,snapshot.pins])),source_repo_count:snapshot.pins.length,cached_drift:0,cached_unknown:0};
    }else if(options.reconcile)sourceBefore=observeLocalIndexSources(ctx);
  }catch(e){return {ok:false,mode,code:"published_index_source_unavailable",error:e.message};}
  if(sourceBefore&&!sourceBefore.ok)return {ok:false,mode,code:"index_source_deferred",source:sourceBefore};
  const opened = await openIndexDatabase({ create: true });
  if (!opened.ok) {
    return { ok: false, mode, path: opened.path, error: opened.error || opened.code, code: opened.code };
  }
  const { db, path: dbPath } = opened;
  const startedAt = new Date().toISOString();
  try {
    // Sync issues only when explicitly requested (--sync-issues).
    // Local index update and rebuild should remain fast (<2s) and offline-capable.
    const shouldSyncIssues = Boolean(options.syncIssues || hasFlag("--sync-issues"));
    const issueRefresh = shouldSyncIssues ? syncIssuePackets(ctx, {
      repoArg: "all",
      state: "all",
      limit: 100,
    }) : null;
    const inventory = buildInventory(ctx);
    if(published) snapshot.verify();
    // Consume accepted, source-pinned local re-entry artifacts before finding
    // new boundaries. No external provider dispatch or silent source writes.
    const resumedIndexJudgments = applyResumedPublicIndexJudgments(ctx, inventory);
    const exploratory=prepareExploratoryResources(ctx,inventory);
    const boundaries = indexJudgmentBoundaries(ctx, inventory, exploratory);
    const continuations = emitIndexContinuations(ctx, boundaries);
    const boundaryKeys = new Set(boundaries.filter(b => b.blocks_index).map(b => `${b.repo}/${b.path}`));
    const repoByName = new Map(ctx.repos.map(repo => [repo.name, repo]));
    db.exec("BEGIN IMMEDIATE");
    try {
      initIndexSchema(db);
      const delta=mode==="update"?createDeltaIndexWriter(db):null;
      const embeddingSnapshot=delta?null:snapshotChunkEmbeddings(db);
      if(!delta)clearIndex(db);
      const insertDocument = delta?{run:delta.putDocument}:db.prepare(`
        INSERT INTO documents (
          repo, branch, path, title, role, role_source, role_confidence,
          visibility, public_presence, trace_level, github_url, full_path,
          content_hash, indexed_at, searchable_public, ignored
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertChunk = delta?{run:delta.putChunk}:db.prepare(`
        INSERT INTO chunks (
          document_id, repo, path, title, heading_path, start_line, end_line,
          text, word_estimate, content_hash, role, visibility, public_presence,
          trace_level, github_url, searchable_public
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertFts = db.prepare(`
        INSERT INTO chunks_fts (chunk_id, repo, path, title, heading_path, text)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const insertEdge = db.prepare(`
        INSERT INTO document_edges (from_repo, from_path, to_repo, to_path, url)
        VALUES (?, ?, ?, ?, ?)
      `);
      let indexedDocuments = 0;
      let indexedChunks = 0;
      const documentIds = new Map();
      for (const doc of inventory.documents.sort(compareDocs("repo"))) {
        const repo = repoByName.get(doc.repo);
        const raw = repoText(repo,doc.full_path);
        if(typeof raw!=="string")throw Error("index_source_missing");
        const fileClass = classifyIndexableFile(doc.full_path, repo?.policy?.indexing, DEFAULT_INDEXING_POLICY, published?Buffer.byteLength(raw):undefined);
        const localOnly=exploratory.get(exploratoryKey(doc.repo,doc.rel));
        if(localOnly&&sha256(raw)!==localOnly.proof.source_sha256)throw new Error("exploratory_source_changed");
        const searchablePublic = Boolean(!localOnly && repo && canIndexDocForPublic(repo, doc) && !boundaryKeys.has(`${doc.repo}/${doc.rel}`));
        const result = insertDocument.run(
          doc.repo,
          doc.branch,
          doc.rel,
          doc.title,
          doc.role,
          doc.role_source,
          doc.role_confidence,
          doc.visibility?.level || "",
          doc.visibility?.public_presence || "",
          doc.visibility?.trace_level || "",
          doc.github_url || "",
          doc.full_path,
          sha(raw),
          startedAt,
          searchablePublic ? 1 : 0,
          doc.index?.ignored ? 1 : 0,
        );
        const documentId = Number(result.lastInsertRowid);
        documentIds.set(path.resolve(doc.full_path), documentId);
        indexedDocuments++;
        if (localOnly || !fileClass.indexable || doc.index?.ignored || boundaryKeys.has(`${doc.repo}/${doc.rel}`)) continue;
        for (const chunk of chunkMarkdown(raw, doc.title)) {
          const chunkHash = sha(`${doc.repo}\n${doc.rel}\n${chunk.heading_path}\n${chunk.start_line}\n${chunk.text}`);
          const chunkResult = insertChunk.run(
            documentId,
            doc.repo,
            doc.rel,
            doc.title,
            chunk.heading_path,
            chunk.start_line,
            chunk.end_line,
            chunk.text,
            wordCount(chunk.text),
            chunkHash,
            doc.role,
            doc.visibility?.level || "",
            doc.visibility?.public_presence || "",
            doc.visibility?.trace_level || "",
            doc.github_url || "",
            searchablePublic ? 1 : 0,
          );
          const chunkId = Number(chunkResult.lastInsertRowid);
          if(!delta)insertFts.run(chunkId, doc.repo, doc.rel, doc.title, chunk.heading_path, chunk.text);
          indexedChunks++;
        }
      }
      const docsByResolved = new Map(inventory.documents.map(d => [path.resolve(d.full_path), d]));
      for (const edge of inventory.edges) {
        const from = docsByResolved.get(path.resolve(edge.from));
        const to = docsByResolved.get(path.resolve(edge.to));
        if (!from || !to) continue;
        insertEdge.run(from.repo, from.rel, to.repo, to.rel, edge.url || "");
      }
      const embeddingRetention = delta?delta.finish():restoreChunkEmbeddings(db, embeddingSnapshot);
      const localExploration=writeExploratoryProjection(db,exploratory,{scope:explorationScope(ctx)});
      const indexHash = computeIndexHash(db);
      const indexState = {
        schema_version: INDEX_SCHEMA_VERSION,
        index_hash: indexHash,
        indexing_policy_version: MARKDOWN_CHUNK_POLICY,
        updated_at: startedAt,
        mode,
        registry: ctx.configPath,
        documents: String(indexedDocuments),
        chunks: String(indexedChunks),
        edges: String(inventory.edges.length),
        continuations: String(continuations.length),
        exploratory_hash: localExploration.hash,
        exploratory_documents: String(localExploration.documents),
        exploratory_fragments: String(localExploration.fragments),
        partial: String(boundaries.some(b => b.blocks_index)),
      };
      if (issueRefresh) {
        const issueResult = issueRefresh;
        indexState.issue_packets = String(issueResult.written || 0);
        indexState.issue_packets_unchanged = String(issueResult.unchanged || 0);
        indexState.issue_packets_removed = String(issueResult.removed || 0);
        indexState.issue_packets_ok = String(issueResult.ok ? 1 : 0);
        indexState.issue_packets_errors = String((issueResult.errors || []).length);
      }
      if(sourceBefore){
        if(published)snapshot.verify();
        const sourceAfter=published?sourceBefore:observeLocalIndexSources(ctx);
        if(!sourceAfter.ok||sourceAfter.source_observation_hash!==sourceBefore.source_observation_hash)
          throw Error("index_source_changed_during_update");
        Object.assign(indexState,{
          source_scope:sourceAfter.scope,
          source_observation_hash:sourceAfter.source_observation_hash,
          source_repo_count:String(sourceAfter.source_repo_count),
          source_cached_drift:String(sourceAfter.cached_drift),
          source_cached_unknown:String(sourceAfter.cached_unknown),
        });
      }
      writeIndexState(db, indexState);
      const vectorCache = inspectVectorCacheHealth(db, indexState);
      db.exec("COMMIT");
      const roleDebtReview=published?{status:"deferred",reason:"published_index_separate_from_worktree_role_debt_review",may_execute:false}:projectCommittedIndexRoleDebt(ctx,db);
      return {
        ok: true,
        role_debt_review:roleDebtReview,
        local_exploration:localExploration,
        mode,
        path: dbPath,
        schema_version: INDEX_SCHEMA_VERSION,
        index_hash: indexHash,
        updated_at: startedAt,
        source_scope:indexState.source_scope||"",
        source_observation_hash:indexState.source_observation_hash||"",
        source_repo_count:Number(indexState.source_repo_count||0),
        source_cached_drift:Number(indexState.source_cached_drift||0),
        source_cached_unknown:Number(indexState.source_cached_unknown||0),
        embedding_retention: embeddingRetention,
        documents: indexedDocuments,
        chunks: indexedChunks,
        edges: inventory.edges.length,
        searchable_public: scalar(db, "SELECT count(*) FROM chunks WHERE searchable_public = 1"),
        partial: boundaries.some(b => b.blocks_index),
        resumed_index_judgments: resumedIndexJudgments,
        continuations: continuations.map(c => stripContinuationBody(c.continuation)),
        boundary_count: boundaries.length,
        vector_cache: vectorCache,
        issue_packets: issueRefresh ? {
          ok: issueRefresh.ok,
          written: issueRefresh.written,
          unchanged: issueRefresh.unchanged,
          removed: issueRefresh.removed,
          errors: issueRefresh.errors,
        } : undefined,
      };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  } catch (e) {
    return { ok: false, mode, path: dbPath, error: e.message, code: "index_rebuild_failed" };
  } finally {
    closeIndexDatabase(db);
    invalidateSharedIndexDatabase();
  }
}

// Explicit demand, not an automatic consequence of local discovery.
async function indexQualify(ctx,ref) {
  const slash=ref.indexOf("/"),name=ref.slice(0,slash),rel=ref.slice(slash+1);
  const repo=slash>0&&ctx.repos.find(r=>r.name===name);
  if(!repo||repoVisibility(repo)!=="public")return {ok:false,code:"invalid_exploratory_reference"};
  const raw=readExploratorySource(repo.path,rel);
  const doc=raw===null?null:currentExploratoryResource(ctx,repo,rel,raw);
  const opened=await openIndexDatabase({create:false,readOnly:true});
  if(!opened.ok)return {ok:false,code:opened.code};
  try{
    if(!verifyExploratoryProjection(opened.db,doc))return {ok:false,code:"current_exploratory_projection_required"};
    const b={source_sha256:doc.proof.source_sha256,kind:"index.document_role_judgment",repo:name,path:rel,title:doc.title,blocks_index:false,
      reason:"Determine the role of this document for a requested qualified use; local discovery does not grant source authority."};
    const [result]=emitIndexContinuations(ctx,[b]);
    return {ok:true,created:result.created,continuation:stripContinuationBody(result.continuation),blocks_index:result.continuation.context?.blocks_index!==false};
  }finally{closeIndexDatabase(opened.db);}
}

// CLI-local only; no daemon/MCP route, no ordinary chunk or vector exposure.
async function indexExplore(ctx,query,options={}) {
  const q=String(query||"").trim(),repo=options.repo||"all",limit=Math.max(1,Math.min(Number(options.limit)||25,100));
  const opened=await openIndexDatabase({create:false,readOnly:true});
  if(!opened.ok)return {ok:false,code:opened.code,query:q};
  const {db}=opened;
  try{
    if(!hasExploratoryProjection(db))return {ok:true,query:q,repo,scope:"local_exploratory",count:0,results:[]};
    const ftsQuery=ftsQueryFromText(q);if(!ftsQuery)return {ok:false,code:"empty_fts_query",query:q};
    const rows=db.prepare(`SELECT repo,path,title,heading_path,start_line,end_line,
      snippet(exploratory_fts,6,'[',']','...',24) AS snippet,bm25(exploratory_fts) AS score,proof
      FROM exploratory_fts WHERE exploratory_fts MATCH ? AND (?='all' OR repo=?)
      ORDER BY score,repo,path,start_line LIMIT ?`).all(ftsQuery,repo,repo,Math.min(limit*3,300));
    const validated=new Map(),results=[],acceptedBySubject=resumedPublicIndexJudgments(ctx);
    for(const row of rows){
      const k=exploratoryKey(row.repo,row.path);
      if(!validated.has(k)){
        const owner=ctx.repos.find(r=>r.name===row.repo);
        // Only read a path still admitted by the producer contract.
        const raw=owner&&repoVisibility(owner)==="public"?readExploratorySource(owner.path,row.path):null;
        const doc=raw===null?null:currentExploratoryResource(ctx,owner,row.path,raw,acceptedBySubject);
        validated.set(k,verifyExploratoryProjection(db,doc));
      }
      if(!validated.get(k))continue;
      const {proof,...fields}=row;
      results.push({...fields,role:"unknown",role_confidence:"weak",visibility:"public",admissible:false,authority:"unqualified",local_only:true,rank:row.score,proof:JSON.parse(proof)});
      if(results.length>=limit)break;
    }
    return {ok:true,query:q,repo,limit,scope:"local_exploratory",count:results.length,results};
  }finally{closeIndexDatabase(db);}
}

async function indexSearch(ctx, query, options = {}) {
  const q = String(query || "").trim();
  if (!q) return { ok: false, error: "missing_query", query: q };
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) {
    return { ok: false, query: q, path: opened.path, error: opened.error || opened.code, code: opened.code };
  }
  const { db, path: dbPath } = opened;
  try {
    const ftsQuery = ftsQueryFromText(q);
    if (!ftsQuery) return { ok: false, query: q, error: "empty_fts_query" };
    const limit = Math.max(1, Math.min(Number(options.limit || 25) || 25, 100));
    const repo = options.repo || "all";
    const includeNonPublic = normalizeDaemonView(options.view) === FULL_VIEW ? 1 : 0;
    const rows = db.prepare(`
      SELECT
        c.repo, c.path, c.title, c.heading_path, c.start_line, c.end_line,
        snippet(chunks_fts, -1, '[', ']', '...', 24) AS snippet,
        bm25(chunks_fts) AS score,
        c.role, c.visibility, c.github_url
      FROM chunks_fts
      JOIN chunks c ON c.id = chunks_fts.chunk_id
      WHERE chunks_fts MATCH ?
        AND (? = 1 OR c.searchable_public = 1)
        AND (? = 'all' OR c.repo = ?)
      ORDER BY score
      LIMIT ?
    `).all(ftsQuery, includeNonPublic, repo, repo, limit);
    const results = rows.map(row => ({
      repo: row.repo,
      path: row.path,
      title: row.title,
      heading_path: row.heading_path,
      start_line: row.start_line,
      end_line: row.end_line,
      snippet: row.snippet,
      rank: row.score,
      score: row.score,
      role: row.role,
      visibility: row.visibility,
      github_url: row.github_url ? `${row.github_url}#L${row.start_line}` : "",
    }));
    return { ok: true, query: q, repo, limit, view: includeNonPublic ? FULL_VIEW : PUBLIC_VIEW, path: dbPath, count: results.length, results };
  } catch (e) {
    return { ok: false, query: q, path: dbPath, error: e.message, code: "index_search_failed" };
  } finally {
    closeIndexDatabase(db);
  }
}

function initIndexSchema(db) {
  try {
    db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS __cogentia_fts5_probe USING fts5(text)");
    db.exec("DROP TABLE IF EXISTS __cogentia_fts5_probe");
  } catch (e) {
    throw new Error(`SQLite FTS5 unavailable: ${e.message}`);
  }
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY,
      repo TEXT NOT NULL,
      branch TEXT NOT NULL,
      path TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL,
      role_source TEXT NOT NULL,
      role_confidence TEXT NOT NULL,
      visibility TEXT NOT NULL,
      public_presence TEXT NOT NULL,
      trace_level TEXT NOT NULL,
      github_url TEXT NOT NULL,
      full_path TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      indexed_at TEXT NOT NULL,
      searchable_public INTEGER NOT NULL DEFAULT 0,
      ignored INTEGER NOT NULL DEFAULT 0,
      UNIQUE(repo, path)
    );
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY,
      document_id INTEGER NOT NULL,
      repo TEXT NOT NULL,
      path TEXT NOT NULL,
      title TEXT NOT NULL,
      heading_path TEXT NOT NULL,
      start_line INTEGER NOT NULL,
      end_line INTEGER NOT NULL,
      text TEXT NOT NULL,
      word_estimate INTEGER NOT NULL,
      content_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      visibility TEXT NOT NULL,
      public_presence TEXT NOT NULL,
      trace_level TEXT NOT NULL,
      github_url TEXT NOT NULL,
      searchable_public INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS document_edges (
      id INTEGER PRIMARY KEY,
      from_repo TEXT NOT NULL,
      from_path TEXT NOT NULL,
      to_repo TEXT NOT NULL,
      to_path TEXT NOT NULL,
      url TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS index_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_documents_repo_path ON documents(repo, path);
    CREATE INDEX IF NOT EXISTS idx_chunks_public_repo ON chunks(searchable_public, repo);
    CREATE INDEX IF NOT EXISTS idx_edges_from ON document_edges(from_repo, from_path);
    CREATE INDEX IF NOT EXISTS idx_edges_to ON document_edges(to_repo, to_path);
  `);
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
      chunk_id UNINDEXED,
      repo UNINDEXED,
      path UNINDEXED,
      title,
      heading_path,
      text,
      tokenize = 'unicode61 remove_diacritics 2'
    );
  `);
}

function clearIndex(db) {
  db.exec(`
    DELETE FROM chunks_fts;
    DELETE FROM document_edges;
    DELETE FROM chunks;
    DELETE FROM documents;
    DELETE FROM index_state;
  `);
}

function readIndexState(db) {
  const state = {};
  for (const row of db.prepare("SELECT key, value FROM index_state").all()) state[row.key] = row.value;
  return state;
}

function writeIndexState(db, state) {
  const stmt = db.prepare("INSERT OR REPLACE INTO index_state (key, value) VALUES (?, ?)");
  for (const [key, value] of Object.entries(state)) stmt.run(key, String(value));
}

function scalar(db, sql) {
  const row = db.prepare(sql).get();
  if (!row) return 0;
  return Number(Object.values(row)[0] || 0);
}

function checkpointIndexDatabase(db) {
  try {
    db.exec("PRAGMA wal_checkpoint(PASSIVE)");
  } catch {}
}

function computeIndexHash(db) {
  const rows = db.prepare(`
    SELECT repo, branch, path, title, role, visibility, public_presence,
           trace_level, github_url, content_hash, searchable_public, ignored
    FROM documents
    ORDER BY repo, path
  `).all();
  return sha256(stableJson({chunk_policy:MARKDOWN_CHUNK_POLICY,documents:rows}));
}

function classifyIndexableFile(filePath, repoPolicy = {}, globalPolicy = DEFAULT_INDEXING_POLICY, sourceBytes = undefined) {
  const policy = { ...globalPolicy, ...(repoPolicy || {}) };
  const normalized = String(filePath || "").replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  const extension = path.extname(normalized).toLowerCase();
  const base = path.basename(normalized).toLowerCase();
  const excludedDirs = new Set(policy.excluded_dirs || globalPolicy.excluded_dirs);
  const excludedExtensions = new Set(policy.excluded_extensions || globalPolicy.excluded_extensions);
  if (segments.some(segment => excludedDirs.has(segment))) {
    return { indexable: false, kind: "ignored", reason: "excluded_directory", parser: "none" };
  }
  if (base === ".env" || base.startsWith(".env.") || excludedExtensions.has(extension)) {
    const kind = [".env", ".key", ".pem"].includes(extension) || base.startsWith(".env") ? "secret" : "binary";
    return { indexable: false, kind, reason: "excluded_extension", parser: "none" };
  }
  if ((sourceBytes ?? (fs.existsSync(filePath) ? fs.statSync(filePath).size : 0)) > Number(policy.max_file_bytes || 250000)) {
    return { indexable: false, kind: "ignored", reason: "file_too_large", parser: "none" };
  }
  if (extension === ".md") {
    return policy.markdown === false
      ? { indexable: false, kind: "markdown", reason: "markdown_disabled", parser: "none" }
      : { indexable: true, kind: "markdown", reason: "markdown_enabled", parser: "markdown" };
  }
  const textParsers = new Map([
    [".txt", "plain_text"], [".yaml", "yaml"], [".yml", "yaml"], [".json", "json"],
    [".csv", "plain_text"], [".js", "code"], [".ts", "code"], [".py", "code"],
    [".html", "plain_text"], [".css", "code"],
  ]);
  if (textParsers.has(extension)) {
    return {
      indexable: Boolean(policy.text_files),
      kind: [".js", ".ts", ".py", ".css"].includes(extension) ? "code" : ([".json", ".yaml", ".yml", ".csv"].includes(extension) ? "data" : "text"),
      reason: policy.text_files ? "text_files_enabled" : "text_files_disabled",
      parser: policy.text_files ? textParsers.get(extension) : "none",
    };
  }
  return { indexable: false, kind: "binary", reason: "unsupported_extension", parser: "none" };
}

function canIndexDocForPublic(repo, doc) {
  return canSeeRepo(repo, PUBLIC_VIEW)
    && canSeeDoc(doc, PUBLIC_VIEW)
    && !doc.index?.ignored
    && (doc.visibility?.level || "public") === "public"
    && (doc.visibility?.public_presence || "full") === "full";
}

function resumedPublicIndexJudgments(ctx) {
  const bySubject = new Map();
  for (const c of loadContinuations(ctx)) {
    if (c.kind!=="index.document_role_judgment"||c.status!=="resolved"||
        c.resumption_target?.handler_ref!==PUBLIC_INDEX_REENTRY_HANDLER||
        c.resolution?.return_state?.resumed!==true) continue;
    const key=c.subject?.repo+"::"+c.subject?.path;
    const previous=bySubject.get(key);
    if (!previous||String(previous.resolution?.resolved_at||"")<
        String(c.resolution?.resolved_at||"")) bySubject.set(key,c);
  }
  return bySubject;
}

function applyResumedPublicIndexJudgments(ctx, inventory) {
  const repo=continuationRepository(ctx.registryRoot||path.dirname(ctx.configPath));
  const bySubject=resumedPublicIndexJudgments(ctx);
  let applied=0,invalid=0;
  const repoByName=new Map(ctx.repos.map(r=>[r.name,r]));
  for(const doc of inventory.documents){
    const c=bySubject.get(doc.repo+"::"+doc.rel);
    if(!c||!canIndexDocForPublic(repoByName.get(doc.repo),doc))continue;
    const digest=sha256(repoText(repoByName.get(doc.repo),doc.full_path));
    const artifact=repo.snapshot(c.id)?.slots?.find(s=>s.slot==="reentry:public-document-index")?.result;
    const proof=verifyPublicIndexReentry({continuation:c,artifact,sourceDigest:digest});
    if(!proof.ok){invalid++;continue;}
    if(proof.status!=="computed")continue;
    if(proof.role){
      doc.role=proof.role;
      doc.role_confidence="strong";
      doc.role_source="accepted_continuation_reentry";
    }else if(proof.ignored){
      doc.index={...doc.index,ignored:true};
    }else{invalid++;continue;}
    applied++;
  }
  return {applied,invalid,source:"accepted_sqlite_reentry_slot"};
}

function prepareExploratoryResources(ctx,inventory) {
  const result=new Map(),evidenceByRepo=new Map(),repos=new Map(ctx.repos.map(r=>[r.name,r]));
  const scope=explorationScope(ctx);
  for(const doc of inventory.documents){
    const repo=repos.get(doc.repo);
    if(!repo||repoVisibility(repo)!=="public"||!canIndexDocForPublic(repo,doc)||doc.role!=="unknown"||doc.role_confidence!=="weak"||(scope==="selected-resources"&&doc.frontmatter?.visibility!=="public"))continue;
    // Published discovery must not depend on working selections or bytes.
    if(repo.publishedFiles&&scope!=="public-local")continue;
    const raw=repo.publishedFiles?repoText(repo,doc.full_path):readExploratorySource(repo.path,doc.rel);if(raw===null)continue;
    if(!classifyIndexableFile(doc.full_path,repo.policy.indexing,DEFAULT_INDEXING_POLICY,repo.publishedFiles?Buffer.byteLength(raw):undefined).indexable)continue;
    let evidence;
    if(scope==="public-local")evidence=publicLocalDiscoveryEvidence(repo,doc,raw);
    else{
      if(!evidenceByRepo.has(repo.name))evidenceByRepo.set(repo.name,resourceDiscoveryEvidence(repo.path));
      evidence=evidenceByRepo.get(repo.name).get(doc.rel);
    }
    const projected=exploratoryDocument(doc,evidence,raw);
    if(projected)result.set(exploratoryKey(doc.repo,doc.rel),projected);
  }
  return result;
}

function indexJudgmentBoundaries(ctx, inventory, exploratory=new Map()) {
  const repoByName = new Map(ctx.repos.map(repo => [repo.name, repo]));
  const boundaries = [];
  for (const doc of inventory.documents) {
    if (doc.index?.ignored) continue;
    const repo = repoByName.get(doc.repo);
    if (!repo || !canIndexDocForPublic(repo, doc)) continue;
    if (exploratory.has(exploratoryKey(doc.repo,doc.rel))) continue;
    if (doc.role === "unknown" || doc.role_confidence === "weak") {
      boundaries.push({
        source_sha256: sha256(repoText(repo,doc.full_path)),
        kind: "index.document_role_judgment",
        repo: doc.repo,
        path: doc.rel,
        title: doc.title,
        blocks_index: true,
        reason: `Cannot index deterministically with role=${doc.role} confidence=${doc.role_confidence}.`,
      });
    }
  }
  return boundaries;
}

function emitIndexContinuations(ctx, boundaries) {
  const emitted = [];
  const followups = loadContinuations(ctx).filter(c=>c.status==="active"&&
    c.kind==="index.document_role_judgment"&&
    typeof c.context?.parent_continuation_ref==="string");
  for (const b of boundaries) {
    const existing = followups.find(c=>c.subject?.repo===b.repo&&
      c.subject?.path===b.path&&c.context?.source_sha256===b.source_sha256);
    if(existing){
      emitted.push({ok:true,created:false,continuation:existing});
      continue;
    }
    const result = emitContinuation(ctx, {
      kind: b.kind,
      title: b.title || b.kind,
      question: b.reason,
      priority: b.blocks_index ? 2 : 1,
      // A changed source is a new Judgment question; never reuse a stale
      // active continuation that was pinned to a different document version.
      dedupe_key: `index:${b.blocks_index?"":"on-demand:"}${b.kind}:${b.repo}:${b.path}:${b.source_sha256}`,
      subject: { repo: b.repo, path: b.path },
      context: {
        boundary: b.kind,
        title: b.title,
        reason: b.reason,
        blocks_index: b.blocks_index,
        source_sha256: b.source_sha256,
        expected_action: b.blocks_index?"Resolve with a structured decision before relying on indexed exposure for this document.":"Resolve with a structured role decision for the requested qualified use; local discovery remains independent.",
      },
      expected_response: {
        format: "json",
        required: ["decision", "reason"],
        allowed_decisions: ["index", "skip", "public", "private", "derived", "source", "archive", "needs_more_context"],
      },
      resumption_target: {kind:"handler",handler_ref:PUBLIC_INDEX_REENTRY_HANDLER},
    });
    emitted.push(result);
  }
  return emitted;
}


function ftsQueryFromText(text) {
  const tokens = String(text || "").match(/[\p{L}\p{N}_'-]+/gu) || [];
  return tokens
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map(t => `"${t.replace(/"/g, '""')}"`)
    .join(" AND ");
}

function buildPlan(ctx, options) {
  // Plan scope constrains mutation targets, not the evidence used to render
  // cross-repository projections. A repo-scoped refresh of corpus-status,
  // backlinks, or trails still needs the full configured corpus inventory.
  const inventory = buildInventory(ctx);
  const changes = [];
  if (options.corpusStatus) {
    for (const repo of ctx.repos) {
      if (!repoSelected(repo, options)) continue;
      if (ctx.config?.public_corpus_portal && repoVisibility(repo)==="public" && !options.workingStructure) continue;
      // A publication-only repository without a research index has no
      // research surface for a corpus-status projection. In particular, do
      // not add operational metadata to a static-edition release root.
      if (repo.kind === "publication" && !fileExists(repo.path, "research", INDEX_FILE)) continue;
      const full = path.join(repo.path, "research", CORPUS_STATUS_FILE);
      const before = readFileIfExists(full);
      const after = renderCorpusStatus(repo, ctx, inventory, before, viewForRepo(repo, options));
      addChange(changes, repo, full, "corpus-status", before, after, true, "refresh structural status blocks");
    }
  }
  if (options.documents) {
    const registryRepo = ctx.repos.find(r => r.name === "JeanHuguesRobert") || ctx.repos[ctx.repos.length - 1];
    if (registryRepo && repoSelected(registryRepo, options) && (!ctx.config?.public_corpus_portal || repoVisibility(registryRepo)!=="public" || options.workingStructure)) {
      const full = path.join(registryRepo.path, "research", DOCUMENTS_FILE);
      const before = readFileIfExists(full);
      const after = viewForRepo(registryRepo,options)===PUBLIC_VIEW ? renderStableDocuments(inventory,ctx,before) : renderDocuments(inventory,ctx,viewForRepo(registryRepo, options));
      addChange(changes, registryRepo, full, "documents", before, after, true, "refresh consolidated document catalog");
    }
  }
  if (options.indexes) {
    for (const change of planResearchIndexCatalogs(ctx, inventory, options)) changes.push(change);
  }
  if (options.trails) {
    const trailChanges = planTrails(ctx, inventory, options);
    for (const change of trailChanges) changes.push(change);
  }
  if (options.backlinks) {
    const backlinkChanges = planBacklinks(ctx, inventory, options);
    for (const change of backlinkChanges) changes.push(change);
  }
  if (options.readmes) {
    const readmeChanges = planReadmeIndex(ctx, inventory, options);
    for (const change of readmeChanges) changes.push(change);
  }
  const clean = changes.filter(c => c.before !== c.after);
  return {
    ok: true,
    version: VERSION,
    registry: ctx.configPath,
    options,
    summary: summarizePlan(clean, inventory, outputView(options)),
    changes: clean,
  };
}

function planResearchIndexCatalogs(ctx, inventory, options) {
  const changes = [];
  for (const repo of ctx.repos) {
    if (!repoSelected(repo, options)) continue;
    const full = path.join(repo.path, "research", INDEX_FILE);
    if (!fs.existsSync(full)) continue;
    const before = readFileIfExists(full);
    const manualRefs = resolveLinksInText(repo, full, stripIndexCatalog(before));
    const documents = visibleDocs(inventory, viewForRepo(repo, options))
      .filter(doc => doc.repo === repo.name)
      .filter(doc => !doc.index.ignored && doc.role !== "alias" && doc.role !== "index")
      .filter(doc => !manualRefs.has(path.resolve(doc.full_path)));
    addChange(changes, repo, full, "research-index", before, replaceIndexCatalog(before, documents), true,
      "add a generated catalog while preserving editorial index sections");
  }
  return changes;
}

function displayPlan(plan, options) {
  const includeContent = options.includeContent || false;
  return {
    ...plan,
    changes: plan.changes.map(change => includeContent ? change : stripChangeBody(change)),
  };
}

function addChange(changes, repo, full, type, before, after, allowed, reason) {
  if (normalizeEol(before) === normalizeEol(after)) return;
  changes.push({
    repo: repo.name,
    path: rel(repo.path, full),
    full_path: full,
    type,
    action: before === "" ? "create" : "update",
    allowed,
    reason,
    before_hash: sha(before),
    after_hash: sha(after),
    bytes_delta: Buffer.byteLength(after) - Buffer.byteLength(before),
    before,
    after,
  });
}

function planOptions() {
  const repo = valueFlag("--repo");
  const scope = repo ? `repo:${repo}` : (valueFlag("--scope") || "configured");
  const rawView = valueFlag("--view");
  const view = rawView ? normalizeView(rawView) : "auto";
  return {
    scope,
    view,
    trails: !hasFlag("--no-trails"),
    backlinks: !hasFlag("--no-backlinks"),
    corpusStatus: !hasFlag("--no-corpus-status"),
    workingStructure: hasFlag("--working-structure"),
    workingBacklinks: hasFlag("--working-backlinks"),
    documents: !hasFlag("--no-documents"),
    indexes: hasFlag("--indexes"),
    readmes: !hasFlag("--no-readmes"),
    createBacklinks: hasFlag("--create-backlinks"),
    includeContent: hasFlag("--include-content"),
  };
}

function repoText(repo, full) {
  return repo.publishedFiles ? repo.publishedFiles.get(rel(repo.path,full)) ?? null : (fs.existsSync(full)?fs.readFileSync(full,"utf8"):null);
}
function repoHas(repo, full) {
  return repo.publishedFiles ? repo.publishedFiles.has(rel(repo.path,full)) : fs.existsSync(full);
}
function repoMarkdown(repo) {
  if(!repo.publishedFiles)return listMarkdown(repo.path);
  return [...repo.publishedFiles.keys()].filter(file=>{
    const parts=file.split("/");
    return /\.md$/i.test(file)&&!parts.slice(0,-1).some(x=>BUILTIN_SKIP_DIRS.has(x))&&(!parts.includes(".cogentia")||file.startsWith(".cogentia/issues/"));
  }).sort().map(file=>path.join(repo.path,file));
}
function buildInventory(ctx, options = null) {
  const repoMetas = new Map();
  const documents = [];
  for (const repo of ctx.repos) {
    if (options && !repoSelected(repo, options)) continue;
    const ignore = loadIgnore(repo.path,repo.publishedFiles);
    const indexSets = buildIndexSets(repo);
    const gitIndex = buildGitDateIndex(repo);
    repoMetas.set(repo.name, { ignore, indexSets });
    for (const file of repoMarkdown(repo)) {
      const relPath = rel(repo.path, file);
      const issuePacket = relPath.replace(/\\/g, "/").startsWith(".cogentia/issues/");
      const policyExcluded = repo.policy.default_scope === "research" && !relPath.startsWith("research/") && !issuePacket;
      const ignored = issuePacket ? false : (matchesIgnore(relPath, ignore) || policyExcluded);
      const raw = repoText(repo,file);
      const fm = parseFrontmatter(raw);
      const title = extractTitle(raw, file, fm.data);
      const dates = gitDates(gitIndex, relPath);
      const role = classifyRole(repo, relPath, file, fm.data, ignored, indexSets);
      const visibility = documentVisibility(repo, relPath, fm.data);
      const github_url = repo.publishedFiles ? githubUrl(repo,relPath) : (fm.data.issue_url || fm.data.url || githubUrl(repo, relPath));
      documents.push({
        repo: repo.name,
        repo_path: repo.path,
        branch: repo.branch,
        full_path: file,
        rel: relPath,
        github_url,
        title,
        role: role.role,
        role_source: role.source,
        role_confidence: role.confidence,
        visibility,
        frontmatter: fm.data,
        size: {
          bytes: Buffer.byteLength(raw),
          body_bytes: Buffer.byteLength(fm.body),
          words: wordCount(fm.body),
          headings: countHeadings(fm.body),
          reading_minutes: Math.max(1, Math.ceil(wordCount(fm.body) / 220)),
        },
        created: dates.created,
        updated: dates.updated,
        links: { out_internal: 0, out_cross_repo: 0, in_internal: 0, in_cross_repo: 0 },
        index: {
          ignored,
          ignored_reason: policyExcluded ? "policy:default_scope=research" : (matchesIgnore(relPath, ignore) ? "ignore" : ""),
          referenced: indexSets.all.has(path.resolve(file)) || relPath === "research/index.md",
          published: indexSets.published.has(path.resolve(file)),
        },
      });
    }
  }
  const byFull = new Map(documents.map(d => [path.resolve(d.full_path), d]));
  const edges = [];
  for (const doc of documents) {
    if (isGeneratedNavigationDoc(doc)) continue;
    const raw = repoText(ctx.repos.find(r=>r.name===doc.repo),doc.full_path);
    for (const link of extractMarkdownLinks(raw)) {
      const target = resolveMarkdownLink(ctx, doc, link.url);
      if (!target) continue;
      const targetDoc = byFull.get(path.resolve(target.full_path));
      if (!targetDoc) continue;
      edges.push({ from: doc.full_path, to: targetDoc.full_path, from_repo: doc.repo, to_repo: targetDoc.repo, url: link.url });
      if (targetDoc.repo === doc.repo) {
        doc.links.out_internal++;
        targetDoc.links.in_internal++;
      } else {
        doc.links.out_cross_repo++;
        targetDoc.links.in_cross_repo++;
      }
    }
  }
  const coupling = summarizeCoupling(edges);
  return { timestamp: new Date().toISOString(), documents, edges, coupling, repoMetas };
}

function classifyRole(repo, relPath, full, fm, ignored, indexSets) {
  const r = relPath.replace(/\\/g, "/");
  const explicit = String(fm.document_role || fm.corpus_role || fm.role || "").toLowerCase();
  const derivedFrom = fm.derived_from || fm.derived_by;
  const sourceKind = String(fm.source_kind || "").toLowerCase();
  const documentKind = String(fm.document_kind || "").toLowerCase();
  if (ignored) return { role: "archive", source: "ignore", confidence: "strong" };
  if (sourceKind === "issue" || documentKind === "issue_packet") {
    return { role: "source", source: "frontmatter:issue_packet", confidence: "strong" };
  }
  if (/^research\/(index|concepts|corpus-status|documents)\.md$/i.test(r)) {
    return { role: "index", source: "path:research", confidence: "strong" };
  }
  if (r === "AGENTS.md" || r.includes("/AGENTS.md")) {
    return { role: "operational", source: "path:AGENTS.md", confidence: "strong" };
  }
  if (r.startsWith("templates/") || r.includes("/templates/")) {
    return { role: "template", source: "path:templates", confidence: "strong" };
  }
  if (r.startsWith("examples/") || r.includes("/examples/") || r.includes("/example_") || r.includes("fictitious_")) {
    return { role: "example", source: "path:examples", confidence: "strong" };
  }
  if (/\balias\b/.test(explicit) || /\balias\b/i.test(String(fm.status || "")) || fm.redirect_to || fm.canonical_document || /^see\s+/i.test((repoText(repo,full)||"").trim())) {
    return { role: "alias", source: "frontmatter/path", confidence: "medium" };
  }
  if (explicit.includes("operational")) return { role: "operational", source: "frontmatter:document_role", confidence: "strong" };
  if (explicit.includes("template")) return { role: "template", source: "frontmatter:document_role", confidence: "strong" };
  if (explicit.includes("example")) return { role: "example", source: "frontmatter:document_role", confidence: "strong" };
  if (isLatentSovereign(fm)) {
    return { role: "derived", source: "frontmatter:sovereign_status_latent", confidence: "strong" };
  }
  if (explicitRoleIsSource(fm)) {
    return { role: "source", source: "frontmatter:document_role", confidence: "strong" };
  }
  if (explicit.includes("index")) return { role: "index", source: "frontmatter:document_role", confidence: "strong" };
  if (explicit.includes("trail")) return { role: "trail", source: "frontmatter:document_role", confidence: "strong" };
  if (explicit.includes("archive")) return { role: "archive", source: "frontmatter:document_role", confidence: "strong" };
  if (explicitAdaptedRole(fm)) return {role:"derived",source:"frontmatter:adapted",confidence:"strong"};
  if (derivedFrom || explicit.includes("derived") || r.includes("/derived_products/")) {
    return { role: "derived", source: "frontmatter/path:derived", confidence: "strong" };
  }
  if (r.startsWith("cogentia_personal/data_portability/")) {
    return { role: "source", source: "path:data_portability", confidence: "strong" };
  }
  if (r.startsWith("research/trails/")) return { role: "trail", source: "path:research/trails", confidence: "strong" };
  if (indexSets.published.has(path.resolve(full))) {
    return { role: "source", source: "research/index.md:Published", confidence: "strong" };
  }
  if (r.startsWith("research/")) return { role: "source", source: "path:research", confidence: "medium" };
  if (r.startsWith("trace/docs/") || r.startsWith("docs/") || r.startsWith("interaction_packets/") || r.startsWith("prompts/")) {
    return { role: "operational", source: "path:operational", confidence: "strong" };
  }
  const navigation=explicitNavigationKind(fm);
  if(navigation)return {role:navigation.role,source:"frontmatter:explicit-navigation-kind",confidence:navigation.confidence};
  const reference=proceduralReferenceKind({repo:repo.name,rel:r,frontmatter:fm});
  if(reference)return {role:reference.role,source:"frontmatter/path:"+reference.rule,confidence:reference.confidence};
  const producerEvidence=livingBookArchitectureEvidence({root:repo.path,rel:r,frontmatter:fm,readPublished:repo.publishedFiles?file=>repo.publishedFiles.get(file):undefined});
  if(producerEvidence)return producerEvidence;
  return { role: "unknown", source: "fallback", confidence: "weak" };
}

function normalizeView(view) {
  const clean = String(view || PUBLIC_VIEW).trim().toLowerCase();
  if (clean === PUBLIC_VIEW || clean === PRIVATE_VIEW) return clean;
  return PUBLIC_VIEW;
}

function normalizeVisibility(value, fallback = "public") {
  const clean = String(value || "").trim().toLowerCase();
  if (VISIBILITY_LEVELS.has(clean)) return clean;
  if (clean === "true") return "private";
  if (clean === "false") return fallback;
  return fallback;
}

function normalizePublicPresence(value, fallback) {
  const clean = String(value || "").trim().toLowerCase();
  return PUBLIC_PRESENCE.has(clean) ? clean : fallback;
}

function normalizeTraceLevel(value, fallback = "standard") {
  const clean = String(value || "").trim().toLowerCase();
  return TRACE_LEVELS.has(clean) ? clean : fallback;
}

function repoVisibility(repo) {
  return normalizeVisibility(repo.policy.visibility || repo.policy.privacy, "public");
}

function repoPublicPresence(repo) {
  const level = repoVisibility(repo);
  const fallback = level === "public" ? "full" : "hidden";
  return normalizePublicPresence(repo.policy.public_presence, fallback);
}

function documentVisibility(repo, relPath, fm = {}) {
  const repoLevel = repoVisibility(repo);
  const explicitLevel = fm.visibility || fm.privacy_level || fm.confidentiality || "";
  // A document cannot widen the containing repository admission boundary.
  const levels = [...VISIBILITY_LEVELS];
  const level = levels[Math.max(levels.indexOf(repoLevel), levels.indexOf(normalizeVisibility(explicitLevel, repoLevel)))];
  const publicPresence = normalizePublicPresence(
    fm.public_presence || fm.publicPresence || repo.policy.public_presence,
    level === "public" ? "full" : "hidden",
  );
  return {
    level,
    public_presence: publicPresence,
    trace_level: normalizeTraceLevel(fm.trace_level || fm.traceLevel || repo.policy.trace_level),
    source: explicitLevel ? "frontmatter" : (repoLevel === "public" ? "default" : "repo_policy"),
    owner_kind: repo.policy.owner_kind || repo.policy.owner?.kind || "",
    mandate: fm.mandate || repo.policy.mandate || "",
  };
}

function isPublicView(view) {
  return normalizeView(view) === PUBLIC_VIEW;
}

function canSeeRepo(repo, view = PUBLIC_VIEW) {
  const clean = normalizeView(view);
  if (clean === PRIVATE_VIEW) return repoVisibility(repo) !== "secret";
  const visibility = repoVisibility(repo);
  if (visibility === "public") return true;
  return repoPublicPresence(repo) !== "hidden";
}

function canSeeDoc(doc, view = PUBLIC_VIEW, options = {}) {
  if (!options.includeIgnored && doc.index?.ignored) return false;
  const clean = normalizeView(view);
  const level = doc.visibility?.level || "public";
  if (level === "secret") return false;
  if (clean === PRIVATE_VIEW) return true;
  return level === "public" && (doc.visibility?.public_presence || "full") === "full";
}

function isNonPublicDoc(doc) {
  return (doc.visibility?.level || "public") !== "public";
}

function viewForRepo(repo, options = {}) {
  // A private read view is not authority to write private material into a public target.
  if (repoVisibility(repo) === "public") return PUBLIC_VIEW;
  if (options.view && options.view !== "auto") return normalizeView(options.view);
  return PRIVATE_VIEW;
}

function outputView(options = {}) {
  return options.view && options.view !== "auto" ? normalizeView(options.view) : PUBLIC_VIEW;
}

function visibleDocs(inventory, view = PUBLIC_VIEW) {
  return inventory.documents.filter(d => canSeeDoc(d, view));
}

function visibleEdges(inventory, view = PUBLIC_VIEW) {
  return inventory.edges.filter(edge => canExposeEdge(edge, inventory, view));
}

function canExposeEdge(edge, inventory, view = PUBLIC_VIEW) {
  const docsByFull = docsByFullPath(inventory);
  const source = docsByFull.get(path.resolve(edge.from));
  const target = docsByFull.get(path.resolve(edge.to));
  if (!source || !target) return false;
  return canSeeDoc(source, view, { includeIgnored: true }) && canSeeDoc(target, view, { includeIgnored: true });
}

function docsByFullPath(inventory) {
  if (!inventory._docsByFull) {
    inventory._docsByFull = new Map(inventory.documents.map(d => [path.resolve(d.full_path), d]));
  }
  return inventory._docsByFull;
}

function linksForDocInView(doc, inventory, view = PUBLIC_VIEW) {
  if (!inventory) return doc.links;
  const edges = visibleEdges(inventory, view);
  const full = path.resolve(doc.full_path);
  const links = { out_internal: 0, out_cross_repo: 0, in_internal: 0, in_cross_repo: 0 };
  for (const edge of edges) {
    if (path.resolve(edge.from) === full) {
      if (edge.to_repo === doc.repo) links.out_internal++;
      else links.out_cross_repo++;
    }
    if (path.resolve(edge.to) === full) {
      if (edge.from_repo === doc.repo) links.in_internal++;
      else links.in_cross_repo++;
    }
  }
  return links;
}

function docHref(doc, view = PUBLIC_VIEW) {
  if (isPublicView(view) && !canSeeDoc(doc, view)) return "";
  return doc.github_url || "";
}

function publishedRowVisible(repo, ctx, inventory, indexFull, row, view = PUBLIC_VIEW) {
  const links = extractMarkdownLinks(row);
  if (!links.length) return true;
  const docsByFull = docsByFullPath(inventory);
  for (const link of links) {
    const target = resolveMarkdownLink(ctx, {
      repo: repo.name,
      full_path: indexFull,
    }, link.url);
    if (!target) {
      if(ctx.publishedSnapshot && (!/^[a-z]+:/i.test(link.url)||parseGithubBlob(link.url)&&(ctx.allRegistryRepos||ctx.repos).some(r=>r.name.toLowerCase()===parseGithubBlob(link.url).repo.toLowerCase())))return false;
      continue;
    }
    const targetDoc = docsByFull.get(path.resolve(target.full_path));
    if ((ctx.publishedSnapshot && !targetDoc) || (targetDoc && !canSeeDoc(targetDoc, view, { includeIgnored: true }))) return false;
  }
  return true;
}

function verifyPrivacy(ctx, inventory, view = PUBLIC_VIEW) {
  const cleanView = normalizeView(view);
  const leaks = [];
  if (!isPublicView(cleanView)) {
    return { ok: true, view: cleanView, leaks: [], summary: { public_to_private_links: 0, generated_mentions: 0 } };
  }
  const docsByFull = docsByFullPath(inventory);
  for (const edge of inventory.edges) {
    const source = docsByFull.get(path.resolve(edge.from));
    const target = docsByFull.get(path.resolve(edge.to));
    if (!source || !target) continue;
    if (canSeeDoc(source, PUBLIC_VIEW, { includeIgnored: true }) && isNonPublicDoc(target)) {
      leaks.push({
        type: "public_to_private_link",
        from: `${source.repo}/${source.rel}`,
        to: `${target.repo}/${target.rel}`,
        url: edge.url,
      });
    }
  }
  const hiddenDocs = inventory.documents.filter(isNonPublicDoc);
  const publicGeneratedDocs = inventory.documents
    .filter(d => canSeeDoc(d, PUBLIC_VIEW))
    .filter(d => isGeneratedNavigationDoc(d) || readFileIfExists(d.full_path).includes("<!-- BEGIN_AUTO: backlinks -->"));
  for (const generated of publicGeneratedDocs) {
    const generatedRaw = readFileIfExists(generated.full_path);
    const generatedAuto = extractAutoSections(generatedRaw);
    if (!generatedAuto) continue;
    for (const hidden of hiddenDocs) {
      const needles = [
        hidden.github_url,
        `${hidden.repo}/${hidden.rel}`,
      ].filter(Boolean);
      if (!needles.some(needle => generatedAuto.includes(needle))) continue;
      leaks.push({
        type: "generated_private_reference",
        file: `${generated.repo}/${generated.rel}`,
        target: `${hidden.repo}/${hidden.rel}`,
      });
    }
  }
  return {
    ok: leaks.length === 0,
    view: cleanView,
    leaks,
    summary: {
      public_to_private_links: leaks.filter(l => l.type === "public_to_private_link").length,
      generated_mentions: leaks.filter(l => l.type === "generated_private_reference").length,
    },
  };
}

function renderCorpusStatus(repo, ctx, inventory, before, view = PUBLIC_VIEW) {
  const original = before || bootstrapCorpusStatus(repo);
  let content = normalizeAutoMarkers(original);
  content = replaceSection(content, "registered_repos", renderRegisteredRepos(ctx, view));
  content = replaceSection(content, "graph", renderRepoGraph(inventory, ctx, view));
  const concepts = loadVisibleConcepts(ctx, view);
  content = replaceSection(content, "concepts", renderConceptSummary(repo, concepts));
  content = replaceSection(content, "concept_graph", renderConceptGraph(concepts, ctx));
  content = replaceSection(content, "published", renderPublishedBlock(repo, ctx, inventory, view));
  content = replaceSection(content, "possibilities", renderPossibilitiesBlock(repo,ctx,inventory,view));
  const rendered = ensureFinalNewline(content);
  return stampGeneratedProjectionChange(original, rendered, today());
}

function bootstrapCorpusStatus(repo) {
  return `---\ntitle: Corpus Status - ${repo.name}\ndescription: Current state of the ${repo.name} knowledge corpus — what is proved, what is open, what remains possible\nauthor: unknown\ncreator: Cogentia.js (mechanically generated corpus projection)\naffiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica\nlicense: CC BY-SA 4.0\ndate: ${today()}\nlast_modified_at: ${today()}\nlast_stamped_at: ${today()}\nlanguage: en\nupdate_policy: UP-DEFAULT-REVIEWED\nstatus: working-paper\nreview:\n  status: unreviewed\n  reviewed_by: []\nprovenance:\n  origin_type: unknown\n  origin_repository: unknown\n  origin_ref: unknown\n  origin_date: unknown\n  derived_from: []\n---\n\n# Corpus Status - ${repo.name}\n\n## Registered Repositories\n\n<!-- BEGIN_AUTO: registered_repos -->\n<!-- END_AUTO: registered_repos -->\n\n---\n\n## Cross-Reference Graph\n\n<!-- BEGIN_AUTO: graph -->\n<!-- END_AUTO: graph -->\n\n---\n\n## Concepts\n\n<!-- BEGIN_AUTO: concepts -->\n<!-- END_AUTO: concepts -->\n\n## Concept Graph\n\n<!-- BEGIN_AUTO: concept_graph -->\n<!-- END_AUTO: concept_graph -->\n\n---\n\n## Published\n\n<!-- BEGIN_AUTO: published -->\n<!-- END_AUTO: published -->\n\n---\n\n## What Is Proved\n\n_Manually curated._\n\n## Open Objections\n\n_Manually curated._\n\n## What Remains Possible\n\n<!-- BEGIN_AUTO: possibilities -->\n<!-- END_AUTO: possibilities -->\n\n`;
}

function renderRegisteredRepos(ctx, view = PUBLIC_VIEW) {
  const lines = [
    "| Repository | research/index.md | Branch | Policy | Visibility | Public presence |",
    "|---|---|---|---|---|---|",
  ];
  for (const repo of ctx.repos) {
    if (!canSeeRepo(repo, view)) continue;
    if (isPublicView(view) && repoVisibility(repo) !== "public") {
      lines.push("| " + repo.name + " | — | — | — | " + repoVisibility(repo) + " | stub |");
      continue;
    }
    const hasIndex = repoHas(repo,path.join(repo.path,"research",INDEX_FILE)) ? "yes" : "no";
    lines.push(`| ${repo.name} | ${hasIndex} | ${repo.branch} | ${repo.policy.default_scope || "all"} | ${repoVisibility(repo)} | ${repoPublicPresence(repo)} |`);
  }
  return lines.join("\n");
}

function renderRepoGraph(inventory, ctx, view = PUBLIC_VIEW) {
  const edges = summarizeCoupling(visibleEdges(inventory, view)).repo_edges.filter(e => e.weight > 0);
  const lines = ["```mermaid", "graph LR"];
  for (const repo of ctx.repos.filter(r => canSeeRepo(r, view))) lines.push(`  ${mermaidId(repo.name)}["${escapeMermaid(repo.name)}"]`);
  for (const e of edges) lines.push(`  ${mermaidId(e.from)} -->|${e.weight}| ${mermaidId(e.to)}`);
  lines.push("```");
  if (!edges.length) lines.push("\n*(No cross-repo links detected.)*");
  return lines.join("\n");
}

function renderPublishedBlock(repo, ctx, inventory, view = PUBLIC_VIEW) {
  const index = path.join(repo.path, "research", INDEX_FILE);
  if (!repoHas(repo,index)) return "*(No research/index.md found.)*";
  const section = extractHeadingSection(repoText(repo,index), "Published");
  const rows = section.split(/\r?\n/).filter(line => /^\|.+\|$/.test(line.trim()));
  if (isPublicView(view)) {
    const filtered = rows.filter((row, i) => i < 2 || publishedRowVisible(repo, ctx, inventory, index, row, view));
    if (filtered.length >= 2) return filtered.join("\n");
    return "*(No public Published table rows.)*";
  }
  if (rows.length >= 2) return rows.join("\n");
  return "*(No Published table found.)*";
}

function renderPossibilitiesBlock(repo,ctx,inventory,view) {
  const index = path.join(repo.path, "research", INDEX_FILE);
  if (!repoHas(repo,index)) return "*(No research/index.md found.)*";
  const section = extractHeadingSection(repoText(repo,index), "Open Possibilities");
  const bullets = section.split(/\r?\n/).filter(line => /^\s*-\s+/.test(line) && (!ctx?.publishedSnapshot || publishedRowVisible(repo,ctx,inventory,index,line,view)));
  return bullets.length ? bullets.join("\n") : "*(No open possibilities listed.)*";
}

function renderDocuments(inventory, ctx, view = PUBLIC_VIEW) {
  const docs = visibleDocs(inventory, view);
  const byRepo = groupBy(docs, d => d.repo);
  const gaps = docs.filter(isIndexGap);
  const recent = [...docs].sort(compareDocs("updated")).slice(0, 80);
  const sources = docs.filter(d => d.role === "source").sort(compareDocs("repo"));
  const trails = docs.filter(d => d.role === "trail").sort(compareDocs("repo"));
  const lines = [];
  lines.push("---");
  lines.push('title: "Documents - All Tracked Repos"');
  lines.push(`last_modified_at: ${today()}`);
  lines.push("---");
  lines.push("");
  lines.push("# Documents - All Tracked Repos");
  lines.push("");
  const registryLabel=ctx.publishedSnapshot?"JeanHuguesRobert/JeanHuguesRobert/.cogentia.json (published)":ctx.configPath;
  lines.push(`_${GENERATED_NOTE} Registry: \`${registryLabel}\`. View: \`${view}\`._`);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("|---|---:|");
  lines.push(`| Repositories | ${ctx.repos.filter(r => canSeeRepo(r, view)).length} |`);
  lines.push(`| Documents | ${docs.length} |`);
  lines.push(`| Source documents | ${sources.length} |`);
  lines.push(`| Trail documents | ${trails.length} |`);
  lines.push(`| Unindexed documents | ${gaps.length} |`);
  lines.push("");
  lines.push("## Per Repository");
  lines.push("");
  lines.push("| Repository | Documents | Source | Trail | Derived | Operational | Gaps |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  for (const repo of ctx.repos) {
    if (!canSeeRepo(repo, view)) continue;
    if (isPublicView(view) && repoVisibility(repo) !== "public") {
      lines.push("| " + repo.name + " | — | — | — | — | — | — |");
      continue;
    }
    const list = byRepo.get(repo.name) || [];
    lines.push(`| ${repo.name} | ${list.length} | ${list.filter(d => d.role === "source").length} | ${list.filter(d => d.role === "trail").length} | ${list.filter(d => d.role === "derived").length} | ${list.filter(d => d.role === "operational").length} | ${list.filter(isIndexGap).length} |`);
  }
  lines.push("");
  lines.push("## Recent Activity");
  lines.push("");
  lines.push(renderDocTable(recent, inventory, view));
  lines.push("");
  lines.push("## Source Documents");
  lines.push("");
  lines.push(renderDocTable(sources, inventory, view));
  lines.push("");
  lines.push("## Trail Documents");
  lines.push("");
  lines.push(trails.length ? renderDocTable(trails, inventory, view) : "No trail documents.");
  lines.push("");
  lines.push("## Index Gaps");
  lines.push("");
  lines.push(gaps.length ? renderDocTable(gaps.sort(compareDocs("repo")), inventory, view) : "No unindexed documents.");
  lines.push("");
  return lines.join("\n");
}

function renderDocTable(docs, inventory = null, view = PUBLIC_VIEW) {
  const lines = ["| Title | Repo | Role | Updated | Created | Local |", "|---|---|---|---|---|---|"];
  for (const d of docs) {
    const href = docHref(d, view);
    const title = href ? `[${escapeTable(d.title)}](${href})` : escapeTable(d.title);
    lines.push(`| ${title} | ${d.repo} | ${d.role} | ${d.updated.date || "-"} | ${d.created.date || "-"} | \`${d.rel}\` |`);
  }
  return lines.join("\n");
}

function planTrails(ctx, inventory, options) {
  const trailDocs = inventory.documents
    .filter(d => d.role === "trail")
    .sort((a, b) => a.repo.localeCompare(b.repo) || a.rel.localeCompare(b.rel));
  const trailBlocksByTarget = new Map();

  for (const trailDoc of trailDocs) {
    const trail = parseTrailDocument(ctx, inventory, trailDoc);
    if (!trail || !trail.items.length) continue;
    for (let i = 0; i < trail.items.length; i++) {
      const target = trail.items[i];
      const repo = ctx.repos.find(r => r.name === target.repo);
      if (!repo || !repoSelected(repo, options)) continue;
      if (!pathAllowedByScope(repo, target.rel, options)) continue;
      const view = viewForRepo(repo, options);
      if (!canSeeDoc(trailDoc, view, { includeIgnored: true })) continue;
      if (!canSeeDoc(target, view, { includeIgnored: true })) continue;
      const prev = nearestVisibleTrailNeighbor(trail.items, i, -1, view);
      const next = nearestVisibleTrailNeighbor(trail.items, i, 1, view);
      const block = renderTrailBanner(trail, target, prev, next, view);
      if (!trailBlocksByTarget.has(target.full_path)) trailBlocksByTarget.set(target.full_path, []);
      trailBlocksByTarget.get(target.full_path).push(block);
    }
  }

  const candidates = new Map();
  for (const doc of inventory.documents) {
    if (readFileIfExists(doc.full_path).includes("<!-- BEGIN_AUTO: trails -->")) {
      candidates.set(doc.full_path, doc);
    }
  }
  for (const fullPath of trailBlocksByTarget.keys()) {
    const doc = docsByFullPath(inventory).get(path.resolve(fullPath));
    if (doc) candidates.set(doc.full_path, doc);
  }

  const changes = [];
  for (const doc of candidates.values()) {
    const repo = ctx.repos.find(r => r.name === doc.repo);
    if (!repo || !repoSelected(repo, options)) continue;
    if (!pathAllowedByScope(repo, doc.rel, options)) continue;
    const view = viewForRepo(repo, options);
    if (!canSeeDoc(doc, view, { includeIgnored: true })) continue;
    const before = readFileIfExists(doc.full_path);
    const hasBlock = before.includes("<!-- BEGIN_AUTO: trails -->");
    const blocks = trailBlocksByTarget.get(doc.full_path) || [];
    if (!hasBlock && !blocks.length) continue;
    const ensured = hasBlock ? before : ensureAutoSection(before, "trails");
    const after = replaceSection(ensured, "trails", blocks.join("\n\n"));
    addChange(changes, repo, doc.full_path, "trails", before, after, true, "refresh trail navigation block");
  }
  return changes;
}

function parseTrailDocument(ctx, inventory, trailDoc) {
  const content = trailContent(trailDoc);
  const titleMatch = content.match(/^#\s+Trail:\s*(.+)$/m);
  if (!titleMatch) return null;
  const items = parseTrailSteps(ctx, inventory, trailDoc)
    .map(step => step.target)
    .filter(Boolean);
  return { title: titleMatch[1].trim(), source: trailDoc, items };
}

function lintTrails(ctx, inventory, view = PUBLIC_VIEW) {
  const trailDocs = inventory.documents
    .filter(d => d.role === "trail")
    .sort((a, b) => a.repo.localeCompare(b.repo) || a.rel.localeCompare(b.rel));
  const issues = [];
  const trails = [];
  for (const trailDoc of trailDocs) {
    const content = trailContent(trailDoc);
    const titleMatch = content.match(/^#\s+Trail:\s*(.+)$/m);
    const steps = parseTrailSteps(ctx, inventory, trailDoc);
    const visibleSteps = steps.filter(step => step.target && canSeeDoc(step.target, view, { includeIgnored: true }));
    const linkedSteps = steps.filter(step => step.url);
    const seenTargets = new Map();
    if (!titleMatch) {
      issues.push(trailIssue(trailDoc, "missing_title", 1, "Trail document should contain a '# Trail: ...' heading."));
    }
    if (!steps.length) {
      issues.push(trailIssue(trailDoc, "no_steps", 1, "Trail document contains no top-level numbered or bulleted steps."));
    }
    if (!linkedSteps.length && steps.length) {
      issues.push(trailIssue(trailDoc, "no_linked_steps", 1, "Trail contains steps but no resolvable markdown links."));
    }
    for (const step of steps) {
      if (!step.url) {
        issues.push(trailIssue(trailDoc, "placeholder_step", step.line, `Step ${step.index} is not linked: ${step.text}`));
        continue;
      }
      if (!step.target) {
        issues.push(trailIssue(trailDoc, "unresolved_step_link", step.line, `Step ${step.index} does not resolve: ${step.url}`));
        continue;
      }
      if (!canSeeDoc(step.target, view, { includeIgnored: true })) {
        issues.push(trailIssue(trailDoc, "hidden_step", step.line, `Step ${step.index} is not visible in ${view} view: ${step.target.repo}/${step.target.rel}`));
      }
      if (isPublicView(view) && canSeeDoc(trailDoc, view, { includeIgnored: true }) && !canSeeDoc(step.target, view, { includeIgnored: true })) {
        issues.push(trailIssue(trailDoc, "public_to_private_step", step.line, `Public trail step points to non-public document: ${step.target.repo}/${step.target.rel}`));
      }
      const key = path.resolve(step.target.full_path);
      if (seenTargets.has(key)) {
        issues.push(trailIssue(trailDoc, "duplicate_step", step.line, `Step ${step.index} repeats step ${seenTargets.get(key)}: ${step.target.repo}/${step.target.rel}`));
      } else {
        seenTargets.set(key, step.index);
      }
    }
    if (steps.length && visibleSteps.length <= 1) {
      issues.push(trailIssue(trailDoc, "single_visible_step", 1, `Only ${visibleSteps.length} step(s) are visible in ${view} view.`));
    }
    trails.push({
      repo: trailDoc.repo,
      path: trailDoc.rel,
      title: titleMatch?.[1]?.trim() || trailDoc.title,
      steps: steps.length,
      linked_steps: linkedSteps.length,
      visible_steps: visibleSteps.length,
      issues: issues.filter(issue => issue.repo === trailDoc.repo && issue.path === trailDoc.rel).length,
    });
  }
  return { ok: issues.length === 0, view, count: trailDocs.length, trails, issues };
}

function parseTrailSteps(ctx, inventory, trailDoc) {
  const docsByFull = docsByFullPath(inventory);
  const steps = [];
  const lines = trailContent(trailDoc).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s{0,2}(?:\d+\.|\*|-)\s+(.+)$/);
    if (!m) continue;
    const text = m[1].trim();
    const link = text.match(/\[([^\]]+)\]\(([^)]+)\)/);
    let url = "";
    let targetDoc = null;
    if (link) {
      url = decodeURIComponent(link[2].trim()).split(/\s+"/)[0].split("#")[0];
      const target = url ? resolveMarkdownLink(ctx, trailDoc, url) : null;
      targetDoc = target ? docsByFull.get(path.resolve(target.full_path)) || null : null;
    }
    steps.push({
      index: steps.length + 1,
      line: i + 1,
      text,
      label: link?.[1] || "",
      url,
      target: targetDoc,
    });
  }
  return steps;
}

function trailContent(trailDoc) {
  return stripAutoSections(readFileIfExists(trailDoc.full_path));
}

function trailIssue(trailDoc, type, line, message) {
  return {
    repo: trailDoc.repo,
    path: trailDoc.rel,
    line,
    type,
    message,
  };
}

function nearestVisibleTrailNeighbor(items, index, step, view) {
  for (let i = index + step; i >= 0 && i < items.length; i += step) {
    if (canSeeDoc(items[i], view, { includeIgnored: true })) return items[i];
  }
  return null;
}

function renderTrailBanner(trail, target, prev, next, view = PUBLIC_VIEW) {
  const parts = [];
  if (prev) {
    const href = trailNeighborHref(target, prev, view);
    parts.push(href ? `⬅️ Previous: [${prev.title}](${href})` : `⬅️ Previous: ${prev.title}`);
  }
  if (next) {
    const href = trailNeighborHref(target, next, view);
    parts.push(href ? `➡️ Next: [${next.title}](${href})` : `➡️ Next: ${next.title}`);
  }
  const detail = parts.length ? parts.join(" | ") : "*(Single visible stop in this trail for this view.)*";
  return `> 🧭 **Trail: ${trail.title}**\n> ${detail}`;
}

function trailNeighborHref(fromDoc, toDoc, view = PUBLIC_VIEW) {
  if (fromDoc.repo === toDoc.repo) return rel(path.dirname(fromDoc.full_path), toDoc.full_path);
  return docHref(toDoc, view);
}

function planBacklinks(ctx, inventory, options) {
  const byTarget = new Map();
  for (const edge of inventory.edges) {
    if (!byTarget.has(edge.to)) byTarget.set(edge.to, []);
    byTarget.get(edge.to).push(edge.from);
  }
  const docsByFull = new Map(inventory.documents.map(d => [path.resolve(d.full_path), d]));
  const changes = [];
  for (const [targetFull, sourceFulls] of byTarget.entries()) {
    const target = docsByFull.get(path.resolve(targetFull));
    if (!target) continue;
    const repo = ctx.repos.find(r => r.name === target.repo);
    if (!repo || !repoSelected(repo, options)) continue;
    if(ctx.config?.public_corpus_portal&&repoVisibility(repo)==="public"&&!options.workingBacklinks&&!options.createBacklinks)continue;
    const view = viewForRepo(repo, options);
    if (!canSeeDoc(target, view, { includeIgnored: true })) continue;
    const allowed = pathAllowedByScope(repo, target.rel, options);
    if (!allowed) continue;
    const before = readFileIfExists(targetFull);
    const hasBlock = before.includes("<!-- BEGIN_AUTO: backlinks -->");
    if (!hasBlock && !options.createBacklinks) continue;
    const sourceDocs = sourceFulls
      .map(f => docsByFull.get(path.resolve(f)))
      .filter(Boolean)
      .filter(source => canExposeEdge({ from: source.full_path, to: target.full_path }, inventory, view));
    const block = renderBacklinkBlock(repo, target, sourceDocs, view);
    const after = hasBlock
      ? replaceSection(before, "backlinks", block)
      : ensureFinalNewline(before) + `\n<!-- BEGIN_AUTO: backlinks -->\n${block}\n<!-- END_AUTO: backlinks -->\n`;
    addChange(changes, repo, targetFull, "backlinks", before, after, true, "refresh backlink block");
  }
  return changes;
}

function renderBacklinkBlock(repo, target, sourceDocs, view = PUBLIC_VIEW) {
  const unique = [...new Map(sourceDocs.map(d => [d.full_path, d])).values()]
    .sort((a, b) => a.repo.localeCompare(b.repo) || a.title.localeCompare(b.title) || a.rel.localeCompare(b.rel));
  const lines = ["### Backlinks", "", "*These documents link to this file:*"];
  if (!unique.length) {
    lines.push("- *(No visible backlinks in this view.)*");
    return lines.join("\n");
  }
  for (const source of unique) {
    const href = source.repo === target.repo
      ? rel(path.dirname(target.full_path), source.full_path)
      : (repo.publishedFiles ? source.github_url : docHref(source, view));
    lines.push(href ? `- [${source.title}](${href})` : `- ${source.title}`);
  }
  return lines.join("\n");
}

function planReadmeIndex(ctx, inventory, options) {
  const changes = [];
  const readmes = inventory.documents.filter(d => path.basename(d.rel).toLowerCase() === "readme.md");

  for (const readmeDoc of readmes) {
    const repo = ctx.repos.find(r => r.name === readmeDoc.repo);
    if (!repo || !repoSelected(repo, options)) continue;
    if (!pathAllowedByScope(repo, readmeDoc.rel, options)) continue;
    const view = viewForRepo(repo, options);
    if (!canSeeDoc(readmeDoc, view, { includeIgnored: true })) continue;

    const before = readFileIfExists(readmeDoc.full_path);
    if (!before.includes("<!-- BEGIN_AUTO: readme_index -->")) continue;

    const readmeDir = path.dirname(readmeDoc.full_path);
    const subtreeDocs = inventory.documents
      .filter(d => {
        if (d.repo !== readmeDoc.repo) return false;
        if (d.full_path === readmeDoc.full_path) return false;
        if (path.basename(d.full_path).toLowerCase() === "readme.md") return false;
        if (!canSeeDoc(d, view, { includeIgnored: true })) return false;
        const relToDir = path.relative(readmeDir, d.full_path);
        return relToDir && !relToDir.startsWith("..") && !path.isAbsolute(relToDir);
      })
      .map(d => ({
        title: d.title || extractTitle(d.full_path),
        rel: path.relative(readmeDir, d.full_path).replace(/\\/g, "/"),
      }))
      .sort((a, b) => a.title.localeCompare(b.title) || a.rel.localeCompare(b.rel));

    const block = subtreeDocs.length
      ? subtreeDocs.map(d => `- [${d.title}](${d.rel})`).join("\n")
      : "*(no documents found in this subtree)*";

    const after = replaceSection(before, "readme_index", block);
    addChange(changes, repo, readmeDoc.full_path, "readme_index", before, after, true, "refresh opt-in subtree readme index");
  }
  return changes;
}

function loadConcepts(ctx, view = null) {
  return ctx.repos.filter(repo => view === null || (canSeeRepo(repo, view) && (!isPublicView(view) || repoVisibility(repo) === "public"))).map(repo => {
    const full = path.join(repo.path, "research", CONCEPTS_FILE);
    if (!repoHas(repo,full)) return { repo: repo.name, path: full, ok: false, concepts: [], reason: "missing" };
    const raw = repoText(repo,full);
    if (view !== null && !canSeeDoc({visibility:documentVisibility(repo, "research/" + CONCEPTS_FILE, parseFrontmatter(raw).data)}, view)) return {repo:repo.name,ok:false,concepts:[],reason:"not_visible"};
    return { repo: repo.name, path: full, ok: true, concepts: parseConcepts(raw, repo) };
  });
}

function parseConcepts(raw, repo) {
  const parts = stripAutoSections(raw).split(/^##\s+/m);
  parts.shift();
  const concepts = [];
  for (const part of parts) {
    const lines = part.split(/\r?\n/);
    const name = lines.shift().trim().replace(/\s+#.*$/, "");
    if (!name || isNonConceptHeading(name)) continue;
    const body = lines.join("\n");
    const lexical = parseConceptNames(name, body);
    concepts.push({
      name,
      names: lexical.names,
      name_warnings: lexical.warnings,
      slug: slug(name),
      repo: repo.name,
      type: field(body, "Type"),
      scope: field(body, "Scope"),
      status: field(body, "Status"),
      short_definition: field(body, "Short definition"),
      parents: listAfter(body, "Parent concepts"),
      children: listAfter(body, "Child concepts"),
      related: listAfter(body, "Related concepts"),
      reference_documents: listAfter(body, "Reference documents", { destinations: true }),
      documents: [...listAfter(body, "Reference documents"), ...listAfter(body, "Used in")],
    });
  }
  return concepts;
}

function isNonConceptHeading(name) {
  const key = String(name).toLowerCase().trim();
  return new Set([
    "status scale",
    "registered repositories",
    "cross-reference graph",
    "concept graph",
    "published",
    "what is proved",
    "open objections",
    "what remains possible",
    "summary",
    "per repository",
    "recent activity",
    "source documents",
    "index gaps",
  ]).has(key);
}

function renderConceptSummary(repo, loaded) {
  const r = loaded.find(x => x.repo === repo.name);
  if (!r || !r.ok || !r.concepts.length) return "*(No concepts registered.)*";
  const lines = ["| Concept | Scope | Status | Type |", "|---|---|---|---|"];
  for (const c of r.concepts) {
    lines.push(`| [${escapeTable(c.name)}](./concepts.md#${c.slug}) | ${escapeTable(c.scope || "-")} | ${escapeTable(c.status || "-")} | ${escapeTable(c.type || "-")} |`);
  }
  return lines.join("\n");
}

function renderConceptGraph(loaded, ctx) {
  const all = loaded.flatMap(r => r.concepts);
  if (!all.length) return "*(No concepts registered.)*";
  const defined = new Map(all.map(c => [c.name.toLowerCase(), c]));
  const lines = ["```mermaid", "graph LR"];
  for (const c of all) lines.push(`  ${conceptId(c.name)}["${escapeMermaid(c.name)}"]`);
  for (const c of all) {
    for (const p of c.parents) lines.push(`  ${conceptId(p)} --> ${conceptId(c.name)}`);
    for (const child of c.children) lines.push(`  ${conceptId(c.name)} --> ${conceptId(child)}`);
    for (const relName of c.related) lines.push(`  ${conceptId(c.name)} -.-> ${conceptId(relName)}`);
  }
  for (const c of all) {
    const repo = ctx.repos.find(r => r.name === c.repo);
    if (!repo) continue;
    const branch = repo.branch || "main";
    lines.push(`  click ${conceptId(c.name)} "${githubUrl(repo,"research/concepts.md")}#${c.slug}" "Open ${escapeMermaid(c.name)}"`);
  }
  lines.push("```");
  const orphans = all.filter(c => !c.parents.length && !c.children.length && !c.related.length);
  if (orphans.length) lines.push(`\n*Orphan concepts: ${orphans.map(c => `\`${c.name}\` (${c.repo})`).join(", ")}.*`);
  const missing = [];
  for (const c of all) {
    for (const ref of [...c.parents, ...c.children, ...c.related]) {
      if (!defined.has(ref.toLowerCase())) missing.push(ref);
    }
  }
  if (missing.length) lines.push(`\n*Referenced but undefined: ${[...new Set(missing)].map(x => `\`${x}\``).join(", ")}.*`);
  return lines.join("\n");
}

function checkConcepts(selected, allLoaded) {
  const defined = new Map();
  const byName = new Map();
  for (const c of allLoaded.flatMap(r => r.concepts)) {
    const key = c.name.toLowerCase();
    if (!defined.has(key)) defined.set(key, []);
    defined.get(key).push(c);
    for(const n of new Set(c.names.map(normalizeConceptName))){
      if(!byName.has(n))byName.set(n,[]);
      byName.get(n).push(c);
    }
  }
  return selected.map(r => {
    const warnings = [];
    const concepts = r.concepts.map(c => {
      const cw = [...c.name_warnings];
      for(const n of new Set(c.names.map(normalizeConceptName))){
        const others=(byName.get(n)||[]).filter(other=>other!==c);
        if(others.length)cw.push(`ambiguous concept name: ${n} — ${others.map(o=>o.repo+":"+o.name).join(", ")}`);
      }
      if (!c.type) cw.push("missing Type");
      if (!c.scope) cw.push("missing Scope");
      if (!c.status) cw.push("missing Status");
      if (!c.short_definition) cw.push("missing Short definition");
      for (const ref of [...c.parents, ...c.children, ...c.related]) {
        if (!byName.has(normalizeConceptName(ref))) cw.push(`undefined concept reference: ${ref}`);
      }
      const dups = defined.get(c.name.toLowerCase()) || [];
      if (dups.length > 1) cw.push(`duplicate concept name across repos: ${dups.map(x => x.repo).join(", ")}`);
      warnings.push(...cw.map(w => `${c.name}: ${w}`));
      return { name: c.name, warnings: cw, errors: [] };
    });
    return { repo: r.repo, ok: r.ok, reason: r.reason || null, concepts, warnings, errors: [] };
  });
}

function mergeConceptStatus(selected, checkResults) {
  const warningsByKey = new Map();
  for (const r of checkResults) {
    for (const c of r.concepts) warningsByKey.set(`${r.repo}::${c.name}`, c.warnings);
  }
  const merged = [];
  for (const r of selected) {
    for (const c of r.concepts) {
      merged.push({
        repo: r.repo,
        name: c.name,
        names: c.names,
        slug: c.slug,
        type: c.type || null,
        scope: c.scope || null,
        status: c.status || null,
        warnings: warningsByKey.get(`${r.repo}::${c.name}`) || [],
      });
    }
  }
  return merged;
}

function resolveConceptRef(name, scoped) {
  const wantSlug = slug(name);
  const matches = [];
  for (const r of scoped) {
    if (!r.ok) continue;
    for (const c of r.concepts) {
      const matched = matchingConceptName(name,c.names);
      if (matched || c.slug === wantSlug) {
        matches.push({ repo: r.repo, path: r.path, name: c.name, slug: c.slug, matched_name: matched || c.name });
      }
    }
  }
  if (!matches.length) return { ok: false, name, matches: [] };
  const [first, ...rest] = matches;
  return {
    ok: true,
    name: first.name,
    repo: first.repo,
    path: first.path,
    slug: first.slug,
    matched_name: first.matched_name,
    ambiguous: rest.length > 0,
    matches,
  };
}

/**
 * Mechanical, judgment-free bootstrap: create research/index.md and
 * research/concepts.md with an empty skeleton when a repo has neither file
 * yet. No-op (idempotent) once the files exist -- their *content* is
 * agent-drafted / human-accepted via `continuation emit`, never mechanically
 * rewritten by this command. See issue #100.
 */
function initConceptsAndIndex(repo) {
  const researchDir = path.join(repo.path, "research");
  if (!fs.existsSync(researchDir)) fs.mkdirSync(researchDir, { recursive: true });

  const now = new Date().toISOString();
  const indexPath = path.join(researchDir, INDEX_FILE);
  const conceptsPath = path.join(researchDir, CONCEPTS_FILE);

  let indexCreated = false;
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, buildIndexFileSkeleton(repo, now), "utf8");
    indexCreated = true;
  }

  let conceptsCreated = false;
  if (!fs.existsSync(conceptsPath)) {
    fs.writeFileSync(conceptsPath, buildConceptsFileSkeleton(repo, now), "utf8");
    conceptsCreated = true;
  }

  return {
    ok: true,
    repo: repo.name,
    index: { path: indexPath, created: indexCreated },
    concepts: { path: conceptsPath, created: conceptsCreated },
  };
}

/**
 * Scan a repo's GitHub issues for concept candidates and emit a
 * concept-from-issue judgment continuation per candidate -- never write to
 * concepts.md directly. Issues whose title already matches an existing
 * concept name are treated as already covered and skipped.
 *
 * Follows the capability-availability judgment boundary: the `gh issue
 * list` call is attempted directly and bounded by a timeout; on failure,
 * this defers to a single capability-delegation continuation instead of
 * throwing. Per-issue detail fetches (title+comments) that fail are
 * deferred individually without aborting the rest of the scan.
 */
const SCAN_ISSUES_CONFIRM_THRESHOLD = 15;

function scanIssuesForConcepts(ctx, repo, { state = "open", label = "", limit = 30, apply = false, confirmed = false } = {}) {
  const listArgs = [
    "issue", "list",
    "--repo", repo.full_name,
    "--state", state,
    "--limit", String(limit),
    "--json", "number,title,state,updatedAt,url,labels,author,body",
  ];
  if (label) listArgs.push("--label", label);

  const listCall = ghJsonOrDefer(listArgs);
  if (!listCall.ok) {
    const cont = emitCapabilityContinuation(ctx, {
      capability: "gh",
      command: listCall.command,
      reason: listCall.error,
      task: `List ${state} issues for ${repo.full_name}${label ? ` labeled "${label}"` : ""} and supply them as JSON (fields: number,title,state,updatedAt,url,labels,author,body).`,
      subject: { repo: repo.name },
      context: { repo: repo.full_name, state, label, limit },
    });
    return {
      ok: false,
      deferred: true,
      repo: repo.name,
      reason: listCall.error,
      continuation: cont.continuation?.id || null,
    };
  }

  const issues = listCall.result.map(normalizeGitHubIssue);
  const existingForRepo = loadConcepts(ctx).find(r => r.repo === repo.name);
  const existingNames = new Set((existingForRepo?.concepts || []).flatMap(c => c.names.map(normalizeConceptName)));
  const candidates = issues.filter(issue => !existingNames.has(normalizeConceptName(issue.title)));
  const alreadyCovered = issues.length - candidates.length;

  // First line of defense: the same dry-run/--apply convention used
  // elsewhere in cogentia.js (repos fetch/push, publish views, ...).
  // Free preview by default -- only the cheap `issue list` call above,
  // no per-issue fetch, no continuations. --apply is required to do the
  // real (costly) work.
  if (!apply) {
    return {
      ok: true,
      dry_run: true,
      repo: repo.name,
      state,
      label: label || null,
      scanned: issues.length,
      already_covered: alreadyCovered,
      would_propose: candidates.map(i => ({ issue: i.number, title: i.title })),
    };
  }

  // Second line of defense: --apply is an explicit "go", but the actual
  // scope is only known now (after the list call). Each candidate still
  // costs one more `gh issue view` call (network) and one continuation
  // (review-queue load) -- large scope discovered at apply-time gets a
  // confirmation continuation instead of silently doing the work, since
  // cancelling N continuations later is real cleanup cost.
  if (candidates.length > SCAN_ISSUES_CONFIRM_THRESHOLD && !confirmed) {
    const cont = emitContinuation(ctx, {
      kind: "confirmation",
      title: `Confirm large concepts scan-issues: ${candidates.length} candidates for ${repo.name}`,
      question: `Scanning ${repo.full_name} (state=${state}${label ? `, label=${label}` : ""}) found ${candidates.length} concept candidates out of ${issues.length} issues scanned. Proceeding will make ${candidates.length} additional gh calls and create up to ${candidates.length} concept-from-issue continuations. Confirm to proceed at full scope, or resubmit with a smaller --limit / a --label filter to reduce it.`,
      dedupe_key: `confirm-scan-issues:${repo.name}:${state}:${label}:${limit}`,
      subject: { repo: repo.name },
      context: {
        candidate_count: candidates.length,
        scanned: issues.length,
        state, label, limit,
        resume_with: `node scripts/cogentia.js concepts scan-issues ${repo.name} --state ${state}${label ? ` --label ${label}` : ""} --limit ${limit} --apply --yes`,
      },
      expected_response: {
        format: "json",
        required: ["decision"],
      },
    });
    return {
      ok: true,
      needs_confirmation: true,
      repo: repo.name,
      candidate_count: candidates.length,
      scanned: issues.length,
      continuation: cont.continuation?.id || null,
    };
  }

  const proposals = [];
  const deferredFetch = [];
  for (const issue of candidates) {
    const packetCall = ghJsonOrDefer([
      "issue", "view", String(issue.number),
      "--repo", repo.full_name,
      "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body,comments",
    ]);
    if (!packetCall.ok) {
      deferredFetch.push({ issue: issue.number, reason: packetCall.error });
      continue;
    }
    const packet = buildIssuePacket(repo, normalizeGitHubIssue(packetCall.result));
    const cont = emitContinuation(ctx, {
      kind: "concept-from-issue",
      title: `Concept candidate: #${issue.number} ${issue.title}`,
      question: `Review issue #${issue.number} ("${issue.title}") and its comments. Propose a research/concepts.md entry for ${repo.name} (name, names: explicitly attested alternative names including acronyms and translations, type, scope, status, short_definition, parents/children/related, reference_documents) or explicitly decline with a reason.`,
      dedupe_key: `concept-from-issue:${repo.name}:${issue.number}`,
      subject: { repo: repo.name, path: "research/concepts.md" },
      context: {
        issue: packet,
        status_vocabulary: ["Seed", "Working", "Defined", "Operational", "Canonical"],
        note: "Seed (\"intuition not yet stabilized\") is the default status for issue-sourced concepts unless the issue content clearly warrants more. Include this issue's URL in reference_documents for provenance, e.g. \"Source: issue #N\".",
      },
      expected_response: {
        format: "json",
        required: ["decision"],
      },
    });
    proposals.push({
      issue: issue.number,
      title: issue.title,
      continuation: cont.continuation?.id || null,
      created: cont.created,
    });
  }

  return {
    ok: true,
    repo: repo.name,
    state,
    label: label || null,
    scanned: issues.length,
    already_covered: alreadyCovered,
    proposals,
    deferred_fetch: deferredFetch,
  };
}

function buildIndexFileSkeleton(repo, now) {
  const repoName = repo.name;
  return [
    "---",
    `title: "Research Index — ${repoName}"`,
    'description: "A map of what is, what is in progress, and what could be."',
    "layout: default",
    "nav_order: 1",
    `last_modified_at: ${now}`,
    "document_role: index",
    "document_kind: research-index",
    // Inherit the repo's own visibility rather than hardcoding "public":
    // an init'd index.md/concepts.md must not be the one document in a
    // private repo that leaks past canSeeRepo (documentVisibility lets a
    // document's own frontmatter override its repo's default).
    `visibility: ${repoVisibility(repo)}`,
    "lifecycle_state: active",
    "classification_source: cogentia.js",
    "---",
    "",
    `# Research Index — ${repoName}`,
    "",
    "*A map of what is, what is in progress, and what could be.*",
    "",
    "## Published",
    "",
    "## In Progress",
    "",
  ].join("\n");
}

function buildConceptsFileSkeleton(repo, now) {
  const repoName = repo.name;
  return [
    "---",
    `title: "Concept Index — ${repoName}"`,
    'description: "Typed concept registry for humans and AI agents; structure only, not semantic authority."',
    "layout: default",
    "nav_order: 3",
    `last_modified_at: ${now}`,
    "document_role: index",
    "document_kind: concept-index",
    `visibility: ${repoVisibility(repo)}`,
    "lifecycle_state: active",
    "classification_source: cogentia.js",
    "---",
    "",
    `# Concept Index — ${repoName}`,
    "",
    "This file maps concepts used across the corpus.",
    "",
    "`cogentia.js` maintains structure, links, scopes, status and graphs. It does not infer semantic truth.",
    "",
    "Use the level-two heading as the primary name and an optional **Names:** bullet list for explicitly attested names, acronyms and translations. Do not list merely associated concepts or broad search keywords as names.",
    "",
    "## Status scale",
    "",
    "- **Seed** — intuition not yet stabilized.",
    "- **Working** — recurring and usable, but still evolving.",
    "- **Defined** — explicit definition exists.",
    "- **Operational** — connected to implementation, protocol, code, governance or legal use.",
    "- **Canonical** — should be treated as a reference concept unless revised.",
    "",
  ].join("\n");
}

function buildIndexSets(repo) {
  const full = path.join(repo.path, "research", INDEX_FILE);
  const empty = { all: new Set(), published: new Set() };
  if (!repoHas(repo,full)) return empty;
  const raw = repoText(repo,full);
  const all = resolveLinksInText(repo, full, raw, { includeAuto: true });
  const published = resolveLinksInText(repo, full, extractHeadingSection(raw, "Published"));
  return { all, published };
}

function resolveLinksInText(repo, fromFile, text, { includeAuto = false } = {}) {
  const refs = new Set();
  for (const link of extractMarkdownLinks(text, { includeAuto })) {
    const target = resolveLocalLink(repo, fromFile, link.url);
    if (target) refs.add(path.resolve(target));
  }
  return refs;
}

function extractMarkdownLinks(raw, { includeAuto = false } = {}) {
  const text = stripFencedCode(includeAuto ? raw : stripAutoSections(raw));
  const links = [];
  const re = /\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(text))) {
    const url = decodeURIComponent(m[1]).split("#")[0];
    if (!url || /^mailto:/i.test(url)) continue;
    if (!/\.md$/i.test(url) && !/\.md\?/i.test(url) && !/\/blob\/[^/]+\/.+\.md$/i.test(url)) continue;
    links.push({ url });
  }
  return links;
}

function resolveMarkdownLink(ctx, doc, url) {
  const github = parseGithubBlob(url);
  if (github) {
    const fullName = normalizeGitHubFullName(`${github.owner}/${github.repo}`);
    const repo = ctx.repos.find(r =>
      sameGitHubFullName(r.github_full_name, fullName)
      || (!r.github_full_name && r.name.toLowerCase() === github.repo.toLowerCase())
    );
    if (!repo || (repo.publishedFiles && github.branch!==repo.branch)) return null;
    const full = path.join(repo.path, github.path);
    return repoHas(repo,full) ? { repo: repo.name, full_path: path.resolve(full) } : null;
  }
  const repo = ctx.repos.find(r => r.name === doc.repo);
  if (!repo) return null;
  const full = resolveLocalLink(repo, doc.full_path, url);
  return full ? { repo: repo.name, full_path: path.resolve(full) } : null;
}

function resolveLocalLink(repo, fromFile, url) {
  if (/^[a-z]+:/i.test(url)) return null;
  const clean = url.split("#")[0];
  if (!clean) return null;
  const full = path.resolve(path.dirname(fromFile), clean);
  if (!isInside(repo.path, full) || !repoHas(repo,full)) return null;
  return full;
}

function parseGithubBlob(url) {
  const m = String(url).match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+\.md)$/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2], branch: m[3], path: m[4] };
}

function githubUrl(repo, relPath) {
  const branch = repo.branch || "main";
  const fullName = repo.github_full_name || repo.policy?.github || repo.policy?.github_repo || `JeanHuguesRobert/${repo.name}`;
  return `https://github.com/${fullName}/blob/${branch}/${relPath}`;
}

function verifyGit(ctx) {
  return ctx.repos.map(repo => {
    const status = git(repo.path, ["status", "--porcelain"], { ok: true }).split(/\r?\n/).filter(line => line.trim());
    let behind = 0;
    let ahead = 0;
    const counts = git(repo.path, ["rev-list", "--left-right", "--count", "@{upstream}...HEAD"], { ok: true }).trim().split(/\s+/);
    if (counts.length === 2) {
      behind = Number(counts[0]) || 0;
      ahead = Number(counts[1]) || 0;
    }
    const ignored = repo.policy.ignore_dirty || [];
    const dirty = status.filter(line => !ignored.some(pattern => globMatch(gitStatusPath(line), pattern)));
    return { repo: repo.name, branch: repo.branch, behind, ahead, dirty_count: dirty.length, dirty };
  });
}

function selectRepos(ctx, repoArg = "all") {
  const needle = String(repoArg || "all").toLowerCase();
  const repos = ctx.repos.filter(repo =>
    repoArg === "all"
    || repo.name.toLowerCase() === needle
    || String(repo.github_full_name || "").toLowerCase() === needle
  );
  if (!repos.length && repoArg !== "all") throw new Error(`Unknown repo: ${repoArg}`);
  return repos;
}

function repoGitStatus(repo) {
  const status = git(repo.path, ["status", "--porcelain"], { ok: true }).split(/\r?\n/).filter(line => line.trim());
  let behind = 0;
  let ahead = 0;
  const counts = git(repo.path, ["rev-list", "--left-right", "--count", "@{upstream}...HEAD"], { ok: true }).trim().split(/\s+/);
  if (counts.length === 2) {
    behind = Number(counts[0]) || 0;
    ahead = Number(counts[1]) || 0;
  }
  const ignored = repo.policy.ignore_dirty || [];
  const dirty = status.filter(line => !ignored.some(pattern => globMatch(gitStatusPath(line), pattern)));
  const remote = git(repo.path, ["remote", "get-url", "origin"], { ok: true }).trim();
  return {
    repo: repo.name,
    github: repo.github_full_name || "",
    owner: repo.owner || "",
    ownership: repo.ownership || "",
    path: repo.path,
    branch: repo.branch,
    remote,
    behind,
    ahead,
    dirty_count: dirty.length,
    dirty,
  };
}

function batchRepoStatus(ctx, repoArg = "all") {
  const repos = selectRepos(ctx, repoArg);
  const results = repos.map(repo => ({ ...repoGitStatus(repo), action: "status", ok: true, skipped: false }));
  return {
    ok: true,
    command: "status",
    repo: repoArg,
    dry_run: true,
    repos: results,
    summary: summarizeRepoBatch(results),
  };
}

function batchRepoFetch(ctx, repoArg = "all", options = {}) {
  const repos = selectRepos(ctx, repoArg);
  const dryRun = !options.apply;
  const results = repos.map(repo => {
    const before = repoGitStatus(repo);
    const args = dryRun ? ["fetch", "--dry-run"] : ["fetch"];
    const run = gitRun(repo.path, args);
    const after = dryRun ? before : repoGitStatus(repo);
    return {
      ...after,
      before,
      action: dryRun ? "fetch_dry_run" : "fetch",
      skipped: false,
      ok: run.ok,
      stdout: run.stdout.trim(),
      stderr: run.stderr.trim(),
      error: run.ok ? "" : run.error,
    };
  });
  return {
    ok: results.every(r => r.ok),
    command: "fetch",
    repo: repoArg,
    dry_run: dryRun,
    repos: results,
    summary: summarizeRepoBatch(results),
  };
}

function batchRepoSync(ctx, repoArg = "all", options = {}) {
  const repos = selectRepos(ctx, repoArg);
  const dryRun = !!options.dryRun;
  const ghAvailable = commandAvailable("gh");
  const results = repos.map(repo => syncDeclaredRepo(repo, {
    dryRun,
    includePrivate: !!options.includePrivate,
    ghAvailable,
  }));
  return {
    ok: results.every(r => r.ok || r.skipped),
    command: "sync",
    repo: repoArg,
    dry_run: dryRun,
    include_private: !!options.includePrivate,
    repos: results,
    summary: summarizeRepoBatch(results),
  };
}

function syncDeclaredRepo(repo, options = {}) {
  const base = repoBatchBase(repo);
  if (repoRequiresPrivateOption(repo) && !options.includePrivate) {
    return {
      ...base,
      action: "skip_private",
      skipped: true,
      ok: true,
      error: "private/confidential repository requires --include-private",
    };
  }
  if (!fs.existsSync(repo.path)) {
    return cloneMissingDeclaredRepo(repo, options, base);
  }
  if (!fs.existsSync(path.join(repo.path, ".git"))) {
    return {
      ...base,
      action: "path_not_git",
      skipped: false,
      ok: false,
      error: "path exists but does not contain .git",
    };
  }

  const before = repoGitStatus(repo);
  if (options.dryRun) {
    return {
      ...before,
      before,
      action: before.dirty_count ? "sync_dry_run_dirty" : "sync_dry_run",
      skipped: false,
      ok: true,
      stdout: "",
      stderr: "",
      error: "",
    };
  }

  const fetch = gitRun(repo.path, ["fetch", "--prune"]);
  if (!fetch.ok) {
    return {
      ...before,
      before,
      action: "fetch_failed",
      skipped: false,
      ok: false,
      stdout: fetch.stdout.trim(),
      stderr: fetch.stderr.trim(),
      error: fetch.error,
    };
  }

  if (before.dirty_count) {
    return {
      ...before,
      before,
      action: "fetched_dirty_skip_pull",
      skipped: true,
      ok: true,
      stdout: fetch.stdout.trim(),
      stderr: fetch.stderr.trim(),
      error: "dirty worktree; checkout and pull skipped",
    };
  }

  const currentBranch = git(repo.path, ["rev-parse", "--abbrev-ref", "HEAD"], { ok: true }).trim();
  let checkout = { ok: true, stdout: "", stderr: "", error: "" };
  if (repo.branch && currentBranch && currentBranch !== repo.branch) {
    checkout = gitRun(repo.path, ["checkout", repo.branch]);
    if (!checkout.ok) {
      return {
        ...before,
        before,
        action: "checkout_failed",
        skipped: false,
        ok: false,
        stdout: [fetch.stdout, checkout.stdout].filter(Boolean).join("\n").trim(),
        stderr: [fetch.stderr, checkout.stderr].filter(Boolean).join("\n").trim(),
        error: checkout.error,
      };
    }
  }

  const pull = gitRun(repo.path, ["pull", "--ff-only"]);
  const after = repoGitStatus(repo);
  return {
    ...after,
    before,
    action: pull.ok ? "synced" : "pull_ff_only_failed",
    skipped: false,
    ok: pull.ok,
    stdout: [fetch.stdout, checkout.stdout, pull.stdout].filter(Boolean).join("\n").trim(),
    stderr: [fetch.stderr, checkout.stderr, pull.stderr].filter(Boolean).join("\n").trim(),
    error: pull.ok ? "" : pull.error,
  };
}

function cloneMissingDeclaredRepo(repo, options = {}, base = repoBatchBase(repo)) {
  const fullName = repo.github_full_name || `JeanHuguesRobert/${repo.name}`;
  const url = `https://github.com/${fullName}.git`;
  const cloneTool = options.ghAvailable ? "gh" : "git";
  if (!fullName || !fullName.includes("/")) {
    return { ...base, action: "missing_clone_source", skipped: false, ok: false, error: "missing GitHub owner/repository" };
  }
  if (options.dryRun) {
    return {
      ...base,
      action: "clone_dry_run",
      skipped: false,
      ok: true,
      clone_tool: cloneTool,
      url,
    };
  }
  ensureDir(path.dirname(repo.path));
  const run = options.ghAvailable
    ? runProcess("gh", ["repo", "clone", fullName, repo.path], path.dirname(repo.path))
    : gitRun(path.dirname(repo.path), ["clone", url, repo.path]);
  if (!run.ok) {
    return {
      ...base,
      action: "clone_failed",
      skipped: false,
      ok: false,
      clone_tool: cloneTool,
      url,
      stdout: run.stdout.trim(),
      stderr: run.stderr.trim(),
      error: run.error,
    };
  }
  let checkout = { ok: true, stdout: "", stderr: "", error: "" };
  if (repo.branch) checkout = gitRun(repo.path, ["checkout", repo.branch]);
  const after = fs.existsSync(path.join(repo.path, ".git")) ? repoGitStatus(repo) : base;
  return {
    ...after,
    action: checkout.ok ? "cloned" : "cloned_checkout_failed",
    skipped: false,
    ok: checkout.ok,
    clone_tool: cloneTool,
    url,
    stdout: [run.stdout, checkout.stdout].filter(Boolean).join("\n").trim(),
    stderr: [run.stderr, checkout.stderr].filter(Boolean).join("\n").trim(),
    error: checkout.ok ? "" : checkout.error,
  };
}

function repoBatchBase(repo) {
  return {
    repo: repo.name,
    github: repo.github_full_name || "",
    owner: repo.owner || "",
    ownership: repo.ownership || "",
    path: repo.path,
    branch: repo.branch || "main",
    visibility: repoVisibility(repo),
    public_presence: repoPublicPresence(repo),
    remote: "",
    behind: 0,
    ahead: 0,
    dirty_count: 0,
    dirty: [],
    stdout: "",
    stderr: "",
    error: "",
  };
}

function repoRequiresPrivateOption(repo) {
  return ["private", "confidential", "secret"].includes(repoVisibility(repo));
}

function batchRepoPush(ctx, repoArg = "all", options = {}) {
  const repos = selectRepos(ctx, repoArg);
  const dryRun = !options.apply;
  const autoRebase = !!options.autoRebase;
  const results = repos.map(repo => {
    // Refresh remote-tracking refs first: behind/ahead must reflect the
    // current remote, not whatever was cached at some earlier, unrelated
    // fetch — a concurrent push from elsewhere between that fetch and now
    // would otherwise go undetected until git itself rejects the push.
    gitRun(repo.path, ["fetch"]);
    let before = repoGitStatus(repo);
    const base = {
      ...before,
      before,
      ok: true,
      stdout: "",
      stderr: "",
      error: "",
    };
    if (before.dirty_count && !options.allowDirty) {
      return { ...base, action: "skip_dirty", skipped: true, ok: false, error: "dirty worktree; pass --allow-dirty to attempt push anyway" };
    }
    if (before.behind) {
      if (!autoRebase) {
        return { ...base, action: "skip_behind", skipped: true, ok: false, error: "behind upstream; fetch/rebase before pushing, or pass --rebase" };
      }
      if (before.dirty_count) {
        return { ...base, action: "skip_behind_dirty", skipped: true, ok: false, error: "behind upstream and worktree is dirty; --rebase refuses to rebase a dirty tree" };
      }
      if (dryRun) {
        // Whether there'd be anything left to push is only knowable after the
        // rebase actually happens (ahead could legitimately drop to 0 if the
        // remote already has these commits under different hashes), so dry
        // run reports the rebase step honestly rather than promising a push.
        return { ...base, action: "would_rebase", skipped: false, ok: true, stdout: `would rebase onto upstream (${before.behind} commit(s) behind); whether a push follows depends on the rebase result` };
      }
      const rebase = gitRun(repo.path, ["rebase", "@{upstream}"]);
      if (!rebase.ok) {
        gitRun(repo.path, ["rebase", "--abort"]);
        return { ...base, action: "skip_rebase_conflict", skipped: true, ok: false, error: `rebase failed, aborted cleanly: ${rebase.error}` };
      }
      before = repoGitStatus(repo);
    }
    if (!before.ahead) {
      return { ...base, before, action: "skip_no_ahead", skipped: true };
    }
    const args = dryRun ? ["push", "--dry-run"] : ["push"];
    const run = gitRun(repo.path, args);
    const after = dryRun ? before : repoGitStatus(repo);
    return {
      ...after,
      before,
      action: dryRun ? "push_dry_run" : (autoRebase ? "rebase_then_push" : "push"),
      skipped: false,
      ok: run.ok,
      stdout: run.stdout.trim(),
      stderr: run.stderr.trim(),
      error: run.ok ? "" : run.error,
    };
  });
  return {
    ok: results.every(r => r.ok || r.action === "skip_no_ahead"),
    command: "push",
    repo: repoArg,
    dry_run: dryRun,
    auto_rebase: autoRebase,
    repos: results,
    summary: summarizeRepoBatch(results),
  };
}

function importGithubOwner(ctx, owner, options = {}) {
  const root = path.resolve(options.root || path.dirname(ctx.registryRoot || path.dirname(ctx.configPath)));
  const limit = Number.isFinite(options.limit) && options.limit > 0 ? Math.floor(options.limit) : 200;
  const repos = ghJson([
    "repo",
    "list",
    owner,
    "--limit",
    String(limit),
    "--json",
    "name,nameWithOwner,visibility,isPrivate,defaultBranchRef,url,description,updatedAt",
  ]);
  const visible = Array.isArray(repos) ? repos : [];
  const filtered = visible.filter(repo => githubOwnerRepoSelected(repo, options));
  const now = new Date().toISOString();
  const plan = appendRegisteredMissingImportPlans(
    ctx,
    owner,
    filtered.map(repo => planGithubOwnerRepo(ctx, repo, root, options, now)),
    options,
    now
  );
  const applied = [];
  if (options.apply) {
    for (const item of plan) {
      const appliedItem = applyGithubOwnerImportItem(ctx, item, options);
      applied.push(appliedItem);
    }
    const additions = applied.filter(item => item.registry_entry).map(item => item.registry_entry);
    if (additions.length) {
      const raw = {
        ...ctx.config,
        repos: [...(ctx.config.repos || []), ...additions],
        updated: now,
      };
      fs.writeFileSync(ctx.configPath, `${JSON.stringify(raw, null, 2)}\n`, "utf8");
    }
  }
  const actions = options.apply ? applied : plan;
  return {
    ok: actions.every(item => item.ok || item.skipped),
    command: "import-owner",
    owner,
    root,
    discovered: visible.length,
    dry_run: !options.apply,
    clone_missing: !!options.cloneMissing,
    include_private: !!options.includePrivate,
    owner_kind: options.ownerKind || "unknown",
    relation: options.relation || "unknown",
    mandate: options.mandate || "",
    repositories: actions.map(stripRegistryEntry),
    summary: summarizeRepoImport(actions),
  };
}

function githubOwnerRepoSelected(repo, options = {}) {
  const name = String(repo.name || "").toLowerCase();
  const fullName = normalizeGitHubFullName(repo.nameWithOwner || "").toLowerCase();
  const only = new Set((options.only || []).map(x => x.toLowerCase()));
  const exclude = new Set((options.exclude || []).map(x => x.toLowerCase()));
  if (only.size && !only.has(name) && !only.has(fullName)) return false;
  if (exclude.has(name) || exclude.has(fullName)) return false;
  return true;
}

function planGithubOwnerRepo(ctx, repo, root, options, now) {
  const fullName = normalizeGitHubFullName(repo.nameWithOwner || "");
  const name = repo.name || (fullName ? fullName.split("/")[1] : "");
  const branch = repo.defaultBranchRef?.name || "main";
  const localPath = path.join(root, name);
  const registered = ctx.repos.find(r => sameGitHubFullName(r.github_full_name, fullName));
  const existingAtPath = fs.existsSync(localPath);
  const localRemote = existingAtPath ? githubFullNameFromRemote({ path: localPath }) : "";
  const privateRepo = !!repo.isPrivate || String(repo.visibility || "").toUpperCase() === "PRIVATE";
  const visibility = privateRepo ? "private" : "public";
  const entry = makeRegistryEntry({
    name,
    localPath,
    branch,
    fullName,
    ownerKind: options.ownerKind,
    relation: options.relation,
    mandate: options.mandate,
    visibility,
    traceLevel: options.traceLevel,
    now,
  });
  const base = {
    ok: true,
    skipped: false,
    repo: name,
    github: fullName,
    url: repo.url || `https://github.com/${fullName}`,
    path: localPath,
    branch,
    visibility,
    is_private: privateRepo,
    owner_kind: options.ownerKind || "unknown",
    relation: options.relation || "unknown",
    mandate: options.mandate || "",
    registered: !!registered,
    local_exists: existingAtPath,
    local_remote: localRemote,
    registry_entry: entry,
    error: "",
  };
  if (!fullName || !name) return { ...base, ok: false, action: "invalid_github_repo", error: "missing repository nameWithOwner" };
  if (privateRepo && !options.includePrivate) {
    return { ...base, skipped: true, action: "skip_private", registry_entry: null, error: "private repository requires --include-private" };
  }
  if (registered) {
    const registeredMissing = !fs.existsSync(registered.path);
    if (registeredMissing) {
      return registeredMissingImportPlan(registered, options, now, {
        repo: name,
        github: fullName,
        url: repo.url || `https://github.com/${fullName}`,
        branch,
        visibility,
        is_private: privateRepo,
        actionWhenCloneMissing: "clone_registered_missing",
        actionWhenNotCloneMissing: "registered_missing_local_clone",
      });
    }
    return { ...base, skipped: true, action: "already_registered", path: registered.path, registry_entry: null };
  }
  if (existingAtPath && sameGitHubFullName(localRemote, fullName)) {
    return { ...base, action: "register_existing_clone" };
  }
  if (existingAtPath) {
    return {
      ...base,
      ok: false,
      skipped: true,
      action: "path_conflict",
      registry_entry: null,
      error: localRemote ? `path belongs to ${localRemote}` : "path exists but is not a GitHub clone",
    };
  }
  if (options.cloneMissing) return { ...base, action: "clone_and_register" };
  return { ...base, skipped: true, action: "missing_local_clone", registry_entry: null, error: "pass --clone-missing to clone and register" };
}

function applyGithubOwnerImportItem(ctx, item, options = {}) {
  if (item.skipped) return item;
  if (item.action === "clone_and_register" || item.action === "clone_registered_missing") {
    const repo = repoFromImportItem(item);
    const cloned = cloneMissingDeclaredRepo(repo, {
      dryRun: false,
      includePrivate: true,
      ghAvailable: commandAvailable("gh"),
    });
    const action = item.action === "clone_and_register" ? "cloned_and_registered" : "cloned_registered_missing";
    return {
      ...item,
      action: cloned.ok ? action : "clone_failed",
      ok: cloned.ok,
      skipped: false,
      registry_entry: cloned.ok ? item.registry_entry : null,
      clone_tool: cloned.clone_tool,
      stdout: cloned.stdout || "",
      stderr: cloned.stderr || "",
      error: cloned.error || "",
    };
  }
  if (!item.registry_entry) return item;
  return item;
}

function appendRegisteredMissingImportPlans(ctx, owner, plan, options, now) {
  const planned = new Set(plan.map(item => normalizeGitHubFullName(item.github).toLowerCase()).filter(Boolean));
  const ownerLower = String(owner || "").toLowerCase();
  const additions = ctx.repos
    .filter(repo => {
      const fullName = normalizeGitHubFullName(repo.github_full_name || `JeanHuguesRobert/${repo.name}`);
      const repoOwner = (repo.owner || (fullName ? fullName.split("/")[0] : "")).toLowerCase();
      return repoOwner === ownerLower
        && !fs.existsSync(repo.path)
        && !planned.has(fullName.toLowerCase())
        && githubOwnerRepoSelected({ name: repo.name, nameWithOwner: fullName }, options);
    })
    .map(repo => registeredMissingImportPlan(repo, options, now));
  return [...plan, ...additions];
}

function registeredMissingImportPlan(repo, options = {}, now = new Date().toISOString(), overrides = {}) {
  const fullName = normalizeGitHubFullName(overrides.github || repo.github_full_name || `JeanHuguesRobert/${repo.name}`);
  const visibility = overrides.visibility || repoVisibility(repo);
  const privateRepo = overrides.is_private != null ? !!overrides.is_private : repoRequiresPrivateOption(repo);
  const actionWhenCloneMissing = overrides.actionWhenCloneMissing || "clone_registered_missing";
  const actionWhenNotCloneMissing = overrides.actionWhenNotCloneMissing || "registered_missing_local_clone";
  const base = {
    ok: true,
    skipped: false,
    repo: overrides.repo || repo.name,
    github: fullName,
    url: overrides.url || `https://github.com/${fullName}`,
    path: repo.path,
    branch: overrides.branch || repo.branch || "main",
    visibility,
    is_private: privateRepo,
    owner_kind: repo.owner_kind || options.ownerKind || "unknown",
    relation: repo.ownership || options.relation || "unknown",
    mandate: repo.mandate || options.mandate || "",
    registered: true,
    local_exists: false,
    local_remote: "",
    registry_entry: null,
    error: "",
    added: now,
  };
  if (privateRepo && !options.includePrivate) {
    return { ...base, skipped: true, action: "skip_private", error: "private repository requires --include-private" };
  }
  if (options.cloneMissing) return { ...base, action: actionWhenCloneMissing };
  return { ...base, skipped: true, action: actionWhenNotCloneMissing, error: "pass --clone-missing to clone declared missing repository" };
}

function repoFromImportItem(item) {
  return {
    name: item.repo,
    path: item.path,
    branch: item.branch || "main",
    github_full_name: normalizeGitHubFullName(item.github),
    owner: item.github ? item.github.split("/")[0] : "",
    owner_kind: item.owner_kind || "unknown",
    ownership: item.relation || "unknown",
    mandate: item.mandate || "",
    policy: {
      visibility: item.visibility || "public",
      public_presence: item.visibility === "public" ? "full" : "hidden",
    },
  };
}

function makeRegistryEntry(data) {
  const entry = {
    name: data.name,
    path: data.localPath,
    branch: data.branch || "main",
    github: data.fullName,
    owner: data.fullName ? data.fullName.split("/")[0] : "",
    owner_kind: data.ownerKind || "unknown",
    ownership: data.relation || "unknown",
    visibility: data.visibility || "public",
    public_presence: data.visibility === "public" ? "full" : "stub",
    trace_level: data.traceLevel || "standard",
    added: data.now,
  };
  if (data.mandate) entry.mandate = data.mandate;
  return entry;
}

function stripRegistryEntry(item) {
  const { registry_entry, ...rest } = item;
  return {
    ...rest,
    would_register: !!registry_entry,
  };
}

function summarizeRepoImport(items) {
  return {
    repos: items.length,
    ok: items.filter(item => item.ok).length,
    skipped: items.filter(item => item.skipped).length,
    failed: items.filter(item => !item.ok && !item.skipped).length,
    would_register: items.filter(item => item.registry_entry).length,
    actions: countBy(items, item => item.action || "unknown"),
  };
}

function summarizeRepoBatch(results) {
  return {
    repos: results.length,
    ok: results.filter(r => r.ok).length,
    skipped: results.filter(r => r.skipped).length,
    failed: results.filter(r => !r.ok && !r.skipped).length,
    dirty: results.filter(r => r.dirty_count).length,
    ahead: results.filter(r => r.ahead).length,
    behind: results.filter(r => r.behind).length,
    actions: countBy(results, r => r.action || "status"),
  };
}

function classifyGitWorktree(ctx, repoArg = "all") {
  const repos = selectRepos(ctx, repoArg);
  const results = repos.map(classifyRepoWorktree);
  return {
    ok: true,
    repo: repoArg,
    repos: results,
    summary: countBy(results.flatMap(r => r.entries), entry => entry.classification),
  };
}

function classifyRepoWorktree(repo) {
  const status = git(repo.path, ["status", "--porcelain"], { ok: true }).split(/\r?\n/).filter(line => line.trim());
  const ignored = repo.policy.ignore_dirty || [];
  const dirty = status.filter(line => !ignored.some(pattern => globMatch(gitStatusPath(line), pattern)));
  const entries = dirty.map(line => classifyGitStatusLine(repo, line));
  return {
    repo: repo.name,
    branch: repo.branch,
    count: entries.length,
    summary: countBy(entries, entry => entry.classification),
    entries,
  };
}

function classifyGitStatusLine(repo, line) {
  const xy = String(line).slice(0, 2);
  const clean = gitStatusPath(line);
  const full = path.join(repo.path, clean);
  const classification = classifyDirtyPath(repo, clean, xy, full);
  return {
    path: clean,
    xy,
    classification,
    exists: fs.existsSync(full),
  };
}

function classifyDirtyPath(repo, relPath, xy, full) {
  if (xy === "??") return "untracked";
  if (xy.includes("R") || String(relPath).includes(" -> ")) return "renamed";
  if (xy.includes("D")) return "deleted";
  if (xy.includes("A")) return "added";
  const head = gitHeadFile(repo.path, relPath);
  if (head == null) return fs.existsSync(full) ? "modified" : "missing";
  if (!fs.existsSync(full)) return "deleted";
  const working = readTextFile(full);
  if (working == null || head == null) return "modified";
  if (normalizeEol(head) === normalizeEol(working) && head !== working) return "line_endings_only";
  return "modified";
}

function planGitNoise(ctx, repoArg = "all") {
  const classified = classifyGitWorktree(ctx, repoArg);
  const repos = classified.repos.map(repo => ({
    ...repo,
    entries: repo.entries.map(entry => ({
      ...entry,
      noise: classifyNoiseAction(repo.repo, entry),
    })),
  }));
  const actions = countBy(repos.flatMap(r => r.entries), entry => entry.noise.action);
  return {
    ok: true,
    repo: repoArg,
    summary: classified.summary,
    actions,
    repos,
  };
}

function classifyNoiseAction(repoName, entry) {
  const p = entry.path.replace(/\\/g, "/");
  const base = path.basename(p).toLowerCase();
  if (isGeneratedPath(repoName, p)) {
    return {
      action: "commit_generated",
      confidence: "high",
      reason: "generated corpus/navigation file",
    };
  }
  if (entry.classification === "line_endings_only") {
    return {
      action: "review_line_endings",
      confidence: "medium",
      reason: "content matches HEAD after EOL normalization",
    };
  }
  if (entry.xy === "??" && isScratchPath(p)) {
    return {
      action: "ignore_candidate",
      confidence: "high",
      reason: "untracked local scratch artefact pattern",
    };
  }
  if (entry.classification === "modified" && isGeneratedLogPath(p)) {
    return {
      action: "skip_worktree_candidate",
      confidence: "medium",
      reason: "tracked generated log or runtime artefact",
    };
  }
  if (entry.xy === "??") {
    return {
      action: "review_untracked",
      confidence: "low",
      reason: "untracked file not recognized as scratch",
    };
  }
  return {
    action: "review_manually",
    confidence: "low",
    reason: "substantive or unknown worktree change",
  };
}

function isScratchPath(relPath) {
  const p = relPath.replace(/\\/g, "/").toLowerCase();
  const base = path.basename(p);
  return p.startsWith(".cogentia/")
    || p.includes("/tmp_")
    || p.includes("/test_swap.")
    || p.includes("/minimal-hierarchy.nox.bak")
    || base.endsWith(".bak")
    || base.endsWith(".tmp")
    || base.endsWith(".diff")
    || base.endsWith(".baseline")
    || base.endsWith(".log")
    || base.startsWith("tmp-")
    || base.startsWith("test_");
}

function isGeneratedLogPath(relPath) {
  const p = relPath.replace(/\\/g, "/").toLowerCase();
  return p.endsWith("audit_logs.jsonl")
    || p.endsWith(".log")
    || p.includes("/logs/")
    || p.includes("/.logs/");
}

function isGeneratedPath(repoName, relPath) {
  const p = relPath.replace(/\\/g, "/");
  if (p === `research/${CORPUS_STATUS_FILE}`) return true;
  if (repoName === "JeanHuguesRobert" && p === `research/${DOCUMENTS_FILE}`) return true;
  return false;
}

// First source-pinned publication increment; ordinary convergence still works
// over local work in progress. Never infer publication authority from a receipt.
// A published structural projection uses exactly the admitted branch
// snapshot, not an approximation assembled from dirty worktrees.
function publishedStructuralContext(ctx) {
  const snapshot=openPublishedProjection(ctx);
  const pins=new Map(snapshot.pins.map(p=>[p.name,p]));
  const repos=ctx.repos.filter(r=>pins.has(r.name)||(repoVisibility(r)!=="public"&&repoPublicPresence(r)==="stub")).map(r=>{
    const pin=pins.get(r.name);
    return {...r,github_full_name:pin?.origin||r.github_full_name,
      publishedRevision:pin?.revision,
      publishedFiles:pin?snapshot.reader.textSnapshot(r.name,pin.revision):new Map()};
  });
  return {ctx:{...ctx,repos,publishedSnapshot:true,allRegistryRepos:ctx.repos},snapshot};
}
const STRUCTURAL_BLOCKS=["registered_repos","graph","concepts","concept_graph","published","possibilities"];
function statusEditorialBytes(text){
  let t=text;
  for(const name of STRUCTURAL_BLOCKS){
    const re=new RegExp("^<!-- BEGIN_AUTO: "+name+" -->[ \\t]*\\r?\\n[\\s\\S]*?^<!-- END_AUTO: "+name+" -->[ \\t]*(?=\\r?$)","gm");
    const matches=[...t.matchAll(re)];
    // Historical templates omit concept_graph. Preserve that absence;
    // unmatched/duplicate markers are still rejected.
    if(!matches.length&&name==="concept_graph"&&!t.includes("BEGIN_AUTO: "+name)&&!t.includes("END_AUTO: "+name))continue;
    if(matches.length!==1)return null;
    t=t.replace(re,"<!-- GENERATED: "+name+" -->");
  }
  return t.replace(/^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/,(_,a,y,b)=>a+y.replace(/^(last_modified_at|last_stamped_at):[^\r\n]*$/gm,"$1: @stamp")+b);
}
function generatedCatalogueShape(text){
  const nonTable=text.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith("|"));
  const expected=["---",'title: "Documents - All Tracked Repos"',"@stamp","---","# Documents - All Tracked Repos","@generator","## Summary","## Per Repository","## Recent Activity","## Source Documents","## Trail Documents","## Index Gaps"];
  const normalized=nonTable.filter(l=>!["No trail documents.","No unindexed documents."].includes(l)).map(l=>/^last_modified_at: \d{4}-\d{2}-\d{2}$/.test(l)?"@stamp":l.startsWith("_"+GENERATED_NOTE+" Registry: ")&&l.endsWith("View: "+String.fromCharCode(96)+"public"+String.fromCharCode(96)+"._")?"@generator":l);
  return JSON.stringify(normalized)===JSON.stringify(expected)&&text.split(/\r?\n/).filter(l=>l.startsWith("|")).every(l=>l.endsWith("|"));
}
function renderStableDocuments(inventory,ctx,before){
  const next=renderDocuments(inventory,ctx,PUBLIC_VIEW);
  const withoutStamp=t=>t.replace(/^last_modified_at:[^\r\n]*$/m,"last_modified_at: @stamp");
  return withoutStamp(next)===withoutStamp(before)?before:next;
}
function planPublishedStructure(original,scope) {
  const {ctx,snapshot}=publishedStructuralContext(original);
  const inventory=buildInventory(ctx);
  const targets=[],candidates=new Map();
  const evidence=snapshot.pins.map(p=>({repo:p.name,revision:p.revision}));
  for(const pin of snapshot.pins){
    if(scope&&scope!==pin.name)continue;
    const repo=ctx.repos.find(r=>r.name===pin.name);
    for(const file of ["research/corpus-status.md",...(pin.name==="JeanHuguesRobert"?["research/documents.md"]:[])]){
      const base=snapshot.reader.read(repo.name,file,pin.revision);
      if(!base?.bytes)continue; // do not create new publication surfaces
      const before=base.bytes.toString("utf8"),full=path.join(repo.path,file);
      const row={repo:repo.name,path:file,revision:pin.revision};
      if(!fs.existsSync(full)||!fs.lstatSync(full).isFile()||fs.realpathSync(full)!==path.resolve(fs.realpathSync(repo.path),file)){
        targets.push({...row,status:"deferred",reason:"not_regular_worktree_file"});continue;
      }
      const work=fs.readFileSync(full,"utf8");
      const statusFile=file.endsWith("/corpus-status.md");
      const candidate=statusFile?renderCorpusStatus(repo,ctx,inventory,before,PUBLIC_VIEW):renderStableDocuments(inventory,ctx,before);
      const editorial=statusFile?statusEditorialBytes(before):null;
      // Preserve exact authored bytes in the published file. For catalogues
      // require the existing generator marker and complete known sections.
      const structurallySafe=statusFile?editorial!==null&&editorial===statusEditorialBytes(candidate):generatedCatalogueShape(before)&&generatedCatalogueShape(candidate);
      if(!structurallySafe){targets.push({...row,status:"deferred",reason:"generated_boundary_unproven"});continue;}
      // For a dirty catalogue, a recognized format alone is not evidence that
      // its rows have no independent local substance. Leave it untouched.
      const cleanable=statusFile?editorial===statusEditorialBytes(work):work===before;
      const item={...row,status:candidate===before?"unchanged":"ready",base_blob:base.blob,base_sha256:sha256(before),
        worktree_sha256:sha256(work),candidate_sha256:sha256(candidate),cleanable,local_diff:work!==before,
        evidence:[]};
      targets.push(item);
      if(item.status==="ready")candidates.set(pin.name+"\0"+file,{...item,candidate,evidence});
    }
  }
  snapshot.verify();
  const plan={schema:"cogentia.published-structure-plan/v1",read_only:true,receipt_id:"published-structure:"+snapshot.registryRevision,
    scope:scope||"all",pins:snapshot.pins,documents:visibleDocs(inventory,PUBLIC_VIEW).length,files:targets,
    summary:{candidates:targets.length,ready:targets.filter(x=>x.status==="ready").length,deferred:targets.filter(x=>x.status==="deferred").length,unchanged:targets.filter(x=>x.status==="unchanged").length,cleanable:targets.filter(x=>x.cleanable&&x.local_diff).length}};
  plan.plan_sha256=sha256(JSON.stringify(plan));
  return {plan,candidates};
}

function planPublishedBacklinkRefresh(original,scope) {
  const {ctx,snapshot}=publishedStructuralContext(original),inventory=buildInventory(ctx);
  const pinByName=new Map(snapshot.pins.map(p=>[p.name,p]));
  const options={scope:scope?"repo:"+scope:"configured"};
  const byTarget=new Map(),docs=docsByFullPath(inventory);
  for(const e of inventory.edges){
    const from=docs.get(path.resolve(e.from)),to=docs.get(path.resolve(e.to));
    if(!from||!to||!canSeeDoc(from,PUBLIC_VIEW,{includeIgnored:true})||!canSeeDoc(to,PUBLIC_VIEW,{includeIgnored:true}))continue;
    if(!byTarget.has(to.full_path))byTarget.set(to.full_path,[]);
    byTarget.get(to.full_path).push(from);
  }
  const files=[],candidates=new Map(),evidence=snapshot.pins.map(p=>({repo:p.name,revision:p.revision}));
  for(const target of inventory.documents){
    const pin=pinByName.get(target.repo),repo=ctx.repos.find(r=>r.name===target.repo);
    if(!pin||!repo||!repoSelected(repo,options)||!pathAllowedByScope(repo,target.rel,options)||!canSeeDoc(target,PUBLIC_VIEW,{includeIgnored:true}))continue;
    const before=repoText(repo,target.full_path);
    if(!before.includes("<!-- BEGIN_AUTO: backlinks -->"))continue;
    const row={repo:repo.name,path:target.rel,revision:pin.revision};
    try {
      if(!fs.existsSync(target.full_path)||!fs.lstatSync(target.full_path).isFile()||
         fs.realpathSync(target.full_path)!==path.resolve(fs.realpathSync(repo.path),target.rel)){
        files.push({...row,status:"deferred",reason:"not_regular_worktree_file"});continue;
      }
      const work=fs.readFileSync(target.full_path,"utf8");
      const planned=planBacklinkRefresh(before,work,renderBacklinkBlock(repo,target,byTarget.get(target.full_path)||[],PUBLIC_VIEW));
      const {candidate,...safe}=planned;
      if(safe.status==="unchanged")continue;
      if(safe.status!=="ready"){files.push({...row,...safe});continue;}
      const base=snapshot.reader.read(repo.name,target.rel,pin.revision);
      if(!base?.bytes||base.bytes.toString("utf8")!==before)throw Error("published_target_changed");
      const item={...row,...safe,base_blob:base.blob};
      files.push(item);candidates.set(repo.name+"\0"+target.rel,{...item,candidate,evidence});
    }catch{files.push({...row,status:"deferred",reason:"source_or_target_unavailable"});}
  }
  snapshot.verify();
  const plan={schema:"cogentia.published-backlink-plan/v1",mode:"published_graph",read_only:true,
    receipt_id:"published-backlinks:"+snapshot.registryRevision,scope:scope||"configured",pins:snapshot.pins,
    documents:visibleDocs(inventory,PUBLIC_VIEW).length,files,
    summary:{candidates:files.length,ready:files.filter(x=>x.status==="ready").length,deferred:files.filter(x=>x.status==="deferred").length,unchanged:0}};
  plan.plan_sha256=sha256(JSON.stringify(plan));
  return {plan,candidates};
}

function planPublishedBacklinkCommits(ctx, receiptName, scope) {
  if (!receiptName) throw Error("convergence_receipt_required");
  const receipt = JSON.parse(fs.readFileSync(receiptName, "utf8"));
  if (receipt.schema !== "cogentia.convergence-receipt/v1" || !Array.isArray(receipt.applied)) throw Error("invalid_convergence_receipt");
  const attestation = process.env.CORPUS_PUBLIC_ORIGINS_FILE || "/var/lib/cogentia/state/public-corpus/origins.json";
  const reader = createPublicResourceReader({root:ctx.registryRoot,registryPath:ctx.configPath,admittedOrigins:()=>readPublicOriginAttestation(JSON.parse(fs.readFileSync(attestation,"utf8")))});
  const admitted = new Map(reader.listRepos().map(r=>[r.name,r]));
  const sourceCache = new Map();
  function source(repo,file) {
    const key=repo+"\\0"+file;
    if(!sourceCache.has(key)) {
      const pin=admitted.get(repo);
      const r=pin&&reader.read(repo,file,pin.revision);
      sourceCache.set(key,r?.bytes ? {...r,text:r.bytes.toString("utf8")} : null);
    }
    return sourceCache.get(key);
  }
  function resolveLink(owner,from,href) {
    const github=parseGithubBlob(href);
    if(github){
      const remote=[...admitted.values()].find(r=>r.origin.toLowerCase()===(github.owner+"/"+github.repo).toLowerCase());
      return remote&&remote.branch===github.branch?{repo:remote.name,file:github.path}:null;
    }
    if(/^[a-z]+:|^[/\\\\]/i.test(href))return null;
    const file=path.posix.normalize(path.posix.join(path.posix.dirname(from),href));
    return file.startsWith("../")||file===".."||file.startsWith("/")?null:{repo:owner,file};
  }
  const files=[],candidates=new Map();
  const seen=new Set();
  for(const w of receipt.applied){
    if(w.type!=="backlinks"||(scope&&w.repo!==scope))continue;
    const key=w.repo+"\\0"+w.path;
    if(seen.has(key))continue;seen.add(key);
    const target=admitted.get(w.repo),repo=ctx.repos.find(r=>r.name===w.repo);
    if(!target||!repo){files.push({status:"deferred",reason:"target_not_public"});continue;}
    const row={repo:w.repo,path:w.path,revision:target.revision};
    try{
      const base=source(w.repo,w.path);
      if(!base){files.push({...row,status:"deferred",reason:"target_not_admitted"});continue;}
      const full=path.resolve(repo.path,w.path);
      if(!isInside(repo.path,full)||!fs.lstatSync(full).isFile()||fs.realpathSync(full)!==path.resolve(fs.realpathSync(repo.path),w.path)){files.push({...row,status:"deferred",reason:"not_regular_worktree_file"});continue;}
      const working=fs.readFileSync(full,"utf8");
      const planned=planBacklinkAddition(base.text,working,({title,href})=>{
        const link=resolveLink(w.repo,w.path,href);
        if(!link)return null;
        const s=source(link.repo,link.file);
        if(!s)return null;
        const fm=parseFrontmatter(s.text).data;
        if(title!==extractTitle(s.text,link.file,fm))return null;
        if(isGeneratedNavigationDoc({rel:link.file,frontmatter:fm}))return null;
        const inv=extractMarkdownLinks(s.text).some(l=>{
          const r=resolveLink(link.repo,link.file,l.url);
          return r?.repo===w.repo&&r.file===w.path;
        });
        if(!inv)return null;
        return {repo:link.repo,path:link.file,revision:s.revision,blob:s.blob};
      });
      const {candidate,...safe}=planned;
      const item={...row,...safe,base_blob:base.blob};
      files.push(item);
      if(item.status==="ready")candidates.set(key,{...item,candidate});
    }catch{files.push({...row,status:"deferred",reason:"source_or_target_unavailable"});}
  }
  const plan={schema:"cogentia.published-backlink-plan/v1",read_only:true,receipt_id:receipt.id,scope:scope||"all",files,
    summary:{candidates:files.length,ready:files.filter(x=>x.status==="ready").length,deferred:files.filter(x=>x.status==="deferred").length,unchanged:files.filter(x=>x.status==="unchanged").length}};
  plan.plan_sha256=sha256(JSON.stringify(plan));
  return {plan,candidates};
}

async function applyPublishedBacklinkCommits(ctx,plan,candidates,message){
  // Provider verification is outside the public HTTP request path. Check
  // all source pins, not merely the target checkout, before any Git effect.
  const ready=[...candidates.values()];
  const groups=new Map();
  const pins=new Map();
  for(const f of ready){
    if(!groups.has(f.repo))groups.set(f.repo,[]);
    groups.get(f.repo).push(f);
    for(const p of [{repo:f.repo,revision:f.revision},...f.evidence]){
      if(pins.has(p.repo)&&pins.get(p.repo)!==p.revision)throw Error("inconsistent_published_pins");
      pins.set(p.repo,p.revision);
    }
  }
  for(const [name,revision] of pins){
    const repo=ctx.repos.find(r=>r.name===name);
    const ref="refs/heads/"+repo.branch;
    const remote=execFileSync("git",["-C",repo.path,"ls-remote","--exit-code","origin",ref],{encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]}).trim();
    if(remote!==revision+"\t"+ref)throw Error("published_source_ref_changed:"+name);
  }
  const results=[];
  for(const [name,files] of groups){
    const repo=ctx.repos.find(r=>r.name===name);
    try {
      const r=await commitPinnedBacklinks(repo.path,{branch:repo.branch,revision:files[0].revision,files,
        message:message+"\n\nPublished projection plan "+plan.plan_sha256+"; source "+plan.receipt_id});
      results.push({repo:name,ok:true,...r});
    }catch(error){
      results.push({repo:name,ok:false,error:String(error.message)});
      break; // leave any task-owned staging visible; never sweep an index
    }
  }
  return {schema:plan.schema==="cogentia.published-structure-plan/v1"?"cogentia.published-structure-apply/v1":"cogentia.published-backlink-apply/v1",ok:results.every(r=>r.ok),plan_sha256:plan.plan_sha256,
    results,summary:{committed_repos:results.filter(r=>r.ok).length,committed_files:results.filter(r=>r.ok).reduce((n,r)=>n+r.files.length,0),deferred:plan.summary.deferred},pushed:false};
}

function planGeneratedCommits(ctx, options = {}) {
  const worktree = classifyGitWorktree(ctx, "all");
  const repos = [];
  for (const repo of worktree.repos) {
    const generated = repo.entries.filter(entry => isGeneratedPath(repo.repo, entry.path));
    const blocked = repo.entries.filter(entry => !isGeneratedPath(repo.repo, entry.path));
    if (!generated.length && !blocked.length) continue;
    repos.push({
      repo: repo.repo,
      branch: repo.branch,
      generated,
      blocked,
      can_commit: generated.length > 0 && blocked.length === 0,
      message: options.message || "Refresh generated corpus views",
      applied: false,
      commit: null,
      error: null,
    });
  }
  return {
    ok: repos.every(repo => !repo.blocked.length),
    dry_run: !options.apply,
    message: options.message || "Refresh generated corpus views",
    repos,
    summary: {
      repos: repos.length,
      committable: repos.filter(repo => repo.can_commit).length,
      generated_files: repos.reduce((n, repo) => n + repo.generated.length, 0),
      blocked_files: repos.reduce((n, repo) => n + repo.blocked.length, 0),
    },
  };
}

function applyGeneratedCommits(ctx, result, message) {
  for (const planned of result.repos) {
    if (!planned.can_commit) continue;
    const repo = ctx.repos.find(r => r.name === planned.repo);
    if (!repo) continue;
    try {
      for (const entry of planned.generated) {
        git(repo.path, ["add", "--", entry.path]);
      }
      const env = { ...process.env, COGENTIA_REGISTRY: ctx.configPath };
      execFileSync("git", ["commit", "-m", message], {
        cwd: repo.path,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env,
      });
      planned.applied = true;
      planned.commit = git(repo.path, ["rev-parse", "--short", "HEAD"], { ok: true }).trim() || null;
    } catch (e) {
      planned.error = String(e.stderr || e.message || e);
      result.ok = false;
    }
  }
  result.dry_run = false;
}

function agentStartRecommendations(state) {
  const actions = [];
  if (state.git.some(r => r.behind)) actions.push("Run git fetch/pull for repos behind upstream before editing.");
  if (state.worktree.repos.some(r => r.count)) actions.push("Inspect dirty worktrees with `git noise plan` before making substantive edits.");
  if (state.plan.changes.length) actions.push("Run `corpus apply` or inspect `corpus plan` before publishing.");
  if (state.gaps.length) actions.push("Index missing documents in their repo `research/index.md`.");
  if (state.privacy.leaks.length) actions.push("Fix public/private visibility leaks before pushing public generated views.");
  if (state.continuations.length) actions.push("Inspect active continuations before starting new judgment-bearing work.");
  if (state.trail_lint.issues.length) actions.push("Fix trail lint issues before relying on curated trails.");
  if (!actions.length) actions.push("Corpus is mechanically clean; choose the next issue or navigation improvement.");
  return actions;
}

function agentHealthRecommendations(state) {
  const actions = [];
  if (!state.context.index_available) actions.push("Build or update the Cogentia index before using retrieval.");
  if (!state.context.semantic_available) actions.push("Populate stored corpus embeddings before semantic retrieval can run.");
  if (!state.ai_router.available) actions.push("Start Magistral or set COGENTIA_AI_ROUTER_URL to a reachable AI router.");
  if (state.ai_router.available && !state.ai_router.capabilities?.embeddings && !state.query_embedding.ok) {
    actions.push("Enable Magistral embeddings or point Cogentia at a router with /v1/embeddings.");
  }
  if (state.query_embedding.checked && !state.query_embedding.ok) {
    actions.push("Run a query embedding smoke test after configuring a matching provider, model and dimensions.");
  }
  if (!state.query_embedding.checked) actions.push("Run again with --check-query for a one-query embedding dimension smoke test.");
  if (!actions.length) actions.push("Semantic retrieval path is ready for hybrid corpus queries.");
  return actions;
}

function gitHeadFile(cwd, relPath) {
  const pathArg = String(relPath).replace(/\\/g, "/");
  try {
    return execFileSync("git", ["show", `HEAD:${pathArg}`], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    return null;
  }
}

function readTextFile(full) {
  if (!fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  if (buf.includes(0)) return null;
  return buf.toString("utf8");
}

function normalizeEol(s) {
  return String(s).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function verifyAutoSections(ctx) {
  const issues = [];
  for (const repo of ctx.repos) {
    for (const full of listMarkdown(repo.path)) {
      const relPath = rel(repo.path, full);
      const found = inspectAutoSections(readFileIfExists(full));
      for (const issue of found) {
        issues.push({ repo: repo.name, path: relPath, ...issue });
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

function inspectAutoSections(raw) {
  const issues = [];
  const lines = normalizeEol(String(raw)).split("\n");
  const stack = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!/(BEGIN|END)_AUTO:/.test(line)) continue;
    const marker = line.match(/^\s*<!--\s*(BEGIN|END)_AUTO:\s*([A-Za-z0-9_-]+)\s*-->\s*$/);
    if (!marker) {
      issues.push({ type: "inline_marker_text", line: i + 1, detail: line.trim().slice(0, 120) });
      continue;
    }
    const kind = marker[1];
    const name = marker[2];
    if (kind === "BEGIN") {
      if (stack.some(entry => entry.name === name)) {
        issues.push({ type: "duplicate_begin", line: i + 1, name });
      }
      stack.push({ name, line: i + 1 });
      continue;
    }
    const top = stack[stack.length - 1];
    if (!top) {
      issues.push({ type: "end_without_begin", line: i + 1, name });
      continue;
    }
    if (top.name !== name) {
      issues.push({ type: "misnested_section", line: i + 1, name, expected: top.name });
      const matchingIndex = stack.map(entry => entry.name).lastIndexOf(name);
      if (matchingIndex >= 0) stack.splice(matchingIndex, 1);
      continue;
    }
    stack.pop();
  }
  for (const open of stack) {
    issues.push({ type: "unclosed_section", line: open.line, name: open.name });
  }
  return issues;
}

function gitStatusPath(line) {
  const raw = String(line).length > 3 ? String(line).slice(3).trim() : String(line).trim();
  const renamed = raw.includes(" -> ") ? raw.slice(raw.lastIndexOf(" -> ") + 4) : raw;
  return unquote(renamed).replace(/\\/g, "/");
}

function loadContext(located = findConfig()) {
  const { configPath, triedPaths } = located;
  if (!configPath) {
    const message = [
      `No ${CONFIG_FILE} found.`,
      `Searched:`,
      ...triedPaths.map(p => `  ${p}`),
      `Use --registry <path> or COGENTIA_REGISTRY.`,
    ].join("\n");
    throw new Error(message);
  }
  let stat;
  try {
    stat = fs.statSync(configPath);
  } catch {
    stat = null;
  }
  if (
    loadedContextCache
    && loadedContextCache.configPath === configPath
    && stat
    && loadedContextCache.mtimeMs === stat.mtimeMs
    && loadedContextCache.size === stat.size
  ) {
    return loadedContextCache.ctx;
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const ctx = normalizeRegistryContext(raw, configPath);
  if (stat) {
    loadedContextCache = { configPath, mtimeMs: stat.mtimeMs, size: stat.size, ctx };
  }
  return ctx;
}


function findConfig() {
  const trials = [];
  const explicit = valueFlag("--registry") || process.env.COGENTIA_REGISTRY;
  if (explicit) {
    cachedExplicitRegistry = explicit;
    const p = path.resolve(explicit);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
      const candidate = path.join(p, CONFIG_FILE);
      trials.push(candidate);
      return { configPath: candidate, triedPaths: trials };
    }
    trials.push(p);
    return { configPath: p, triedPaths: trials };
  }
  let cur = process.cwd();
  while (true) {
    const p = path.join(cur, CONFIG_FILE);
    trials.push(p);
    if (fs.existsSync(p)) return { configPath: p, triedPaths: trials };
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return { configPath: null, triedPaths: trials };
}

function continuationsDir(ctx) {
  // Historical name retained for the CLI/API output field; the operational
  // store is now a host-local SQLite database, never a live JSON directory.
  return continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath)).path;
}

function continuationPath(ctx, id) {
  if (!/^[a-zA-Z0-9_.:-]{1,200}$/.test(id))
    throw new Error(`Invalid continuation id: ${id}`);
  return `sqlite:${continuationsDir(ctx)}#${id}`;
}

function continuationId() {
  return `ctn_${randomBytes(4).toString("hex")}`;
}

// Multiple local CLI/daemon/worker processes can update the same SQLite
// database. Do not reuse an in-memory continuation inventory after another
// process may have committed a change. SQLite is the operational truth.
function invalidateContinuationsCache() { /* no cache to invalidate */ }
function loadContinuations(ctx) {
  return loadContinuationsForExport(ctx, { includeBodies: true });
}

/** Map a stored operational status to view-facing liveness. */
function continuationLiveness(statusOrContinuation) {
  const status = typeof statusOrContinuation === "string"
    ? statusOrContinuation
    : (statusOrContinuation?.status || "unknown");
  if (CONTINUATION_LIVENESS.alive.includes(status)) return "alive";
  if (CONTINUATION_LIVENESS.hibernating.includes(status)) return "hibernating";
  if (CONTINUATION_LIVENESS.closed.includes(status)) return "closed";
  // Unknown statuses: treat as hibernating so they do not vanish from inventory
  // but also do not pollute the alive (open) operational view.
  return status === "unknown" || !status ? "hibernating" : "hibernating";
}

/**
 * Resolve --status filter into either a liveness class or an exact status.
 * Returns { mode: "all"|"liveness"|"status", value }.
 * Default for list/export is alive (parallel to open GitHub issues).
 */
function resolveContinuationStatusFilter(raw, { defaultFilter = "alive" } = {}) {
  const token = String(raw == null || raw === "" ? defaultFilter : raw).toLowerCase().trim();
  if (token === "all") return { mode: "all", value: "all" };
  if (CONTINUATION_LIVENESS_ALIASES[token]) {
    return { mode: "liveness", value: CONTINUATION_LIVENESS_ALIASES[token] };
  }
  if (CONTINUATION_STATUSES.includes(token)) {
    // Exact operational status (e.g. --status dormant matches status=dormant only)
    return { mode: "status", value: token };
  }
  throw new Error(
    `Unknown continuation status filter "${raw}". ` +
    `Use a status (${CONTINUATION_STATUSES.join("|")}), ` +
    `liveness (alive|hibernating|closed), or all.`
  );
}

function matchContinuationStatusFilter(continuation, filter) {
  if (!filter || filter.mode === "all") return true;
  if (filter.mode === "liveness") return continuationLiveness(continuation) === filter.value;
  if (filter.mode === "status") return (continuation.status || "") === filter.value;
  return true;
}

function summarizeContinuationLiveness(continuations) {
  const by = { alive: 0, hibernating: 0, closed: 0 };
  const byStatus = new Map();
  for (const c of continuations) {
    const live = continuationLiveness(c);
    by[live] = (by[live] || 0) + 1;
    const s = c.status || "unknown";
    byStatus.set(s, (byStatus.get(s) || 0) + 1);
  }
  return { by_liveness: by, by_status: Object.fromEntries(byStatus) };
}

/** Extract a top-level JSON string field without parsing the whole document. */
function peekJsonStringField(text, key) {
  const re = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`);
  const m = text.match(re);
  if (!m) return undefined;
  try {
    return JSON.parse(`"${m[1]}"`);
  } catch {
    return m[1];
  }
}

function peekJsonNumberField(text, key) {
  const re = new RegExp(`"${key}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`);
  const m = text.match(re);
  return m ? Number(m[1]) : undefined;
}

/**
 * Load continuations for view export. Large files (embeddings payloads, etc.)
 * are summarized without a full JSON.parse so multi‑MB resolutions never stay
 * in memory or land in the published view.
 */
function loadContinuationsForExport(ctx, { includeBodies = false } = {}) {
  const repo = continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath));
  const rows = repo.list();
  const out = [];
  for (const original of rows) {
    if (!includeBodies) {
      const contextKind = typeof original.context?.kind === "string" ? original.context.kind : "";
      out.push(normalizeContinuation({
        id: original.id || original.continuation_id,
        continuation_id: original.continuation_id || original.id,
        status: original.status,kind: original.kind || contextKind,
        title: original.title,question: original.question || original.task,
        priority: original.priority,created_at: original.created_at || original.createdAt,
        updated_at: original.updated_at || original.updatedAt,
        subject: original.subject,dedupe_key: original.dedupe_key,
        context: contextKind ? {kind:contextKind} : {},
      }));
      continue;
    }
    // Data lives in SQLite. A large JSON payload is still available via
    // inspect, but must not be materialized in exported view projections.
    const rawBytes=Buffer.byteLength(JSON.stringify(original),"utf8");
    if(rawBytes>80_000) {
      out.push(normalizeContinuation({
        id:original.id,continuation_id:original.continuation_id||original.id,
        status:original.status,kind:original.kind,
        title:original.title,question:original.question||original.task,
        priority:original.priority,created_at:original.created_at||original.createdAt,
        updated_at:original.updated_at||original.updatedAt,
        dedupe_key:original.dedupe_key,subject:original.subject||{},
        context:{kind:original.kind,_truncated_for_view:true,original_file_bytes:rawBytes,
          note:`Omitted from view (${rawBytes} bytes). Use continuation inspect ${original.id}.`},
        resolution:{_truncated_for_view:true,original_file_bytes:rawBytes},
      }));
      continue;
    }
    const slim = {...original};
    for (const key of ["context", "resolution", "expected_response", "history"]) {
      if (slim[key] == null) continue;
      const nestedSize=JSON.stringify(slim[key]).length;
      if (nestedSize > CONTINUATION_VIEW_JSON_MAX) {
        if (key === "history" && Array.isArray(slim[key])) {
          slim[key] = slim[key].slice(-12);
        } else {
          slim[key] = {
            _truncated_for_view: true,original_chars:nestedSize,
            ...(key === "context" && typeof original.context?.kind === "string"
              ? {kind:original.context.kind} : {}),
          };
        }
      }
    }
    out.push(normalizeContinuation(slim));
  }
  return out.filter(Boolean);
}

function loadContinuation(ctx, id) {
  const repo = continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath));
  const original=repo.load(id);
  if (!original) throw new Error(`Continuation not found: ${id}`);
  const normalized=normalizeContinuation(original);
  // normalizeContinuation constructs a new object. Retain the invisible
  // optimistic revision witness for any later status transition.
  for(const key of [Symbol.for("cogentia.continuation.sqlite_revision"),
                    Symbol.for("cogentia.continuation.sqlite_locator")]){
    Object.defineProperty(normalized,key,{value:original[key],writable:true,configurable:true});
  }
  return normalized;
}

function saveContinuation(ctx, continuation) {
  const repo = continuationRepository(ctx.registryRoot || path.dirname(ctx.configPath));
  repo.save(continuation);
  invalidateContinuationsCache();
}

function legacyContinuationAuditPath(ctx) {
  return path.join(ctx.registryRoot || path.dirname(ctx.configPath), ".cogentia", "audit.jsonl");
}
function continuationAuditPath(ctx) {
  return continuationDatabasePath(ctx.registryRoot || path.dirname(ctx.configPath)) + ".audit.jsonl";
}

function continuationAuditEvent(continuation, action) {
  const resolution = continuation.resolution || {};
  const terminalAt = resolution.resolved_at || resolution.cancelled_at || continuation.updated_at || "unknown";
  return {
    protocol: "cogentia.continuation.audit.v1",
    event: `continuation.${continuation.status}`,
    action,
    continuation_id: continuation.id,
    kind: continuation.kind || "unknown",
    status: continuation.status,
    subject: continuation.subject || {},
    terminal_at: terminalAt,
    decision: resolution.decision || "",
    reason: resolution.reason || "",
  };
}

function continuationAuditKeys(ctx) {
  const keys = new Set();
  for (const auditPath of new Set([legacyContinuationAuditPath(ctx), continuationAuditPath(ctx)])) {
    if (!fs.existsSync(auditPath)) continue;
    for (const line of fs.readFileSync(auditPath, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const event = JSON.parse(line);
        if (event.protocol !== "cogentia.continuation.audit.v1") continue;
        keys.add([event.continuation_id,event.status,event.terminal_at].join("|"));
      } catch {
        // Preserve valid historical events even if a legacy line is malformed.
      }
    }
  }
  return keys;
}

function appendContinuationAudit(ctx, continuation, action) {
  const event = continuationAuditEvent(continuation, action);
  const key = [event.continuation_id,event.status,event.terminal_at].join("|");
  if (continuationAuditKeys(ctx).has(key)) return false;
  const auditPath = continuationAuditPath(ctx);
  fs.mkdirSync(path.dirname(auditPath), {recursive:true,mode:0o700});
  const fd=fs.openSync(auditPath,fs.constants.O_APPEND|fs.constants.O_CREAT|fs.constants.O_WRONLY|fs.constants.O_NOFOLLOW,0o600);
  try {
    const st=fs.fstatSync(fd);
    if(!st.isFile()||(st.mode&0o077)!==0)throw Error("continuation_audit_requires_private_file");
    fs.writeFileSync(fd,JSON.stringify({at:new Date().toISOString(),...event})+"\n","utf8");
    fs.fsyncSync(fd);
  } finally {fs.closeSync(fd);}
  return true;
}

function emitContinuation(ctx, request) {
  return emitContinuationRecord(ctx, request, {loadContinuations,
    findActiveByDedupeKey:(context,key)=>continuationRepository(context.registryRoot || path.dirname(context.configPath)).findActiveByDedupeKey(key),
    saveContinuation, continuationPath, continuationId});
}

function normalizeContinuation(c) {
  if (!c || typeof c !== "object") return c;
  const contextKind = typeof c.context?.kind === "string" ? c.context.kind : "";
  const task = typeof c.task === "string" ? c.task : "";
  const title = c.title || (task ? task.slice(0, 96) : contextKind || c.kind || "Continuation");
  const createdAt = c.created_at || c.createdAt || "";
  return {
    ...c,
    continuation_id: c.continuation_id || c.id,
    kind: c.kind || contextKind || "judgment",
    title,
    question: c.question || task || title,
    priority: Number(c.priority || 0) || 0,
    dedupe_key: c.dedupe_key || "",
    subject: c.subject || legacySubject(c),
    created_at: createdAt,
    updated_at: c.updated_at || c.updatedAt || createdAt,
    history: Array.isArray(c.history) ? c.history : [],
  };
}

function legacySubject(c) {
  if (c.context?.repo) return { repo: c.context.repo };
  if (c.topicId) return { topic: c.topicId };
  return {};
}

function readContinuationContext() {
  const contextJson = valueFlag("--context-json");
  const contextFile = valueFlag("--context-file");
  if (contextJson) return parseJsonText(contextJson, "--context-json");
  if (contextFile) {
    const full = path.resolve(contextFile);
    const raw = fs.readFileSync(full, "utf8");
    if (/\.json$/i.test(full)) return parseJsonText(raw, contextFile);
    return { file: full, text: raw };
  }
  return {};
}

function readContinuationPayload() {
  const payloadJson = valueFlag("--payload-json");
  if (payloadJson) return parseJsonText(payloadJson, "--payload-json");
  const payloadFlag = valueFlag("--payload");
  const candidate = payloadFlag || (argv[0] && fs.existsSync(path.resolve(argv[0])) ? argv.shift() : "");
  if (!candidate) return {};
  return parseJsonText(fs.readFileSync(path.resolve(candidate), "utf8"), candidate);
}

function readJson(full) {
  return parseJsonText(fs.readFileSync(full, "utf8"), full);
}

function parseJsonText(raw, label) {
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`Cannot parse JSON from ${label}: ${e.message}`);
  }
}

function listMarkdown(root) {
  const out = [];
  walk(root, out);
  return out;
}

function walk(dir, out) {
  if (!fs.existsSync(dir)) return;
  const base = path.basename(dir);
  if (BUILTIN_SKIP_DIRS.has(base)) return;
  if (base === ".cogentia") {
    walk(path.join(dir, "issues"), out);
    return;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && /\.md$/i.test(entry.name)) out.push(full);
  }
}

function loadIgnore(repoPath, publishedFiles) {
  const patterns = [
    ...[...BUILTIN_IGNORED_BASENAMES],
  ];
  const full = path.join(repoPath, ".cogentiaignore");
  if (publishedFiles ? publishedFiles.has(".cogentiaignore") : fs.existsSync(full)) {
    for (const line of (publishedFiles ? publishedFiles.get(".cogentiaignore") : fs.readFileSync(full, "utf8")).split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) patterns.push(trimmed);
    }
  }
  return patterns;
}

function matchesIgnore(relPath, patterns) {
  const clean = relPath.replace(/\\/g, "/");
  const base = path.basename(clean);
  return patterns.some(pattern => {
    if (BUILTIN_IGNORED_BASENAMES.has(pattern)) return base.toLowerCase() === pattern.toLowerCase();
    return globMatch(clean, pattern) || globMatch(base, pattern);
  });
}

function globMatch(value, pattern) {
  const cleanValue = String(value).replace(/\\/g, "/");
  const p = String(pattern).replace(/\\/g, "/");
  if (p.endsWith("/**")) {
    const prefix = p.slice(0, -3);
    if (cleanValue === prefix || cleanValue.startsWith(`${prefix}/`)) return true;
  }
  let source = "";
  for (let i = 0; i < p.length; i++) {
    if (p[i] === "*" && p[i + 1] === "*") {
      source += ".*";
      i++;
    } else if (p[i] === "*") {
      source += "[^/]*";
    } else {
      source += escapeRegExp(p[i]);
    }
  }
  const re = new RegExp(`^${source}$`, "i");
  return re.test(cleanValue);
}

function normalizeYamlValue(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (Array.isArray(value)) return value.map(normalizeYamlValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = normalizeYamlValue(v);
    return out;
  }
  return value;
}

function parseFrontmatterFlat(yamlText) {
  const data = {};
  for (const line of yamlText.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    data[m[1]] = unquote(m[2].trim());
  }
  return data;
}

function parseFrontmatter(raw) {
  if (!raw.startsWith("---")) return { data: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end < 0) return { data: {}, body: raw };
  const yamlText = raw.slice(3, end).trim();
  let data;
  try {
    const parsed = js_yaml.load(yamlText);
    data = (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? normalizeYamlValue(parsed) : {};
  } catch {
    // Hand-authored frontmatter occasionally breaks strict YAML (stray colons,
    // tabs, etc.); fall back to the previous flat top-level-only parser rather
    // than losing the document's classification entirely.
    data = parseFrontmatterFlat(yamlText);
  }
  return { data, body: raw.slice(end + 4) };
}

function extractTitle(raw, full, fm) {
  if (fm.title) return String(fm.title);
  const m = raw.match(/^#\s+(.+)$/m);
  if (m) return m[1].trim();
  return path.basename(full, ".md").replace(/[-_]+/g, " ");
}

function buildGitDateIndex(repo) {
  if(repo.publishedFiles && !repo.publishedRevision)return new Map();
  const raw = git(repo.path, ["log", ...(repo.publishedRevision?[repo.publishedRevision]:[]), "--date=short", "--format=@@@%cs%x09%s", "--name-only", "--", "*.md"], { ok: true });
  const index = new Map();
  let commit = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (line.startsWith("@@@")) {
      const [date, ...rest] = line.slice(3).split("\t");
      commit = { date, subject: rest.join("\t") };
      continue;
    }
    if (!commit || !/\.md$/i.test(line)) continue;
    const relPath = line.replace(/\\/g, "/");
    if (!index.has(relPath)) index.set(relPath, { latest: null, significant: null, first: null });
    const item = index.get(relPath);
    if (!item.latest) item.latest = commit;
    if (!item.significant && !MAINTENANCE_RE.test(commit.subject)) item.significant = commit;
    item.first = commit;
  }
  return index;
}

function gitDates(gitIndex, relPath) {
  const item = gitIndex.get(relPath.replace(/\\/g, "/"));
  const latest = item?.latest || null;
  const significant = item?.significant || latest;
  const first = item?.first || latest;
  return {
    created: { date: first?.date || "", source: first ? "git:first-commit" : "unknown" },
    updated: { date: significant?.date || "", source: significant ? "git:last-non-bulk" : "unknown", subject: significant?.subject || "" },
  };
}

function filterDocuments(docs, filter, inventory = null) {
  let list = docs;
  if (filter.repo !== "all") list = list.filter(d => d.repo === filter.repo);
  if (!filter.includeIgnored) list = list.filter(d => canSeeDoc(d, filter.view));
  else if (filter.view !== PRIVATE_VIEW) list = list.filter(d => canSeeDoc(d, filter.view, { includeIgnored: true }));
  if (filter.role && filter.role !== "all") list = list.filter(d => d.role === filter.role);
  if (filter.notIndexed) list = list.filter(isIndexGap);
  if (filter.q) {
    const q = filter.q.toLowerCase();
    list = list.filter(d => `${d.title} ${d.rel} ${d.repo} ${d.role}`.toLowerCase().includes(q));
  }
  list = [...list].sort(compareDocs(filter.sort));
  if (filter.limit) list = list.slice(0, filter.limit);
  return list;
}

function isIndexGap(d) {
  // Runtime / sync caches are not navigation gaps (agentic-change: reduce false debt).
  const rel = String(d.rel || "").replace(/\\/g, "/");
  if (rel.includes("/.cogentia/") || rel.startsWith(".cogentia/")) return false;
  if (rel.includes("/node_modules/") || rel.startsWith("node_modules/")) return false;
  return !d.index.ignored
    && d.role !== "alias"
    && d.role !== "index"
    && !d.index.referenced
    && d.rel !== "research/index.md";
}

function documentJudgmentRequests(inventory, repoArg, options = {}) {
  const docs = inventory.documents
    .filter(d => !d.index.ignored)
    .filter(d => repoArg === "all" || d.repo === repoArg)
    .filter(d => !isGeneratedNavigationDoc(d))
    .sort(compareDocs("repo"));
  // cogentia#188: don't re-ask for a judgment that's already been recorded.
  const resolvedRoles = options.ctx ? buildResolvedRoleIndex(options.ctx) : new Map();
  const requests = [];
  for (const doc of docs) {
    const reasons = [];
    if (doc.role === "unknown" || doc.role_confidence === "weak") {
      reasons.push("document role is unknown or weakly inferred");
    }
    if (doc.role === "derived" && derivedNeedsJudgment(doc)) {
      reasons.push("derived document may need judgment: asymmetric derived product or symmetric sovereign source");
    }
    if (options.includeInferredSource && doc.role === "source" && doc.role_confidence === "medium" && doc.rel.startsWith("research/")) {
      const explicit = String(doc.frontmatter.document_role || doc.frontmatter.corpus_role || doc.frontmatter.role || "");
      if (!explicit) reasons.push("source role is inferred from research path, not explicit frontmatter");
    }
    if (!reasons.length) continue;
    const resolved = resolvedRoles.get(`${doc.repo}::${doc.rel}`);
    if (resolved) {
      reasons.push(`already resolved via continuation ${resolved.continuation_id} -> "${resolved.decision}" (${resolved.reason || "no reason recorded"}); apply directly rather than re-emitting a new judgment request`);
    }
    const ref = `${doc.repo}/${doc.rel}`;
    requests.push({
      kind: "document_role_review",
      judgment_category: categorizeAmbiguity(reasons),
      title: `Classify ${ref}`,
      question: `Decide the corpus role of ${ref}. In particular, say whether it is a sovereign source document, an asymmetric derived product, an alias/redirect, or a symmetric derived document that should temporarily count as sovereign source.`,
      priority: doc.role === "unknown" ? 2 : 1,
      dedupe_key: `document_role_review:${ref}`,
      subject: {
        repo: doc.repo,
        path: doc.rel,
        title: doc.title,
        github_url: doc.github_url,
      },
      context: {
        reasons,
        current_role: doc.role,
        role_source: doc.role_source,
        role_confidence: doc.role_confidence,
        frontmatter: doc.frontmatter,
        size: doc.size,
        last_significant_update: doc.updated,
        resolved_elsewhere: resolved ? { continuation_id: resolved.continuation_id, decision: resolved.decision, reason: resolved.reason, resolved_at: resolved.resolved_at } : null,
      },
      expected_response: {
        format: "json",
        required: ["document_role", "reason"],
        optional: ["frontmatter_patch", "index_action", "redirect_to"],
      },
    });
  }
  return requests;
}

function derivedNeedsJudgment(doc) {
  const fm = doc.frontmatter || {};
  const explicit = [
    fm.derivation_type,
    fm.derived_product_type,
    fm.document_role,
    fm.corpus_role,
    fm.role,
    fm.status,
    fm.legacy_document_role,
  ].map(v => String(v || "").toLowerCase()).join(" ");
  if (explicit.includes("asym") || explicit.includes("asymétr")) return false;
  if (explicit.includes("derived") || explicit.includes("adapted")) {
    // A derived document that can name what it was derived from is asymmetric
    // by definition: the "symmetric, temporarily counts as source" case is for
    // derived documents that cannot point to their origin.
    const hasNamedSource = Boolean(
      fm.source_document || fm.source_documents ||
      (Array.isArray(fm.derived_from) ? fm.derived_from.length : fm.derived_from) ||
      (fm.provenance && (Array.isArray(fm.provenance.derived_from) ? fm.provenance.derived_from.length : fm.provenance.derived_from))
    );
    if (hasNamedSource) return false;
  }
  if (fm.generated_automatically && fm.derived_from) return false;
  return true;
}

function classificationOptions() {
  return {
    repo: valueFlag("--repo") || optionalPositional("all"),
    view: normalizeView(valueFlag("--view") || PUBLIC_VIEW),
    includeIgnored: hasFlag("--include-ignored"),
    includeGenerated: hasFlag("--include-generated"),
    includeAliases: hasFlag("--include-aliases"),
    includeAmbiguous: hasFlag("--include-ambiguous"),
    applySafe: hasFlag("--apply-safe"),
    fixConflicts: hasFlag("--fix-conflicts"),
    includeContent: hasFlag("--include-content"),
  };
}

function classificationPlan(inventory, options = {}) {
  const repoFilter = options.repo || "all";
  const docs = inventory.documents
    .filter(d => repoFilter === "all" || d.repo === repoFilter)
    .filter(d => options.includeIgnored || canSeeDoc(d, options.view))
    .filter(d => options.includeGenerated || !isGeneratedNavigationDoc(d))
    .filter(d => options.includeAliases || d.role !== "alias")
    .sort(compareDocs("repo"));
  const changes = [];
  const conflicts = [];
  const ambiguous = [];
  const unchanged = [];
  for (const doc of docs) {
    const item = classifyDocumentForFrontmatter(doc);
    if (item.confidence === "weak") ambiguous.push(item);
    if (item.conflicts.length) conflicts.push(item);
    const change = planClassificationPatch(doc, item, options);
    if (change) changes.push(change);
    else unchanged.push({ repo: doc.repo, path: doc.rel, rule: item.rule, confidence: item.confidence });
  }
  return {
    ok: conflicts.length === 0,
    options,
    scanned: docs.length,
    changes,
    conflicts,
    ambiguous,
    unchanged_count: unchanged.length,
    summary: {
      by_kind: countBy(docs.map(d => classifyDocumentForFrontmatter(d)), x => x.document_kind),
      by_role: countBy(docs, d => d.role),
      changes: changes.length,
      conflicts: conflicts.length,
      ambiguous: ambiguous.length,
      ambiguous_by_category: {
        classifier_gap: ambiguous.filter(a => a.ambiguity_category === "classifier_gap").length,
        genuine_judgment: ambiguous.filter(a => a.ambiguity_category === "genuine_judgment").length,
      },
      classifier_gap_clusters: topDirectoryClusters(
        ambiguous.filter(a => a.ambiguity_category === "classifier_gap"),
        5
      ),
    },
  };
}

function stripClassificationPlan(plan) {
  const stripChange = change => {
    const clean = { ...change };
    if (!plan.options.includeContent) {
      delete clean.before;
      delete clean.after;
    }
    return clean;
  };
  return {
    options: plan.options,
    scanned: plan.scanned,
    summary: plan.summary,
    changes: plan.changes.map(stripChange),
    conflicts: plan.conflicts,
    ambiguous: plan.ambiguous,
    unchanged_count: plan.unchanged_count,
  };
}

function planClassificationPatch(doc, item, options = {}) {
  if (item.conflicts.length && !options.fixConflicts) return null;
  if (item.confidence === "weak" && !options.includeAmbiguous) return null;
  const raw = fs.readFileSync(doc.full_path, "utf8");
  const patch = {};
  for (const [field, value] of Object.entries(item.desired)) {
    if (!value || value === "unknown") continue;
    const existing = explicitClassificationValue(doc.frontmatter || {}, field);
    if (field === "document_role" && legacyFreeTextRole(existing)) {
      patch[field] = value;
      continue;
    }
    if (existing && !options.fixConflicts) continue;
    if (existing && classificationEquivalent(field, existing, value)) continue;
    patch[field] = value;
  }
  if (!Object.keys(patch).length) return null;
  const after = applyFrontmatterPatch(raw, patch);
  return {
    repo: doc.repo,
    path: doc.rel,
    full_path: doc.full_path,
    title: doc.title,
    action: "update-frontmatter",
    fields: patch,
    rule: item.rule,
    confidence: item.confidence,
    before_hash: sha(raw),
    after_hash: sha(after),
    bytes_delta: Buffer.byteLength(after) - Buffer.byteLength(raw),
    before: raw,
    after,
  };
}

function explicitClassificationValue(fm, field) {
  if (field === "document_role") return fm.document_role || "";
  if (field === "document_kind") return fm.document_kind || "";
  if (field === "visibility") return fm.visibility || "";
  if (field === "lifecycle_state") return fm.lifecycle_state || "";
  return fm[field] || "";
}

function applyFrontmatterPatch(raw, patch) {
  const entries = Object.entries(patch);
  const lines = entries.map(([key, value]) => `${key}: ${yamlScalar(value)}`);
  if (!raw.startsWith("---")) {
    return `---\n${lines.join("\n")}\n---\n\n${raw}`;
  }
  const end = raw.indexOf("\n---", 3);
  if (end < 0) return `---\n${lines.join("\n")}\n---\n\n${raw}`;
  const frontmatter = raw.slice(0, end);
  const rest = raw.slice(end);
  const existing = new Set();
  const updated = frontmatter.split(/\r?\n/).map(line => {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) return line;
    const found = entries.find(([key]) => key === m[1]);
    if (!found) return line;
    existing.add(found[0]);
    return `${found[0]}: ${yamlScalar(found[1])}`;
  });
  for (const [key, value] of entries) {
    if (!existing.has(key)) updated.push(`${key}: ${yamlScalar(value)}`);
  }
  return `${updated.join("\n").trimEnd()}${rest}`;
}

function applyClassificationPlan(plan) {
  for (const change of plan.changes) {
    fs.writeFileSync(change.full_path, change.after, "utf8");
  }
}

function docsFilter(repoArg) {
  return {
    repo: repoArg || "all",
    view: normalizeView(valueFlag("--view") || PUBLIC_VIEW),
    role: valueFlag("--role") || "all",
    q: valueFlag("--q") || "",
    notIndexed: hasFlag("--not-indexed"),
    includeIgnored: hasFlag("--include-ignored"),
    sort: valueFlag("--sort") || "updated",
    limit: Number(valueFlag("--limit") || 0) || null,
  };
}

function docSummary(inventory, view = PUBLIC_VIEW) {
  const docs = visibleDocs(inventory, view);
  const byRepo = groupBy(docs, d => d.repo);
  return {
    ok: true,
    view,
    total: docs.length,
    roles: countBy(docs, d => d.role),
    repos: [...byRepo.entries()].map(([repo, list]) => ({
      repo,
      documents: list.length,
      source: list.filter(d => d.role === "source").length,
      trail: list.filter(d => d.role === "trail").length,
      derived: list.filter(d => d.role === "derived").length,
      operational: list.filter(d => d.role === "operational").length,
      gaps: list.filter(isIndexGap).length,
    })),
    coupling: inventory.coupling,
  };
}

function sanitizeDoc(d, inventory = null, view = PUBLIC_VIEW) {
  const repo = d.repo;
  const branch = d.branch || "main";
  const github = d.github_url || `https://github.com/JeanHuguesRobert/${repo}/blob/${branch}/${d.rel}`;
  const result = {
    repo: d.repo,
    path: d.rel,
    title: d.title,
    role: d.role,
    role_source: d.role_source,
    role_confidence: d.role_confidence,
    visibility: d.visibility,
    size: d.size,
    created: d.created,
    last_significant_update: d.updated,
    links: linksForDocInView(d, inventory, view),
    index: d.index,
    github_url: isPublicView(view) && !canSeeDoc(d, view) ? "" : github,
  };
  if (!isPublicView(view)) result.full_path = d.full_path;
  return result;
}

function resolveDocRef(inventory, ref) {
  const clean = ref.replace(/\\/g, "/");
  const repoPrefix = clean.match(/^([^/]+)\/(.+\.md)$/i);
  if (repoPrefix && inventory.documents.some(d => d.repo === repoPrefix[1])) {
    return inventory.documents.find(d => d.repo === repoPrefix[1] && String(d.rel || "").replace(/\\/g, "/") === repoPrefix[2]);
  }
  return inventory.documents.find(d => String(d.rel || "").replace(/\\/g, "/") === clean || String(d.full_path || "").replace(/\\/g, "/") === clean);
}

function summarizeCoupling(edges) {
  const map = new Map();
  for (const edge of edges) {
    if (edge.from_repo === edge.to_repo) continue;
    const key = `${edge.from_repo}\t${edge.to_repo}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return {
    repo_edges: [...map.entries()].map(([key, weight]) => {
      const [from, to] = key.split("\t");
      return { from, to, weight };
    }).sort((a, b) => b.weight - a.weight || a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  };
}

function summarizePlan(changes, inventory, view = PUBLIC_VIEW) {
  const activeDocs = visibleDocs(inventory, view);
  return {
    changes: changes.length,
    by_type: countBy(changes, c => c.type),
    by_repo: countBy(changes, c => c.repo),
    documents: activeDocs.length,
    gaps: activeDocs.filter(isIndexGap).length,
  };
}

function repoSelected(repo, options) {
  if (!options.scope || options.scope === "configured" || options.scope === "all" || options.scope === "research") return true;
  const m = options.scope.match(/^repo:(.+)$/);
  return m ? repo.name === m[1] : true;
}

function pathAllowedByScope(repo, relPath, options) {
  const scope = options.scope || "configured";
  if (scope === "all") return true;
  if (scope === "research") return relPath.startsWith("research/");
  if (scope.startsWith("repo:")) return true;
  const policyScope = repo.policy.default_scope || "all";
  if (policyScope === "research") return relPath.startsWith("research/");
  return true;
}

function stripChangeBody(change) {
  const { before, after, ...rest } = change;
  return rest;
}

function mergePlanWrites(changes) {
  const byFile = groupBy(changes, change => change.full_path);
  const writes = [];
  for (const group of byFile.values()) {
    const ordered = [...group].sort(comparePlanChangesForApply);
    const original = ordered[0]?.before || "";
    let current = original;
    const types = [];
    const reasons = [];
    let action = ordered[0]?.action || "update";
    let allowed = true;
    for (const change of ordered) {
      allowed = allowed && change.allowed;
      action = action === "create" || change.action === "create" ? "create" : "update";
      types.push(change.type);
      reasons.push(change.reason);
      current = applyPlannedChange(current, change);
    }
    if (current === original) continue;
    const first = ordered[0];
    writes.push({
      repo: first.repo,
      path: first.path,
      full_path: first.full_path,
      type: types.length === 1 ? types[0] : "merged",
      types: [...new Set(types)],
      action,
      allowed,
      reason: [...new Set(reasons)].join("; "),
      before_hash: sha(original),
      after_hash: sha(current),
      bytes_delta: Buffer.byteLength(current) - Buffer.byteLength(original),
      before: original,
      after: current,
      merged_from: ordered.map(stripChangeBody),
    });
  }
  return writes.sort((a, b) => a.repo.localeCompare(b.repo) || a.path.localeCompare(b.path));
}

function comparePlanChangesForApply(a, b) {
  const weight = change => {
    if (change.type === "documents" || change.type === "corpus-status") return 0;
    if (change.type === "trails") return 1;
    if (change.type === "backlinks") return 2;
    return 3;
  };
  return weight(a) - weight(b) || a.type.localeCompare(b.type);
}

function applyPlannedChange(current, change) {
  if (change.type === "documents" || change.type === "corpus-status") return ensureFinalNewline(normalizeEol(change.after));
  if (change.type === "trails" || change.type === "backlinks") {
    const body = extractSectionBody(change.after, change.type);
    if (body == null) return current;
    return replaceSection(ensureAutoSection(current, change.type), change.type, body);
  }
  return ensureFinalNewline(normalizeEol(change.after));
}

function replaceSection(content, name, body) {
  const normalized = normalizeAutoMarkers(content);
  const match = matchAutoSection(normalized, name);
  if (!match) return content;
  const begin = `<!-- BEGIN_AUTO: ${name} -->`;
  const end = `<!-- END_AUTO: ${name} -->`;
  return ensureFinalNewline(
    `${normalized.slice(0, match.index)}${begin}\n${body.trim()}\n${end}${normalized.slice(match.index + match[0].length)}`,
  );
}

function extractSectionBody(content, name) {
  const match = matchAutoSection(normalizeAutoMarkers(content), name);
  return match ? match[1].trim() : null;
}

function ensureAutoSection(content, name) {
  content = normalizeAutoMarkers(content);
  if (matchAutoSection(content, name)) return content;
  const begin = `<!-- BEGIN_AUTO: ${name} -->`;
  const end = `<!-- END_AUTO: ${name} -->`;
  const block = `${begin}\n${end}\n\n`;
  const fmTitleMatch = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n\r?\n#\s+[^\r\n]+\r?\n\r?\n/);
  if (fmTitleMatch) return content.slice(0, fmTitleMatch[0].length) + block + content.slice(fmTitleMatch[0].length);
  const titleMatch = content.match(/^#\s+[^\r\n]+\r?\n\r?\n/);
  if (titleMatch) return content.slice(0, titleMatch[0].length) + block + content.slice(titleMatch[0].length);
  return block + content;
}

function stripAutoSections(raw) {
  return normalizeAutoMarkers(String(raw)).replace(autoSectionGlobalRegex(), "");
}

function extractAutoSections(raw) {
  return [...normalizeAutoMarkers(String(raw)).matchAll(autoSectionGlobalRegex())]
    .map(m => m[0])
    .join("\n");
}

function normalizeAutoMarkers(raw) {
  return normalizeEol(String(raw))
    .replace(/^#{1,6}\s*(<!--\s*(?:BEGIN|END)_AUTO:\s*[A-Za-z0-9_-]+\s*-->)\s*$/gm, "$1");
}

function matchAutoSection(content, name) {
  return autoSectionRegex(name).exec(normalizeAutoMarkers(content));
}

function autoSectionRegex(name) {
  return new RegExp(
    `^\\s*<!--\\s*BEGIN_AUTO:\\s*${escapeRegExp(name)}\\s*-->\\s*$\\r?\\n?([\\s\\S]*?)^\\s*<!--\\s*END_AUTO:\\s*${escapeRegExp(name)}\\s*-->\\s*$`,
    "m",
  );
}

function autoSectionGlobalRegex() {
  return /^\s*<!--\s*BEGIN_AUTO:\s*([A-Za-z0-9_-]+)\s*-->\s*$\r?\n?[\s\S]*?^\s*<!--\s*END_AUTO:\s*\1\s*-->\s*$/gm;
}

function extractHeadingSection(raw, title) {
  const re = new RegExp(`^##\\s+${escapeRegExp(title)}\\s*$`, "mi");
  const m = re.exec(raw);
  if (!m) return "";
  const start = m.index + m[0].length;
  const rest = raw.slice(start);
  const next = rest.search(/^##\s+/m);
  return (next >= 0 ? rest.slice(0, next) : rest).trim();
}

function field(body, name) {
  const lines = String(body).split(/\r?\n/);
  const re = new RegExp(`^\\s*\\*\\*${escapeRegExp(name)}:\\*\\*\\s*(.*)$`, "i");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const inline = m[1].trim();
    if (inline) return cleanField(inline);
    const collected = [];
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      const trimmed = line.trim();
      if (/^\*\*[^*]+:\*\*/.test(trimmed) || /^#{1,6}\s+/.test(trimmed) || /^<!--\s*(BEGIN|END)_AUTO:/.test(trimmed) || /^---+$/.test(trimmed)) break;
      if (/^\s*-\s+/.test(line)) break;
      if (!trimmed) {
        if (collected.length) break;
        continue;
      }
      collected.push(trimmed);
    }
    return cleanField(collected.join(" "));
  }
  return "";
}

function listAfter(body, name, { destinations = false } = {}) {
  const re = new RegExp(`\\*\\*${escapeRegExp(name)}:\\*\\*\\s*\\n([\\s\\S]*?)(?=\\n\\*\\*|\\n##|$)`, "i");
  const m = body.match(re);
  if (!m) return [];
  return m[1].split(/\r?\n/)
    .map(line => line.replace(/^\s*-\s*/, "").trim())
    .map(line => destinations ? (line.match(/^\[[^\]]+\]\(([^)]+)\)/)?.[1] || cleanConceptRef(line)) : cleanConceptRef(line))
    .filter(isUsefulListValue);
}

function snippet(lines, index) {
  return lines
    .slice(Math.max(0, index - 1), Math.min(lines.length, index + 2))
    .map(line => line.trim())
    .filter(Boolean)
    .join(" / ")
    .slice(0, 500);
}

function cleanConceptRef(s) {
  return s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^\[([^\]]+)\]\([^)]+\).*$/, "$1")
    .replace(/`/g, "")
    .trim();
}

function cleanField(s) {
  return String(s).replace(/\s+$/g, "").trim();
}

function isUsefulListValue(s) {
  if (!s) return false;
  if (/^[-\u2014]+$/.test(s)) return false;
  if (/^#{1,6}\s+/.test(s)) return false;
  if (/^These documents link to this file/i.test(s)) return false;
  return true;
}

function stripFencedCode(raw) {
  return raw.replace(/```[\s\S]*?```/g, "");
}

function git(cwd, args, options = {}) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    if (options.ok) return "";
    throw e;
  }
}

function gitRun(cwd, args) {
  return runProcess("git", args, cwd);
}

function runProcess(commandName, args, cwd = process.cwd()) {
  try {
    const stdout = execFileSync(commandName, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, stdout, stderr: "", error: "" };
  } catch (e) {
    return {
      ok: false,
      stdout: String(e.stdout || ""),
      stderr: String(e.stderr || ""),
      error: String(e.stderr || e.message || `${commandName} command failed`).trim(),
    };
  }
}

// ===== SEMANTIC SEARCH (continuation-based) =====

// Embeddings are generated by external agents via continuations, not direct API calls.
// This maintains inversion of control and provider neutrality.

const EMBEDDINGS_TABLE_SCHEMA = `
CREATE TABLE IF NOT EXISTS embeddings (
  id INTEGER PRIMARY KEY,
  chunk_id INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  repo TEXT NOT NULL,
  path TEXT NOT NULL,
  start_line INTEGER NOT NULL,
  end_line INTEGER NOT NULL,
  embedding JSON NOT NULL,
  model_name TEXT NOT NULL,
  dimensions INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (chunk_id) REFERENCES chunks(id) ON DELETE CASCADE,
  UNIQUE(chunk_id, provider, model_name)
);

CREATE INDEX IF NOT EXISTS idx_embeddings_chunk_id ON embeddings(chunk_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_provider ON embeddings(provider);
CREATE INDEX IF NOT EXISTS idx_embeddings_repo_path ON embeddings(provider, repo, path);
`;


const QUERY_SEMANTIC_RESULTS_TABLE_SCHEMA = `
CREATE TABLE IF NOT EXISTS query_semantic_results (
  id INTEGER PRIMARY KEY,
  query_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  model_name TEXT NOT NULL,
  dimensions INTEGER NOT NULL,
  policy TEXT NOT NULL,
  view TEXT NOT NULL,
  repo TEXT NOT NULL,
  index_hash TEXT NOT NULL,
  result_limit INTEGER NOT NULL,
  results JSON NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(query_hash, provider, model_name, dimensions, policy, view, repo, index_hash)
);

CREATE INDEX IF NOT EXISTS idx_query_semantic_results_lookup
  ON query_semantic_results(query_hash, provider, model_name, dimensions, policy, view, repo, index_hash);
`;

const DEFAULT_EMBEDDING_EXCLUDED_ROLES = Object.freeze([
  "index",
  "operational",
  "template",
  "example",
  "alias",
  "archive",
]);


async function ensureEmbeddingsTable(db) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='embeddings'").all();
  if (!tables.length) {
    db.exec(EMBEDDINGS_TABLE_SCHEMA);
    return true;
  }
  return false;
}

async function ensureQueryEmbeddingsTable(db) {
  db.exec(QUERY_EMBEDDINGS_TABLE_SCHEMA);
}

async function ensureQuerySemanticResultsTable(db) {
  db.exec(QUERY_SEMANTIC_RESULTS_TABLE_SCHEMA);
}

function embeddingProfilesConfig(ctx) {
  const cfg = ctx.config?.embeddings || {};
  return {
    config: cfg,
    profiles: cfg.profiles && typeof cfg.profiles === "object" ? cfg.profiles : {},
  };
}

function resolveEmbeddingProfile(ctx, options = {}) {
  const { config, profiles } = embeddingProfilesConfig(ctx);
  const profileName = options.profile
    || process.env.COGENTIA_EMBEDDINGS_PROFILE
    || config.default_profile
    || config.defaultProfile
    || "";
  const configuredProfile = profileName && profiles[profileName] ? profiles[profileName] : {};
  const inferredProvider = inferEmbeddingProvider(profileName);
  const provider = String(
    options.provider
    || process.env.COGENTIA_EMBEDDINGS_PROVIDER
    || configuredProfile.provider
    || config.provider
    || inferredProvider
    || ""
  ).trim();
  const builtin = DEFAULT_EMBEDDING_PROFILES[provider] || {};
  const profile = {
    ...builtin,
    ...configuredProfile,
  };
  const profileCredentials = configuredProfile.credentials && typeof configuredProfile.credentials === "object" ? configuredProfile.credentials : {};
  const configCredentials = config.credentials && typeof config.credentials === "object" ? config.credentials : {};
  const envFile = options.envFile
    || process.env.COGENTIA_EMBEDDINGS_ENV_FILE
    || profileCredentials.env_file
    || profileCredentials.envFile
    || configuredProfile.env_file
    || configuredProfile.envFile
    || configCredentials.env_file
    || configCredentials.envFile
    || config.env_file
    || config.envFile
    || "";
  const apiKeyEnv = configuredProfile.api_key_env
    || configuredProfile.apiKeyEnv
    || profileCredentials.api_key_env
    || profileCredentials.apiKeyEnv
    || configCredentials.api_key_env
    || configCredentials.apiKeyEnv
    || config.api_key_env
    || config.apiKeyEnv
    || builtin.api_key_env
    || "";
  const modelName = profile.model_name || profile.model || "";
  const dimensions = Number(profile.dimensions || 0) || null;
  const normalized = {
    name: profileName || profile.name || provider || "default",
    provider: provider || profile.provider || "unknown",
    model_name: modelName || "unspecified",
    dimensions,
    policy: profile.policy || config.policy || "",
  };
  const credentialHint = embeddingCredentialHint(ctx, {
    provider: normalized.provider,
    envFile,
    apiKeyEnv,
  });
  if (credentialHint) normalized.credentials = credentialHint;
  return normalized;
}

function inferEmbeddingProvider(profileName) {
  const normalized = String(profileName || "").toLowerCase();
  if (!normalized) return "";
  if (DEFAULT_EMBEDDING_PROFILES[normalized]) return normalized;
  if (normalized.includes("openai")) return "openai";
  if (normalized.includes("magistral") || normalized.includes("mxbai") || normalized.includes("ollama")) return "magistral";
  return "";
}

function embeddingCredentialHint(ctx, options = {}) {
  const hint = {};
  if (options.apiKeyEnv) hint.api_key_env = String(options.apiKeyEnv);
  if (options.envFile) {
    const raw = String(options.envFile);
    hint.env_file = raw;
    hint.env_file_resolved = resolveCredentialPath(ctx, raw);
  }
  if (Object.keys(hint).length === 0) return null;
  hint.secret_values = "not_read_or_serialized";
  return hint;
}

function resolveCredentialPath(ctx, rawPath) {
  const expanded = String(rawPath || "").replace(/^~(?=[/\\])/, process.env.USERPROFILE || process.env.HOME || "~");
  return path.isAbsolute(expanded) ? path.resolve(expanded) : path.resolve(ctx.registryRoot || path.dirname(ctx.configPath), expanded);
}

function describeEmbeddingProfile(profile) {
  const parts = [];
  if (profile.provider && profile.provider !== "unknown") parts.push(`provider ${profile.provider}`);
  if (profile.model_name && profile.model_name !== "unspecified") parts.push(`model ${profile.model_name}`);
  if (profile.dimensions) parts.push(`${profile.dimensions} dimensions`);
  if (profile.policy) parts.push(`policy ${profile.policy}`);
  return parts.length ? parts.join(", ") : "the selected embedding profile";
}

function describeEmbeddingCredentials(profile) {
  const credentials = profile.credentials || {};
  const parts = [];
  if (credentials.env_file_resolved) parts.push(`load environment variables from ${credentials.env_file_resolved}`);
  if (credentials.api_key_env) parts.push(`use ${credentials.api_key_env} as the API key variable`);
  return parts.length ? `${parts.join("; ")}. Do not return secret values.` : "Use externally available credentials. Do not return secret values.";
}

// Continuation-based embeddings indexing
// Instead of calling OpenAI directly, emit a continuation for external agent
async function indexEmbeddings(ctx, options = {}) {
  const opened = await openIndexDatabase({ create: false });
  if (!opened.ok) return { ok: false, error: opened.code };
  const { db } = opened;

  try {
    await ensureEmbeddingsTable(db);

    const view = normalizeDaemonView(options.view || "") === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
    const repoFilter = String(options.repo || "all");
    const pathFilter = options.path ? String(options.path) : null;
    const limit = boundedInteger(options.limit, 1000, 1, 5000);
    const force = Boolean(options.force);
    const maxChars = boundedInteger(options.maxChars, 30000, 1000, 200000);
    const includeGenerated = Boolean(options.includeGenerated);
    const excludedRoles = includeGenerated ? [] : DEFAULT_EMBEDDING_EXCLUDED_ROLES;
    const embeddingProfile = resolveEmbeddingProfile(ctx, options);
    const targetProvider = embeddingProfile.provider && embeddingProfile.provider !== "unknown" ? embeddingProfile.provider : null;
    const targetModel = embeddingProfile.model_name && embeddingProfile.model_name !== "unspecified" ? embeddingProfile.model_name : null;

    const repoClause = repoFilter === "all" ? "" : "AND c.repo = ?";
    const pathClause = pathFilter ? (pathFilter.includes("%") ? "AND c.path LIKE ?" : "AND c.path = ?") : "";
    const publicClause = view === FULL_VIEW ? "" : "AND c.searchable_public = 1";
    const roleClause = excludedRoles.length ? `AND c.role NOT IN (${excludedRoles.map(() => "?").join(", ")})` : "";
    const existingEmbeddingClause = targetProvider && !force
      ? `AND NOT EXISTS (
          SELECT 1 FROM embeddings e
          WHERE e.chunk_id = c.id
            AND e.content_hash = c.content_hash
            AND e.provider = ?
            ${targetModel ? "AND e.model_name = ?" : ""}
            ${embeddingProfile.dimensions ? "AND e.dimensions = ?" : ""}
        )`
      : "";
    const queryParams = [
      ...(targetProvider && !force ? [targetProvider, ...(targetModel ? [targetModel] : []), ...(embeddingProfile.dimensions ? [embeddingProfile.dimensions] : [])] : []),
      ...excludedRoles,
      maxChars,
      ...(repoFilter !== "all" ? [repoFilter] : []),
      ...(pathFilter ? [pathFilter] : []),
      limit,
    ];

    const chunksToEmbed = db.prepare(`
      SELECT c.id, c.repo, c.path, c.start_line, c.end_line, c.text, c.content_hash
      FROM chunks c
      WHERE c.text IS NOT NULL AND c.text != ''
        AND c.text != 'null'
        AND length(c.text) >= 120
        AND c.path NOT LIKE '%template%'
        AND c.path NOT LIKE '%documents.md'
        AND c.text NOT LIKE '%Backlinks *These documents link to this file:*%'
        AND c.text NOT LIKE '%<!-- END_AUTO: backlinks -->%'
        ${publicClause}
        ${existingEmbeddingClause}
        ${roleClause}
        AND length(c.text) <= ?
        ${repoClause}
        ${pathClause}
      ORDER BY c.repo, c.path, c.start_line
      LIMIT ?
    `).all(...queryParams);

    const toProcess = chunksToEmbed;

    closeIndexDatabase(db);

    if (!toProcess.length) {
      return {
        ok: true,
        indexed: 0,
        skipped: 0,
        total: 0,
        message: "No chunks require embeddings.",
      };
    }

    // Emit a continuation for the external agent
    const chunksData = toProcess.map(c => ({
      chunk_id: c.id,
      content_hash: c.content_hash,
      repo: c.repo,
      path: c.path,
      start_line: c.start_line,
      end_line: c.end_line,
      text: c.text,
    }));

    return emitContinuation(ctx, {
      kind: "embeddings-index",
      title: `Generate embeddings for ${chunksData.length} chunks`,
      question: `Generate vector embeddings for ${chunksData.length} text chunks using ${describeEmbeddingProfile(embeddingProfile)}. ${describeEmbeddingCredentials(embeddingProfile)} Return embeddings as JSON array.`,
      priority: 1,
      dedupe_key: `embeddings-${repoFilter}-${view}-${limit}-${embeddingProfile.provider}-${embeddingProfile.model_name}`,
      subject: { repo: repoFilter, path: "" },
      context: {
        chunks: chunksData,
        view,
        repo: repoFilter,
        limit,
        force,
        max_chars_per_chunk: maxChars,
        excluded_roles: excludedRoles,
        embedding_profile: embeddingProfile,
      },
      expected_response: {
        format: "json",
        required: ["embeddings"],
        schema: {
          embeddings: [
            {
              chunk_id: "integer",
              content_hash: "string",
              embedding: "number[]",
              provider: "string",
              model_name: "string",
              dimensions: "integer",
            },
          ],
        },
      },
    });
  } catch (e) {
    closeIndexDatabase(db);
    return { ok: false, error: "embeddings_failed", message: e.message };
  }
}

// Store embeddings provided by external agent (via continuation resolution)
async function storeEmbeddings(ctx, embeddings) {
  const opened = await openIndexDatabase({ create: false });
  if (!opened.ok) return { ok: false, error: opened.code };
  const { db } = opened;
  try {
    await ensureEmbeddingsTable(db);
    const prepared = embeddings.map(item => ({
      ...item,
      provider: item.provider || (
        item.model_name?.includes("text-embedding") ? "openai" :
        item.model_name?.includes("mxbai") ? "magistral" : "unknown"
      ),
    }));
    const result = storeEmbeddingsSafely(db, prepared);
    return { ok: true, ...result };
  } catch (error) {
    return { ok: false, error: "store_failed", message: error.message };
  } finally {
    closeIndexDatabase(db);
  }
}

const EMBEDDING_CACHE_SCHEMA = "cogentia.embeddings.cache.v1";
const EMBEDDING_CACHE_ROW_SCHEMA = "cogentia.embedding.row.v1";

async function exportEmbeddingCache(ctx, options = {}) {
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
  const { db, path: dbPath } = opened;
  const outputPath = path.resolve(options.outputPath);
  const view = normalizeDaemonView(options.view || "") === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const profile = options.profile ? resolveEmbeddingProfile(ctx, options) : null;
  const provider = options.provider || profile?.provider || null;
  const model = options.model || profile?.model_name || null;
  const dimensions = Number(options.dimensions || profile?.dimensions || 0) || null;
  const requestedPolicy = profile?.policy || null;
  const limit = Number(options.limit || 0) || null;

  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
    if (!tables.includes("embeddings")) return { ok: false, error: "no_embeddings_table", path: dbPath };

    const state = tables.includes("index_state") ? readIndexState(db) : {};
    const policyExpr = db.prepare("PRAGMA table_info(embeddings)").all().some(c => c.name === "policy") ? "e.policy" : "NULL";
    const clauses = ["e.content_hash = c.content_hash"];
    const params = [];
    if (view !== FULL_VIEW) clauses.push("c.searchable_public = 1");
    clauses.push("length(c.text) >= 120");
    clauses.push("c.path NOT LIKE '%template%'");
    clauses.push("c.path NOT LIKE '%documents.md'");
    clauses.push("c.text NOT LIKE '%Backlinks *These documents link to this file:*%'");
    clauses.push("c.text NOT LIKE '%<!-- END_AUTO: backlinks -->%'");
    if (repo !== "all") { clauses.push("c.repo = ?"); params.push(repo); }
    if (provider) { clauses.push("e.provider = ?"); params.push(provider); }
    if (model) { clauses.push("e.model_name = ?"); params.push(model); }
    if (dimensions) { clauses.push("e.dimensions = ?"); params.push(dimensions); }
    if (requestedPolicy) { clauses.push(`${policyExpr} = ?`); params.push(requestedPolicy); }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const limitClause = limit ? "LIMIT ?" : "";
    const queryParams = [...params, ...(limit ? [limit] : [])];
    const count = db.prepare(`
      SELECT COUNT(*) AS count
      FROM embeddings e
      JOIN chunks c ON c.id = e.chunk_id
      ${where}
    `).get(...params)?.count || 0;

    const writer = await openEmbeddingCacheWriter(outputPath);
    const rowsHash = createHash("sha256");
    let exported = 0;
    try {
      await writer.writeJson({
        type: "manifest",
        schema: EMBEDDING_CACHE_SCHEMA,
        created_at: new Date().toISOString(),
        registry: ctx.configPath,
        index_hash: state.index_hash || "",
        indexing_policy_version: state.indexing_policy_version || "",
        view,
        repo,
        filters: {
          provider: provider || "",
          model_name: model || "",
          dimensions: dimensions || null,
        },
        row_count: count,
        note: "Embedding cache rows are reusable cache data. They contain vectors and hashes, not provider secrets or raw text.",
      });

      const rows = db.prepare(`
        SELECT e.content_hash, e.provider, e.model_name, e.dimensions, e.embedding, e.created_at, ${policyExpr} AS policy,
               c.repo, c.path, c.start_line, c.end_line, c.title, c.heading_path, c.role,
               c.visibility, c.searchable_public, c.github_url
        FROM embeddings e
        JOIN chunks c ON c.id = e.chunk_id
        ${where}
        ORDER BY e.provider, e.model_name, e.dimensions, e.content_hash, c.repo, c.path, c.start_line
        ${limitClause}
      `).all(...queryParams);

      for (const row of rows) {
        const record = embeddingCacheRecord(row);
        rowsHash.update(stableJson(record));
        await writer.writeJson(record);
        exported++;
      }
      const rows_hash = rowsHash.digest("hex");
      await writer.writeJson({ type: "summary", schema: EMBEDDING_CACHE_SCHEMA, rows: exported, rows_hash });
      await writer.close();
      return { ok: true, path: outputPath, source_index: dbPath, rows: exported, rows_hash, compressed: outputPath.endsWith(".gz"), view, repo };
    } catch (error) {
      await writer.close().catch(() => {});
      throw error;
    }
  } catch (error) {
    return { ok: false, path: outputPath, error: "embedding_cache_export_failed", message: error.message };
  } finally {
    closeIndexDatabase(db);
  }
}

async function planEmbeddingCacheImport(ctx, inputPath, options = {}) {
  return importEmbeddingCache(ctx, inputPath, { ...options, dryRun: true, planOnly: true });
}

async function importEmbeddingCache(ctx, inputPath, options = {}) {
  const dryRun = Boolean(options.dryRun || options.planOnly);
  const opened = await openIndexDatabase({ create: false, readOnly: dryRun });
  if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
  const { db, path: dbPath } = opened;
  const resolvedInput = path.resolve(inputPath);
  const filters = {
    provider: options.provider || "",
    model_name: options.model || "",
    dimensions: Number(options.dimensions || 0) || null,
  };
  const stats = {
    seen: 0,
    importable: 0,
    imported: 0,
    already_present: 0,
    missing_content_hash: 0,
    incompatible_existing: 0,
    skipped_by_filter: 0,
    invalid: 0,
  };
  const samples = {
    importable: [],
    missing_content_hash: [],
    incompatible_existing: [],
    invalid: [],
  };
  let manifest = null;
  let summary = null;
  const rowsHash = createHash("sha256");

  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
    const hasEmbeddings = tables.includes("embeddings");
    if (!dryRun) await ensureEmbeddingsTable(db);
    if (!dryRun) { db.exec("BEGIN IMMEDIATE"); ensureEmbeddingPolicyColumn(db); }
    const insert = dryRun
      ? null
      : db.prepare(`
        INSERT INTO embeddings
        (chunk_id, content_hash, provider, repo, path, start_line, end_line, embedding, model_name, dimensions, policy, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `);
    const chunksByHash = new Map();
    for (const chunk of db.prepare("SELECT id, content_hash, repo, path, start_line, end_line FROM chunks ORDER BY repo, path, start_line").all()) {
      const key = String(chunk.content_hash || "");
      if (!chunksByHash.has(key)) chunksByHash.set(key, []);
      chunksByHash.get(key).push(chunk);
    }
    const existingByChunkProfile = new Map();
    const spaces = new Map();
    const spaceKey = row => JSON.stringify([row.provider,row.model_name]);
    const identity = row => JSON.stringify([Number(row.dimensions),row.policy]);
    const rememberSpace = row => { const key=spaceKey(row); if (!spaces.has(key)) spaces.set(key,new Set()); spaces.get(key).add(identity(row)); };
    if (hasEmbeddings) {
      const policyExpr = db.prepare("PRAGMA table_info(embeddings)").all().some(c => c.name === "policy") ? "policy" : "NULL";
      for (const row of db.prepare(`SELECT chunk_id, content_hash, provider, model_name, dimensions, ${policyExpr} AS policy FROM embeddings`).all()) {
        existingByChunkProfile.set(embeddingCacheExistingKey(row.chunk_id, row.provider, row.model_name), row);
        rememberSpace(row);
      }
    }

    await readEmbeddingCache(inputPath, record => {
      if (record.type === "manifest") {
        manifest = record;
        return;
      }
      if (record.type === "summary") {
        summary = record;
        return;
      }
      if (record.type !== "embedding") return;
      stats.seen++;
      rowsHash.update(stableJson(record));

      const normalized = normalizeEmbeddingCacheRecord(record);
      if (!normalized.ok) {
        stats.invalid++;
        pushSample(samples.invalid, { reason: normalized.error, embedding_key: record.embedding_key || "" });
        return;
      }
      const row = normalized.row;
      if (!embeddingCacheRecordMatches(row, filters)) {
        stats.skipped_by_filter++;
        return;
      }
      const chunks = chunksByHash.get(row.content_hash) || [];
      if (!chunks.length) {
        stats.missing_content_hash++;
        pushSample(samples.missing_content_hash, { embedding_key: row.embedding_key, content_hash: row.content_hash });
        return;
      }
      for (const chunk of chunks) {
        const existingKey = embeddingCacheExistingKey(chunk.id, row.provider, row.model_name);
        const present = existingByChunkProfile.get(existingKey);
        const knownSpace = spaces.get(spaceKey(row));
        if ((knownSpace && (knownSpace.size !== 1 || !knownSpace.has(identity(row)))) || (present && (identity(present) !== identity(row) || present.content_hash !== row.content_hash))) {
          stats.incompatible_existing++;
          pushSample(samples.incompatible_existing, { embedding_key: row.embedding_key, repo: chunk.repo, path: chunk.path, existing_dimensions: present?.dimensions ?? null, incoming_dimensions: row.dimensions, existing_policy: present?.policy ?? null, incoming_policy: row.policy });
          continue;
        }
        if (present) {
          stats.already_present++;
          continue;
        }
        stats.importable++;
        pushSample(samples.importable, { embedding_key: row.embedding_key, repo: chunk.repo, path: chunk.path, start_line: chunk.start_line, end_line: chunk.end_line });
        if (!dryRun) {
          insert.run(
            chunk.id,
            row.content_hash,
            row.provider,
            chunk.repo,
            chunk.path,
            chunk.start_line,
            chunk.end_line,
            JSON.stringify(row.embedding),
            row.model_name,
            row.dimensions,
            row.policy
          );
          stats.imported++;
        }
        existingByChunkProfile.set(existingKey, row);
        rememberSpace(row);
      }
    });

    const rows_hash = rowsHash.digest("hex");
    if (!summary || summary.rows_hash !== rows_hash || summary.rows !== stats.seen || stats.invalid) throw new Error("embedding_cache_integrity_failed");
    if (!dryRun) db.exec("COMMIT");
    return {
      ok: true,
      dry_run: dryRun,
      plan_only: Boolean(options.planOnly),
      path: resolvedInput,
      target_index: dbPath,
      manifest: summarizeEmbeddingCacheManifest(manifest),
      summary,
      rows_hash,
      rows_hash_matches_summary: summary?.rows_hash ? summary.rows_hash === rows_hash : null,
      ...stats,
      samples,
    };
  } catch (error) {
    if (!dryRun) {
      try { db.exec("ROLLBACK"); stats.imported = 0; } catch {}
    }
    return { ok: false, path: resolvedInput, target_index: dbPath, error: "embedding_cache_import_failed", message: error.message, ...stats, samples };
  } finally {
    closeIndexDatabase(db);
  }
}

function embeddingCacheRecord(row) {
  const dimensions = Number(row.dimensions || 0) || 0;
  const base = {
    content_hash: String(row.content_hash || ""),
    provider: String(row.provider || "unknown"),
    model_name: String(row.model_name || "unknown"),
    dimensions,
    policy: row.policy ?? null,
  };
  return {
    type: "embedding",
    schema: EMBEDDING_CACHE_ROW_SCHEMA,
    embedding_key: embeddingCacheKey(base),
    ...base,
    source: {
      repo: String(row.repo || ""),
      path: String(row.path || ""),
      start_line: Number(row.start_line || 0) || 0,
      end_line: Number(row.end_line || 0) || 0,
      title: String(row.title || ""),
      heading_path: String(row.heading_path || ""),
      role: String(row.role || ""),
      visibility: String(row.visibility || ""),
      searchable_public: Boolean(row.searchable_public),
      github_url: String(row.github_url || ""),
    },
    created_at: String(row.created_at || ""),
    embedding: parseEmbeddingVector(row.embedding),
  };
}

function normalizeEmbeddingCacheRecord(record) {
  const provider = String(record.provider || "").trim();
  const model_name = String(record.model_name || record.model || "").trim();
  const dimensions = Number(record.dimensions || 0) || 0;
  const content_hash = String(record.content_hash || "").trim();
  const embedding = Array.isArray(record.embedding) ? record.embedding.map(Number) : [];
  if (!content_hash) return { ok: false, error: "missing_content_hash" };
  if (!provider) return { ok: false, error: "missing_provider" };
  if (!model_name) return { ok: false, error: "missing_model_name" };
  if (!dimensions || !Number.isInteger(dimensions)) return { ok: false, error: "invalid_dimensions" };
  if (embedding.length !== dimensions || embedding.some(value => !Number.isFinite(value))) return { ok: false, error: "invalid_embedding_vector" };
  const wirePolicy = Object.hasOwn(record, "policy") ? record.policy : embeddingCachePolicy({ provider, model_name, dimensions });
  const policy = record.policy ?? null;
  if (policy !== null && (typeof policy !== "string" || !policy.trim() || policy.length > 256)) return {ok:false,error:"invalid_embedding_policy"};
  const row = {
    embedding_key: String(record.embedding_key || embeddingCacheKey({ content_hash, provider, model_name, dimensions, policy: wirePolicy })),
    content_hash,
    provider,
    model_name,
    dimensions,
    policy,
    embedding,
  };
  const expectedKey = embeddingCacheKey({ ...row, policy: wirePolicy });
  if (row.embedding_key !== expectedKey) return { ok: false, error: "embedding_key_mismatch" };
  return { ok: true, row };
}

function embeddingCacheRecordMatches(row, filters = {}) {
  if (filters.provider && row.provider !== filters.provider) return false;
  if (filters.model_name && row.model_name !== filters.model_name) return false;
  if (filters.dimensions && row.dimensions !== filters.dimensions) return false;
  return true;
}

function embeddingCacheExistingKey(chunkId, provider, modelName) {
  return `${chunkId}\u0000${provider}\u0000${modelName}`;
}

function embeddingCachePolicy(row) {
  return `${row.provider || "unknown"}/${row.model_name || "unknown"}/${row.dimensions || "unknown"}`;
}

function embeddingCacheKey(row) {
  return sha256(stableJson({
    content_hash: row.content_hash,
    provider: row.provider,
    model_name: row.model_name,
    dimensions: row.dimensions,
    policy: Object.hasOwn(row,"policy") ? row.policy : embeddingCachePolicy(row),
  }));
}

async function cacheQueryEmbedding(ctx, payload, options = {}) {
  const query = normalizeContextQuery(options.query || payload.query || "");
  if (!query) return { ok: false, error: "missing_query", message: "Query text is required to cache a query embedding." };
  const provider = String(options.provider || payload.provider || "").trim();
  const model_name = String(options.modelName || options.model_name || payload.model_name || payload.model || "").trim();
  const dimensions = Number(options.dimensions || payload.dimensions || 0) || 0;
  if((payload.provider&&payload.provider!==provider)||(payload.model_name&&payload.model_name!==model_name)||
     (payload.dimensions&&Number(payload.dimensions)!==dimensions)||
     (options.policy&&payload.policy&&options.policy!==payload.policy))
    return {ok:false,error:"query_embedding_identity_mismatch"};
  const embedding = payload.query_embedding || payload.embedding;
  if (!provider) return { ok: false, error: "missing_provider" };
  if (!model_name) return { ok: false, error: "missing_model_name" };
  if (!dimensions || !Number.isInteger(dimensions)) return { ok: false, error: "invalid_dimensions" };
  if (!validSearchVector(embedding,dimensions)) {
    return { ok:false,error:"invalid_embedding_vector",dimensions,actual_dimensions:embedding?.length??null };
  }
  const policy = String(options.policy || payload.policy || queryEmbeddingCachePolicy({ provider, model_name, dimensions }));
  const query_hash = queryEmbeddingCacheHash(query);
  const opened = await openIndexDatabase({ create: false });
  if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
  const { db, path: dbPath } = opened;
  try {
    await ensureQueryEmbeddingsTable(db);
    const source = String(options.source || payload.source || "continuation").slice(0, 80) || "continuation";
    const metadata = stableJson({
      continuation_id: payload.continuation_id || "",
      decision: payload.decision || "",
      reason: payload.reason || "",
    });
    storeQueryEmbedding(db,{query,provider,model_name,dimensions,policy,embedding,source,metadata});
    checkpointIndexDatabase(db);
    return {
      ok: true,
      cached: true,
      path: dbPath,
      query_hash,
      provider,
      model_name,
      dimensions,
      policy,
      source,
    };
  } catch (error) {
    return { ok: false, error: "query_embedding_cache_failed", message: error.message };
  } finally {
    closeIndexDatabase(db);
  }
}

async function loadCachedQueryEmbedding(ctx, query, target, options = {}) {
  const q = normalizeContextQuery(query);
  const provider = String(target.provider || "").trim();
  const model_name = String(target.model_name || "").trim();
  const dimensions = Number(target.dimensions || 0) || 0;
  if (!q || !provider || !model_name || !dimensions) return { ok: false, error: "invalid_query_embedding_target" };
  if (options.db) return loadCachedQueryEmbeddingFromDb(options.db, q, target);
  return withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
    const { db } = opened;
    try {
      return loadCachedQueryEmbeddingFromDb(db, q, target);
    } finally {
      closeIndexDatabase(db);
    }
  });
}

function loadCachedQueryEmbeddingFromDb(db, q, target) {
  const provider = String(target.provider || "").trim();
  const model_name = String(target.model_name || "").trim();
  const dimensions = Number(target.dimensions || 0) || 0;
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='query_embeddings'").get();
  if (!table) return { ok: false, error: "query_embedding_cache_miss" };
  const policy = target.policy || queryEmbeddingCachePolicy({ provider, model_name, dimensions });
  const query_hash = queryEmbeddingCacheHash(q);
  const row = db.prepare(`
    SELECT embedding, source, created_at, policy
    FROM query_embeddings
    WHERE query_hash = ? AND provider = ? AND model_name = ? AND dimensions = ? AND policy = ?
    LIMIT 1
  `).get(query_hash, provider, model_name, dimensions, policy);
  if (!row) return { ok: false, error: "query_embedding_cache_miss", query_hash, provider, model_name, dimensions, policy };
  if(policy==="cloudflare-gemma2-public-search-v1"&&
     !["governed-public-query-v1","public-reality-test-338"].includes(row.source))
    return {ok:false,error:"query_embedding_cache_unqualified",query_hash,provider,model_name,dimensions,policy};

  let embedding;
  try {embedding=JSON.parse(row.embedding)} catch {embedding=null}
  if (!validSearchVector(embedding,dimensions)) {
    return { ok: false, error: "query_embedding_cache_invalid", query_hash, provider, model_name, dimensions };
  }
  return {
    ok: true,
    query_hash,
    provider,
    model_name,
    dimensions,
    policy: row.policy,
    source: row.source,
    created_at: row.created_at,
    embedding,
  };
}

async function cacheSemanticQueryResults(ctx, queryCache, searchResult, options = {}) {
  if (!queryCache?.ok || !searchResult?.ok) return { ok:false,error:"invalid_semantic_result_cache_input" };
  // Document revision alone does not establish embedding or ranking revision.
  // Keep the existing table for future migration; do not write uncertified ranks.
  return {ok:false,error:"semantic_result_cache_requires_embedding_revision"};
}

async function loadCachedSemanticQueryResults(ctx, query, target, options = {}) {
  const q = normalizeContextQuery(query);
  const provider = String(target.provider || "").trim();
  const model_name = String(target.model_name || "").trim();
  const dimensions = Number(target.dimensions || 0) || 0;
  if (!q || !provider || !model_name || !dimensions) return { ok: false, error: "invalid_semantic_result_cache_target" };
  if (options.db) return loadCachedSemanticQueryResultsFromDb(options.db, q, target, options);
  return withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
    const { db } = opened;
    try {
      return loadCachedSemanticQueryResultsFromDb(db, q, target, options);
    } finally {
      closeIndexDatabase(db);
    }
  });
}

function loadCachedSemanticQueryResultsFromDb(db, q, target, options = {}) {
  // A legacy cache can be wrong even with unchanged document hash and row count.
  return {ok:false,error:"semantic_result_cache_requires_embedding_revision"};
}

function queryEmbeddingCachePolicy(row) {
  return embeddingCachePolicy(row);
}

function queryEmbeddingCacheHash(query) {
  return sha256(normalizeContextQuery(query));
}

function parseEmbeddingVector(value) {
  if (Array.isArray(value)) return value.map(Number);
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map(Number) : [];
  } catch {
    return [];
  }
}

async function openEmbeddingCacheWriter(outputPath) {
  ensureDir(path.dirname(outputPath));
  const file = fs.createWriteStream(outputPath);
  await waitForWritableOpen(file);
  const stream = outputPath.endsWith(".gz") ? createGzip() : null;
  const target = stream || file;
  if (stream) stream.pipe(file);
  return {
    async writeJson(value) {
      const line = `${JSON.stringify(value)}\n`;
      if (!target.write(line)) await once(target, "drain");
    },
    async close() {
      target.end();
      await finished(target);
      if (stream) await finished(file);
    },
  };
}

async function waitForWritableOpen(stream) {
  if (stream.fd != null) return;
  await Promise.race([
    once(stream, "open"),
    once(stream, "error").then(([error]) => { throw error; }),
  ]);
}

async function readEmbeddingCache(inputPath, onRecord) {
  const resolved = path.resolve(inputPath);
  let input = fs.createReadStream(resolved, { encoding: inputPath.endsWith(".gz") ? undefined : "utf8" });
  if (inputPath.endsWith(".gz")) input = input.pipe(createGunzip()).setEncoding("utf8");
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  let lineNumber = 0;
  for await (const line of rl) {
    lineNumber++;
    const clean = line.trim();
    if (!clean) continue;
    let record;
    try {
      record = JSON.parse(clean);
    } catch (error) {
      throw new Error(`Invalid JSONL at line ${lineNumber}: ${error.message}`);
    }
    await onRecord(record, lineNumber);
  }
}

function summarizeEmbeddingCacheManifest(manifest) {
  if (!manifest) return null;
  return {
    schema: manifest.schema || "",
    created_at: manifest.created_at || "",
    index_hash: manifest.index_hash || "",
    view: manifest.view || "",
    repo: manifest.repo || "",
    filters: manifest.filters || {},
    row_count: manifest.row_count ?? null,
  };
}

function pushSample(list, value, limit = 8) {
  if (list.length < limit) list.push(value);
}

function inspectVectorCacheHealth(db, state = null, knownTables = null) {
  const tables=knownTables||db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
  if(!tables.includes("embeddings"))return {ok:true,status:"not_required",built:false,embedding_rows:0,indexes:[],warnings:[]};
  const embedding_rows=Number(db.prepare("SELECT count(*) n FROM embeddings").get().n);
  if(!embedding_rows)return {ok:true,status:"not_required",built:false,embedding_rows,indexes:[],warnings:[]};
  const status=qualifiedVecStatus(db);
  return {...status,built:status.qualified_for_search,embedding_rows,
    warnings:status.ok?[]:["Qualified public vector projection "+status.status+"; exact fallback retained."]};
}

async function vecEmbeddingsStatus(ctx) {
  const opened=await openIndexDatabase({create:false,readOnly:true,loadVec:true});
  if(!opened.ok)return {ok:false,available:false,path:opened.path,error:opened.code||opened.error};
  try{
    const version=opened.db.prepare("SELECT vec_version() AS version").get()?.version;
    const status=qualifiedVecStatus(opened.db);
    return {...status,ok:true,available:true,path:opened.path,sqlite_vec_version:version,
      built:status.qualified_for_search,search_status:status.status};
  }finally{closeIndexDatabase(opened.db)}
}

async function rebuildVecEmbeddings(ctx, options = {}) {
  const opened=await openIndexDatabase({create:false,loadVec:true});
  if(!opened.ok)return {ok:false,available:false,path:opened.path,error:opened.code||opened.error};
  try{
    const result=rebuildQualifiedVec(opened.db,options);
    if(result.ok&&result.rebuilt?.length)checkpointIndexDatabase(opened.db);
    return {...result,available:true,path:opened.path};
  }finally{closeIndexDatabase(opened.db)}
}

// Semantic search using cosine similarity on stored embeddings
async function semanticSearch(ctx, query, options = {}) {
  const q = normalizeContextQuery(query);
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const limit = boundedInteger(options.limit, 10, 1, 50);
  const embeddingProfile = resolveEmbeddingProfile(ctx, options);

  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) return { ok: false, error: opened.code, query: q, mode: "semantic" };
  const { db } = opened;

  try {
    const hasEmbeddings = db.prepare("SELECT count(*) as count FROM embeddings").get();
    if (!hasEmbeddings || hasEmbeddings.count === 0) {
      closeIndexDatabase(db);
      return {
        ok: false,
        error: "no_embeddings",
        query: q,
        mode: "semantic",
        message: "No embeddings indexed. Run: cogentia.js embeddings index",
      };
    }

    // Emit a continuation for query embedding
    closeIndexDatabase(db);
    return emitContinuation(ctx, {
      kind: "semantic-search",
      title: `Semantic search for "${q}"`,
      question: `Generate a vector embedding for the query "${q}" using ${describeEmbeddingProfile(embeddingProfile)} and return it for semantic similarity search against ${hasEmbeddings.count} indexed chunks. ${describeEmbeddingCredentials(embeddingProfile)}`,
      priority: 1,
      dedupe_key: `semantic-${q.slice(0, 50)}-${embeddingProfile.provider}-${embeddingProfile.model_name}`,
      subject: { repo, path: "" },
      context: {
        query: q,
        query_hash: queryEmbeddingCacheHash(q),
        view,
        repo,
        limit,
        indexed_count: hasEmbeddings.count,
        embedding_profile: embeddingProfile,
      },
      expected_response: {
        format: "json",
        required: ["query_embedding", "model_name", "dimensions"],
        schema: {
          query_embedding: "number[]",
          provider: "string",
          model_name: "string",
          dimensions: "integer",
        },
      },
    });
  } catch (e) {
    closeIndexDatabase(db);
    return { ok: false, error: "semantic_search_failed", query: q, mode: "semantic", ...(view === FULL_VIEW ? { message: e.message } : {}) };
  }
}

// Execute semantic search with provided query embedding
async function semanticSearchWithEmbedding(ctx, queryEmbedding, options = {}) {
  const q = normalizeContextQuery(options.query || "");
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const limit = boundedInteger(options.limit, 10, 1, 50);
  const provider = options.provider || null;
  const model_name = options.modelName || options.model_name || null;
  const dimensions = Number(options.dimensions || queryEmbedding?.length || 0);
  const policy = options.policy ?? null;
  const fail=error=>({ok:false,error,query:q,mode:"semantic"});
  if(!validSearchVector(queryEmbedding,dimensions))return fail("invalid_query_embedding_vector");
  return withIndexDatabaseLock(async()=>{
    const useVec=!options.disableVec&&view!==FULL_VIEW;
    let opened=await openIndexDatabase({create:false,readOnly:true,loadVec:useVec});
    if(!opened.ok&&useVec&&!options.requireVec)opened=await openIndexDatabase({create:false,readOnly:true});
    if(!opened.ok)return fail(opened.code||"index_unavailable");
    const {db}=opened;
    try{
      const args={provider,model_name,dimensions,policy,publicOnly:view!==FULL_VIEW,repo,limit};
      const selected=searchSemanticSnapshot(db,queryEmbedding,args,{accelerate:useVec&&opened.vecLoaded,requireVec:options.requireVec});
      if(!selected.ok)return fail(selected.error);
      const {rows,...evidence}=selected;
      const results=rows.map(({chunk_id,text,...row})=>({
        ...row,
        id:contextSourceId(row),
        fragment_id:contextFragmentId(row),
        snippet:text?text.slice(0,200).replace(/\n/g," ")+"...":"",
        github_url:row.github_url?row.github_url+"#L"+row.start_line+"-L"+row.end_line:"",
        ...(options.includeText?{text}:{}),
      }));
      return {...evidence,query:q,mode:"semantic",view,repo,count:results.length,results,retrieval_backend:selected.retrieval_backend,
        warnings:[selected.retrieval_backend==="sqlite-vec"?"Semantic retrieval used qualified sqlite-vec candidates with exact cosine re-ranking.":"Semantic retrieval used exact cosine scan ("+selected.vec_fallback+").",
          ...(!selected.coverage_complete?["Embedding coverage is partial ("+selected.examined+"/"+selected.eligible_chunks+")."]:[])]};
    }catch(error){return {...fail("semantic_search_failed"),...(view===FULL_VIEW?{message:error.message}:{})};}
    finally{closeIndexDatabase(db);}
  });
}

async function semanticSearchWithVecEmbedding(ctx, queryEmbedding, options = {}) {
  return semanticSearchWithEmbedding(ctx,queryEmbedding,{...options,requireVec:true});
}

async function benchmarkSemanticRetrieval(ctx, options = {}) {
  const query = normalizeContextQuery(options.query || "");
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const limit = boundedInteger(options.limit, 10, 1, 50);
  const iterations = boundedInteger(options.iterations, 5, 1, 25);
  if (!query) return { ok: false, error: "missing_query", message: "Use --query <cached query text>." };

  const target = await preferredContextEmbeddingTarget(ctx, { view, repo });
  if (!target.ok) return { ok: false, error: target.error, query, view, repo };
  const queryCache = await loadCachedQueryEmbedding(ctx, query, target);
  if (!queryCache.ok) {
    return {
      ok: false,
      error: queryCache.error || "query_embedding_cache_miss",
      query,
      view,
      repo,
      target,
      message: "Benchmark requires an existing cached query embedding; it will not call an embedding provider.",
    };
  }

  const trials = [];
  trials.push(await measureSemanticStrategy("ranked-result-cache", iterations, async () => {
    return await loadCachedSemanticQueryResults(ctx, query, target, { view, repo, limit, mode: "semantic" });
  }));
  trials.push(await measureSemanticStrategy("sqlite-vec", iterations, async () => {
    return await semanticSearchWithVecEmbedding(ctx, queryCache.embedding, {
      query,
      view,
      repo,
      limit,
      provider: queryCache.provider,
      modelName: queryCache.model_name,
      dimensions: queryCache.dimensions,
      policy: queryCache.policy,
    });
  }));
  trials.push(await measureSemanticStrategy("javascript-scan", iterations, async () => {
    return await semanticSearchWithEmbedding(ctx, queryCache.embedding, {
      query,
      view,
      repo,
      limit,
      provider: queryCache.provider,
      modelName: queryCache.model_name,
      dimensions: queryCache.dimensions,
      policy: queryCache.policy,
      disableVec: true,
    });
  }));

  return {
    ok: trials.some(trial => trial.ok),
    query,
    view,
    repo,
    limit,
    iterations,
    target: {
      provider: target.provider,
      model_name: target.model_name,
      dimensions: target.dimensions,
      count: target.count,
    },
    query_cache: {
      ok: true,
      query_hash: queryCache.query_hash,
      provider: queryCache.provider,
      model_name: queryCache.model_name,
      dimensions: queryCache.dimensions,
      policy: queryCache.policy,
    },
    trials,
    warnings: trials.flatMap(trial => trial.warnings || []),
  };
}

async function measureSemanticStrategy(name, iterations, fn) {
  const samples_ms = [];
  let last = null;
  for (let i = 0; i < iterations; i++) {
    const start = process.hrtime.bigint();
    const result = await fn();
    const elapsed = Number(process.hrtime.bigint() - start) / 1_000_000;
    samples_ms.push(Number(elapsed.toFixed(3)));
    last = result;
  }
  const ok = Boolean(last?.ok);
  const sorted = [...samples_ms].sort((a, b) => a - b);
  const avg = samples_ms.reduce((sum, value) => sum + value, 0) / Math.max(1, samples_ms.length);
  return {
    name,
    ok,
    error: ok ? "" : (last?.error || "strategy_failed"),
    count: Number(last?.count || 0),
    min_ms: sorted[0] ?? 0,
    avg_ms: Number(avg.toFixed(3)),
    max_ms: sorted[sorted.length - 1] ?? 0,
    samples_ms,
    first_result: last?.results?.[0]?.id || "",
    warnings: last?.warnings || [],
  };
}

async function contextSearch(ctx, query, options = {}) {
  const q = normalizeContextQuery(query);
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const mode = String(options.mode || "keyword").toLowerCase();
  if (!q) return { ok: false, error: "missing_query", query: q };
  if (mode === "semantic") {
    return await contextSemanticSearch(ctx, q, { ...options, view, mode: "semantic" });
  }
  if (!new Set(["keyword", "hybrid"]).has(mode)) {
    return { ok: false, error: "invalid_mode", query: q, mode, available_modes: ["keyword", "hybrid", "semantic"] };
  }
  if (mode === "hybrid") {
    const semantic = await contextSemanticSearch(ctx, q, { ...options, view, mode: "hybrid" });
    if (semantic.ok && semantic.results.length) return semantic;
    const fallback = await contextKeywordSearch(ctx, q, { ...options, view, mode: "hybrid" });
    if (fallback.ok) {
      return {
        ...fallback,
        mode: "hybrid",
        warnings: [
          `Semantic retrieval unavailable; fell back to keyword search (${semantic.error || "no_semantic_results"}).`,
          ...fallback.warnings,
        ],
      };
    }
    return semantic.ok ? fallback : semantic;
  }
  return await contextKeywordSearch(ctx, q, { ...options, view, mode });
}

async function contextSemanticSearch(ctx, q, options = {}) {
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const limit = boundedInteger(options.limit, 10, 1, 50);
  const mode = options.mode || "semantic";
  const bootstrap = await withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (!opened.ok) return { ok: false, error: opened.code, query: q, mode, code: opened.code };
    const { db } = opened;
    try {
      const target = resolvePreferredContextEmbeddingTargetFromDb(db, { view, repo });
      if (!target.ok) return { ok: false, error: target.error, query: q, mode, warnings: target.warnings || [] };
      const cachedSemanticResults = await loadCachedSemanticQueryResults(ctx, q, target, {
        ...options, view, repo, limit, mode, db,
      });
      if (cachedSemanticResults.ok) return { done: true, result: cachedSemanticResults };
      const cachedQueryEmbedding = await loadCachedQueryEmbedding(ctx, q, target, { db });
      return { done: false, target, cachedSemanticResults, cachedQueryEmbedding };
    } finally {
      closeIndexDatabase(db);
    }
  });
  if (bootstrap.done) return bootstrap.result;
  if (!bootstrap.target) return bootstrap;
  const { target, cachedSemanticResults, cachedQueryEmbedding } = bootstrap;
  if (cachedQueryEmbedding.ok) {
    const result = await semanticSearchWithEmbedding(ctx, cachedQueryEmbedding.embedding, {
      ...options,
      query: q,
      view,
      repo,
      limit,
      provider: cachedQueryEmbedding.provider,
      modelName: cachedQueryEmbedding.model_name,
      dimensions: cachedQueryEmbedding.dimensions,
      policy: cachedQueryEmbedding.policy,
    });
    if (!result.ok) return result;
    return {
      ...result,
      mode: options.mode || "semantic",
      query_hash: cachedQueryEmbedding.query_hash,
      warnings: [
        ...(cachedSemanticResults.error ? [`Semantic ranked-result cache miss (${cachedSemanticResults.error}).`] : []),
        `Semantic retrieval used cached query embedding ${cachedQueryEmbedding.provider}/${cachedQueryEmbedding.model_name} (${cachedQueryEmbedding.dimensions}d).`,
        ...result.warnings,
      ],
    };
  }
  // Procedural Occam: an optional ranking improvement is not a standing
  // obligation. The public read surface must not persist a visitor query,
  // independent of provider or embedding space. A qualified, explicit
  // semantic demand is a separate act; hybrid falls back without emitting.
  if(view!==FULL_VIEW)
    return {ok:false,error:"semantic_query_requires_admission",continuation_emitted:false,
      query:q,mode,warnings:["Compatible query vector unavailable; use governed semantic search with explicit disclosure or keyword retrieval."]};
  if(mode==="hybrid")
    return {ok:false,error:"semantic_query_cache_miss",continuation_emitted:false,
      query:q,mode,warnings:["Optional semantic ranking unavailable; use keyword retrieval or explicitly request semantic work."]};
  // Preserve explicit semantic demand on the authorized full-view surface.
  // Never call a provider inline; fulfil through the existing governed path.
  const emitted = emitSemanticSearchContinuation(ctx, q, {
    target,
    view,
    repo,
    limit,
    mode: options.mode || "semantic",
  });
  const ctn = emitted?.continuation || null;
  return {
    ok: false,
    error: "semantic_continuation_required",
    continuation_emitted: Boolean(ctn?.id),
    continuation_id: ctn?.id || null,
    continuation: view === FULL_VIEW ? ctn : ctn ? {
      id: ctn.id,
      kind: ctn.kind,
      title: ctn.title,
      resume: ctn.resume,
      expected_response: ctn.expected_response,
    } : null,
    query: q,
    mode: options.mode || "semantic",
    warnings: [
      `Query embedding cache miss for ${target.provider}/${target.model_name} (${target.dimensions}d); emitted semantic-search continuation (IoC). Fulfill with embeddings search-with or a worker, then retry. Hybrid mode falls back to keyword.`,
      ...(cachedSemanticResults.error ? [`Semantic ranked-result cache miss (${cachedSemanticResults.error}).`] : []),
    ],
  };
}

function emitSemanticSearchContinuation(ctx, q, options = {}) {
  const target = options.target || {};
  const provider = target.provider || DEFAULT_EMBEDDING_PROFILES.openai.provider;
  const modelName = target.model_name || DEFAULT_EMBEDDING_PROFILES.openai.model_name;
  const dimensions = Number(target.dimensions || DEFAULT_EMBEDDING_PROFILES.openai.dimensions || 0) || null;
  const embeddingProfile = {
    provider,
    model_name: modelName,
    ...(dimensions ? { dimensions } : {}),
    ...(target.policy ? { policy:target.policy } : {}),
  };
  return emitContinuation(ctx, {
    kind: "semantic-search",
    title: `Semantic search for "${q}"`,
    question: `Generate a vector embedding for the query "${q}" using ${describeEmbeddingProfile(embeddingProfile)} and return it for semantic similarity search against ${target.count || "the"} indexed chunks.`,
    priority: 1,
    dedupe_key: `semantic-${sha256(stableJson({q,provider,modelName,dimensions,policy:target.policy??null,repo:options.repo||"all",view:options.view||PUBLIC_VIEW}))}`,
    subject: { repo: options.repo || "all", path: "" },
    context: {
      query: q,
      query_hash: queryEmbeddingCacheHash(q),
      view: options.view || PUBLIC_VIEW,
      repo: options.repo || "all",
      limit: options.limit || 10,
      mode: options.mode || "semantic",
      indexed_count: target.count || null,
      embedding_profile: embeddingProfile,
    },
    expected_response: {
      format: "json",
      required: ["query_embedding", "model_name", "dimensions"],
      schema: {
        query_embedding: "number[]",
        provider: "string",
        model_name: "string",
        dimensions: "integer",
      },
    },
  });
}

function resolvePreferredContextEmbeddingTargetFromDb(db, options = {}) {
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='embeddings'").all();
  if (!tables.length) return { ok: false, error: "no_embeddings_table" };
  const publicClause = view === FULL_VIEW ? "" : "AND c.searchable_public = 1";
  const repoClause = repo === "all" ? "" : "AND c.repo = ?";
  const explicitProfile=Boolean(process.env.COGENTIA_QUERY_EMBEDDING_MODEL||process.env.COGENTIA_EMBEDDING_MODEL||
    process.env.COGENTIA_QUERY_EMBEDDING_PROVIDER||process.env.COGENTIA_EMBEDDINGS_PROVIDER||
    process.env.COGENTIA_QUERY_EMBEDDING_DIMENSIONS||process.env.COGENTIA_EMBEDDING_DIMENSIONS);
  if(view!==FULL_VIEW&&!explicitProfile&&db.prepare("PRAGMA table_info(embeddings)").all().some(c=>c.name==="policy")){
    const gemma=db.prepare(`SELECT e.provider,e.model_name,e.dimensions,e.policy,COUNT(*) AS count
      FROM embeddings e JOIN chunks c ON c.id=e.chunk_id AND c.content_hash=e.content_hash
      WHERE c.searchable_public=1 ${repoClause} AND e.provider='cloudflare'
      AND e.model_name='@cf/google/embeddinggemma-2' AND e.dimensions=768
      AND e.policy='cloudflare-gemma2-public-search-v1' GROUP BY e.provider,e.model_name,e.dimensions,e.policy`)
      .get(...(repo!=="all"?[repo]:[]));
    if(gemma){
      const conflict=db.prepare("SELECT 1 FROM embeddings WHERE provider=? AND model_name=? AND (dimensions<>? OR policy IS NOT ?) LIMIT 1")
        .get(gemma.provider,gemma.model_name,gemma.dimensions,gemma.policy);
      return conflict?{ok:false,error:"ambiguous_embedding_policy"}:{ok:true,...gemma};
    }
  }
  const preferredProfile = DEFAULT_EMBEDDING_PROFILES.openai;
  const preferredModel = process.env.COGENTIA_QUERY_EMBEDDING_MODEL || process.env.COGENTIA_EMBEDDING_MODEL || preferredProfile.model_name || "";
  const preferredProvider = process.env.COGENTIA_QUERY_EMBEDDING_PROVIDER || process.env.COGENTIA_EMBEDDINGS_PROVIDER || preferredProfile.provider || "";
  const preferredDimensions = Number(process.env.COGENTIA_QUERY_EMBEDDING_DIMENSIONS || process.env.COGENTIA_EMBEDDING_DIMENSIONS || preferredProfile.dimensions || 0) || 0;
  const preferredClause = [
    preferredProvider ? "AND e.provider = ?" : "",
    preferredModel ? "AND e.model_name = ?" : "",
    preferredDimensions ? "AND e.dimensions = ?" : "",
  ].filter(Boolean).join(" ");
  const preferredParams = [
    ...(repo !== "all" ? [repo] : []),
    ...(preferredProvider ? [preferredProvider] : []),
    ...(preferredModel ? [preferredModel] : []),
    ...(preferredDimensions ? [preferredDimensions] : []),
  ];
  const hasPolicy=db.prepare("PRAGMA table_info(embeddings)").all().some(c=>c.name==="policy");
  const policyExpr=hasPolicy?"e.policy":"NULL";
  const target = db.prepare(`
    SELECT e.provider, e.model_name, e.dimensions, MIN(${policyExpr}) AS policy, COUNT(*) AS count
    FROM embeddings e
    JOIN chunks c ON e.chunk_id = c.id
    WHERE e.content_hash=c.content_hash ${publicClause} ${repoClause} ${preferredClause}
    GROUP BY e.provider, e.model_name, e.dimensions
    ORDER BY count DESC, e.provider, e.model_name
    LIMIT 1
  `).get(...preferredParams) || db.prepare(`
    SELECT e.provider, e.model_name, e.dimensions, MIN(${policyExpr}) AS policy, COUNT(*) AS count
    FROM embeddings e
    JOIN chunks c ON e.chunk_id = c.id
    WHERE e.content_hash=c.content_hash ${publicClause} ${repoClause}
    GROUP BY e.provider, e.model_name, e.dimensions
    ORDER BY count DESC, e.provider, e.model_name
    LIMIT 1
  `).get(...(repo !== "all" ? [repo] : []));
  if (!target) return { ok: false, error: "no_matching_embeddings" };
  if(hasPolicy){
    const conflict=db.prepare("SELECT 1 FROM embeddings WHERE provider=? AND model_name=? AND (dimensions<>? OR policy IS NOT ?) LIMIT 1").get(target.provider,target.model_name,target.dimensions,target.policy);
    if(conflict)return {ok:false,error:"ambiguous_embedding_policy"};
  }
  return { ok: true, ...target };
}

async function preferredContextEmbeddingTarget(ctx, options = {}) {
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const repo = String(options.repo || "all");
  const cacheKey = `${view}:${repo}`;
  const cached = cachedEmbeddingTargets.get(cacheKey);
  if (cached && Date.now() - cached.at < EMBEDDING_TARGET_CACHE_MS) return cached.value;
  const value = await withIndexDatabaseLock(async () => {
    const opened = await openIndexDatabase({ create: false, readOnly: true });
    if (!opened.ok) return { ok: false, error: opened.error || opened.code };
    const { db } = opened;
    try {
      return resolvePreferredContextEmbeddingTargetFromDb(db, options);
    } finally {
      closeIndexDatabase(db);
    }
  });
  if (value?.ok) cachedEmbeddingTargets.set(cacheKey, { at: Date.now(), value });
  return value;
}

async function createQueryEmbedding(query, target) {
  const payload = {
    model: process.env.COGENTIA_QUERY_EMBEDDING_MODEL || target.model_name,
    input: query,
    dimensions: target.dimensions,
  };
  const response = await createAiRouterClient().embeddings(payload);
  if (!response.ok) return response;
  const embedding = response.body?.data?.[0]?.embedding;
  if (!Array.isArray(embedding)) {
    return { ok: false, error: "invalid_embedding_response", message: "AI router did not return data[0].embedding" };
  }
  return { ok: true, embedding };
}

async function contextKeywordSearch(ctx, q, options = {}) {
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const mode = String(options.mode || "keyword").toLowerCase();
  return withIndexDatabaseLock(async () => {
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code, query: q };
  const { db } = opened;
  try {
    const ftsQuery = ftsQueryFromText(q);
    if (!ftsQuery) return { ok: false, error: "empty_fts_query", query: q };
    const repo = String(options.repo || "all");
    const limit = boundedInteger(options.limit, 10, 1, 50);
    const includeNonPublic = view === FULL_VIEW ? 1 : 0;
    const rows = db.prepare(`
      SELECT
        c.repo, c.path, c.title, c.heading_path, c.start_line, c.end_line,
        c.content_hash, c.text, snippet(chunks_fts, -1, '[', ']', '...', 24) AS snippet,
        bm25(chunks_fts) AS raw_rank, c.role, c.visibility, c.public_presence,
        c.github_url, c.searchable_public
      FROM chunks_fts
      JOIN chunks c ON c.id = chunks_fts.chunk_id
      WHERE chunks_fts MATCH ?
        AND (? = 1 OR c.searchable_public = 1)
        AND (? = 'all' OR c.repo = ?)
      ORDER BY raw_rank, c.repo, c.path, c.start_line
      LIMIT ?
    `).all(ftsQuery, includeNonPublic, repo, repo, Math.min(limit * 3, 150));
    const maxRelevance = Math.max(...rows.map(row => Math.abs(Number(row.raw_rank) || 0)), 1e-9);
    const terms = contextQueryTerms(q);
    const ranked = rows.map(row => {
      const base = 0.7 * (Math.abs(Number(row.raw_rank) || 0) / maxRelevance);
      const boosts = contextMetadataBoosts(row, terms, repo, mode);
      return {
        id: contextSourceId(row),
        fragment_id: contextFragmentId(row),
        repo: row.repo,
        path: row.path,
        title: row.title,
        heading_path: row.heading_path,
        start_line: row.start_line,
        end_line: row.end_line,
        role: row.role,
        visibility: row.visibility,
        score: Number(Math.min(1, base + boosts.total).toFixed(6)),
        github_url: row.github_url ? `${row.github_url}#L${row.start_line}-L${row.end_line}` : "",
        snippet: row.snippet,
        ...(options.includeText ? { text: row.text } : {}),
        _raw_rank: Number(row.raw_rank) || 0,
        _reasons: ["matched_terms", ...boosts.reasons],
      };
    }).sort((a, b) => b.score - a.score || a._raw_rank - b._raw_rank || a.id.localeCompare(b.id));
    const results = ranked.slice(0, limit).map(({ _raw_rank, _reasons, ...result }) => result);
    const state = readIndexState(db);
    return {
      ok: true,
      query: q,
      mode,
      view,
      count: results.length,
      results,
      index_hash: state.index_hash || "",
      schema_version: state.schema_version || INDEX_SCHEMA_VERSION,
      warnings: [],
    };
  } catch (e) {
    return { ok: false, error: "context_search_failed", ...(view === FULL_VIEW ? { message: e.message } : {}), query: q };
  } finally {
    closeIndexDatabase(db);
  }
  });
}

async function contextPackBatch(ctx, queries, options = {}) {
  const list = Array.isArray(queries)
    ? queries.map(item => normalizeContextQuery(item)).filter(Boolean)
    : [];
  if (!list.length) return { ok: false, error: "missing_queries", queries: [] };
  return withIndexDatabaseLock(async () => {
    const packs = [];
    for (const query of list) {
      const pack = await contextPack(ctx, query, { ...options, _batchSession: true });
      packs.push({ query, ...pack });
      if (!pack.ok) break;
    }
    return {
      ok: true,
      strategy: "context-pack-batch-v1",
      mode: options.mode || "keyword",
      view: normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW,
      count: packs.length,
      packs,
    };
  });
}

async function contextPack(ctx, query, options = {}) {
  const q = normalizeContextQuery(query);
  const budget = boundedInteger(options.budget, DEFAULT_CONTEXT_BUDGET, 256, MAX_CONTEXT_BUDGET);
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  const search = await contextSearch(ctx, q, { ...options, view, includeText: true });
  if (!search.ok) return search;
  let indexHash = search.index_hash || "";
  let schemaVersion = search.schema_version || INDEX_SCHEMA_VERSION;
  if (!indexHash) {
    const meta = await withIndexDatabaseLock(async () => {
      const opened = await openIndexDatabase({ create: false, readOnly: true });
      if (!opened.ok) return { index_hash: "", schema_version: INDEX_SCHEMA_VERSION };
      try {
        return readIndexMetaFromDb(opened.db);
      } finally {
        closeIndexDatabase(opened.db);
      }
    });
    indexHash = meta.index_hash || "";
    schemaVersion = meta.schema_version || INDEX_SCHEMA_VERSION;
  }
  const context = [];
  const sources = [];
  const warnings = [...search.warnings];
  let used = 0;
  for (const result of search.results) {
    if (used >= budget) break;
    const available = budget - used;
    const originalText = result.text || "";
    const originalEstimate = estimateTokens(originalText);
    let text = originalText;
    let endLine = result.end_line;
    if (originalEstimate > available) {
      text = truncateToTokenBudget(originalText, available);
      if (!text) continue;
      endLine = result.start_line + (text.match(/\n/g) || []).length;
      warnings.push(`Context truncated to budget at ${result.repo}:${result.path}#L${result.start_line}.`);
    }
    const estimate = estimateTokens(text);
    const sourceId = `${result.repo}:${result.path}#L${result.start_line}-L${endLine}`;
    sources.push({
      source_id: sourceId,
      repo: result.repo,
      path: result.path,
      title: result.title,
      heading_path: result.heading_path,
      start_line: result.start_line,
      end_line: endLine,
      role: result.role,
      visibility: result.visibility,
      github_url: result.github_url ? `${result.github_url.replace(/#.*$/, "")}#L${result.start_line}-L${endLine}` : "",
    });
    context.push({ source_id: sourceId, text });
    used += estimate;
  }
  const queryHash = sha256(q);
  const logical = {
    query: q,
    repo: options.repo || "all",
    mode: options.mode || "keyword",
    view,
    budget,
    retrieval_policy_version: CONTEXT_RETRIEVAL_POLICY_VERSION,
    index_hash: indexHash,
    retrieval: summarizeContextRetrieval(search, options.mode || "keyword"),
    sources,
    context,
  };
  return {
    ok: true,
    query: q,
    strategy: CONTEXT_RETRIEVAL_POLICY_VERSION,
    retrieval_policy_version: CONTEXT_RETRIEVAL_POLICY_VERSION,
    view,
    mode: search.mode,
    retrieval: summarizeContextRetrieval(search, options.mode || "keyword"),
    budget: { max_tokens: budget, used_tokens_estimate: used },
    index: { schema_version: schemaVersion, index_hash: indexHash },
    query_hash: queryHash,
    index_hash: indexHash,
    pack_hash: sha256(stableJson(logical)),
    sources,
    context,
    instructions_for_model: [
      "Answer from the supplied sources when the question concerns the corpus.",
      "Distinguish facts, hypotheses, interpretations, and items requiring verification.",
      "Report missing context instead of inventing information.",
      "Cite the relevant source_id values.",
    ],
    warnings,
  };
}

function summarizeContextRetrieval(search, requestedMode) {
  const warnings = Array.isArray(search?.warnings) ? search.warnings : [];
  const joined = warnings.join("\n");
  return {
    requested_mode: String(requestedMode || "keyword"),
    mode: search?.mode || "",
    result_count: Number(search?.count || 0),
    ranked_result_cache: /cached ranked results/i.test(joined),
    query_embedding_cache: /cached query embedding/i.test(joined),
    sqlite_vec: search?.retrieval_backend==="sqlite-vec",
    keyword_fallback: /fell back to keyword/i.test(joined),
    continuation_required: search?.error === "semantic_continuation_required" || /continuation/i.test(joined),
  };
}

function contextPackMarkdown(pack) {
  const lines = [
    "# Cogentia context pack",
    "",
    `Query: ${pack.query}`,
    `Strategy: ${pack.strategy}`,
    `View: ${pack.view}`,
    `Pack hash: ${pack.pack_hash}`,
    "",
    "## Instructions for model",
    "",
    ...pack.instructions_for_model.map(item => `- ${item}`),
    "",
    "## Sources",
    "",
  ];
  pack.sources.forEach((source, index) => {
    lines.push(`[${index + 1}] ${source.source_id}`, `Title: ${source.title}`, `Role: ${source.role}`, `URL: ${source.github_url || "n/a"}`, "");
  });
  lines.push("## Context", "");
  pack.context.forEach((item, index) => lines.push(`### [${index + 1}] ${item.source_id}`, "", item.text, ""));
  if (pack.warnings.length) lines.push("## Warnings", "", ...pack.warnings.map(item => `- ${item}`), "");
  return lines.join("\n");
}

function parseContextDocRef(ref) {
  const clean = String(ref || "").replace(/\\/g, "/").replace(/#L\d+(?:-L\d+)?$/, "");
  if (!clean || clean.includes("\0")) return null;
  const colon = clean.indexOf(":");
  if (colon > 0) {
    const repo = clean.slice(0, colon);
    const relPath = clean.slice(colon + 1);
    if (!repo || !relPath) return null;
    return { repo, rel: relPath };
  }
  const slash = clean.match(/^([^/]+)\/(.+\.md)$/i);
  return slash ? { repo: slash[1], rel: slash[2] } : null;
}

function documentIgnoredForOpen(repo, relPath) {
  const unix = String(relPath || "").replace(/\\/g, "/");
  const issuePacket = unix.startsWith(".cogentia/issues/");
  const policyExcluded = repo.policy?.default_scope === "research" && !unix.startsWith("research/") && !issuePacket;
  const ignore = loadIgnore(repo.path);
  const ignored = issuePacket ? false : (matchesIgnore(relPath, ignore) || policyExcluded);
  return {
    ignored,
    ignored_reason: policyExcluded ? "policy:default_scope=research" : (matchesIgnore(relPath, ignore) ? "ignore" : ""),
  };
}

/**
 * Open one corpus markdown by repo:path without walking the registry.
 * get_lines / doc used to call buildInventory (git log + double-read of every .md).
 */
function openContextDocument(ctx, ref) {
  const t0 = Date.now();
  const parsed = parseContextDocRef(ref);
  if (!parsed || !/\.md$/i.test(parsed.rel)) {
    lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 0 };
    return null;
  }
  const repo = ctx.repos.find(item => item.name === parsed.repo);
  if (!repo) {
    lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 0 };
    return null;
  }
  const full = path.resolve(repo.path, parsed.rel);
  if (!isInside(repo.path, full) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 0 };
    return null;
  }
  let realFile = full;
  let realRoot = repo.path;
  try {
    realFile = fs.realpathSync(full);
    realRoot = fs.realpathSync(repo.path);
  } catch {
    lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 0 };
    return null;
  }
  if (!isInside(realRoot, realFile)) {
    lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 0 };
    return null;
  }
  const relPath = rel(repo.path, full);
  let bytes;
  try { bytes = fs.readFileSync(full); }
  catch { return null; }
  const raw = bytes.toString("utf8");
  const fm = parseFrontmatter(raw);
  const ignoreInfo = documentIgnoredForOpen(repo, relPath);
  const visibility = documentVisibility(repo, relPath, fm.data);
  const indexSets = buildIndexSets(repo);
  const role = classifyRole(repo, relPath, full, fm.data, ignoreInfo.ignored, indexSets);
  const doc = {
    repo: repo.name,
    repo_path: repo.path,
    branch: repo.branch,
    full_path: full,
    rel: relPath,
    github_url: fm.data.issue_url || fm.data.url || githubUrl(repo, relPath),
    title: extractTitle(raw, full, fm.data),
    role: role.role,
    role_source: role.source,
    role_confidence: role.confidence,
    visibility,
    frontmatter: fm.data,
    size: {
      bytes: Buffer.byteLength(raw),
      body_bytes: Buffer.byteLength(fm.body),
      words: wordCount(fm.body),
      headings: countHeadings(fm.body),
      reading_minutes: Math.max(1, Math.ceil(wordCount(fm.body) / 220)),
    },
    created: { date: "", source: "direct_open" },
    updated: { date: "", source: "direct_open" },
    links: { out_internal: 0, out_cross_repo: 0, in_internal: 0, in_cross_repo: 0 },
    index: {
      ignored: ignoreInfo.ignored,
      ignored_reason: ignoreInfo.ignored_reason,
      referenced: indexSets.all.has(path.resolve(full)) || relPath === "research/index.md",
      published: indexSets.published.has(path.resolve(full)),
    },
  };
  lastInventoryAccess = { cache: "direct", ms: Date.now() - t0, docs: 1 };
  return { repo, doc, raw, content_sha256: createHash("sha256").update(bytes).digest("hex") };
}

// Direct reference access is independent of search and publication indexing.
// An ignored source needs an exact repository-local opt-in, explicit public
// metadata, and the same visibility and containment checks as other sources.
// Never interpret this list as a glob, or override default_scope restrictions.
function canReadContextDocument(repo, doc) {
  if (canIndexDocForPublic(repo, doc)) return true;
  if (doc.index?.ignored_reason !== "ignore" ||
      repoVisibility(repo) !== "public" || repoPublicPresence(repo) !== "full" ||
      doc.frontmatter?.visibility !== "public" ||
      doc.frontmatter?.public === false || doc.frontmatter?.published === false ||
      !canSeeDoc(doc, PUBLIC_VIEW, { includeIgnored: true })) return false;
  const policy = loadIndexPolicyFile(path.join(repo.path, INDEX_POLICY_FILE), "repo");
  if (!policy.public_direct_read.includes(doc.rel)) return false;
  // Do not allow an explicitly listed alias to expose another file.
  try { return fs.realpathSync(doc.full_path) === path.join(fs.realpathSync(repo.path), doc.rel); }
  catch { return false; }
}

function contextDocument(ctx, ref, view = PUBLIC_VIEW) {
  if (!ref) return { ok: false, error: "missing_ref" };
  const opened = openContextDocument(ctx, ref);
  if (!opened) return { ok: false, error: "document_not_found", ref };
  const { repo, doc } = opened;
  if (view !== FULL_VIEW && (!repo || !canReadContextDocument(repo, doc))) {
    return { ok: false, error: "document_not_found", ref };
  }
  const document = sanitizeDoc(doc, null, view === FULL_VIEW ? PRIVATE_VIEW : PUBLIC_VIEW);
  if (view !== FULL_VIEW) delete document.full_path;
  return { ok: true, view, ref: `${doc.repo}:${doc.rel}`, document };
}

// Pinned review reads return only verified Git blobs from the already
// observed canonical branch history. Never label worktree bytes as a commit.
// Markdown retains current and historical visibility checks. Other source
// paths require exact repository-local publication opt-in.
function contextRevisionLines(ctx, ref, revision, start, end, view) {
  const absent = () => ({ ok: false, error: "document_not_found", ref });
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(revision))
    return { ok: false, error: "invalid_revision" };
  const parsed = parseContextDocRef(ref);
  if (!parsed || !/^[a-zA-Z0-9_.\/-]+$/.test(parsed.rel) ||
      parsed.rel.split("/").some(part => !part || part === "." || part === "..")) return absent();
  const repo = ctx.repos.find(item => item.name === parsed.repo);
  if (!repo || repoVisibility(repo) !== "public" || repoPublicPresence(repo) !== "full") return absent();
  const markdown = /\.md$/i.test(parsed.rel);
  const ignoreInfo = documentIgnoredForOpen(repo, parsed.rel);
  if (ignoreInfo.ignored_reason === "policy:default_scope=research") return absent();
  if (markdown) {
    const opened = openContextDocument(ctx, ref);
    if (!opened || !canReadContextDocument(repo, opened.doc) ||
        opened.doc.frontmatter?.public === false || opened.doc.frontmatter?.published === false) return absent();
  } else {
    if (ignoreInfo.ignored ||
        !loadIndexPolicyFile(path.join(repo.path, INDEX_POLICY_FILE), "repo").public_direct_read.includes(parsed.rel))
      return absent();
  }
  let source;
  try { source = readPublishedFileAtRevision(repo, revision, parsed.rel); }
  catch { return absent(); }
  let raw;
  try { raw = new TextDecoder("utf-8", {fatal:true,ignoreBOM:true}).decode(source.bytes); }
  catch { return absent(); }
  if (raw.includes("\0")) return absent();
  if (markdown) {
    const fm = parseFrontmatter(raw).data;
    const visibility = documentVisibility(repo, parsed.rel, fm);
    if (visibility.level !== "public" || visibility.public_presence !== "full" ||
        fm.public === false || fm.published === false) return absent();
  }
  const lines = raw.split(/\r?\n/);
  if (start > lines.length) return { ok: false, error: "invalid_range", line_count: lines.length };
  const actualEnd = Math.min(end, lines.length);
  const canonicalRef = repo.name + ":" + parsed.rel;
  const fullName = repo.github_full_name || repo.policy?.github || repo.policy?.github_repo || "JeanHuguesRobert/" + repo.name;
  return { ok:true, view, ref:canonicalRef, source_kind:"published_git_blob",
    revision:source.revision, blob_id:source.blob, content_sha256:createHash("sha256").update(source.bytes).digest("hex"),
    source_id:canonicalRef+"@"+revision+"#L"+start+"-L"+actualEnd,
    start_line:start,end_line:actualEnd,line_count:lines.length,
    text:lines.slice(start-1,actualEnd).join("\n"),
    github_url:"https://github.com/"+fullName+"/blob/"+revision+"/"+parsed.rel+"#L"+start+"-L"+actualEnd };
}

function contextLines(ctx, ref, options = {}) {
  if (!ref) return { ok: false, error: "missing_ref" };
  const start = Number.parseInt(options.start, 10);
  const end = Number.parseInt(options.end, 10);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end - start + 1 > MAX_CONTEXT_LINES) {
    return { ok: false, error: "invalid_range", max_lines: MAX_CONTEXT_LINES };
  }
  const view = normalizeDaemonView(options.view) === FULL_VIEW ? FULL_VIEW : PUBLIC_VIEW;
  if (options.revision !== undefined && options.revision !== null)
    return contextRevisionLines(ctx, ref, options.revision, start, end, view);
  const opened = openContextDocument(ctx, ref);
  if (!opened) return { ok: false, error: "document_not_found", ref };
  const { repo, doc } = opened;
  if (view !== FULL_VIEW && (!repo || !canReadContextDocument(repo, doc))) {
    return { ok: false, error: "document_not_found", ref };
  }
  if (!repo || !isInside(repo.path, doc.full_path)) return { ok: false, error: "forbidden_document", ref };
  const raw = opened.raw;
  const lines = raw.split(/\r?\n/);
  if (start > lines.length) return { ok: false, error: "invalid_range", line_count: lines.length };
  const actualEnd = Math.min(end, lines.length);
  const sourceId = `${doc.repo}:${doc.rel}#L${start}-L${actualEnd}`;
  return {
    ok: true,
    view,
    ref: `${doc.repo}:${doc.rel}`,
    source_id: sourceId,
    source_kind: "working_tree",
    content_sha256: opened.content_sha256,
    line_count: lines.length,
    start_line: start,
    end_line: actualEnd,
    text: lines.slice(start - 1, actualEnd).join("\n"),
    github_url: doc.github_url ? `${doc.github_url}#L${start}-L${actualEnd}` : "",
  };
}

async function contextExplain(ctx, resultId, view = PUBLIC_VIEW) {
  if (!resultId) return { ok: false, error: "missing_ref" };
  const parsed = parseContextSourceId(resultId);
  if (!parsed) return { ok: false, error: "result_not_found", result_id: resultId };
  const opened = await openIndexDatabase({ create: false, readOnly: true });
  if (!opened.ok) return { ok: false, error: opened.error || opened.code, code: opened.code };
  const { db } = opened;
  try {
    const row = db.prepare(`
      SELECT repo, path, role, title, heading_path, searchable_public
      FROM chunks WHERE repo = ? AND path = ? AND start_line = ? AND end_line >= ?
      ORDER BY end_line LIMIT 1
    `).get(parsed.repo, parsed.path, parsed.start, parsed.end);
    if (!row || (view !== FULL_VIEW && !row.searchable_public)) {
      return { ok: false, error: "result_not_found", result_id: resultId };
    }
    const why = ["matched_terms"];
    if (row.role === "source") why.push("source_role_boost");
    if (row.heading_path) why.push("heading_available_for_matching");
    return {
      ok: true,
      result_id: resultId,
      why,
      limits: [
        "semantic mode needs a cached query embedding or a fulfilled semantic-search continuation (no inline provider on the public path)",
        "exact term contribution is not persisted between requests",
      ],
      retrieval_policy_version: CONTEXT_RETRIEVAL_POLICY_VERSION,
    };
  } finally {
    closeIndexDatabase(db);
  }
}

async function contextHealth(ctx, options = {}) {
  if (options.quick) {
    return {
      ok: true,
      service: "cogentia-context-gateway",
      public: true,
      version: VERSION,
      quick: true,
      index_available: null,
      modes: ["keyword", "hybrid", "semantic"],
      semantic_available: null,
      write_routes_public: false,
    };
  }
  const status = await indexStatus(ctx);
  const semanticTarget = status.built && status.ok
    ? await preferredContextEmbeddingTarget(ctx, { view: PUBLIC_VIEW, repo: "all" }).catch(error => ({ ok: false, error: error.message }))
    : { ok: false, error: "index_not_available" };
  return {
    ok: true,
    service: "cogentia-context-gateway",
    public: true,
    version: VERSION,
    index_available: Boolean(status.built && status.ok),
    modes: ["keyword", "hybrid", "semantic"],
    semantic_available: Boolean(semanticTarget.ok),
    // IoC: live query embed is continuation/worker fulfilled, not inline AI-router.
    semantic_requires_ai_router_embeddings: false,
    semantic_requires_continuation: true,
    direct_query_embeddings_enabled: false,
    embedding_target: semanticTarget.ok ? {
      provider: semanticTarget.provider,
      model_name: semanticTarget.model_name,
      dimensions: semanticTarget.dimensions,
    } : null,
    write_routes_public: false,
  };
}

function normalizeContextQuery(query) {
  return String(query || "").normalize("NFC").trim().replace(/\s+/g, " ");
}

function contextQueryTerms(query) {
  return (query.toLowerCase().match(/[\p{L}\p{N}_'-]+/gu) || []).filter(Boolean);
}

function contextMetadataBoosts(row, terms, requestedRepo, mode) {
  if (mode !== "hybrid") return { total: 0, reasons: [] };
  let total = 0;
  const reasons = [];
  const roleBoost = { source: 0.15, derived: 0.05, operational: 0.02 }[row.role] || 0;
  if (roleBoost) { total += roleBoost; reasons.push(`${row.role}_role_boost`); }
  const title = String(row.title || "").toLowerCase();
  const heading = String(row.heading_path || "").toLowerCase();
  if (terms.length && terms.every(term => title.includes(term))) { total += 0.10; reasons.push("title_match"); }
  if (terms.length && terms.every(term => heading.includes(term))) { total += 0.10; reasons.push("heading_match"); }
  if (requestedRepo !== "all" && row.repo === requestedRepo) { total += 0.05; reasons.push("same_repo"); }
  return { total, reasons };
}

function contextSourceId(row) {
  return `${row.repo}:${row.path}#L${row.start_line}-L${row.end_line}`;
}

// A citation names a physical line interval, whereas a fragment can be a
// strict subrange of one line. Keep the existing citation contract intact.
function contextFragmentId(row) {
  return contextSourceId(row)+"#fragment:"+row.content_hash;
}

function parseContextSourceId(value) {
  const match = String(value || "").match(/^([^:]+):(.+?)#L(\d+)(?:-L(\d+))?$/);
  return match ? { repo: match[1], path: match[2], start: Number(match[3]), end: Number(match[4] || match[3]) } : null;
}

function resolveContextDoc(inventory, ref) {
  const clean = String(ref || "").replace(/\\/g, "/");
  const colon = clean.indexOf(":");
  if (colon > 0) {
    const repo = clean.slice(0, colon);
    const relPath = clean.slice(colon + 1).replace(/#L\d+(?:-L\d+)?$/, "");
    return inventory.documents.find(doc => doc.repo === repo && doc.rel === relPath);
  }
  return resolveDocRef(inventory, clean);
}

function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || "").length / 4));
}

function truncateToTokenBudget(text, budget) {
  if (budget < 1) return "";
  const slice = String(text || "").slice(0, budget * 4);
  const lastNewline = slice.lastIndexOf("\n");
  return (lastNewline > 0 ? slice.slice(0, lastNewline) : slice).trim();
}

function commandAvailable(commandName) {
  try {
    execFileSync(commandName, ["--version"], { encoding: "utf8", stdio: ["ignore", "ignore", "ignore"] });
    return true;
  } catch {
    return false;
  }
}

function output(json, text) {
  if (JSON_MODE) console.log(JSON.stringify(json, null, 2));
  else console.log(text);
}

function stripContinuationBody(c) {
  return {
    id: c.id,
    status: c.status,
    kind: c.kind,
    title: c.title,
    question: c.question,
    priority: c.priority || 0,
    dedupe_key: c.dedupe_key || "",
    subject: c.subject || {},
    created_at: c.created_at,
    updated_at: c.updated_at,
    resume: c.resume,
  };
}

function formatState(repos) {
  const lines = ["\nCogentia state\n", `${pad("Repository", 18)} ${pad("Branch", 8)} Index Concepts Policy`];
  lines.push("-".repeat(70));
  for (const r of repos) lines.push(`${pad(r.name, 18)} ${pad(r.branch, 8)} ${r.index ? "yes" : "no "}   ${r.concepts ? "yes" : "no "}      ${r.policy.default_scope || "all"}`);
  return lines.join("\n");
}

function formatPlan(plan) {
  const lines = ["\nCorpus plan\n"];
  if (!plan.changes.length) {
    lines.push("No generated changes.");
    return lines.join("\n");
  }
  lines.push(`${pad("Repo", 18)} ${pad("Type", 14)} ${pad("Action", 8)} Path`);
  lines.push("-".repeat(90));
  for (const c of plan.changes) lines.push(`${pad(c.repo, 18)} ${pad(c.type, 14)} ${pad(c.action, 8)} ${c.path}`);
  lines.push("");
  lines.push(`Changes: ${plan.summary.changes}`);
  return lines.join("\n");
}

function formatApply(result) {
  const lines = ["\nCorpus apply\n", `Applied: ${result.applied.length} file(s)`];
  for (const c of result.applied) lines.push(`- ${c.repo}: ${c.path} (${formatChangeKinds(c)})`);
  if (result.skipped.length) {
    lines.push(`Skipped: ${result.skipped.length}`);
    for (const c of result.skipped) lines.push(`- ${c.repo}: ${c.path} (${c.reason})`);
  }
  if (result.preflight_failed?.length) {
    lines.push("Preflight failed; no files were written:");
    for (const item of result.preflight_failed) lines.push(`- ${item.repo || "local"}: ${item.path} (${item.error})`);
  }
  return lines.join("\n");
}

function formatDocs(docs) {
  if (!docs.length) return "No documents.";
  const lines = [`\nDocuments (${docs.length})\n`];
  for (const d of docs) lines.push(`- ${d.repo}/${d.path} - ${d.title} [${d.role}]`);
  return lines.join("\n");
}

function formatClassificationPlan(result) {
  const catSummary = result.summary?.ambiguous_by_category;
  const ambigLine = catSummary && result.ambiguous.length > 0
    ? `Ambiguous: ${result.ambiguous.length} (${catSummary.classifier_gap} classifier gap(s), ${catSummary.genuine_judgment} genuine judgment(s))`
    : `Ambiguous: ${result.ambiguous.length}`;
  const lines = [
    `\nClassification ${result.mode}\n`,
    `Scanned: ${result.scanned}`,
    `Changes: ${result.changes.length}`,
    `Conflicts: ${result.conflicts.length}`,
    ambigLine,
  ];
  if (result.applied) lines.push(`Applied: ${result.applied}`);
  if (result.preflight_failed?.length) {
    lines.push("Preflight failed; no files were written:");
    for (const item of result.preflight_failed) lines.push(`- ${item.repo || "local"}: ${item.path} (${item.error})`);
  }
  if (result.changes.length) {
    lines.push("");
    lines.push("Planned changes:");
    for (const change of result.changes.slice(0, 40)) {
      const fields = Object.keys(change.fields).join(", ");
      lines.push(`- ${change.repo}/${change.path}: ${fields} (${change.rule}, ${change.confidence})`);
    }
    if (result.changes.length > 40) lines.push(`- ... ${result.changes.length - 40} more`);
  }
  if (result.conflicts.length) {
    lines.push("");
    lines.push("Conflicts:");
    for (const item of result.conflicts.slice(0, 30)) {
      const conflicts = item.conflicts.map(c => `${c.field}: ${c.explicit} != ${c.inferred}`).join("; ");
      lines.push(`- ${item.repo}/${item.path}: ${conflicts}`);
    }
    if (result.conflicts.length > 30) lines.push(`- ... ${result.conflicts.length - 30} more`);
  }
  if (result.ambiguous.length) {
    lines.push("");
    lines.push("Ambiguous:");
    for (const item of result.ambiguous.slice(0, 30)) {
      const catTag = item.ambiguity_category ? ` [${item.ambiguity_category}]` : "";
      lines.push(`- ${item.repo}/${item.path}: ${item.reason}${catTag}`);
    }
    if (result.ambiguous.length > 30) lines.push(`- ... ${result.ambiguous.length - 30} more`);

    if (result.summary?.classifier_gap_clusters?.length) {
      lines.push("");
      lines.push("Top classifier-gap directory clusters:");
      for (const cluster of result.summary.classifier_gap_clusters) {
        lines.push(`  - ${cluster.directory}: ${cluster.count} file(s) (${cluster.percentage}%)`);
      }
    }
  }
  if (result.grouped) {
    lines.push(`\nGrouped by ${result.grouped.field}:`);
    if (result.ambiguous.length && result.grouped.ambiguous) {
      lines.push(`  Ambiguous by ${result.grouped.field}:`);
      for (const [k, v] of Object.entries(result.grouped.ambiguous)) {
        lines.push(`    - ${k}: ${v.count}`);
      }
    }
    if (result.changes.length && result.grouped.changes) {
      lines.push(`  Changes by ${result.grouped.field}:`);
      for (const [k, v] of Object.entries(result.grouped.changes)) {
        lines.push(`    - ${k}: ${v.count}`);
      }
    }
  }
  return lines.join("\n");
}

function formatClassificationExplain(doc, item) {
  const lines = [
    `\nClassification for ${doc.repo}/${doc.rel}\n`,
    `Title: ${doc.title}`,
    `Role: ${item.document_role}`,
    `Kind: ${item.document_kind}`,
    `Visibility: ${item.visibility}`,
    `Lifecycle: ${item.lifecycle_state}`,
    `Rule: ${item.rule}`,
    `Confidence: ${item.confidence}`,
    `Reason: ${item.reason}`,
  ];
  if (item.conflicts.length) {
    lines.push("");
    lines.push("Conflicts:");
    for (const conflict of item.conflicts) lines.push(`- ${conflict.field}: ${conflict.explicit} != ${conflict.inferred}`);
  }
  return lines.join("\n");
}

function formatSearch(matches, q) {
  if (!matches.length) return `No matches for "${q}".`;
  const lines = [`\nSearch results for "${q}" (${matches.length})\n`];
  for (const m of matches) lines.push(`- ${m.repo}/${m.path}:${m.line} - ${m.snippet}`);
  return lines.join("\n");
}

function formatIndexStatus(result) {
  const lines = ["\nCogentia index\n"];
  lines.push(`Path: ${result.path || "-"}`);
  if (!result.built) {
    lines.push(result.ok ? "Status: not built" : `Status: unavailable (${result.error || result.code || "unknown"})`);
    return lines.join("\n");
  }
  lines.push(result.ok ? "Status: ok" : "Status: incomplete");
  lines.push(`Schema: ${result.schema_version || "-"}`);
  lines.push(`Updated: ${result.updated_at || "-"}`);
  lines.push(`Documents: ${result.documents}`);
  lines.push(`Chunks: ${result.chunks}`);
  lines.push(`Public searchable chunks: ${result.searchable_public}`);
  lines.push(`Edges: ${result.edges}`);
  if (result.vector_cache) {
    lines.push(`Vector cache: ${formatVectorCacheSummary(result.vector_cache)}`);
    for (const warning of result.vector_cache.warnings || []) lines.push(`  - ${warning}`);
  }
  if (result.partial) lines.push(`Partial: yes (${result.continuations || 0} continuation(s))`);
  return lines.join("\n");
}

function formatIndexRebuild(result) {
  if (!result.ok) return `Index ${result.mode || "rebuild"} failed: ${result.error || result.code || "unknown error"}`;
  const lines = [`\nIndex ${result.mode}\n`];
  lines.push(`Path: ${result.path}`);
  lines.push(`Documents: ${result.documents}`);
  lines.push(`Chunks: ${result.chunks}`);
  lines.push(`Public searchable chunks: ${result.searchable_public}`);
  lines.push(`Edges: ${result.edges}`);
  lines.push(`Continuations: ${result.continuations.length}`);
  if (result.vector_cache) {
    lines.push(`Vector cache: ${formatVectorCacheSummary(result.vector_cache)}`);
    for (const warning of result.vector_cache.warnings || []) lines.push(`  - ${warning}`);
  }
  if (result.partial) lines.push("Status: partial; resolve active continuations before treating the index as complete.");
  else lines.push("Status: ok");
  return lines.join("\n");
}

function formatVectorCacheSummary(cache) {
  if (!cache) return "unknown";
  if (cache.status === "not_required") return "not required";
  const rows = cache.embedding_rows == null ? "" : `, ${cache.embedding_rows} embedding rows`;
  return `${cache.status}${rows}`;
}

function formatIndexEstimate(result) {
  if (!result.ok) return `Index estimate failed: ${result.error || result.code || "unknown error"}`;
  const lines = [`\nIndex estimate (${result.profile})\n`];
  lines.push(`Registry: ${result.registry}`);
  lines.push(`Model: ${result.model}`);
  if (result.policy_files?.length) lines.push(`Policy files: ${result.policy_files.join(", ")}`);
  lines.push(`Files scanned: ${result.totals.files} (${result.totals.size})`);
  lines.push(`Semantic candidates: ${result.semantic_totals.files} files, ${result.semantic_estimate.estimated_chunks} chunks, ${result.semantic_estimate.estimated_tokens} est. tokens`);
  lines.push("");
  lines.push("Vector storage and estimated spend:");
  for (const item of result.semantic_estimate.dimensions) {
    const cost = item.estimated_cost_usd == null ? "n/a" : `$${item.estimated_cost_usd}`;
    lines.push(`  - ${item.dimensions}d: ${item.raw_vector_size} raw vectors, ${cost}`);
  }
  lines.push("");
  lines.push("Classes:");
  for (const [name, summary] of Object.entries(result.classes).sort()) {
    lines.push(`  - ${name}: ${summary.files} files, ${summary.size}, ${summary.estimated_chunks} chunks`);
  }
  if (Object.keys(result.channels || {}).length) {
    lines.push("");
    lines.push("Semantic channels:");
    for (const [name, summary] of Object.entries(result.channels).sort()) {
      lines.push(`  - ${name}: ${summary.files} files, ${summary.estimated_chunks} chunks`);
    }
  }
  if (result.existing_index?.available) {
    lines.push("");
    lines.push(`Existing index chunks: ${result.existing_index.chunks}`);
    const cached = result.existing_index.embeddings_for_model_by_dimension || {};
    for (const [dimension, count] of Object.entries(cached)) {
      lines.push(`  - cached ${result.model} ${dimension}d: ${count}`);
    }
  }
  if (result.top_semantic_contributors?.length) {
    lines.push("");
    lines.push("Largest semantic candidates:");
    for (const item of result.top_semantic_contributors.slice(0, 8)) {
      lines.push(`  - ${item.repo}/${item.path}: ${item.estimated_tokens} tokens, ${item.estimated_chunks} chunks`);
    }
  }
  if (result.top_excluded_contributors?.length) {
    lines.push("");
    lines.push("Largest non-semantic exclusions:");
    for (const item of result.top_excluded_contributors.slice(0, 5)) {
      const rule = item.policy_rule ? `, rule ${item.policy_rule}` : "";
      lines.push(`  - ${item.repo}/${item.path}: ${item.size}, ${item.decision}${rule}`);
    }
  }
  return lines.join("\n");
}

function formatIndexSearch(result) {
  if (!result.ok) return `Index search failed: ${result.error || result.code || "unknown error"}`;
  if (!result.results.length) return `No index matches for "${result.query}".`;
  const lines = [`\n${result.scope==="local_exploratory"?"Local exploratory search (unqualified, not Guide evidence)":"Index search"} for "${result.query}" (${result.results.length})\n`];
  for (const m of result.results) {
    lines.push(`- ${m.repo}/${m.path}:${m.start_line}-${m.end_line} [${m.heading_path}] ${m.snippet}`);
  }
  return lines.join("\n");
}

function formatEmbeddingsStatus(result) {
  const lines = ["\nEmbeddings (semantic search)\n"];
  lines.push(`Path: ${result.path || "-"}`);
  if (!result.built) {
    lines.push(result.ok ? "Status: not built" : `Status: unavailable (${result.message || result.error || "unknown"})`);
    return lines.join("\n");
  }
  lines.push(result.ok ? "Status: ok" : "Status: incomplete");
  lines.push(`Count: ${result.count}`);
  lines.push(`Created: ${result.created_at || "-"}`);

  // Show provider breakdown if available
  if (result.providers && result.providers.length > 0) {
    lines.push("\nProviders:");
    for (const p of result.providers) {
      lines.push(`  - ${p.provider}/${p.model_name}: ${p.count} chunks (${p.dimensions}d)`);
    }
  } else {
    // Legacy single-model display
    lines.push(`Model: ${result.model || "-"}`);
    lines.push(`Dimensions: ${result.dimensions || "-"}`);
  }

  if (result.repos && result.repos.length) {
    lines.push(`Repos: ${result.repos.join(", ")}`);
  }
  return lines.join("\n");
}

function formatVecEmbeddingsStatus(result) {
  const lines = ["\nsqlite-vec acceleration\n"];
  lines.push(`Path: ${result.path || "-"}`);
  if (!result.ok) {
    lines.push(`Status: unavailable (${result.message || result.error || result.code || "unknown error"})`);
    return lines.join("\n");
  }
  lines.push("Status: available");
  lines.push(`Version: ${result.sqlite_vec_version || "-"}`);
  lines.push(`Built: ${result.built ? "yes" : "no"}`);
  lines.push("Qualified public projections: "+(result.qualified_for_search?"yes":"no")+" (exact reference retained)");
  if (result.indexes?.length) {
    lines.push("");
    lines.push("Indexes:");
    for (const item of result.indexes) {
      lines.push(`  - ${item.table_name}: ${item.row_count} rows (${item.dimensions}d, hash ${item.index_hash || "-"})`);
    }
  }
  return lines.join("\n");
}

function formatVecEmbeddingsRebuild(result) {
  const lines = ["\nsqlite-vec acceleration rebuild\n"];
  lines.push(`Path: ${result.path || "-"}`);
  if (!result.ok) {
    lines.push(`Status: failed (${result.message || result.error || result.code || "unknown error"})`);
    if (result.rebuilt?.length) lines.push(`Partial rebuilds: ${result.rebuilt.length}`);
    return lines.join("\n");
  }
  lines.push("Status: ok");
  lines.push(`Version: ${result.sqlite_vec_version || "-"}`);
  lines.push(`Rebuilt: ${result.rebuilt?.length || 0}`);
  for (const item of result.rebuilt || []) {
    lines.push(`  - ${item.table_name}: ${item.row_count}/${item.source_rows} rows (${item.dimensions}d)`);
  }
  return lines.join("\n");
}

function formatSemanticBenchmark(result) {
  if (!result.ok) return `Semantic benchmark failed: ${result.message || result.error || "unknown error"}`;
  const lines = [`\nSemantic retrieval benchmark\n`];
  lines.push(`Query: ${result.query}`);
  lines.push(`View: ${result.view}`);
  lines.push(`Repo: ${result.repo}`);
  lines.push(`Limit: ${result.limit}`);
  lines.push(`Iterations: ${result.iterations}`);
  lines.push(`Target: ${result.target.provider}/${result.target.model_name} (${result.target.dimensions}d, ${result.target.count} corpus vectors)`);
  lines.push("");
  lines.push(`${pad("Strategy", 22)} ${pad("Status", 10)} ${pad("Count", 7)} ${pad("Avg ms", 10)} ${pad("Min/Max ms", 16)} First result`);
  lines.push("-".repeat(100));
  for (const trial of result.trials || []) {
    const status = trial.ok ? "ok" : trial.error || "failed";
    lines.push(`${pad(trial.name, 22)} ${pad(status, 10)} ${pad(String(trial.count || 0), 7)} ${pad(String(trial.avg_ms), 10)} ${pad(`${trial.min_ms}/${trial.max_ms}`, 16)} ${trial.first_result || "-"}`);
  }
  if (result.warnings?.length) {
    lines.push("");
    lines.push("Warnings:");
    for (const warning of [...new Set(result.warnings)].slice(0, 8)) lines.push(`- ${warning}`);
  }
  return lines.join("\n");
}

function formatEmbeddingsIndex(result) {
  if (!result.ok) return `Embeddings index failed: ${result.error || result.code || "unknown error"}`;
  const lines = [`\nEmbeddings indexed\n`];
  lines.push(`Indexed: ${result.indexed}`);
  lines.push(`Skipped: ${result.skipped}`);
  lines.push(`Total: ${result.total}`);
  if (result.elapsed_seconds) lines.push(`Elapsed: ${result.elapsed_seconds}s`);
  if (result.message) lines.push(`Message: ${result.message}`);
  if (result.errors?.length) {
    lines.push(`Errors: ${result.errors.length}`);
    result.errors.slice(0, 5).forEach(e => lines.push(`  - Batch ${e.batch}: ${e.error}`));
    if (result.errors.length > 5) lines.push(`  - ... ${result.errors.length - 5} more`);
  }
  return lines.join("\n");
}

function formatEmbeddingsSearch(result) {
  if (!result.ok) return `Semantic search failed: ${result.error || result.code || "unknown error"}`;
  if (!result.results?.length) return `No semantic matches for "${result.query}".`;
  const lines = [`\nSemantic search for "${result.query}" (${result.count})\n`];
  if (result.query_cache?.ok) {
    lines.push(`Query cache: ${result.query_cache.provider}/${result.query_cache.model_name} (${result.query_cache.dimensions}d)`);
    lines.push("");
  }
  for (const m of result.results) {
    const score = m.score ? ` [${(m.score * 100).toFixed(1)}%]` : "";
    lines.push(`- ${m.repo}/${m.path}:${m.start_line}-${m.end_line}${score} [${m.heading_path}] ${m.snippet || ""}`);
  }
  return lines.join("\n");
}

function formatQueryEmbeddingCache(result) {
  if (!result.ok) return `Query embedding cache failed: ${result.message || result.error || result.code || "unknown error"}`;
  return [
    "\nQuery embedding cached\n",
    `Hash: ${result.query_hash}`,
    `Profile: ${result.provider}/${result.model_name} (${result.dimensions}d)`,
    `Source: ${result.source || "-"}`,
  ].join("\n");
}

function formatEmbeddingContinuation(result) {
  const lines = ["\nContinuation emitted\n"];
  lines.push(`ID: ${result.continuation?.id || "unknown"}`);
  lines.push(`Kind: ${result.continuation?.kind || "unknown"}`);
  lines.push(`Title: ${result.continuation?.title || "unknown"}`);
  if (result.continuation?.context?.embedding_profile) {
    const profile = result.continuation.context.embedding_profile;
    lines.push(`Profile: ${profile.provider || "unknown"}/${profile.model_name || "unspecified"}${profile.dimensions ? ` (${profile.dimensions}d)` : ""}`);
    if (profile.credentials?.env_file_resolved) lines.push(`Env file: ${profile.credentials.env_file_resolved}`);
    if (profile.credentials?.api_key_env) lines.push(`API key env: ${profile.credentials.api_key_env}`);
  }
  lines.push(`Question: ${result.continuation?.question || "unknown"}`);
  lines.push(`Path: ${result.path || "unknown"}`);
  lines.push("");
  lines.push("Next steps:");
  lines.push(`1. An external agent processes the continuation`);
  lines.push(`2. Resolve with: node scripts/cogentia.js continuation resolve ${result.continuation?.id || "<id>"} <result.json>`);
  return lines.join("\n");
}

function formatEmbeddingsStore(result) {
  if (!result.ok) return `Failed to store embeddings: ${result.message || "unknown error"}`;
  return `\nEmbeddings stored: ${result.stored}\n`;
}

function formatEmbeddingCacheExport(result) {
  if (!result.ok) return `Embedding cache export failed: ${result.message || result.error || result.code || "unknown error"}`;
  const lines = ["\nEmbedding cache export\n"];
  lines.push(`Path: ${result.path}`);
  lines.push(`Rows: ${result.rows}`);
  lines.push(`View: ${result.view}`);
  lines.push(`Repo: ${result.repo}`);
  lines.push(`Rows hash: ${result.rows_hash}`);
  if (result.compressed) lines.push("Compression: gzip");
  return lines.join("\n");
}

function formatEmbeddingCacheImport(result) {
  if (!result.ok) return `Embedding cache import failed: ${result.message || result.error || result.code || "unknown error"}`;
  const lines = [result.dry_run ? "\nEmbedding cache import dry-run\n" : "\nEmbedding cache import\n"];
  lines.push(`Path: ${result.path}`);
  if (result.manifest?.index_hash) lines.push(`Source index: ${result.manifest.index_hash}`);
  lines.push(`Rows seen: ${result.seen}`);
  lines.push(`Importable: ${result.importable}`);
  lines.push(`Imported: ${result.imported}`);
  lines.push(`Already present: ${result.already_present}`);
  lines.push(`Missing content hash: ${result.missing_content_hash}`);
  lines.push(`Incompatible existing: ${result.incompatible_existing}`);
  lines.push(`Skipped by filter: ${result.skipped_by_filter}`);
  lines.push(`Invalid: ${result.invalid}`);
  if (result.rows_hash_matches_summary === false) lines.push("Warning: rows_hash does not match artifact summary.");
  return lines.join("\n");
}

function formatEmbeddingCachePlan(result) {
  if (!result.ok) return `Embedding cache sync plan failed: ${result.message || result.error || result.code || "unknown error"}`;
  const lines = ["\nEmbedding cache sync plan\n"];
  lines.push(`Path: ${result.path}`);
  if (result.manifest?.index_hash) lines.push(`Source index: ${result.manifest.index_hash}`);
  lines.push(`Rows seen: ${result.seen}`);
  lines.push(`Importable: ${result.importable}`);
  lines.push(`Already present: ${result.already_present}`);
  lines.push(`Missing content hash: ${result.missing_content_hash}`);
  lines.push(`Incompatible existing: ${result.incompatible_existing}`);
  lines.push(`Skipped by filter: ${result.skipped_by_filter}`);
  lines.push(`Invalid: ${result.invalid}`);
  if (result.samples?.importable?.length) {
    lines.push("");
    lines.push("Importable samples:");
    for (const item of result.samples.importable) lines.push(`  - ${item.repo}/${item.path}:${item.start_line}-${item.end_line}`);
  }
  return lines.join("\n");
}

function formatEmbeddingsPrune(result) {
  if (!result.ok) return `Embeddings prune failed: ${result.message || result.error || result.code || "unknown error"}`;
  const lines = [result.applied ? "\nEmbeddings prune applied\n" : "\nEmbeddings prune dry-run\n"];
  lines.push(`Path: ${result.path || "-"}`);
  lines.push(`Matching rows: ${result.count || 0}`);
  if (result.applied) lines.push(`Deleted rows: ${result.deleted || 0}`);
  if (result.candidates?.length) {
    lines.push("");
    lines.push("Candidates:");
    for (const row of result.candidates) {
      lines.push(`  - ${row.provider}/${row.model_name}: ${row.count} rows (${row.dimensions}d)`);
    }
  }
  if (!result.applied && result.count) {
    lines.push("");
    lines.push("Run again with --apply to delete these cache rows.");
  }
  if (result.remaining?.length) {
    lines.push("");
    lines.push("Remaining:");
    for (const row of result.remaining) {
      lines.push(`  - ${row.provider}/${row.model_name}: ${row.count} rows (${row.dimensions}d)`);
    }
  }
  return lines.join("\n");
}

function formatDoc(d) {
  return `\n${d.repo}/${d.rel}\n${d.title}\nrole: ${d.role}\nupdated: ${d.updated.date || "-"}\nindexed: ${d.index.referenced}\n`;
}

function formatTrailLint(result) {
  const lines = [`\nTrail lint (${result.view})\n`];
  lines.push(`Trails: ${result.count}`);
  for (const trail of result.trails) {
    lines.push(`- ${trail.repo}/${trail.path}: steps=${trail.steps}, linked=${trail.linked_steps}, visible=${trail.visible_steps}, issues=${trail.issues}`);
  }
  if (!result.issues.length) {
    lines.push("");
    lines.push("ok");
    return lines.join("\n");
  }
  lines.push("");
  lines.push(`${result.issues.length} issue(s):`);
  for (const issue of result.issues) {
    lines.push(`- ${issue.repo}/${issue.path}:${issue.line} [${issue.type}] ${issue.message}`);
  }
  return lines.join("\n");
}

function formatDocSummary(summary) {
  const lines = ["\nDocument summary\n", `Total: ${summary.total}`, ""];
  for (const r of summary.repos) lines.push(`${pad(r.repo, 18)} docs=${r.documents} source=${r.source} trail=${r.trail} derived=${r.derived} operational=${r.operational} gaps=${r.gaps}`);
  return lines.join("\n");
}

function formatJudgments(result) {
  const catSummary = result.by_category
    ? ` (${result.by_category.classifier_gap} classifier gap(s), ${result.by_category.genuine_judgment} genuine judgment(s))`
    : "";
  const lines = [`\nDocument judgments${catSummary}\n`];
  if (!result.needs_judgment.length) {
    lines.push("No document-role judgment candidates.");
    return lines.join("\n");
  }
  if (result.grouped) {
    lines.push(`Grouped by ${result.grouped.field}:\n`);
    for (const [groupKey, groupData] of Object.entries(result.grouped.groups)) {
      lines.push(`[${groupKey}] (${groupData.count})`);
      for (const req of groupData.items.slice(0, 10)) {
        const catTag = req.judgment_category ? ` [${req.judgment_category}]` : "";
        lines.push(`  - ${req.subject.repo}/${req.subject.path}: ${req.context.reasons.join("; ")}${catTag}`);
      }
      if (groupData.count > 10) lines.push(`  - ... ${groupData.count - 10} more`);
      lines.push("");
    }
  } else {
    lines.push(`${pad("Repo", 18)} ${pad("Category", 18)} ${pad("Path", 36)} Reason`);
    lines.push("-".repeat(95));
    for (const req of result.needs_judgment) {
      lines.push(`${pad(req.subject.repo, 18)} ${pad(req.judgment_category || "-", 18)} ${pad(req.subject.path, 36)} ${req.context.reasons.join("; ")}`);
    }
  }
  if (result.classifier_gap_clusters?.length) {
    lines.push("");
    lines.push("Top classifier-gap directory clusters:");
    for (const cluster of result.classifier_gap_clusters) {
      lines.push(`  - ${cluster.directory}: ${cluster.count} file(s) (${cluster.percentage}%)`);
    }
  }
  if (result.continuations.length) {
    lines.push("");
    lines.push(`Continuations: ${result.emitted} emitted, ${result.existing} already active.`);
  } else {
    lines.push("");
    lines.push("Run again with --emit-continuations to create active judgment requests.");
  }
  return lines.join("\n");
}

function formatConceptList(results) {
  const lines = ["\nConcepts\n"];
  for (const r of results) {
    lines.push(`${r.repo}: ${r.concepts.length}`);
    for (const c of r.concepts) lines.push(`- ${c.name} (${c.scope || "-"} / ${c.status || "-"})${c.names.length>1 ? " — "+c.names.filter(n=>n!==c.name).join(", ") : ""}`);
  }
  return lines.join("\n");
}

function formatConceptCheck(results) {
  const lines = ["\nConcept check\n"];
  for (const r of results) lines.push(`${pad(r.repo, 18)} concepts=${r.concepts.length} warnings=${r.warnings.length} errors=${r.errors.length}`);
  return lines.join("\n");
}

function formatConceptStatus(result) {
  const lines = ["\nConcept status\n"];
  for (const c of result.concepts) {
    lines.push(`${pad(c.name, 28)} ${pad(c.repo, 16)} status=${c.status || "-"} warnings=${c.warnings.length}`);
  }
  if (!result.concepts.length) lines.push("(no concepts)");
  return lines.join("\n");
}

function formatConceptRef(result) {
  if (!result.ok) return `\nNo concept found for "${result.name}".`;
  const lines = [`\n${result.name}`, `  repo: ${result.repo}`, `  path: ${result.path}#${result.slug}`];
  if (result.ambiguous) {
    lines.push(`  (ambiguous: also defined in ${result.matches.slice(1).map(m => m.repo).join(", ")})`);
  }
  return lines.join("\n");
}

function formatConceptInit(result) {
  const lines = [`\nConcepts/index init — ${result.repo}\n`];
  lines.push(`index.md:    ${result.index.created ? "created" : "already present (no-op)"} (${result.index.path})`);
  lines.push(`concepts.md: ${result.concepts.created ? "created" : "already present (no-op)"} (${result.concepts.path})`);
  return lines.join("\n");
}

function formatConceptScanIssues(result) {
  if (result.deferred) {
    return [
      `\nConcepts scan-issues — ${result.repo}\n`,
      `gh unavailable or too slow: ${result.reason}`,
      `Deferred to continuation ${result.continuation || "(dedup: none created)"}.`,
      `Run: node scripts/cogentia.js continuation inspect ${result.continuation || "<id>"}`,
    ].join("\n");
  }
  if (result.needs_confirmation) {
    return [
      `\nConcepts scan-issues — ${result.repo}\n`,
      `${result.candidate_count} candidates found out of ${result.scanned} issues scanned -- above the confirmation threshold.`,
      `Deferred to confirmation continuation ${result.continuation || "(none)"}.`,
      `Resolve it to proceed at full scope, or resubmit with --limit/--label to reduce it, or pass --yes to skip confirmation.`,
    ].join("\n");
  }
  if (result.dry_run) {
    const lines = [`\nConcepts scan-issues (dry run) — ${result.repo} (${result.state}${result.label ? `, label=${result.label}` : ""})\n`];
    lines.push(`Scanned: ${result.scanned}   Already covered: ${result.already_covered}   Would propose: ${result.would_propose.length}`);
    for (const c of result.would_propose) lines.push(`  #${c.issue} ${c.title}`);
    lines.push(`\nPass --apply to actually fetch details and create continuations.`);
    return lines.join("\n");
  }
  const lines = [`\nConcepts scan-issues — ${result.repo} (${result.state}${result.label ? `, label=${result.label}` : ""})\n`];
  lines.push(`Scanned: ${result.scanned}   Already covered: ${result.already_covered}   Proposed: ${result.proposals.length}`);
  if (result.deferred_fetch.length) {
    lines.push(`Deferred (fetch failed): ${result.deferred_fetch.map(d => `#${d.issue}`).join(", ")}`);
  }
  for (const p of result.proposals) {
    lines.push(`  #${p.issue} ${p.title} -> ${p.created ? "continuation created" : "continuation already active"} (${p.continuation})`);
  }
  return lines.join("\n");
}

function formatGit(results) {
  const lines = ["\nGit verify\n", `${pad("Repository", 18)} ${pad("Behind", 8, true)} ${pad("Ahead", 8, true)} ${pad("Dirty", 8, true)}`];
  lines.push("-".repeat(55));
  for (const r of results) lines.push(`${pad(r.repo, 18)} ${pad(r.behind, 8, true)} ${pad(r.ahead, 8, true)} ${pad(r.dirty_count, 8, true)}`);
  return lines.join("\n");
}

function formatRepoBatch(result) {
  const mode = result.dry_run ? "dry-run" : "apply";
  const lines = [`\nRepos ${result.command}\n`, `Mode: ${mode}`, `Repo scope: ${result.repo}`];
  lines.push(`Summary: repos=${result.summary.repos}, ok=${result.summary.ok}, skipped=${result.summary.skipped}, failed=${result.summary.failed}, dirty=${result.summary.dirty}, ahead=${result.summary.ahead}, behind=${result.summary.behind}`);
  lines.push("");
  lines.push(`${pad("Repository", 18)} ${pad("Action", 14)} ${pad("Behind", 7, true)} ${pad("Ahead", 7, true)} ${pad("Dirty", 7, true)} Result`);
  lines.push("-".repeat(82));
  for (const repo of result.repos) {
    const action = repo.action || "status";
    const status = repo.skipped ? `skipped: ${repo.error || action}` : (repo.ok ? "ok" : `failed: ${repo.error || "git command failed"}`);
    lines.push(`${pad(repo.repo, 18)} ${pad(action, 14)} ${pad(repo.behind, 7, true)} ${pad(repo.ahead, 7, true)} ${pad(repo.dirty_count, 7, true)} ${status}`);
  }
  if (result.command === "push" && result.dry_run) {
    lines.push("");
    lines.push("Pass --apply to push. Dirty repos are skipped unless --allow-dirty is also passed.");
  }
  if (result.command === "fetch" && result.dry_run) {
    lines.push("");
    lines.push("Pass --apply to update local remote-tracking refs.");
  }
  return lines.join("\n");
}

function formatRepoImport(result) {
  const mode = result.dry_run ? "dry-run" : "apply";
  const lines = [`\nRepos import-owner\n`, `Mode: ${mode}`, `GitHub owner: ${result.owner}`, `Root: ${result.root}`];
  lines.push(`Owner kind: ${result.owner_kind}; relation: ${result.relation}${result.mandate ? `; mandate: ${result.mandate}` : ""}`);
  lines.push(`Summary: repos=${result.summary.repos}, would_register=${result.summary.would_register}, skipped=${result.summary.skipped}, failed=${result.summary.failed}`);
  lines.push("");
  lines.push(`${pad("GitHub", 28)} ${pad("Action", 24)} ${pad("Visibility", 10)} Local path / result`);
  lines.push("-".repeat(100));
  for (const repo of result.repositories) {
    const status = repo.error ? `${repo.path} (${repo.error})` : repo.path;
    lines.push(`${pad(repo.github || repo.repo, 28)} ${pad(repo.action, 24)} ${pad(repo.visibility || "-", 10)} ${status}`);
  }
  if (result.dry_run) {
    lines.push("");
    lines.push("Pass --apply to update the registry. Add --clone-missing to clone absent repositories before registering them.");
  }
  return lines.join("\n");
}

function formatGitClassify(result) {
  const lines = ["\nGit classify\n"];
  lines.push(`Repo scope: ${result.repo}`);
  lines.push(`Summary: ${formatCounts(result.summary) || "clean"}`);
  for (const repo of result.repos) {
    lines.push("");
    lines.push(`${repo.repo} (${repo.count})`);
    lines.push(`  ${formatCounts(repo.summary) || "clean"}`);
    for (const entry of repo.entries) {
      lines.push(`  - ${entry.path} [${entry.xy}] ${entry.classification}`);
    }
  }
  return lines.join("\n");
}

function formatGitNoisePlan(result) {
  const lines = ["\nGit noise plan\n"];
  lines.push(`Repo scope: ${result.repo}`);
  lines.push(`Dirty summary: ${formatCounts(result.summary) || "clean"}`);
  lines.push(`Suggested actions: ${formatCounts(result.actions) || "none"}`);
  for (const repo of result.repos) {
    lines.push("");
    lines.push(`${repo.repo} (${repo.count})`);
    if (!repo.entries.length) {
      lines.push("  clean");
      continue;
    }
    for (const entry of repo.entries) {
      lines.push(`  - ${entry.path} [${entry.xy}] ${entry.classification} -> ${entry.noise.action} (${entry.noise.confidence}): ${entry.noise.reason}`);
    }
  }
  return lines.join("\n");
}

function formatGeneratedCommitPlan(result) {
  const lines = ["\nCorpus commit-generated\n"];
  lines.push(result.dry_run ? "Mode: dry-run (pass --apply to commit)" : "Mode: apply");
  lines.push(`Message: ${result.message}`);
  lines.push(`Summary: repos=${result.summary.repos}, committable=${result.summary.committable}, generated_files=${result.summary.generated_files}, blocked_files=${result.summary.blocked_files}`);
  if (!result.repos.length) {
    lines.push("");
    lines.push("No dirty generated files.");
    return lines.join("\n");
  }
  for (const repo of result.repos) {
    lines.push("");
    lines.push(`${repo.repo}: ${repo.can_commit ? "committable" : "blocked"}`);
    for (const entry of repo.generated) lines.push(`  generated: ${entry.path} [${entry.xy}]`);
    for (const entry of repo.blocked) lines.push(`  blocked:   ${entry.path} [${entry.xy}] ${entry.classification}`);
    if (repo.applied) lines.push(`  committed: ${repo.commit || "yes"}`);
    if (repo.error) lines.push(`  error: ${repo.error.trim()}`);
  }
  return lines.join("\n");
}

function formatAgentStart(result) {
  const lines = ["\nAgent start\n"];
  lines.push(result.ok ? "Status: clean" : "Status: attention needed");
  lines.push(`Registry: ${result.registry}`);
  lines.push(`Repos: ${result.repos.length}`);
  lines.push(`Documents: ${result.documents}`);
  lines.push(`Generated pending: ${result.generated_pending}`);
  lines.push(`Gaps: ${result.gaps}`);
  lines.push(`Privacy leaks: ${result.privacy_leaks}`);
  lines.push(`Active continuations: ${result.active_continuations}`);
  lines.push(`Trail issues: ${result.trail_issues}`);
  lines.push(`Worktree: ${formatCounts(result.worktree_summary) || "clean"}`);
  if (result.task) {
    const orientation = result.orientation || {};
    lines.push(`Task: ${result.task}`);
    lines.push(`Orientation: ${orientation.sufficiency?.status || "unavailable"}`);
    if (orientation.read_first?.length) {
      lines.push(`Read first: ${orientation.read_first.map(item => `${item.repo}/${item.path}`).join(", ")}`);
    }
  }
  const drift = result.git
    .filter(repo => repo.behind || repo.ahead || repo.dirty_count)
    .map(repo => `${repo.repo}=${repo.behind} behind/${repo.ahead} ahead/${repo.dirty_count} dirty`);
  lines.push(`Git drift: ${drift.length ? drift.join(", ") : "clean"}`);
  const overBudget = result.session?.diagnostics?.completed_sources?.filter(source => source.status === "over_budget") || [];
  if (overBudget.length) lines.push(`Over budget: ${overBudget.map(source => `${source.id}=${source.duration_ms}ms`).join(", ")}`);
  lines.push("");
  lines.push("Recommended next actions:");
  for (const action of result.recommended_next_actions) lines.push(`- ${action}`);
  return lines.join("\n");
}

function formatAgentHealth(result) {
  const lines = ["\nAgent health\n"];
  lines.push(result.ok ? "Status: ready" : "Status: attention needed");
  lines.push(`Registry: ${result.registry}`);
  lines.push(`Index available: ${result.context.index_available ? "yes" : "no"}`);
  lines.push(`Modes: ${result.context.modes.join(", ")}`);
  lines.push(`Semantic target: ${result.context.semantic_available && result.context.embedding_target
    ? `${result.context.embedding_target.provider}/${result.context.embedding_target.model_name} (${result.context.embedding_target.dimensions}d)`
    : "none"}`);
  lines.push(`AI router: ${result.ai_router.available ? "available" : "unavailable"} (${result.ai_router.service || "ai-router"})`);
  lines.push(`Router embeddings: ${result.ai_router.capabilities?.embeddings ? "yes" : "no"}`);
  if (result.query_embedding.checked) {
    lines.push(`Query embedding: ${result.query_embedding.ok ? "ok" : "failed"}`
      + (result.query_embedding.actual_dimensions ? ` (${result.query_embedding.actual_dimensions}d)` : ""));
    if (result.query_embedding.error) lines.push(`Query embedding error: ${result.query_embedding.error}`);
  } else {
    lines.push("Query embedding: not checked");
  }
  lines.push("");
  lines.push("Next actions:");
  for (const action of result.next_actions) lines.push(`- ${action}`);
  return lines.join("\n");
}

function formatConsolidate(result) {
  const lines = ["\nConsolidate\n"];
  lines.push(result.ok ? "ok" : "issues:");
  if (result.issues.length) {
    for (const issue of result.issues) lines.push(`- ${issue}`);
  }
  lines.push("");
  if (result.mode === "quick") {
    lines.push("Mode: quick (no generated-view, Git, worktree, or metadata audit)");
    lines.push(`Gaps: ${result.gaps_count}`);
    lines.push(`Privacy leaks: ${result.privacy_leaks_count}`);
    lines.push(`Active continuations: ${result.active_continuations}`);
    if (result.session?.proposed_actions?.length) {
      lines.push("Proposed actions (not run):");
      for (const action of result.session.proposed_actions) lines.push(`- [${action.effect}] ${action.command}`);
    }
    return lines.join("\n");
  }
  lines.push(`Generated: ${result.generated.changes} change(s) across ${result.generated.files} file(s)`);
  lines.push(`Gaps: ${result.gaps.length}`);
  lines.push(`Privacy leaks: ${result.privacy.leaks.length}`);
  lines.push(`Active continuations: ${result.continuations.length}`);
  lines.push(`Continuation index: ${result.continuation_index.continuations} pending; ${result.continuation_index.entry_documents} entry document(s)`);
  lines.push(`Auto-section issues: ${result.auto_sections.issues.length}`);
  lines.push(`Trail lint issues: ${result.trail_lint.issues.length}`);
  lines.push(`Metadata audit: ${result.metadata_audit.complete}/${result.metadata_audit.scanned} complete; ${result.metadata_audit.needs_review} need review`);
  lines.push(`Worktree: ${formatCounts(result.noise_summary) || "clean"}`);
  const drift = result.git
    .filter(repo => repo.behind || repo.ahead || repo.dirty_count)
    .map(repo => `${repo.repo}=${repo.behind} behind/${repo.ahead} ahead/${repo.dirty_count} dirty`);
  lines.push(`Git drift: ${drift.length ? drift.join(", ") : "clean"}`);
  if (result.session?.proposed_actions?.length) {
    lines.push("Proposed actions (not run):");
    for (const action of result.session.proposed_actions) lines.push(`- [${action.effect}] ${action.command}`);
  }
  return lines.join("\n");
}

function formatPrivacy(result) {
  const lines = [`\nPrivacy check (${result.view})\n`];
  if (!result.leaks.length) {
    lines.push("ok");
    return lines.join("\n");
  }
  lines.push(`${result.leaks.length} leak(s):`);
  for (const leak of result.leaks) {
    if (leak.type === "public_to_private_link") lines.push(`- public link: ${leak.from} -> ${leak.to}`);
    else if (leak.type === "generated_private_reference") lines.push(`- generated reference: ${leak.file} mentions ${leak.target}`);
    else lines.push(`- ${JSON.stringify(leak)}`);
  }
  return lines.join("\n");
}

function formatContinuationEmit(result) {
  const c = result.continuation;
  const verb = result.created ? "Emitted" : "Already active";
  const caps = Array.isArray(c.required_capabilities) && c.required_capabilities.length
    ? `\nrequired capabilities: ${c.required_capabilities.join(", ")}`
    : "";
  return `\n${verb} continuation ${c.id}\nkind: ${c.kind}\ntitle: ${c.title}\nfile: ${result.path}${caps}\n`;
}

function formatContinuationList(continuations, status) {
  const lines = [`\nContinuations (${status})\n`];
  if (!continuations.length) {
    lines.push("No continuations match.");
    return lines.join("\n");
  }
  lines.push(`${pad("ID", 14)} ${pad("Status", 10)} ${pad("Kind", 24)} ${pad("Pri", 4, true)} Title`);
  lines.push("-".repeat(90));
  for (const c of continuations) {
    lines.push(`${pad(c.id, 14)} ${pad(c.status, 10)} ${pad(c.kind, 24)} ${pad(c.priority || 0, 4, true)} ${c.title}`);
  }
  return lines.join("\n");
}

function formatContinuationInspect(c) {
  const subject = c.subject?.repo || c.subject?.path ? `${c.subject.repo || "-"} ${c.subject.path || ""}`.trim() : "-";
  const caps = Array.isArray(c.required_capabilities) && c.required_capabilities.length
    ? `\nrequired capabilities: ${c.required_capabilities.join(", ")} -- resolver should use these before answering (not enforced, no matching yet: inseme#111)`
    : "";
  return `\n${c.id}\nstatus: ${c.status}\nkind: ${c.kind}\ntitle: ${c.title}\nsubject: ${subject}\nquestion: ${c.question}${caps}\ncreated: ${c.created_at}\nupdated: ${c.updated_at}\n`;
}

function formatContinuationResolved(c) {
  return `\nContinuation ${c.id}: ${c.status}\nupdated: ${c.updated_at}\n`;
}

function formatContinuationSchema() {
  return [
    "",
    CONTINUATION_PROTOCOL,
    "",
    "Required fields: id, status, kind, title, question, subject, context, expected_response.",
    "Optional: required_capabilities (string[]) -- resolver-facing hint, e.g. \"web_search\";",
    "not matched/enforced by any registry yet (inseme#111 tracks that).",
    "Return is the next continuation of work, not necessarily a literal destination; results are retrievable via the same continuation ID.",
    "Resolution records result availability, not verified delivery or ownership transfer.",
    "Resolution is written by continuation resolve/cancel.",
    "",
    "Liveness (views/list default: alive ≈ open issues):",
    `  alive        → ${CONTINUATION_LIVENESS.alive.join("|")}`,
    `  hibernating  → ${CONTINUATION_LIVENESS.hibernating.join("|")}`,
    `  closed       → ${CONTINUATION_LIVENESS.closed.join("|")}`,
    "",
  ].join("\n");
}

/** Public base for Views Store (fracta / Caddy). */
const VIEWS_STORE_PUBLIC_BASE = process.env.VIEWS_STORE_PUBLIC_BASE || "https://cogentia.fractavolta.com";

/**
 * Optional public site homes when navigation.site_home is a path or missing.
 * Absolute navigation.site_home in .cogentia.json always wins.
 */
const VIEW_SITE_DEFAULTS = Object.freeze({
  FractaVolta: { site_url: "https://fractavolta.com" },
  cogentia: { site_url: "https://jeanhuguesrobert.github.io/cogentia/" },
  survey: { site_url: "https://lepp.fr" },
});

function repoFullName(repo) {
  return repo.github_full_name || repo.github || repo.policy?.github || repo.policy?.github_repo
    || `JeanHuguesRobert/${repo.name}`;
}

function resolveRepoSiteUrl(repo) {
  if (!repo) return null;
  const home = repo.navigation?.site_home;
  if (typeof home === "string" && home.trim()) {
    if (/^https?:\/\//i.test(home)) return home.replace(/\/?$/, "/");
    if (home === "/" && VIEW_SITE_DEFAULTS[repo.name]?.site_url) {
      return VIEW_SITE_DEFAULTS[repo.name].site_url.replace(/\/?$/, "/");
    }
  }
  const def = VIEW_SITE_DEFAULTS[repo.name]?.site_url;
  return def ? def.replace(/\/?$/, "/") : null;
}

function inferViewKind(view) {
  const id = view.id || "";
  if (id.includes("fix-bugs-first")) return "work";
  if (id.includes("continuations")) return "continuations";
  if (id.includes("issues")) return "issues";
  if (id.includes("corpus-state")) return "corpus-state";
  if (id.endsWith("-index") || id === "documents") return "index";
  if (id.endsWith("-concepts") || id === "concepts") return "concepts";
  if (id.endsWith("-env")) return "env";
  if (id.endsWith("-package")) return "package";
  if (id.endsWith("-cogentia")) return "config";
  return "other";
}

function inferViewRelation(view) {
  const id = view.id || "";
  if (id.includes("fix-bugs-first")) return "operational_export";
  if (id.includes("issues") || id.includes("continuations") || id.includes("corpus-state")) {
    return "operational_export";
  }
  if (id.endsWith("-env") || view.redact) return "config_sample";
  if (id.endsWith("-package") || id.endsWith("-cogentia")) return "config_sample";
  if (id.endsWith("-index") || id.endsWith("-concepts") || id === "documents" || id === "concepts") {
    return "derived_mirror";
  }
  return "derived_mirror";
}

function relativeSourcePath(repo, absPath) {
  if (!repo?.path || !absPath) return null;
  const rel = path.relative(repo.path, absPath).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..")) return null;
  return rel;
}

/**
 * Cross-refs: View ↔ GitHub tracked source ↔ optional public site.
 * Same cognitive object, different heat / binding.
 */
function buildViewCrossRefs(ctx, view) {
  const viewId = view.id;
  const file = view.file;
  const kind = view.kind || inferViewKind(view);
  const relation = inferViewRelation(view);
  const viewUrl = `${VIEWS_STORE_PUBLIC_BASE}/views/${encodeURIComponent(file)}${/\.html$/i.test(file) ? "?raw" : ""}`;

  let repoName = view.repo || null;
  let repo = repoName ? ctx.repos.find(r => r.name === repoName) : null;
  let githubPath = null;
  let github = null;

  if (view.source_path && repo) {
    githubPath = relativeSourcePath(repo, view.source_path);
  } else if (view.source_path && !repo) {
    repo = ctx.repos.find(r =>
      view.source_path.startsWith(r.path + path.sep) || view.source_path.startsWith(r.path + "/")
    );
    if (repo) {
      repoName = repo.name;
      githubPath = relativeSourcePath(repo, view.source_path);
    }
  }

  if (!githubPath) {
    if (kind === "continuations") {
      const registry = ctx.repos.find(r => r.role === "registry" || r.name === "JeanHuguesRobert");
      if (registry) {
        repo = registry;
        repoName = registry.name;
        githubPath = ".cogentia/continuations";
      }
    } else if (kind === "issues") {
      github = {
        full_name: "JeanHuguesRobert",
        path: null,
        url: "https://github.com/JeanHuguesRobert?tab=repositories",
        note: "Open issues aggregated across tracked repositories",
      };
    } else if ((kind === "index" || kind === "concepts") && repoName) {
      githubPath = kind === "concepts" ? "research/concepts.md" : "research/index.md";
    }
  }

  if (!github && repo && githubPath) {
    github = {
      full_name: repoFullName(repo),
      path: githubPath,
      url: githubUrl(repo, githubPath),
    };
  } else if (!github && repo && !githubPath && kind !== "issues") {
    github = {
      full_name: repoFullName(repo),
      path: null,
      url: `https://github.com/${repoFullName(repo)}`,
    };
  }

  const siteUrl = resolveRepoSiteUrl(repo);
  const site = siteUrl
    ? {
        url: siteUrl,
        label: repoName === "FractaVolta" ? "FractaVolta site" : `${repoName} site`,
      }
    : null;

  return {
    view_id: viewId,
    view_url: viewUrl,
    relation,
    kind,
    repo: repoName,
    github,
    site,
  };
}

function crossRefsToYaml(crossRefs, indent = 0) {
  const pad = "  ".repeat(indent);
  const lines = [];
  const scalar = (v) => {
    if (v == null) return "null";
    if (typeof v === "boolean" || typeof v === "number") return String(v);
    const s = String(v);
    if (/[:#{}[\],&*!|>'"%@`]|^\s|\s$|[\n\r]/.test(s)) return JSON.stringify(s);
    return s;
  };
  for (const [key, value] of Object.entries(crossRefs)) {
    if (value == null) lines.push(`${pad}${key}: null`);
    else if (typeof value === "object" && !Array.isArray(value)) {
      lines.push(`${pad}${key}:`);
      lines.push(crossRefsToYaml(value, indent + 1));
    } else lines.push(`${pad}${key}: ${scalar(value)}`);
  }
  return lines.join("\n");
}

function stripCrossRefsYamlBlock(fmBody) {
  const lines = fmBody.split(/\r?\n/);
  const out = [];
  let skipping = false;
  for (const line of lines) {
    if (!skipping && /^cross_refs:\s*$/.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping) {
      if (/^\S/.test(line) && !/^\s*$/.test(line)) {
        skipping = false;
        out.push(line);
      }
      continue;
    }
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

/** Inject cross_refs into markdown frontmatter only (non-md unchanged). */
function injectCrossRefsContent(content, crossRefs, fileName) {
  if (!/\.md$/i.test(fileName || "")) return content;
  const yamlBlock = crossRefsToYaml(crossRefs, 1);
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n)?/);
  if (m) {
    const cleaned = stripCrossRefsYamlBlock(m[1]);
    const rest = content.slice(m[0].length);
    return `---\n${cleaned}\n\ncross_refs:\n${yamlBlock}\n---\n${rest.replace(/^\r?\n/, "")}`;
  }
  return `---\ncross_refs:\n${yamlBlock}\n---\n\n${content}`;
}

function listPublishableViews(ctx) {
  const views = [];
  const registryRepo = ctx.repos.find(r => r.role === "registry" || r.name === "JeanHuguesRobert");
  if (!registryRepo) throw new Error("No registry repo found for views");

  // Standard global views
  const standardViews = [
    { id: "fix-bugs-first-dashboard", name: "Fix Bugs First Dashboard", file: "fix-bugs-first-dashboard.md", source: "Fix Bugs First generator", scope: "global", kind: "work", repo: "operium" },
    { id: "fix-bugs-first-dashboard-html", name: "Fix Bugs First Dashboard (HTML)", file: "fix-bugs-first-dashboard.html", source: "Fix Bugs First generator", scope: "global", kind: "work", repo: "operium" },
    { id: "fix-bugs-first-dashboard-json", name: "Fix Bugs First Dashboard (JSON)", file: "fix-bugs-first-dashboard.json", source: "Fix Bugs First generator", scope: "global", kind: "work", repo: "operium" },
    { id: "current-issues-list", name: "Current Issues List", file: "current-issues-list.md", source: "issues export (summary)", scope: "global", kind: "issues" },
    { id: "current-issues", name: "Current Issues (Full)", file: "current-issues.md", source: "issues export (--body --comments)", scope: "global", kind: "issues" },
    { id: "continuations-list", name: "Continuation inventory (aggregate only)", file: "continuations-list.md", source: "public aggregate generator", scope: "global", kind: "continuations" },
    { id: "continuations", name: "Alive Continuations (Full)", file: "continuations.md", source: "continuation export --full (alive)", scope: "global", kind: "continuations" },
    { id: "documents", name: "Documents Index", file: "documents.md", source: "corpus generated", scope: "global", kind: "index" },
    { id: "concepts", name: "Concepts Index", file: "concepts.md", source: "corpus generated", scope: "global", kind: "concepts" },
    { id: "corpus-state", name: "Corpus State Report", file: "corpus-state.md", source: "corpus-state export", scope: "global", kind: "corpus-state" },
    { id: "corpus-state-json", name: "Corpus State (JSON)", file: "corpus-state.json", source: "corpus-state export", scope: "global", kind: "corpus-state" },
  ];

  for (const view of standardViews) {
    const fullPath = path.join(registryRepo.path, view.file);
    if (fs.existsSync(fullPath)) {
      const stat = fs.statSync(fullPath);
      const row = {
        ...view,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    } else {
      views.push({ ...view, exists: false, size: 0, modified: null, cross_refs: buildViewCrossRefs(ctx, view) });
    }
  }

  // Scan repos for repo-specific index.md and concepts.md files
  for (const repo of ctx.repos) {
    if (!canSeeRepo(repo, PUBLIC_VIEW)) continue;

    // Check for research/index.md
    const indexPath = path.join(repo.path, "research", "index.md");
    if (fs.existsSync(indexPath)) {
      const stat = fs.statSync(indexPath);
      const repoPrefix = repo.name;
      const row = {
        id: `${repoPrefix}-index`,
        name: `${repo.name} Index`,
        file: `${repoPrefix}-index.md`,
        source: `corpus generated (${repo.name})`,
        scope: "repo",
        repo: repo.name,
        kind: "index",
        source_path: indexPath,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    }

    // Check for research/concepts.md
    const conceptsPath = path.join(repo.path, "research", "concepts.md");
    if (fs.existsSync(conceptsPath)) {
      const stat = fs.statSync(conceptsPath);
      const repoPrefix = repo.name;
      const row = {
        id: `${repoPrefix}-concepts`,
        name: `${repo.name} Concepts`,
        file: `${repoPrefix}-concepts.md`,
        source: `corpus generated (${repo.name})`,
        scope: "repo",
        repo: repo.name,
        kind: "concepts",
        source_path: conceptsPath,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    }

    // Check for .env files (will be redacted)
    const envPath = path.join(repo.path, ".env");
    if (fs.existsSync(envPath)) {
      const stat = fs.statSync(envPath);
      const repoPrefix = repo.name;
      const row = {
        id: `${repoPrefix}-env`,
        name: `${repo.name} Environment`,
        file: `${repoPrefix}-env.txt`,
        source: `configuration (${repo.name})`,
        scope: "repo",
        repo: repo.name,
        kind: "env",
        source_path: envPath,
        redact: true,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    }

    // Check for .cogentia.json files
    const cogentiaJsonPath = path.join(repo.path, ".cogentia.json");
    if (fs.existsSync(cogentiaJsonPath)) {
      const stat = fs.statSync(cogentiaJsonPath);
      const repoPrefix = repo.name;
      const row = {
        id: `${repoPrefix}-cogentia`,
        name: `${repo.name} Cogentia Config`,
        file: `${repoPrefix}-cogentia.json`,
        source: `configuration (${repo.name})`,
        scope: "repo",
        repo: repo.name,
        kind: "config",
        source_path: cogentiaJsonPath,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    }

    // Check for package.json files
    const packageJsonPath = path.join(repo.path, "package.json");
    if (fs.existsSync(packageJsonPath)) {
      const stat = fs.statSync(packageJsonPath);
      const repoPrefix = repo.name;
      const row = {
        id: `${repoPrefix}-package`,
        name: `${repo.name} Package`,
        file: `${repoPrefix}-package.json`,
        source: `configuration (${repo.name})`,
        scope: "repo",
        repo: repo.name,
        kind: "package",
        source_path: packageJsonPath,
        exists: true,
        size: stat.size,
        modified: stat.mtime.toISOString(),
      };
      row.cross_refs = buildViewCrossRefs(ctx, row);
      views.push(row);
    }
  }

  return views;
}

function formatPublishList(views) {
  const lines = ["\nPublishable Views\n"];
  lines.push(`${pad("ID", 16)} ${pad("Name", 24)} ${pad("Size", 8, true)} ${pad("Status", 8)}`);
  lines.push("-".repeat(90));
  for (const view of views) {
    const size = view.exists ? `${Math.round(view.size / 1024)}KB` : "-";
    const status = view.publication || (view.exists ? "ready" : "missing");
    lines.push(`${pad(view.id, 16)} ${pad(view.name, 24)} ${pad(size, 8, true)} ${pad(status, 8)}`);
  }
  return lines.join("\n");
}

function formatPublishResult(result) {
  const lines = ["\nPublish Results\n"];
  lines.push(`Target: ${result.target}`);
  lines.push(`Published: ${result.published}`);
  lines.push(`Failed: ${result.failed}`);
  if (result.dry_run) lines.push("(dry run, no actual transfer)");
  lines.push("");
  for (const r of result.results) {
    const status = r.success ? "✓" : "✗";
    lines.push(`${status} ${r.view} → ${r.target}`);
    if (r.error) lines.push(`  Error: ${r.error}`);
  }
  return lines.join("\n");
}

function formatIssueList(repo, issues, state) {
  const lines = [`\nGitHub issues (${repo}, ${state})\n`];
  if (!issues.length) {
    lines.push("No issues match.");
    return lines.join("\n");
  }
  lines.push(`${pad("#", 6, true)} ${pad("State", 10)} ${pad("Updated", 20)} Title`);
  lines.push("-".repeat(90));
  for (const issue of issues) {
    lines.push(`${pad(issue.number, 6, true)} ${pad(issue.state || "-", 10)} ${pad((issue.updated_at || "").slice(0, 19), 20)} ${issue.title}`);
  }
  return lines.join("\n");
}

function continuationSchema() {
  return {
    protocol: CONTINUATION_PROTOCOL,
    storage: "host-local SQLite: ~/.local/state/cogentia/continuations/<registry-root-hash>.sqlite",
    statuses: [...CONTINUATION_STATUSES],
    liveness: {
      alive: [...CONTINUATION_LIVENESS.alive],
      hibernating: [...CONTINUATION_LIVENESS.hibernating],
      closed: [...CONTINUATION_LIVENESS.closed],
      note:
        "Views and list default to liveness=alive (status active), analogous to open GitHub issues. " +
        "Hibernating (dormant) wait for unknown conditions; closed are visited graph nodes, not deleted.",
    },
    required: ["id", "status", "kind", "title", "question", "subject", "context", "expected_response"],
    return_semantics: "Reply result in originating continuation slot; optional explicit recipient and/or packet lineage. Handler never inherits parent work ownership or effect authority. Resolution is not proof of delivery.",
    commands: [
      "continuation emit --question <text>",
      "continuation list --status alive|hibernating|closed|active|resolved|cancelled|dormant|all",
      "continuation export --status alive|hibernating|closed|all [--full]",
      "continuation inspect <id>",
      "continuation review --observation-file <json>",
      "continuation review --document-roles",
      "continuation reconcile --document-roles [--exploratory-only] [--apply]",
      "continuation resolve <id> <result.json>",
      "continuation resume <id> <result.json>",
      "continuation audit-backfill [<id>|all]",
      "continuation cancel <id> --reason <text>",
    ],
  };
}

function resolveIssueRepo(ctx, repoArg) {
  if (repoArg.includes("/")) {
    const full_name = normalizeGitHubFullName(repoArg);
    const name = full_name ? full_name.split("/").pop() : repoArg.split("/").pop();
    const registered = ctx.repos.find(repo => sameGitHubFullName(repo.github_full_name || "", full_name) || repo.name === name);
    if (registered) return {
      ...registered,
      full_name: registered.full_name || registered.github_full_name || full_name || repoArg,
      github_full_name: registered.github_full_name || full_name || repoArg,
    };
    return {
      name,
      full_name: full_name || repoArg,
      path: "",
      github_full_name: full_name || repoArg,
      owner: full_name ? full_name.split("/")[0] : "",
      policy: { default_scope: "all" },
    };
  }
  const repo = ctx.repos.find(r => r.name === repoArg);
  if (!repo) throw new Error(`Unknown registered repo: ${repoArg}`);
  const fullName = repo.github_full_name || repo.policy?.github || repo.policy?.github_repo || githubFullNameFromRemote(repo);
  if (!fullName) throw new Error(`Cannot determine GitHub repository for ${repo.name}. Pass owner/name explicitly.`);
  // Preserve the registered repository policy: downstream view checks must not
  // receive a lossy GitHub locator with policy omitted (HTTP 500 regression).
  return { ...repo, full_name: fullName };
}

function githubFullNameFromRemote(repo) {
  const key = path.resolve(repo.path || "");
  if (gitRemoteFullNameCache.has(key)) return gitRemoteFullNameCache.get(key);
  let name = "";
  try {
    const remote = execFileSync("git", ["-C", repo.path, "remote", "get-url", "origin"], { encoding: "utf8" }).trim();
    name = parseGitHubFullName(remote);
  } catch {
    name = "";
  }
  gitRemoteFullNameCache.set(key, name);
  return name;
}

function parseGitHubFullName(remote) {
  const clean = String(remote || "").trim().replace(/\.git$/i, "");
  let m = clean.match(/github\.com[:/](.+\/.+)$/i);
  if (!m) m = clean.match(/^https?:\/\/[^/]+\/(.+\/.+)$/i);
  return m ? normalizeGitHubFullName(m[1].replace(/^\/+/, "")) : "";
}


function sameGitHubFullName(a, b) {
  const left = normalizeGitHubFullName(a).toLowerCase();
  const right = normalizeGitHubFullName(b).toLowerCase();
  return !!left && !!right && left === right;
}

function ghJson(args) {
  try {
    const [command, ...commandArgs] = ghExecCommand();
    const raw = execFileSync(command, [...commandArgs, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return parseJsonText(raw || "null", `gh ${args.join(" ")}`);
  } catch (e) {
    const stderr = e.stderr ? String(e.stderr).trim() : "";
    const detail = stderr || e.message || "unknown gh error";
    throw new Error(`gh failed: ${detail}`);
  }
}

function ghExecCommand() {
  const override = String(process.env.COGENTIA_GH_EXEC || "").trim();
  if (!override) return ["gh"];
  try {
    const parsed = JSON.parse(override);
    if (Array.isArray(parsed) && parsed.length) return parsed.map(part => String(part));
  } catch {}
  return [override];
}

/**
 * Direct-call-with-graceful-fallback for `gh`.
 *
 * Per the capability-availability judgment boundary (see
 * research/portable_continuations_and_judgment_boundaries.md): attempt the
 * direct subprocess call, bounded by a timeout so "quickly" is actually
 * enforced, not assumed. On ANY failure -- not installed, unauthenticated,
 * network error, or timeout -- defer rather than throw: return a failure
 * descriptor the caller can turn into a capability-delegation continuation.
 * Does not change ghJson()/issues * itself; this is additive.
 */
function ghJsonOrDefer(args, { timeoutMs = 6000 } = {}) {
  try {
    const [command, ...commandArgs] = ghExecCommand();
    const raw = execFileSync(command, [...commandArgs, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: timeoutMs,
    });
    return { ok: true, result: parseJsonText(raw || "null", `gh ${args.join(" ")}`) };
  } catch (e) {
    const stderr = e.stderr ? String(e.stderr).trim() : "";
    const timedOut = e.signal === "SIGTERM" || e.code === "ETIMEDOUT";
    const detail = timedOut ? `timed out after ${timeoutMs}ms` : (stderr || e.message || "unknown gh error");
    return { ok: false, error: detail, command: ["gh", ...args].join(" ") };
  }
}

/**
 * Emit a capability-delegation continuation: the direct call could not be
 * made (see ghJsonOrDefer), so ask the caller to obtain the result by
 * whatever means it judges best and supply it back. Distinct from a
 * content-judgment continuation -- this one asks for *data*, not a
 * decision; the caller's supplied result may still need a follow-up
 * content-judgment continuation once available.
 */
function emitCapabilityContinuation(ctx, { capability, command, reason, task, subject = {}, context = {} }) {
  return emitContinuation(ctx, {
    kind: "capability-delegation",
    title: `${capability} unavailable: ${task || "supply result directly"}`,
    question: task || `Run ${command} yourself (or an equivalent) and supply the result.`,
    dedupe_key: `capability:${capability}:${command}`,
    subject,
    context: {
      capability,
      command,
      reason,
      ...context,
    },
    expected_response: {
      format: "json",
      required: ["result"],
    },
  });
}

/**
 * "I don't understand" rather than "it's impossible": when cogentia.js
 * itself lacks information it needs to proceed -- not because an external
 * tool is unreachable, but because the answer isn't derivable from what it
 * already knows -- prefer emitting a continuation carrying the cause over
 * throwing. A thrown error is a dead end; a continuation is resumable.
 */
function emitClarificationContinuation(ctx, { question, reason, dedupeKey, subject = {}, context = {} }) {
  return emitContinuation(ctx, {
    kind: "clarification",
    title: question,
    question,
    dedupe_key: dedupeKey || "",
    subject,
    context: { reason, ...context },
    expected_response: {
      format: "json",
      required: ["answer"],
    },
  });
}

function normalizeGitHubIssue(issue) {
  const labels = Array.isArray(issue.labels) ? issue.labels.map(label => typeof label === "string" ? label : label.name).filter(Boolean) : [];
  const author = typeof issue.author === "string" ? issue.author : issue.author?.login || "";
  return {
    number: Number(issue.number || 0),
    title: issue.title || "",
    state: issue.state || "",
    state_reason: issue.stateReason || "",
    labels,
    author,
    updated_at: issue.updatedAt || "",
    closed_at: issue.closedAt || "",
    url: issue.url || "",
    body: issue.body || "",
    comments: Array.isArray(issue.comments) ? issue.comments : [],
  };
}

function buildIssuePacket(repo, issue) {
  const body = issue.body || "";
  const comments = Array.isArray(issue.comments) ? issue.comments : [];
  const commentsText = comments
    .map((comment, index) => {
      const author = typeof comment.author === "string" ? comment.author : comment.author?.login || "";
      const created = comment.createdAt || comment.created_at || "";
      const updated = comment.updatedAt || comment.updated_at || "";
      const header = [`Comment ${index + 1}`, author ? `@${author}` : "", created ? `created ${created}` : "", updated && updated !== created ? `updated ${updated}` : ""]
        .filter(Boolean)
        .join(" · ");
      return [header, String(comment.body || "").trim()].filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
  const issueBody = [body.trim(), commentsText ? `## Comments\n\n${commentsText}` : ""].filter(Boolean).join("\n\n").trim();
  const targetDocs = extractIssueTargetDocuments(body);
  const closure = extractIssueSection(body, [
    "Expected closure condition",
    "Critères de clôture",
    "Critere de cloture",
    "Closure condition",
  ]);
  const nextStep = extractIssueSection(body, [
    "Agent-resumable next step",
    "Agent-resumable next steps",
    "Next exploration step",
    "Prochaine continuation",
  ]);
  const risks = extractIssueSection(body, ["Risks", "Risques", "Risks / objections", "Risks of over-interpretation"]);
  return {
    ok: true,
    type: "cogentia.issue_continuation.v1",
    repository: repo.full_name
      || repo.github_full_name
      || repo.policy?.github
      || repo.policy?.github_repo
      || githubFullNameFromRemote(repo)
      || repo.name,
    issue: issue.number,
    title: issue.title,
    status: String(issue.state || "").toLowerCase(),
    state_reason: issue.state_reason || "",
    labels: issue.labels,
    url: issue.url,
    updated_at: issue.updated_at,
    closed_at: issue.closed_at,
    target_documents: targetDocs,
    comments,
    closure_condition: closure,
    risks,
    agent_task: nextStep || "Review the issue and decide whether it should be addressed, deferred, transformed, or closed as already handled.",
    issue_body: issueBody,
  };
}

function extractIssueTargetDocuments(body) {
  const out = new Set();
  const targetSection = extractIssueSection(body, ["Target documents", "Target files", "Emplacement proposé"]);
  const haystack = targetSection || body;
  const pathRe = /`([^`\n]+\.(?:md|js|ts|json|yml|yaml))`/gi;
  let m;
  while ((m = pathRe.exec(haystack))) out.add(m[1].replace(/\\/g, "/"));
  for (const line of haystack.split(/\r?\n/)) {
    const bullet = line.match(/^\s*[-*]\s+([^`#\n]+\.(?:md|js|ts|json|yml|yaml))\s*$/i);
    if (bullet) out.add(bullet[1].trim().replace(/\\/g, "/"));
  }
  return [...out];
}

function extractIssueSection(body, headings) {
  if (!body) return "";
  const lines = body.split(/\r?\n/);
  const wanted = new Set(headings.map(normalizeHeading));
  let start = -1;
  let startLevel = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(#{2,6})\s+(.+?)\s*$/);
    if (!m) continue;
    if (wanted.has(normalizeHeading(m[2]))) {
      start = i + 1;
      startLevel = m[1].length;
      break;
    }
  }
  if (start < 0) return "";
  const chunk = [];
  for (let i = start; i < lines.length; i++) {
    const m = lines[i].match(/^(#{2,6})\s+/);
    if (m && m[1].length <= startLevel) break;
    chunk.push(lines[i]);
  }
  return chunk.join("\n").trim();
}

function normalizeHeading(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

function renderIssuePacket(packet) {
  const lines = [
    "---",
    `type: ${yamlScalar(packet.type)}`,
    `document_kind: ${yamlScalar("issue_packet")}`,
    `source_kind: ${yamlScalar("issue")}`,
    `repository: ${yamlScalar(packet.repository)}`,
    `issue: ${packet.issue}`,
    `title: ${yamlScalar(packet.title)}`,
    `status: ${yamlScalar(packet.status)}`,
    `state_reason: ${yamlScalar(packet.state_reason || "")}`,
    `url: ${yamlScalar(packet.url)}`,
    `issue_number: ${packet.issue}`,
    `issue_state: ${yamlScalar(packet.status)}`,
    `issue_url: ${yamlScalar(packet.url)}`,
    `issue_updated_at: ${yamlScalar(packet.updated_at || "")}`,
    `issue_closed_at: ${yamlScalar(packet.closed_at || "")}`,
    `content_hash: ${yamlScalar(packet.content_hash || "")}`,
    `updated_at: ${yamlScalar(packet.updated_at || "")}`,
    `closed_at: ${yamlScalar(packet.closed_at || "")}`,
    "labels:",
    ...yamlList(packet.labels),
    "target_documents:",
    ...yamlList(packet.target_documents),
    "---",
    "",
    `# Issue #${packet.issue} - ${packet.title}`,
    "",
    `Repository: ${packet.repository}`,
    `Status: ${packet.status}${packet.state_reason ? ` (${packet.state_reason})` : ""}`,
    `URL: ${packet.url}`,
    "",
    "## Agent task",
    "",
    packet.agent_task || "-",
    "",
    "## Closure condition",
    "",
    packet.closure_condition || "-",
    "",
    "## Risks",
    "",
    packet.risks || "-",
    "",
    "## Issue body",
    "",
    packet.issue_body || "-",
  ];
  return lines.join("\n");
}

function preserveIssuePacketMetadata(existingText, generatedText) {
  const existingMatch = String(existingText || "").match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n/);
  const generatedMatch = String(generatedText || "").match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n/);
  if (!existingMatch || !generatedMatch) return generatedText;

  let existingMetadata;
  let generatedMetadata;
  try {
    existingMetadata = js_yaml.load(existingMatch[1]);
    generatedMetadata = js_yaml.load(generatedMatch[1]);
  } catch (error) {
    throw new Error(`Cannot preserve existing issue packet metadata: ${error.message}`);
  }
  if (!existingMetadata || typeof existingMetadata !== "object" || Array.isArray(existingMetadata)) return generatedText;
  if (!generatedMetadata || typeof generatedMetadata !== "object" || Array.isArray(generatedMetadata)) return generatedText;

  const generatedKeys = new Set(Object.keys(generatedMetadata));
  const extensions = Object.fromEntries(
    Object.entries(existingMetadata).filter(([key]) => !generatedKeys.has(key)),
  );
  if (Object.keys(extensions).length === 0) return generatedText;

  const mergedFrontmatter = js_yaml.dump({ ...generatedMetadata, ...extensions }, {
    lineWidth: -1,
    noRefs: true,
  });
  return `---\n${mergedFrontmatter}---\n${generatedText.slice(generatedMatch[0].length)}`;
}

function formatIssueSync(result) {
  const lines = ["\nIssue sync\n"];
  lines.push(`Repositories: ${result.repositories.length}`);
  lines.push(`Issues written: ${result.written}`);
  lines.push(`Issues unchanged: ${result.unchanged}`);
  lines.push(`Issues removed: ${result.removed}`);
  if (result.preflight_failed?.length) {
    lines.push("", "Preflight failed; no issue packets were written:");
    for (const item of result.preflight_failed) lines.push(`- ${item.repo}: ${item.path} (${item.error})`);
  }
  if (result.errors.length) {
    lines.push("");
    lines.push("Errors:");
    for (const error of result.errors) {
      lines.push(`- ${error.repository}: ${error.error}`);
    }
  }
  return lines.join("\n");
}

function syncIssuePackets(ctx, options = {}) {
  const repoArg = options.repoArg || "all";
  const state = options.state || "all";
  const limit = boundedInteger(options.limit, 100, 1, 100);
  const repos = repoArg === "all"
    ? ctx.repos
    : [resolveIssueRepo(ctx, repoArg)];
  const result = {
    ok: true,
    repo: repoArg,
    state,
    limit,
    repositories: repos.map(repo => ({ name: repo.name, full_name: repo.full_name || repo.github_full_name || repo.name })),
    written: 0,
    unchanged: 0,
    removed: 0,
    errors: [],
  };
  result.preflight_failed = preflightWritableTargets(repos.map(repo => ({
    repo: repo.name,
    path: ".cogentia/issues",
    full_path: path.join(repo.path, ".cogentia", "issues"),
  })));
  if (result.preflight_failed.length) {
    result.ok = false;
    return result;
  }
  for (const repo of repos) {
    try {
      const repoResult = syncIssuePacketsForRepo(ctx, repo, { state, limit });
      result.written += repoResult.written;
      result.unchanged += repoResult.unchanged;
      result.removed += repoResult.removed;
      if (repoResult.error) result.errors.push({ repository: repo.full_name || repo.name, error: repoResult.error });
    } catch (error) {
      result.errors.push({ repository: repo.full_name || repo.name, error: error.message });
    }
  }
  result.ok = result.errors.length === 0;
  return result;
}

function syncIssuePacketsForRepo(ctx, repo, { state = "all", limit = 100 } = {}) {
  const repoFull = repo.full_name || repo.github_full_name || repo.policy?.github || repo.policy?.github_repo || githubFullNameFromRemote(repo) || repo.name;
  const cacheDir = path.join(repo.path, ".cogentia", "issues", slug(repoFull) || repo.name || "repo");
  fs.mkdirSync(cacheDir, { recursive: true });
  const listCall = ghJsonOrDefer([
    "issue", "list",
    "--repo", repoFull,
    "--state", state,
    "--limit", String(limit),
    "--json", "number,title,state,updatedAt,closedAt,url,labels,author",
  ]);
  if (!listCall.ok) {
    const cont = ctx ? emitCapabilityContinuation(ctx, {
      capability: "gh",
      command: listCall.command,
      reason: listCall.error,
      task: `List ${state} issues for ${repoFull} and supply them as JSON (fields: number,title,state,updatedAt,closedAt,url,labels,author) so they can be synced to .cogentia/issues/.`,
      subject: { repo: repo.name },
      context: { repo: repoFull, state, limit },
    }) : null;
    return { written: 0, unchanged: 0, removed: 0, error: listCall.error, deferred: true, continuation: cont?.continuation?.id || null };
  }
  const issues = listCall.result.map(normalizeGitHubIssue);
  const seen = new Set();
  let written = 0;
  let unchanged = 0;
  const deferredIssues = [];
  for (const issue of issues) {
    const viewCall = ghJsonOrDefer([
      "issue", "view", String(issue.number),
      "--repo", repoFull,
      "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body,comments",
    ]);
    if (!viewCall.ok) {
      deferredIssues.push({ issue: issue.number, reason: viewCall.error });
      continue;
    }
    const detail = normalizeGitHubIssue(viewCall.result);
    const packet = buildIssuePacket({ ...repo, full_name: repoFull }, detail);
    packet.content_hash = sha(`${packet.repository}\n${packet.issue}\n${packet.updated_at}\n${packet.title}\n${packet.issue_body || ""}`);
    const file = path.join(cacheDir, `issue-${String(packet.issue).padStart(5, "0")}.md`);
    seen.add(path.resolve(file));
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const rendered = preserveIssuePacketMetadata(before, renderIssuePacket(packet));
    if (before !== rendered) {
      fs.writeFileSync(file, ensureFinalNewline(rendered), "utf8");
      written++;
    } else {
      unchanged++;
    }
  }
  if (deferredIssues.length && ctx) {
    emitCapabilityContinuation(ctx, {
      capability: "gh",
      command: `gh issue view --repo ${repoFull}`,
      reason: deferredIssues.map(d => `#${d.issue}: ${d.reason}`).join("; "),
      task: `Fetch full detail (title,body,comments) for issues ${deferredIssues.map(d => `#${d.issue}`).join(", ")} in ${repoFull} that failed during sync.`,
      subject: { repo: repo.name },
      context: { repo: repoFull, deferred_issues: deferredIssues },
    });
  }
  let removed = 0;
  // seen stays empty for issues that failed their view call -- their existing
  // cached file (if any) is intentionally left alone rather than removed,
  // since we don't know if it's still current.
  for (const issue of deferredIssues) {
    const file = path.join(cacheDir, `issue-${String(issue.issue).padStart(5, "0")}.md`);
    seen.add(path.resolve(file));
  }
  for (const entry of fs.readdirSync(cacheDir)) {
    const full = path.join(cacheDir, entry);
    if (!entry.toLowerCase().endsWith(".md")) continue;
    if (seen.has(path.resolve(full))) continue;
    fs.rmSync(full, { force: true });
    removed++;
  }
  return { written, unchanged, removed, deferred_issues: deferredIssues };
}

function codeSearchReport(ctx, { repoArg = "cogentia", query = "", limit = 20, view = PUBLIC_VIEW, strategy = "local" } = {}) {
  const repo = ctx.repos.find(item => item.name === repoArg || item.github_full_name === repoArg);
  if (!repo) return { ok: false, error: "unknown_registered_repository" };
  if (!canSeeRepo(repo, view) || (isPublicView(view) && repoVisibility(repo) !== "public")) return { ok: false, error: "repository_not_visible" };
  strategy = String(strategy);
  if (!["local", "remote_first"].includes(strategy)) return { ok: false, error: "invalid_strategy" };
  const needle = String(query).trim();
  if (!needle || needle.length > 200) return { ok: false, error: "invalid_query" };
  const ignored = loadIgnore(repo.path);
  const visibilityCache = new Map();
  const allowed = relPath => {
    if (!isPublicView(view)) return true;
    if (relPath.startsWith(".cogentia/") || /(^|\/)(?:personal|private|secrets)(\/|$)/i.test(relPath)
      || /(^|\/)\.env(?:\.|$)/.test(relPath) || matchesIgnore(relPath, ignored)) return false;
    if (repo.policy.default_scope === "research" && !relPath.startsWith("research/")) return false;
    if (!/\.md$/i.test(relPath)) return true;
    if (!visibilityCache.has(relPath)) {
      const file = spawnSync("git", ["-C", repo.path, "show", "HEAD:" + relPath],
        { encoding: "utf8", timeout: 8000, maxBuffer: 1024 * 1024 });
      const fm = file.status === 0 ? parseFrontmatter(file.stdout).data : null;
      const visibility = fm ? documentVisibility(repo, relPath, fm) : null;
      visibilityCache.set(relPath, !!(fm && fm.public !== false && fm.published !== false && visibility && visibility.level === "public" && visibility.public_presence === "full"));
    }
    return visibilityCache.get(relPath);
  };
  // Optional remote-first: fall back only on quota/transport/server errors.
  // Authentication/authorization errors must not trigger an alternate data route.
  let fallback = null;
  if (strategy === "remote_first") {
    const fullName = repo.github_full_name || repo.policy?.github || githubFullNameFromRemote(repo);
    if (fullName) {
      const remote = spawnSync("gh", ["api", "-X", "GET", "search/code", "-f",
        "q=" + JSON.stringify(needle) + " repo:" + fullName, "-f", "per_page=" + limit],
        { encoding: "utf8", timeout: 12000, maxBuffer: 1024 * 1024 });
      if (remote.status === 0) {
        try {
          const response = JSON.parse(remote.stdout);
          const permittedRemote = (response.items || []).filter(item => allowed(item.path));
          const results = permittedRemote.slice(0, limit).map(item => ({
            path: item.path, line: null, snippet: null, url: item.html_url,
          }));
          return { ok: true, schema: "cogentia.code-search.v1", repo: repo.name,
            commit: null, source: "github_code_search", query: needle, results,
            truncated: Number(response.total_count || 0) > (response.items || []).length || permittedRemote.length > limit, count: results.length,
            freshness: "remote_index_not_commit_pinned" };
        } catch { return { ok: false, error: "remote_invalid_response" }; }
      }
      const details = String(remote.stderr || "");
      if (/401|403|404|forbidden|not found|authentication/i.test(details)
        && !/rate.limit|secondary.rate|429/i.test(details))
        return { ok: false, error: "remote_access_denied" };
      if (!remote.error && !/429|rate.limit|secondary.rate|5\d\d|timed.out|timeout|connect|unavailable/i.test(details))
        return { ok: false, error: "remote_unclassified_failure" };
      fallback = { reason: "github_quota_or_transport" };
    } else fallback = { reason: "remote_locator_missing" };
  }
  // No shell, no remote API, no untracked files: search exactly the committed tree.
  const sha = spawnSync("git", ["-C", repo.path, "rev-parse", "HEAD"],
    { encoding: "utf8", timeout: 10000 });
  if (sha.status !== 0) return { ok: false, error: "git_revision_unavailable" };
  const grep = spawnSync("git", ["-C", repo.path, "grep", "-n", "-I", "-F", "-e", needle, "HEAD", "--"],
    { encoding: "utf8", timeout: 15000, maxBuffer: 1024 * 1024 * 2 });
  if (grep.error || (grep.status !== 0 && grep.status !== 1)) {
    return { ok: false, error: "git_search_failed" };
  }
  const lines = String(grep.stdout || "").split("\n").filter(Boolean);
  const permitted = lines.map(raw => /^HEAD:(.*?):(\d+):(.*)$/.exec(raw))
    .filter(match => match && allowed(match[1]));
  const results = permitted.slice(0, limit).map(match => ({
    path: match[1], line: Number(match[2]), snippet: match[3].slice(0, 350)
  }));
  return { ok: true, schema: "cogentia.code-search.v1", repo: repo.name,
    commit: sha.stdout.trim(), source: "git_committed_tree", query: needle,
    results, truncated: permitted.length > limit, count: results.length, fallback, freshness: "local_commit_not_remote_verified" };
}

function issueListReport(ctx, { repoArg = "all", state = "open", limit = 25, view = PUBLIC_VIEW } = {}) {
  const repos = repoArg === "all"
    ? ctx.repos.filter(repo => canSeeRepo(repo, view))
    : [resolveIssueRepo(ctx, repoArg)];
  // Visibility enforcement precedes any remote lookup, including explicit repo selectors.
  if (repos.some(repo => !canSeeRepo(repo, view))) {
    return { ok: false, error: "repository_not_visible" };
  }
  const issues = [];
  const repository_errors = [];
  for (const repo of repos) {
    try {
      const rows = ghJson([
        "issue", "list", "--repo", repo.full_name || repo.github_full_name,
        "--state", state, "--limit", String(limit),
        "--json", "number,title,state,updatedAt,closedAt,url,labels,author",
      ]);
      issues.push(...rows.map(issue => ({
        repository: repo.full_name || repo.github_full_name,
        ...normalizeGitHubIssue(issue),
      })));
    } catch (error) {
      repository_errors.push({ repository: repo.full_name || repo.github_full_name, error: error.message });
    }
  }
  return { ok: repository_errors.length === 0, schema: "cogentia.issues-list.v1",
    request: { repo: repoArg, state, limit, view }, issues, repository_errors };
}

function issueGraphReport(ctx, { repoArg = "all", state = "open", limit = 25, view = PUBLIC_VIEW } = {}) {
  const inventory = buildInventory(ctx);
  const repos = repoArg === "all"
    ? ctx.repos.filter(repo => canSeeRepo(repo, view))
    : [resolveIssueRepo(ctx, repoArg)];
  if (repos.some(repo => !canSeeRepo(repo, view))) {
    return { ok: false, error: "repository_not_visible", request: { repo: repoArg, state, limit, view } };
  }
  const packets = [];
  const repoErrors = [];
  for (const repo of repos) {
    try {
      const issues = ghJson([
        "issue", "list",
        "--repo", repo.full_name,
        "--state", state,
        "--limit", String(limit),
        "--json", "number,title,state,updatedAt,closedAt,url,labels,author,body",
      ]);
      for (const issue of issues.map(normalizeGitHubIssue)) {
        packets.push(buildIssuePacket(repo, issue));
      }
    } catch (error) {
      repoErrors.push({ repository: repo.full_name, error: error.message });
    }
  }
  const report = buildIssueGraph(packets, {
    generatedAt: new Date().toISOString(),
    resolveTarget: (ref, packet) => resolveIssueGraphTarget(inventory, ref, packet),
  });
  report.request = { repo: repoArg, state, limit, view };
  report.repository_errors = repoErrors;
  report.repositories_requested = repos.map(repo => ({
    name: repo.name,
    full_name: repo.full_name,
    visible: canSeeRepo(repo, view),
  }));
  report.ok = repoErrors.length === 0;
  return report;
}

function exportIssues(ctx, options = {}) {
  const repoArg = options.repoArg || "all";
  const state = options.state || "open";
  const includeBody = options.includeBody || false;
  const includeComments = options.includeComments || false;
  const outputPath = options.outputPath || null;
  const both = options.both || false; // Generate both list and full

  // Default output: registry repo (JeanHuguesRobert) or .cogentia/
  let targetRepo = ctx.repos.find(r => r.role === "registry" || r.name === "JeanHuguesRobert");

  // Determine base filename and target paths
  let baseName, listPath, fullPath;
  if (repoArg === "all") {
    baseName = "current-issues";
  } else {
    const repoName = repoArg.replace(/.*[\/\\]/, ''); // Extract just repo name
    baseName = `${repoName}-current-issues`;
  }

  if (outputPath) {
    // User specified output - use it directly
    listPath = includeBody ? outputPath : outputPath; // Same path when user specifies
    fullPath = outputPath;
  } else if (targetRepo) {
    listPath = path.join(targetRepo.path, `${baseName}-list.md`);
    fullPath = path.join(targetRepo.path, `${baseName}.md`);
  } else {
    listPath = path.join(ctx.rootPath, ".cogentia", `${baseName}-list.md`);
    fullPath = path.join(ctx.rootPath, ".cogentia", `${baseName}.md`);
  }

  // Choose output path based on content inclusion
  let targetPath = (includeBody || includeComments) ? fullPath : listPath;

  const repos = repoArg === "all"
    ? ctx.repos
        .filter(repo => canSeeRepo(repo, PUBLIC_VIEW))
        .filter(repo => repo.full_name || repo.github_full_name || repo.name)
    : [resolveIssueRepo(ctx, repoArg)];

  const issuesByRepo = new Map();
  const repoErrors = [];
  const excludedPrivateRepositories = [];
  let totalIssues = 0;
  const issueFields = includeBody || includeComments
    ? "number,title,state,updatedAt,closedAt,url,labels,author,body,comments"
    : "number,title,state,updatedAt,closedAt,url,labels";

  for (const repo of repos) {
    try {
      // Construct GitHub full name if not present
      const repoFull = repo.full_name || repo.github_full_name || `JeanHuguesRobert/${repo.name}`;
      const visibility = ghJson(["repo", "view", repoFull, "--json", "isPrivate"]);
      if (typeof visibility.isPrivate !== "boolean") throw new Error(`GitHub visibility unavailable for ${repoFull}`);
      if (visibility.isPrivate) {
        excludedPrivateRepositories.push(repoFull);
        continue;
      }
      const issues = ghJson([
        "issue", "list",
        "--repo", repoFull,
        "--state", state,
        "--limit", "1000",
        "--json", issueFields,
      ]);
      if (issues.length >= 1000) throw new Error(`Issue list for ${repoFull} reached the export limit of 1000`);
      const normalized = issues.map(normalizeGitHubIssue);
      if (normalized.length > 0) {
        issuesByRepo.set(repo.name || repoFull, { repo, issues: normalized, repoFull });
        totalIssues += normalized.length;
      }
    } catch (error) {
      const repoFull = repo.full_name || repo.github_full_name || `JeanHuguesRobert/${repo.name}`;
      repoErrors.push({ repository: repoFull, error: error.message });
    }
  }

  if (repoErrors.length) {
    return {
      ok: false,
      repoArg,
      state,
      output_path: null,
      repository_errors: repoErrors,
      excluded_private_repositories: excludedPrivateRepositories,
    };
  }

  // Generate markdown
  const isFullContent = includeBody || includeComments;
  const titleSuffix = isFullContent ? "" : " List";
  const title = repoArg === "all"
    ? `Current Issues${titleSuffix} - JeanHuguesRobert Organization`
    : `${repoArg.replace(/.*[\/\\]/, '')} Issues${titleSuffix}`;

  const lines = [];
  lines.push("---");
  lines.push(`title: "${title}"`);
  lines.push("author: unknown");
  lines.push("affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica");
  lines.push(`date: '${today()}'`);
  lines.push("license: CC BY-SA 4.0");
  lines.push("language: en");
  lines.push("document_role: operational");
  lines.push("document_kind: issue-index");
  lines.push("visibility: public");
  lines.push("lifecycle_state: active");
  lines.push(`canonical_url: https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/${baseName}${isFullContent ? "" : "-list"}.md`);
  lines.push("status: working-paper");
  lines.push("update_policy: UP-DEFAULT-REVIEWED");
  lines.push(`last_modified_at: ${today()}`);
  lines.push("generated_by: cogentia.js");
  lines.push(`generated_at: ${new Date().toISOString()}`);
  lines.push(`total_issues: ${totalIssues}`);
  lines.push(`content_type: ${isFullContent ? "full" : "list"}`);
  lines.push("source_system: GitHub Issues API");
  lines.push("provenance:");
  lines.push("  origin_type: generated");
  lines.push("  origin_repository: JeanHuguesRobert/cogentia");
  lines.push("  origin_ref: unknown");
  lines.push(`  origin_date: '${today()}'`);
  lines.push("  derived_from: []");
  lines.push("review:");
  lines.push("  status: unreviewed");
  lines.push("  reviewed_by: []");
  lines.push("---");
  lines.push("");
  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`_${GENERATED_NOTE}_`);
  lines.push("");
  lines.push(`**Total: ${totalIssues} open issues**`);
  if (!isFullContent) {
    lines.push("");
    lines.push("*For full content including issue bodies and comments, use `--body --comments`*");
  }
  lines.push("");

  // Order repositories consistently
  const repoOrder = ["FractaVolta", "cogentia", "inseme", "barons-Mariani", "operium", "registre-mariani", "ubikia", "Inox", "simpli", "marenostrum", "survey", "Rhuma", "pertitellu"];
  const sortedRepos = Array.from(issuesByRepo.entries()).sort((a, b) => {
    const aIdx = repoOrder.indexOf(a[0]);
    const bIdx = repoOrder.indexOf(b[0]);
    const aOrder = aIdx >= 0 ? aIdx : 999;
    const bOrder = bIdx >= 0 ? bIdx : 999;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a[0].localeCompare(b[0]);
  });

  // First pass: collect issue IDs for TOC (for full content only)
  const issueIds = new Map(); // repoName -> [{number, title, anchor}]
  if (isFullContent) {
    for (const [repoName, { repo, issues }] of sortedRepos) {
      const repoIssues = [];
      for (const issue of issues) {
        // Create a simple anchor from issue number and title
        const anchor = `issue-${issue.number}-${issue.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').substring(0, 30)}`;
        repoIssues.push({ number: issue.number, title: issue.title, anchor });
      }
      issueIds.set(repoName, repoIssues);
    }
  }

  // Add TOC for full content
  if (isFullContent) {
    lines.push("## Table of Contents");
    lines.push("");
    for (const [repoName, repoIssues] of issueIds) {
      lines.push(`### ${repoName}`);
      lines.push("");
      for (const { number, title, anchor } of repoIssues) {
        lines.push(`- [#${number}: ${title}](#${anchor})`);
      }
      lines.push("");
    }
    lines.push("---");
    lines.push("");
  }

  for (const [repoName, { repo, issues }] of sortedRepos) {
    lines.push(`## ${repoName} (${issues.length} issue${issues.length > 1 ? "s" : ""})`);
    lines.push("");

    for (const issue of issues) {
      const labels = Array.isArray(issue.labels) ? issue.labels.join(", ") : "";
      const createdDate = issue.closed_at || issue.updated_at || "";
      const updatedDate = issue.updated_at || "";

      // Add anchor ID for TOC linking
      const anchor = isFullContent ? ` {#${issueIds.get(repoName)?.find(i => i.number === issue.number)?.anchor}}` : "";
      lines.push(`### [#${issue.number}] ${issue.title}${anchor}`);
      lines.push(`**URL:** ${issue.url} | **State:** ${issue.state}`);
      if (updatedDate) lines.push(`**Updated:** ${updatedDate}`);
      if (labels) lines.push(`**Labels:** ${labels}`);
      lines.push("");

      if (includeBody && issue.body) {
        lines.push(issue.body);
        lines.push("");
      }

      if (includeComments && Array.isArray(issue.comments) && issue.comments.length > 0) {
        lines.push(`**Comments (${issue.comments.length}):**`);
        for (const comment of issue.comments) {
          const author = typeof comment === "string" ? comment : (comment.author?.login || "Unknown");
          const body = typeof comment === "string" ? "" : (comment.body || "");
          const created = typeof comment === "string" ? "" : (comment.createdAt || "");
          if (body) {
            const createdStr = created ? ` (${new Date(created).toLocaleDateString("fr-FR")})` : "";
            lines.push(`- **${author}${createdStr}:** ${body.substring(0, 200)}${body.length > 200 ? "..." : ""}`);
          }
        }
        lines.push("");
      }

      lines.push("---");
      lines.push("");
    }
  }

  // Write to file(s)
  const content = ensureFinalNewline(lines.join("\n"));
  if (options.write !== false) {
    ensureDir(path.dirname(targetPath));
    fs.writeFileSync(targetPath, content, "utf8");
  }

  // Optionally generate both versions
  if (both && isFullContent) {
    // Also generate list version
    const listOptions = { ...options, includeBody: false, includeComments: false, both: false };
    const listResult = exportIssues(ctx, listOptions);
    return {
      ...listResult,
      both: true,
      full_path: targetPath,
      list_path: listResult.output_path,
    };
  }

  return {
    ok: repoErrors.length === 0,
    repoArg,
    state,
    includeBody,
    includeComments,
    output_path: targetPath,
    total_issues: totalIssues,
    repositories: sortedRepos.map(([name, { repo, issues, repoFull }]) => ({
      name,
      full_name: repoFull || repo.full_name || repo.github_full_name || name,
      count: issues.length,
    })),
    repository_errors: repoErrors,
    excluded_private_repositories: excludedPrivateRepositories,
    ...(options.returnContent ? { content } : {}),
    generated_at: new Date().toISOString(),
  };
}

function formatIssuesExport(result) {
  const lines = ["\nIssues export\n"];
  lines.push(`Output: ${result.output_path}`);
  lines.push(`Total issues: ${result.total_issues}`);
  lines.push(`Repositories: ${result.repositories.length}`);
  lines.push("");
  lines.push("Repositories:");
  for (const repo of result.repositories) {
    lines.push(`- ${repo.name}: ${repo.count} issue${repo.count > 1 ? "s" : ""}`);
  }
  if (result.repository_errors.length > 0) {
    lines.push("");
    lines.push("Errors:");
    for (const error of result.repository_errors) {
      lines.push(`- ${error.repository}: ${error.error}`);
    }
  }
  return lines.join("\n");
}

/**
 * Serialize a value for markdown views. Large payloads (embeddings results,
 * bulk context) are summarized instead of dumped — full dumps can exceed 100MB.
 */
function formatContinuationViewJson(value, label = "payload") {
  if (value == null) return null;
  let raw;
  try {
    raw = JSON.stringify(value, null, 2);
  } catch {
    raw = String(value);
  }
  if (raw.length <= CONTINUATION_VIEW_JSON_MAX) return raw;

  const keys = value && typeof value === "object" && !Array.isArray(value)
    ? Object.keys(value)
    : [];
  const preview = raw.slice(0, CONTINUATION_VIEW_JSON_MAX);
  const lines = [
    `_(truncated ${label}: ${raw.length} chars` +
      (keys.length ? `; keys: ${keys.slice(0, 20).join(", ")}${keys.length > 20 ? ", …" : ""}` : "") +
      "; use `continuation inspect <id>` for full payload)_",
    "",
    preview,
    "",
    "…",
  ];
  return lines.join("\n");
}

function exportContinuations(ctx, options = {}) {
  const includeFull = options.includeFull || false;
  const statusFilterRaw = options.statusFilter || "alive";
  const kindFilter = options.kindFilter || "";
  const outputPath = options.outputPath || null;
  const filter = resolveContinuationStatusFilter(statusFilterRaw, { defaultFilter: "alive" });

  // Load all for inventory; filter for the operational body of the view
  const allContinuations = loadContinuationsForExport(ctx, { includeBodies: false });
  const inventory = summarizeContinuationLiveness(allContinuations);

  let continuations = includeFull
    ? loadContinuationsForExport(ctx, { includeBodies: true })
    : allContinuations.slice();

  continuations = continuations.filter(c => matchContinuationStatusFilter(c, filter));
  if (kindFilter) {
    continuations = continuations.filter(c => c.kind === kindFilter);
  }

  // Sort by priority (desc), then created_at (desc)
  continuations.sort((a, b) => {
    if (b.priority !== a.priority) return (b.priority || 0) - (a.priority || 0);
    return new Date(b.created_at || 0) - new Date(a.created_at || 0);
  });

  // Detailed continuation projections are operator-private, not public registry files.
  const privateDir=path.join(process.env.COGENTIA_DATA_DIR || os.homedir(),".cogentia","private-views");
  const targetPath=outputPath || path.join(privateDir,includeFull?"continuations.md":"continuations-list.md");

  // Group filtered set by status and kind
  const byStatus = new Map();
  const byKind = new Map();
  for (const c of continuations) {
    const status = c.status || "unknown";
    if (!byStatus.has(status)) byStatus.set(status, []);
    byStatus.get(status).push(c);
    const kind = c.kind || "unknown";
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push(c);
  }

  const statusOrder = [...CONTINUATION_STATUSES];
  const statusEntries = [
    ...statusOrder.filter(s => byStatus.has(s)).map(s => [s, byStatus.get(s)]),
    ...[...byStatus.entries()].filter(([s]) => !statusOrder.includes(s)).sort((a, b) => a[0].localeCompare(b[0])),
  ];
  const kindEntries = [...byKind.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  const focusLabel = filter.mode === "all"
    ? "all"
    : filter.mode === "liveness"
      ? filter.value
      : filter.value;
  const title = includeFull
    ? (focusLabel === "alive" ? "Alive Continuations - Full Details" : `Continuations (${focusLabel}) - Full Details`)
    : (focusLabel === "alive" ? "Alive Continuations List" : `Continuations List (${focusLabel})`);

  const lines = [];
  lines.push("---");
  lines.push(`title: "${title}"`);
  lines.push(`last_modified_at: ${today()}`);
  lines.push("generated_by: cogentia.js");
  lines.push("visibility: private");
  lines.push(`generated_at: ${new Date().toISOString()}`);
  lines.push(`total_continuations: ${continuations.length}`);
  lines.push(`inventory_total: ${allContinuations.length}`);
  lines.push(`content_type: ${includeFull ? "full" : "list"}`);
  lines.push(`status_filter: ${statusFilterRaw}`);
  lines.push(`liveness_focus: ${focusLabel}`);
  lines.push(`alive_count: ${inventory.by_liveness.alive}`);
  lines.push(`hibernating_count: ${inventory.by_liveness.hibernating}`);
  lines.push(`closed_count: ${inventory.by_liveness.closed}`);
  if (includeFull) lines.push(`json_truncate_chars: ${CONTINUATION_VIEW_JSON_MAX}`);
  if (kindFilter) lines.push(`kind_filter: ${kindFilter}`);
  // Cross-refs (View ↔ GitHub ↔ site) — refreshed again on publish
  try {
    const xr = buildViewCrossRefs(ctx, {
      id: includeFull ? "continuations" : "continuations-list",
      file: includeFull ? "continuations.md" : "continuations-list.md",
      kind: "continuations",
      scope: "global",
    });
    lines.push("cross_refs:");
    lines.push(crossRefsToYaml(xr, 1));
  } catch {
    /* optional if registry incomplete */
  }
  lines.push("---");
  lines.push("");
  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`_${GENERATED_NOTE}_`);
  lines.push("");
  lines.push("Operational views focus on **alive** continuations (status `active`), analogous to open GitHub issues.");
  lines.push("Continuations are exploration-graph nodes: closed or hibernating records remain in the store and can wake later.");
  lines.push("");
  lines.push("## Liveness inventory");
  lines.push("");
  lines.push("| Liveness | Meaning | Count |");
  lines.push("|----------|---------|-------|");
  lines.push(`| alive | Awake / actionable now (\`active\`) | ${inventory.by_liveness.alive} |`);
  lines.push(`| hibernating | Waiting for unknown conditions (\`dormant\`) | ${inventory.by_liveness.hibernating} |`);
  lines.push(`| closed | Visited / terminal for ops (\`resolved\`, \`cancelled\`, \`completed\`, …) | ${inventory.by_liveness.closed} |`);
  lines.push(`| **store total** | | **${allContinuations.length}** |`);
  lines.push("");
  lines.push(`**This view lists ${continuations.length} continuation${continuations.length !== 1 ? "s" : ""}** (filter: \`${statusFilterRaw}\`).`);
  if (focusLabel === "alive" && (inventory.by_liveness.hibernating || inventory.by_liveness.closed)) {
    lines.push("");
    lines.push(`*${inventory.by_liveness.hibernating} hibernating and ${inventory.by_liveness.closed} closed are omitted. Use \`continuation export --status hibernating\`, \`--status closed\`, or \`--status all\`.*`);
  }

  // Summary by status (filtered set)
  lines.push("");
  lines.push("## Summary by Status");
  lines.push("");
  lines.push("| Status | Liveness | Count |");
  lines.push("|--------|----------|-------|");
  for (const [status, items] of statusEntries) {
    lines.push(`| ${status} | ${continuationLiveness(status)} | ${items.length} |`);
  }
  if (!statusEntries.length) {
    lines.push("| — | — | 0 |");
  }

  // Summary by kind
  if (kindEntries.length > 0) {
    lines.push("");
    lines.push("## Summary by Kind");
    lines.push("");
    lines.push("| Kind | Count |");
    lines.push("|------|-------|");
    for (const [kind, items] of kindEntries) {
      lines.push(`| ${kind} | ${items.length} |`);
    }
  }

  if (!includeFull) {
    lines.push("");
    lines.push("*For full details including truncated context/resolution, use `--full`*");
  } else {
    lines.push("");
    lines.push(`*Large \`context\` / \`resolution\` payloads are truncated at ${CONTINUATION_VIEW_JSON_MAX} characters. Use \`continuation inspect <id>\` for the full record.*`);
  }

  // Continuations list or full details
  lines.push("");
  if (includeFull) {
    lines.push("## Continuations");
    lines.push("");
    if (!continuations.length) {
      lines.push("_No continuations match this filter._");
      lines.push("");
    }
    for (const c of continuations) {
      const safeTitle = String(c.title || "").replace(/\n/g, " ");
      const live = continuationLiveness(c);
      lines.push(`### ${c.id} — ${safeTitle}`);
      lines.push("");
      lines.push(`**Status:** ${c.status || "unknown"} | **Liveness:** ${live} | **Kind:** ${c.kind || "unknown"} | **Priority:** ${c.priority || 0}`);
      lines.push("");
      lines.push(`**Created:** ${c.created_at || ""} | **Updated:** ${c.updated_at || ""}`);
      lines.push("");
      if (c.dedupe_key) {
        lines.push(`**Dedupe key:** \`${c.dedupe_key}\``);
        lines.push("");
      }
      if (c.subject && Object.keys(c.subject).length > 0) {
        lines.push("**Subject:**");
        lines.push("```json");
        lines.push(formatContinuationViewJson(c.subject, "subject"));
        lines.push("```");
        lines.push("");
      }
      lines.push("**Question:**");
      lines.push("");
      const question = String(c.question || "").replace(/\n/g, "\n> ");
      lines.push(`> ${question}`);
      lines.push("");
      if (c.context && typeof c.context === "object" && Object.keys(c.context).length > 0) {
        lines.push("**Context:**");
        lines.push("```json");
        lines.push(formatContinuationViewJson(c.context, "context"));
        lines.push("```");
        lines.push("");
      }
      if (c.resolution != null) {
        lines.push("**Resolution:**");
        lines.push("```json");
        lines.push(formatContinuationViewJson(c.resolution, "resolution"));
        lines.push("```");
        lines.push("");
      }
      if (c.history && c.history.length > 0) {
        lines.push("**History:**");
        lines.push("");
        for (const h of c.history) {
          const event = h.event || "unknown";
          const at = h.at || "";
          const detail = h.reason || h.decision || "";
          lines.push(`- ${at}: ${event}${detail ? ` — ${detail}` : ""}`);
        }
        lines.push("");
      }
      lines.push("**Resume command:**");
      lines.push("");
      lines.push("```bash");
      lines.push(c.resume?.command || `node scripts/cogentia.js continuation resolve ${c.id}`);
      lines.push("```");
      lines.push("");
      lines.push("---");
      lines.push("");
    }
  } else {
    lines.push("## Continuations");
    lines.push("");
    lines.push("| ID | Status | Liveness | Kind | Priority | Title | Created |");
    lines.push("|----|--------|----------|------|----------|-------|---------|");
    for (const c of continuations) {
      const title = (c.title || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
      const live = continuationLiveness(c);
      lines.push(`| \`${c.id}\` | ${c.status || "unknown"} | ${live} | ${c.kind || "unknown"} | ${c.priority || 0} | ${title.slice(0, 60)}${title.length > 60 ? "..." : ""} | ${c.created_at?.slice(0, 10) || ""} |`);
    }
    if (!continuations.length) {
      lines.push("| — | — | — | — | — | _none match filter_ | — |");
    }
  }

  // Write to file
  const content = lines.join("\n");
  fs.mkdirSync(path.dirname(targetPath),{recursive:true,mode:0o700});
  fs.writeFileSync(targetPath, ensureFinalNewline(content), {encoding:"utf8",mode:0o600});

  const byStatusCounts = Object.fromEntries(statusEntries.map(([s, items]) => [s, items.length]));

  return {
    ok: true,
    output_path: targetPath,
    total_continuations: continuations.length,
    inventory_total: allContinuations.length,
    status_filter: statusFilterRaw,
    filter,
    liveness_focus: focusLabel,
    kind_filter: kindFilter,
    content_type: includeFull ? "full" : "list",
    bytes: Buffer.byteLength(content, "utf8"),
    by_liveness: inventory.by_liveness,
    by_status: byStatusCounts,
    by_kind: kindEntries.map(([kind, items]) => ({ kind, count: items.length })),
  };
}

function formatContinuationsExport(result) {
  const lines = ["\nContinuations export\n"];
  lines.push(`Output: ${result.output_path}`);
  lines.push(`Listed: ${result.total_continuations} (filter: ${result.status_filter})`);
  if (result.inventory_total != null) lines.push(`Store inventory: ${result.inventory_total}`);
  if (result.liveness_focus) lines.push(`Liveness focus: ${result.liveness_focus}`);
  if (result.content_type) lines.push(`Content type: ${result.content_type}`);
  if (result.bytes != null) lines.push(`Size: ${Math.round(result.bytes / 1024)}KB`);
  if (result.kind_filter) lines.push(`Kind filter: ${result.kind_filter}`);
  if (result.by_liveness) {
    lines.push("");
    lines.push("Inventory by liveness:");
    lines.push(`- Alive: ${result.by_liveness.alive}`);
    lines.push(`- Hibernating: ${result.by_liveness.hibernating}`);
    lines.push(`- Closed: ${result.by_liveness.closed}`);
  }
  lines.push("");
  lines.push("Listed by status:");
  for (const [status, count] of Object.entries(result.by_status || {})) {
    lines.push(`- ${status}: ${count}`);
  }
  lines.push("");
  lines.push("Listed by kind:");
  for (const { kind, count } of result.by_kind || []) {
    lines.push(`- ${kind}: ${count}`);
  }
  return lines.join("\n");
}

function resolveIssueGraphTarget(inventory, ref, packet) {
  const doc = resolveDocRef(inventory, ref);
  if (!doc) return { resolved: false };
  const label = `${doc.repo || ""}/${doc.rel || ref}`.replace(/^\/+/, "");
  const visibility = typeof doc.visibility === "string"
    ? doc.visibility
    : (doc.visibility?.level || "resolved");
  return {
    resolved: true,
    node: {
      id: `artifact_${slug(label)}`,
      kind: "artifact",
      label,
      status: visibility,
      repository: doc.repo || "",
      path: doc.rel || ref,
      url: doc.github_url || "",
    },
  };
}

function yamlScalar(value) {
  const s = String(value ?? "");
  return JSON.stringify(s);
}

function yamlList(values) {
  if (!values || !values.length) return ["  []"];
  return values.map(value => `  - ${yamlScalar(value)}`);
}

function compareContinuations(a, b) {
  return (b.priority || 0) - (a.priority || 0)
    || String(a.created_at || "").localeCompare(String(b.created_at || ""))
    || String(a.id).localeCompare(String(b.id));
}

function compareDocs(sort) {
  return (a, b) => {
    if (sort === "created") return (b.created.date || "").localeCompare(a.created.date || "") || a.repo.localeCompare(b.repo);
    if (sort === "size") return b.size.bytes - a.size.bytes;
    if (sort === "links") return (b.links.in_internal + b.links.in_cross_repo) - (a.links.in_internal + a.links.in_cross_repo);
    if (sort === "repo") return a.repo.localeCompare(b.repo) || a.rel.localeCompare(b.rel);
    return (b.updated.date || "").localeCompare(a.updated.date || "") || a.repo.localeCompare(b.repo);
  };
}

function countBy(list, fn) {
  const out = {};
  for (const x of list) {
    const key = fn(x);
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

function sum(list, fn) {
  return list.reduce((total, item) => total + Number(fn(item) || 0), 0);
}

function groupBy(list, fn) {
  const map = new Map();
  for (const x of list) {
    const key = fn(x);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(x);
  }
  return map;
}

function uniqueCount(list) {
  return new Set(list).size;
}

function unique(list) {
  return [...new Set((list || []).filter(Boolean))];
}

function takeFlag(flag) {
  const i = argv.indexOf(flag);
  if (i < 0) return false;
  argv.splice(i, 1);
  return true;
}

function hasFlag(flag) {
  return argv.includes(flag);
}

function valueFlag(flag) {
  const i = argv.indexOf(flag);
  if (i < 0) return null;
  const value = argv[i + 1];
  argv.splice(i, 2);
  return value;
}

function peekValueFlag(flag) {
  const i = argv.indexOf(flag);
  if (i < 0) return null;
  return argv[i + 1];
}

function parseNameList(value) {
  return String(value || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
}

function parseIntegerList(value, fallback = []) {
  const parsed = parseNameList(value)
    .map(x => Number(x))
    .filter(x => Number.isInteger(x) && x > 0);
  return parsed.length ? parsed : [...fallback];
}

function optionalPositional(defaultValue = "") {
  if (!argv[0] || argv[0].startsWith("--")) return defaultValue;
  return argv.shift();
}

function fileExists(...parts) {
  return fs.existsSync(path.join(...parts));
}

function readFileIfExists(full) {
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function rel(root, full) {
  return path.relative(root, full).replace(/\\/g, "/");
}

function isInside(root, child) {
  const r = path.relative(path.resolve(root), path.resolve(child));
  return r === "" || (!r.startsWith("..") && !path.isAbsolute(r));
}

function sha(s) {
  return createHash("sha1").update(String(s)).digest("hex").slice(0, 12);
}

function sha256(s) {
  return createHash("sha256").update(String(s)).digest("hex");
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function wordCount(s) {
  return (s.match(/\b[\p{L}\p{N}'-]+\b/gu) || []).length;
}

function countHeadings(s) {
  return (s.match(/^#{1,6}\s+/gm) || []).length;
}

function unquote(s) {
  return s.replace(/^['"]|['"]$/g, "");
}

function ensureFinalNewline(s) {
  return s.endsWith("\n") ? s : `${s}\n`;
}

function redactEnvFile(content) {
  // Redact secret values from .env files while preserving structure
  const lines = content.split("\n");
  const redacted = lines.map(line => {
    const trimmed = line.trim();

    // Preserve comments and empty lines
    if (trimmed.startsWith("#") || trimmed === "") {
      return line;
    }

    // Match KEY=VALUE pattern
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (match) {
      const [, key, value] = match;
      // Don't redact empty values, boolean flags, or non-secret-looking values
      if (value === "" || value === "true" || value === "false" || value === "0" || value === "1") {
        return line;
      }
      // Redact actual secret values
      return `${key}=[REDACTED]`;
    }

    return line;
  });
  return redacted.join("\n");
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function pad(s, n, left = false) {
  s = String(s);
  return left ? s.padStart(n) : s.padEnd(n);
}

function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Number(bytes || 0);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(value >= 10 ? 1 : 2)} ${units[unit]}`;
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 10000) / 10000;
}

function formatCounts(counts) {
  return Object.entries(counts || {})
    .filter(([, value]) => value)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, value]) => `${key}=${value}`)
    .join(", ");
}

function formatChangeKinds(change) {
  if (Array.isArray(change.types) && change.types.length) return change.types.join("+");
  return change.type || "update";
}

function slug(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function conceptId(s) {
  return `c_${slug(s).replace(/-/g, "_") || "concept"}`;
}

function mermaidId(s) {
  return `r_${slug(s).replace(/-/g, "_") || "repo"}`;
}

function escapeMermaid(s) {
  return String(s).replace(/"/g, "'");
}

function escapeTable(s) {
  return String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

main().catch(err => {
  if (command === "memory") {
    const error_class = err.error_class || "memory_capture_failed";
    // Never echo stdin, argument values, a stack or local paths on this surface.
    const message = err.error_class ? err.message : "memory.capture failed";
    console.log(JSON.stringify({ ok: false, error_class, error: { message, class: error_class } }));
    process.exitCode = 1;
    return;
  }
  if (JSON_MODE) {
    console.error(JSON.stringify({ ok: false, error: err.message, stack: err.stack }, null, 2));
  } else {
    console.error(`cogentia: ${err.message}`);
  }
  process.exit(1);
});

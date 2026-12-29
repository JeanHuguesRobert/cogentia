import {attachTransientImage,takeTransientImage} from './mcp-transient-image.js';
import {listRegisteredMcpAppTools,callRegisteredMcpAppTool} from "./cogentia-mcp-app-registry.js";
import {executeJohnCanonicalForm} from "./john-cop-form-execution.js";
import {executeJohnCanonicalBounded} from "./john-cop-bounded-execution.js";
import {navigationOpenContract} from "./john-cop-navigation-contract.js";
import {executeJohnNavigationPurpose} from "./john-navigation-purpose-execution.mjs";
import {resolveMandate} from "../../../inseme/packages/cop-core/src/governed-act.js";
import {executeJohnCanonicalUpload} from "./john-cop-upload-execution.js";
import {executeJohnCanonicalRead} from "./john-cop-read-execution.js";
import {executeJohnCanonicalChatgptTurn} from "./john-cop-chatgpt-turn-execution.js";
import {createChatgptTurnCapability} from "./browser-chatgpt-turn.js";
import {openExistingJohnCopStore} from "./john-cop-existing-store.js";
import {readHostedInstanceDirectory} from "./hosted-instance-directory.js";
import {createSqliteCopEventStore} from "../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js";
import {
  MCP_TASKS_EXTENSION_ID, MCP_TASKS_MISSING_CLIENT_CAPABILITY,
  clientSupportsMcpTasks, isMcpTasksAdapterReady, formatMcpTask, validateMcpTaskId,
} from "./mcp-tasks-2026-contract.mjs";
import {bindJohnTransportClaims} from "./john-transport-binding.js";
import { resolveOAuthIdentity } from "./mcp-oauth-identity.js";
import { resolveMcpOAuthRequestContext, readAdmittedMcpOAuthContext, readMcpEventSubscriptionEvidence } from "./mcp-oauth-admission.js";
import { isVerifiedMcpOAuthToken } from "./mcp-oauth-token.js";
import { listAgentSkills, getAgentSkill, exportSkillAsMethodPackage, resolveRepoRoot } from "./cogentia-agent-skills.js";
import {
  extractCorrelation,
  wrapToolResult,
  wrapToolError,
  ENVELOPE_KIND,
} from "./cogentia-mcp-envelope.js";
import { resolveCallerAuth, deriveLockers, parseBearer, safeEqualString, isResolvedCallerAuth } from "./cogentia-mcp-auth.js";
import { captureMemoryForSurface, MEMORY_CAPTURE_MAX_BYTES } from "./memory-capture-surface.js";
import { observeWork } from "./work-observation.js";
import { judgmentStorePath,judgmentRegistryRoot } from "./continuation-paths.mjs";
import { respondJudgment } from "./judgment-response.js";
import { compareMandateAttenuation } from "./mandate-attenuation.js";
import { assessProportionateRisk } from "./proportionate-risk.js";
import {normalizeJohnReadArguments} from "./john-read-argument-gate.js";
import { projectOrientationForAgent } from "./corpus-orientation-receipt.js";
import {admissibleJohnContinuationReadHop} from "./john-continuity-next-read.js";
import { createAgentJhnWorkspaceCapabilities } from "./agent-jhn-workspace.js";
import { createHostedBrowserCapabilities } from "./hosted-browser-capabilities.js";
import { auditCapabilitySymmetry } from "./symmetry-audit.js";
import { listPatterns, getPattern } from "./cogentia-patterns.js";
import {HOST_PROCESS,BROWSER_INSTANCES} from "./commissioned-work-routes.js";
import {executeCommissionedNavigation} from "./commissioned-navigation-executor.js";
import { createSuperCopClient } from "./super-cop-client.js";
import { prepareHostProcessRun } from "./host-process-prepare.js";
import { recordSideEffectExecution, mintSideEffectGrantFromPrepared } from "./side-effect-authorization.js";
import { prepareCommunicationSend, executeCommunicationSend, createDryRunTransport } from "./communication-send.js";
import { createAgentMail } from "./agent-mail.js";
import { bindAgentMailCaller } from "./agent-mail-auth-binding.js";
import { prepareGithubWrite, executeGithubWrite, createGithubDryRunTransport } from "./github-write.js";
import { prepareGitWrite, executeGitWrite, createGitDryRunTransport } from "./git-write.js";
import {
  serverCapabilityBlock,
  LIST_TTL_MS,
  listAllResources,
  readMcpResource,
  readDirectoryResource,
  listMcpPrompts,
  getMcpPrompt,
  listSkillsSep2640,
  getSkillSep2640,
  completeMcp,
} from "./cogentia-mcp-surface.js";

export const SERVER_NAME = "cogentia-mcp";
// MCP implementation version (not the negotiated MCP protocol version,
// package.json version, or ChatGPT-hosted plugin catalog revision).
export const SERVER_VERSION = "0.10.0";
export { ENVELOPE_KIND, wrapToolResult, wrapToolError, extractCorrelation };
export { resolveCallerAuth, deriveLockers } from "./cogentia-mcp-auth.js";

/** Default negotiated version for legacy initialize when client omits one. */
export const PROTOCOL_VERSION = "2025-11-25";
/** Modern (stateless) era introduced by the 2026-07-28 MCP revision. */
export const PROTOCOL_VERSION_MODERN = "2026-07-28";
/** Dual-era: modern + legacy handshake revisions we still answer. */
export const SUPPORTED_PROTOCOLS = new Set([
  PROTOCOL_VERSION_MODERN,
  PROTOCOL_VERSION,
  "2025-06-18",
  "2024-11-05",
]);
export const LEGACY_PROTOCOLS = new Set([PROTOCOL_VERSION, "2025-06-18", "2024-11-05"]);
export const MODERN_PROTOCOLS = new Set([PROTOCOL_VERSION_MODERN]);

export const MCP_META = {
  protocolVersion: "io.modelcontextprotocol/protocolVersion",
  clientInfo: "io.modelcontextprotocol/clientInfo",
  clientCapabilities: "io.modelcontextprotocol/clientCapabilities",
  serverInfo: "io.modelcontextprotocol/serverInfo",
};

/** JSON-RPC error code for UnsupportedProtocolVersionError (MCP 2026-07-28). */
export const ERR_UNSUPPORTED_PROTOCOL_VERSION = -32022;

/** Tools that write continuations/issues — require full view + COGENTIA_MCP_ALLOW_MUTATE=1. */
export const MUTATE_TOOLS = new Set([
  "cogentia_continuation_resolve",
  "cogentia_continuation_result_submit",
  "cogentia_continuation_emit",
  "cogentia_issues_sync",
  "cogentia_concepts_init",
  "cogentia_host_fs_write",
  "cogentia_host_process_run",
  "cogentia_semantic_search",
  "cogentia_work_turn",
  "cogentia_mandate_delegate",
  "cogentia_communication_send",
  "cogentia_agent_mail_send",
  "cogentia_agent_mail_provision",
  "cogentia_github_write",
  "cogentia_git_write",
  "cogentia_side_effect_record",
  "cogentia_side_effect_grant",
  "operium_calendar_schedule",
  // These public-looking operational tools can write state or initiate work.
  "cogentia_agent_member_declare",
  "cogentia_agent_member_activate",
  "cogentia_agent_members_sync",
  "cogentia_agent_member_run",
  "cogentia_scheduler_run",
  "cogentia_emit_static",
  "cogentia_publish_registry",
  "cogentia_consolidate_weekly",
]);

/**
 * Read-only tools whose key names and metadata are still operationally
 * sensitive. They are available to an administrator or to an attested JHN
 * agent, never to the anonymous public catalogue.
 */
export const PRIVATE_READ_TOOLS = new Set([
  "cogentia_memory_capture",
  "cogentia_jhn_interactions_list",
  "cogentia_jhn_interactions_get",
  "cogentia_work_observe",
  "cogentia_config_hygiene_audit",
  "cogentia_cop_consent_review",
  "cogentia_john_mandate_pending", // historic alias
  "cogentia_john_packet_pending",
  "cogentia_agent_members_list",
  "cogentia_instances_directory",
  "cogentia_agent_member_inspect",
  "cogentia_vault_list",
  "cogentia_vault_describe",
  "operium_calendar_list",
  "operium_calendar_schedule_prepare",
  "cogentia_host_fs_list",
  "cogentia_host_fs_read",
  "cogentia_host_fs_search",
  "cogentia_fracta2_shell_probe",
  "cogentia_host_process_prepare",
  "cogentia_communication_prepare",
  "cogentia_agent_mail_status",
  "cogentia_agent_mail_receive",
  "cogentia_github_prepare",
  "cogentia_git_prepare",
]);

export const TOOLS = [
  {
    name: "cogentia_calculette_bootstrap",
    description: "Cold-start provider-neutral Calculette capability discovery and usage contract; no writes.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_exploration_dependencies",
    description: "Read-only public Cogentia registry dependency traversals: upstream, downstream, prospective impact.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        direction: { type: "string", enum: ["upstream", "downstream", "impact"] },
        change: { type: "string" },
        depth: { type: "integer", minimum: 0, maximum: 20 }
      },
      required: ["id", "direction"], additionalProperties: false
    }
  },
  {
    name: "cogentia_work_observe",
    description: "Read an exact GitHub Issue reference across observed commissioned COP work and the existing Issue participation journal when available, or a situated notebook of directly commissioned unfinished work, assigned unfinished work, completed results, or explicitly addressed unresolved local CPS judgments. Uses existing COP/CPS stores and bounded Corpus Issue reads. Private read; JHN root context required. Participation declarations and claims do not prove live handler presence. Coverage is incomplete.",
    inputSchema:{type:"object",additionalProperties:false,oneOf:[{required:["notebook"],not:{required:["source_ref"]}},{required:["source_ref"],not:{required:["notebook"]}}],properties:{
      source_ref:{type:"string",description:"Exact canonical GitHub Issue URL; counts all observed commissioned COP matches and returns a bounded sample."},
      notebook:{type:"string",enum:["orders","work","results","judgment"]},
      identity_ref:{type:"string",enum:["principal:jhn","agent:jhn"]},
      limit:{type:"integer",minimum:1,maximum:100}
    }},
  },
  {
    name: "cogentia_memory_capture",
    description: "Normalize a supplied private KYS/AMI reply in memory via memory.capture. No storage or provider calls. Requires private read authorization; the whole result is private.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string", maxLength: MEMORY_CAPTURE_MAX_BYTES } },
      required: ["text"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_mcp_apps_demo",
    description: "Show a read-only FractaTest MCP Apps widget; static demo, no credentials, persistence, or side effects. Text fallback works on non-UI clients.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    _meta: { ui: { resourceUri: "ui://cogentia/fractatest-demo-v3", visibility: ["model", "app"] } },
  },
  {
    name: "cogentia_cop_consent_review",
    description: "Review one supplied JHN COP amendment proposal in MCP Apps and collect a non-authoritative user intention. Source is NOT independently verified. No Principal signature, issued mandate, budget grant, effect or execution. An independently authenticated issuer must validate any eventual approval.",
    inputSchema: {type:"object",additionalProperties:false,properties:{
      proposal:{type:"object",description:"Exact canonical-looking mandate amendment proposal; untrusted until resolved from COP issuer",maxProperties:30},
      source_ref:{type:"string",maxLength:250}
    },required:["proposal"]},
    _meta:{ui:{resourceUri:"ui://cogentia/cop-consent-review-v1",visibility:["model","app"]}},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name: "cogentia_cop_approval_preview",
    description: "Read-only MCP App proof of concept for COP effect review. Illustrative effect only; no real approval, signature, grant, budget mutation or execution. Do not use as an authorization channel.",
    inputSchema: {type:"object", properties:{}, additionalProperties:false},
    _meta: {ui:{resourceUri:"ui://cogentia/cop-approval-preview-v1",visibility:["model","app"]}},
  },
  {
    name: "cogentia_risk_assess",
    description: "Read-only advisory: explain nuanced contextual risk judgment and coarse A/B/C scrutiny projection. B recommends situated risk review, not automatic human confirmation. Applicable mandates, approvals and provider controls determine authority independently. NEVER issues a mandate, grant, sudo authority or permission.",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: {
        objective: {type:"string"}, mandate_ref: {type:"string"},
        expected_gain: {type:"string", enum:["none","minor","useful","substantial","essential"]},
        exposure: {type:"string",enum:["negligible","bounded","material","catastrophic","unknown"]},
        recovery: {type:"string",enum:["verified","unverified","none"]},
        durable_capacity_loss: {type:"boolean"}, ruin_possible:{type:"boolean"},
        independent_recovery:{type:"boolean"},third_party_commitment:{type:"boolean"},
        critical_control_change:{type:"boolean"},uncertain_tail:{type:"boolean"},
        alternative_paths:{type:"array",maxItems:6,items:{type:"object",additionalProperties:false,properties:{
          path:{type:"string",minLength:1,maxLength:500},
          rationale:{type:"string",minLength:1,maxLength:2000},
          relative_risk:{type:"string",enum:["lower","similar","higher","unknown"]},
          relative_effort:{type:"string",enum:["lower","similar","higher","unknown"]},
          outcome_equivalence:{type:"string",enum:["equivalent","substantially_equivalent","partial","unknown"]},
          unknowns:{type:"array",maxItems:8,items:{type:"string",minLength:1,maxLength:240}}
        },required:["path","rationale","relative_risk","relative_effort","outcome_equivalence"]}},
        cognitive_judgment:{type:"object",additionalProperties:false,properties:{
          position:{type:"string",enum:["low","middle","high","very_high","borderline"]},
          rationale:{type:"string",minLength:1,maxLength:2000},
          uncertainties:{type:"array",maxItems:8,items:{type:"string",minLength:1,maxLength:240}},
          evidence_refs:{type:"array",maxItems:12,items:{type:"string",minLength:1,maxLength:400}}
        },required:["position","rationale"]},
      },
      required:["objective","mandate_ref","expected_gain","exposure","recovery","durable_capacity_loss","ruin_possible","independent_recovery","third_party_commitment","critical_control_change","uncertain_tail"]
    },
    annotations:{readOnlyHint:true,destructiveHint:false},
  },
  {
    name: "cogentia_identity",
    description: "Return the current caller's independently authenticated Cogentia Principal and OAuth client registration, with configured local references when available. Not proof of a distinct installation or a mandate. No private corpus read or effects.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "cogentia_agent_start",
    description:
      "Cold-start bootstrap for agents: read-only session summary (repos, gaps, privacy signals, active continuations, recommended next actions, MCP playbook). Prefer with or just after views_snapshot. Does not write the corpus.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_skill_list",
    description:
      "List portable Agent Skills (method packages) available from this Cogentia deployment. Skills recommend procedures; they do not grant mandate. Use skill_get for full SKILL.md body.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_skill_get",
    description:
      "Fetch one Agent Skill by id or slug (e.g. continuation-handling or cogentia.continuation-handling). Returns metadata and markdown body so clients without a git checkout can learn the method.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          minLength: 1,
          description: "Skill slug or cogentia.<slug> id",
        },
        meta_only: {
          type: "boolean",
          description: "If true, omit markdown body (metadata only).",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_skill_export",
    description:
      "Export an Agent Skill as a self-contained portable Method Package JSON (issue #82). Includes metadata, required capabilities, source paths, and markdown body.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          minLength: 1,
          description: "Skill slug or cogentia.<slug> id",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_continuation_schema",
    description:
      "Return the cogentia.continuation.v2 operational schema (fields, liveness, CLI/MCP commands). Use before preparing a step_result.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_docs_inspect",
    description:
      "Inspect one corpus document by repo:path or repo/path.md (public metadata only). Use after search/pack to understand a document before citing or editing.",
    inputSchema: {
      type: "object",
      properties: {
        ref: {
          type: "string",
          minLength: 1,
          description: "Document reference, e.g. cogentia/research/cognitive_packets.md",
        },
      },
      required: ["ref"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_docs_gaps",
    description:
      "List documents not referenced by their repo research/index.md (navigation gaps). Read-only publish-readiness signal.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Repository name or 'all' (default all)" },
        limit: { type: "integer", minimum: 1, maximum: 500, description: "Max gaps to return (default 100)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_scheduler_status",
    description: "Get FractaScheduler status, load recommendations, and active corpus signals.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "cogentia_scheduler_run",
    description: "Trigger an autonomous FractaScheduler cycle (Corpus Sleep Cycle, convergence, mutation audit, views sync).",
    inputSchema: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["quick", "sleep", "full"],
          description: "Cycle mode: quick (convergence+export), sleep (standard nightly), full (deep audits)",
        },
        dryRun: {
          type: "boolean",
          description: "If true, compute actions without applying disk or git modifications",
        },
      },
    },
  },
  {
    name: "cogentia_docs_check_mutation",
    description:
      "Run deterministic semantic mutation checks against corpus documents. Validates that document_kind, document_role, and update_policy (UP-DESIRED-PRESENT, UP-ARCHAEOLOGY-LIVING, UP-REALITY-EVIDENCE) are respected and prevents silent regressions.",
    inputSchema: {
      type: "object",
      properties: {
        target: {
          type: "string",
          description: "Target file reference (e.g. 'barons-Mariani/research/jhn_architecture.md'), repo name, or 'all' (default 'all').",
        },
        override: {
          type: "boolean",
          description: "Allow explicit override of protected mutations with a warning instead of a blocking error.",
        },
        strict: {
          type: "boolean",
          description: "Fail with an error if any blocking violations are detected.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_corpus_privacy",
    description:
      "Read-only privacy check: public views that may leak private/confidential material. Returns codes and paths, not secret bodies.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_config_hygiene_audit",
    description:
      "Run the read-only configuration-cache hygiene audit for one configured Digital Twin instance. Returns statuses and Vault metadata only; never configuration values or secret-derived fingerprints. Requires full access or attested Agent JHN.",
    inputSchema: {
      type: "object",
      properties: {
        instance: {
          type: "string",
          enum: ["jhn"],
          description: "Configured Digital Twin instance id (currently jhn).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_vault_list",
    description: "List existing JHN Vault references with metadata only (NO secret values, no claim of authority). Private-read; provider execution is a separate governed capability.",
    inputSchema: {type:"object",properties:{instance:{type:"string",enum:["jhn"]},prefix:{type:"string",pattern:"^[a-z][a-z0-9_]{0,127}$"},limit:{type:"integer",minimum:1,maximum:200}},additionalProperties:false},
  },
  {
    name: "cogentia_vault_describe",
    description: "Describe one JHN Vault configuration reference without retrieving or exposing its value. Private-read; no execution authority.",
    inputSchema: {type:"object",properties:{instance:{type:"string",enum:["jhn"]},key:{type:"string",pattern:"^[a-z][a-z0-9_]{0,127}$"}},required:["key"],additionalProperties:false},
  },
  {
    name: "cogentia_consolidate",
    description:
      "Read-only publish-readiness consolidate report (gaps, privacy, active continuations). Default quick mode for MCP; not the weekly write pipeline.",
    inputSchema: {
      type: "object",
      properties: {
        full: {
          type: "boolean",
          description: "If true, run full audit including git/worktree (slower). Default false (quick).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_embeddings_status",
    description:
      "Read-only embedding cache status (built, count, model, dimensions, providers). Does not index, store, or call providers.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_mandate_attenuation_check",
    description:
      "Compare parent vs child mandate/constraint envelopes for monotonic attenuation (#79). Returns PASS/WARN/FAIL per dimension. Read-only; does not grant authority. Use before subagent spawn or nested resolve.",
    inputSchema: {
      type: "object",
      properties: {
        parent: {
          type: "object",
          description: "Parent constraint envelope (effects, repos, budget, …)",
          additionalProperties: true,
        },
        child: {
          type: "object",
          description: "Child constraint envelope (must not widen parent)",
          additionalProperties: true,
        },
      },
      required: ["parent", "child"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_views_snapshot",
    description:
      "Session bootstrap / agent cockpit: compact situational picture (corpus health signals, alive continuations, open issues summary, key Views Store URLs). Prefer this first. Does not dump SQLite vectors or chunk bodies. Implementation lives in cogentia.js.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 40,
          description: "Max alive continuations to list (default 12).",
        },
        include_remote: {
          type: "boolean",
          description: "If true, probe Supabase inventory (slower; needs credentials on daemon host).",
        },
        no_store_probe: {
          type: "boolean",
          description: "If true, skip HTTP probe of the public Views Store API.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_search",
    description: "Explore the Cogentia corpus with short, citable search results.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1 },
        repo: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
        mode: { type: "string", enum: ["keyword", "hybrid", "semantic"] },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_semantic_search",
    description: "Governed exact Gemma search of public corpus sources for authenticated John. Explicitly declare disclosure=public for the query text; a cache miss may send it to Cloudflare and consume existing free quota. No private queries or paid fallback. Use cogentia_search for read-only retrieval.",
    inputSchema: {
      type:"object",
      properties:{
        query:{type:"string",minLength:1,maxLength:2000},
        disclosure:{type:"string",enum:["public"]},
        repo:{type:"string",pattern:"^(?:all|[a-zA-Z0-9._-]{1,100})$"},
        limit:{type:"integer",minimum:1,maximum:20},
      },
      required:["query","disclosure"],additionalProperties:false,
    },
  },
  {
    name: "cogentia_context_pack",
    description: "Build a deterministic, budgeted context pack for a broad corpus question.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1 },
        repo: { type: "string" },
        budget: { type: "integer", minimum: 256, maximum: 50000 },
        limit: { type: "integer", minimum: 1, maximum: 50 },
        format: { type: "string", enum: ["json", "markdown"] },
        mode: { type: "string", enum: ["keyword", "hybrid", "semantic"] },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_context_pack_batch",
    description: "Build deterministic, budgeted context packs for multiple corpus queries in one read-only batch.",
    inputSchema: {
      type: "object",
      properties: {
        queries: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: { type: "string", minLength: 1 },
        },
        repo: { type: "string" },
        budget: { type: "integer", minimum: 256, maximum: 50000 },
        limit: { type: "integer", minimum: 1, maximum: 50 },
        mode: { type: "string", enum: ["keyword", "hybrid", "semantic"] },
      },
      required: ["queries"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_get_lines",
    description: "Retrieve a bounded, citable line interval. Optional full Git commit revision reads immutable published sources, including explicitly enabled code paths; or use repo:path@full-commit in ref. Omit both for current Markdown working-tree text. At most 200 lines per call.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", minLength: 1, description: "Document reference repo:path or repo:path@full-commit (also accepts a version-qualified source_id)." },
        start: { type: "integer", minimum: 1 },
        end: { type: "integer", minimum: 1 },
        revision: { type: "string", pattern: "^[a-f0-9]{40}([a-f0-9]{24})?$", description: "Exact published Git commit ID; never a branch name." },
      },
      required: ["ref", "start", "end"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_explain",
    description: "Explain the deterministic retrieval signals for a Cogentia result.",
    inputSchema: {
      type: "object",
      properties: { result_id: { type: "string", minLength: 1 } },
      required: ["result_id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_health",
    description: "Check whether the public Cogentia Context Gateway and its index are available.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_code_search",
    description: "Search a registered repository's committed source code locally, independent of GitHub code-search quota. Read-only; returns commit, paths, lines and snippets.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 200 },
        repo: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 50 },
        strategy: { type: "string", enum: ["local", "remote_first"] },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_issue_graph",
    description: "Build a read-only graph of issues and their target documents.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        state: { type: "string", enum: ["open", "closed", "all"] },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_guide_resolve",
    description:
      "3-Layer S7 Navigation Engine: Resolves concept queries via 1-hop canonical alias lookup, hard admissibility pre-filter, and Attractor Card similarity. Guaranteed zero-drift 1-hop resolution.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, description: "Concept query (e.g. 'Potentics', 'Channel Fragmentation', 'ERP')" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_locate",
    description:
      "Resolve a subject to concrete corpus locations by composing guide routing, the concept registry, and full-text search (v3 module corpus.locate, #80/#108). Returns candidate repo/path targets with the authority (canonical_candidate, concept_registry_definition, lexical_match, ...) and reasons behind each.",
    inputSchema: {
      type: "object",
      properties: {
        subject: { type: "string", minLength: 1, description: "Subject to locate, e.g. a concept name or free-text topic" },
        intent: { type: "string", description: "Optional caller intent label, echoed back in the result" },
      },
      required: ["subject"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_orient",
    description:
      "Given a cognitive need, return an explainable conceptual route and evidence plan from existing Corpus structure (v3 module corpus.orient, #122). Distinct from locate/search: concepts → relations → sources, with a deterministic terminal state. Public view never leaks private material.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, description: "Cognitive need / question to orient" },
        max_seeds: { type: "integer", minimum: 1, description: "Live traversal cap (experiment parameter)" },
        max_hops: { type: "integer", minimum: 0, description: "Live traversal cap (experiment parameter)" },
        max_nodes: { type: "integer", minimum: 1, description: "Live traversal cap (experiment parameter)" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_orient_benchmark",
    description:
      "Run the virgin-agent corpus.orient Reality Tests (#122). Returns inspectable navigation debt, not a single scalar score.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_concepts_list",
    description: "List the typed concept registry (research/concepts.md) for one repo or all repos. Read-only, view-filtered (v3 module concepts.list, #80/#108).",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string", description: "Repository name, or 'all' (default)" } },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_concepts_check",
    description: "Check the concept registry for warnings (duplicate/ambiguous definitions, missing fields). Read-only, view-filtered (v3 module concepts.check).",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string", description: "Repository name, or 'all' (default)" } },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_concepts_graph",
    description: "Mermaid concept graph for one repo or all repos. Read-only, view-filtered (v3 module concepts.graph).",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string", description: "Repository name, or 'all' (default)" } },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_concepts_status",
    description: "Per-concept status/warnings table for one repo or all repos. Read-only, view-filtered (v3 module concepts.status).",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string", description: "Repository name, or 'all' (default)" } },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_concepts_init",
    description:
      "Bootstrap empty research/index.md and research/concepts.md skeletons for one repo, if missing (mechanical only -- no-op if the files already exist; never rewrites content). First write capability extended to authorized MCP callers (v3 module concepts.init, #80/#108). Requires mutate access.",
    inputSchema: {
      type: "object",
      properties: { repo: { type: "string", minLength: 1, description: "Repository name to initialize" } },
      required: ["repo"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_concepts_ref",
    description: "Resolve a concept name to its canonical file (research/concepts.md of the defining repo). Read-only, view-filtered (v3 module concepts.ref).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", minLength: 1, description: "Concept name to resolve" },
        repo: { type: "string", description: "Optional repository scope (default all)" },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_git_verify",
    description: "Check ahead/behind and dirty state across all 10 monorepo repositories.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_emit_static",
    description: "Generate or verify the llms.txt static projection artifact across all 10 repositories.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_publish_registry",
    description: "Publish or verify the versioned registry.json authoritative artifact.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_nav_benchmark",
    description: "Execute the S6 navigation benchmark suite over seed queries.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_continuation_list",
    description: "List active or alive continuation decision packets across the corpus registry.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["alive", "hibernating", "closed", "active", "resolved", "cancelled", "dormant", "all"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_issues_list",
    description: "List GitHub issues for a registered repository.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        state: { type: "string", enum: ["open", "closed", "all"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_continuation_inspect",
    description: "Inspect a continuation. For an explicitly offered, pre-funded OAuth assignment only, set accept_assignment=true and supply the exact offer reference as id; this binds and returns the work under the current admitted session.",
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", minLength: 1, description: "Continuation ID or exact offered-work reference" },
        accept_assignment: { type: "boolean", description: "Explicitly accept pre-commissioned OAuth work; omitted for ordinary inspection" },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_continuation_result_submit",
    description: "Submit a COP candidate Judgment result through a mandate-and-budget-governed, durable, claim-fenced receipt channel. A receipt proves observation only, never approval or resolution.",
    inputSchema: {
      type: "object",
      properties: {
        protocol: { type: "string", enum: ["cop.continuation-result-submit/v0"] },
        continuation_id: { type: "string", minLength: 1 },
        attempt_id: { type: "string", minLength: 1 },
        execution_binding_ref: { type: "string", minLength: 1 },
        continuation_version: { type: "string", minLength: 1 },
        idempotency_key: { type: "string", minLength: 1 },
        result_digest: { type: "string" },
        step_result: { type: "object" },
        usage_observation: { type: "object" },
      },
      required: ["protocol", "continuation_id", "attempt_id", "execution_binding_ref",
        "continuation_version", "idempotency_key", "step_result"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_continuation_resolve",
    description:
      "Resolve or resume an active continuation. Note: When a Cogentia tool emits a continuation, it is up to the tool user / client agent to decide and act upon that continuation.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", minLength: 1, description: "Continuation ID to resolve" },
        decision: { type: "string", minLength: 1, description: "Decision text or JSON resolution payload" },
        reason: { type: "string", description: "Rationale for the decision" },
        revision: {type:"integer",minimum:0,description:"Observed CPS revision for an addressed Judgment. Answers only as the authenticated root agent, never the Principal."},
      },
      required: ["id", "decision"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_continuation_emit",
    description: "Emit a new external judgment request / continuation packet.",
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string", minLength: 1, description: "Decision question or request text" },
        subject: { type: "string", description: "Subject topic or component ID" },
        kind: { type: "string", description: "Continuation kind (e.g. decision, approval, judgment)" },
      },
      required: ["question"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_issues_sync",
    description: "Synchronize GitHub issue packets locally under .cogentia/issues.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string", description: "Target repository name or 'all'" },
        state: { type: "string", enum: ["open", "closed", "all"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_consolidate_weekly",
    description: "Run Sunday Corpus Consolidation pipeline: audit index, triage continuations, emit llms.txt projections, and generate Weekly Sprint Digest.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_john_mandate_pending",
    description: "Deprecated compatibility alias for cogentia_john_packet_pending. Reads pending Cognitive Packet work, never mandate completion.",
    inputSchema: {
      type: "object",
      properties: {
        goal_ref: {type:"string",minLength:1},
        limit: {type:"integer",minimum:1,maximum:50},
      },
      additionalProperties:false,
    },
  },
  {
    name: "cogentia_john_packet_pending",
    description: "Read pending Cognitive Packet continuations and packet_status from durable JHN COP records. The mandate only governs authority; this read changes neither packet nor mandate state. JHN private.",
    inputSchema: {
      type: "object",
      properties: {
        goal_ref: {type:"string",minLength:1},
        limit: {type:"integer",minimum:1,maximum:50},
      },
      additionalProperties:false,
    },
  },
  {
    name: "cogentia_john_run",
    description:
      "Execute a portable COP-governed agent request via John (issue #112). Admits the request as an authoritative Cognitive Packet under mandate and execution budget boundaries, routes to the specified handler, and returns the canonical yield, accounting, and Odyssey trace.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", minLength: 1, description: "Input prompt or instruction." },
        capability: { type: "string", description: "Target capability name (default: john.converse)." },
        read_arguments: {type:"object",additionalProperties:false,description:"For browser.hosted.inspect, supply an action and its required selectors. For browser.navigation.instances, omit this object or supply {} only. Never credentials or effects.",properties:{
          action:{type:"string",enum:["status","tabs","structure","frames","context","frame_tree","frame_structure","loaded_posts"]},
          tab_id:{type:"integer",minimum:1,description:"Required for structure, frames, context, frame_tree and frame_structure; accepted by loaded_posts. Omit for status and tabs."},max_chars:{type:"integer",minimum:1,maximum:12000,description:"Only for context or loaded_posts."},
          browser_instance_id:{type:"string",minLength:1,maxLength:200},include_element_identity:{type:"boolean",description:"Only for structure or frame_structure. For structure, true requires expected_url."},
          include_links:{type:"boolean",description:"For context only with include_url=true: return bounded visible HTTPS links."},
          include_url:{type:"boolean"},expected_url:{type:"string",maxLength:4096,description:"Exact HTTPS URL for structure with include_element_identity=true, frame_tree, frame_structure or loaded_posts. Omit for context, status, tabs, frames and ordinary structure."},
          frame_id:{type:"string",maxLength:160,description:"Frame selector for frame_structure."},expected_frame_origin:{type:"string",maxLength:256,description:"Exact HTTPS origin for frame_structure."}}},
        bounded_arguments: {type:"object",description:"Convenience for one canonical bounded browser action: browser.form.fill (existing form contract) or browser.hosted.interact (open only). Supply capability, request_id, prompt and the exact operation arguments. The server builds the standard bounded envelope; existing mandate, target, issuer and budget checks still apply."},
        request_id: {type:"string",minLength:1,maxLength:120,description:"Stable identifier for a single action; required with bounded_arguments. Reuse for the same attempt, never to repeat an uncertain effect."},
        principal_id: { type: "string", description: "Principal identity id (e.g. principal:operator or jhn)." },
        mandate_id: { type: "string", description: "Mandate authorizing execution." },
        mandate_version: { type: "string", description: "Mandate version (default: 1)." },
        budget_id: { type: "string", description: "Budget reservation id." },
        exposure: { type: "string", enum: ["none", "read_only", "bounded", "consequential"], description: "Exposure level." },
        max_steps: { type: "integer", minimum: 1, maximum: 1000, description: "Max reasoner steps." },
        max_tool_calls: { type: "integer", minimum: 0, maximum: 100, description: "Max tool/capability calls. Defaults to 1 for browser.navigation.instances and browser.hosted.inspect; canonical reads require exactly 1. Otherwise defaults to 2." },
        max_elapsed_ms: { type: "integer", minimum: 100, maximum: 60000, description: "Max elapsed time in ms." },
        handler: {
          type: "object",
          description: "Handler specification (id, kind, options). Defaults to mock.echo if omitted.",
        },
        ithaca: {
          type: "object",
          description: "Optional custom Ithaca return target.",
        },
        request: {
          type: "object",
          description: "Complete raw john.request.v1 object (alternative to individual fields).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_symmetry_audit",
    description:
      "Audit Capability Symmetry across Human projections (CLI, Web UX) and Machine projections (MCP, API /v1, COP Cognitive Packet) per Issue #110 and Corpus Axioms.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_status",
    description: "Lightweight daemon status (/api/status).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_state",
    description: "Corpus workspace state snapshot (/api/state).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_repos",
    description: "List registered corpus repositories and their state (/api/repos).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_plugins",
    description: "List daemon plugins and their HTTP routes (/api/plugins).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_agent_health",
    description: "Agent gateway / AI router health (/api/agent/health).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_cli_status",
    description: "Unified CLI status view (/api/cli/status).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_cli_state",
    description: "Unified CLI state view (/api/cli/state).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_grep",
    description: "Full-text grep over active corpus markdown (/api/cli/grep).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1 },
        repo: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200 },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_docs_summary",
    description: "Numeric documentation inventory summary (/api/cli/docs/summary).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_docs_query",
    description: "Query the documentation catalog (/api/cli/docs/query).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        repo: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 200 },
      },
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_docs_snippet",
    description: "Retrieve a bounded, citable documentation snippet by ref and line interval. Defaults to the first 40 lines (or 40 lines beginning at start). Optional full Git commit revision or repo:path@full-commit in ref; at most 200 lines per call. Same access boundary as cogentia_get_lines.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", minLength: 1 },
        start: { type: "integer", minimum: 1 },
        end: { type: "integer", minimum: 1 },
        revision: { type: "string", pattern: "^[a-f0-9]{40}([a-f0-9]{24})?$", description: "Exact published Git commit ID; never a branch name." },
      },
      required: ["ref"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_get_doc",
    description: "Retrieve metadata / allowed view of a corpus document (/api/context/doc). ref form: repo:path.",
    inputSchema: {
      type: "object",
      properties: {
        ref: { type: "string", minLength: 1, description: "Document reference repo:path" },
      },
      required: ["ref"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_index_status",
    description: "Local SQLite/FTS index status (/api/index/status).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_index_search",
    description: "Raw FTS index search (/api/index/search). Prefer cogentia_search for citable results.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1 },
        repo: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_pattern_list",
    description:
      "List Cogentia Patterns and Anti-patterns (Christopher Alexander sense, issue #110). Patterns guide generation; they do not grant mandate.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_pattern_get",
    description: "Fetch one Pattern or Anti-pattern by id/slug (PATTERN.md body + metadata).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", minLength: 1, description: "Pattern slug or id" },
        meta_only: { type: "boolean" },
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_instances_directory",
    description: "Private generic directory: hosted Cogentia instances, their nonsecret service bindings and maturation state. Requires attested JHN Principal.",
    inputSchema: {type:"object",properties:{
      slug:{type:"string"},
      subject_kind:{type:"string",enum:["living_person","deceased_person","collective","digital_native"]}
    },additionalProperties:false},
  },
  {
    name: "cogentia_agent_members_list",
    description: "Private: list durable digital-native members hosted by JHN, optionally filtered by organization. Identity is not authority.",
    inputSchema: {type:"object",properties:{member_of:{type:"string"}},additionalProperties:false},
  },
  {
    name: "cogentia_agent_member_inspect",
    description: "Private: inspect one member's durable state and COP lifecycle journal.",
    inputSchema: {type:"object",properties:{agent_ref:{type:"string"}},required:["agent_ref"],additionalProperties:false},
  },
  {
    name: "cogentia_agent_members_sync",
    description: "Reconcile existing event-sourced native agents to their own hosted JHN Supabase instances. JHN-attested mutation only.",
    inputSchema: {type:"object",properties:{agent_ref:{type:"string"},member_of:{type:"string"}},additionalProperties:false},
  },
  {
    name: "cogentia_agent_member_declare",
    description: "Declare one durable member under John's existing, current mandate. No child authority is issued; JHN-attested mutation only.",
    inputSchema: {type:"object",properties:{agent_ref:{type:"string"},profile_ref:{type:"string"},member_of:{type:"array",items:{type:"string"}},declaration_id:{type:"string"},memory_ref:{type:"string"},source_ref:{type:"string"},metadata:{type:"object"},provision_mailbox:{type:"boolean"}},required:["agent_ref","profile_ref","member_of","declaration_id"],additionalProperties:false},
  },
  {
    name: "cogentia_agent_member_activate",
    description: "Activate one declared member's logical state (not a background process or autonomous mandate); JHN-attested mutation only.",
    inputSchema: {type:"object",properties:{agent_ref:{type:"string"},expected_revision:{type:"integer",minimum:1},operation_id:{type:"string"}},required:["agent_ref","expected_revision","operation_id"],additionalProperties:false},
  },
  {
    name: "cogentia_agent_member_run",
    description: "Run one bounded public-text mission using a Magistral handler and John's verified current COP mandate; budget/Act/Trace receipts. Optional resume_local resolves a verified local CPS checkpoint and its explicitly public projection. With an existing exact commissioned work_ref, select and execute one reviewed read-only observation and return its approved public evidence to the member. No independent subagent mandate is implied.",
    inputSchema: {type:"object",properties:{agent_ref:{type:"string"},packet_ref:{type:"string"},mission_id:{type:"string"},prompt:{type:"string",maxLength:4000},disclosure_class:{type:"string",enum:["public"]},resume_local:{type:"boolean"},work_ref:{type:"string",pattern:"^pkt-mcp-[a-f0-9-]{36}$"}},required:["agent_ref","packet_ref","mission_id","prompt"],additionalProperties:false},
  },
  {
    name: "cogentia_cli_catalog",
    description: "Return the live CLI/MCP/skill/pattern capability inventory (maximum visible set).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "operium_calendar_list",
    description:
      "FractaCalendar projection for one Operium node (calendar.list). Same schema as GET /node/calendar. Private-read: not on the anonymous public catalogue. Does not schedule or tick. ACP is not a calendar transport.",
    inputSchema: {
      type: "object",
      properties: {
        node_id: {
          type: "string",
          minLength: 1,
          description: "Node resource id, e.g. resource://fracta",
        },
      },
      required: ["node_id"],
      additionalProperties: false,
    },
  },
  {
    name: "operium_calendar_schedule_prepare",
    description: "Prepare an exact one-shot observation wake for review; no scheduling or authority. Pilot accepts DNS observations only.",
    inputSchema: {type:"object",properties:{node_id:{type:"string"},wake:{type:"object"}},required:["node_id","wake"],additionalProperties:false},
  },
  {
    name: "operium_calendar_schedule",
    description: "Register a bounded one-shot wake through a configured trusted host and independently issued exact Principal grant. Does not authorize the future handler. Pilot only.",
    inputSchema: {type:"object",properties:{node_id:{type:"string"},wake:{type:"object"},side_effect_authorization:{type:"object"}},required:["node_id","wake","side_effect_authorization"],additionalProperties:false},
  },
  {
    name: "cogentia_fracta2_shell_probe",
    description: "Private-read, fixed read-only Unix probe on resource://fracta2. Runs hostname, id -un, pwd via the advertised coding-agents.shell gateway. No arbitrary commands or user-controlled shell input.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cogentia_host_fs_list",
    description:
      "List a bounded directory on a selected host node (semantic capability host.fs.list). Private-read. Provider is selected by target; Desktop Commander is one implementation, not the public contract.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", minLength: 1 },
        depth: { type: "integer", minimum: 1, maximum: 8 },
        target: { type: "string", description: "Host node id, e.g. node:local" },
        provider: { type: "string", description: "Optional provider id; default desktop-commander" },
        mandate: { type: "string" },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_host_fs_read",
    description:
      "Read a bounded file on a selected host node (semantic capability host.fs.read). Private-read. Does not expose raw Desktop Commander tools.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", minLength: 1 },
        offset: { type: "integer" },
        length: { type: "integer", minimum: 1 },
        target: { type: "string" },
        provider: { type: "string" },
        mandate: { type: "string" },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_host_fs_search",
    description:
      "Search a bounded host directory (semantic capability host.fs.search). Private-read.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", minLength: 1 },
        pattern: { type: "string", minLength: 1 },
        search_type: { type: "string" },
        target: { type: "string" },
        provider: { type: "string" },
        mandate: { type: "string" },
      },
      required: ["path", "pattern"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_host_fs_write",
    description:
      "Write a bounded file on a selected host node (semantic capability host.fs.write). Mutate + #171 side_effect_authorization required. Fail-closed without authorization.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", minLength: 1 },
        content: { type: "string" },
        mode: { type: "string" },
        target: { type: "string" },
        provider: { type: "string" },
        mandate: { type: "string" },
        side_effect_authorization: { type: "object" },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_host_process_prepare",
    description: "EXPOSE a bounded host.process.run command, its exact target/provider and payload hash before any grant or execution. Private-read; never executes.",
    inputSchema: {
      type: "object",
      properties: {
        command: { type: "string", minLength: 1, maxLength: 32768 },
        timeout_ms: { type: "integer", minimum: 1, maximum: 120000 },
        execution_mode: { type: "string", enum: ["normal", "super"], description: "Super requires a separately authorized privileged executor; never implied by a grant for normal." },
        target: { type: "string", minLength: 1 },
        provider: { type: "string", minLength: 1 },
      },
      required: ["command", "target", "provider"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_host_process_run",
    description: "Run a bounded host command via Cogentia semantic host.process.run. Private mutate; requires a verified standing mission or an exact payload-bound effect grant. For an authenticated standing mission in normal mode, omit mandate and side_effect_authorization so the server resolves the caller mandate and canonical COP budget. Super requires its own independently authorized privileged effect. Never available anonymously.",
    inputSchema: {
      type: "object",
      properties: {
        work_ref: { type: "string", description: "Exact reference to an already commissioned work; host resolves its existing packet and funding." },
        submission_key: {type:"string",minLength:1,maxLength:128,pattern:"^[A-Za-z0-9_.:-]+$",description:"Optional stable identity for a direct normal standing act. Choose before sending; identical retry returns its restricted durable result or reconciliation status. The result is retained in the restricted COP journal. A shell judgment request is returned but not automatically emitted. Not a mandate or effect grant; incompatible with work_ref, super or individual grants."},
        wait_timeout_ms: { type: "integer", minimum: 1, maximum: 120000, description: "Optional wait after durable admission of a commissioned act. Does not change its execution timeout or identity; retry the same turn to recover its receipt." },
        work_turn: { type: "object", description: "For a commissioned multi-turn work only. Unique turn ids; acts are agent-selected within the commissioned route. A finish reports judgment without a command.", properties: {
          id: { type: "string", minLength: 1, maxLength: 128 },
          kind: { type: "string", enum: ["act", "finish"] },
          status: { type: "string", enum: ["completed", "blocked"] },
          summary: { type: "string", maxLength: 2048 },
        }, required: ["id", "kind"], additionalProperties: false },
        command: { type: "string", minLength: 1, maxLength: 32768 },
        timeout_ms: { type: "integer", minimum: 1, maximum: 120000 },
        execution_mode: { type: "string", enum: ["normal", "super"], description: "Super requires a separately authorized privileged executor; never implied by a grant for normal." },
        target: { type: "string", description: "Target host node id" },
        provider: { type: "string", description: "Provider id (e.g. unix-process)" },
        mandate: { type: "string", description: "Normally omit: the authenticated transport mandate is resolved by the server. If supplied, use the caller transport label, not the canonical COP root mandate reference." },
        side_effect_authorization: { type: "object", description: "Omit for a verified standing mission in normal mode. Otherwise transmit the complete minted authorization object verbatim; do not reconstruct it from selected fields." },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_mandate_delegate",
    description: "Issue one attenuated child mandate under John's independently verified existing depth-one delegation. Authenticated John only; exact version-pinned COP proposal. No new Principal approval, credential, budget or effect grant. Private mutate.",
    inputSchema:{type:"object",properties:{proposal:{type:"object",description:"Exact COP child delegation proposal (prepare with john-child-mandate.mjs prepare). No caller-supplied proof or auth."}},required:["proposal"],additionalProperties:false},
  },
  {
    name: "cogentia_work_turn",
    description: "Advance an already commissioned semantic work packet. An act selects a reviewed capability and bounded arguments; finish records the responsible agent judgment and reconciles the same allocation. No authority or budget is issued. Private mutate.",
    inputSchema: {type:"object",properties:{
      work_ref:{type:"string",minLength:1},
      wait_timeout_ms:{type:"integer",minimum:1,maximum:120000,description:"Optional wait after durable admission of an act; execution and its receipt remain bound to the same turn."},
      work_turn:{type:"object",properties:{
        id:{type:"string",minLength:1,maxLength:128},kind:{type:"string",enum:["act","finish"]},
        status:{type:"string",enum:["completed","blocked"]},summary:{type:"string",maxLength:2048},
      },required:["id","kind"],additionalProperties:false},
      capability:{type:"string",enum:[HOST_PROCESS,BROWSER_INSTANCES]},
      arguments:{type:"object",description:"Exact reviewed route. Command is required only for host.process.run.",
        properties:{target:{type:"string"},provider:{type:"string"},execution_mode:{type:"string",enum:["normal"]},
          timeout_ms:{type:"integer",minimum:1,maximum:120000},command:{type:"string",minLength:1,maxLength:32768}},
        required:["target","provider","execution_mode","timeout_ms"],additionalProperties:false},
    },required:["work_ref","work_turn"],additionalProperties:false},
  },
  {
    name: "cogentia_agent_mail_status",
    description: "Describe internal agent.mail JMAP transport, surface and broker readiness; no credentials or messages. Private-read.",
    inputSchema: {type:"object",properties:{},additionalProperties:false},
  },
  {
    name: "cogentia_agent_mail_receive",
    description: "Read John’s mailbox or a mailbox of a registered sub-agent of John through JMAP. Reads use John’s mandate and are recorded as John. Never exposes credentials. Private-read.",
    inputSchema: {type:"object",properties:{agent:{type:"string",minLength:1},limit:{type:"integer",minimum:1,maximum:50}},required:["agent"],additionalProperties:false},
  },
  {
    name:"cogentia_agent_mail_provision",
    description:"Provision the internal mailbox of a declared JHN member under a separately signed agent.mail.provision mandate.",
    inputSchema:{type:"object",properties:{agent_ref:{type:"string",minLength:1}},required:["agent_ref"],additionalProperties:false},
  },
  {
    name: "cogentia_agent_mail_send",
    description: "Send one intra-Twin agent message over private JMAP. For a COP packet, supply packet_run and worker_mandate_ref instead of subject and body. Requires trusted COP effect authorizer and service credential broker, both enforced server-side. No human Gmail draft review; no external recipient; no effect if infrastructure or authority missing.",
    inputSchema: {type:"object",properties:{from:{type:"string",minLength:1},to:{type:"string",minLength:1},subject:{type:"string",minLength:1,maxLength:255},body:{type:"string",minLength:1,maxLength:20000},correlation_id:{type:"string",maxLength:100},packet_run:{type:"string",minLength:1,maxLength:70},worker_mandate_ref:{type:"string",minLength:1}},required:["from","to"],oneOf:[{required:["subject","body"],not:{anyOf:[{required:["packet_run"]},{required:["worker_mandate_ref"]}]}},{required:["packet_run","worker_mandate_ref"],not:{anyOf:[{required:["subject"]},{required:["body"]},{required:["correlation_id"]}]}}],additionalProperties:false},
  },
  {
    name: "cogentia_communication_prepare",
    description:
      "PREPARE/EXPOSE a gmail.send payload. Does not send. Returns the exact message for human review and hashing. Private-read.",
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "array", items: { type: "string" }, minItems: 1 },
        cc: { type: "array", items: { type: "string" } },
        bcc: { type: "array", items: { type: "string" } },
        subject: { type: "string", minLength: 1 },
        body: { type: "string" },
      },
      required: ["to", "subject", "body"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_communication_send",
    description:
      "EXECUTE a prepared gmail.send. Requires #171 side_effect_authorization bound to the prepared payload. Default transport is dry-run (no Google). Mutate.",
    inputSchema: {
      type: "object",
      properties: {
        prepared: { type: "object" },
        side_effect_authorization: { type: "object" },
      },
      required: ["prepared", "side_effect_authorization"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_github_prepare",
    description:
      "PREPARE/EXPOSE a github.write mutation (add_issue_comment or issue_write). Does not write. Private-read.",
    inputSchema: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["add_issue_comment", "issue_write"] },
        owner: { type: "string", minLength: 1 },
        repo: { type: "string", minLength: 1 },
        issue_number: { type: "integer" },
        method: { type: "string", enum: ["create", "update"] },
        title: { type: "string" },
        body: { type: "string" },
        state: { type: "string", enum: ["open", "closed"] },
      },
      required: ["operation", "owner", "repo"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_github_write",
    description:
      "EXECUTE a prepared github.write. Requires #171 side_effect_authorization bound to the prepared payload. Default transport is dry-run (no GitHub API). Mutate.",
    inputSchema: {
      type: "object",
      properties: {
        prepared: { type: "object" },
        side_effect_authorization: { type: "object" },
      },
      required: ["prepared", "side_effect_authorization"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_git_prepare",
    description:
      "PREPARE/EXPOSE a local git.commit or git.push. Does not mutate the repository. Private-read.",
    inputSchema: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["commit", "push"] },
        cwd: { type: "string" },
        message: { type: "string" },
        files: { type: "array", items: { type: "string" } },
        remote: { type: "string" },
        branch: { type: "string" },
      },
      required: ["operation"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_git_write",
    description:
      "EXECUTE a prepared git.commit or git.push. Requires #171 side_effect_authorization. Default transport is dry-run. Mutate.",
    inputSchema: {
      type: "object",
      properties: {
        prepared: { type: "object" },
        side_effect_authorization: { type: "object" },
      },
      required: ["prepared", "side_effect_authorization"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_side_effect_grant",
    description:
      "Mint a #171 side_effect_authorization after EXPOSE. Requires the prepared envelope and confirm=payload_hash (you must have seen the hash). Mutate. Utterances cannot mint.",
    inputSchema: {
      type: "object",
      properties: {
        prepared: { type: "object", description: "EXPOSE envelope from *_prepare" },
        confirm: { type: "string", description: "Must match payload_hash (sha256:…)" },
        budget_reservation_id: { type: "string" },
        account_id: { type: "string" },
        treatment_id: { type: "string" },
        recovery_ref: { type: "string" },
      },
      required: ["prepared", "confirm"],
      additionalProperties: false,
    },
  },
  {
    name: "cogentia_side_effect_record",
    description:
      "VERIFY a native write-class execute: consume the #171 grant and hop the decision packet (effect-verified). Does not send mail, write GitHub, or run git. Mutate.",
    inputSchema: {
      type: "object",
      properties: {
        action_class: { type: "string", minLength: 1 },
        target: { type: "object" },
        payload: { type: "object" },
        side_effect_authorization: { type: "object" },
        receipt: {
          type: "object",
          description: "Redacted receipt only (id, message_id, sha, transport, html_url). No mail bodies.",
        },
      },
      required: ["action_class", "payload", "side_effect_authorization"],
      additionalProperties: false,
    },
  },
];

async function resolveResourceRead(uri, env, describeMcpSurface) {
  const read = readMcpResource(uri, { env });
  if (!read.ok) return read;
  if (read.deferred === "inventory") {
    const { buildCapabilityInventory, CLI_COMMANDS } = await import("./capability-inventory.js");
    const inventory = buildCapabilityInventory({ env, mcpSurface: describeMcpSurface() });
    const payload = read.uri === "cogentia://cli/catalog"
      ? { ok: true, uri: read.uri, commands: CLI_COMMANDS }
      : inventory;
    return {
      ok: true,
      uri: read.uri,
      mimeType: "application/json",
      text: JSON.stringify(payload, null, 2),
    };
  }
  return read;
}

function parseAllowMutate(env, view) {
  if (view !== "full") return false;
  const raw = String(env.COGENTIA_MCP_ALLOW_MUTATE || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

async function listOperiumCalendarViaOna(nodeId, env, timeoutMs) {
  const base = String(env.ONA_URL || "http://127.0.0.1:8794").replace(/\/$/, "");
  const token = String(env.ONA_READ_TOKEN || env.ONA_ADMIN_TOKEN || "").trim();
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = `${base}/node/calendar`;
  const response = await fetch(url, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.json().catch(() => ({ ok: false, error: "invalid_json" }));
  if (!response.ok) {
    const err = new Error(body.error || `ona_calendar_http_${response.status}`);
    err.error_class = body.error || "ona_calendar_failed";
    throw err;
  }
  return { ...body, proxy: { node_id: nodeId, routed_via: "ona_direct" } };
}

export function createMcpCore(env = process.env, extras = {}) {
  const daemonUrl = validateDaemonUrl(env.COGENTIA_DAEMON_URL || "http://127.0.0.1:8790");
  // Phase 4 inventory-backed tools need headroom; Fracta Guide already uses 90s.
  const requestTimeoutMs = boundedInteger(env.COGENTIA_MCP_TIMEOUT_MS, 60000, 1000, 120000);
  const requestedView = String(env.COGENTIA_MCP_VIEW || "public").toLowerCase();
  const adminToken = String(env.COGENTIA_ADMIN_TOKEN || "");
  const view = requestedView === "full" && adminToken ? "full" : "public";
  const staticAllowMutate = parseAllowMutate(env, view);
  const jhnMutateConfigured =
    /^(1|true|yes)$/i.test(String(env.COGENTIA_MCP_JHN_MUTATE || "").trim()) &&
    Boolean(String(env.COGENTIA_MCP_JHN_TOKEN || "").trim());
  /** Default tool list (anonymous). Per-request list may include mutate for JHN. */
  const allowPrivateReadStatic = view === "full";
  const oauthResultConfigured = env.COGENTIA_MCP_OAUTH_PROFILE === "supabase" &&
    env.COGENTIA_MCP_OAUTH_ADMISSION_SOURCE === "instance_config" &&
    typeof extras.mcpOAuthContinuationResultHost === "function";
  const workObservationConfigured=Boolean(env.COGENTIA_JHN_WORK_COMMISSION_STORE&&env.COGENTIA_JHN_CANONICAL_STORE_PATH);
  const workReaderAllowed=auth=>auth?.auth==="jhn"&&auth.principal_ref==="principal:jhn"&&
    auth.actor==="agent:jhn"&&auth?.lockers?.private?.read===true&&
    ["jhn_attested","oauth_private_read_verified"].includes(auth.reason)&&
    (!auth.logical_agent_ref||auth.logical_agent_ref==="agent:jhn");
  const activeTools = TOOLS.filter(tool =>
    (tool.name !== "operium_calendar_schedule" || typeof extras.scheduleOperiumCalendar === "function")&&
    (tool.name !== "cogentia_mandate_delegate" || typeof extras.issueJohnChildMandate === "function")&&
    (tool.name !== "cogentia_work_observe" || workObservationConfigured));
  const tools = activeTools.filter((tool) =>
    (staticAllowMutate || !MUTATE_TOOLS.has(tool.name)) &&
    (allowPrivateReadStatic || !PRIVATE_READ_TOOLS.has(tool.name)) && tool.name!=="cogentia_work_observe"
  );

  let hostRouter = extras.hostRouter || null;
  async function getHostRouter() {
    if (hostRouter) return hostRouter;
    const {createHostCapabilityRouter}=await import("./host-capability-router.js");
    // Concurrent first callers share the same ESM load and router instance.
    if (hostRouter) return hostRouter;
    hostRouter = createHostCapabilityRouter({ env, missionAuthorityResolver: extras.missionAuthorityResolver, resolveAdmittedRecipe: extras.resolveAdmittedRecipe, privilegedExecutor: extras.privilegedExecutor || (env.COGENTIA_SUPER_COP_ENABLED === "1" ? createSuperCopClient() : undefined) });
    return hostRouter;
  }
  const communicationTransport = extras.communicationTransport || createDryRunTransport();
  const agentMailOptions = {credentialBroker:extras.agentMailCredentialBroker,post:extras.agentMailPost,getSession:extras.agentMailGetSession,isEnrolled:extras.agentMailIsEnrolled};
  // Status reports binding configuration (not effective COP permission).
  const agentMail = createAgentMail({...agentMailOptions,
    authorize:typeof extras.agentMailAuthorize==='function'
      ? async()=>{throw new Error('agent_mail_status_only')} : undefined});
  function agentMailForCaller(auth,operation,args) {
    const caller = bindAgentMailCaller(auth,operation,args,extras.agentMailIsOwnedMailbox);
    // An authority adapter must be independently configured as trusted server
    // startup code. It must resolve the canonical mandate, issuer and budget,
    // and account for one effect. An attested MCP token cannot substitute.
    return createAgentMail({...agentMailOptions,
      isEnrolled: operation==='receive' && caller.actor_ref==='agent:jhn'
        ? extras.agentMailIsOwnedMailbox : agentMailOptions.isEnrolled, authorize:
      typeof extras.agentMailAuthorize === 'function'
      ? (request)=>extras.agentMailAuthorize({request,caller}) : undefined});
  }
  const githubTransport = extras.githubTransport || createGithubDryRunTransport();
  const gitTransport = extras.gitTransport || createGitDryRunTransport();

  async function callHostCapability(capability, args, auth, workContext=null) {
    const router = await getHostRouter();
    // MCP already enforced private-read / mutate. Project that onto the
    // shared v3 lockers so host routing does not depend on JHN-mutate
    // being the only path that sets auth="admin"|"jhn".
    const hostAuth = {
      ...(auth || {}),
      lockers: {
        public: { read: true, write: Boolean(auth?.allowMutate) },
        private: {
          read: true,
          write: Boolean(auth?.allowMutate),
        },
      },
    };
    const actor = auth?.actor || (auth?.auth === "admin" ? "actor:admin" : null);
    const principal = auth?.principal_ref || (auth?.auth === "admin" ? "principal:admin" : null);
    const mandate = args.mandate || auth?.mandate_ref || (auth?.auth === "admin" ? "mandate:admin-session" : null);

    return router.invoke(capability, args, {
      auth: hostAuth,
      // This exact object carries the in-process WeakSet identity attestation.
      // The derived hostAuth (spread above) does not.
      trustedCallerAuth: auth,
      actor,
      principal,
      mandate,
      target: args.target,
      provider: args.provider,
      authorization: args.side_effect_authorization || args.authorization,
      packet_ref: workContext?.packet_ref ?? null,
    });
  }

  const instructions =
    "Playbook: (1) cogentia_agent_start and/or cogentia_views_snapshot — situation and load.mode_recommendation. " +
    "(2) cogentia_skill_list then cogentia_skill_get id=continuation-handling when work may suspend or resume. " +
    "(3) for a Cogentia/CPS/Fractanet prior-art or novelty question, cogentia_orient BEFORE claiming a new doctrine; then cogentia_context_pack or cogentia_search for evidence; cogentia_get_lines before asserting a passage; always cite source_id. " +
    "(4) cogentia_continuation_schema if preparing a step_result; list → inspect → prepare; resolve/emit only if mutate tools are listed and mandate allows. " +
    "Continuations are non-blocking judgment boundaries, not crashes. Skills recommend methods and never grant authority. " +
    "Discover the maximum capability set via server/discover, resources/list, skills/list (SEP-2640 experimental), and cogentia_cli_catalog / cogentia_pattern_list — not tools/list alone. " +
    "MCP is a thin dual-era adapter (legacy initialize + modern server/discover); corpus truth lives in cogentia.js / the daemon. " +
    "Tool results are packet-shaped (cogentia.mcp_tool_result/v1): read citations, continuation, skill_hint, error_class, correlation — no MCP session affinity required. " +
    "Agent JHN (or agent:jhn.subagent:*) may use mutate tools when the server enables JHN attestation " +
    "(Authorization Bearer + X-Cogentia-Actor / _meta cogentia.actor); anonymous public remains read-only. " +
    `Active view=${view}; mutate_static=${staticAllowMutate ? "on" : "off"}; jhn_mutate_configured=${jhnMutateConfigured ? "yes" : "no"}.`;

  function serverInfo() {
    return { name: SERVER_NAME, version: SERVER_VERSION };
  }

  const eventsAdapter = extras.mcpEventsAdapter;
  const eventsReady = eventsAdapter?.ready === true && typeof eventsAdapter.handle === "function";
  function serverCapabilities() {
    const capabilities=serverCapabilityBlock();
    // Never claim support because this server knows the 2026-07-28 version.
    // Only a wired, durable, scoped Task adapter can satisfy the extension.
    if(isMcpTasksAdapterReady(extras.mcpTasksAdapter))
      capabilities.extensions={...capabilities.extensions,[MCP_TASKS_EXTENSION_ID]:{}};
    if (eventsReady) {
      capabilities.extensions={...capabilities.extensions,"io.modelcontextprotocol/events":{}};
      if (eventsAdapter.openAiDraft === true) capabilities.events={};
    }
    return capabilities;
  }

  /** Legacy handshake path (2025-11-25 and earlier). */
  function initialize(params = {}) {
    const forced = String(env.COGENTIA_MCP_FORCE_PROTOCOL || "").trim();
    if (forced && SUPPORTED_PROTOCOLS.has(forced)) {
      return {
        protocolVersion: forced,
        capabilities: serverCapabilities(),
        serverInfo: serverInfo(),
        instructions,
      };
    }
    const requested = String(params.protocolVersion || "");
    let negotiated = PROTOCOL_VERSION;
    if (LEGACY_PROTOCOLS.has(requested)) negotiated = requested;
    else if (MODERN_PROTOCOLS.has(requested)) negotiated = requested;
    else if (SUPPORTED_PROTOCOLS.has(requested)) negotiated = requested;
    return {
      protocolVersion: negotiated,
      capabilities: serverCapabilities(),
      serverInfo: serverInfo(),
      instructions,
    };
  }

  /** Modern discovery (2026-07-28 server/discover). */
  function discover() {
    let experimental = {
      skills_over_mcp: "experimental",
      skills_delivery: "sep2640_and_tools_first",
      skills_extension: "io.modelcontextprotocol/skills",
      jhn_mutate: jhnMutateConfigured ? "token_attested" : "disabled",
      note: "SEP-2640 Skills Over MCP is experimental; tools-first skill_list/get remain for hosts without the extension (#82).",
    };
    try {
      const inv = listAgentSkills({ env, repoRoot: resolveRepoRoot(env) });
      experimental = {
        ...experimental,
        skills_count: inv.count,
        skill_ids: (inv.skills || []).map((s) => s.id),
      };
    } catch {
      experimental.skills_count = 0;
    }
    return {
      resultType: "complete",
      supportedVersions: [...SUPPORTED_PROTOCOLS],
      capabilities: serverCapabilities(),
      instructions,
      ttlMs: 3_600_000,
      cacheScope: "public",
      experimental,
      _meta: {
        [MCP_META.serverInfo]: serverInfo(),
        experimental,
      },
    };
  }

  function resolveRequestProtocol(message, transport = {}) {
    const paramsMeta = message?.params && typeof message.params === "object" ? message.params._meta : null;
    const topMeta = message && typeof message._meta === "object" ? message._meta : null;
    const meta = (paramsMeta && typeof paramsMeta === "object" ? paramsMeta : null)
      || (topMeta && typeof topMeta === "object" ? topMeta : null)
      || {};
    const fromMeta = String(meta[MCP_META.protocolVersion] || "").trim();
    const fromHeader = String(transport.protocolVersionHeader || "").trim();
    const method = String(message?.method || "");
    // FBF 2026-11-23: per-request versions must never silently disagree.
    if (fromHeader && fromMeta && fromHeader !== fromMeta)
      return { era: "error", protocolVersion: fromHeader, meta, headerMismatch: true };

    if (method === "initialize") {
      return {
        era: "legacy",
        protocolVersion: LEGACY_PROTOCOLS.has(String(message.params?.protocolVersion || ""))
          ? String(message.params.protocolVersion)
          : PROTOCOL_VERSION,
        meta,
      };
    }

    const requested = fromHeader || fromMeta;
    if (requested) {
      if (!SUPPORTED_PROTOCOLS.has(requested)) {
        return { era: "error", protocolVersion: requested, meta, unsupported: true };
      }
      return {
        era: MODERN_PROTOCOLS.has(requested) ? "modern" : "legacy",
        protocolVersion: requested,
        meta,
      };
    }

    if (method === "server/discover") {
      return { era: "modern", protocolVersion: PROTOCOL_VERSION_MODERN, meta };
    }

    return { era: "legacy", protocolVersion: PROTOCOL_VERSION, meta };
  }

  function attachModernMeta(result, protocolVersion) {
    if (!result || typeof result !== "object" || Array.isArray(result)) return result;
    const existing = result._meta && typeof result._meta === "object" ? result._meta : {};
    return {
      ...result,
      // MCP 2026-07-28 requires a polymorphic resultType for every response.
      resultType:result.resultType||'complete',
      _meta: {
        ...existing,
        [MCP_META.protocolVersion]: protocolVersion,
        [MCP_META.serverInfo]: existing[MCP_META.serverInfo] || serverInfo(),
      },
    };
  }

  const registryTools = extras.registryTools || [];
  const privateRegistryTool = name => PRIVATE_READ_TOOLS.has(name) && registryTools.some(t => t.name === name);
  const strictPrivateRead = name => name === "cogentia_memory_capture" || privateRegistryTool(name);
  function toolsForAuth(auth) {
    const allow = auth?.allowMutate === true;
    const allowPrivateRead = view === "full" || auth?.auth === "jhn";
    return activeTools.filter((tool) =>
      (tool.name !== "cogentia_memory_capture" || (auth?.memoryCaptureRead ?? auth?.lockers?.private?.read) === true) &&
      (tool.name !== "cogentia_work_observe" || workReaderAllowed(auth)) &&
      (allow || !MUTATE_TOOLS.has(tool.name) ||
        (oauthResultConfigured && tool.name === "cogentia_continuation_result_submit")) &&
      (allowPrivateRead || !PRIVATE_READ_TOOLS.has(tool.name))
    );
  }

  function composeTools(auth) {
    const nativeOAuth = env.COGENTIA_MCP_OAUTH_PROFILE === "supabase";
    const oauthDiscoveryEnabled = Boolean(String(env.COGENTIA_MCP_OAUTH_ISSUER || "").trim());
    const legacyOAuthDiscovery = oauthDiscoveryEnabled && !nativeOAuth;
    // Announce protected tools only when a real OAuth issuer is configured.
    // Discovery never grants authorization: tools/call remains fail-closed.
    const registeredTools=listRegisteredMcpAppTools({env});
    for(const t of registeredTools){
      if(TOOLS.some(base=>base.name===t.name))
        throw new Error('MCP App tool conflicts with existing core tool: '+t.name);
    }
    const optInProgramTools = extras.mcpProgramSurface?.tools || [];
    const activeProgramTools = optInProgramTools.filter(tool =>
      tool.name !== "multimcp_program_execute" || isMcpTasksAdapterReady(extras.mcpTasksAdapter));
    const visibleTools = [
      ...(legacyOAuthDiscovery ? activeTools : toolsForAuth(auth)),
      ...registeredTools,
      ...activeProgramTools.filter(tool =>
        tool.name !== "multimcp_program_execute" ||
        (auth?.auth === "jhn" && auth?.allowMutate === true)),
    ];
    const callerTools = visibleTools.map((tool) => ({
      ...tool,
      ...(nativeOAuth && oauthDiscoveryEnabled && (tool.name === "cogentia_identity" ||
        (oauthResultConfigured && tool.name === "cogentia_continuation_result_submit"))
        ? { securitySchemes: [{ type: "oauth2", scopes: ["openid"] }] }
        : legacyOAuthDiscovery ? {
        securitySchemes: (PRIVATE_READ_TOOLS.has(tool.name) || MUTATE_TOOLS.has(tool.name))
          ? [{ type: "oauth2", scopes: MUTATE_TOOLS.has(tool.name)
            ? ["cogentia.mutate"] : ["cogentia.private.read"] }]
          : [{ type: "noauth" }],
      } : {}),
      annotations: tool.annotations || {
        readOnlyHint: !MUTATE_TOOLS.has(tool.name),
        destructiveHint: MUTATE_TOOLS.has(tool.name),
        openWorldHint: false,
      },
    }));
    // Registry tools formerly appended by the transport wrapper: preserve
    // their exact read-only annotations and discovery order.
    callerTools.push(...registryTools.filter(tool => !privateRegistryTool(tool.name) ||
      (auth?.memoryCaptureRead ?? auth?.lockers?.private?.read) === true).map(tool => ({
      ...tool, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    })));
    // Keep the protocol descriptor and the host compatibility mirror identical.
    // This is discovery metadata only: it neither grants authority nor changes
    // tool visibility or the dispatch admission checks.
    for (const tool of callerTools) {
      // Public tools must not inherit the server's mixed/OAuth default.
      // Do not infer OAuth authority for historical private transports.
      if (oauthDiscoveryEnabled && !tool.securitySchemes &&
          !PRIVATE_READ_TOOLS.has(tool.name) && !MUTATE_TOOLS.has(tool.name) &&
          (tool.annotations?.readOnlyHint === true || tool.name === "cogentia_continuation_inspect") &&
          !tool._meta?.securitySchemes) {
        // Inspection is anonymous; accepting an assigned offer is separately
        // admitted by the OAuth/COP branch of that same tool.
        tool.securitySchemes = [{type:"noauth"}];
        if (nativeOAuth && tool.name === "cogentia_continuation_inspect" &&
            oauthResultConfigured && typeof extras.mcpOAuthCpsOfferPickup === "function") {
          tool.securitySchemes.push({type:"oauth2",scopes:["openid"]});
        }
      }
      if (Array.isArray(tool.securitySchemes)) {
        tool._meta = { ...tool._meta, securitySchemes: tool.securitySchemes };
      }
    }
    return {
      declared: [...TOOLS, ...registeredTools, ...optInProgramTools, ...registryTools],
      active: [...activeTools, ...registeredTools, ...activeProgramTools, ...registryTools],
      exposed: callerTools,
    };
  }

  function describeMcpSurface(auth = callerAuthFor({method: "tools/list"})) {
    return { ...composeTools(auth), resources: listAllResources({env}),
      mutateTools: [...MUTATE_TOOLS], privateReadTools: [...PRIVATE_READ_TOOLS] };
  }

  function toolsListResult(era, auth) {
    const callerTools = composeTools(auth).exposed;
    const base = {
      tools: callerTools,
      _cogentia: {
        view,
        allowMutate: auth?.allowMutate === true,
        auth: auth?.auth || "none",
        actor: auth?.actor || null,
        mutate_tools: [...MUTATE_TOOLS],
        private_read_tools: [...PRIVATE_READ_TOOLS],
        jhn_mutate_configured: jhnMutateConfigured,
        auth_reason: auth?.reason || null,
      },
    };
    if (era === "modern") {
      return { ...base, ttlMs: LIST_TTL_MS, cacheScope: view === "public" &&
        !callerTools.some((tool) => ["cogentia_memory_capture","cogentia_work_observe"].includes(tool.name)) ? "public" : "private" };
    }
    return base;
  }

  function requireMutate(name, auth) {
    if (auth?.allowMutate) return;
    const err = new Error(
      `tier_forbidden: ${name} requires either (full view + admin + COGENTIA_MCP_ALLOW_MUTATE=1) ` +
        `or Agent JHN attestation (COGENTIA_MCP_JHN_MUTATE=1 + token + actor agent:jhn|agent:jhn.subagent:*). ` +
        `reason=${auth?.reason || "none"}`
    );
    err.error_class = "tier_forbidden";
    throw err;
  }

  function requirePrivateRead(name, auth) {
    if (view === "full" || auth?.auth === "jhn") return;
    const err = new Error(
      `tier_forbidden: ${name} requires full access or an attested Agent JHN caller. ` +
        `reason=${auth?.reason || "none"}`
    );
    err.error_class = "tier_forbidden";
    throw err;
  }

  function callerAuthFor(message, transport = {}) {
    // Only the HTTP adapter may supply this verified principal, after JWT
    // signature, issuer, audience, time and scope checks. Never read it from
    // client-controlled JSON-RPC metadata or a request header.
    const oauth = transport.oauthPrincipal;
    const identity = resolveOAuthIdentity(oauth, env.COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS);
    if (identity?.principal === "principal:jhn" &&
        oauth.scopes?.includes("cogentia.private.read")) {
      return {
        auth: "jhn", actor: "agent:jhn", principal_ref: identity.principal,
        mandate_ref: "mandate:oauth:private-read",
        allowMutate: false,
        reason: "oauth_private_read_verified",
        lockers: deriveLockers({ auth: "jhn", allowMutate: false }),
      };
    }
    const paramsMeta = message?.params && typeof message.params === "object" ? message.params._meta : null;
    const topMeta = message && typeof message._meta === "object" ? message._meta : null;
    const meta = (paramsMeta && typeof paramsMeta === "object" ? paramsMeta : null)
      || (topMeta && typeof topMeta === "object" ? topMeta : null)
      || {};
    if (strictPrivateRead(message?.params?.name) || message?.method === "tools/list") {
      // These private reads must not inherit an HTTP server's static admin
      // grant. HTTP needs a verified per-request credential; stdio is local.
      let captureAuth;
      if (transport.headers) {
        const presented = parseBearer(transport.headers.authorization || transport.headers.Authorization);
        if (view === "full" && safeEqualString(presented, adminToken)) {
          captureAuth = { auth: "admin", allowMutate: false, lockers: deriveLockers({ auth: "admin" }) };
        } else {
          captureAuth = resolveCallerAuth(env, { meta, headers: transport.headers, view: "public", staticAllowMutate: false });
        }
      } else if (view === "full") {
        captureAuth = { auth: "admin", allowMutate: staticAllowMutate,
          lockers: deriveLockers({ auth: "admin", allowMutate: staticAllowMutate }) };
      } else {
        captureAuth = resolveCallerAuth(env, { meta, headers: {}, view, staticAllowMutate });
      }
      if (strictPrivateRead(message?.params?.name)) return captureAuth;
      // Keep legacy catalogue authorization intact; filter verified private reads.
      const legacy = resolveCallerAuth(env, { meta, headers: transport.headers || {}, view, staticAllowMutate });
      return { ...legacy, memoryCaptureRead: captureAuth.lockers.private.read };
    }
    return resolveCallerAuth(env, {
      meta,
      headers: transport.headers || {},
      view,
      staticAllowMutate,
    });
  }

  /**
   * @param {object} message
   * @param {{ protocolVersionHeader?: string, mcpMethod?: string, mcpName?: string, headers?: object }} [transport]
   */
  async function handleJsonRpc(message, transport = {}) {
    if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
      return jsonRpcError(message?.id ?? null, -32600, "Invalid Request");
    }
    if (message.id === undefined) return null;

    const resolved = resolveRequestProtocol(message, transport);
    // FBF 2026-11-23: SEP-2243 header mismatches use MCP -32020,
    // never the generic JSON-RPC Invalid Request code on the modern path.
    if (resolved.headerMismatch)
      return jsonRpcError(message.id, -32020, "MCP protocol header does not match request _meta");
    if (resolved.unsupported)
      return unsupportedProtocolVersionError(message.id, resolved.protocolVersion);
    if (transport.mcpMethod && String(transport.mcpMethod).trim() !== message.method)
      return jsonRpcError(message.id, resolved.era === "modern" ? -32020 : -32600,
        "Mcp-Method header does not match request method");
    if (transport.mcpName) {
      const name = ["tools/call", "prompts/get", "events/subscribe", "events/unsubscribe"].includes(message.method) ? message.params?.name
        : message.method === "resources/read" ? message.params?.uri
        : ["tasks/get", "tasks/update", "tasks/cancel"].includes(message.method) ? message.params?.taskId : null;
      if (name != null && String(transport.mcpName).trim() !== String(name))
        return jsonRpcError(message.id, resolved.era === "modern" ? -32020 : -32600,
          "Mcp-Name header does not match request name");
    }
    // FBF: July 2026 capabilities and version are supplied on *each* request;
    // discovery remains usable for a first probe without prior negotiation.
    if (resolved.era === "modern" && message.method !== "server/discover") {
      const meta = message.params?._meta;
      if (meta?.[MCP_META.protocolVersion] !== PROTOCOL_VERSION_MODERN ||
          !meta?.[MCP_META.clientCapabilities] ||
          typeof meta[MCP_META.clientCapabilities] !== "object" ||
          Array.isArray(meta[MCP_META.clientCapabilities]))
        return jsonRpcError(message.id, -32602, "Invalid modern MCP request metadata");
    }

    const auth = callerAuthFor(message, transport);

    try {
      if (message.method === "initialize") {
        return jsonRpcResult(message.id, initialize(message.params || {}));
      }
      if (message.method === "server/discover") {
        const result = attachModernMeta(discover(), resolved.protocolVersion || PROTOCOL_VERSION_MODERN);
        return jsonRpcResult(message.id, result);
      }
      // Events is a transport capability, not a grant to read or execute CPS.
      // Do not advertise a half-wired adapter; only use verified HTTP admission.
      if (["events/list", "events/subscribe", "events/unsubscribe"].includes(message.method)) {
        if (!eventsReady || (resolved.era === "legacy" && eventsAdapter.openAiDraft !== true))
          return jsonRpcError(message.id,-32601,"Method not found");
        const identity = readAdmittedMcpOAuthContext(transport.oauthIdentityAdmission,transport.oauthIdentityToken);
        if (!identity) return jsonRpcError(message.id,-32001,"Authenticated MCP event admission required");
        try {
          const response = await eventsAdapter.handle({method:message.method,params:message.params||{},identity,
            protocolEra:resolved.era,admissionEvidence:readMcpEventSubscriptionEvidence(transport.oauthIdentityAdmission,transport.oauthIdentityToken)});
          if (response?.error) return jsonRpcError(message.id,response.error.code,response.error.message,response.error.data);
          if (!response?.result || typeof response.result !== "object") throw Error("events_result_unconfirmed");
          return jsonRpcResult(message.id,resolved.era === "modern" ?
            attachModernMeta(response.result,resolved.protocolVersion) : response.result);
        } catch { return jsonRpcError(message.id,-32603,"Event request not confirmed"); }
      }
      // MCP Tasks is an optional extension, not a consequence of the modern
      // protocol version or a legacy initialize handshake. Each request MUST
      // independently advertise the client extension. Access control remains
      // the responsibility of the explicitly configured persisted adapter.
      if (["tasks/get", "tasks/update", "tasks/cancel"].includes(message.method)) {
        const adapter=extras.mcpTasksAdapter;
        if(resolved.era!=="modern"||!isMcpTasksAdapterReady(adapter))
          return jsonRpcError(message.id,-32601,"Method not found");
        if(!clientSupportsMcpTasks(resolved.meta,{protocolEra:resolved.era}))
          return jsonRpcError(message.id,MCP_TASKS_MISSING_CLIENT_CAPABILITY,
            "Missing required client capability",{
              requiredCapabilities:{extensions:{[MCP_TASKS_EXTENSION_ID]:{}}},
            });
        const taskId=message.params?.taskId;
        if(!validateMcpTaskId(taskId))
          return jsonRpcError(message.id,-32602,"Invalid Task identifier");
        if(transport.mcpName&&transport.mcpName!==taskId)
          return jsonRpcError(message.id,-32600,"Mcp-Name header does not match taskId");
        const context={auth,taskId,correlation:extractCorrelation(resolved.meta||{})};
        try{
          if(message.method==="tasks/get"){
            // Pass verified read evidence, not an invented JHN execution identity.
            // Only the explicit delivery adapter may consume it.
            const task=await adapter.get({...context,
              ...(isVerifiedMcpOAuthToken(transport.oauthPrincipal)?
                {oauthPrincipal:transport.oauthPrincipal}:{})});
            if(!task)return jsonRpcError(message.id,-32602,"Unknown Task identifier");
            return jsonRpcResult(message.id,attachModernMeta(
              formatMcpTask(task,{operation:'get',expectedId:taskId}),resolved.protocolVersion));
          }
          if(message.method==="tasks/update"){
            if(!message.params||!message.params.inputResponses||
               typeof message.params.inputResponses!=="object"||
               Array.isArray(message.params.inputResponses))
              return jsonRpcError(message.id,-32602,"Invalid inputResponses");
            const answer=await adapter.update({...context,inputResponses:message.params.inputResponses});
            if(answer?.status==='not_found')
              return jsonRpcError(message.id,-32602,"Unknown Task identifier");
            if(answer?.ok!==true)throw Error('mcp_task_update_not_committed');
          }else{
            const cancelled=await adapter.cancel(context);
            if(cancelled?.status==='not_found')
              return jsonRpcError(message.id,-32602,"Unknown Task identifier");
            if(cancelled?.ok!==true)throw Error('mcp_task_cancel_not_acknowledged');
          }
          return jsonRpcResult(message.id,attachModernMeta({resultType:'complete'},
            resolved.protocolVersion));
        }catch(error){
          if(error?.code==='unknown_task'||error?.code==='not_found')
            return jsonRpcError(message.id,-32602,"Unknown Task identifier");
          return jsonRpcError(message.id,-32603,"Task request not confirmed");
        }
      }
      if (message.method === "ping") {
        // FBF: ping was removed from the MCP 2026-07-28 method set.
        return resolved.era === "modern"
          ? jsonRpcError(message.id, -32601, "Method not found")
          : jsonRpcResult(message.id, {});
      }
      if (message.method === "tools/list") {
        let result = toolsListResult(resolved.era, auth);
        if (resolved.era === "modern") result = attachModernMeta(result, resolved.protocolVersion);
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "resources/list") {
        let result = {
          resources: listAllResources({ env }),
        };
        if (resolved.era === "modern") {
          result = { ...result, ttlMs: LIST_TTL_MS, cacheScope: view === "public" ? "public" : "private" };
          result = attachModernMeta(result, resolved.protocolVersion);
        }
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "resources/read") {
        const uri = String(message.params?.uri || "");
        const read = await resolveResourceRead(uri, env, () => describeMcpSurface(callerAuthFor({...message, method: "tools/list"}, transport)));
        if (!read.ok) {
          return jsonRpcError(message.id, -32602, "Unknown resource", { uri, error: read.error });
        }
        // ChatGPT's per-request resource validator requires cache hints even
        // when its call arrives without an explicit modern protocol marker.
        // No cache prevents private/cross-version UI resource reuse.
        let result = {
          ttlMs: 0,
          cacheScope: "private",
          contents: [
            {
              uri: read.uri || uri,
              mimeType: read.mimeType || "text/plain",
              text: read.text,
              ...(read.uiMeta ? { _meta: { ui: read.uiMeta } } : {}),
            },
          ],
        };
        if (resolved.era === "modern") result = attachModernMeta(result, resolved.protocolVersion);
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "resources/directory/read") {
        const uri = String(message.params?.uri || "");
        const dir = readDirectoryResource(uri, { env });
        if (!dir.ok) {
          return jsonRpcError(message.id, -32602, "Unknown directory resource", { uri, error: dir.error });
        }
        let result = { resources: dir.resources };
        if (resolved.era === "modern") {
          result = { ...result, ttlMs: LIST_TTL_MS, cacheScope: view === "public" ? "public" : "private" };
          result = attachModernMeta(result, resolved.protocolVersion);
        }
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "prompts/list") {
        let result = { prompts: listMcpPrompts({ env }) };
        if (resolved.era === "modern") {
          result = { ...result, ttlMs: LIST_TTL_MS, cacheScope: "public" };
          result = attachModernMeta(result, resolved.protocolVersion);
        }
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "prompts/get") {
        const name = String(message.params?.name || "");
        const prompt = getMcpPrompt(name, { env });
        if (!prompt.ok) {
          return jsonRpcError(message.id, -32602, "Unknown prompt", { name, error: prompt.error });
        }
        const { ok: _ok, ...body } = prompt;
        let result = body;
        if (resolved.era === "modern") result = attachModernMeta(result, resolved.protocolVersion);
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "completion/complete") {
        let result = completeMcp(message.params || {}, { env });
        if (resolved.era === "modern") result = attachModernMeta(result, resolved.protocolVersion);
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "skills/list") {
        let result = listSkillsSep2640({ env });
        if (resolved.era === "modern") {
          result = { ...result, ttlMs: LIST_TTL_MS, cacheScope: "public" };
          result = attachModernMeta(result, resolved.protocolVersion);
        }
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "skills/get") {
        const uri = String(message.params?.uri || "");
        const got = getSkillSep2640(uri, { env });
        if (!got.ok) {
          return jsonRpcError(message.id, -32602, "Unknown skill", { uri, error: got.error });
        }
        let result = { skill: got.skill };
        if (resolved.era === "modern") result = attachModernMeta(result, resolved.protocolVersion);
        return jsonRpcResult(message.id, result);
      }
      if (message.method === "tools/call") {
        const name = String(message.params?.name || "");
        const args = message.params?.arguments || {};
        const correlation = extractCorrelation(resolved.meta || {});
        const ctx = {
          protocolEra: resolved.era === "modern" ? "modern" : "legacy",
          view: (name === "cogentia_memory_capture" || name==="cogentia_work_observe") && auth?.lockers?.private?.read ? "full" : view,
          allowMutate: auth.allowMutate,
          correlation,
        };
        try {
          const taskAdapter=extras.mcpTasksAdapter;
          const submissionKey=resolved.meta?.["cogentia.submission_key"];
          if(submissionKey!==undefined&&(typeof submissionKey!=="string"||!/^[A-Za-z0-9_.:-]{1,128}$/.test(submissionKey)))
            return jsonRpcError(message.id,-32602,"Invalid task submission key");
          // Preserve the existing MCP tool visibility/authority boundary
          // before a task adapter can intercept the call. Task creation is
          // NEVER a back door into private/mutating or unknown capabilities.
          const transientVisualRequested=name==='cogentia_john_run'&&
            (args.request?.input?.arguments?.action==='image'||args.read_arguments?.action==='image');
          if(transientVisualRequested&&message.params?.task!==undefined)
            return jsonRpcError(message.id,-32602,'Transient visual read cannot be a durable task');
          const taskableTool=!transientVisualRequested&&name!=="cogentia_work_observe"&&name!=="cogentia_identity"&&name!=="operium_calendar_schedule" &&(activeTools.some(tool=>tool.name===name) ||
            (extras.mcpProgramSurface?.tools?.some(tool=>tool.name===name) &&
              (name!== "multimcp_program_execute" ||
                extras.mcpProgramSurface.verifiedTaskCaller(auth)===true)))&&
            (!MUTATE_TOOLS.has(name)||auth.allowMutate===true)&&
            (!PRIVATE_READ_TOOLS.has(name)||view==="full"||auth.auth==="jhn")&&
            (name!=="cogentia_memory_capture"||auth?.lockers?.private?.read===true);
          if(taskableTool&&resolved.era==="modern"&&
             isMcpTasksAdapterReady(taskAdapter)&&
             clientSupportsMcpTasks(resolved.meta,{protocolEra:resolved.era})){
            // The backing adapter must durably materialize and authorize the
            // work. Never reissue a tool call if the creation outcome is lost.
            let handled;
            try{
              if(submissionKey!==undefined&&taskAdapter.supportsStableSubmission!==true)
                return jsonRpcError(message.id,-32602,"Stable task submission unsupported");
              const context={name,args,auth,correlation,submissionKey};
              handled=await taskAdapter.shouldCreate(context);
              if(handled){
                const created=await taskAdapter.create(context);
                if(!validateMcpTaskId(created?.taskId))
                  throw Error('missing_durable_task_id');
                // A CreateTaskResult MUST NOT be returned before tasks/get
                // can resolve the handle with the same caller authority.
                const observed=await taskAdapter.get({taskId:created.taskId,auth,correlation});
                const taskResult=formatMcpTask(observed,{
                  operation:'create',expectedId:created.taskId});
                return jsonRpcResult(message.id,
                  attachModernMeta(taskResult,resolved.protocolVersion));
              }
            }catch(error){
              if(error?.message==="task_submission_conflict")
                return jsonRpcError(message.id,-32602,"Task submission key conflicts with existing work");
              return jsonRpcError(message.id,-32603,
                "Task creation outcome uncertain: reconciliation required");
            }
          }
          // An explicit durable submission must never fall back to a synchronous act.
          if(submissionKey!==undefined)return jsonRpcError(message.id,-32602,"Stable task submission unsupported or not authorized");
          const programSurface = extras.mcpProgramSurface;
          if (programSurface?.tools?.some(tool => tool.name === name)) {
            // Execution is never silently downgraded to a synchronous tool
            // when its durable COP Tasks adapter or caller authority is absent.
            if (name === "multimcp_program_execute")
              return jsonRpcError(message.id,-32603,
                "MultiMCP execution requires a verified COP Task");
            const data = await programSurface.call({name,args,auth,correlation});
            let result = mcpToolResult(wrapToolResult(name, data, ctx));
            if(resolved.era==="modern")
              result=attachModernMeta(result,resolved.protocolVersion);
            return jsonRpcResult(message.id,result);
          }
          const data = await callTool(name, args, { correlation, auth,
            catalogueAuth: ["cogentia_cli_catalog", "cogentia_symmetry_audit"].includes(name)
              ? callerAuthFor({...message, method: "tools/list"}, transport) : undefined,
            oauthIdentityToken: transport.oauthIdentityToken, oauthIdentityAdmission: transport.oauthIdentityAdmission });
          const envelope = wrapToolResult(name, data, ctx);
          if (auth.auth === "jhn") {
            envelope.actor = auth.actor;
            envelope.mandate_hint = "resolve_under_mandate";
            envelope.auth = "jhn";
          }
          let result = mcpToolResult(envelope);
          const transientImage=takeTransientImage(data);
          if(transientImage&&envelope.ok)result.content.push(transientImage);
          if (resolved.era === "modern") {
            result = attachModernMeta(result, resolved.protocolVersion);
            if (correlation.traceparent) {
              result._meta = {
                ...result._meta,
                traceparent: correlation.traceparent,
                ...(correlation.tracestate ? { tracestate: correlation.tracestate } : {}),
              };
            }
          }
          return jsonRpcResult(message.id, result);
        } catch (toolError) {
          const envelope = wrapToolError(name, toolError, ctx);
          let result = {
            content: [{ type: "text", text: JSON.stringify(envelope, null, 2) }],
            isError: true,
            structuredContent: envelope,
          };
          if (resolved.era === "modern") {
            result = attachModernMeta(result, resolved.protocolVersion);
            // FBF 2026-11-23: an unsuccessful tool invocation still belongs
            // to the same trace; never erase correlation at the error boundary.
            if (correlation.traceparent) {
              result._meta = {
                ...result._meta,
                traceparent: correlation.traceparent,
                ...(correlation.tracestate ? { tracestate: correlation.tracestate } : {}),
              };
            }
          }
          return jsonRpcResult(message.id, result);
        }
      }
      return jsonRpcError(message.id, -32601, "Method not found");
    } catch (error) {
      const result = {
        content: [{ type: "text", text: error.message }],
        isError: true,
      };
      // FBF: even unexpected tool exceptions require the modern resultType.
      return jsonRpcResult(message.id, resolved.era === "modern"
        ? attachModernMeta(result, resolved.protocolVersion) : result);
    }
  }

  async function callTool(name, args = {}, callOpts = {}) {
    const auth = callOpts.auth || (() => {
      const base = {
        allowMutate: staticAllowMutate,
        auth: view === "full" ? "admin" : "none",
        reason: view === "full" ? "admin_full_view" : "none",
      };
      return { ...base, lockers: deriveLockers(base) };
    })();
    if (name === "cogentia_memory_capture" && auth?.lockers?.private?.read !== true) {
      // Reject before inspecting text or validating arguments, even on a
      // full-view HTTP server whose legacy private-read gate is static.
      throw Object.assign(new Error("tier_forbidden: memory.capture requires private.read"), { error_class: "tier_forbidden" });
    }
    if(name==="cogentia_work_observe"&&!workReaderAllowed(auth))
      throw Object.assign(Error("tier_forbidden: work.observe requires authenticated JHN root private read"),{error_class:"tier_forbidden"});
    const oauthResultCaller = name === "cogentia_continuation_result_submit" &&
      oauthResultConfigured && readAdmittedMcpOAuthContext(callOpts.oauthIdentityAdmission,callOpts.oauthIdentityToken);
    if (MUTATE_TOOLS.has(name) && !oauthResultCaller) requireMutate(name, auth);
    if (PRIVATE_READ_TOOLS.has(name)) requirePrivateRead(name, auth);
    if (registryTools.some(t => t.name === name)) {
      if (privateRegistryTool(name) && auth?.lockers?.private?.read !== true)
        throw Object.assign(Error("tier_forbidden: interaction registry requires private.read"), {error_class:"tier_forbidden"});
      if (typeof extras.callRegistryTool !== "function") throw Error("registry_runtime_not_enabled");
      return extras.callRegistryTool(name,args);
    }
    const registeredApp = callRegisteredMcpAppTool(name,args,{env});
    if(registeredApp)return registeredApp;
    if (!activeTools.some((t) => t.name === name)) {
      throw new Error(`Unknown tool: ${name}`);
    }
    switch (name) {
      case "cogentia_memory_capture":
        return captureMemoryForSurface(args, auth);
      case "cogentia_work_observe": {
        const {notebook,source_ref,identity_ref="agent:jhn",limit=30}=args;
        const sourceMode=source_ref!==undefined;
        if(Object.keys(args).some(k=>!["notebook","source_ref","identity_ref","limit"].includes(k))||
           (sourceMode?(notebook!==undefined||typeof source_ref!=="string"||!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9][0-9]*$/.test(source_ref)):
             !["orders","work","results","judgment"].includes(notebook))||!["principal:jhn","agent:jhn"].includes(identity_ref)||
           !Number.isSafeInteger(limit)||limit<1||limit>100)
          throw Object.assign(Error("invalid_work_notebook_scope"),{error_class:"invalid_input"});
        return observeWork({workPath:env.COGENTIA_JHN_WORK_COMMISSION_STORE,
          rootPath:env.COGENTIA_JHN_CANONICAL_STORE_PATH,continuationsPath:judgmentStorePath(env),principal_ref:auth.principal_ref,
          identity_ref,notebook,source_ref,limit},auth);
      }
      case "cogentia_mcp_apps_demo":
        return { ok: true, kind: "cogentia.mcp_apps_demo.v1", label: "FractaTest MCP Apps", mode: "read_only", message: "Démonstrateur interactif sans effet externe." };
      case "cogentia_cop_consent_review": {
        const {copReviewPacket}=await import('./cop-consent-packet.js');
        return copReviewPacket(args.proposal,{source:args.source_ref||'mcp-chat:unverified',source_verified:false});
      }
      case "cogentia_cop_approval_preview":
        return {ok:true,kind:"cogentia.cop_approval_preview.v1",mode:"read_only",source:"illustrative",authorizes:false,grants_authority:false,execution:false,message:"Revue locale uniquement ; aucune autorisation COP n'est émise."};
      case "cogentia_risk_assess":
        return assessProportionateRisk(args);
      case "cogentia_calculette_bootstrap": {
        const { createCalculetteBootstrap } = await import("./calculette-bootstrap.js");
        return createCalculetteBootstrap({ advertisedTools: tools.map(item => item.name), surface: "mcp" });
      }
      case "cogentia_exploration_dependencies": {
        const { createDependencyExplorationCapability } = await import("./agent-jhn-whatsapp/dependency-step-capability.js");
        const path = await import("node:path");
        const root = path.resolve(String(env.COGENTIA_CORPUS_ROOT || path.join(process.cwd(), "..")));
        return createDependencyExplorationCapability({ root }).execute(args);
      }
      case "cogentia_identity":
        return resolveMcpOAuthRequestContext({env,token:callOpts.oauthIdentityToken,
          admission:callOpts.oauthIdentityAdmission}) ||
          { authenticated: false, principal_ref: null, mandate_ref: null, grants_authority: false };
      case "cogentia_agent_start":
        return daemonGet("/api/agent/start", {});
      case "cogentia_skill_list":
        // Package-local skills (COGENTIA_REPO_ROOT or repo containing this package).
        return listAgentSkills({ env, repoRoot: resolveRepoRoot(env) });
      case "cogentia_skill_get": {
        requireString(args.id, "id");
        const skill = getAgentSkill(args.id, {
          env,
          repoRoot: resolveRepoRoot(env),
          includeBody: args.meta_only !== true,
        });
        if (!skill.ok) {
          const err = new Error(skill.error || "skill_not_found");
          err.error_class = skill.error || "skill_not_found";
          throw err;
        }
        return skill;
      }
      case "cogentia_skill_export": {
        requireString(args.id, "id");
        const pkg = exportSkillAsMethodPackage(args.id, {
          env,
          repoRoot: resolveRepoRoot(env),
        });
        if (!pkg.ok) {
          const err = new Error(pkg.error || "skill_not_found");
          err.error_class = pkg.error || "skill_not_found";
          throw err;
        }
        return pkg;
      }
      case "cogentia_continuation_schema":
        return daemonGet("/api/cli/continuation/schema", {});
      case "cogentia_docs_inspect":
        requireString(args.ref, "ref");
        return daemonGet("/api/cli/docs/inspect", { ref: args.ref });
      case "cogentia_docs_gaps":
        return daemonGet("/api/cli/docs/gaps", {
          repo: typeof args.repo === "string" ? args.repo : "all",
          limit: boundedOptional(args.limit, 1, 500) || 100,
        });
            case "cogentia_scheduler_status":
        return daemonGet("/api/cli/scheduler/status", {});

      case "cogentia_scheduler_run":
        return daemonGet("/api/cli/scheduler/run", {
          mode: args.mode || "sleep",
          dryRun: args.dryRun ? "true" : "false",
        });
      case "cogentia_docs_check_mutation":
        return daemonGet("/api/cli/docs/check-mutation", {
          target: typeof args.target === "string" ? args.target : "all",
          override: args.override === true ? "1" : undefined,
          strict: args.strict === true ? "1" : undefined,
        });
      case "cogentia_corpus_privacy":
        return daemonGet("/api/cli/corpus/privacy", {});
      case "cogentia_config_hygiene_audit":
        return daemonGet("/api/cli/config/hygiene-audit", {
          instance: enumOptional(args.instance, ["jhn"], "instance") || "jhn",
        }, { privateRead: auth?.auth === "jhn" });
      case "cogentia_vault_list":
        return daemonGet("/api/cli/config/vault-catalog",{
          instance:enumOptional(args.instance,["jhn"],"instance") || "jhn",
          prefix:typeof args.prefix === "string" ? args.prefix : undefined,
          limit:boundedOptional(args.limit,1,200) || 100,
        },{privateRead:auth?.auth === "jhn"});
      case "cogentia_vault_describe":
        requireString(args.key,"key");
        return daemonGet("/api/cli/config/vault-catalog",{
          instance:enumOptional(args.instance,["jhn"],"instance") || "jhn",
          key:args.key,limit:1,
        },{privateRead:auth?.auth === "jhn"});
      case "cogentia_consolidate":
        return daemonGet("/api/cli/corpus/consolidate", {
          full: args.full === true ? "1" : undefined,
        });
      case "cogentia_embeddings_status":
        return daemonGet("/api/cli/embeddings/status", {});
      case "cogentia_mandate_attenuation_check": {
        if (!args.parent || typeof args.parent !== "object") {
          throw new Error("parent must be an object");
        }
        if (!args.child || typeof args.child !== "object") {
          throw new Error("child must be an object");
        }
        return compareMandateAttenuation(args.parent, args.child);
      }
      case "cogentia_views_snapshot":
        return daemonGet("/api/views/snapshot", {
          limit: boundedOptional(args.limit, 1, 40),
          include_remote: args.include_remote === true ? "1" : undefined,
          no_store_probe: args.no_store_probe === true ? "1" : undefined,
        });
      case "cogentia_search":
        return searchCorpus(args);
      case "cogentia_semantic_search": {
        // A public corpus view is not consent to disclose a query. Preserve
        // the exact authenticated caller, never construct service authority.
        if(!isResolvedCallerAuth(auth)||auth.auth!=="jhn"||auth.actor!=="agent:jhn"||
           auth.principal_ref!=="principal:jhn"||auth.allowMutate!==true)
          return {ok:false,error:"semantic_search_authority_required"};
        if(typeof extras.resolveAdmittedRecipe!=="function"||typeof extras.missionAuthorityResolver!=="function")
          return {ok:false,error:"semantic_search_runtime_unavailable"};
        const {query,disclosure,repo="all",limit=10}=args;
        if(Object.keys(args).some(k=>!["query","disclosure","repo","limit"].includes(k))||
           typeof query!=="string"||!query.trim()||query.length>2000||disclosure!=="public"||
           typeof repo!=="string"||!/^(?:all|[a-zA-Z0-9._-]{1,100})$/.test(repo)||
           !Number.isSafeInteger(limit)||limit<1||limit>20)
          return {ok:false,error:"invalid_public_semantic_search"};
        const result=await callHostCapability("host.process.run",{
          command:"cogentia-internal public-embedding-search-v1 "+JSON.stringify({query,disclosure,repo,limit}),
          execution_mode:"normal",target:"node:fracta2",provider:"unix-process",timeout_ms:45000,
        },auth);
        if(result?.ok!==true||result.upstream_tool!=="cloudflare.public-embedding"||
           result.trace?.verification?.accounting_complete!==true)
          return {ok:false,error:"semantic_search_not_verified",trace:result?.trace??null};
        let body;try{body=JSON.parse(result.stdout)}catch{return {ok:false,error:"semantic_search_invalid_receipt"}}
        if(body?.ok!==true||!Array.isArray(body.results))
          return {ok:false,error:body?.code||"semantic_search_failed",trace:result.trace};
        return {...body,mode:"semantic",view:"public",count:body.results.length,trace:result.trace};
      }

      case "cogentia_context_pack":
        requireString(args.query, "query");
        return daemonGet("/api/context/pack", {
          q: args.query,
          repo: args.repo,
          budget: boundedOptional(args.budget, 256, 50000),
          limit: boundedOptional(args.limit, 1, 50),
          format: enumOptional(args.format, ["json", "markdown"], "format"),
          mode: enumOptional(args.mode, ["keyword", "hybrid", "semantic"], "mode"),
        });
      case "cogentia_context_pack_batch":
        if (!Array.isArray(args.queries) || !args.queries.length) throw new Error("queries must be a non-empty array");
        return daemonPost("/api/context/pack-batch", {
          queries: args.queries,
          repo: args.repo,
          budget: boundedOptional(args.budget, 256, 50000),
          limit: boundedOptional(args.limit, 1, 50),
          mode: enumOptional(args.mode, ["keyword", "hybrid", "semantic"], "mode") || "hybrid",
        });
      case "cogentia_get_lines":
        requireString(args.ref, "ref");
        return daemonReadLines({
          ref: args.ref,
          start: boundedRequired(args.start, 1, Number.MAX_SAFE_INTEGER, "start"),
          end: boundedRequired(args.end, 1, Number.MAX_SAFE_INTEGER, "end"),
          revision: args.revision,
        });
      case "cogentia_explain":
        requireString(args.result_id, "result_id");
        return daemonGet("/api/context/explain", { result_id: args.result_id });
      case "cogentia_health":
        return daemonGet("/api/context/health", { quick: "1" });
      case "cogentia_code_search":
        requireString(args.query, "query");
        return daemonGet("/api/cli/code/search", {
          q: args.query,
          repo: args.repo || "cogentia",
          limit: boundedOptional(args.limit, 1, 50) || 20,
          strategy: enumOptional(args.strategy, ["local", "remote_first"], "strategy") || "local",
        });
      case "cogentia_issue_graph":
        return daemonGet("/api/issues/graph", {
          repo: args.repo || "all",
          state: enumOptional(args.state, ["open", "closed", "all"], "state") || "open",
          limit: boundedOptional(args.limit, 1, 100) || 25,
        });
      case "cogentia_guide_resolve":
        requireString(args.query, "query");
        return daemonGet("/api/context/guide-resolve", { q: args.query });
      case "cogentia_locate":
        requireString(args.subject, "subject");
        return daemonGet("/api/context/locate", { subject: args.subject, intent: args.intent });
      case "cogentia_orient":
        requireString(args.query, "query");
        return daemonGet("/api/context/orient", {
          q: args.query,
          max_seeds: args.max_seeds,
          max_hops: args.max_hops,
          max_nodes: args.max_nodes,
        });
      case "cogentia_orient_benchmark":
        return daemonGet("/api/ops/orient-benchmark", {});
      case "cogentia_concepts_list":
        return daemonGet("/api/cli/concepts/list", { repo: args.repo || "all" });
      case "cogentia_concepts_check":
        return daemonGet("/api/cli/concepts/check", { repo: args.repo || "all" });
      case "cogentia_concepts_graph":
        return daemonGet("/api/cli/concepts/graph", { repo: args.repo || "all" });
      case "cogentia_concepts_status":
        return daemonGet("/api/cli/concepts/status", { repo: args.repo || "all" });
      case "cogentia_concepts_ref":
        requireString(args.name, "name");
        return daemonGet("/api/cli/concepts/ref", { name: args.name, repo: args.repo || "all" });
      case "cogentia_concepts_init":
        requireString(args.repo, "repo");
        return daemonPost("/api/ops/concepts/init", { repo: args.repo }, { auth: callOpts.auth });
      case "cogentia_emit_static":
        return daemonGet("/api/ops/emit-static", {});
      case "cogentia_publish_registry":
        return daemonGet("/api/ops/publish-registry", {});
      case "cogentia_nav_benchmark":
        return daemonGet("/api/ops/nav-benchmark", {});
      case "cogentia_git_verify":
        return daemonGet("/api/cli/git/verify", {});
      case "cogentia_continuation_list":
        return daemonGet("/api/cli/continuation/list", {
          status:
            enumOptional(
              args.status,
              ["alive", "hibernating", "closed", "active", "resolved", "cancelled", "dormant", "all"],
              "status"
            ) || "alive",
          kind: typeof args.kind === "string" ? args.kind : undefined,
        });
      case "cogentia_issues_list":
        return daemonGet("/api/issues/list", {
          repo: args.repo || "all",
          state: enumOptional(args.state, ["open", "closed", "all"], "state") || "open",
        });
      case "cogentia_continuation_inspect":
        requireString(args.id, "id");
        if (args.accept_assignment === true || args.id.startsWith("offer:")) {
          // No fallback to generic inspection or legacy mutation authority.
          // Only the exact OAuth-assigned offer may be accepted.
          if (args.accept_assignment !== true || !oauthResultConfigured ||
              typeof extras.mcpOAuthCpsOfferPickup !== "function" ||
              !readAdmittedMcpOAuthContext(callOpts.oauthIdentityAdmission,callOpts.oauthIdentityToken))
            return {ok:false,error:"oauth_offer_unavailable"};
          return extras.mcpOAuthCpsOfferPickup({offer_ref:args.id,
            token:callOpts.oauthIdentityToken,admission:callOpts.oauthIdentityAdmission,env});
        }
        return daemonGet("/api/cli/continuation/inspect", { id: args.id });
      case "cogentia_continuation_result_submit": {
        // This endpoint is intentionally stricter than legacy mutate tools:
        // synthetic admin/full-view status is not a caller attestation.
        if (!oauthResultCaller && (!isResolvedCallerAuth(callOpts.auth) || !callOpts.auth.allowMutate))
          return { ok: false, reason: "authenticated_result_caller_required" };
        // Native OAuth does not enter the legacy JHN mutate path. Both hosts
        // use the same COP receipt commit port and independently admit work.
        const provider = oauthResultCaller ? extras.mcpOAuthContinuationResultHost
          : extras.mcpContinuationResultHost;
        if (typeof provider !== "function") {
          return { ok: false, reason: "governed_result_ingress_not_configured" };
        }
        const host = await provider(oauthResultCaller
          ? { token:callOpts.oauthIdentityToken, admission:callOpts.oauthIdentityAdmission, env }
          : { auth:callOpts.auth, env });
        if (!host || typeof host.admit !== "function" || !host.store)
          return { ok: false, reason: "governed_result_ingress_not_configured" };
        const { commitMcpContinuationResult } = await import(
          "../../../inseme/packages/cop-core/src/mcp-continuation-result-commit.js"
        );
        const receipt = await commitMcpContinuationResult(args, host);
        if (!receipt.ok || typeof host.afterReceipt !== "function") return receipt;
        try {
          const progress = await host.afterReceipt(args);
          return progress ? { ...receipt, continuation_status: progress.status,
            autonomous_handler: progress.autonomous_handler === true } : receipt;
        } catch {
          // The durable receipt is valid even when its asynchronous cognitive
          // processing needs retry. A duplicate submission retries recovery.
          return { ...receipt, continuation_status: "processing_pending" };
        }
      }
      case "cogentia_continuation_resolve":
        requireString(args.id, "id");
        requireString(args.decision, "decision");
        if(args.revision!==undefined){
          if(!isResolvedCallerAuth(auth)||!workReaderAllowed(auth)||auth.allowMutate!==true||
             auth.reason!=="jhn_attested")
            throw Object.assign(Error("authenticated_jhn_answer_required"),{error_class:"tier_forbidden"});
          return respondJudgment({registryRoot:judgmentRegistryRoot(env),continuationsPath:judgmentStorePath(env),
            principal_ref:auth.principal_ref,identity_ref:auth.actor,
            response:{continuation_id:args.id,revision:args.revision,decision:args.decision,reason:args.reason}},
            {...auth,judgment_identity_ref:auth.actor});
        }

        return daemonPost("/api/ops/continuations/resolve", {
          id: args.id,
          decision: args.decision,
          reason: args.reason || "",
          correlation: callOpts.correlation || undefined,
          actor: callOpts.auth?.actor || undefined,
          mandate_ref: callOpts.auth?.mandate_ref || undefined,
          auth: callOpts.auth?.auth || undefined,
        });
      case "cogentia_continuation_emit":
        requireString(args.question, "question");
        return daemonPost("/api/ops/continuations/emit", {
          question: args.question,
          subject: args.subject || "general",
          kind: args.kind || "decision",
          correlation: callOpts.correlation || undefined,
          actor: callOpts.auth?.actor || undefined,
          mandate_ref: callOpts.auth?.mandate_ref || undefined,
          auth: callOpts.auth?.auth || undefined,
        });
      case "cogentia_issues_sync":
        return daemonPost("/api/ops/issues/sync", {
          repo: args.repo || "all",
          state: enumOptional(args.state, ["open", "closed", "all"], "state") || "open",
          actor: callOpts.auth?.actor || undefined,
          auth: callOpts.auth?.auth || undefined,
        });
      case "cogentia_consolidate_weekly":
        // The real five-phase runner is CLI-only for now. Never silently
        // substitute emit-static, which has different observable effects.
        throw Object.assign(new Error("weekly_consolidation_mcp_not_implemented: run the governed CLI workflow or connect a real scheduled job"), { error_class: "not_implemented" });
      case "cogentia_john_packet_pending":
      case "cogentia_john_mandate_pending": {
        if (!isResolvedCallerAuth(callOpts.auth) || callOpts.auth.auth!=="jhn" ||
            callOpts.auth.principal_ref!=="principal:jhn")
          return {ok:false,reason:"jhn_actor_required"};
        const journal=(extras.packetTurnContinuity??extras.mandateTurnContinuity);
        if (!journal || typeof journal.pending!=="function")
          return {ok:false,reason:"canonical_journal_unavailable"};
        return journal.pending({goal_ref:args.goal_ref||null,limit:args.limit||25});
      }
      case "cogentia_john_run": {
        let req = args.request;
        const boundedConvenience = args.bounded_arguments !== undefined;
        if(boundedConvenience){
          // This is solely a request projection for the two existing canonical
          // bounded adapters. It is not an issuer or a generic effects route.
          const allowedFields = new Set(["prompt","capability","request_id","bounded_arguments",
            "exposure","max_steps","max_tool_calls","max_elapsed_ms"]);
          if(Object.keys(args).some(k=>!allowedFields.has(k)&&args[k]!==undefined)||
             !["browser.form.fill","browser.hosted.interact"].includes(args.capability)||
             !/^[-\w:.]{1,120}$/.test(args.request_id||"")||
             typeof args.prompt!=="string"||!args.prompt.trim()||
             !args.bounded_arguments||typeof args.bounded_arguments!=="object"||Array.isArray(args.bounded_arguments)||
             (args.exposure!==undefined&&args.exposure!=="bounded")||
             (args.max_steps!==undefined&&(!Number.isInteger(args.max_steps)||args.max_steps<1||args.max_steps>8))||
             (args.max_tool_calls!==undefined&&args.max_tool_calls!==1)||
             (args.max_elapsed_ms!==undefined&&(!Number.isInteger(args.max_elapsed_ms)||args.max_elapsed_ms<100||args.max_elapsed_ms>60000)))
            return {ok:false,status:"failed",executed:false,failure:{code:"canonical_bounded_convenience_invalid"},accounting:null};
          if(!isResolvedCallerAuth(callOpts.auth)||callOpts.auth.auth!=="jhn"||callOpts.auth.allowMutate!==true)
            return {ok:false,status:"failed",executed:false,failure:{code:"authenticated_jhn_caller_required"},accounting:null};
          req = {version:"john.request.v1",request_id:args.request_id,
            principal:{id:callOpts.auth.principal_ref},
            mandate:{id:callOpts.auth.mandate_ref,version:"1"},budget:{id:"budget:mcp"},
            execution_budget:{max_steps:args.max_steps??4,max_tool_calls:1,max_subagents:0,
              max_elapsed_ms:args.max_elapsed_ms??15000,max_internal_effects:1,max_external_effects:0},
            exposure:"bounded",capability:args.capability,
            input:{prompt:args.prompt.trim(),arguments:args.bounded_arguments},
            handler:{id:"capability.once.bounded",kind:"capability_once_bounded",allowed_capabilities:[args.capability]}};
        }
        if(args.read_arguments!==undefined && req && typeof req==='object')
          throw new Error('john_read_arguments_conflict_with_raw_request');
        if (!req || typeof req !== "object") {
          const reqPrompt = String(args.prompt || args.input?.prompt || "").trim();
          if (!reqPrompt) {
            throw new Error("prompt is required for cogentia_john_run");
          }
          // Production never silently responds with a mock.  A caller must
          // supply an explicit handler or name the actual capability to run.
          if (!args.handler && (!args.capability || args.capability === "john.converse")) {
            throw new Error("cogentia_john_run requires an explicit handler or executable capability; mock is test-only");
          }
          req = {
            version: "john.request.v1",
            request_id: args.request_id || `mcp-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
            principal: { id: args.principal_id || callOpts.auth?.actor || "principal:mcp-caller" },
            mandate: {
              id: args.mandate_id || (callOpts.auth?.mandate_ref || "mandate:mcp-caller"),
              version: args.mandate_version || "1",
            },
            budget: { id: args.budget_id || "budget:mcp" },
            execution_budget: {
              max_steps: boundedOptional(args.max_steps, 1, 1000) || 4,
              max_tool_calls: boundedOptional(args.max_tool_calls, 0, 100) ?? (["browser.navigation.instances", "browser.hosted.inspect"].includes(args.capability) ? 1 : 2),
              max_subagents: 0,
              max_elapsed_ms: boundedOptional(args.max_elapsed_ms, 100, 60000) || 15000,
              max_external_effects: 0,
            },
            exposure: args.exposure || (auth.allowMutate ? "bounded" : "read_only"),
            capability: args.capability || "john.converse",
            input: { prompt: reqPrompt,
              ...(args.read_arguments!==undefined ? {arguments:normalizeJohnReadArguments(args.capability,args.read_arguments)} : {}) },
            handler: args.handler || { id: "capability.once", kind: "capability_once", allowed_capabilities: [args.capability] },
            ithaca: args.ithaca || undefined,
          };
        }
        const { runJohnRequest } = await import("./john-run.js");
        const workspaceRoot = String(env.COGENTIA_JHN_WORKSPACE_WRITE_ROOT || "").trim();
        const workspaceBranch = String(env.COGENTIA_JHN_WORKSPACE_WRITE_BRANCH || "").trim();
        const writeEnabled = /^(1|true|yes)$/i.test(String(env.COGENTIA_JHN_WORKSPACE_WRITE_ENABLED || ""));
        const configuredMandate = String(env.COGENTIA_JHN_WORKSPACE_WRITE_MANDATE || "").trim();
        const configuredBudget = String(env.COGENTIA_JHN_WORKSPACE_WRITE_BUDGET_ID || "").trim();
        const workspaceConfigured = Boolean(workspaceRoot && workspaceBranch);
        const serverModelReady = req.handler?.kind === "model"
          && Boolean(env.OPENAI_API_KEY || process.env.OPENAI_API_KEY);
        if (req.handler?.options && Object.prototype.hasOwnProperty.call(req.handler.options, "api_key")) {
          const { api_key: _discardedApiKey, ...safeOptions } = req.handler.options;
          req.handler.options = safeOptions;
        }
        const jhnCaller = isResolvedCallerAuth(callOpts.auth) && callOpts.auth.auth === "jhn";
        // Bind the COP *labels* used for audit to authenticated transport,
        // not caller-supplied principal_id/mandate_id. This does not issue
        // a MandateDeclaration or budget; canonical admission is separate.
        if (jhnCaller) {
          const binding = bindJohnTransportClaims(req, callOpts.auth);
          if (!binding.bound) throw new Error(binding.error || "john_transport_identity_unavailable");
          req = binding.request;
        }
        // Shared completion boundary for ALL John execution modes, including
        // the canonical signed read/form paths which return early below.
        const journalTurn = events => jhnCaller && (extras.packetTurnContinuity??extras.mandateTurnContinuity)
          ? (extras.packetTurnContinuity??extras.mandateTurnContinuity).record({
              request:req,events,actor:callOpts.auth.actor,
              principal_ref:callOpts.auth.principal_ref,
            }) : null;
        const advanceTurn = async (events,continuity) => {
          const nextRequest=req.input?.continuity?.next_request;
          if (!nextRequest || !jhnCaller || !continuity?.ok ||
              !events.some(e=>e.type==="john.run.completed")) return null;
          const depth=callOpts.continuityDepth || 0;
          const admitted=admissibleJohnContinuationReadHop(req,nextRequest,depth);
          if (!admitted.ok) return {ok:false,reason:admitted.reason};
          try {
            // Same canonical John gates, transport identity and budget ledger.
            const result=await callTool("cogentia_john_run",
              {request:nextRequest},{...callOpts,continuityDepth:depth+1});
            return {
              ok:result?.ok===true,request_id:result?.request_id||null,
              capability:nextRequest.capability,
              turn_status:result?.status||null,
              packet_status:result?.packet_status??result?.mandate_status??"not_evaluated",
              receipt_ref:(result?.packet_continuity??result?.mandate_continuity)?.receipt_ref||null,
              canonical_accounting:result?.canonical_accounting||null,
              failure:result?.failure?.code||null,
            };
          } catch (error) {
            return {ok:false,reason:"governed_next_read_failed",
              failure_code:error?.error_class||error?.code||null};
          }
        };
        const trustedJhn = jhnCaller && callOpts.auth.allowMutate === true;
        const browserEnabled = !/^(0|false|no)$/i.test(String(env.COGENTIA_JHN_HOSTED_BROWSER_ENABLED || "1"));
        const visualReadRequested=req.capability==='browser.hosted.inspect'&&req.input?.arguments?.action==='image';
        let transientImage;
        if(visualReadRequested){
          if(!jhnCaller||!browserEnabled||env.COGENTIA_JHN_CANONICAL_READ_ENABLED!=='1'||
             req.exposure!=='read_only'||req.handler?.kind!=='capability_once'||req.input?.continuity)
            return {ok:false,status:'failed',failure:{code:'canonical_visual_read_required'}};
          req.input.arguments=normalizeJohnReadArguments(req.capability,req.input.arguments);
        }
        const allBrowserCapabilities = jhnCaller && browserEnabled
          ? createHostedBrowserCapabilities({
            gateway: env.COGENTIA_HOSTED_BROWSER_GATEWAY,
            health: env.COGENTIA_HOSTED_BROWSER_HEALTH,
            ...(visualReadRequested?{onImage:image=>{transientImage=image}}:{}),
          }) : [];
        // No legacy bypass: form entry is available ONLY through the
        // separately signed canonical effect gate below.
        const formCapability=allBrowserCapabilities.find(c=>c.name==="browser.form.fill");
        const uploadCapability=allBrowserCapabilities.find(c=>c.name==="browser.form.upload");
        // No legacy generic effect path may dispatch browser.form.upload.
        // Its one-shot external operation requires separate canonical COP
        // mandate+budget+issuer checks BEFORE transport execution.
        const browserCapabilities=allBrowserCapabilities.filter(c=>
          c.name!=="browser.form.fill"&&c.name!=="browser.form.upload");
        const canonicalUploadRequested=req.capability==="browser.form.upload";
        const browserCapabilityNames = new Set(browserCapabilities.map((item) => item.name));
        const writeAuthorized = writeEnabled && workspaceConfigured && trustedJhn
          && configuredMandate && callOpts.auth.mandate_ref === configuredMandate
          && configuredBudget && serverModelReady;
        const workspaceCapabilities = workspaceConfigured && trustedJhn
          ? createAgentJhnWorkspaceCapabilities({
            root: workspaceRoot,
            branch: workspaceBranch,
            authContext: callOpts.auth,
            budget_reservation_id: configuredBudget || undefined,
            account_id: env.COGENTIA_JHN_WORKSPACE_WRITE_ACCOUNT_ID || null,
            treatment_id: env.COGENTIA_JHN_WORKSPACE_WRITE_TREATMENT_ID || null,
          }).filter((capability) => capability.name === "workspace.read" || writeAuthorized)
          : [];
        const scopedWorkspaceCapabilities = workspaceCapabilities
          .filter((capability) => capability.name === "workspace.read" || writeAuthorized);
        // #342: project the existing public Context Search into John's
        // governed registry. Do not infer private disclosure from a John request.
        const corpusCapabilities = view === "public" ? [{
          name: "corpus.search",
          kind: "tool",
          risk: "read_only",
          resultVisibility: "reasoner",
          costUnits: 1,
          description: "Search the public corpus and return citable Context Search results.",
          inputSchema: {
            type: "object",
            properties: {
              query: { type: "string" },
              repo: { type: "string" },
              limit: { type: "integer", minimum: 1, maximum: 50 },
              mode: { type: "string", enum: ["keyword", "hybrid", "semantic"] },
            },
            additionalProperties: false,
          },
          async execute(input = {}, context = {}) {
            const query = input.query ?? context.turnInput?.text;
            const result = await searchCorpus({
              query, repo: input.repo, limit: input.limit ?? 8, mode: input.mode ?? "keyword",
            });
            if (result?.ok !== true || result.view !== "public" || !Array.isArray(result.results))
              throw Object.assign(new Error("Public corpus search failed"), { code: "public_corpus_search_failed" });
            return result;
          },
        }] : [];
        const corpusCapabilityNames = new Set(corpusCapabilities.map(c => c.name));
        const scopedCapabilities = [...scopedWorkspaceCapabilities, ...browserCapabilities, ...corpusCapabilities];
        const serverAllowedCapabilities = scopedCapabilities.map((capability) => capability.name);
        const requestedCapabilities = Array.isArray(req.handler.allowed_capabilities)
          ? req.handler.allowed_capabilities
          : serverAllowedCapabilities;
        if (writeAuthorized && !canonicalUploadRequested) {
          req.principal = { id: callOpts.auth.principal_ref };
          req.mandate = { ...req.mandate, id: configuredMandate };
          req.budget = { id: configuredBudget };
          req.exposure = "bounded";
          const configuredMaxEffects = Number(env.COGENTIA_JHN_WORKSPACE_WRITE_MAX_EFFECTS || 3);
          const requestedMaxEffects = req.execution_budget.max_internal_effects;
          req.execution_budget.max_internal_effects = Math.min(
            Number.isInteger(requestedMaxEffects) ? Math.max(0, Math.min(10, requestedMaxEffects)) : 3,
            Number.isInteger(configuredMaxEffects) ? Math.max(0, Math.min(10, configuredMaxEffects)) : 3,
          );
          req.handler.allowed_capabilities = requestedCapabilities
            .filter((name) => serverAllowedCapabilities.includes(name));
        } else if (workspaceConfigured && !canonicalUploadRequested) {
          req.handler.allowed_capabilities = requestedCapabilities
            .filter((name) => (name === "workspace.read" || browserCapabilityNames.has(name) || corpusCapabilityNames.has(name)) && serverAllowedCapabilities.includes(name));
        } else if (jhnCaller && req.capability !== "browser.chatgpt.turn"
          && !canonicalUploadRequested) {
          req.handler.allowed_capabilities = requestedCapabilities
            .filter((name) => browserCapabilityNames.has(name) || corpusCapabilityNames.has(name));
        }
        // A coordination lease is an internal recoverable effect.  Give it the
        // same bounded accounting path as browser interaction, without
        // granting this budget to anonymous or read-only callers.
        const browserCoordinationRequested = jhnCaller
          && browserCapabilityNames.has("browser.navigation.coordination")
          && Array.isArray(req.handler.allowed_capabilities)
          && req.handler.allowed_capabilities.includes("browser.navigation.coordination")
          && ["bounded", "consequential"].includes(req.exposure);
        const browserInteractRequested = jhnCaller
          && browserCapabilityNames.has("browser.hosted.interact")
          && Array.isArray(req.handler.allowed_capabilities)
          && req.handler.allowed_capabilities.includes("browser.hosted.interact")
          && ["bounded", "consequential"].includes(req.exposure);
        if ((browserInteractRequested || browserCoordinationRequested)
          && !Number.isInteger(req.execution_budget.max_internal_effects)) {
          req.execution_budget.max_internal_effects = 2;
        }
        const browserInternalLimit = browserInteractRequested || browserCoordinationRequested
          ? Math.min(Math.max(0, req.execution_budget.max_internal_effects || 0), 2)
          : 0;
        // Preserve only the exact requested form capability for the separate
        // canonical gate. It is NOT inserted into the legacy capability set.
        if(req.capability==="browser.form.fill" && requestedCapabilities.length===1
            && requestedCapabilities[0]==="browser.form.fill")
          req.handler.allowed_capabilities=["browser.form.fill"];
        // The exact upload must survive generic allowlist filtering only
        // for the dedicated, signed canonical authority branch below.
        if(canonicalUploadRequested && requestedCapabilities.length===1 &&
          requestedCapabilities[0]==="browser.form.upload")
          req.handler.allowed_capabilities=["browser.form.upload"];
        // Standing, consent-issued, ChatGPT-origin-only browser turn.
        // The generic John handler cannot run this effect without the
        // independent canonical scope, issuer, budget and outcome checks.
        if(req.capability==="browser.chatgpt.turn"){
          if(!jhnCaller)return {ok:false,status:"failed",failure:{code:"authenticated_jhn_caller_required"}};
          const path=String(env.COGENTIA_JHN_CANONICAL_STORE_PATH||"");
          const existing=openExistingJohnCopStore(path);
          if(!existing.ok)return {ok:false,status:"failed",failure:{code:existing.error}};
          existing.close();
          const canonicalStore=createSqliteCopEventStore(path);
          try{
            const capability=createChatgptTurnCapability({
              gateway:env.COGENTIA_HOSTED_BROWSER_GATEWAY||undefined,
            });
            const result=await executeJohnCanonicalChatgptTurn({
              store:canonicalStore,
              authorizedKeysPath:String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||""),
              auth:callOpts.auth,request:req,
              maxElapsedMs:callOpts.canonicalCpsActionTask===true?120000:30000,
              run:()=>runJohnRequest(req,{env,capabilities:[capability],
                allowedCapabilities:[capability.name],maxInternalEffects:1,
                requiredEvents:false,
                reasoner:{nextStep:async state=>{
                  const observed=state.observations.find(x=>
                    x.type==="capability_result"&&x.capability===capability.name);
                  if(observed)return observed.ok
                    ? {kind:"answer",answer:JSON.stringify(observed.value??{})}
                    : {kind:"stop",reason:"chatgpt_browser_action_failed"};
                  return {kind:"capability_call",capability:capability.name,
                    input:req.input.arguments};
                }},
              }),
            });
            if(!result.ok)return {ok:false,status:"failed",
              failure:{code:result.error,
                ...(result.failure_code?{cause:result.failure_code}:{})},
              executed:result.executed===true};
            const e=result.events,completed=e.find(x=>x.type==="john.run.completed");
            const settled=e.find(x=>x.type==="john.accounting.settled");
            const continuity=journalTurn(e);
            return {ok:continuity?.ok!==false,status:"completed",
              packet_status:continuity?.packet_status||"not_evaluated",
              packet_continuity:continuity,
              request_id:req.request_id,
              text:completed?.data?.result?.text||"",
              accounting:settled?.data||null,
              canonical_accounting:{mandate_ref:result.canonical_mandate_ref,
                settled_steps:result.settled_steps,receipt_ref:result.receipt_ref},
              events_count:e.length,events:e};
          }finally{canonicalStore.close()}
        }
        // #397: shared bounded execution path. Each registered adapter
        // supplies a real capability, argument contract and existing mandate
        // binding. The motor and MCP result projection are capability-neutral.
        const boundedAdapters=new Map();
        boundedAdapters.set("browser.form.fill",{
          required:true,enabled:env.COGENTIA_JHN_CANONICAL_FORM_ENABLED==="1"&&jhnCaller&&!!formCapability,
          unavailable:"canonical_form_not_enabled",
          execute:({store,authorizedKeysPath})=>executeJohnCanonicalForm({store,authorizedKeysPath,
            auth:callOpts.auth,request:req,
            run:admission=>runJohnRequest(req,{env,capabilities:[formCapability],...admission})})
        });
        const navigationContract=navigationOpenContract(
          allBrowserCapabilities.find(c=>c.name==="browser.hosted.interact"),
          allBrowserCapabilities.find(c=>c.name==="browser.hosted.inspect"));
        boundedAdapters.set("browser.hosted.interact",{
          enabled:trustedJhn&&!!navigationContract,unavailable:"canonical_bounded_executor_unavailable",
          execute:async({store,authorizedKeysPath})=>{
            const mandate_ref="mandate:jhn:john-root";
            const mandate=resolveMandate(store,mandate_ref);
            let verifyIssuer;
            try{
              const {createConfiguredStandingIssuerVerifier}=await import("./cogentia-mcp-standing-mission-runtime.js");
              verifyIssuer=createConfiguredStandingIssuerVerifier(authorizedKeysPath);
            }
            catch{return {ok:false,executed:false,error:"canonical_bounded_issuer_unavailable"}}
            return executeJohnNavigationPurpose({store,auth:callOpts.auth,request:req,
              mandate_ref,version_pin:mandate?.version,verifyIssuer,contract:navigationContract,
              run:(admission,capability)=>runJohnRequest(req,{env,capabilities:[capability],...admission,requiredEvents:false})});
          }
        });
        const boundedAdapter=boundedAdapters.get(req.capability);
        if(boundedConvenience&&!boundedAdapter)
          return {ok:false,status:"failed",executed:false,failure:{code:"canonical_bounded_executor_unavailable"},accounting:null};
        if(boundedAdapter&&(boundedAdapter.required||req.handler.kind==="capability_once_bounded")){
          if(!boundedAdapter.enabled)
            return {ok:false,status:"failed",failure:{code:boundedAdapter.unavailable},accounting:null};
          // Restore the exact single-capability projection for the dedicated
          // form route, which is deliberately absent from the legacy registry.
          if(boundedAdapter.required)req.handler.allowed_capabilities=[req.capability];
          else req.handler.allowed_capabilities=requestedCapabilities;
          const path=String(env.COGENTIA_JHN_CANONICAL_STORE_PATH||"");
          const existing=openExistingJohnCopStore(path);
          if(!existing.ok)return {ok:false,status:"failed",failure:{code:existing.error},accounting:null};
          existing.close();
          const canonicalStore=createSqliteCopEventStore(path);
          try{
            const result=await boundedAdapter.execute({store:canonicalStore,
              authorizedKeysPath:String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||"")});
            if(!result.ok)return {ok:false,status:"failed",executed:result.executed,
              failure:{code:result.error,...(result.diagnostic?{cause:result.diagnostic}:{})},accounting:null};
            const e=result.events,completed=e.find(x=>x.type==="john.run.completed");
            const settled=e.find(x=>x.type==="john.accounting.settled");
            const admitted=e.find(x=>x.type==="john.packet.admitted");
            const continuity=journalTurn(e);
            const continuityAdvance=await advanceTurn(e,continuity);
            return {ok:continuity?.ok!==false,
              status:continuity?.ok===false?"continuity_journal_failed":"completed",
              packet_status:continuity?.packet_status||"not_evaluated",
              packet_continuity:continuity,
              ...(continuityAdvance?{continuity_advance:continuityAdvance}:{}),
              request_id:req.request_id,
              packet_id:admitted?.data?.packet_id||null,
              text:completed?.data?.result?.text||"",
              yield:completed?.data?.result?.yield||null,
              accounting:settled?.data||null,
              canonical_accounting:{mandate_ref:result.canonical_mandate_ref,
                settled_steps:result.settled_steps,receipt_ref:result.receipt_ref,
                ...(result.canonical_authority_ref?{authority_ref:result.canonical_authority_ref}:{})},
              events_count:e.length,events:e};
          }finally{canonicalStore.close()}
        }
        // CPKT-2026-011: file selection may start transmission immediately.
        // This external action is NOT form.fill and cannot be dispatched
        // through the generic John reasoner, even with a caller-supplied
        // confirmed_capabilities entry. The signed root policy is evaluated
        // against the CURRENT mandate version on each attempted selection.
        if(canonicalUploadRequested){
          if(env.COGENTIA_JHN_CANONICAL_UPLOAD_ENABLED!=="1"||
            !jhnCaller||!trustedJhn||!uploadCapability)
            return {ok:false,status:"failed",
              failure:{code:"canonical_upload_not_enabled"},accounting:null};
          const path=String(env.COGENTIA_JHN_CANONICAL_STORE_PATH||"");
          const existing=openExistingJohnCopStore(path);
          if(!existing.ok)return {ok:false,status:"failed",
            failure:{code:existing.error},accounting:null};
          existing.close();
          const canonicalStore=createSqliteCopEventStore(path);
          try{
            const result=await executeJohnCanonicalUpload({
              store:canonicalStore,
              authorizedKeysPath:String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS||""),
              auth:callOpts.auth,request:req,
              run:()=>runJohnRequest(req,{
                env,capabilities:[uploadCapability],
                allowedCapabilities:[uploadCapability.name],
                confirmedCapabilities:[uploadCapability.name],
                maxInternalEffects:0,requiredEvents:false,
                // Exact one-operation handler. No model-generated page code.
                reasoner:{nextStep:async state=>{
                  const previous=state.observations.find(x=>
                    x.capability===uploadCapability.name&&x.type==="capability_result");
                  const denied=state.observations.find(x=>
                    x.capability===uploadCapability.name&&x.type==="capability_denied");
                  if(denied)return {kind:"stop",reason:"canonical_upload_denied"};
                  if(previous)return previous.ok
                    ? {kind:"answer",answer:JSON.stringify(previous.value??{})}
                    : {kind:"stop",reason:"canonical_upload_failed"};
                  return {kind:"capability_call",capability:uploadCapability.name,
                    input:req.input.arguments};
                }}
              })
            });
            if(!result.ok)return {ok:false,status:"failed",
              executed:result.executed===true,
              failure:{code:result.error},accounting:null};
            const e=result.events;
            const completed=e.find(x=>x.type==="john.run.completed");
            const settled=e.find(x=>x.type==="john.accounting.settled");
            const admitted=e.find(x=>x.type==="john.packet.admitted");
            const continuity=journalTurn(e);
            return {ok:continuity?.ok!==false,
              status:continuity?.ok===false?"continuity_journal_failed":"completed",
              packet_status:continuity?.packet_status||"not_evaluated",
              packet_continuity:continuity,
              request_id:req.request_id,packet_id:admitted?.data?.packet_id||null,
              text:completed?.data?.result?.text||"",
              accounting:settled?.data||null,
              canonical_accounting:{
                mandate_ref:result.canonical_mandate_ref,
                settled_steps:result.settled_steps,
                external_effects:settled?.data?.external_effects??null,
              },
              events_count:e.length,events:e};
          }finally{canonicalStore.close()}
        }
        // #299 opt-in: genuine canonical mandate+budget for the two signed
        // read capabilities. Disabled by default; no synthetic authority.
        if (env.COGENTIA_JHN_CANONICAL_READ_ENABLED === "1" && jhnCaller
            && ["browser.navigation.instances", "browser.hosted.inspect"].includes(req.capability)) {
          const dbpath=String(env.COGENTIA_JHN_CANONICAL_STORE_PATH || "");
          const issuerKeys=String(env.COGENTIA_JHN_ISSUER_AUTHORIZED_KEYS || "");
          const existing=openExistingJohnCopStore(dbpath);
          if (!existing.ok) return {ok:false,status:"failed",failure:{code:existing.error},accounting:null};
          existing.close();
          const canonicalStore=createSqliteCopEventStore(dbpath);
          try {
            const result=await executeJohnCanonicalRead({store:canonicalStore,
              authorizedKeysPath:issuerKeys,auth:callOpts.auth,request:req,
              run:()=>runJohnRequest(req,{
                env,capabilities:scopedCapabilities,
                allowedCapabilities:serverAllowedCapabilities,
                maxInternalEffects:0,
                requiredEventHandlers:{
                  "orientation.required":async ({input})=>{
                    const query=String(input?.text||input?.prompt||"").trim();
                    if(!query)return {ok:false,reason:"empty_orientation_query"};
                    const orientation=await daemonGet("/api/context/orient",{q:query});
                    return projectOrientationForAgent(orientation);
                  },
                },
              })});
            if (!result.ok) return {ok:false,status:"failed",failure:{code:result.error,
              ...(result.failure_code?{cause:result.failure_code}:{})},accounting:null};
            const e=result.events;
            const completed=e.find(x=>x.type==="john.run.completed");
            const settled=e.find(x=>x.type==="john.accounting.settled");
            const admitted=e.find(x=>x.type==="john.packet.admitted");
            const continuity=journalTurn(e);
            const continuityAdvance=await advanceTurn(e,continuity);
            const response={ok:continuity?.ok!==false,
              status:continuity?.ok===false?"continuity_journal_failed":"completed",
              packet_status:continuity?.packet_status||"not_evaluated",
              packet_continuity:continuity,
              ...(continuityAdvance?{continuity_advance:continuityAdvance}:{}),
              request_id:req.request_id,
              packet_id:admitted?.data?.packet_id||null,
              text:completed?.data?.result?.text||"",
              yield:completed?.data?.result?.yield||null,
              accounting:settled?.data||null,
              canonical_accounting:{mandate_ref:result.canonical_mandate_ref,settled_steps:result.settled_steps},
              odyssey:completed?.data?.result?.odyssey||null,
              events_count:e.length,events:e};
            if(visualReadRequested&&response.ok){
              if(!transientImage)return {ok:false,status:'failed',failure:{code:'visual_read_missing_payload'}};
              return attachTransientImage(response,transientImage);
            }
            return response;
          } finally {canonicalStore.close();}
        }
        const events = await runJohnRequest(req, {
          env,
          capabilities: scopedCapabilities,
          allowedCapabilities: serverAllowedCapabilities,
          maxInternalEffects: Math.max(writeAuthorized ? req.execution_budget.max_internal_effects : 0, browserInternalLimit),
          // The required orientation event is a real, public, read-only corpus lookup.
          // Never discharge it with a synthetic receipt; failure must remain visible.
          requiredEventHandlers: {
            "orientation.required": async ({ input }) => {
              const query = String(input?.text || input?.prompt || "").trim();
              if (!query) return { ok: false, reason: "empty_orientation_query" };
              const orientation = await daemonGet("/api/context/orient", { q: query });
              return projectOrientationForAgent(orientation);
            },
          },
        });
        const completed = events.find((e) => e.type === "john.run.completed");
        const failed = events.find((e) => e.type === "john.run.failed");
        const failedData = failed?.data?.data || failed?.data || {};
        const settled = events.find((e) => e.type === "john.accounting.settled");
        const admitted = events.find((e) => e.type === "john.packet.admitted");

        const continuity=journalTurn(events);
        const continuityAdvance=await advanceTurn(events,continuity);
        return {
          ok: Boolean(completed) && continuity?.ok !== false,
          request_id: req.request_id,
          packet_id: admitted?.data?.packet_id || null,
          status: continuity?.ok === false ? "continuity_journal_failed"
            : completed ? "completed" : "failed",
          // Turn completion never implies Cognitive Packet completion or changes a mandate.
          packet_status: continuity?.packet_status || "not_evaluated",
          mandate_continuity: continuity,
          ...(continuityAdvance?{continuity_advance:continuityAdvance}:{}),
          text: completed?.data?.result?.text || failedData.text || failedData.yield?.semantic_yield || "",
          yield: completed?.data?.result?.yield || failedData.yield || null,
          accounting: settled?.data || null,
          odyssey: completed?.data?.result?.odyssey || failedData.odyssey || null,
          failure: failed ? { code: failedData.code || "execution_failed", handler_error: failedData.handler_error || null } : null,
          events_count: events.length,
          events,
        };
      }
      case "cogentia_symmetry_audit": {
        const { buildCapabilityInventory } = await import("./capability-inventory.js");
        const live = buildCapabilityInventory({ env, mcpSurface: describeMcpSurface(callOpts.catalogueAuth ?? auth) });
        return { ...auditCapabilitySymmetry({ inventory: live.capabilities }), mcp_surface: live.mcp_surface };
      }
      case "cogentia_status":
        return daemonGet("/api/status", {});
      case "cogentia_state":
        return daemonGet("/api/state", {});
      case "cogentia_repos":
        return daemonGet("/api/repos", {});
      case "cogentia_plugins":
        return daemonGet("/api/plugins", {});
      case "cogentia_agent_health":
        return daemonGet("/api/agent/health", {});
      case "cogentia_cli_status":
        return daemonGet("/api/cli/status", {});
      case "cogentia_cli_state":
        return daemonGet("/api/cli/state", {});
      case "cogentia_grep":
        requireString(args.query, "query");
        return daemonGet("/api/cli/grep", {
          q: args.query,
          query: args.query,
          repo: args.repo,
          limit: boundedOptional(args.limit, 1, 200),
        });
      case "cogentia_docs_summary":
        return daemonGet("/api/cli/docs/summary", {});
      case "cogentia_docs_query":
        return daemonGet("/api/cli/docs/query", {
          q: args.query,
          query: args.query,
          repo: args.repo,
          limit: boundedOptional(args.limit, 1, 200),
        });
      case "cogentia_docs_snippet": {
        requireString(args.ref, "ref");
        // The MCP contract is a line interval, not the legacy CLI keyword
        // search (which requires q). Reuse the view-aware line reader.
        const start = boundedOptional(args.start, 1, Number.MAX_SAFE_INTEGER) ?? 1;
        const end = boundedOptional(args.end, 1, Number.MAX_SAFE_INTEGER)
          ?? Math.min(Number.MAX_SAFE_INTEGER, start + 39);
        return daemonReadLines({ ref: args.ref, start, end, revision: args.revision });
      }
      case "cogentia_get_doc":
        requireString(args.ref, "ref");
        return daemonGet("/api/context/doc", { ref: args.ref });
      case "cogentia_index_status":
        return daemonGet("/api/index/status", {});
      case "cogentia_index_search":
        requireString(args.query, "query");
        return daemonGet("/api/index/search", {
          q: args.query,
          repo: args.repo,
          limit: boundedOptional(args.limit, 1, 100),
        });
      case "cogentia_pattern_list":
        return listPatterns({ env, repoRoot: resolveRepoRoot(env) });
      case "cogentia_pattern_get": {
        requireString(args.id, "id");
        const pattern = getPattern(args.id, {
          env,
          repoRoot: resolveRepoRoot(env),
          includeBody: args.meta_only !== true,
        });
        if (!pattern.ok) {
          const err = new Error(pattern.error || "pattern_not_found");
          err.error_class = pattern.error || "pattern_not_found";
          throw err;
        }
        return pattern;
      }
      case "cogentia_instances_directory": {
        if(!isResolvedCallerAuth(auth)||auth.auth!=="jhn"||
           auth.principal_ref!=="principal:jhn")
          throw Object.assign(new Error("jhn_verified_principal_required"),
            {error_class:"tier_forbidden"});
        return readHostedInstanceDirectory({env,slug:args.slug??null,
          subject_kind:args.subject_kind??"living_person"});
      }
      case "cogentia_agent_members_list":
      case "cogentia_agent_member_inspect":
      case "cogentia_agent_member_declare":
      case "cogentia_agent_member_activate":
      case "cogentia_agent_members_sync":
      case "cogentia_agent_member_run": {
        const writing=new Set(["cogentia_agent_member_declare",
          "cogentia_agent_member_activate","cogentia_agent_members_sync",
          "cogentia_agent_member_run"]).has(name);
        if(writing && (!isResolvedCallerAuth(auth)||auth.auth!=="jhn"||
            auth.principal_ref!=="principal:jhn"||auth.actor!=="agent:jhn"||
            auth.allowMutate!==true)) {
          throw Object.assign(new Error("jhn_verified_mutation_required"),
            {error_class:"mandate_required"});
        }
        const nativeJudgment=name==="cogentia_agent_member_run"&&args.work_ref!==undefined&&
          typeof extras.memberNativeJudgment==="function"?extras.memberNativeJudgment(auth):null;
        const {openJohnCompositeRuntime}=await import("./agent-composite-runtime.js");
        const {runtime,close}=openJohnCompositeRuntime({readOnly:!writing,env,nativeJudgment});
        try{
          switch(name){
            case "cogentia_agent_members_list": return runtime.list(args);
            case "cogentia_agent_member_inspect": return runtime.inspect(args);
            case "cogentia_agent_member_declare":
            case "cogentia_agent_member_activate": {
              const {projectAgentToSupabase}=await import("./agent-supabase-projection.js");
              const {provision_mailbox,...declaration}=args;
              if(provision_mailbox===true){
                if(name!=="cogentia_agent_member_declare"||!extras.agentMailProvision)
                  throw Error("mail_provision_service_unavailable");
                extras.agentMailProvision.preflight(auth,args.agent_ref);
              }
              const result=name==="cogentia_agent_member_declare"?
                runtime.declare(declaration):runtime.activate(args);
              if(!result.ok)return result;
              const projection=await projectAgentToSupabase({
                agent:runtime.inspect({agent_ref:args.agent_ref}),env});
              let mailbox;
              if(provision_mailbox===true){
                try{mailbox=await extras.agentMailProvision({auth,agent_ref:args.agent_ref});}
                catch(error){mailbox={ok:false,error:error.message,agent_declared:true};}
              }
              return {...result,supabase_projection:projection,...(mailbox?{mailbox,...(!mailbox.ok?{ok:false}:{})}:{})};
            }
            case "cogentia_agent_members_sync": {
              const {projectAgentToSupabase}=await import("./agent-supabase-projection.js");
              const selected=args.agent_ref?
                [runtime.inspect({agent_ref:args.agent_ref})]:
                runtime.list({member_of:args.member_of??null}).agents;
              const projections=[];
              for(const agent of selected) {
                projections.push(await projectAgentToSupabase({agent,env}));
              }
              return {ok:projections.every(x=>x.ok),projections};
            }
            case "cogentia_agent_member_run": {
              if(args.work_ref===undefined)return await runtime.run(args);
              if(typeof extras.describeCommissionedExactAct!=="function"||
                 typeof extras.runCommissionedWork!=="function")throw Error("commissioned_work_runtime_not_enabled");
              const {runCpsMemberWorkLoop}=await import("./cps-member-work-loop.js");
              return await runCpsMemberWorkLoop({runtime,args,auth,
                describe:extras.describeCommissionedExactAct,
                describeTool:async ({provider,name})=>provider==="cogentia"?TOOLS.find(t=>t.name===name):null,
                execute:input=>extras.runCommissionedWork({...input,
                  invoke:(act,context)=>callHostCapability(HOST_PROCESS,act,auth,context)})});
            }
          }
        }finally{close();}
      }
      case "cogentia_cli_catalog": {
        const { buildCapabilityInventory } = await import("./capability-inventory.js");
        return buildCapabilityInventory({ env, mcpSurface: describeMcpSurface(callOpts.catalogueAuth ?? auth) });
      }
      case "operium_calendar_list": {
        requireString(args.node_id, "node_id");
        if (typeof extras.listOperiumCalendar === "function") {
          return extras.listOperiumCalendar(args);
        }
        return listOperiumCalendarViaOna(args.node_id, env, requestTimeoutMs);
      }
      case "operium_calendar_schedule_prepare": {
        const {prepareCalendarSchedule}=await import("./calendar-schedule-pilot.js");
        return prepareCalendarSchedule(args);
      }
      case "operium_calendar_schedule": {
        const {executeCalendarSchedule}=await import("./calendar-schedule-pilot.js");
        return executeCalendarSchedule({node_id:args.node_id,wake:args.wake,
          authorization:args.side_effect_authorization,caller:auth,schedule:extras.scheduleOperiumCalendar});
      }
      case "cogentia_fracta2_shell_probe": {
        const token = String(env.AGENT_GATEWAY_FRACTA2_TOKEN || env.AGENT_GATEWAY_INVOKE_TOKEN || env.AGENT_GATEWAY_TOKEN || "").trim();
        if (!token) throw new Error("fracta2_gateway_token_not_configured");
        const blackboardUrl = String(env.COGENTIA_BLACKBOARD_URL || "https://cogentia.fractavolta.com").trim();
        const {invokeThroughGateway}=await import("./agent-gateway-client.js");
        const result = await invokeThroughGateway({
          blackboardUrl,
          token,
          hostname: "fracta2",
          capability: "coding-agents.shell",
          model: "shell-repl",
          prompt: "printf 'FRACTA2_MCP_PROBE_OK\\n'; hostname; id -un; pwd",
          repl: true,
          expect: "FRACTA2_MCP_PROBE_OK",
          timeoutMs: Math.min(requestTimeoutMs, 30000),
        });
        if (!result.content?.includes("FRACTA2_MCP_PROBE_OK") ||
            !result.content?.includes("fracta2")) {
          throw new Error("fracta2_shell_probe_unexpected_output");
        }
        return { ok: true, node_id: "resource://fracta2", content: result.content,
          route: { routed_via: result.route?.routed_via, attractor_id: result.route?.attractor_id } };
      }
      case "cogentia_host_fs_list":
        requireString(args.path, "path");
        return callHostCapability("host.fs.list", args, auth);
      case "cogentia_host_fs_read":
        requireString(args.path, "path");
        return callHostCapability("host.fs.read", args, auth);
      case "cogentia_host_fs_search":
        requireString(args.path, "path");
        requireString(args.pattern, "pattern");
        return callHostCapability("host.fs.search", args, auth);
      case "cogentia_host_process_prepare":
        return prepareHostProcessRun(args);
      case "cogentia_mandate_delegate": {
        if(typeof extras.issueJohnChildMandate!=="function")throw Error("canonical_child_issuer_not_enabled");
        if(!args||Object.keys(args).length!==1||!args.proposal)throw Error("child_proposal_required");
        return extras.issueJohnChildMandate({auth,proposal:args.proposal});
      }
      case "cogentia_work_turn": {
        const runWork=extras.runCommissionedWork??extras.runCommissionedHostWork;
        if(typeof runWork!=="function")
          throw Error("commissioned_work_runtime_not_enabled");
        if(args.work_turn?.kind==="act"&&args.capability===BROWSER_INSTANCES&&
           (typeof extras.missionAuthorityResolver!=="function"||
            env.COGENTIA_JHN_CANONICAL_READ_ENABLED!=="1"||
            /^(0|false|no)$/i.test(String(env.COGENTIA_JHN_HOSTED_BROWSER_ENABLED||"1"))))
          return {ok:false,error:"commissioned_navigation_unavailable",grants_authority:false};
        return runWork({args,auth,semanticSurface:true,
          invoke:(act,context)=>{
            if(context.capability===HOST_PROCESS)return callHostCapability(HOST_PROCESS,act,auth,context);
            if(context.capability===BROWSER_INSTANCES)return executeCommissionedNavigation({
              act,context,auth,env,resolveAuthority:extras.missionAuthorityResolver});
            throw Error("commissioned_capability_not_registered");
          }});
      }
      case "cogentia_host_process_run": {
        if(args.work_ref!=null){
          if(args.submission_key!==undefined)throw Error("standing_act_incompatible_with_work_ref");
          const runWork=extras.runCommissionedWork??extras.runCommissionedHostWork;
          if(typeof runWork!=="function")
            throw Error("commissioned_work_runtime_not_enabled");
          return runWork({args,auth,
            invoke:(act,workContext)=>callHostCapability("host.process.run",act,auth,workContext)});
        }
        if(args.work_turn!=null)throw Error("work_turn_requires_work_ref");
        if(args.wait_timeout_ms!=null)throw Error("work_wait_requires_work_ref");
        requireString(args.command, "command");
        if (args.command.length > 32768) throw new Error("command too long");
        const result = await callHostCapability("host.process.run", args, auth);
        if (result?.judgment?.status !== "needs_judgment") return result;
        // A replay of a durable provider receipt is an observation, not a new
        // act. The automatic legacy emission is a separate effect and has no
        // binding to this stable identity. Return the request without emitting.
        if(args.submission_key!==undefined)return {...result,judgment:{...result.judgment,
          continuation_status:"not_emitted_requires_separate_admission"}};
        // Shell output is untrusted: it requests review but cannot authorize
        // itself or declare a continuation resolved.
        const request = result.judgment.request;
        const emitted = await daemonPost("/api/ops/continuations/emit", {
          question: request.question,
          subject: "host.process.run",
          kind: "shell_judgment",
          actor: auth?.actor || undefined,
          mandate_ref: auth?.mandate_ref || undefined,
          auth: auth?.auth || undefined,
        }, { auth });
        return { ...result, judgment: {
          ...result.judgment, continuation: emitted,
          status: "needs_judgment",
        } };
      }
      case "cogentia_host_fs_write":
        requireString(args.path, "path");
        if (typeof args.content !== "string") throw new Error("content must be a string");
        return callHostCapability("host.fs.write", args, auth);
      case "cogentia_agent_mail_status":
        return agentMail.status();
      case "cogentia_agent_mail_provision":
        if(typeof extras.agentMailProvision!=="function")throw Error("mail_provision_service_unavailable");
        return extras.agentMailProvision({auth,agent_ref:args.agent_ref});
      case "cogentia_agent_mail_receive":
        return agentMailForCaller(auth,'receive',args).receive(args);
      case "cogentia_agent_mail_send": {
        const mail=agentMailForCaller(auth,'send',args);
        if(args.packet_run!==undefined||args.worker_mandate_ref!==undefined){
          if(!extras.agentMailDispatch||args.from!=='john@mail.fractavolta.com'||
             args.to!=='john-worker@mail.fractavolta.com'||
             ['subject','body','correlation_id'].some(k=>args[k]!==undefined))
            throw new Error('mail_packet_dispatch_invalid');
          return extras.agentMailDispatch({run:args.packet_run,mandate_ref:args.worker_mandate_ref,mail});
        }
        return mail.send(args);
      }
      case "cogentia_communication_prepare":
        return prepareCommunicationSend(args);
      case "cogentia_communication_send":
        return executeCommunicationSend({
          prepared: args.prepared,
          authorization: args.side_effect_authorization,
          transport: communicationTransport,
        });
      case "cogentia_github_prepare":
        return prepareGithubWrite(args);
      case "cogentia_github_write":
        return executeGithubWrite({
          prepared: args.prepared,
          authorization: args.side_effect_authorization,
          transport: githubTransport,
        });
      case "cogentia_git_prepare":
        return prepareGitWrite(args);
      case "cogentia_git_write":
        return executeGitWrite({
          prepared: args.prepared,
          authorization: args.side_effect_authorization,
          transport: gitTransport,
        });
      case "cogentia_side_effect_grant":
        if (!args.prepared || typeof args.prepared !== "object") throw new Error("prepared is required");
        requireString(args.confirm, "confirm");
        return mintSideEffectGrantFromPrepared(args.prepared, {
          principal: auth?.principal_ref || (auth?.auth === "admin" ? "principal:admin" : null),
          confirm: args.confirm,
          actor: auth?.actor,
          authority_origin: auth?.auth === "jhn"
            ? "mcp_jhn_attested_mutate"
            : auth?.auth === "admin"
              ? "mcp_admin_mutate"
              : "in_process_effect_grant",
          mandate_ref: auth?.mandate_ref || null,
          budget_reservation_id: args.budget_reservation_id || null,
          account_id: args.account_id || null,
          treatment_id: args.treatment_id || null,
          recovery_ref: args.recovery_ref || null,
        });
      case "cogentia_side_effect_record":
        requireString(args.action_class, "action_class");
        if (!args.payload || typeof args.payload !== "object") throw new Error("payload is required");
        return recordSideEffectExecution({
          authorization: args.side_effect_authorization,
          action_class: args.action_class,
          target: args.target,
          payload: args.payload,
          receipt: args.receipt,
        });
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  async function searchCorpus(args) {
    requireString(args.query, "query");
    return daemonGet("/api/context/search", {
      q: args.query,
      repo: args.repo,
      limit: boundedOptional(args.limit, 1, 50),
      mode: enumOptional(args.mode, ["keyword", "hybrid", "semantic"], "mode"),
    });
  }

  async function daemonReadLines(args) {
    // A version-qualified citation is directly reusable even by a client
    // retaining the older ref/start/end tool schema.
    const pinned = args.ref.match(/^(.+)@([a-f0-9]{40}(?:[a-f0-9]{24})?)(?:#L\d+(?:-L\d+)?)?$/);
    if (pinned && args.revision !== undefined && args.revision !== pinned[2])
      throw new Error("invalid_revision: conflicting reference and revision");
    const revision = pinned ? pinned[2] : args.revision;
    if (pinned) args = { ...args, ref: pinned[1], revision };
    if (revision !== undefined && (typeof revision !== "string" ||
        !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(revision)))
      throw new Error("invalid_revision: full Git commit ID required");
    const result = await daemonGet("/api/context/lines", args);
    if (revision !== undefined &&
        (result?.ok !== true || result.revision !== revision ||
         result.source_kind !== "published_git_blob" ||
         !/^[a-f0-9]{64}$/.test(result.content_sha256 || "") ||
         !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(result.blob_id || "") ||
         !result.source_id?.includes("@" + revision + "#L")))
      throw new Error("revision_evidence_missing_or_mismatched");
    return result;
  }

  async function daemonGet(route, params, options = {}) {
    const url = new URL(route, daemonUrl);
    url.searchParams.set("view", view);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
    }
    const headers = { Accept: "application/json, text/markdown" };
    if (view === "full") {
      headers.Authorization = `Bearer ${adminToken}`;
    } else {
      headers["X-Cogentia-Entry"] = "public";
    }
    if (options.privateRead === true) headers["X-Cogentia-Private-Read"] = "attested";
    let response;
    try {
      response = await fetch(url, { method: "GET", headers, redirect: "error", signal: AbortSignal.timeout(requestTimeoutMs) });
    } catch (error) {
      const err = new Error(`Cogentia daemon unavailable at ${daemonUrl.origin}: ${error.message}`);
      err.cause = error;
      err.name = error?.name || "Error";
      throw err;
    }
    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) {
      const detail = typeof body === "object" ? (body.message || body.error) : body;
      throw new Error(`Cogentia daemon returned HTTP ${response.status}: ${detail || "request failed"}`);
    }
    return body;
  }

  async function daemonPost(route, body, options = {}) {
    const url = new URL(route, daemonUrl);
    // Mirror daemonGet: the daemon's own view resolution (daemonRequestView)
    // reads ?view= from the URL, not just the Authorization header -- without
    // this, an admin-authenticated POST would still resolve to public view
    // at the daemon and fail any new invokeCapability governance check.
    url.searchParams.set("view", view);
    const headers = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };
    if (view === "full") {
      headers.Authorization = `Bearer ${adminToken}`;
    } else if (options.auth?.auth === "jhn") {
      // Forward the same JHN token this MCP process was itself configured
      // with, so a daemon-side capability gate (invokeCapability + governance)
      // can independently re-verify via resolveCallerAuth instead of trusting
      // self-reported actor/auth fields in the body (the pre-existing pattern
      // for the 3 legacy mutate tools, left as-is -- see MUTATE_TOOLS).
      const jhnToken = String(env.COGENTIA_MCP_JHN_TOKEN || "");
      if (jhnToken) headers.Authorization = `Bearer ${jhnToken}`;
      if (options.auth.actor) headers["X-Cogentia-Actor"] = options.auth.actor;
      headers["X-Cogentia-Entry"] = "public";
    } else {
      headers["X-Cogentia-Entry"] = "public";
    }
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      const err = new Error(`Cogentia daemon unavailable at ${daemonUrl.origin}: ${error.message}`);
      err.cause = error;
      err.name = error?.name || "Error";
      throw err;
    }
    const contentType = response.headers.get("content-type") || "";
    const parsed = contentType.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) {
      const detail = typeof parsed === "object" ? (parsed.message || parsed.error) : parsed;
      throw new Error(`Cogentia daemon returned HTTP ${response.status}: ${detail || "request failed"}`);
    }
    return parsed;
  }

  return {
    daemonUrl,
    requestTimeoutMs,
    view,
    allowMutate: staticAllowMutate,
    jhnMutateConfigured,
    tools,
    allTools: TOOLS,
    mutateTools: [...MUTATE_TOOLS],
    privateReadTools: [...PRIVATE_READ_TOOLS],
    initialize,
    discover,
    resolveRequestProtocol,
    handleJsonRpc,
    describeMcpSurface,
    requiresVerifiedPrivateRead: strictPrivateRead,
    // In-process only. The standing resolver independently checks the exact
    // commissioned claim and reserves the canonical Step before the effect.
    invokeCommissionedHost: (act,context,auth)=>callHostCapability(HOST_PROCESS,act,auth,context),
    callTool,
    callPackBatch(queries, options = {}) {
      return callTool("cogentia_context_pack_batch", {
        queries,
        repo: options.repo,
        budget: options.budget,
        limit: options.limit,
        mode: options.mode || "hybrid",
      });
    },
  };
}

export function mcpToolResult(data) {
  const text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return {
    content: [{ type: "text", text }],
    ...(typeof data === "object" && data !== null ? { structuredContent: data } : {}),
  };
}

/** @deprecated Prefer wrapToolResult; kept for direct callTool consumers in tests. */
export function mcpToolResultRaw(data) {
  return mcpToolResult(data);
}

export function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

export function jsonRpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: "2.0", id, error };
}

export function unsupportedProtocolVersionError(id, requested) {
  return jsonRpcError(id, ERR_UNSUPPORTED_PROTOCOL_VERSION, "Unsupported protocol version", {
    supported: [...SUPPORTED_PROTOCOLS],
    requested: String(requested || ""),
  });
}

/** Build transport hints from Node HTTP request headers (Streamable HTTP). */
export function transportFromHttpRequest(req) {
  const headers = req?.headers || {};
  const get = name => {
    const value = headers[name] ?? headers[name.toLowerCase()];
    return value == null ? "" : String(Array.isArray(value) ? value[0] : value).trim();
  };
  return {
    protocolVersionHeader: get("mcp-protocol-version") || get("MCP-Protocol-Version"),
    mcpMethod: get("mcp-method") || get("Mcp-Method"),
    mcpName: get("mcp-name") || get("Mcp-Name"),
    // Pass raw headers for JHN / admin attestation (Authorization, X-Cogentia-Actor, …).
    headers,
  };
}

export function validateDaemonUrl(value) {
  const url = new URL(value);
  if (!new Set(["http:", "https:"]).has(url.protocol) || url.username || url.password) {
    throw new Error("COGENTIA_DAEMON_URL must be an HTTP(S) URL without embedded credentials");
  }
  return url;
}

export function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(parsed, max)) : fallback;
}

function requireString(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} must be a non-empty string`);
}

function boundedRequired(value, min, max, name) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer from ${min} to ${max}`);
  return value;
}

function boundedOptional(value, min, max) {
  return value === undefined ? undefined : boundedRequired(value, min, max, "value");
}

function enumOptional(value, allowed, name) {
  if (value === undefined) return undefined;
  if (!allowed.includes(value)) throw new Error(`${name} must be one of: ${allowed.join(", ")}`);
  return value;
}

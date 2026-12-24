// File: scripts/lib/consolidation.js
// Description: Sunday Corpus Consolidation Runner (Issue #70).
// Emits two privacy domains: public (publishable) and private (workspace-only).

import fs from "node:fs";
import {continuationRepository} from "./continuation-sqlite-repository.mjs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { loadWeeklyRegistry } from "./registry-context.js";
import { isoWeekTag } from "./continuation-maintenance-review.js";
import { localWeeklyDiscovery, renderWeeklyDiscovery } from "./corpus-discovery-weekly.js";
import { inspectPublishedStaticProjection } from "./published-static-projection.js";
import {
  indexStatusCore,
  syncInteractionTracesCore,
  emitStaticProjection,
  publishRegistry
} from "./cogentia-core.js";
import {
  PUBLIC_VIEW,
  PRIVATE_VIEW,
  filterReposForView,
  isPrivateRepo,
  isPublicRepo,
} from "./privacy-views.js";

// Local recurring mission metadata, not an execution grant. A retry of
// the weekly producer may complete the missing handoff without repeating
// the completed consolidation. Never reset a successor already present.
function ensureWeeklySuccessor(continuationStore, sprintTag, nextSprintTag, timestamp) {
  const scheduledNextPacket = {
    id: `ctn_weekly_consolidation_${nextSprintTag}`,
    packet_id: `CPKT-${nextSprintTag}-CONSOLIDATION`,
    kind: "cognitive_packet_journey",
    subject: "sunday_corpus_consolidation_scheduled",
    status: "active",
    scheduled_for_sprint: nextSprintTag,
    created_at: timestamp,
    origin_home: "https://jhn.baronsmariani.org/",
    destination: "https://cogentia.fractavolta.com/mcp",
    mandate: {
      mission: `Scheduled Sunday Corpus De-Entropy & Sprint Wrap-Up for ${nextSprintTag}`,
      budget_units: 200,
      continuation_parent: `CPKT-${sprintTag}-CONSOLIDATION`
    }
  };
  const existing = () => {
    const row=continuationStore.load(scheduledNextPacket.id);
    if(row&&(row.id!==scheduledNextPacket.id||row.packet_id!==scheduledNextPacket.packet_id||
      row.kind!==scheduledNextPacket.kind))throw Error("weekly_successor_identity_conflict");
    return row;
  };
  if(existing())return false;
  try {
    continuationStore.save(scheduledNextPacket);
    return true;
  } catch(error) {
    // Another incarnation may have won the create race. Only recognize
    // the same successor identity, never overwrite its progress.
    if(["continuation_identity_conflict","continuation_revision_conflict"].includes(error.message)&&existing())return false;
    throw error;
  }
}

/**
 * Executes the 5-phase Sunday Corpus Consolidation Pipeline.
 * Always produces dual results:
 *   - PUBLIC  → research/sprints/weekly_digest_*.md + read-only LLM publication check
 *   - PRIVATE → .cogentia/sprints/weekly_digest_full_*.md + .cogentia/projections/
 */
export async function runWeeklyConsolidation(options = {}) {
  const root = options.root || process.cwd();
  const now = options.now ? new Date(options.now) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error("Weekly consolidation requires a valid timestamp");
  const timestamp = now.toISOString();
  const sprintTag = isoWeekTag(now);
  const weekStart = new Date(now.getTime() - 7 * 86400000).toISOString();
  const originRef = currentGitRef(root);
  const nextSprintTag = isoWeekTag(new Date(now.getTime() + 7 * 86400000));
  const registry = loadWeeklyRegistry(root, options.registryPath);
  const monorepo = registry.repos;
  // Local completion receipt: changes to the canonical registry must reopen
  // projection work, even if the former (partial) outputs still exist.
  const registryFingerprint = createHash("sha256").update(JSON.stringify(monorepo)).digest("hex");
  const continuationStore=continuationRepository(root);

  // This is a WEEKLY pipeline (rewrites the digest for the current ISO week
  // and checks the published LLM projection without fan-out). A caller invoking it
  // more often than weekly (e.g. a 2-hourly Sleep Cycle) must not repeat
  // that side-effecting work every time — that produced constant, useless
  // dirty-tree drift across the whole fleet. A public digest alone is not
  // proof that the private outputs and completion packet were finalized.
  const probeDigestPath = path.join(root, "research", "sprints", `weekly_digest_${sprintTag}.md`);
  const requiredOutputs = [
    probeDigestPath,
    path.join(root, ".cogentia", "sprints", `weekly_digest_full_${sprintTag}.md`),
    path.join(root, ".cogentia", "projections", "llms.txt"),
    path.join(root, ".cogentia", "projections", "llms-full.txt"),
    path.join(root, "docs", "registry.json"),
  ];
  // The packet is identified by its durable logical ID, not by a
  // mutable historical filename alias such as ctn_weekly_consolidation.json.
  const completedPacket=continuationStore.load(`ctn_weekly_consolidation_${sprintTag}`);
  const scheduledNext=continuationStore.load(`ctn_weekly_consolidation_${nextSprintTag}`);
  const complete = completedPacket?.id === `ctn_weekly_consolidation_${sprintTag}`
    && completedPacket.status === "completed"
    && completedPacket.execution_steps_completed === 5
    && completedPacket.registry_fingerprint === registryFingerprint
    && requiredOutputs.every(file => fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0);
  // A completion receipt naming its next mission is sufficient to finish
  // this producer's existing handoff, even if the process died before
  // creating that record. Retain the former full-run behavior for missing
  // outputs, stale registry fingerprints or incomplete legacy receipts.
  if (!options.force && complete && (scheduledNext !== null ||
      (completedPacket.kind === "cognitive_packet_journey"
       && completedPacket.subject === "sunday_corpus_consolidation"
       && completedPacket.packet_id === `CPKT-${sprintTag}-CONSOLIDATION`
       && completedPacket.continuation_scheduled === `CPKT-${nextSprintTag}-CONSOLIDATION`
       && Number.isFinite(Date.parse(completedPacket.updated_at))))) {
    const successorRecovered=ensureWeeklySuccessor(continuationStore,sprintTag,nextSprintTag,
      completedPacket.updated_at || timestamp);
    return {
      ok: true,
      skipped: true,
      reason: "already_consolidated_this_week",
      ...(successorRecovered?{successor_recovered:true,next_sprint_tag:nextSprintTag}:{}),
      sprint_tag: sprintTag,
      digest_path: probeDigestPath,
    };
  }

  console.log(`==========================================================================`);
  console.log(`          COGENTIA SUNDAY CORPUS CONSOLIDATION [${sprintTag}]            `);
  console.log(`==========================================================================`);

  const publicRepos = filterReposForView(monorepo, PUBLIC_VIEW);
  const privateRepos = monorepo.filter((r) => isPrivateRepo(r));

  // Verify public published inputs before any consolidation writes.
  const publicProjection = inspectPublishedStaticProjection(registry);
  publicProjection.llms_path=path.join(root,"llms.txt");
  publicProjection.llms_full_path=path.join(root,"llms-full.txt");
  const admittedNames=new Set(publicProjection.pins.map(p=>p.name));
  const publicLogs={};
  for(const pin of publicProjection.pins){
    const repo=monorepo.find(r=>r.name===pin.name);
    try{const log=execFileSync("git",["log",pin.revision,"--since="+weekStart,"--until="+timestamp,"--oneline","-n","15"],{cwd:repo.path,encoding:"utf8",stdio:["ignore","pipe","ignore"]});
      if(log.trim())publicLogs[pin.name]=log.trim().split("\n");
    }catch{/* unavailable published evidence remains absent */}
  }
  // --- Phase 1: Multi-Repo Audit ---
  console.log("\n[Phase 1] Auditing Monorepo Repositories & Index Status...");
  const indexStatus = await indexStatusCore({ root });
  console.log(`✓ ${monorepo.length} repository definitions loaded (working-tree and remote health not verified).`);
  console.log(`  · Public: ${publicRepos.length} · Private: ${privateRepos.length}`);
  console.log(`  Index adapter version: ${indexStatus.index_version} (live index health not verified).`);

  // Fetch recent git commit history across ALL tracked repositories (filter later per view)
  const gitLogs = {};
  for (const repo of monorepo) {
    const repoDir = path.resolve(root, repo.path || ".");
    if (fs.existsSync(repoDir) && fs.statSync(repoDir).isDirectory()) {
      try {
        const logText = execFileSync("git", ["log", `--since=${weekStart}`, `--until=${timestamp}`, "--oneline", "-n", "15"], {
          cwd: repoDir,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
        const commits = logText.trim().split("\n").filter(Boolean);
        if (commits.length > 0) {
          gitLogs[repo.name] = commits;
        }
      } catch {
        // Skip repos without git history
      }
    }
  }

  // --- Phase 2: Continuation & Interaction Triage ---
  console.log("\n[Phase 2] Triaging Interaction Packets & Continuations...");
  const traceSync = await syncInteractionTracesCore({ root });
  console.log(`✓ Scanned ${traceSync.total_packets} interaction & continuation trace packets.`);

  // --- Phase 3: Published projection check + private projection emission ---
  console.log("\n[Phase 3] Checking PUBLIC projections and emitting PRIVATE projections...");
  const ctx = { registryRoot: root, repos: monorepo, config: { public_corpus_portal: registry.config?.public_corpus_portal } };
  const privateProjection = emitStaticProjection(ctx, [], { view: PRIVATE_VIEW, fanOut: false });
  // Publish only navigation metadata, never local policy/configuration.
  const registryResult = publishRegistry({
    registryRoot: root,
    repos: filterReposForView(ctx.repos, PUBLIC_VIEW).filter(r=>admittedNames.has(r.name)).map(r => ({
      name: r.name,
      path: path.relative(root, r.path) || ".",
      branch: r.branch,
      ...(r.github_full_name ? { github: r.github_full_name } : {}),
      visibility: "public",
    })),
  });

  console.log(
    `✓ PUBLIC projection check: ${publicProjection.repos_current}/${publicProjection.repos_listed} published pairs current; no fan-out writes`
  );
  if (publicProjection.private_repos_omitted?.length) {
    console.log(`  · Omitted private repos: ${publicProjection.private_repos_omitted.join(", ")}`);
  }
  if (publicProjection.cleaned_private_repos?.length) {
    console.log(`  · Cleaned leaked projections from: ${publicProjection.cleaned_private_repos.join(", ")}`);
  }
  console.log(
    `✓ PRIVATE projection: ${privateProjection.llms_path} (${privateProjection.repos_listed} repos listed, workspace-only)`
  );
  console.log(`✓ Public registry published to ${registryResult.published.join(", ") || "(none)"}`);

  // --- Phase 4: Dual Weekly Digest Generation ---
  console.log("\n[Phase 4] Auto-Generating Dual Weekly Sprint Digests (PUBLIC + PRIVATE)...");

  // High-signal downloads are local workstation signal → private digest only
  const downloadsPath = path.join(process.env.USERPROFILE || "C:\\Users\\admin", "Downloads");
  const highSignalDownloads = harvestHighSignalDownloads(downloadsPath);

  const discovery = localWeeklyDiscovery({now,portal:registry.config?.public_corpus_portal,file:options.discoveryFile,webFile:options.discoveryWebFile,
    registryRevision:currentGitRef(path.dirname(registry.configPath))});

  // 1. PUBLIC Digest (no private repos, no local downloads)
  const sprintDir = path.join(root, "research", "sprints");
  if (!fs.existsSync(sprintDir)) fs.mkdirSync(sprintDir, { recursive: true });
  const publicDigestPath = path.join(sprintDir, `weekly_digest_${sprintTag}.md`);
  const publicDigestContent = generateWeeklyDigestMarkdown({
    sprintTag,
    timestamp,
    indexStatus,
    traceSync,
    projectionResult: publicProjection,
    gitLogs: publicLogs,
    downloads: [],
    view: PUBLIC_VIEW,
    monorepo,
    originRef: publicProjection.pins.find(p=>p.name==="cogentia")?.revision || "unknown",
    discovery,
  });
  fs.writeFileSync(publicDigestPath, publicDigestContent, "utf8");

  // 2. PRIVATE Digest (all repos + downloads) under .cogentia/
  const fullSprintDir = path.join(root, ".cogentia", "sprints");
  if (!fs.existsSync(fullSprintDir)) fs.mkdirSync(fullSprintDir, { recursive: true });
  const privateDigestPath = path.join(fullSprintDir, `weekly_digest_full_${sprintTag}.md`);
  const privateDigestContent = generateWeeklyDigestMarkdown({
    sprintTag,
    timestamp,
    indexStatus,
    traceSync,
    projectionResult: privateProjection,
    gitLogs,
    downloads: highSignalDownloads,
    view: PRIVATE_VIEW,
    monorepo,
    originRef,
    discovery,
  });
  fs.writeFileSync(privateDigestPath, privateDigestContent, "utf8");

  console.log(`✓ PUBLIC digest  → ${publicDigestPath}`);
  console.log(`✓ PRIVATE digest → ${privateDigestPath}`);

  // 3. Register Consolidation Cognitive Packet Descriptor
  const ctnPath=`sqlite:${continuationStore.path}#ctn_weekly_consolidation_${sprintTag}`;

  const consolidationPacket = {
    id: `ctn_weekly_consolidation_${sprintTag}`,
    packet_id: `CPKT-${sprintTag}-CONSOLIDATION`,
    kind: "cognitive_packet_journey",
    subject: "sunday_corpus_consolidation",
    status: "completed",
    created_at: timestamp,
    updated_at: timestamp,
    origin_home: "https://jhn.baronsmariani.org/",
    destination: "https://cogentia.fractavolta.com/mcp",
    mandate: {
      mission: `Sunday Corpus De-Entropy & Sprint Wrap-Up for ${sprintTag}`,
      budget_units: 200
    },
    privacy_domains: {
      public: {
        digest: publicDigestPath,
        llms: publicProjection.llms_path,
        llms_full: publicProjection.llms_full_path,
        repos: publicProjection.pins.map(r => r.name),
        projection_check: {mode:publicProjection.mode,registry_revision:publicProjection.registry_revision,files:publicProjection.files,pending:publicProjection.pending},
      },
      private: {
        digest: privateDigestPath,
        llms: privateProjection.llms_path,
        llms_full: privateProjection.llms_full_path,
        repos: monorepo.map((r) => r.name),
        private_repos: privateRepos.map((r) => r.name),
        downloads_count: highSignalDownloads.length,
      },
    },
    target_documents: [
      publicDigestPath,
      privateDigestPath,
      "docs/sunday-consolidation-master-plan.md"
    ],
    execution_steps_completed: 5,
    registry_fingerprint: registryFingerprint,
    serendipity_ledger_count: highSignalDownloads.length,
    continuation_scheduled: `CPKT-${nextSprintTag}-CONSOLIDATION`
  };
  const priorCompleted=continuationStore.load(consolidationPacket.id);
  if(priorCompleted){
    Object.assign(priorCompleted,consolidationPacket);
    continuationStore.save(priorCompleted);
  }else continuationStore.save(consolidationPacket);

  // 4. Auto-Schedule Next Week's Consolidation Mission Packet
  const nextCtnPath=`sqlite:${continuationStore.path}#ctn_weekly_consolidation_${nextSprintTag}`;
  ensureWeeklySuccessor(continuationStore, sprintTag, nextSprintTag, timestamp);

  console.log(`✓ Current Consolidation Packet completed: ${ctnPath}`);
  console.log(`✓ Next Sprint Consolidation Packet scheduled [${nextSprintTag}]: ${nextCtnPath}`);
  console.log(`\n--- Dual privacy results ---`);
  console.log(`  PUBLIC : ${publicDigestPath}`);
  console.log(`  PRIVATE: ${privateDigestPath}`);

  return {
    ok: true,
    sprint_tag: sprintTag,
    next_sprint_tag: nextSprintTag,
    timestamp,
    discovery,
    public_projection: publicProjection,
    privacy: {
      public: {
        digest_path: publicDigestPath,
        llms_path: publicProjection.llms_path,
        llms_full_path: publicProjection.llms_full_path,
        repos_listed: publicProjection.repos_listed,
        repos_projected: publicProjection.repos_projected,
        private_repos_omitted: publicProjection.private_repos_omitted || [],
      },
      private: {
        digest_path: privateDigestPath,
        llms_path: privateProjection.llms_path,
        llms_full_path: privateProjection.llms_full_path,
        repos_listed: privateProjection.repos_listed,
        downloads_count: highSignalDownloads.length,
      },
    },
    // Back-compat fields
    repos_projected: publicProjection.repos_projected,
    packets_scanned: traceSync.total_packets,
    digest_path: publicDigestPath,
    full_digest_path: privateDigestPath,
    consolidation_packet: ctnPath,
    scheduled_next_packet: nextCtnPath,
  };
}


function harvestHighSignalDownloads(downloadsPath) {
  if (!fs.existsSync(downloadsPath)) return [];
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  const highSignalExts = new Set([".md", ".yaml", ".yml", ".txt"]);
  const noisePatterns = [/Invoice-/i, /Receipt-/i, /\.zip$/i, /\.jpg$/i, /\.png$/i, /\.pdf$/i, /\.docx$/i];

  const results = [];
  try {
    const entries = fs.readdirSync(downloadsPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!highSignalExts.has(ext)) continue;

      const isNoise = noisePatterns.some(pat => pat.test(entry.name));
      if (isNoise) continue;

      const fullPath = path.join(downloadsPath, entry.name);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs >= sevenDaysAgo) {
        results.push({
          name: entry.name,
          mtime: stat.mtime.toISOString(),
          size: stat.size
        });
      }
    }
  } catch {}

  return results.sort((a, b) => new Date(b.mtime) - new Date(a.mtime));
}

function currentGitRef(root) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim() || "unknown";
  } catch {
    return "unknown";
  }
}

function generateWeeklyDigestMarkdown({
  sprintTag,
  timestamp,
  indexStatus,
  traceSync,
  projectionResult,
  gitLogs = {},
  downloads = [],
  view = PUBLIC_VIEW,
  monorepo = [],
  originRef = "unknown",
  discovery,
}) {
  const isPrivate = view === PRIVATE_VIEW;
  const visibleNames = new Set(filterReposForView(monorepo, view).map(r => r.name));
  const filteredLogs = Object.entries(gitLogs).filter(([name]) => visibleNames.has(name));

  const repoCommitSections = filteredLogs.map(([repoName, commits]) => {
    const privacyTag = isPrivateRepo(repoName) ? " 🔒" : "";
    const listText = (commits || []).map(c => `- \`${c}\``).join("\n");
    return `### Repository: \`${repoName}\`${privacyTag}\n${listText || "- *No recent commits*"}`;
  }).join("\n\n");

  const observedCommitCount = filteredLogs.reduce((total, [, commits]) => total + commits.length, 0);
  const publicRepoCount = monorepo.filter((r) => isPublicRepo(r)).length;
  const privateRepoCount = monorepo.filter((r) => isPrivateRepo(r)).length;

  const viewTitle = isPrivate ? "Private Workspace Digest" : "Public Corpus Digest";
  const domainLabel = isPrivate
    ? "PRIVATE (workspace / admin — do not publish)"
    : "PUBLIC (sanitized — safe to publish)";

  // Downloads only in private view
  let downloadsSection = "";
  if (isPrivate) {
    const downloadsList = downloads.length
      ? downloads.map(d => `- 📄 \`${d.name}\` (${(d.size / 1024).toFixed(1)} KB) — *${d.mtime.split("T")[0]}*`).join("\n")
      : "- *No high-signal downloads detected this week.*";
    downloadsSection = `
---

## 📥 High-Signal Downloads Ingest (Past 7 Days — private workstation)

${downloadsList}
`;
  } else {
    downloadsSection = `
---

## 📥 Local Downloads

- *Omitted from public digest* (workstation-local signal stays in the private digest under \`.cogentia/sprints/\`).
`;
  }

  const projectionPaths = isPrivate
    ? `- Private sitemap: [\`.cogentia/projections/llms.txt\`](../../.cogentia/projections/llms.txt)
- Private full-text: [\`.cogentia/projections/llms-full.txt\`](../../.cogentia/projections/llms-full.txt)
- Twin public digest: [\`research/sprints/weekly_digest_${sprintTag}.md\`](../../research/sprints/weekly_digest_${sprintTag}.md)`
    : `- Public sitemap: [\`llms.txt\`](../../llms.txt)
- Public full-text: [\`llms-full.txt\`](../../llms-full.txt)
- Twin private digest: workspace-only under \`.cogentia/sprints/weekly_digest_full_${sprintTag}.md\``;

  const privateRepoNote = isPrivate
    ? `- **Private repos included**: ${privateRepoCount} (${monorepo.filter(isPrivateRepo).map((r) => r.name).join(", ") || "none"})`
    : `- **Private repos omitted**: ${privateRepoCount}`;

  const digestDate = timestamp.slice(0, 10);
  const digestFrontmatter = `---
title: "Weekly Sprint Digest: ${sprintTag} (${viewTitle})"
author: unknown
generated_by: scripts/lib/consolidation.js
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
license: "CC BY-SA 4.0"
date: "${digestDate}"
status: "working-paper — generated and unreviewed"
document_role: operational
document_kind: weekly-consolidation-report
canonical_url: ${isPrivate ? "unknown" : `https://github.com/JeanHuguesRobert/cogentia/blob/main/research/sprints/weekly_digest_${sprintTag}.md`}
visibility: ${isPrivate ? "private" : "public"}
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
language: en
provenance:
  origin_type: generated
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "${originRef}"
  origin_date: "${digestDate}"
  derived_from:
    - "scripts/lib/consolidation.js"
review:
  status: unreviewed
  reviewed_by: []
---

`;

  return `${digestFrontmatter}# Weekly Sprint Digest: ${sprintTag} (${viewTitle}) 📜🧘‍♂️
**Generated by Cogentia Sunday Consolidation Pipeline**
- **Timestamp**: \`${timestamp}\`
- **Index adapter version**: \`${indexStatus.index_version}\` (declared by the adapter; live index health not verified)
- **Privacy View Domain**: \`${domainLabel}\`
- **Repositories in this view**: \`${projectionResult.repos_listed ?? filteredLogs.length}\` listed
- **Public monorepo surface**: \`${publicRepoCount}\` · **Private monorepo surface**: \`${privateRepoCount}\`

---

## 🎯 Executive Sprint Summary

This report records the local consolidation run, without inferring delivery milestones from commit subjects.

- Observed **${observedCommitCount} recent commit entries** across **${filteredLogs.length} ${filteredLogs.length === 1 ? "repository" : "repositories"}** in this privacy view (at most 15 entries per repository).
- ${isPrivate ? "Emitted private static navigation and full-text projections locally." : "Checked published LLM projections: "+projectionResult.repos_current+"/"+projectionResult.repos_listed+" repository pairs match the current published-source render. No public LLM file rewritten; publication is a separate scoped operation."}
- Scanned **${traceSync.total_packets} local interaction and continuation records**; scanning does not resolve or index their judgments.
- Working-tree cleanliness, remote synchronization, live index health, deployment and functional test results are **not verified by this pipeline**.

${renderWeeklyDiscovery(discovery)}
${downloadsSection}
---

## 🔍 ${isPrivate ? "Local" : "Published"} Git Commit Observations (Past 7 Days, All Authors)

${repoCommitSections || "*No recent commit entries observed in this privacy view; missing or unreadable repositories may have been skipped.*"}

---

## 📊 Monorepo Inventory & Projections

- **Privacy view**: \`${view}\`
- **Repos listed in this view**: \`${projectionResult.repos_listed}\`
- **Interaction & Continuation Packets**: \`${traceSync.total_packets}\`
${privateRepoNote}
- **Canonical projections for this view**:
${projectionPaths}

---

## 🚀 Next Sprint Focus Areas

- [ ] Review the observed commits and unresolved continuation records before choosing priorities.
- [ ] Verify live index health and remote synchronization separately.
- [ ] Review generated artifacts before any commit, push or publication.
`;
}

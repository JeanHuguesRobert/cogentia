// File: scripts/test-sunday-consolidation.js
// Description: Automated test for Sunday Corpus Consolidation Runner (Issue #70).
// Verifies dual privacy domains: public digest vs private digest.

import fs from "node:fs";
import {createContinuationSqliteRepository} from "./lib/continuation-sqlite-repository.mjs";
import os from "node:os";
import path from "path";
import { spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { runWeeklyConsolidation } from "./lib/consolidation.js";
import { validateFrontmatterText } from "./lib/frontmatter-validator.js";
import { DISCOVERY_FIELDS, DISCOVERY_SCHEMA } from "./lib/corpus-discovery-observer.js";

async function runSundayConsolidationTest() {
  console.log("🚀 Testing Sunday Corpus Consolidation Pipeline (Issue #70)...\n");

  const fixtureBase = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-consolidation-"));
  const fixtureRoot = path.join(fixtureBase, "cogentia");
  fs.mkdirSync(fixtureRoot, { recursive: true });
  const dbPath=path.join(fixtureBase,"continuations.sqlite");
  process.env.COGENTIA_CONTINUATIONS_DB=dbPath;
  const continuationStore=createContinuationSqliteRepository({registryRoot:fixtureRoot,dbPath});
  for (const name of [
    "FractaVolta", "marenostrum", "barons-Mariani", "inseme", "Inox",
    "registre-mariani", "ubikia", "JeanHuguesRobert", "StructEnv",
  ]) {
    fs.mkdirSync(path.join(fixtureBase, name), { recursive: true });
  }

  fs.mkdirSync(path.join(fixtureBase, "extra-public", "research"), { recursive: true });
  fs.mkdirSync(path.join(fixtureBase, "Inox", "research"), { recursive: true });
  fs.writeFileSync(path.join(fixtureBase, "Inox", "research", "index.md"), "# Inox");
  fs.writeFileSync(path.join(fixtureBase, "extra-public", "research", "index.md"), "# Extra");
  const extraPrivate = path.join(fixtureBase, "private-fixture");
  fs.mkdirSync(extraPrivate);
  for (const args of [["init", "-q"], ["-c","user.name=Test","-c","user.email=test@example.invalid","commit","--allow-empty","-m","PRIVATE_FIXTURE_COMMIT"]]) {
    const r = spawnSync("git", args, { cwd: extraPrivate, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: "2026-09-19T12:00:00Z", GIT_COMMITTER_DATE: "2026-09-19T12:00:00Z" } });
    if (r.status !== 0) throw new Error(r.stderr);
  }
  const fixtureRegistry = path.join(fixtureRoot, ".cogentia.json");
  fs.writeFileSync(fixtureRegistry, JSON.stringify({
    public_corpus_portal: "https://corpus.example.org",
    repos: [
      { name: "cogentia", path: ".", branch: "main" },
      ...["FractaVolta", "marenostrum", "barons-Mariani", "inseme", "Inox", "registre-mariani", "ubikia", "JeanHuguesRobert", "StructEnv", "extra-public", "private-fixture"].map(name => ({
        name, path: "../" + name, branch: name === "Inox" ? "master" : "main",
        ...(name === "extra-public" ? { github: "example/extra-public" } : {})
      }))
    ],
    repo_policies: { "registre-mariani": { visibility: "private" }, "private-fixture": { visibility: "private" } }
  }));
  const attestationFile=path.join(fixtureBase,"origins.json");
  const fixtureConfig=JSON.parse(fs.readFileSync(fixtureRegistry,"utf8"));
  const origins={};
  function gitAt(dir,args){
    const r=spawnSync("git",args,{cwd:dir,encoding:"utf8",env:{...process.env,GIT_AUTHOR_DATE:"2026-09-19T12:00:00Z",GIT_COMMITTER_DATE:"2026-09-19T12:00:00Z"}});
    if(r.status!==0)throw Error(r.stderr);
    return r.stdout.trim();
  }
  for(const repo of fixtureConfig.repos.filter(r=>!["registre-mariani","private-fixture"].includes(r.name))){
    const dir=path.resolve(fixtureRoot,repo.path);
    const origin=repo.github||"JeanHuguesRobert/"+repo.name;
    origins[repo.name]=origin;
    gitAt(dir,["init","-q","-b",repo.branch]);
    gitAt(dir,["remote","add","origin","https://github.com/"+origin+".git"]);
    gitAt(dir,["config","user.name","Fixture"]);gitAt(dir,["config","user.email","fixture@example.invalid"]);
    fs.writeFileSync(path.join(dir,"llms.txt"),"# Existing published projection\n");
    fs.writeFileSync(path.join(dir,"llms-full.txt"),"# Existing published full projection\n");
    gitAt(dir,["add","."]);gitAt(dir,["commit","-qm","fixture published"]);
    gitAt(dir,["update-ref","refs/remotes/origin/"+repo.branch,"HEAD"]);
  }
  const oldAttestation=process.env.CORPUS_PUBLIC_ORIGINS_FILE;
  process.env.CORPUS_PUBLIC_ORIGINS_FILE=attestationFile;
  fs.writeFileSync(attestationFile,JSON.stringify({schema:"cogentia.public-origins/v1",verified_at:new Date().toISOString(),origins}));
  gitAt(path.join(fixtureBase,"FractaVolta"),["commit","--allow-empty","-qm","UNPUBLISHED_PUBLIC_REPO_SENTINEL"]);
  const discoveryFile=path.join(fixtureBase,"discovery.json");
  const discoveryWebFile=path.join(fixtureBase,"public-web.json");
  const count=n=>({requests:n,...Object.fromEntries(Object.entries(DISCOVERY_FIELDS).map(([field,keys])=>[field,Object.fromEntries(keys.map((k,i)=>[k,i===0?n:0]))]))});
  fs.writeFileSync(discoveryFile,JSON.stringify({schema:DISCOVERY_SCHEMA,updated_at:"2026-09-20T16:00:00Z",days:{
    "2026-09-07":count(7),"2026-09-13":count(4),"2026-09-20":count(999)
  },private_note:"DISCOVERY_SECRET_SENTINEL"}));
  fs.writeFileSync(discoveryWebFile,JSON.stringify({observed_at:"2026-09-20T16:00:00Z",checks:[
    {url:"https://corpus.example.org/",ok:true},{url:"https://private.invalid/DISCOVERY_SECRET_SENTINEL",ok:false}
  ]}));
  const previousDiscovery=process.env.CORPUS_DISCOVERY_STATE;
  process.env.CORPUS_DISCOVERY_STATE=discoveryFile;
  const previousRegistry = process.env.COGENTIA_REGISTRY;
  process.env.COGENTIA_REGISTRY = fixtureRegistry;
  let result;
  try {
    result = await runWeeklyConsolidation({
      root: fixtureRoot,
      now: "2026-09-20T17:42:14.761Z",
      fanOut: false, discoveryWebFile,
    });
  console.log("Consolidation Result Summary:", JSON.stringify({
    ok: result.ok,
    sprint_tag: result.sprint_tag,
    timestamp: result.timestamp,
    privacy: result.privacy,
    packets_scanned: result.packets_scanned,
  }, null, 2));

  if (!result.ok) {
    throw new Error("❌ Sunday Consolidation failed!");
  }
  if (result.sprint_tag !== "2026-W38") {
    throw new Error(`Expected deterministic W38 fixture, got ${result.sprint_tag}`);
  }

  const publicDigest = result.privacy?.public?.digest_path || result.digest_path;
  const privateDigest = result.privacy?.private?.digest_path || result.full_digest_path;
  const publicLlms = result.privacy?.public?.llms_path;
  const privateLlms = result.privacy?.private?.llms_path;

  for (const [label, p] of [
    ["public digest", publicDigest],
    ["private digest", privateDigest],
    ["public llms", publicLlms],
    ["private llms", privateLlms],
  ]) {
    if (!p || !fs.existsSync(p)) {
      throw new Error(`❌ Missing ${label}: ${p}`);
    }
  }

  const publicText = fs.readFileSync(publicDigest, "utf8");
  const privateText = fs.readFileSync(privateDigest, "utf8");
  for(const text of [publicText,privateText]){
    if(!text.includes("2026-09-07 through 2026-09-13")||!text.includes("Observed days: 2/7")||
       !text.includes("Completed requests on observed days: 11")||text.includes("DISCOVERY_SECRET_SENTINEL")||
       !text.includes("Scheduled public HTTP report: observed"))throw Error("Weekly discovery aggregate or privacy regression");
  }
  if(result.discovery?.totals?.requests!==11)throw Error("Missing structured discovery result");

  const publicLlmsText = fs.readFileSync(publicLlms, "utf8");
  const privateLlmsText = fs.readFileSync(privateLlms, "utf8");
  if(publicLlmsText!=="# Existing published projection\n"||privateLlmsText.includes("https://corpus.example.org/llms.txt")||result.public_projection.pending.length!==10||publicText.includes("UNPUBLISHED_PUBLIC_REPO_SENTINEL")||!privateText.includes("UNPUBLISHED_PUBLIC_REPO_SENTINEL"))
    throw Error("Weekly projection must forward public portal declaration without private fan-out");


  if (!fs.existsSync(path.join(fixtureRoot, "docs", "registry.json"))) {
    throw new Error("Registry must be written under the supplied root, independently of process.cwd()");
  }
  if (fs.readFileSync(path.join(fixtureBase, "FractaVolta", "llms.txt"),"utf8")!=="# Existing published projection\n") {
    throw new Error("fanOut: false must preserve sibling repository files");
  }

  // A fresh run must report observations, not replay historical milestones
  // or attribute mechanically generated prose to an unverified human author.
  for (const text of [publicText, privateText]) {
    const metadata = validateFrontmatterText(text, { strictRole: true });
    if (!metadata.valid) throw new Error(`Invalid generated metadata: ${metadata.errors.join("; ")}`);
    if (/18 tools|80 MB RAM|COP Accounting Simulator|When Cognition Became Traffic/.test(text)) {
      throw new Error("Digest repeats historical milestones or priorities without current evidence");
    }
    if (!text.includes("author: unknown\n") || !text.includes("generated_by: scripts/lib/consolidation.js\n")) {
      throw new Error("Digest must identify mechanical generation without inventing human authorship");
    }
    if (!text.includes("not verified by this pipeline")) {
      throw new Error("Empty fixture must report bounded observations and verification limits");
    }
  }

  if (publicText.length < 500) {
    throw new Error("Expected public weekly digest size > 500 bytes");
  }
  if (privateText.length < 500) {
    throw new Error("Expected private weekly digest size > 500 bytes");
  }
  if (!publicText.startsWith("---\n") || !/\nvisibility: public\n/.test(publicText)) {
    throw new Error("❌ Public digest must carry complete public frontmatter");
  }

  // A full canonical registry, not the legacy static inventory, drives both views.
  if (!result.public_projection.pins.some(p=>p.name==="Inox"&&p.branch==="master") ||
      !result.public_projection.pins.some(p=>p.origin==="example/extra-public")) throw Error("Published pins lost branch/origin");
  const emittedRegistry = JSON.parse(fs.readFileSync(path.join(fixtureRoot, "docs", "registry.json"), "utf8"));
  if (emittedRegistry.length !== 10 || emittedRegistry.find(r => r.name === "Inox")?.branch !== "master" ||
      emittedRegistry.some(r => r.name === "registre-mariani")) {
    throw new Error("Public registry must retain the full public corpus and explicit branch metadata");
  }

  // Privacy invariants
  if (/registre-mariani|private-fixture|PRIVATE_FIXTURE_COMMIT/i.test(publicText) || !privateText.includes("PRIVATE_FIXTURE_COMMIT")) {
    throw new Error("❌ Public digest must not name registre-mariani");
  }
  if (/-\s+\*\*\[registre-mariani\]\*\*/i.test(publicLlmsText)) {
    throw new Error("❌ Public llms.txt must not list registre-mariani as a repository entry");
  }
  if (!/-\s+\*\*\[registre-mariani\]\*\*/i.test(privateLlmsText)) {
    throw new Error("❌ Private llms projection must list registre-mariani");
  }
  if (!publicText.includes("0/10 repository pairs")) {
    throw new Error("❌ Public llms.txt missing privacy view banner");
  }
  if (!privateLlmsText.includes("Privacy view: **private**")) {
    throw new Error("❌ Private llms projection missing privacy view banner");
  }
  if (publicText.includes("High-Signal Downloads Ingest") && publicText.includes("📄 `")) {
    throw new Error("❌ Public digest must not list local download filenames");
  }
  if (!privateLlms.includes(`${path.sep}.cogentia${path.sep}projections`) && !privateLlms.includes("/.cogentia/projections") && !privateLlms.includes(".cogentia\\projections") && !privateLlms.includes(".cogentia/projections")) {
    throw new Error(`❌ Private llms must live under .cogentia/projections, got: ${privateLlms}`);
  }

  // Leaked projections cleaned from private repo root
  const privateRepoLlms = path.resolve(fixtureRoot, "..", "registre-mariani", "llms.txt");
  if (fs.existsSync(privateRepoLlms)) {
    const leaked = fs.readFileSync(privateRepoLlms, "utf8");
    if (leaked.includes("Generated by cogentia.js")) {
      throw new Error("❌ registre-mariani/llms.txt still contains cogentia-generated public leak");
    }
  }

  const completedId=result.consolidation_packet.split("#").at(-1);
  const nextId=result.scheduled_next_packet.split("#").at(-1);
  const trackedOutputs = [publicDigest, privateDigest, publicLlms, privateLlms,
    result.privacy.public.llms_full_path, result.privacy.private.llms_full_path,
    path.join(fixtureRoot, "docs", "registry.json")];
  const snapshot = trackedOutputs.map(file => [file, fs.readFileSync(file, "utf8"), fs.statSync(file).mtimeMs]);
  const completedRevision=continuationStore.inspect(completedId).revision;
  const nextRevision=continuationStore.inspect(nextId).revision;
  const repeat = await runWeeklyConsolidation({ root: fixtureRoot, now: "2026-09-20T18:00:00.000Z", fanOut: false });
  if (!repeat.skipped) throw new Error("Complete same-week run must skip");
  if (continuationStore.inspect(completedId).revision!==completedRevision ||
      continuationStore.inspect(nextId).revision!==nextRevision)
    throw new Error("Repeat consolidation unexpectedly changed a continuation");
  for (const [file, bytes, mtime] of snapshot) {
    if (fs.readFileSync(file, "utf8") !== bytes || fs.statSync(file).mtimeMs !== mtime) {
      throw new Error(`Repeat run rewrote ${file}`);
    }
  }
  for (const missing of [privateDigest, result.privacy.private.llms_full_path]) {
    fs.unlinkSync(missing);
    const recovered = await runWeeklyConsolidation({ root: fixtureRoot, now: "2026-09-20T18:00:00.000Z", fanOut: false });
    if (recovered.skipped || !fs.existsSync(missing)) throw new Error(`Partial output was not recovered: ${missing}`);
  }
  const incomplete=continuationStore.load(completedId);
  incomplete.execution_steps_completed=4;
  continuationStore.save(incomplete);
  const recoveredPacket = await runWeeklyConsolidation({ root: fixtureRoot, now: "2026-09-20T18:00:00.000Z", fanOut: false });
  if (recoveredPacket.skipped ||
      continuationStore.load(completedId).execution_steps_completed!==5) {
    throw new Error("Incomplete SQLite completion packet must not mask incomplete work");
  }
  const forced = await runWeeklyConsolidation({ root: fixtureRoot, now: "2026-09-20T19:00:00.000Z", force: true, fanOut: false });
  if (forced.skipped || !fs.readFileSync(publicDigest, "utf8").includes("2026-09-20T19:00:00.000Z")) {
    throw new Error("Force must regenerate a complete week");
  }
  // A modified registry must never be treated as published authority.
  const changedRegistry=JSON.parse(fs.readFileSync(fixtureRegistry,"utf8"));
  changedRegistry.repos.find(r=>r.name==="extra-public").branch="stable";
  const originalRegistry=fs.readFileSync(fixtureRegistry);
  fs.writeFileSync(fixtureRegistry,JSON.stringify(changedRegistry));
  let refused=false;
  try{await runWeeklyConsolidation({root:fixtureRoot,now:"2026-09-20T19:30:00Z",force:true});}
  catch(e){refused=String(e.message).includes("published_registry_differs_from_worktree");}
  if(!refused)throw Error("Unpublished registry should fail closed");
  fs.writeFileSync(fixtureRegistry,originalRegistry);
  const other=path.join(fixtureBase,"FractaVolta","llms.txt");
  fs.writeFileSync(other,"LOCAL_WIP_SENTINEL");
  await runWeeklyConsolidation({root:fixtureRoot,now:"2026-09-20T20:00:00Z",force:true});
  if(fs.readFileSync(other,"utf8")!=="LOCAL_WIP_SENTINEL")throw Error("Weekly run rewrote local public projection");
  // Execute the service's real CLI arguments in the isolated fixture so a
  // typo such as `corpus consolidate` cannot silently return to the timer.
  const service = fs.readFileSync(new URL("../systemd/cogentia-consolidation.service", import.meta.url), "utf8");
  const serviceCommand = service.match(/^ExecStart=(.+)$/m)?.[1].trim().split(/\s+/);
  if (!serviceCommand || serviceCommand.length < 3) throw new Error("Missing service command");
  const cli = fileURLToPath(new URL("./cogentia.js", import.meta.url));
  const invocation = spawnSync(process.execPath, [cli, ...serviceCommand.slice(2), "--at", "2026-09-20T21:00:00.000Z", "--force", "--json"], {
    cwd: fixtureRoot,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, COGENTIA_REGISTRY: path.join(fixtureRoot, ".cogentia.json") },
  });
  if (invocation.status !== 0 || !fs.readFileSync(publicDigest, "utf8").includes("2026-09-20T21:00:00.000Z")) {
    throw new Error(`Service command did not generate a weekly digest: ${invocation.stderr}`);
  }

  // Real process death in the existing producer: all W39 outputs and its
  // completion are committed, but W40 has not been materialized.
  const crashAt="2026-09-27T18:00:00.000Z";
  const completedW39="ctn_weekly_consolidation_2026-W39", nextW40="ctn_weekly_consolidation_2026-W40";
  const preload=path.join(fixtureBase,"kill-after-week-completion.mjs");
  const needle='  // 4. Auto-Schedule Next Week';
  fs.writeFileSync(preload,[
    'import {registerHooks} from "node:module";',
    'const needle='+JSON.stringify(needle)+';',
    'registerHooks({load(url,c,next){const r=next(url,c);if(!url.endsWith("/lib/consolidation.js"))return r;',
    'const s=String(r.source);if(s.split(needle).length!==2)throw Error("fixture cut no longer unique");',
    'return {...r,source:s.replace(needle,\'  process.kill(process.pid,"SIGKILL");\\n\'+needle)};}});'
  ].join("\n"));
  if(process.platform==="linux"){
    const crash=spawnSync(process.execPath,["--import",preload,cli,...serviceCommand.slice(2),"--at",crashAt,"--json"],{
      cwd:fixtureRoot,encoding:"utf8",timeout:30000,
      env:{...process.env,COGENTIA_REGISTRY:fixtureRegistry}
    });
    if(crash.error||crash.signal!=="SIGKILL")throw Error("Expected real SIGKILL: "+crash.stderr+"\n"+crash.stdout);
    const completion=continuationStore.load(completedW39);
    if(completion?.status!=="completed"||completion.execution_steps_completed!==5||
       completion.continuation_scheduled!=="CPKT-2026-W40-CONSOLIDATION"||continuationStore.load(nextW40))
      throw Error("Crash must leave completed parent and absent successor");
    const parentBefore=continuationStore.inspect(completedW39);
    const outputsW39=[
      path.join(fixtureRoot,"research/sprints/weekly_digest_2026-W39.md"),
      path.join(fixtureRoot,".cogentia/sprints/weekly_digest_full_2026-W39.md"),
      ...trackedOutputs.filter(p=>!p.includes("weekly_digest_"))
    ].map(p=>[p,fs.readFileSync(p,"utf8"),fs.statSync(p).mtimeMs]);
    const recover=async()=>runWeeklyConsolidation({root:fixtureRoot,now:"2026-09-27T19:00:00.000Z",fanOut:false});
    // Two fresh incarnations may attempt the same handoff concurrently.
    // The existing SQLite identity/CAS is sufficient; no extra lock.
    const producer=new URL("./lib/consolidation.js",import.meta.url).href;
    const resumeCode="import {runWeeklyConsolidation} from "+JSON.stringify(producer)+
      ";console.log(JSON.stringify(await runWeeklyConsolidation({root:process.cwd(),now:'2026-09-27T19:00:00.000Z',fanOut:false})));";
    const results=await Promise.all([0,1].map(async()=>JSON.parse((await promisify(execFile)(
      process.execPath,["--input-type=module","-e",resumeCode],
      {cwd:fixtureRoot,timeout:30000,env:{...process.env,COGENTIA_REGISTRY:fixtureRegistry}}
    )).stdout.trim())));
    const repaired=results.find(r=>r.successor_recovered);
    const successor=continuationStore.load(nextW40);
    if(!results.every(r=>r.ok&&r.skipped)||!repaired||repaired.next_sprint_tag!=="2026-W40"||
       successor?.status!=="active"||successor.mandate.continuation_parent!=="CPKT-2026-W39-CONSOLIDATION"||
       successor.created_at!==completion.updated_at)throw Error("Missing handoff was not recovered");
    const successorBefore=continuationStore.inspect(nextW40);
    if(successorBefore.revision!==0)throw Error("Concurrent recovery rewrote successor");
    if((await recover()).successor_recovered||
       JSON.stringify(continuationStore.inspect(nextW40))!==JSON.stringify(successorBefore))
      throw Error("Repeated recovery changed successor");
    // The existing descriptor may progress independently; never reset it.
    successor.status="dormant";
    continuationStore.save(successor);
    const advanced=continuationStore.inspect(nextW40);
    if(!(await recover()).skipped||
       JSON.stringify(continuationStore.inspect(nextW40))!==JSON.stringify(advanced))
      throw Error("Recovery reset the successor");
    if(JSON.stringify(continuationStore.inspect(completedW39))!==JSON.stringify(parentBefore))
      throw Error("Recovery rewrote completed parent");
    for(const [p,bytes,mtime] of outputsW39)
      if(fs.readFileSync(p,"utf8")!==bytes||fs.statSync(p).mtimeMs!==mtime)throw Error("Recovery rewrote "+p);
    console.log("REAL_PROCESS_DEATH_WEEKLY_SUCCESSOR_PASS: W39 unchanged, W40 created once; no output rewrite");
  }

  console.log(`\n✓ Public digest:  ${publicDigest} (${fs.statSync(publicDigest).size} bytes)`);
  console.log(`✓ Private digest: ${privateDigest} (${fs.statSync(privateDigest).size} bytes)`);
  console.log(`✓ Public llms:    ${publicLlms}`);
  console.log(`✓ Private llms:   ${privateLlms}`);

  console.log("==========================================================================");
  console.log("✅ SUNDAY CORPUS CONSOLIDATION DUAL-PRIVACY VERIFICATION PASSED (100%)");
  console.log("==========================================================================");
  } finally {
    if(oldAttestation===undefined)delete process.env.CORPUS_PUBLIC_ORIGINS_FILE;else process.env.CORPUS_PUBLIC_ORIGINS_FILE=oldAttestation;
    if (previousRegistry === undefined) delete process.env.COGENTIA_REGISTRY;
    else process.env.COGENTIA_REGISTRY = previousRegistry;
    if(previousDiscovery===undefined)delete process.env.CORPUS_DISCOVERY_STATE;
    else process.env.CORPUS_DISCOVERY_STATE=previousDiscovery;
    continuationStore.close();
    fs.rmSync(fixtureBase, { recursive: true, force: true });
  }
}

runSundayConsolidationTest().catch(err => {
  console.error("❌ Sunday Consolidation Test Failed:", err);
  process.exit(1);
});

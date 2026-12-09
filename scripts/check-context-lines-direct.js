#!/usr/bin/env node
/**
 * get_lines / health must not walk the full markdown inventory.
 */
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-direct-read-"));
const publicRepo = path.join(fixture, "fixture-public");
const privateRepo = path.join(fixture, "fixture-private");
const scopeRepo = path.join(fixture, "fixture-scope");
for (const repo of [publicRepo, privateRepo, scopeRepo]) {
  fs.mkdirSync(path.join(repo, "prompts"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".cogentiaignore"), "prompts/**\n");
  fs.writeFileSync(path.join(repo, ".cogentia-index.yaml"), "public_direct_read:\n  - prompts/allowed.md\n  - prompts/private.md\n  - prompts/hidden.md\n  - prompts/unpublished.md\n  - prompts/implicit.md\n  - prompts/alias.md\n  - prompts/glob-*.md\n");
  for (const [name, metadata] of [
    ["allowed", "visibility: public"],
    ["private", "visibility: private"],
    ["hidden", "visibility: public\npublic_presence: hidden"],
    ["unpublished", "visibility: public\npublished: false"],
    ["implicit", "title: Implicit"],
    ["unlisted", "visibility: public"],
    ["glob-test", "visibility: public"],
  ]) fs.writeFileSync(path.join(repo, "prompts", name + ".md"), "---\n" + metadata + "\n---\n# Fixture\n");
  fs.symlinkSync("allowed.md", path.join(repo, "prompts", "alias.md"));
}
// Synthetic canonical branch history: two published revisions and one
// local-only commit. A dirty working file must never be labelled as a blob.
const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const gitFixture=repo=>{
  git(repo,"init","-b","main");
  git(repo,"config","user.name","Fixture");
  git(repo,"config","user.email","fixture@example.invalid");
  git(repo,"config","commit.gpgsign","false");
};
gitFixture(publicRepo);
fs.appendFileSync(path.join(publicRepo,".cogentia-index.yaml"),"  - source.js\n  - alias.js\n");
const firstSource=Buffer.from("const value = 1;\n");
fs.writeFileSync(path.join(publicRepo,"source.js"),firstSource);
fs.writeFileSync(path.join(publicRepo,"unlisted.js"),"not allowed");
fs.writeFileSync(path.join(publicRepo,"history.md"),"---\nvisibility: private\n---\nPrivate history\n");
fs.symlinkSync("source.js",path.join(publicRepo,"alias.js"));
git(publicRepo,"add",".");git(publicRepo,"commit","-m","first");
const firstRevision=git(publicRepo,"rev-parse","HEAD");
fs.writeFileSync(path.join(publicRepo,"source.js"),"const value = 2;\n");
fs.writeFileSync(path.join(publicRepo,"history.md"),"---\nvisibility: public\n---\nPublic current\n");
git(publicRepo,"commit","-am","second");
const secondRevision=git(publicRepo,"rev-parse","HEAD");
git(publicRepo,"update-ref","refs/remotes/origin/main",secondRevision);
fs.writeFileSync(path.join(publicRepo,"source.js"),"const value = 3;\n");
git(publicRepo,"commit","-am","local only");
const localRevision=git(publicRepo,"rev-parse","HEAD");
fs.writeFileSync(path.join(publicRepo,"source.js"),"dirty worktree");
const registry = path.join(fixture, ".cogentia.json");
fs.writeFileSync(registry, JSON.stringify({ repos: [
  {name:"cogentia",path:root},
  {name:"fixture-public",path:publicRepo,visibility:"public"},
  {name:"registre-mariani",path:privateRepo,visibility:"private",public_presence:"hidden"},
  {name:"fixture-scope",path:scopeRepo,default_scope:"research"},
]}));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const daemon = spawn(process.execPath, ["scripts/cogentia.js", "daemon", "--host", "127.0.0.1", "--port", String(port)], {
  cwd: root,
  env: {
    ...process.env,
    COGENTIA_DAEMON_VIEW: "public",
    COGENTIA_REGISTRY: registry,
    COGENTIA_RATE_LIMIT_MAX: "100",
    COGENTIA_AI_ROUTER_URL: "http://127.0.0.1:9",
    COGENTIA_AI_ROUTER_TIMEOUT_MS: "1000",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let daemonLog = "";
daemon.stdout.on("data", chunk => { daemonLog += chunk; });
daemon.stderr.on("data", chunk => { daemonLog += chunk; });

try {
  await waitForHealth();
  const health1 = await timedJson("/api/context/health?quick=1");
  assert.equal(health1.body.ok, true);
  const health2 = await timedJson("/api/context/health?quick=1");
  assert.equal(health2.body.ok, true);
  assert.ok(health2.ms < 2000, `cached health should be <2s, got ${health2.ms}ms`);

  const lines = await timedJson("/api/context/lines?ref=cogentia:docs/cogentia-mcp.md&start=1&end=5");
  assert.equal(lines.body.ok, true, JSON.stringify(lines.body));
  assert.match(lines.body.source_id, /^cogentia:docs\/cogentia-mcp\.md#L1-L5$/);
  assert.ok(lines.body.text.length > 20);
  assert.ok(lines.ms < 8000, `get_lines should be <8s without inventory walk, got ${lines.ms}ms`);

  const doc = await timedJson("/api/context/doc?ref=cogentia:docs/cogentia-mcp.md");
  assert.equal(doc.body.ok, true);
  assert.equal(Object.hasOwn(doc.body.document, "full_path"), false);
  assert.ok(doc.ms < 8000, `context doc should be <8s, got ${doc.ms}ms`);

  const reviewer = await timedJson("/api/context/lines?ref=cogentia:prompts/reviewer.md&start=1&end=8");
  assert.match(reviewer.body.text, /Reviewer Prompt Contract/);
  const reviewerDoc = await timedJson("/api/context/doc?ref=cogentia:prompts/reviewer.md");
  assert.equal(reviewerDoc.body.document.index.ignored, true, "direct read must not enroll in index");
  const fixtureAllowed = await timedJson("/api/context/lines?ref=fixture-public:prompts/allowed.md&start=1&end=5");
  assert.match(fixtureAllowed.body.text, /Fixture/);
  for (const ref of [
    "cogentia:prompts/redactor.md",
    ...["private","hidden","unpublished","implicit","unlisted","alias","glob-test"].map(n=>"fixture-public:prompts/"+n+".md"),
    "registre-mariani:prompts/allowed.md",
    "fixture-scope:prompts/allowed.md",
  ]) {
    for (const route of ["doc","lines"]) {
      const denied = await fetch(base + "/api/context/" + route + "?ref=" + encodeURIComponent(ref) + "&start=1&end=5");
      assert.equal(denied.status, 404, ref + " " + route);
      assert.equal((await denied.json()).error, "document_not_found");
    }
  }

  const revUrl=(ref,revision)=>"/api/context/lines?ref="+encodeURIComponent(ref)+"&start=1&end=8&revision="+encodeURIComponent(revision);
  const oldCode=(await timedJson(revUrl("fixture-public:source.js",firstRevision))).body;
  const newCode=(await timedJson(revUrl("fixture-public:source.js",secondRevision))).body;
  assert.equal(oldCode.text,"const value = 1;\n");
  assert.equal(newCode.text,"const value = 2;\n");
  assert.equal(oldCode.revision,firstRevision);
  assert.equal(oldCode.blob_id,git(publicRepo,"rev-parse",firstRevision+":source.js"));
  assert.equal(oldCode.content_sha256,createHash("sha256").update(firstSource).digest("hex"));
  assert.equal(oldCode.source_kind,"published_git_blob");
  assert.notEqual(oldCode.source_id,newCode.source_id);
  assert.match(oldCode.github_url,new RegExp("/blob/"+firstRevision+"/"));
  assert.equal(lines.body.source_kind,"working_tree");
  assert.equal(lines.body.revision,undefined);
  const currentHistory=(await timedJson(revUrl("fixture-public:history.md",secondRevision))).body;
  assert.match(currentHistory.text,/Public current/);
  const pinnedPrompt=(await timedJson(revUrl("fixture-public:prompts/allowed.md",firstRevision))).body;
  assert.match(pinnedPrompt.text,/Fixture/);
  for(const [ref,revision] of [
    ["fixture-public:source.js",localRevision],
    ["fixture-public:unlisted.js",firstRevision],
    ["fixture-public:alias.js",firstRevision],
    ["fixture-public:history.md",firstRevision],
    ["fixture-public:prompts/private.md",firstRevision],
    ["fixture-public:prompts/unlisted.md",firstRevision],
    ["fixture-public:../fixture-private/prompts/allowed.md",firstRevision],
    ["registre-mariani:prompts/allowed.md",firstRevision],
    ["fixture-public:source.js","0".repeat(40)],
    ["fixture-public:source.js",git(publicRepo,"rev-parse",firstRevision+":source.js")],
  ]){
    const denied=await fetch(base+revUrl(ref,revision));
    assert.equal(denied.status,404,ref+" "+revision);
    assert.equal((await denied.json()).error,"document_not_found");
  }
  assert.equal((await fetch(base+revUrl("fixture-public:source.js","main"))).status,400);
  const escapeRes = await fetch(`${base}/api/context/lines?ref=${encodeURIComponent("cogentia:../FractaVolta/README.md")}&start=1&end=2`);
  const escapeBody = await escapeRes.json();
  assert.equal(escapeRes.status, 404);
  assert.equal(escapeBody.ok, false);
  assert.equal(escapeBody.error, "document_not_found");

  const privateRes = await fetch(`${base}/api/context/lines?ref=${encodeURIComponent("registre-mariani:README.md")}&start=1&end=2`);
  const privateBody = await privateRes.json();
  assert.equal(privateRes.status, 404);
  assert.equal(privateBody.ok, false);
  assert.equal(privateBody.error, "document_not_found");

  console.log(JSON.stringify({
    ok: true,
    port,
    health1_ms: health1.ms,
    health2_ms: health2.ms,
    get_lines_ms: lines.ms,
    doc_ms: doc.ms,
  }));
} finally {
  daemon.kill();
  fs.rmSync(fixture, { recursive: true, force: true });
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch(`${base}/api/context/health?quick=1`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Daemon did not start: ${daemonLog}`);
}

async function timedJson(route) {
  const t0 = Date.now();
  const response = await fetch(`${base}${route}`, { signal: AbortSignal.timeout(15000) });
  const body = await response.json();
  assert.equal(response.ok, true, JSON.stringify(body));
  return { ms: Date.now() - t0, status: response.status, body };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

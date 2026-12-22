#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "scripts", "cogentia.js");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-plan-scope-"));

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, "utf8");
}

function corpusStatus(name) {
  return [
    "---",
    `title: "Corpus Status — ${name}"`,
    "date: 2026-10-17",
    "---",
    "",
    `# Corpus Status — ${name}`,
    "",
    "## Registered Repositories",
    "<!-- BEGIN_AUTO: registered_repos -->",
    "<!-- END_AUTO: registered_repos -->",
    "",
    "## Cross-Reference Graph",
    "<!-- BEGIN_AUTO: graph -->",
    "<!-- END_AUTO: graph -->",
    "",
    "## Concepts",
    "<!-- BEGIN_AUTO: concepts -->",
    "<!-- END_AUTO: concepts -->",
    "",
    "## Concept Graph",
    "<!-- BEGIN_AUTO: concept_graph -->",
    "<!-- END_AUTO: concept_graph -->",
    "",
    "## Published",
    "<!-- BEGIN_AUTO: published -->",
    "<!-- END_AUTO: published -->",
    "",
    "## What Remains Possible",
    "<!-- BEGIN_AUTO: possibilities -->",
    "<!-- END_AUTO: possibilities -->",
    ""
  ].join("\n");
}

function index(name) {
  return [
    `# Research Index — ${name}`,
    "",
    "## Published",
    "",
    "| Title | Status |",
    "|---|---|",
    "",
    "## Open Possibilities",
    "",
    "- none",
    ""
  ].join("\n");
}

try {
  const repoA = path.join(scratch, "repo-a");
  const repoB = path.join(scratch, "repo-b");

  write(path.join(repoA, "research", "index.md"), index("repo-a"));
  write(path.join(repoB, "research", "index.md"), index("repo-b"));
  write(path.join(repoA, "research", "corpus-status.md"), corpusStatus("repo-a"));
  write(path.join(repoA, "research", "a.md"), "# A\n");
  write(
    path.join(repoB, "research", "b.md"),
    "# B\n\nSee [A](https://github.com/JeanHuguesRobert/repo-a/blob/main/research/a.md).\n"
  );
  for (const folder of [".tmp", ".local", "_tmp", "_temp", "_scratch", "tmp", "temp"]) {
    write(path.join(repoB, folder, "backup.md"),
      "# Disposable backup\n\nSee [A](https://github.com/JeanHuguesRobert/repo-a/blob/main/research/a.md).\n");
  }

  const hidden=path.join(scratch,"private-stub");
  write(path.join(hidden,"research","concepts.md"),"---\nvisibility: public\npublic_presence: full\n---\n# Concepts\n\n## PRIVATE_CONCEPT_SENTINEL\n");
  write(path.join(hidden,"research","private.md"),"---\nvisibility: public\npublic_presence: full\n---\n# PRIVATE_DOCUMENT_SENTINEL\n\nSee [A](https://github.com/JeanHuguesRobert/repo-a/blob/main/research/a.md).\n");
  const registry = path.join(scratch, ".cogentia.json");
  write(registry, JSON.stringify({
    repos: [
      { name: "repo-a", path: "./repo-a", branch: "main", github: "JeanHuguesRobert/repo-a" },
      { name: "repo-b", path: "./repo-b", branch: "main", github: "JeanHuguesRobert/repo-b" },
      { name:"private-stub",path:"./private-stub",branch:"main",visibility:"private",public_presence:"stub" }
    ]
  }, null, 2));

  const run = spawnSync(process.execPath, [
    cli,
    "corpus", "plan",
    "--repo", "repo-a",
    "--no-trails",
    "--no-backlinks",
    "--no-documents",
    "--no-readmes",
    "--include-content",
    "--json"
  ], {
    encoding: "utf8",
    env: { ...process.env, COGENTIA_REGISTRY: registry }
  });

  assert.equal(run.status, 0, `expected exit 0, got ${run.status}: ${run.stderr}`);
  const plan = JSON.parse(run.stdout);
  const status = plan.changes.find(change =>
    change.repo === "repo-a" &&
    change.path.replace(/\\/g, "/") === "research/corpus-status.md"
  );
  assert.ok(status, "repo-scoped plan should refresh repo-a corpus-status");
  assert.match(
    status.after,
    /r_repo_b\s+--?>\|1\|\s+r_repo_a/,
    "repo-scoped projection must retain cross-repo evidence from repo-b"
  );
  assert.doesNotMatch(status.after, /Disposable backup|backup\.md/,
    "temporary copies must not enter generated navigation");
  assert.equal(
    plan.changes.some(change => change.repo === "repo-b"),
    false,
    "repo scope must constrain writes to repo-a"
  );

  assert.match(status.after,/private-stub/,"public stub existence remains visible");
  assert.doesNotMatch(status.after,/PRIVATE_CONCEPT_SENTINEL|PRIVATE_DOCUMENT_SENTINEL|private-stub.blob/);
  const all=spawnSync(process.execPath,[cli,"corpus","plan","--view","private","--include-content","--json"],{encoding:"utf8",env:{...process.env,COGENTIA_REGISTRY:registry}});
  assert.equal(all.status,0,all.stderr);
  for(const change of JSON.parse(all.stdout).changes.filter(c=>c.repo!=="private-stub")){
    assert.doesNotMatch(change.after,/PRIVATE_CONCEPT_SENTINEL|PRIVATE_DOCUMENT_SENTINEL|private-stub.blob/);
  }
  // Real Git snapshot regression: unpublished edits and an internal document
  // cannot alter the published structural candidate.
  const owner=path.join(scratch,"cogentia");fs.mkdirSync(owner);
  const publishedRegistry=path.join(owner,".cogentia.json");
  const config=JSON.parse(fs.readFileSync(registry,"utf8"));
  config.public_corpus_portal="https://corpus.example.org";
  config.repos=config.repos.map(r=>({...r,path:"../"+r.name}));
  config.repos.push({name:"cogentia",path:".",branch:"main",github:"JeanHuguesRobert/cogentia"});
  write(publishedRegistry,JSON.stringify(config));
  const statusPath=path.join(repoA,"research/corpus-status.md");
  write(statusPath,status.after);
  write(path.join(repoA,"research/a.md"),"# A\n\n<!-- BEGIN_AUTO: backlinks -->\n### Backlinks\n\n*These documents link to this file:*\n- [Old title](obsolete.md)\n<!-- END_AUTO: backlinks -->\n");

  write(path.join(repoA,"research/internal.md"),"---\nvisibility: private\n---\n# Internal fixture\n");
  function gitAt(dir,args){
    const r=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);
  }
  const origins={};
  for(const name of ["repo-a","repo-b","cogentia"]){
    const dir=path.join(scratch,name);
    origins[name]="JeanHuguesRobert/"+name;
    gitAt(dir,["init","-q","-b","main"]);
    gitAt(dir,["remote","add","origin","https://github.com/"+origins[name]+".git"]);
    gitAt(dir,["config","user.name","Fixture"]);gitAt(dir,["config","user.email","fixture@example.invalid"]);
    gitAt(dir,["add","."]);gitAt(dir,["commit","-qm","fixture published"]);
    gitAt(dir,["update-ref","refs/remotes/origin/main","HEAD"]);
  }
  const attestation=path.join(scratch,"origins.json");
  write(attestation,JSON.stringify({schema:"cogentia.public-origins/v1",verified_at:new Date().toISOString(),origins}));
  const env={...process.env,COGENTIA_REGISTRY:publishedRegistry,CORPUS_PUBLIC_ORIGINS_FILE:attestation};
  const inspect=()=>{
    const r=spawnSync(process.execPath,[cli,"corpus","commit-generated","--published-structure","--repo","repo-a","--json"],{env,encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
  };
  const backlinkPlan=()=>{
    const r=spawnSync(process.execPath,[cli,"corpus","commit-generated","--published-backlinks","--repo","repo-a","--json"],{env,encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
  };
  const initialBacklinks=backlinkPlan();
  assert.equal(initialBacklinks.mode,"published_graph");
  assert.equal(initialBacklinks.summary.ready,1,JSON.stringify(initialBacklinks.summary));
  assert.equal(initialBacklinks.files[0].path,"research/a.md");
  assert.equal(initialBacklinks.files[0].additions,1);
  assert.equal(initialBacklinks.files[0].removals,1);
  const initial=inspect();
  assert.equal(initial.summary.ready,1,JSON.stringify(initial.summary)+JSON.stringify(initial.files));
  write(path.join(repoB,"research/b.md"),"# Unpublished title\n");
  write(path.join(repoB,"research/unpublished.md"),"# Unpublished extra document\n");
  write(path.join(hidden,"research/concepts.md"),"# Concepts\n## Changed private concept\n");
  const againBacklinks=backlinkPlan();
  assert.equal(againBacklinks.files[0].candidate_sha256,initialBacklinks.files[0].candidate_sha256);
  const again=inspect();
  assert.equal(again.documents,initial.documents);
  assert.equal(again.files[0].candidate_sha256,initial.files[0].candidate_sha256);
  const working=spawnSync(process.execPath,[cli,"corpus","plan","--repo","repo-a","--json"],{env,encoding:"utf8"});
  assert.equal(working.status,0,working.stderr);
  assert.ok(!JSON.parse(working.stdout).changes.some(x=>x.type==="corpus-status"||x.type==="documents"||x.type==="backlinks"));
  console.log("ok - published structural projection ignores worktree and private evidence");
  console.log("ok - repo-scoped plan keeps full-corpus evidence while constraining writes");
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

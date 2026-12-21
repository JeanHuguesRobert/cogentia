// 2026-11-27 — GPT-6.2 under JHR. Exercise projections in isolation.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { emitStaticProjection, renderStaticProjection } from "./lib/navigation.js";
import { normalizeRegistryContext } from "./lib/registry-context.js";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-projection-test-"));
try {
  const root = path.join(base, "registry");
  fs.mkdirSync(root);
  const repos = [
    { name: "cogentia", path: "../cogentia", branch: "main", visibility: "public" },
    { name: "barons-Mariani", path: "../barons-Mariani", branch: "main", visibility: "public" },
    { name: "profile-fixture", path: ".", branch: "main", kind: "entry_point", visibility: "public", navigation: { canonical_reading_path: ["PURPOSE.md", "README.md", "PURPOSE.md", "MISSING.md", "PRIVATE.md", "ESCAPE.md", "../outside.md"] } },
    { name: "Inox", path: "../Inox", branch: "master", visibility: "public" },
    { name: "private-fixture", path: "../private-fixture", branch: "main", visibility: "private" },
  ];
  for (const repo of repos) {
    const dir = path.resolve(root, repo.path, "research");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.md"), "# Fixture");
  }
  fs.writeFileSync(path.join(base, "cogentia", "research", "informational_gravity.md"), "COGENTIA_CANONICAL_SENTINEL");
  fs.writeFileSync(path.join(base, "barons-Mariani", "research", "potentics.md"), "POTENTICS_CANONICAL_SENTINEL");
  // Wrong-root copies must not shadow canonical sources.
  fs.mkdirSync(path.join(root, "research"), { recursive: true });
  fs.writeFileSync(path.join(root, "research", "potentics.md"), "WRONG_ROOT_SENTINEL");
  const publicDoc = "---\nvisibility: public\n---\n# Public orientation\n";
  fs.writeFileSync(path.join(root, "PURPOSE.md"), publicDoc);
  fs.writeFileSync(path.join(root, "README.md"), publicDoc);
  fs.writeFileSync(path.join(root, "PRIVATE.md"), "---\nvisibility: private\n---\n");
  fs.writeFileSync(path.join(base, "outside.md"), publicDoc);
  fs.symlinkSync(path.join(base, "outside.md"), path.join(root, "ESCAPE.md"));
  const ctx = normalizeRegistryContext({ repos, public_corpus_portal: "https://corpus.example.org" }, path.join(root, ".cogentia.json"));
  const result = emitStaticProjection(ctx, [], { fanOut: true });
  assert.equal(result.ok, true);
  assert.equal(result.repos_listed, 4);
  const index = fs.readFileSync(result.llms_path, "utf8");
  const full = fs.readFileSync(result.llms_full_path, "utf8");
  assert.ok(index.indexOf("## Corpus purpose and reading paths") < index.indexOf("## Repositories & Canonical Entry Points"));
  assert.ok(index.indexOf("profile-fixture/PURPOSE.md") < index.indexOf("profile-fixture/README.md"));
  assert.equal((index.match(/profile-fixture\/PURPOSE\.md/g) || []).length, 1);
  assert.doesNotMatch(index, /MISSING\.md|PRIVATE\.md|ESCAPE\.md|outside\.md/);
  assert.match(index, /Inox\/blob\/master\/research\/index\.md/);
  assert.doesNotMatch(index, /private-fixture|Inox\/blob\/main/);
  for (const text of [index, full]) {
    assert.match(text, /https:\/\/corpus\.example\.org\/llms\.txt/);
    assert.match(text, /https:\/\/corpus\.example\.org\/contribuer/);
  }
  const privateResult = emitStaticProjection(ctx, [], { view: "private", fanOut: false });
  assert.doesNotMatch(fs.readFileSync(privateResult.llms_path, "utf8"), /corpus\.example\.org/);
  assert.doesNotMatch(fs.readFileSync(privateResult.llms_full_path, "utf8"), /corpus\.example\.org/);
  assert.match(full, /COGENTIA_CANONICAL_SENTINEL/);
  assert.match(full, /POTENTICS_CANONICAL_SENTINEL/);
  assert.doesNotMatch(full, /WRONG_ROOT_SENTINEL/);
  assert.equal(fs.readFileSync(path.join(base, "Inox", "llms.txt"), "utf8"), index);
  assert.equal(fs.existsSync(path.join(base, "private-fixture", "llms.txt")), false);
  const published = renderStaticProjection(ctx,{admittedNames:new Set(["cogentia","profile-fixture"]),
    readPublished:(repo,file)=>repo==="cogentia"&&file==="research/informational_gravity.md"?"PUBLISHED_ONLY_SENTINEL":null});
  assert.match(published.fullContent,/PUBLISHED_ONLY_SENTINEL/);
  assert.doesNotMatch(published.fullContent,/COGENTIA_CANONICAL_SENTINEL|POTENTICS_CANONICAL_SENTINEL/);
  assert.doesNotMatch(published.content,/barons-Mariani|profile-fixture\/PURPOSE.md|private-fixture/);
  assert.equal(fs.readFileSync(path.join(root,"llms-full.txt"),"utf8"),full);
  console.log("Static projection: canonical sources, branches, isolation and privacy PASS");
} finally {
  fs.rmSync(base, { recursive: true, force: true });
}

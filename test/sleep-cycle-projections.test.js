import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collapseConformingProjections } from "../scripts/lib/corpus-sleep-cycle/pair-sampler.js";

test("projection lineage is not inferred from equal content", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "projection-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const mk = (id, body) => {
    const fullPath = path.join(root, String(fs.readdirSync(root).length));
    fs.writeFileSync(fullPath, body);
    return { id, relPath: id, fullPath };
  };
  const source = mk("inseme/packages/brique-ophelia/public/a.md", "same");
  const copy = mk("inseme/apps/cyrnea/public/briques/ophelia/a.md", "same");
  const drift = mk("inseme/apps/oleole/public/briques/ophelia/a.md", "changed");
  const independent = mk("inseme/research/a.md", "same");
  const orphan = mk("inseme/apps/cyrnea/public/briques/ophelia/b.md", "same");
  const docs = [source, copy, drift, independent, orphan], events = [];
  assert.deepEqual(collapseConformingProjections(docs, () => false, e => events.push(e), { ophelia: "packages/brique-ophelia/public" }), [source, drift, independent, orphan]);
  assert.deepEqual(events.map(e => e.status), ["exact", "drift", "orphan"]);
  assert.deepEqual(collapseConformingProjections(docs, () => true, () => assert.fail("preempted")), docs);
});

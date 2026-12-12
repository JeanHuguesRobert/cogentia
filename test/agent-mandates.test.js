import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../scripts/cogentia.js", import.meta.url));
const canonical = "https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.shared.md";

test("agent mandates verifies parsed shared references, not textual substrings", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-mandates-test-"));
  try {
    const cases = {
      cogentia: `---\nshared_instructions: "${canonical}"\n---\n`,
      unquoted: `---\nshared_instructions: ${canonical}\n---\n`,
      singlequoted: `---\nshared_instructions: '${canonical}'\n---\n`,
      relative: "---\nshared_instructions: ../cogentia/instructions/AGENTS.shared.md\n---\n",
      misleading: `---\ntitle: example\n---\nshared_instructions: ${canonical}\n`,
      wrong: `---\nshared_instructions: ${canonical}.wrong\n---\n`,
      malformed: `---\nshared_instructions: ${canonical}\ninvalid: [\n---\n`,
    };
    fs.mkdirSync(path.join(root, "cogentia", "instructions"), { recursive: true });
    fs.writeFileSync(path.join(root, "cogentia", "instructions", "AGENTS.shared.md"), "# shared\n");
    for (const [name, content] of Object.entries(cases)) {
      fs.mkdirSync(path.join(root, name), { recursive: true });
      fs.writeFileSync(path.join(root, name, "AGENTS.md"), content);
    }
    const registry = path.join(root, ".cogentia.json");
    fs.writeFileSync(registry, JSON.stringify({ repos: Object.keys(cases).map(name => ({ name, path: name })) }));
    const result = spawnSync(process.execPath, [cli, "agent", "mandates", "verify", "--json"], {
      encoding: "utf8", env: { ...process.env, COGENTIA_REGISTRY: registry },
    });
    assert.equal(result.error, undefined);
    const parsed = JSON.parse(result.stdout);
    assert.deepEqual(parsed.missing, []);
    assert.deepEqual(parsed.missing_shared_reference.map(x => x.repo).sort(), ["malformed", "misleading", "wrong"]);
    assert.equal(parsed.ok, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

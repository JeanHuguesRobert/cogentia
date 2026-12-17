import { test } from "node:test";
import assert from "node:assert/strict";
import { extractFrontmatter, validateFrontmatter } from "../scripts/lib/frontmatter-validator.js";
import {
  inferDocumentKind,
  classifyDocumentForFrontmatter,
  explicitDocumentRole,
  explicitNavigationKind,
  explicitAdaptedRole,
  proceduralReferenceKind,
} from "../scripts/lib/document-classifier.js";

// ============================================================================
// cogentia#179 Fixture 1: Nested-YAML frontmatter with provenance.derived_from
// ============================================================================
test("cogentia#179: nested YAML frontmatter with provenance.derived_from as array parses and validates", () => {
  const docText = `---
title: "Hardened Capability Router Specification"
author: "Agent JHN"
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: "2026-09-18"
status: "draft"
license: "CC BY-SA 4.0"
language: "en"
document_role: "derived"
document_kind: "spec"
update_policy: "UP-DEFAULT-REVIEWED"
provenance:
  origin_type: "conversation"
  origin_repository: "cogentia"
  origin_ref: "main"
  origin_date: "2026-09-18"
  derived_from:
    - "docs/host_fs_desktop_commander.md"
    - "docs/cogentia-mcp.md"
review:
  status: "unreviewed"
  reviewed_by: []
---

# Specification Content

Details here.
`;

  const extracted = extractFrontmatter(docText);
  assert.equal(extracted.present, true);
  assert.equal(extracted.attempted, true);
  assert.equal(extracted.error, null);
  assert.ok(extracted.data);
  assert.equal(extracted.data.title, "Hardened Capability Router Specification");
  assert.equal(extracted.data.document_role, "derived");

  // Verify nested provenance structure
  assert.ok(extracted.data.provenance);
  assert.equal(extracted.data.provenance.origin_type, "conversation");
  assert.ok(Array.isArray(extracted.data.provenance.derived_from));
  assert.deepEqual(extracted.data.provenance.derived_from, [
    "docs/host_fs_desktop_commander.md",
    "docs/cogentia-mcp.md",
  ]);

  // Verify validation passes without schema error
  const validation = validateFrontmatter(extracted.data);
  assert.equal(validation.valid, true, `Validation failed: ${validation.errors.join("; ")}`);
});

test("cogentia#179: provenance.derived_from as non-array string produces clear validation error", () => {
  const invalidData = {
    title: "Bad Derived Doc",
    date: "2026-09-18",
    status: "working",
    document_role: "derived",
    document_kind: "spec",
    provenance: {
      origin_type: "conversation",
      derived_from: "docs/single-source.md", // Invalid: string instead of array
    },
    review: {
      status: "unreviewed",
    },
  };

  const validation = validateFrontmatter(invalidData);
  assert.equal(validation.valid, false);
  assert.ok(
    validation.errors.some(err => err.includes("provenance.derived_from") && err.includes("array")),
    `Expected array error on provenance.derived_from, got: ${validation.errors.join("; ")}`
  );
});

// ============================================================================
// cogentia#179 Fixture 2: .cogentia/issues/** kind classification
// ============================================================================
test("cogentia#179: .cogentia/issues/** paths infer issue_packet kind with strong confidence and source role", () => {
  const sampleIssueDocs = [
    { repo: "cogentia", rel: ".cogentia/issues/192.md", title: "Hardening host.fs" },
    { repo: "cogentia", rel: ".cogentia/issues/owner-repo/issue-00179.md", title: "Test suite issue" },
    { repo: "inseme", rel: "subfolder/.cogentia/issues/001.md", title: "Nested issue packet" },
  ];

  for (const doc of sampleIssueDocs) {
    const kindInfo = inferDocumentKind(doc);
    assert.equal(kindInfo.kind, "issue_packet", `Expected issue_packet for ${doc.rel}`);
    assert.equal(kindInfo.rule, "issue-packet");
    assert.equal(kindInfo.confidence, "strong");
    assert.equal(kindInfo.role, "source");

    const fullClass = classifyDocumentForFrontmatter(doc);
    assert.equal(fullClass.document_kind, "issue_packet");
    assert.equal(fullClass.document_role, "source");
    assert.equal(fullClass.confidence, "strong");
  }
});

test("cogentia#179: explicit document_kind: issue_packet infers issue_packet even if path is outside .cogentia/issues", () => {
  const doc = {
    repo: "cogentia",
    rel: "external/packets/custom-issue.md",
    title: "Custom issue packet",
    frontmatter: {
      document_kind: "issue_packet",
    },
  };

  const kindInfo = inferDocumentKind(doc);
  assert.equal(kindInfo.kind, "issue_packet");
  assert.equal(kindInfo.rule, "issue-packet");
  assert.equal(kindInfo.confidence, "strong");
  assert.equal(kindInfo.role, "source");
});

// ============================================================================
// Explicit Document Role extraction regression
// ============================================================================
test("explicitDocumentRole distinguishes canonical roles from legacy free text", () => {
  assert.equal(explicitDocumentRole({ document_role: "source" }), "source");
  assert.equal(explicitDocumentRole({ document_role: "operational" }), "operational");
  assert.equal(explicitDocumentRole({ document_role: "derived temporal map" }), ""); // legacy free-text, not canonical
  assert.equal(explicitDocumentRole({ corpus_role: "template" }), "template");
  assert.equal(explicitDocumentRole({ role: "index" }), "index");
  assert.equal(explicitDocumentRole({}), "");
});

// CALC-P2: authoritative navigation kind, without overwriting existing roles.
test("explicit navigation kinds are shared, bounded role evidence",()=>{
 for(const document_kind of ["project-index","living-book-magazine-index","chronology-index","issue-index"]){
  const frontmatter={document_kind,document_role:"project"};
  assert.equal(explicitNavigationKind(frontmatter).role,"index");
  assert.equal(classifyDocumentForFrontmatter({rel:"projects/x/README.md",frontmatter}).document_role,"index");
 }
 for(const fm of [{document_kind:"project-index",document_role:"source"},{document_kind:"project-index",corpus_role:"operational"},{document_kind:"project-index",sovereign_status:"latent"},{document_kind:"project-index",derived_from:["source.md"]},{document_kind:"project-index",redirect_to:"new.md"},{document_kind:"working-note"}])assert.equal(explicitNavigationKind(fm),null);
});

// CALC-P2: semantic contract precedes an accidental vocabulary gap.
test("adapted is canonical in frontmatter, and projects to derived without rewriting the declaration",()=>{
 const frontmatter={document_role:"adapted",document_kind:"living-book-magazine-item"};
 assert.equal(explicitDocumentRole(frontmatter),"adapted");
 assert.equal(explicitAdaptedRole(frontmatter),true);
 assert.equal(inferDocumentKind({rel:"projects/x/magazine/a.md",frontmatter}).role,"derived");
 assert.equal(classifyDocumentForFrontmatter({rel:"projects/x/magazine/a.md",frontmatter}).document_role,"adapted");
 assert.ok(!validateFrontmatter(frontmatter,null,{strictRole:true}).errors.some(e=>e.includes("Non-canonical document_role")));
 for(const fm of [{document_role:"adapted",corpus_role:"source"},{document_role:"adapted",sovereign_status:"actual"},{document_role:"adapted",redirect_to:"new.md"},{document_role:"adapted hypothesis"}])assert.equal(explicitAdaptedRole(fm),false);
 assert.equal(explicitNavigationKind({document_role:"adapted",document_kind:"project-index"}),null);
});
test("reviewed procedural references stay narrow and respect explicit source and derived roles",()=>{
 const doc={repo:"barons-Mariani",rel:"projects/example/editorial-architecture.md",frontmatter:{document_role:"editorial-architecture",document_kind:"working-note"}};
 assert.equal(proceduralReferenceKind(doc).role,"index");
 for(const frontmatter of [{document_role:"source"},{document_role:"derived"},{document_role:"adapted"},{document_role:"editorial-architecture",derived_from:["source.md"]},{}])assert.equal(proceduralReferenceKind({...doc,frontmatter}),null);
 assert.equal(proceduralReferenceKind({...doc,rel:"projects/example/architecture.md"}),null);
 assert.equal(proceduralReferenceKind({repo:"cogentia",rel:"scripts/README.md"}).role,"index");
 assert.equal(proceduralReferenceKind({repo:"other",rel:"scripts/README.md"}),null);
 assert.equal(proceduralReferenceKind({repo:"cogentia",rel:"scripts/fixtures/README.md"}),null);
 assert.equal(proceduralReferenceKind({repo:"cogentia",rel:"skills/demo/SKILL.md",frontmatter:{schema:"cogentia.agent_skill/v1"}}).role,"index");
 assert.equal(proceduralReferenceKind({repo:"cogentia",rel:"skills/demo/SKILL.md",frontmatter:{schema:"other"}}),null);
});

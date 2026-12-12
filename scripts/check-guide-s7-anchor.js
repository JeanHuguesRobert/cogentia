#!/usr/bin/env node
/**
 * Deterministic unit test for stripS7AnchorLabel (operium#45 regression:
 * a section label appended to a canonical path/URL leaked into visible
 * Guide citations as a malformed source_id and broken GitHub URL).
 */

import assert from "node:assert/strict";
import { stripS7AnchorLabel, pinnedGuideProvenanceRef, fetchPinnedGuideProvenance } from "./lib/guide-s7-anchor.js";

function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

test("strips a trailing section label from a relative path", () => {
  assert.equal(
    stripS7AnchorLabel("barons-Mariani/research/second_method.md (Rule 0 + Five Rules)"),
    "barons-Mariani/research/second_method.md",
  );
});

test("strips a trailing section label from a full GitHub URL", () => {
  assert.equal(
    stripS7AnchorLabel(
      "https://github.com/JeanHuguesRobert/cogentia/blob/main/barons-Mariani/research/second_method.md (Rule 0 + Five Rules)",
    ),
    "https://github.com/JeanHuguesRobert/cogentia/blob/main/barons-Mariani/research/second_method.md",
  );
});

test("leaves a clean path unchanged", () => {
  assert.equal(stripS7AnchorLabel("research/DHITL.md"), "research/DHITL.md");
});

test("handles empty and nullish input", () => {
  assert.equal(stripS7AnchorLabel(""), "");
  assert.equal(stripS7AnchorLabel(null), "");
  assert.equal(stripS7AnchorLabel(undefined), "");
});

test("does not touch parentheses that are not a trailing label", () => {
  assert.equal(
    stripS7AnchorLabel("research/notes (draft).md"),
    "research/notes (draft).md",
  );
});

const revision = "a".repeat(40);
const url = "https://github.com/owner/example/blob/" + revision + "/identity/INTENT_KERNEL.md#L81-L104";
const orientation = value => "---\nvisibility: public\ndocument_function: orientation\nprovenance:\n  derived_from:\n    - " + value + "\n---\n# Orientation\n";
const ref = pinnedGuideProvenanceRef(orientation(url));
test("only bounded explicitly versioned public orientation provenance is followed", () => {
  assert.deepEqual(ref, {repo:"example",path:"identity/INTENT_KERNEL.md",revision,start:81,end:104,url});
  for (const bad of [url.replace(revision,"main"),url.replace("L104","L500"),url.replace("identity/","../"),url.replace("github.com","example.invalid")])
    assert.equal(pinnedGuideProvenanceRef(orientation(bad)),null);
  assert.equal(pinnedGuideProvenanceRef(orientation(url).replace("visibility: public","visibility: private")),null);
  assert.equal(pinnedGuideProvenanceRef(orientation(url).replace("function: orientation","function: source")),null);
});
const source_id = "example:identity/INTENT_KERNEL.md@" + revision + "#L81-L104";
const receipt = { ok:true, view:"public", source_kind:"published_git_blob",revision,source_id,github_url:url,start_line:81,end_line:104,text:"Original declaration." };
let reads = 0;
const readLines = async args => { reads++; assert.deepEqual(args,{ref:"example:identity/INTENT_KERNEL.md",revision,start:81,end:104}); return receipt; };
assert.equal(await fetchPinnedGuideProvenance(ref,{readLines,allowed:()=>false}),null);
assert.equal(reads,0);
const found=await fetchPinnedGuideProvenance(ref,{readLines,allowed:()=>true});
assert.equal(found.source.source_id,source_id);
assert.equal(found.context.text,"Original declaration.");
assert.equal(reads,1);
for (const bad of [{...receipt,view:"private"},{...receipt,github_url:url.replace("owner/","other/")},{...receipt,revision:"b".repeat(40)},{...receipt,text:""},{...receipt,end_line:103}]) {
  assert.equal(await fetchPinnedGuideProvenance(ref,{readLines:async()=>bad,allowed:()=>true}),null);
}
console.log("ok - immutable public provenance receipt and profile boundary");

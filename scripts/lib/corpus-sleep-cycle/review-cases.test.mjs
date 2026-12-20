import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {SleepCycleReviewQueue,projectReviewCases,isHistoricalTestSignal} from "./review-queue.js";
const a={path:"repo/a.md",revision:"r1",blob:"a1"},b={path:"repo/b.md",revision:"r2",blob:"b1"};
const signal=(id,change={})=>({id,signal_kind:"duplication",method:"ngram_paragraph_similarity",finding:"overlap",doc_a:a,doc_b:b,confidence:.95,review_status:"pending_review",provenance:{run_id:"run1"},...change});
test("group by exact pair and version, preserve raw observations and independent decisions",()=>{
 const root=mkdtempSync(join(tmpdir(),"sleep-cases-"));
 try{
  const q=new SleepCycleReviewQueue({root});
  const oldA={path:a.path},oldB={path:b.path};
  q.appendSignals([signal("one"),signal("two",{doc_a:b,doc_b:a,finding:"another paragraph"}),signal("new-version",{doc_a:{...a,blob:"a2"}}),
   signal("legacy1",{doc_a:oldA,doc_b:oldB}),signal("legacy2",{doc_a:oldA,doc_b:oldB}),signal("legacy3",{doc_a:oldA,doc_b:oldB,provenance:{run_id:"run2"}}),
   signal("nondup",{signal_kind:"missing_link"})]);
  const original=readFileSync(q.queueFile);
  let p=q.projectReviewCases();
  assert.equal(p.cases.length,5);assert.equal(p.cases[0].observation_count,2);assert.equal(p.cases[0].distinct_findings,2);
  assert.equal(p.cases.filter(c=>c.evidence_basis==="pinned_documents").length,2);
  q.recordReviewDecision("one",{decision:"accepted"});
  p=q.projectReviewCases();assert.equal(p.accepted_nonfixture_count,1);
  assert.equal(p.cases[0].observation_count,1);assert.equal(p.cases[0].observations[0].id,"two");
  assert.deepEqual(readFileSync(q.queueFile),original);assert.equal(q.getQueueStats().total_signals,7);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test("exact historical test artifacts remain traceable but are not accepted learning",()=>{
 const fixture={id:"sig_test_dummy_1793400947973_rft4",method:"test_harness",provenance:{run_id:"test"},
  signal_kind:"possible_contradiction",finding:"Synthetic test contradiction",
  doc_a:{id:"a",path:"a.md",excerpt:"excerpt A"},doc_b:{id:"b",path:"b.md",excerpt:"excerpt B"},review_status:"accepted"};
 assert.equal(isHistoricalTestSignal(fixture),true);
 assert.equal(isHistoricalTestSignal({...fixture,doc_a:a}),false);
 const p=projectReviewCases([fixture,signal("genuine",{review_status:"accepted"})]);
 assert.equal(p.fixture_count,1);assert.equal(p.accepted_nonfixture_count,1);assert.equal(p.cases.length,0);
});

test("Inseme generated outputs are not sampled as second sources in local mode",async()=>{
 const {discoverCorpusDocuments}=await import("./pair-sampler.js");
 const root=mkdtempSync(join(tmpdir(),"sleep-source-projection-"));
 try{
  const owner=join(root,"cogentia");mkdirSync(owner);
  const add=relative=>{
   const full=join(root,relative);
   mkdirSync(join(full,".."),{recursive:true});
   writeFileSync(full,"# Fixture\n\nA real source document for the local discovery test.\n");
  };
  add("inseme/apps/platform/public/docs/conseils/source.md");
  add("inseme/apps/platform/dist-jhn/docs/conseils/source.md");
  add("inseme/apps/platform/dist-fracta-preview/docs/conseils/source.md");
  add("inseme/other/dist-jhn/legitimate.md");
  add("cogentia/research/dist-jhn/legitimate.md");
  const docs=discoverCorpusDocuments({root:owner,view:"public"});
  const ids=docs.map(d=>d.id);
  assert.ok(ids.includes("inseme/apps/platform/public/docs/conseils/source.md"));
  assert.ok(!ids.includes("inseme/apps/platform/dist-jhn/docs/conseils/source.md"));
  assert.ok(!ids.includes("inseme/apps/platform/dist-fracta-preview/docs/conseils/source.md"));
  assert.ok(ids.includes("inseme/other/dist-jhn/legitimate.md"));
  assert.ok(ids.includes("cogentia/research/dist-jhn/legitimate.md"));
 }finally{rmSync(root,{recursive:true,force:true})}
});

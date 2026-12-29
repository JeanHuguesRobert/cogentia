import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {planAffectedTests,runAffectedTests} from "./calculette-test-impact.js";

test("Git/Janus selects direct, indirect, changed and former dependents without switching the checkout",()=>{
 const root=mkdtempSync(path.join(tmpdir(),"calculette-impact-"));
 const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
 const write=(file,source)=>{mkdirSync(path.dirname(path.join(root,file)),{recursive:true});writeFileSync(path.join(root,file),source)};
 const commit=message=>{git("add","-A");git("commit","-qm",message);return git("rev-parse","HEAD")};
 try{
  git("init","-q");git("config","user.name","Fixture");git("config","user.email","fixture@example.invalid");git("remote","add","origin",root);
  write("lib/core.mjs","export const x=1;\n");
  write("lib/wrapper.mjs","export {x} from './core.mjs';\n");
  write("lib/direct.test.mjs","import {x} from './core.mjs';\nimport assert from 'node:assert/strict';\nassert.ok(x);\n");
  write("lib/indirect.test.mjs","import {x} from './wrapper.mjs';\nimport assert from 'node:assert/strict';\nassert.ok(x);\n");
  write("lib/other.test.mjs","import assert from 'node:assert/strict';\nassert.ok(true);\n");
  write("lib/changed.test.mjs","import assert from 'node:assert/strict';\nassert.ok(true);\n");
  const base=commit("base");
  write("lib/core.mjs","export const x=2;\n");
  write("lib/wrapper.mjs","export const x=2;\n");
  write("lib/changed.test.mjs","import assert from 'node:assert/strict';\nassert.equal(2,2);\n");
  const head=commit("change");
  const plan=planAffectedTests({root,base,head});
  assert.equal(plan.status,"planned");
  assert.deepEqual(plan.changed,["lib/changed.test.mjs","lib/core.mjs","lib/wrapper.mjs"]);
  assert.deepEqual(plan.candidates.map(c=>c.file),["lib/changed.test.mjs","lib/direct.test.mjs","lib/indirect.test.mjs"]);
  assert.ok(plan.candidates.find(c=>c.file==="lib/indirect.test.mjs").paths.some(p=>p.changed==="lib/core.mjs"&&p.path.includes("lib/wrapper.mjs")));
  assert.equal(planAffectedTests({root,base,head,depth:1}).candidates.find(c=>c.file==="lib/indirect.test.mjs").paths.some(p=>p.changed==="lib/core.mjs"),false);
  assert.equal(planAffectedTests({root,base:"not-a-ref"}).status,"unknown");
  const receipt=runAffectedTests({root,plan});
  assert.equal(receipt.status,"completed",receipt.stderr);
  assert.match(receipt.stdout,/pass 3/);
  write("lib/core.mjs","export const x=99;\n");
  assert.equal(runAffectedTests({root,plan}).reason,"requires_clean_matching_head");
  assert.deepEqual(planAffectedTests({root,base,head}),plan);
  git("restore","lib/core.mjs");
  const later=commitOrChange();
  function commitOrChange(){write("lib/core.mjs","export const x=3;\n");return commit("later")}
  assert.notEqual(head,later);
  assert.equal(runAffectedTests({root,plan}).reason,"requires_clean_matching_head");
  assert.equal(planAffectedTests({root,base:head,head:later}).candidates.some(c=>c.file==="lib/indirect.test.mjs"),false);
  assert.equal(git("rev-parse","HEAD"),later);
 }finally{rmSync(root,{recursive:true,force:true})}
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { wipInventory, wipCompare, wipSweep, summarizeWipSignals } from "./wip-inventory.js";
function git(repo,...args){return execFileSync("git",["-C",repo,...args],{encoding:"utf8"}).trim();}
test("inventory shows noncanonical refs, stash and dirty files invisible to git status",()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"wip-309-"));
 const repo=path.join(root,"sample");fs.mkdirSync(repo);
 try {
  git(repo,"init","-q","-b","main");
  git(repo,"config","user.name","Fixture");git(repo,"config","user.email","fixture@example.invalid");
  fs.writeFileSync(path.join(repo,"a.txt"),"base\n");
  git(repo,"add","a.txt");git(repo,"commit","-qm","base");
  git(repo,"remote","add","origin",repo);
  git(repo,"update-ref","refs/remotes/origin/main","HEAD");
  git(repo,"branch","hidden");
  git(repo,"checkout","-q","hidden");
  fs.writeFileSync(path.join(repo,"a.txt"),"changed\n");
  git(repo,"commit","-qam","hidden work");
  git(repo,"checkout","-q","main");
  fs.writeFileSync(path.join(repo,"scratch.txt"),"unique WIP");
  git(repo,"stash","push","-u","-qm","untracked work");
  fs.writeFileSync(path.join(repo,"local.txt"),"untracked");
  fs.writeFileSync(path.join(repo,"a.txt"),"unstaged\n");
  const inv=wipInventory({root,machine:"fixture"});
  assert.equal(inv.repositories.length,1);
  const r=inv.repositories[0];
  assert.equal(inv.machine,"fixture");
  assert.ok(r.comparisons.find(x=>x.ref==="refs/heads/hidden" && x.ahead===1));
  assert.equal(r.stashes.length,1);
  assert.deepEqual(r.untracked,["local.txt"]);
  assert.deepEqual(r.unstaged,["a.txt"]);
  git(repo,"update-ref","refs/remotes/origin/old-deleted-branch","hidden");
  git(repo,"update-ref","refs/cognitive-backup/retained/fixture","hidden");
  const sweep=wipSweep({root});assert.equal(sweep.summary.status,"review_needed");
  assert.equal(sweep.summary.local_branches,1);assert.equal(sweep.summary.stashes,1);
  assert.equal(sweep.summary.dirty_checkouts,1);assert.equal(sweep.authorizes_cleanup,false);
  assert.doesNotMatch(JSON.stringify(sweep),/scratch.txt|local.txt|a.txt|untracked work/);
  const cmp=wipCompare({repo,ref:"hidden"});
  assert.equal(cmp.structural.ahead,1);
  assert.equal(cmp.structural.behind,0);
  assert.equal(cmp.semantic.status,"not_assessed");
  assert.equal(cmp.structural.patch_equivalence.length,1);
  assert.equal(cmp.structural.patch_equivalence[0].equivalent,false);
  assert.equal(git(repo,"status","--porcelain").includes("hidden"),false);
  assert.equal(git(repo,"status","--porcelain").includes("scratch.txt"),false);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});
test("missing root is reported, not silently treated as empty inventory",()=>{
 const root=path.join(os.tmpdir(),"nonexistent-wip-309-"+process.pid);
 const report=wipInventory({root});
 assert.ok(report.discovery_errors.includes("root_missing"));
});


test("inventory follows registered symlink repos and external worktrees once",()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"wip-309-linked-"));
 const root=path.join(temp,"registry"),repo=path.join(temp,"actual repo"),external=path.join(temp,"outside worktree");
 fs.mkdirSync(root);fs.mkdirSync(repo);
 try {
  git(repo,"init","-q","-b","main");
  git(repo,"config","user.name","Fixture");git(repo,"config","user.email","fixture@example.invalid");
  fs.writeFileSync(path.join(repo,"a.txt"),"base\n");git(repo,"add","a.txt");git(repo,"commit","-qm","base");
  fs.symlinkSync(repo,path.join(root,"alias"),"junction");fs.symlinkSync(repo,path.join(root,"second-alias"),"junction");
  git(repo,"worktree","add","--detach",external,"HEAD");
  fs.writeFileSync(path.join(external,"a.txt"),"external WIP\n");
  const sweep=wipSweep({root});assert.equal(sweep.summary.repositories,1);
  assert.equal(sweep.summary.secondary_worktrees,1);assert.equal(sweep.summary.dirty_checkouts,0);
  assert.equal(sweep.summary.status,"incomplete","no cached canonical comparison");
  const report=wipInventory({root});
  assert.deepEqual(report.repositories.map(r=>r.path).sort(),[fs.realpathSync(repo),fs.realpathSync(external)].sort());
  assert.equal(report.summary.worktrees,2);assert.equal(report.summary.dirty,1);assert.equal(report.summary.errors,0);
  assert.deepEqual(report.repositories.find(r=>r.path===fs.realpathSync(external)).unstaged,["a.txt"]);
  fs.rmSync(external,{recursive:true});
  const missing=wipInventory({root});
  assert.equal(missing.repositories.length,1);assert.equal(missing.summary.errors,1);assert.ok(missing.discovery_errors[0].startsWith("worktree_missing:"));
 } finally {fs.rmSync(temp,{recursive:true,force:true});}
});

test("summary cannot conceal failed observation or cached comparison",()=>{
 const clean={local_branches:0,secondary_worktrees:0,stashes:0,dirty_checkout:false,noncanonical_checkout:false,canonical_differs_from_cached:false,errors:[]};
 assert.equal(summarizeWipSignals([clean]).status,"no_local_wip_signals");
 assert.equal(summarizeWipSignals([clean],{unobserved:1}).status,"incomplete");
 assert.equal(summarizeWipSignals([{...clean,canonical_differs_from_cached:null}]).status,"incomplete");
 assert.equal(summarizeWipSignals([{...clean,secondary_worktrees:1}]).status,"review_needed");
 assert.equal(summarizeWipSignals([{...clean,noncanonical_checkout:true}]).status,"review_needed");
});

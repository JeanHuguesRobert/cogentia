import test from 'node:test';
import assert from 'node:assert/strict';
import {planBacklinkAddition,planBacklinkRefresh} from '../scripts/lib/published-backlink-promotion.js';
const b=rows=>'<!-- BEGIN_AUTO: backlinks -->\n### Backlinks\n\n*These documents link to this file:*\n'+rows.join('\n')+'\n<!-- END_AUTO: backlinks -->';
const base='original editorial text\n\n'+b(['- [A](a.md)'])+'\n';
test('promote only a proved addition and preserve published editorial bytes',()=>{
  const work=base.replace('original editorial text','unpublished editorial text').replace('- [A](a.md)','- [A](a.md)\n- [B](b.md)');
  const p=planBacklinkAddition(base,work,row=>row.href==='b.md'?{repo:'public',path:'b.md',revision:'a'.repeat(40)}:null);
  assert.equal(p.status,'ready');assert.equal(p.mixed,true);
  assert.equal(p.candidate,base.replace('- [A](a.md)','- [A](a.md)\n- [B](b.md)'));
  assert.doesNotMatch(p.candidate,/unpublished/);
  assert.equal(planBacklinkAddition(base,work,()=>null).status,'deferred');
});
test('refuse ambiguous blocks, removals, reordered rows, non-link additions',()=>{
  const proof=()=>({ok:true});
  assert.equal(planBacklinkAddition(base,base+b(['- [A](a.md)']),proof).status,'deferred');
  assert.equal(planBacklinkAddition(base,base.replace('- [A](a.md)','- [B](b.md)'),proof).status,'deferred');
  assert.equal(planBacklinkAddition(base,base.replace('- [A](a.md)','- [A](a.md)\nPRIVATE_NOTE'),proof).status,'deferred');
});
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {commitPinnedBacklinks} from '../scripts/lib/published-backlink-promotion.js';
test('exact blob commit preserves mixed worktree and rejects pre-existing staging',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pinned-backlink-'));
  const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.org');
    fs.writeFileSync(path.join(dir,'doc.md'),base);
    fs.writeFileSync(path.join(dir,'other.md'),'base\n');
    git('add','.');git('commit','-m','base');const revision=git('rev-parse','HEAD');
    git('update-ref','refs/remotes/origin/main',revision);
    const work=base.replace('original editorial text','unpublished editorial text').replace('- [A](a.md)','- [A](a.md)\n- [B](b.md)');
    fs.writeFileSync(path.join(dir,'doc.md'),work);fs.writeFileSync(path.join(dir,'other.md'),'unrelated WIP\n');
    const f={path:'doc.md',base_blob:git('rev-parse','HEAD:doc.md'),...planBacklinkAddition(base,work,()=>({ok:true}))};
    git('add','other.md');
    await assert.rejects(commitPinnedBacklinks(dir,{revision,branch:'main',files:[f],message:'promote'}),/existing_staged_work/);
    git('restore','--staged','other.md');
    const r=await commitPinnedBacklinks(dir,{revision,branch:'main',files:[f],message:'promote'});
    assert.deepEqual(r.files,['doc.md']);
    assert.equal(git('show','HEAD:doc.md'),f.candidate.trimEnd());
    assert.equal(fs.readFileSync(path.join(dir,'doc.md'),'utf8'),work);
    assert.equal(fs.readFileSync(path.join(dir,'other.md'),'utf8'),'unrelated WIP\n');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test("refresh from the published graph preserves editorial bytes, corrects titles and removes stale generated rows",()=>{
 const old="outside\r\n"+b(["- [Old title](a.md)","- [Old title](a.md)","- Stale title"]).replace(/\n/g,"\r\n")+"\r\n";
 const work=old.replace("outside","unpublished");
 const body="### Backlinks\n\n*These documents link to this file:*\n- [New title](a.md)";
 const p=planBacklinkRefresh(old,work,body);
 assert.equal(p.status,"ready");assert.equal(p.cleanable,false);
 assert.equal(p.removals,3);assert.equal(p.additions,1);
 assert.equal(p.candidate,"outside\r\n"+b(["- [New title](a.md)"]).replace(/\n/g,"\r\n")+"\r\n");
 assert.equal(planBacklinkRefresh(old,old,body).cleanable,true);
 assert.equal(planBacklinkRefresh(old,old,body+"\nraw text").status,"deferred");
 assert.equal(planBacklinkRefresh(old+"<!-- BEGIN_AUTO: backlinks -->",old,body).status,"deferred");
});

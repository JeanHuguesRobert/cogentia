import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {beginConvergenceReceipt} from '../scripts/lib/convergence-receipt.js';
test('convergence records start, applied files, terminal evidence, and separate failed attempt',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'convergence-receipt-'));
  try{
    const r=beginConvergenceReceipt(root,{scope:'configured',view:'auto',maxIterations:5});
    assert.equal(JSON.parse(fs.readFileSync(r.file)).status,'running');
    r.applied({repo:'a',path:'x.md',type:'backlinks',after:'DO_NOT_STORE'},1);
    r.finish({ok:true,iterations:2,fixed_point_reached:true,termination_reason:'fixed_point',blocked_count:0,index:{ok:true,documents:1,chunks:2,edges:3}});
    const raw=fs.readFileSync(r.file,'utf8'),j=JSON.parse(raw);
    assert.equal(j.status,'completed');assert.equal(j.applied.length,1);assert.equal(j.index.chunks,2);
    assert.doesNotMatch(raw,/DO_NOT_STORE/);assert.equal(fs.statSync(r.file).mode&0o777,0o600);
    const f=beginConvergenceReceipt(root,{scope:'configured',view:'auto',maxIterations:5});f.fail();
    assert.equal(JSON.parse(fs.readFileSync(f.file)).status,'failed');
    assert.equal(JSON.parse(fs.readFileSync(r.file)).status,'completed');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const good={schema:'cogentia.ci-suite-result.v1',phase:'test-suite',status:'completed',errors:[],entries:[{command:'fixture',status:'completed',exit_code:0,error_code:null}]};
test('GitHub qualification fails closed for failed, missing or inconsistent receipts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fbf-receipt-test-'));try{
 const f=join(dir,'receipt.json');const run=()=>spawnSync(process.execPath,['scripts/ci/check-fbf-receipt.js',f],{encoding:'utf8'});
 assert.equal(run().status,1);
 for(const r of [{...good,status:'failed'},{...good,errors:[{code:'TEST_COMMAND_FAILED'}]},{...good,entries:[]},{...good,entries:[{...good.entries[0],exit_code:1}]}]){writeFileSync(f,JSON.stringify(r));assert.equal(run().status,1)}
 writeFileSync(f,JSON.stringify(good));assert.equal(run().status,0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

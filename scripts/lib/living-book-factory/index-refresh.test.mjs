import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {publishIndexRefresh} from './index-refresh.mjs';
test('refresh is idempotent, check is read-only, tampering blocks publication',()=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'index-refresh-test-'));
 try{
  const root=path.join(base,'repos'),cache=path.join(base,'cache');
  fs.mkdirSync(root);fs.mkdirSync(cache);
  const bundle={root,checkouts:[root],generation:'a'.repeat(64),manifest:{schema:'test'},files:new Map([['index-global.json','{}\n'],['book/index-local.json','{}\n'],['manifest.json','{}\n']])};
  assert.equal(publishIndexRefresh(bundle,{cache,check:true}).status,'stale');
  assert.deepEqual(fs.readdirSync(cache),[]);
  assert.equal(publishIndexRefresh(bundle,{cache}).status,'refreshed');
  assert.equal(publishIndexRefresh(bundle,{cache,check:true}).status,'current');
  assert.equal(publishIndexRefresh(bundle,{cache}).status,'unchanged');
  assert.throws(()=>publishIndexRefresh(bundle,{cache:root}),/separate_existing_directory/);
  const pointer=fs.readFileSync(path.join(cache,'current.json'),'utf8');
  fs.writeFileSync(path.join(cache,bundle.generation,'index-global.json'),'tampered');
  assert.equal(publishIndexRefresh(bundle,{cache,check:true}).status,'stale');
  assert.throws(()=>publishIndexRefresh(bundle,{cache}),/integrity_failure/);
  assert.equal(fs.readFileSync(path.join(cache,'current.json'),'utf8'),pointer);
 }finally{fs.rmSync(base,{recursive:true,force:true});}
});

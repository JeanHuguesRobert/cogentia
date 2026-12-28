import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readGuideTransportKey} from './guide-synthesis-runtime.mjs';
import {createGuidePublishedRetrieval,createGuideSynthesisSurface} from './guide-synthesis-surface.mjs';

test('local transport credential requires owner-only regular file, exact bytes and no symlink',()=>{
 const dir=mkdtempSync(join(tmpdir(),'guide-key-'));
 try{
  const path=join(dir,'key'),alias=join(dir,'alias');
  writeFileSync(path,Buffer.alloc(32,7),{mode:0o600});
  assert.equal(readGuideTransportKey(path).length,32);
  chmodSync(path,0o644);assert.throws(()=>readGuideTransportKey(path));
  chmodSync(path,0o600);symlinkSync(path,alias);assert.throws(()=>readGuideTransportKey(alias));
  writeFileSync(path,'too short');assert.throws(()=>readGuideTransportKey(path));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('retrieval uses scoped published blobs rather than search snippets, and no provider without consent',async()=>{
 const revision='a'.repeat(40),origin='JeanHuguesRobert/FractaVolta';
 const bytes=Buffer.from('# Storage\n\nStockage mobile: '+('public source text. '.repeat(12)));
 const reader={
  referenceInventory:repo=>{assert.equal(repo,'FractaVolta');return {revision,origin,files:new Map([['research/storage.md',{size:bytes.length}]])}},
  read:(repo,file,rev)=>{assert.equal(repo,'FractaVolta');assert.equal(file,'research/storage.md');assert.equal(rev,revision);return {origin,revision,bytes}}
 };
 const retrieve=createGuidePublishedRetrieval({reader,fetchImpl:async url=>{
  assert.equal(url.searchParams.get('repo'),'FractaVolta');assert.equal(url.searchParams.get('mode'),'keyword');
  return Response.json({ok:true,view:'public',results:[
   {repo:'operium',visibility:'public',path:'docs/dns.md',text:'OUT OF SCOPE'},
   {repo:'FractaVolta',visibility:'private',path:'research/private.md',text:'PRIVATE'},
   {repo:'FractaVolta',visibility:'public',path:'research/storage.md',text:'STALE INDEX TEXT'}
  ]})
 }});
 let calls=0;
 const surface=createGuideSynthesisSurface({retrieve,client:async input=>{
  calls++;assert.equal(input.sources.length,1);assert.match(input.sources[0].url,new RegExp(revision));
  assert.doesNotMatch(input.sources[0].text,/OUT OF SCOPE|PRIVATE|STALE INDEX TEXT/);
  return {ok:false,code:'guide_candidate_citations_invalid',provider:'cloudflare_workers_free',model:'fixture',usage:{neurons:12},receipt_ref:'cop:event:fixture'};
 }});
 assert.equal((await surface({question:'stockage mobile',payload:{}})).status,400);
 assert.equal(calls,0);
 const result=await surface({question:'stockage mobile',payload:{cloudflare_disclosure_confirmed:true,history:[{content:'private'}]}});
 assert.equal(result.body.mode,"documentary_fallback");assert.equal(result.body.synthesis_available,false);assert.equal(result.body.inference.usage.neurons,12);assert.equal(calls,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readGuideTransportKey,createConfiguredGuideSynthesisClient} from './guide-synthesis-runtime.mjs';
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

test('Ophélia uses the situated exact published manifest and shared documentary handoff without inference',async()=>{
 const {corteCivicProfile}=await import('./public-guide-profiles.js');
 const {createManifestGuidePublishedRetrieval}=await import('./guide-synthesis-surface.mjs');
 const profile=corteCivicProfile(),revision='a'.repeat(40),origin='JeanHuguesRobert/inseme';
 const paths=[...profile.sourceScope.exactPaths];
 const bytes=Buffer.from('# Conseil municipal\n\nLes convocations sont étudiées.');
 const inventory=new Map([...paths.map(p=>[p,{size:bytes.length}]),['private.md',{size:100}]]);
 const calls=[];
 const reader={referenceInventory:()=>({revision,origin,files:inventory}),read:(repo,path,rev)=>{
  assert.equal(repo,'inseme');assert.ok(paths.includes(path));assert.equal(rev,revision);calls.push(path);
  return {bytes,origin,revision};
 }};
 const surface=createGuideSynthesisSurface({retrieve:createManifestGuidePublishedRetrieval({profile,reader}),
  profile:profile.id,service:'ophelia',entryPoints:['https://pertitellu.baronsmariani.org/wiki']});
 const r=await surface({question:'convocations',payload:{history:[{content:'PRIVATE_HISTORY'}],profile:'fractavolta'}});
 assert.equal(r.status,200);assert.equal(r.body.service,'ophelia');assert.equal(r.body.synthesis_available,false);
 assert.equal(r.body.epistemic_status,'documentary_orientation');assert.equal(calls.length,3);
 assert.ok(r.body.sources.every(s=>s.repo==='inseme'&&s.url.includes('/blob/'+revision+'/')));
 assert.equal(r.body.sources.length,3);assert.equal(r.body.inference,undefined);
 assert.deepEqual(r.body.fallback.entry_points,['https://pertitellu.baronsmariani.org/wiki']);
 assert.match(r.body.answer,/Les convocations sont étudiées/);assert.doesNotMatch(r.body.answer,/PRIVATE_HISTORY|fractavolta/);
 const miss=await surface({question:'hippopotame'});
 assert.equal(miss.body.sources.length,0);assert.equal(miss.body.synthesis_available,false);
 assert.ok(miss.body.warnings.includes('profile_no_admissible_matching_sources'));
});

 test('civic activation does not switch the other Guides to the restricted resident mode',async()=>{
 const {CIVIC_SYNTHESIS_REF,GUIDE_SYNTHESIS_REF}=await import('./guide-service-mandate.mjs');
 const dir=mkdtempSync(join(tmpdir(),'civic-guide-config-'));
 try{
  const key=join(dir,'key');writeFileSync(key,Buffer.alloc(32,7),{mode:0o600});
  const env={COGENTIA_GUIDE_MAGISTRAL_URL:'http://127.0.0.1:8880/',COGENTIA_GUIDE_MAGISTRAL_API_KEY:'fixture',COGENTIA_GUIDE_TRANSPORT_KEY_FILE:key,COGENTIA_GUIDE_SYNTHESIS_PROVIDER:'openrouter_free',COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER:'cloudflare_resident'};
  assert.equal(typeof createConfiguredGuideSynthesisClient(env,CIVIC_SYNTHESIS_REF),'function');
  assert.equal(createConfiguredGuideSynthesisClient(env,GUIDE_SYNTHESIS_REF),null);
  const legacy={...env,COGENTIA_GUIDE_SYNTHESIS_PROVIDER:'cloudflare_resident'};
  delete legacy.COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER;
  assert.equal(typeof createConfiguredGuideSynthesisClient(legacy,GUIDE_SYNTHESIS_REF),'function');
  assert.equal(typeof createConfiguredGuideSynthesisClient(legacy,CIVIC_SYNTHESIS_REF),'function');
  assert.equal(createConfiguredGuideSynthesisClient({...legacy,COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER:'off'},CIVIC_SYNTHESIS_REF),null);
  const situated={...env,COGENTIA_FRACTAVOLTA_GUIDE_SYNTHESIS_PROVIDER:'cloudflare_resident',COGENTIA_CIVIC_GUIDE_SYNTHESIS_PROVIDER:'off'};
  assert.equal(typeof createConfiguredGuideSynthesisClient(situated,GUIDE_SYNTHESIS_REF),'function');
  assert.equal(createConfiguredGuideSynthesisClient(situated,CIVIC_SYNTHESIS_REF),null);
  assert.equal(createConfiguredGuideSynthesisClient({...situated,COGENTIA_FRACTAVOLTA_GUIDE_SYNTHESIS_PROVIDER:'off'},GUIDE_SYNTHESIS_REF),null);
 }finally{rmSync(dir,{recursive:true,force:true})}
 });

test('Ophélia retrieves current unarchived Wiki revisions in the same ranking, even beyond the archive line cap',async()=>{
 const {corteCivicProfile}=await import('./public-guide-profiles.js');
 const {createCivicGuideRetrieval}=await import('./guide-synthesis-surface.mjs');
 const {buildGuideSynthesisRequest}=await import('./guide-synthesis-admission.mjs');
 const {CIVIC_SYNTHESIS_REF}=await import('./guide-service-mandate.mjs');
 const profile=corteCivicProfile(),revision='b'.repeat(40),url=profile.wikiOrigin+'/wiki/reunion';
 const page={slug:'reunion',title:'Réunion actuelle',revision,url,content:Array.from({length:220},()=> 'Autre paragraphe.').join('\n')+'\nLa xylophonie est discutée dans cette révision locale.'};
 const reader={referenceInventory:()=>null}; // no GitHub sources available
 const retrieve=createCivicGuideRetrieval({profile,reader,readWikiPages:async()=>[page]});
 const surface=createGuideSynthesisSurface({retrieve,profile:profile.id,service:'ophelia',entryPoints:[profile.wikiOrigin+'/wiki']});
 const result=await surface({question:'xylophonie'});
 assert.equal(result.status,200);assert.equal(result.body.sources.length,1);
 assert.equal(result.body.sources[0].source_kind,'wiki_current_projection');
 assert.equal(result.body.sources[0].url,url);assert.match(result.body.sources[0].source_ref,new RegExp(revision+'#L'));
 assert.match(result.body.answer,/xylophonie/);assert.match(result.body.answer,/page courante/);
 assert.doesNotMatch(result.body.answer,/github.com/);
 let calls=0;
 const synthesis=createGuideSynthesisSurface({retrieve,profile:profile.id,service:'ophelia',client:async input=>{
  calls++;assert.equal(input.sources.length,1);assert.deepEqual(Object.keys(input.sources[0]).sort(),['id','repo','text','url','visibility']);
  assert.ok(buildGuideSynthesisRequest(input,CIVIC_SYNTHESIS_REF));
  assert.throws(()=>buildGuideSynthesisRequest({...input,sources:[{...input.sources[0],url:'https://lepp.baronsmariani.org/wiki/reunion'}]},CIVIC_SYNTHESIS_REF));
  return {ok:true,answer:'Réponse [S1]',sources:[{id:'S1',url}],epistemic_status:'candidate',receipt_ref:'cop:event:fixture'};
 }});
 assert.equal((await synthesis({question:'xylophonie'})).status,400);assert.equal(calls,0);
 const out=await synthesis({question:'xylophonie',payload:{cloudflare_disclosure_confirmed:true}});
 assert.equal(out.body.synthesis_available,true);assert.equal(calls,1);assert.equal(out.body.sources[0].source_ref,result.body.sources[0].source_ref);assert.equal(out.body.sources[0].github_url,undefined);
 const invalid=createCivicGuideRetrieval({profile,reader,readWikiPages:async()=>[{...page,url:'https://lepp.baronsmariani.org/wiki/reunion'}]});
 const rejected=await invalid('xylophonie');assert.equal(rejected.sources.length,0);assert.ok(rejected.warnings.includes('wiki_public_projection_unavailable'));
});

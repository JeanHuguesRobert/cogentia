import test from 'node:test';
import assert from 'node:assert/strict';
import {retrieveManifestGuide as retrieve} from './guide-manifest-retrieval.js';
import {corteCivicProfile,resolvePublicGuideProfile,sourceAllowedByProfile} from './public-guide-profiles.js';
const prefix='projects/une-vie-parmi-les-possibles/';
const a=prefix+'manuscript/n1/00-ouverture.md',b=prefix+'annexes/chronologie.md';
const profile=resolvePublicGuideProfile('memoires',{memoiresManifestText:'sources:\n  - "'+a+'"\n  - "'+b+'"\n  - "'+prefix+'journals/private.md"\n'}).profile;
const body=(ref,text,view='public')=>({ok:true,ref,view,text,start_line:1,end_line:text.split('\n').length,line_count:text.split('\n').length,source_id:ref+'#L1-L'+text.split('\n').length,github_url:'https://github.com/example/book/blob/main/'+ref.split(':')[1]+'#L1-L'+text.split('\n').length});
test('local manifest selection before ranking, real line coordinates, no private paths or frontmatter',async()=>{
 const calls=[];const docs={
  [a]:'---\nsecret_metadata: do_not_copy\n---\n# Le Livre de ma vie\nNé le 25 décembre 1965 à midi à Nîmes.',
  [b]:'# Chronologie\nLe 25 décembre 2026 est le jour anniversaire.',
 };
 const r=await retrieve('Pourquoi le 25 décembre est-il important ?',profile,{allowed:sourceAllowedByProfile,readLines:async({ref})=>{calls.push(ref);return body(ref,docs[ref.split(':')[1]])}});
 assert.equal(calls.length,2);assert.equal(r.manifest.read,2);assert.equal(r.sources.length,2);
 assert.ok(r.context.some(x=>x.text.includes('1965')));assert.ok(r.context.every(x=>!x.text.includes('secret_metadata')));
 assert.ok(r.sources.every(s=>sourceAllowedByProfile(s,profile)));
 assert.equal(r.sources.find(s=>s.path===a).start_line,4);
 assert.equal(r.retrieval_backend,'local-public-librarian');
});
test('deny mismatched/private responses, empty manifest and nonmatching question without broad fallback',async()=>{
 let count=0;
 const readLines=async({ref})=>{count++;return body(ref,'# Document\n25 décembre', 'full')};
 const r=await retrieve('25 décembre',profile,{allowed:sourceAllowedByProfile,readLines});
 assert.equal(r.sources.length,0);assert.equal(count,2);
 const empty=resolvePublicGuideProfile('memoires',{memoiresManifestText:'sources:\n'}).profile;
 await retrieve('25 décembre',empty,{allowed:sourceAllowedByProfile,readLines});assert.equal(count,2);
 const miss=await retrieve('hippopotame',profile,{allowed:sourceAllowedByProfile,readLines:async({ref})=>body(ref,'# Document\n25 décembre')});
 assert.equal(miss.sources.length,0);
});
test('context budget, source limit and non-overlapping line ranges',async()=>{
 const r=await retrieve('décembre',profile,{allowed:sourceAllowedByProfile,limit:1,budget:200,readLines:async({ref})=>body(ref,Array(40).fill('Décembre').join('\n'))});
 assert.equal(r.sources.length,1);assert.ok(r.context[0].text.length<=800);
});

test('Corte published profile pins sources and rejects cross-instance or nonpublic resources',async()=>{
 const {createPublishedManifestLineReader}=await import('./guide-manifest-retrieval.js');
 assert.equal(resolvePublicGuideProfile('pertitellu-corte').ok,false);
 const profile=corteCivicProfile();
 const paths=[...profile.sourceScope.exactPaths];
 const rev='a'.repeat(40), origin='JeanHuguesRobert/inseme';
 const calls=[];
 const docs=new Map(paths.map(path=>[path,{size:100}]));
 const reader={referenceInventory:repo=>{assert.equal(repo,'inseme');return {revision:rev,origin,files:docs}},read:(repo,path,revision)=>{
  calls.push({repo,path,revision});return {revision,origin,bytes:Buffer.from('---\nsecret_metadata: omit\n---\n# Actes municipaux\nLes convocations sont étudiées.')};
 }};
 const readLines=createPublishedManifestLineReader(profile,{reader});
 assert.equal(await readLines({ref:'registre-mariani:'+paths[0],start:1,end:3}),null);
 assert.equal(await readLines({ref:'inseme:apps/platform/public/docs/survey.md',start:1,end:3}),null);
 assert.equal(sourceAllowedByProfile({repo:'barons-Mariani',path:paths[0]},profile),false);
 assert.equal(sourceAllowedByProfile({repo:'inseme',path:'apps/platform/public/docs/survey.md'},profile),false);
 assert.equal(sourceAllowedByProfile({repo:'inseme',path:paths[0]},profile),true);
 const result=await retrieve('convocations municipales',profile,{readLines,allowed:sourceAllowedByProfile});
 assert.equal(result.manifest.read,3);assert.equal(calls.length,3);assert.equal(result.retrieval_backend,'published-public-git');
 assert.ok(result.sources.length>0&&result.sources.every(s=>s.repo==='inseme'&&s.source_id.includes('@'+rev+'#L')&&s.url.includes('/blob/'+rev+'/')));
 assert.ok(result.context.every(x=>!x.text.includes('secret_metadata')));
 const wrong=createPublishedManifestLineReader(profile,{reader:{...reader,referenceInventory:()=>({revision:rev,origin:'other/inseme',files:docs})}});
 assert.equal((await retrieve('convocations',profile,{readLines:wrong,allowed:sourceAllowedByProfile})).sources.length,0);
 const changed=createPublishedManifestLineReader(profile,{reader:{...reader,read:()=>({revision:'b'.repeat(40),origin,bytes:Buffer.from('convocations')})}});
 assert.equal((await retrieve('convocations',profile,{readLines:changed,allowed:sourceAllowedByProfile})).sources.length,0);
 const unavailable=createPublishedManifestLineReader(profile,{reader:{...reader,referenceInventory:()=>null}});
 assert.equal((await retrieve('convocations',profile,{readLines:unavailable,allowed:sourceAllowedByProfile})).sources.length,0);
});

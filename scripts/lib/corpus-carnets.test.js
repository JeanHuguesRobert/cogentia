import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {buildCarnetsCatalogue} from './corpus-carnets.js';
import {createCorpusFileBrowser} from './corpus-file-browser-http.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const now='2026-12-28T05:30:00Z',repo='ubikia',origin='fixture/ubikia',rev='a'.repeat(40);
const graphPath='publications/ledger/substack-navigation.json',ledgerPath='publications/ledger/publications.json',guidePath='research/trails/carnets.md';
const a='substack:1',b='substack:2',base='https://jeanhugues.substack.com/p/',body='<p>Current &amp; exact.</p>';
const post=(id,slug,html)=>({id,title:'Article '+id,url:base+slug,published_at:now,observed_at:now,body_sha256:sha(html),outgoing_urls:[],coverage:'observed_in_latest_scan'});
function fixture(){
 const A={...post(a,'a',body),outgoing_urls:[base+'b']},B=post(b,'b','<p>Other.</p>');
 const graph={schema:'ubikia.substack-navigation-audit/v1',archive_url:'https://jeanhugues.substack.com/archive',updated_at:now,posts:[A,B],relations:[
 {id:a+'->'+b,from:a,to:b,status:'observed_public',last_present:{source_body_sha256:A.body_sha256,target_url:B.url,observed_at:now},preparation:{private_marker:'NEVER_PROJECT_PLAN'}},
 {id:b+'->'+a,from:b,to:a,status:'proposed_missing',proposal:{reason:'NOT_OBSERVED'}}]};
 const ledger={entries:[{id:a,platform:'substack',status:'published',visibility:'public',title:A.title,url:A.url,published_at:now,published_html:'<p>Initial.</p>',revisions:[{published_html:body,evidence:{remote_verification:'confirmed',body_html_sha256:sha(body),type:'public_substack_api_existing_post_revision'},recorded_at:now}]}]};
 let admitted=true;const get=p=>p===graphPath?JSON.stringify(graph):p===ledgerPath?JSON.stringify(ledger):'# Guide';
 const reader={listRepos:()=>admitted?[{name:repo,origin,revision:rev,branch:'main'}]:[],
  referenceInventory:n=>admitted&&n===repo?{maxResource:4e6,files:new Map([graphPath,ledgerPath,guidePath].map(p=>[p,{size:get(p).length,metadata:p===guidePath?{title:'Guide',visibility:'public'}:{}}]))}:null,
  read:(n,p)=>admitted&&n===repo&&[graphPath,ledgerPath,guidePath].includes(p)?{bytes:Buffer.from(get(p)),origin,revision:rev,blob:'b'.repeat(40),sha256:sha(get(p))}:null};
 return {reader,graph,ledger,revoke:()=>{admitted=false}};
}
test('observed graph only, current article snapshot, precise provenance, admission and integrity',()=>{
 const f=fixture(),m=buildCarnetsCatalogue(f.reader);
 assert.equal(m.articles.length,2);assert.equal(m.relations.length,1);assert.deepEqual(m.articles[0].outgoing,[b]);assert.deepEqual(m.articles[1].incoming,[a]);
 assert.doesNotMatch(JSON.stringify(m),/NEVER_PROJECT_PLAN|NOT_OBSERVED|published_html/);
 const s=buildCarnetsCatalogue(f.reader,{article:a});assert.equal(s.snapshot.body_html,body);assert.equal(s.snapshot.provenance.revision,rev);assert.equal(s.snapshot.body_sha256,sha(body));assert.equal(s.articles,undefined);
 assert.equal(buildCarnetsCatalogue(f.reader,{article:'substack:99'}),null);
 f.ledger.entries[0].revisions[0].published_html='wrong';assert.throws(()=>buildCarnetsCatalogue(f.reader,{article:a}),/snapshot_conflict/);
 f.graph.relations[0].last_present.source_body_sha256='0'.repeat(64);assert.throws(()=>buildCarnetsCatalogue(f.reader),/relation_invalid/);
 f.revoke();assert.equal(buildCarnetsCatalogue(f.reader),null);
});
test('HTTP discoverability and bounded article JSON, with revocation',async t=>{
 const f=fixture(),server=createCorpusFileBrowser(f.reader,{publicBaseUrl:'https://corpus.example.org'});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));
 const get=p=>fetch('http://127.0.0.1:'+server.address().port+p);
 const root=await (await get('/?format=json')).json();assert.ok(root.agents.some(x=>x.url==='/carnets?format=json'));assert.ok(root.sections.find(x=>x.id==='publications').links.some(x=>x.url==='/carnets'));
 assert.match(await (await get('/llms.txt')).text(),/\/carnets\?format=json/);
 assert.match(await (await get('/sitemap.xml')).text(),/https:\/\/corpus.example.org\/carnets<\/loc>/);
 const html=await get('/carnets');assert.equal(html.status,200);assert.match(await html.text(),/Guide de lecture thématique/);
 assert.match(await (await get('/carnets?format=markdown')).text(),/Relations observées/);
 const json=await (await get('/carnets?format=json')).json();assert.equal(json.relations.length,1);
 const item=await (await get('/carnets?article=substack%3A1&format=json')).json();assert.equal(item.snapshot.body_html,body);
 assert.equal((await get('/carnets?article=substack%3A99&format=json')).status,404);
 assert.equal((await get('/carnets?article=substack%3A1')).status,400);
 assert.equal((await get('/carnets?format=raw')).status,400);
 assert.equal((await get('/carnets?rev='+rev)).status,404);
 f.revoke();assert.equal((await get('/carnets?format=json')).status,404);assert.ok(!(await (await get('/?format=json')).json()).agents.some(x=>x.url==='/carnets?format=json'));
});

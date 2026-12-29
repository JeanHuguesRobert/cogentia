import test from 'node:test';
import assert from 'node:assert/strict';
import {analyticalIndex,indexMarkdown} from './analytical-index.mjs';
const input={
 book:'fixture',selectionSha256:'fixture',
 registries:[{ref:'concepts',raw:'registry',body:'## Status scale\n\n## Autonomie de capacité\n**Type:** abstract\n**Aliases:** autonomie capacitaire\n\n## IPN (Inference Packet Network)\n**Status:** Defined\n\n## Cogentia\n**Type:** concept\n\n## Secret\n**Type:** concept'}],
 documents:[{path:'projects/fixture/manuscript/chapter.md',part:'Livre',raw:'fixture',meta:{title:'Chapitre'},offset:4,
 source:{url:'https://github.com/example/book/blob/abc/chapter.md'},
 body:"## Première\nAutonomie de capacité, **stockage local**, IPN et [Cogentia](https://example.com/Secret).\n<!-- Secret -->\n\n```\nSecret\n## Faux\n```\n\n## Deuxième\nAutonomie capacitaire et stockage local. **stockage local**. ipn.\n![Secret](https://example.com/Secret)\n`Secret`\nSuperCogentia."}]
};
test('index uses real visible lines, exact registry variants and deterministic lexical proposals',()=>{
 const x=analyticalIndex(input), y=analyticalIndex(input);assert.deepEqual(x,y);
 const e=label=>x.entries.find(t=>t.label===label);
 assert.equal(e('Autonomie de capacité').kind,'registered');
 assert.deepEqual(e('Autonomie de capacité').hits.map(h=>h.line),[6,15]);
 assert.equal(e('IPN (Inference Packet Network)').hits.length,1);
 assert.equal(e('Cogentia').hits.length,1);
 assert.equal(e('Secret'),undefined);
 assert.ok(e('stockage local'));assert.equal(e('stockage local').kind,'candidate');
 assert.deepEqual(x.headings.map(h=>h.title),['Première','Deuxième']);
 assert.match(indexMarkdown(x),/chapter\.md#L6/);
 assert.equal(x.inputs.documents.length,1);
});
test('index keeps identical input deterministic and uses full locations in JSON',()=>{
 const x=analyticalIndex(input),e=x.entries.find(t=>t.label==='Autonomie de capacité');
 assert.equal(e.hits.length,2);
 assert.equal(indexMarkdown(x),indexMarkdown(analyticalIndex(input)));
 assert.match(indexMarkdown(x),/2 lignes, 1 documents/);
});

test('global lexical keys retain declaration provenance, local decisions are independent from locations',async()=>{
 const {globalIndexKeys,localIndexKeys,indexKeyProducts}=await import('./analytical-index.mjs');
 const registries=[...input.registries,{ref:'other',raw:'other',body:'## Autonomie de capacité\n**Type:** distinct definition'}];
 const global=globalIndexKeys(registries);
 const g=global.keys.find(k=>k.label==='Autonomie de capacité');
 assert.equal(g.declarations.length,2);
 const policy={schema:'living-book.index-key-policy/v0',book:'fixture',visibility:'public',add:[{id:'rare',label:'Première',forms:['Première']},{id:'stockage',label:'stockage local',forms:['stockage local']}],exclude:['Cogentia']};
 const a=analyticalIndex({...input,registries,localPolicy:policy}),b=analyticalIndex({...input,registries,localPolicy:policy,documents:[]});
 assert.deepEqual(a.global_keys,b.global_keys);assert.deepEqual(a.local_keys,b.local_keys);
 assert.ok(a.entries.find(e=>e.id==='local:fixture:rare'));
 assert.equal(a.entries.find(e=>e.label==='Cogentia'),undefined);
 const p=indexKeyProducts(a);
 assert.equal(p.locations.keys.find(k=>k.id==='local:fixture:rare').hits[0].line,5);
 assert.ok(!p.local.additions.some(k=>'hits' in k));
 assert.ok(!p.global.keys.some(k=>'hits' in k));
 assert.ok(!p.proposals.keys.some(k=>k.id==='local:fixture:stockage'));
 assert.throws(()=>localIndexKeys('fixture',global,{...policy,visibility:'private'}));
 assert.throws(()=>localIndexKeys('fixture',global,{...policy,exclude:['missing']}));
 assert.throws(()=>localIndexKeys('fixture',global,{...policy,add:[{id:'x',label:'Autonomie de capacité',forms:['autonomie']}]}));
});

test('shared editorial keys are inherited and independent of registry order',async()=>{
 const {globalIndexKeys,indexKeyProducts}=await import('./analytical-index.mjs');
 const registries=[...input.registries,{ref:'other',raw:'other',body:'## Autonomie de capacité\n**Type:** distinct definition'}];
 const sharedPolicy={schema:'living-book.global-index-key-policy/v0',visibility:'public',add:[{id:'stockage-local',label:'stockage local',forms:['stockage local']}]};
 assert.deepEqual(globalIndexKeys(registries,sharedPolicy),globalIndexKeys([...registries].reverse(),sharedPolicy));
 const a=analyticalIndex({...input,registries,sharedPolicy});
 assert.ok(a.entries.find(e=>e.id==='shared:stockage-local'&&e.kind==='shared'));
 const p=indexKeyProducts(a);
 assert.ok(p.local.inherited.includes('shared:stockage-local'));
 assert.equal(p.locations.keys.find(k=>k.id==='shared:stockage-local').hits.length,2);
 assert.throws(()=>globalIndexKeys(registries,{...sharedPolicy,visibility:'private'}));
});

test('Principal typography proposes concepts, sigla, CamelCase and explicit acronym pairs without asserting synonymy',async()=>{
 const {indexKeyProducts}=await import('./analytical-index.mjs');
 const a=analyticalIndex({...input,documents:[{...input.documents[0],
 body:'La Machine à Explorer et Cognitive Packet Switching (CPS).\nLe CamelCase est distinct. CPS (Cognitive Packet Switching).\nLe mot ordinaire.\nUne Autonomie de Capacité est possible.'}]});
 const find=label=>a.entries.find(e=>e.label===label);
 assert.ok(find('Cognitive Packet Switching').signals.includes('capitalized-phrase'));
 assert.ok(find('CPS').signals.includes('acronym'));
 assert.ok(find('CamelCase').signals.includes('camelcase'));
 assert.ok(find('Cognitive Packet Switching').alias_proposals.some(x=>x.alias==='CPS'));
 assert.ok(!find('Cognitive Packet Switching').forms.includes('CPS'));
 assert.ok(indexKeyProducts(a).proposals.associations.some(x=>x.alias==='CPS'));
 assert.ok(!a.entries.find(e=>e.label==='mot'));
});

test('living candidate queue aggregates evidence, rejects incompatible snapshots, and retains editorial decisions',async()=>{
 const {indexKeyProducts,collectIndexKeyInbox}=await import('./analytical-index.mjs');
 const a=analyticalIndex({...input,documents:[{...input.documents[0],body:'Machine de Recherche. CamelCase. CPS.'}]});
 const b=analyticalIndex({...input,book:'other',documents:[{...input.documents[0],body:'CamelCase. CPS.'}]});
 const p=indexKeyProducts(a),q=indexKeyProducts(b);
 const inbox=collectIndexKeyInbox([q,p]);
 assert.deepEqual(inbox,collectIndexKeyInbox([p,q]));
 assert.equal(inbox.candidates.find(k=>k.label==='CamelCase').observations.length,2);
 assert.equal(inbox.candidates.find(k=>k.label==='CamelCase').suggested_scope,'shared-review');
 assert.throws(()=>collectIndexKeyInbox([p,p]));
 assert.throws(()=>collectIndexKeyInbox([p,{...q,locations:{...q.locations,global_sha256:'stale'}}]));
 const next=analyticalIndex({...input,documents:[{...input.documents[0],body:'Machine de Recherche. CamelCase. CPS.'}],
  localPolicy:{schema:'living-book.index-key-policy/v0',book:'fixture',visibility:'public',add:[{id:'camelcase',label:'CamelCase',forms:['CamelCase']}],dismiss:[{label:'CPS',reason:'fixture ambiguous'}]}});
 assert.equal(next.entries.find(k=>k.label==='CamelCase').kind,'local');
 assert.ok(!next.entries.find(k=>k.label==='CPS'));
 const after=collectIndexKeyInbox([indexKeyProducts(next),q]);
 assert.equal(after.local_decisions.find(k=>k.book==='fixture').dismissed[0].label,'CPS');
 assert.equal(after.candidates.find(k=>k.label==='CamelCase').observations.length,1);
});

test('two-letter editorial acronyms are supported and remain case sensitive',()=>{
 const s={schema:'living-book.global-index-key-policy/v0',visibility:'public',add:[{id:'artificial-intelligence',label:'Intelligence artificielle',forms:['IA','AI']}]};
 const body='IA et AI.\nia ai.';
 const x=analyticalIndex({book:'fixture',selectionSha256:'test',registries:[],sharedPolicy:s,documents:[{path:'chapter.md',part:'Livre',raw:body,body,offset:0,meta:{title:'chapter'}}]});
 assert.deepEqual(x.entries.find(k=>k.label==='Intelligence artificielle').hits.map(h=>h.line),[1]);
});

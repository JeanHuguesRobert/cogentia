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

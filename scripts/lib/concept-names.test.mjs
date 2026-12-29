import test from 'node:test';
import assert from 'node:assert/strict';
import {parseConceptNames,matchingConceptName} from './concept-names.mjs';
import {globalIndexKeys,analyticalIndex} from './living-book-factory/analytical-index.mjs';

test('authored Names include primary name, exact alternative spellings and legacy explicit pairs',()=>{
 const r=parseConceptNames('Cognitive Packet Switching','**Names:**\n- CPS\n- Commutation de paquets cognitifs\n\n**Type:** protocol\n**Related concepts:**\n- Cognitive Packet\n');
 assert.deepEqual(r.names,['Cognitive Packet Switching','CPS','Commutation de paquets cognitifs']);
 assert.equal(matchingConceptName('cps',r.names),'CPS');
 assert.equal(matchingConceptName('Cognitive Packet',r.names),undefined);
 assert.deepEqual(parseConceptNames('EPN (Energy Packet Network)','').names,['EPN (Energy Packet Network)','EPN','Energy Packet Network']);
 assert.deepEqual(parseConceptNames('Foo','**Aliases:** Bar, Baz').names,['Foo','Bar','Baz']);
 assert.deepEqual(parseConceptNames('Foo','**Names:**\n- A, B').names,['Foo','A, B']);
});

test('generated, commented and fenced examples cannot declare names',()=>{
 const body=['<!-- BEGIN_AUTO: demo -->','**Names:**','- Generated','<!-- END_AUTO: demo -->','```md','**Names:**','- Example','```','<!--','**Names:**','- Hidden','-->','**Names:**','- RealName','**Status:** Defined'].join('\n');
 assert.deepEqual(parseConceptNames('Primary',body).names,['Primary','RealName']);
});

test('index uses the same explicit names without interpreting related concepts',()=>{
 const body='## Cognitive Packet Switching\n**Names:**\n- CPS\n- Commutation de paquets cognitifs\n**Type:** protocol\n**Related concepts:**\n- Cognitive Packet\n';
 const regs=[{ref:'repo/research/concepts.md',raw:body,body}];
 const g=globalIndexKeys(regs);
 const c=g.keys.find(k=>k.label==='Cognitive Packet Switching');
 assert.ok(c.forms.includes('CPS')); assert.ok(!c.forms.includes('Cognitive Packet'));
 const text='CPS. Commutation de paquets cognitifs. Cognitive Packet Switching.';
 const ix=analyticalIndex({book:'fixture',selectionSha256:'test',registries:regs,documents:[{path:'chapter.md',part:'Livre',raw:text,body:text,offset:0,meta:{title:'chapter'}}]});
 const e=ix.entries.find(e=>e.id===c.id);
 assert.deepEqual(e.hits[0].forms.slice().sort(),c.forms.slice().sort());
});

test('explicit short acronyms remain searchable without matching ordinary lowercase words',()=>{
 const body='## Intelligence artificielle\n**Names:**\n- IA\n**Type:** concept';
 const text='IA. ia.';
 const x=analyticalIndex({book:'fixture',selectionSha256:'test',registries:[{ref:'repo',raw:body,body}],documents:[{path:'chapter.md',part:'Livre',raw:text,body:text.replace(' ia.','\nia.'),offset:0,meta:{title:'chapter'}}]});
 const e=x.entries.find(k=>k.label==='Intelligence artificielle');
 assert.ok(e.forms.includes('IA'));
 assert.deepEqual(e.hits.map(h=>h.line),[1]);
});

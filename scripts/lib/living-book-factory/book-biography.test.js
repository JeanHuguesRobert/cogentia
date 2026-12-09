import test from 'node:test';
import assert from 'node:assert/strict';
import {publicBiography,biographyHtml} from './book-biography.js';
import {makeLivingTract,detachedTract} from './living-tract.js';
const source='https://github.com/example/book/commit/'+'a'.repeat(40);
const event={id:'correction-1',kind:'correction.integrated',date:'2026-12-09',summary:'Une correction documentée.',source_url:source};
const input={schema:'living-book.biography-references/v1',book_id:'fixture',events:[event]};
test('partial biography: no invented totals or copy identities',()=>{
  const empty=publicBiography('fixture');
  assert(empty.indicators.every(x=>x.documented_events===0&&x.total===null));
  const b=publicBiography('fixture',input);
  assert.equal(b.indicators.find(x=>x.id==='corrections').documented_events,1);
  assert(b.indicators.every(x=>x.total===null));
  assert.equal(b.events[0].evidence_kind,'reviewed-public-reference');
  for(const bad of [{...event,id:'bad',date:'2026-02-31'},{...event,id:'bad',source_url:'https://example.com/private'},{...event,id:'bad',email:'private@example.com'},{...event,id:'bad',kind:'copy.printed'}])
    assert.throws(()=>publicBiography('fixture',{...input,events:[bad]}));
  assert.throws(()=>publicBiography('fixture',{...input,events:[event,{...event,id:'other'}]}));
  assert.throws(()=>publicBiography('other',input));
  const t=makeLivingTract({book:{id:'fixture',title:'Fixture',canonical_host:'fixture.example'}});
  t.biography=b;
  const d=detachedTract(t);
  assert(d.files['index.html'].toString().includes('href="biographie.html"'));
  assert(d.files['biographie.html'].toString().includes('Non établi'));
  assert.deepEqual(JSON.parse(d.files['biographie.json']),b);
  assert.deepEqual(d.files,detachedTract(t).files);
  assert(!biographyHtml(t,b).includes('private@example.com'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {publicDocumentMetadata,seoIndexable,sitemapEntries} from './corpus-portal.js';
const source={title:'Public study',description:'Substantive public work',visibility:'public',document_role:'source',document_kind:'research-paper',lifecycle_state:'working'};
const origin='fixture/repo';
const eligible=(file,metadata=source)=>seoIndexable(file,metadata,origin,'repo');
test('public substantive working sources remain discoverable independent of project placement',()=>{
  assert.equal(eligible('research/study.md'),true);
  assert.equal(eligible('projects/example/doctrine/study.md'),true);
  assert.equal(eligible('projects/example/doctrine/proposal.md',{...source,document_kind:'technical-proposal'}),true);
  assert.equal(eligible('docs/active.md',{...source,lifecycle_state:'active',document_kind:undefined}),true);
});
test('explicit exclusion, nonpublic, drafts, technical outputs and alternate canonicals remain excluded',()=>{
  for(const metadata of [{...source,seo_index:false},{...source,visibility:'private'},{...source,visibility:'internal'},{...source,document_kind:'working-note'},{...source,document_kind:undefined},{...source,document_role:'derived'},{...source,lifecycle_state:'archived'},{...source,description:undefined},{...source,canonical_url:'https://example.org/study'},{...source,canonical_url:'https://github.com/fixture/repo/blob/main/other.md'},publicDocumentMetadata({...source,noindex:true,seo_index:true}),publicDocumentMetadata({...source,robots:'noindex'})])assert.equal(eligible('research/study.md',metadata),false,JSON.stringify(metadata));
  for(const path of ['projects/example/site/study.md','projects/example/generated/study.md','projects/example/tests/study.md','archive/study.md','build/study.md','docs/study.json'])assert.equal(eligible(path),false,path);
});
test('sitemap shares the document predicate',()=>{
  const files=new Map([['research/study.md',{size:100,metadata:source}],['projects/example/doctrine/study.md',{size:100,metadata:source}],['projects/example/site/study.md',{size:100,metadata:source}],['research/opt-out.md',{size:100,metadata:{...source,seo_index:false}}]]);
  const reader={listRepos:()=>[{name:'repo',origin}],referenceInventory:()=>({files,maxResource:1000})};
  assert.deepEqual(sitemapEntries(reader,'https://corpus.example.org').map(x=>x.loc).filter(x=>x.includes('/repo/')),['https://corpus.example.org/repo/projects/example/doctrine/study.md','https://corpus.example.org/repo/research/study.md']);
});

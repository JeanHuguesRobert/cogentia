import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicPortalSearch} from './corpus-portal-navigation.js';

test('portal search uses only public keyword backend and current admitted file metadata',async()=>{
  const reader={
    listRepos:()=>[{name:'visible'}],
    referenceInventory:()=>({revision:'a'.repeat(40),origin:'fixture/visible',maxResource:1024,files:new Map([
      ['docs/current.md',{size:10,metadata:{title:'Current title',description:'Current description'}}],
      ['docs/large.md',{size:2048}]
    ])})
  };
  const makeFetch=(view='public')=>async(url,options)=>{
    assert.equal(url.origin,'http://127.0.0.1:8790');
    assert.equal(url.pathname,'/api/context/search');
    assert.equal(url.searchParams.get('mode'),'keyword');
    assert.equal(url.searchParams.get('q'),'Potentics');
    assert.equal(options.headers['X-Cogentia-Entry'],'public');
    const hit={repo:'visible',path:'docs/current.md',visibility:'public',title:'STALE',snippet:'STALE SECRET'};
    return Response.json({ok:true,view,results:[hit,hit,
      {...hit,repo:'private-repo'},{...hit,path:'docs/deleted.md'},
      {...hit,path:'docs/large.md'},{...hit,visibility:'private'}]});
  };
  const search=createPublicPortalSearch(reader,{fetchImpl:makeFetch()});
  const result=await search('Potentics');
  assert.equal(result.results.length,1);
  assert.equal(result.results[0].title,'Current title');
  assert.equal(result.results[0].url,'/visible/docs/current.md');
  assert.doesNotMatch(JSON.stringify(result),/STALE|private-repo|deleted|large/);
  await assert.rejects(createPublicPortalSearch(reader,{fetchImpl:makeFetch('full')})('Potentics'),/search_not_public/);
  assert.throws(()=>createPublicPortalSearch(reader,{baseUrl:'https://example.org'}),/invalid_public_search_origin/);
});

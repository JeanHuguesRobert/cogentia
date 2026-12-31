import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPublicCorpusGraph,createPublicCorpusGraph} from './corpus-public-graph.js';
import {publicVisibility,combinePublicVisibility} from './graph-visibility.js';
import {createCorpusFileBrowser} from './corpus-file-browser-http.js';
const p=(repo,n)=>'https://github.com/owner/'+repo+'/issues/'+n;
const a=p('public',1),b=p('public',2),c=p('private',3),d=p('other',4),u=p('public',5);
const node=(id,public_visibility)=>({id,source:id,label:id,kind:'packet',public_visibility});
const edge=(subject,object,public_visibility='yes',source=subject)=>({subject,object,predicate:'references',public_visibility,source});
const graph={ok:true,complete:true,entities:[node(a,'yes'),node(b,'yes'),node(c,'no'),node(d,'yes'),node(u,'unknown')],relations:[edge(a,b),edge(a,c),edge(a,d),edge(a,u),edge(a,b,'no',c)],coverage:['public','private','other'].map(r=>({repository:'owner/'+r,status:'live'}))};
const reader={listRepos:()=>[{origin:'owner/public'}]};
test('visibility is three valued; independent of certainty',()=>{
 assert.equal(publicVisibility('public'),'yes');assert.equal(publicVisibility('private'),'no');assert.equal(publicVisibility(undefined),'unknown');assert.equal(combinePublicVisibility('yes','unknown'),'unknown');assert.equal(combinePublicVisibility('no','unknown'),'no');assert.equal(combinePublicVisibility('yes','yes'),'yes');
});
test('public projection contains admitted public entities and their public links only',()=>{
 const g=projectPublicCorpusGraph(graph,reader.listRepos());assert.deepEqual(g.entities.map(n=>n.id),[a,b]);assert.deepEqual(g.relations,[edge(a,b)]);assert.equal(g.complete,true);assert.equal(g.coverage.length,1);assert.deepEqual(g.summary,{entities:2,relations:1});
});
test('existing public backend and current local admission are reused for every read',async()=>{
 let repos=reader.listRepos(),calls=0;
 const read=createPublicCorpusGraph({listRepos:()=>repos},{fetchImpl:async(url,opts)=>{calls++;assert.equal(url.href,'http://127.0.0.1:8790/api/work/graph?scope=public&detail=full');assert.equal(opts.headers['X-Cogentia-Entry'],'public');assert(!opts.headers.Authorization);return Response.json(graph);}});
 assert.equal((await read()).summary.entities,2);repos=[];assert.equal((await read()).summary.entities,0);assert.equal(calls,2);
});
test('same portal serves anonymous graph JSON, HTML, Markdown and HEAD; no private access parameter',async()=>{
 const server=createCorpusFileBrowser(reader,{workGraph:async()=>projectPublicCorpusGraph(graph,reader.listRepos())});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 try{const r=await fetch(base+'/graph?format=json&scope=private');assert.equal(r.status,200);assert.equal((await r.json()).summary.entities,2);for(const format of ['html','markdown','llm']){const r=await fetch(base+'/graph?format='+format);assert.equal(r.status,200);assert.match(await r.text(),/Graphe vivant/);}const h=await fetch(base+'/graph?format=json',{method:'HEAD'});assert.equal(h.status,200);assert.equal(await h.text(),'');assert.equal((await fetch(base+'/graph?format=raw')).status,400);assert.equal((await fetch(base+'/graph',{method:'POST'})).status,405);}finally{await new Promise(r=>server.close(r))}
});

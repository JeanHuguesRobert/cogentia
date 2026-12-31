/** Public view of the existing resident graph, situated by Corpus admissions. */
export function projectPublicCorpusGraph(graph,repositories,{node='unspecified'}={}){
 if(graph?.ok!==true||!Array.isArray(graph.entities)||!Array.isArray(graph.relations))throw Error('graph_unavailable');
 const repos=new Set(repositories.map(r=>r.origin.toLowerCase()));
 const admitted=ref=>typeof ref==='string'&&repos.has(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\//i.exec(ref)?.[1].toLowerCase());
 const entities=graph.entities.filter(n=>n.public_visibility==='yes'&&admitted(n.id)&&admitted(n.source)&&(!n.materialization||admitted(n.materialization.id)&&admitted(n.materialization.source)));
 const ids=new Set(entities.map(n=>n.id));
 const relations=graph.relations.filter(e=>e.public_visibility==='yes'&&ids.has(e.subject)&&ids.has(e.object)&&admitted(e.source));
 const coverage=(graph.coverage||[]).filter(r=>repos.has(r.repository.toLowerCase()));
 return {ok:true,node,scope:'public',complete:repos.size>0&&coverage.length===repos.size&&coverage.every(r=>r.status==='live'),coverage,summary:{entities:entities.length,relations:relations.length},entities,relations};
}
export function createPublicCorpusGraph(reader,{fetchImpl=fetch,baseUrl='http://127.0.0.1:8790',node='unspecified'}={}){
 const base=new URL(baseUrl);
 if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('invalid_public_graph_origin');
 return async()=>{
  const target=new URL('/api/work/graph?scope=public&detail=full',base);
  const response=await fetchImpl(target,{headers:{Accept:'application/json','X-Cogentia-Entry':'public'},redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('graph_unavailable');
  return projectPublicCorpusGraph(await response.json(),reader.listRepos(),{node});
 };
}

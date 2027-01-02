// A disposable reverse index of the admitted published Knowledge Mesh.
import path from 'node:path';
import {extractMarkdownLinks} from './corpus-markdown-links.js';
import {isGeneratedNavigationDoc} from './document-classifier.js';
import {createCorpusReferenceResolver} from './corpus-reference-resolver.js';
const key=(repo,file)=>JSON.stringify([repo,file]);
const url=(repo,file)=>'/'+[repo,...file.split('/')].map(encodeURIComponent).join('/');
const pinKey=pins=>JSON.stringify(pins.map(({name,origin,branch,revision})=>[name,origin,branch,revision]));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const markdown=file=>/\.md$/i.test(file);
export function createCorpusBacklinks(reader){
 let cached=null;
 const extracted=new Map();
 function pins(){return reader.listRepos().sort((a,b)=>compare(a.name,b.name));}
 function build(sources,identity){
  const inventories=new Map();
  for(const p of sources){const i=reader.referenceInventory(p.name);if(!i||i.revision!==p.revision||i.origin!==p.origin)throw Error('backlink_snapshot_changed');inventories.set(p.name,i);}
  const resolver=createCorpusReferenceResolver({listRepos:()=>sources,referenceInventory:name=>inventories.get(name),samePublishedBlobAtRevision:()=>false});
  for(const name of extracted.keys())if(!inventories.has(name))extracted.delete(name);
  const incoming=new Map(),nodes=new Map();let documents=0,relations=0;
  for(const p of sources)for(const [file,entry] of inventories.get(p.name).files){
   if(markdown(file))nodes.set(key(p.name,file),{repo:p.name,path:file,title:entry.metadata?.title||file,url:url(p.name,file),revision:p.revision});
  }
  for(const p of sources){
   const inv=inventories.get(p.name),sourceIdentity=pinKey([p]);
   let source=extracted.get(p.name);
   if(source?.identity!==sourceIdentity){
    const rows=[];
    for(const [file,text] of reader.textSnapshot(p.name,p.revision)){
     if(!markdown(file)||isGeneratedNavigationDoc(file))continue;
     const entry=inv.files.get(file);if(!entry)continue;
     const links=extractMarkdownLinks(text.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/,'')).map(x=>x.url);
     rows.push({file,links});
    }
    source={identity:sourceIdentity,rows};extracted.set(p.name,source);
   }
   for(const {file,links} of source.rows){
    documents++;
    const from=key(p.name,file),targets=new Set();
    for(const href of links){
     let repo=p.name,target;
     if(/^https?:\/\//i.test(href)){
      const resolved=resolver.resolve(href);if(!resolved||resolved.type!=='file')continue;
      const link=new URL(resolved.local,'https://corpus.invalid');
      // A pinned historical URL is not a declaration about the current revision.
      if(link.searchParams.has('rev'))continue;
      const parts=link.pathname.slice(1).split('/').map(decodeURIComponent);repo=parts.shift();target=parts.join('/');
     }else{
      if(/^[a-z][a-z0-9+.-]*:|^[/\\]/i.test(href))continue;
      target=path.posix.normalize(path.posix.join(path.posix.dirname(file),href));
     }
     if(!markdown(target)||!inventories.get(repo)?.files.has(target))continue;
     const to=key(repo,target);if(to!==from)targets.add(to);
    }
    if(!targets.size)continue;
    const row=nodes.get(from);
    for(const to of targets){if(!incoming.has(to))incoming.set(to,[]);incoming.get(to).push(row);relations++;}
   }
  }
  if(pinKey(pins())!==identity)throw Error('backlink_snapshot_changed');
  for(const rows of incoming.values())rows.sort((a,b)=>compare(a.repo,b.repo)||compare(a.path,b.path));
  return {identity,incoming,nodes,documents,relations,pins:sources};
 }
 function readGraph(project){
  for(let attempt=0;;attempt++){
   try{
    const sources=pins(),identity=pinKey(sources);
    if(cached?.identity!==identity)cached=build(sources,identity);
    const result=project(cached);
    if(pinKey(pins())!==identity)throw Error('backlink_snapshot_changed');
    return result;
   }catch(error){
    if(attempt||!['published_snapshot_changed','backlink_snapshot_changed'].includes(error.message))throw error;
   }
  }
 }
 function backlinks(repo,file){return readGraph(g=>{
  const target=g.nodes.get(key(repo,file));if(!target)throw Error('backlink_snapshot_changed');
  return {target:{repo,path:file,url:target.url,revision:target.revision},scope:'published_markdown',documents:g.documents,relations:g.relations,pins:g.pins,backlinks:g.incoming.get(key(repo,file))||[]};
 });}
 function situated(book){return readGraph(g=>{
  const revisions=new Map(g.pins.map(p=>[p.name,p.revision]));
  if(revisions.get('cogentia')!==book.scope_revision||book.documents.some(d=>revisions.get(d.repo)!==d.revision))throw Error('situated_book_revision_changed');
  const members=new Map(book.documents.filter(d=>markdown(d.path)).map(d=>[key(d.repo,d.path),d]));
  const nodes=new Map();
  for(const [id,d] of members){if(!g.nodes.has(id))throw Error('situated_book_revision_changed');nodes.set(id,{...d,member:true});}
  const relations=[],summary={documents:members.size,internal:0,incoming:0,outgoing:0};
  for(const [to,rows] of g.incoming)for(const row of rows){
   const from=key(row.repo,row.path),insideFrom=members.has(from),insideTo=members.has(to);
   if(!insideFrom&&!insideTo)continue;
   const kind=insideFrom&&insideTo?'internal':insideTo?'incoming':'outgoing';
   for(const id of [from,to])if(!nodes.has(id))nodes.set(id,{...g.nodes.get(id),member:false});
   relations.push({from:row.url,to:g.nodes.get(to).url,kind});summary[kind]++;
  }
  relations.sort((a,b)=>compare(a.from,b.from)||compare(a.to,b.to));
  return {book:book.id,scope:'declared_public_markdown',pins:g.pins,summary,nodes:[...nodes.values()],relations,unavailable_declared_sources:book.unavailable_declared_sources};
 });}
 return {backlinks,situated};
}

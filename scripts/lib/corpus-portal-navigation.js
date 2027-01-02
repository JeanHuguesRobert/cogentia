// Public discovery over the existing Context Search and published navigation sources.
import * as yaml from 'js-yaml';
import {readIndexGeneration} from './living-book-factory/index-refresh.mjs';
import {encodeCorpusPath} from './corpus-portal.js';
import {createCorpusReferenceResolver} from './corpus-reference-resolver.js';
import {visibleLines,compileLexicalMatcher} from './lexical-occurrences.mjs';
import {isGeneratedNavigationDoc} from './document-classifier.js';

function getText(reader,repo,file) {
  const x=reader.read(repo,file);
  return x?.bytes?x.bytes.toString('utf8'):null;
}
function jsonSource(reader,repo,file){
  const text=getText(reader,repo,file);
  return text?JSON.parse(text):null;
}
function available(reader,repo,file){
  const inv=reader.referenceInventory(repo);
  const x=inv?.files.get(file);
  return x&&x.size<=inv.maxResource?x:null;
}
export function buildBookCatalogue(reader){
  const profile=jsonSource(reader,'barons-Mariani','scripts/ops/living-book-publication-profiles.json');
  const publicWeb=jsonSource(reader,'operium','profiles/public-web.json');
  if(profile?.schema!=='living-book.publication-profiles/v1'||!Array.isArray(publicWeb?.published_books))return [];
  const books=[];
  for(const id of publicWeb.published_books){
    const book=profile.books?.[id];
    if(!book||typeof book.canonical_host!=='string'||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(book.canonical_host))continue;
    const project=[id,book.origin_slug].filter(x=>typeof x==='string'&&/^[\w-]+$/.test(x)).map(x=>'projects/'+x).find(p=>available(reader,'barons-Mariani',p+'/README.md'));
    if(!project)continue;
    const readme=available(reader,'barons-Mariani',project+'/README.md');
    const guidePath=['site/llms.txt','web/llms.txt'].map(p=>project+'/'+p).find(p=>available(reader,'barons-Mariani',p));
    const guide=guidePath&&getText(reader,'barons-Mariani',guidePath);
    const manifest=getText(reader,'barons-Mariani',project+'/living-book.yml');
    const meta=manifest?yaml.load(manifest)?.book:null;
    const title=meta?.title||guide?.match(/^# (.+)$/m)?.[1]||readme.metadata?.title||id;
    const description=meta?.description||readme.metadata?.description||guide?.match(/^> (.+)$/m)?.[1];
    const contribution=available(reader,'barons-Mariani',project+'/site/contribuer.html')?'https://'+book.canonical_host+'/contribuer.html':available(reader,'barons-Mariani',project+'/web/contribute.html')?'https://'+book.canonical_host+'/web/contribute.html':undefined;
    books.push({id,title:String(title),...(contribution?{contribution}:{}),...(description?{description:String(description).trim().slice(0,800)}:{}),site:'https://'+book.canonical_host+'/',source:encodeCorpusPath('barons-Mariani',project+'/README.md'),...(guide?{guide:encodeCorpusPath('barons-Mariani',guidePath)}:{})});
  }
  return books;
}
// Reuse the explicit Living Book index pilot, not another thematic registry.
export function situatedBookIds(reader){
  const cfg=yaml.load(getText(reader,'cogentia','research/indexing-scope.yml')||'null');
  if(cfg?.schema!=='living-book.index-refresh-scope/v0'||cfg.visibility!=='public'||!Array.isArray(cfg.books))return [];
  return cfg.books.filter(x=>typeof x==='string'&&/^[\w.-]+\/projects\/[a-z0-9-]+$/.test(x)).slice(0,100).map(x=>{
    const [repo,,id]=x.split('/');return {id,repo,project:'projects/'+id};
  });
}
export function buildSituatedBook(reader,id){
  const scopeRevision=reader.referenceInventory('cogentia')?.revision;
  const matches=situatedBookIds(reader).filter(x=>x.id===id);
  if(matches.length!==1)return null;
  const {repo,project}=matches[0],inventories=new Map();
  const inv=r=>{if(!inventories.has(r))inventories.set(r,reader.referenceInventory(r));return inventories.get(r);};
  const base=inv(repo);
  if(!base)return null;
  const pathOK=p=>typeof p==='string'&&p.length<=512&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\x00-\x1f]/.test(x));
  const readYAML=p=>{
    const x=reader.read(repo,p,base.revision);
    return x?.bytes?yaml.load(x.bytes.toString('utf8')):null;
  };
  const manifest=readYAML(project+'/living-book.yml');
  if(manifest?.schema!=='living-book/v1'||manifest.book?.id!==id||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(manifest.book.canonical_host||''))return null;
  const sel=manifest.projection?.selection;
  if(!pathOK(sel))return null;
  const selection=readYAML(project+'/'+sel);
  if(!selection||selection.frozen===true||selection.status==='frozen'||selection.source_scope!==undefined&&selection.source_scope!=='corpus-public')return null;
  const profile=readYAML(project+'/guide-profile.yml'),corpus=readYAML(project+'/corpus.yml');
  const resolver=createCorpusReferenceResolver(reader),docs=new Map();
  let unavailable=0;
  function add(r,p,role,declaredBy){
    if(!pathOK(p)||!/\.(md|markdown|ya?ml)$/i.test(p))return;
    const i=inv(r),e=i?.files.get(p);
    if(!e||e.size>i.maxResource){unavailable++;return;}
    const key=r+'\0'+p;
    if(docs.has(key)){const d=docs.get(key);if(!d.declared_by.includes(declaredBy))d.declared_by.push(declaredBy);return;}
    if(docs.size>=250)throw Error('situated_book_scope_limit');
    docs.set(key,{repo:r,path:p,title:e.metadata?.title||p,role,declared_by:[declaredBy],url:encodeCorpusPath(r,p),revision:i.revision});
  }
  for(const [field,role] of [['chapters','Livre'],['magazine','Magazine'],['cases','Cas du Réel'],['annexes','Annexes']]){
    const v=selection[field]||[];
    for(const p of typeof v==='string'?[v]:Array.isArray(v)?v:[]){
      if(!pathOK(p))continue;
      const full=p.startsWith('projects/')||selection.source_scope==='corpus-public'&&p.startsWith('research/')?p:project+'/'+p;
      if(full.startsWith(project+'/')||selection.source_scope==='corpus-public'&&full.startsWith('research/'))add(repo,full,role,'selection');
    }
  }
  for(const p of [project+'/README.md',project+'/living-book.yml',project+'/corpus.yml',project+'/guide-profile.yml',project+'/'+sel])add(repo,p,'Orientation','manifest');
  for(const p of Array.isArray(profile?.sources)?profile.sources:[])add(repo,p,'Associé','guide-profile');
  for(const row of Array.isArray(corpus?.sources)?corpus.sources:[]){
    const p=row?.path;
    if(typeof p!=='string')continue;
    if(/^https?:/.test(p)){
      const found=resolver.resolve(p);
      if(found?.type==='file'){
        const u=new URL(found.local,'https://corpus.invalid'),[r,...parts]=u.pathname.slice(1).split('/').map(decodeURIComponent);
        add(r,parts.join('/'),'Associé','corpus');
      }
    }else add(repo,p,'Associé','corpus');
  }
  for(const p of Object.values(corpus?.architecture||{}))if(typeof p==='string'&&/\.(md|ya?ml)$/.test(p))add(repo,p,'Associé','corpus');
  const documents=[...docs.values()];
  if(!documents.some(d=>d.role==='Livre'))return null;
  // A concurrent publication cannot mix metadata from distinct revisions.
  for(const [r,i] of inventories)if(i&&reader.referenceInventory(r)?.revision!==i.revision)throw Error('situated_book_revision_changed');
  if(reader.referenceInventory('cogentia')?.revision!==scopeRevision)throw Error('situated_book_revision_changed');
  return {id,scope_revision:scopeRevision,title:String(manifest.book.title||id),site:'https://'+manifest.book.canonical_host+'/',description:'Vue documentaire située : sélection éditoriale et sources explicitement associées, admises dans le Corpus public.',documents,unavailable_declared_sources:unavailable,scope:'declared_public_sources'};
}
export function searchSituatedBook(reader,book,query){
  const scope=new Map();
  for(const d of book.documents){if(!scope.has(d.repo))scope.set(d.repo,new Set());scope.get(d.repo).add(d.path);}
  const status={complete:true};
  const rows=reader.literalSearch(query,{scope,status});
  for(const [repo,revision] of new Map(book.documents.map(d=>[d.repo,d.revision])))if(reader.referenceInventory(repo)?.revision!==revision)throw Error('situated_book_revision_changed');
  const byKey=new Map(book.documents.map(d=>[d.repo+'\0'+d.path,d]));
  const results=rows.map(r=>byKey.get(r.repo+'\0'+r.path)).filter(Boolean);
  return {query,mode:'literal',complete:status.complete,total_matches:status.total_matches??results.length,limit:30,results:results.slice(0,30)};
}

// Read the existing index, never calculate it in a visitor request.
export function buildSituatedIndex(reader,book,cache,{source=readIndexGeneration(cache),keyId}={}){
 const {generation,manifest,read}=source;
 if(!manifest.books.some(b=>b.book===book.id))return null;
 const index=read(book.id+'/analytical-index.json');
 if(index.schema!=='living-book.analytical-index/v0'||index.book!==book.id)return null;
 const repos=new Map(reader.listRepos().map(r=>[r.origin.toLowerCase(),r]));
 const inventories=new Map();
 function inventory(repo){
  if(!inventories.has(repo.name))inventories.set(repo.name,reader.referenceInventory(repo.name));
  return inventories.get(repo.name);
 }
 const scope=reader.read('cogentia','research/indexing-scope.yml');
 if(scope?.sha256!==manifest.scope_sha256)return null;
 const docs=new Map(book.documents.map(d=>[d.repo+'\0'+d.path,d]));
 const inputs=[...index.inputs.documents,...index.inputs.registries,index.inputs.manifest,index.inputs.selection,index.inputs.local_policy,index.global_keys.policy_source].filter(Boolean);
 const locations=new Map();
 for(const input of inputs){
  const source=input.source??input,repo=repos.get(source.repo?.toLowerCase());
  if(!repo)return null;
  const inv=inventory(repo),entry=inv?.files.get(source.path);
  if(!entry||entry.sha256!==input.sha256||entry.size>inv.maxResource)return null;
  if(input.part){
   const doc=docs.get(repo.name+'\0'+source.path);
   if(!doc||doc.revision!==inv.revision||doc.role!==input.part)return null;
   locations.set(input.path,{doc,canonical:'https://github.com/'+inv.origin+'/blob/'+inv.revision+'/'+source.path.split('/').map(encodeURIComponent).join('/')});
  }
 }
 const project=index.inputs.manifest.path.replace(/\/living-book\.yml$/,'');
 const owner=repos.get(index.inputs.manifest.repo.toLowerCase());
 if(!index.inputs.local_policy&&inventory(owner)?.files.has(project+'/indexing-keys.yml'))return null;
 const entries=index.entries.filter(e=>['registered','shared','local'].includes(e.kind)&&(!keyId||e.id===keyId)).map(e=>({
  id:e.id,label:e.label,kind:e.kind,forms:e.forms,locations:e.hits.map(h=>{
   const loc=locations.get(h.path);
   if(!loc)throw Error('index_location_outside_scope');
   return {title:loc.doc.title,section:h.section,line:h.line,part:h.part,url:loc.canonical+'#L'+h.line,document:loc.doc.url,forms:h.forms||[]};
  })
 }));
 for(const [repo,inv] of inventories)if(reader.referenceInventory(repo)?.revision!==inv.revision)return null;
 return {generation,entries,coverage:{documents:index.inputs.documents.length,...(keyId?{excluded:index.local_keys?.excluded?.includes(keyId)||false}:{})},description:'Clés retenues et localisations lexicales dans la sélection de travail. Les candidats ne sont pas publiés dans cet index.'};
}
// Reuse the published index generation, not a new lexical store. Verify its
// global authorities before exposing keys, and each book before exposing hits.
export const conceptKeyUrl=id=>'/concepts?'+new URLSearchParams({key:id});
export function readConceptKeys(reader,cache){
 const source=readIndexGeneration(cache),global=source.read('index-global.json');
 if(global.schema!=='living-book.global-index-keys/v0')throw Error('invalid_global_index_keys');
 const pins=reader.listRepos(),byOrigin=new Map(pins.map(r=>[r.origin.toLowerCase(),r]));
 const scope=reader.read('cogentia','research/indexing-scope.yml');
 if(scope?.sha256!==source.manifest.scope_sha256)throw Error('concept_keys_stale');
 for(const row of [...global.registries,...(global.policy_source?[global.policy_source]:[])]){
  const loc=row.source??row,repo=byOrigin.get(loc.repo?.toLowerCase());
  const inv=repo&&reader.referenceInventory(repo.name),entry=inv?.files.get(loc.path);
  if(!entry||entry.sha256!==row.sha256||inv.revision!==repo.revision)throw Error('concept_keys_stale');
 }
 const keys=global.keys.filter(k=>['registered','shared'].includes(k.kind));
 return {source,keys,pins};
}
export function buildConceptOccurrences(reader,cache,id){
 const {source,keys,pins}=readConceptKeys(reader,cache),key=keys.find(k=>k.id===id);
 if(!key)return null;
 // One consistent request-local inventory for all books. The underlying
 // published refs are re-observed before any result is returned.
 const inventories=new Map(),byName=new Map(pins.map(p=>[p.name,p]));
 const situatedReader={...reader,listRepos:()=>[...pins],referenceInventory:name=>{
  if(!inventories.has(name)){
   const pin=byName.get(name),inv=pin&&reader.referenceInventory(name);
   if(pin&&(!inv||inv.revision!==pin.revision||inv.origin!==pin.origin))throw Error('concept_snapshot_changed');
   inventories.set(name,inv||null);
  }
  return inventories.get(name);
 },read:(name,file,revision)=>{
  const pin=byName.get(name);return pin?reader.read(name,file,revision||pin.revision):null;
 }};
 const books=[],uniqueDocs=new Set(),uniqueLines=new Set();
 for(const {id:bookId} of situatedBookIds(situatedReader)){
  const url='/livres-vivants/'+bookId+'/index';
  try{
   const book=buildSituatedBook(situatedReader,bookId),index=book&&buildSituatedIndex(situatedReader,book,cache,{source,keyId:id});
   if(!index){books.push({id:bookId,url,status:'unavailable'});continue;}
   const locations=index.entries[0]?.locations||[];
   for(const hit of locations){uniqueDocs.add(hit.document);uniqueLines.add(hit.document+'\0'+hit.line);}
   books.push({id:bookId,title:book.title,url,status:index.coverage.excluded?'excluded':'indexed',documents:index.coverage.documents,locations});
  }catch{books.push({id:bookId,url,status:'unavailable'});}
 }
 if(JSON.stringify(reader.listRepos().sort((a,b)=>a.name.localeCompare(b.name)))!==JSON.stringify(pins.sort((a,b)=>a.name.localeCompare(b.name))))throw Error('concept_snapshot_changed');
 return {key:{...key,url:conceptKeyUrl(key.id)},generation:source.generation,scope:'analytical_indexes_of_enrolled_living_books',books,summary:{documents:uniqueDocs.size,lines:uniqueLines.size,indexed_books:books.filter(b=>b.status==='indexed').length,unavailable_books:books.filter(b=>b.status==='unavailable').length},search_url:'/search?'+new URLSearchParams({q:key.label})};
}
// Explicit expansion beyond a situated index. One disposable result cache,
// keyed by the admitted pins and authoritative lexical generation; never
// retain source texts or build a second corpus-wide lexical index.
export function createCorpusConceptOccurrences(reader,cache){
 let latest;
 const compare=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
 const pinIdentity=pins=>JSON.stringify([...pins].sort(compare));
 return (id,page=1)=>{
  const {source,keys,pins}=readConceptKeys(reader,cache),key=keys.find(k=>k.id===id);
  if(!key)return null;
  const identity=source.generation+'\0'+id+'\0'+pinIdentity(pins);
  if(latest?.identity!==identity){
   latest=null;
   const match=compileLexicalMatcher(key.forms),documents=[],coverage=[];
   let lines=0,scanned=0;
   for(const pin of [...pins].sort(compare)){
    const inv=reader.referenceInventory(pin.name);
    if(!inv||inv.revision!==pin.revision||inv.origin!==pin.origin)throw Error('concept_snapshot_changed');
    let repoScanned=0,repoMatched=0,repoLines=0;
    try{
     reader.textSnapshot(pin.name,pin.revision,(file,raw)=>{
      if(!/\.md$/i.test(file)||isGeneratedNavigationDoc(file))return;
      const entry=inv.files.get(file);if(!entry)return;
      const fm=raw.match(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/),body=fm?raw.slice(fm[0].length):raw,offset=fm?fm[0].split('\n').length-1:0;
      repoScanned++;
      let count=0,section=entry.metadata?.title||file;
      const locations=[];
      for(const line of visibleLines({body,offset},{excludeAuto:true})){
       if(line.heading)section=line.heading.title;
       const forms=match(line.text);if(!forms.length)continue;
       count++;
       if(locations.length<3)locations.push({line:line.line,section:Buffer.from(String(section).slice(0,240)).toString('utf8'),forms});
      }
      if(!count)return;
      repoMatched++;repoLines+=count;
      const document=encodeCorpusPath(pin.name,file),canonical='https://github.com/'+pin.origin+'/blob/'+pin.revision+'/'+file.split('/').map(encodeURIComponent).join('/');
      documents.push({repo:pin.name,path:file,title:entry.metadata?.title||file,document,revision:pin.revision,lines:count,locations:locations.map(l=>({...l,url:canonical+'#L'+l.line}))});
     });
    }catch(error){
     if(error.message!=='published_snapshot_too_large')throw error;
     coverage.push({repo:pin.name,status:'unavailable',reason:error.message});continue;
    }
    scanned+=repoScanned;lines+=repoLines;
    coverage.push({repo:pin.name,status:'scanned',documents:repoScanned,matches:repoMatched,lines:repoLines});
   }
   documents.sort((a,b)=>b.lines-a.lines||(a.document<b.document?-1:a.document>b.document?1:0));
   if(pinIdentity(reader.listRepos())!==pinIdentity(pins))throw Error('concept_snapshot_changed');
   latest={identity,documents,coverage,summary:{documents:documents.length,lines,scanned_documents:scanned,scanned_repositories:coverage.filter(r=>r.status==='scanned').length,unavailable_repositories:coverage.filter(r=>r.status==='unavailable').length}};
  }
  if(pinIdentity(reader.listRepos())!==pinIdentity(pins))throw Error('concept_snapshot_changed');
  const pageSize=100;
  return {key:{...key,url:conceptKeyUrl(key.id)},generation:source.generation,scope:'published_markdown_corpus',pins,coverage:latest.coverage,summary:latest.summary,documents:latest.documents.slice((page-1)*pageSize,page*pageSize),page,page_size:pageSize,pages:Math.max(1,Math.ceil(latest.documents.length/pageSize))};
 };
}
export function buildConceptCatalogue(reader){
  const resolver=createCorpusReferenceResolver(reader);
  const indexes=[];
  for(const repo of reader.listRepos()){
    const entry=available(reader,repo.name,'research/concepts.md');
    if(entry)indexes.push({title:repo.name,url:encodeCorpusPath(repo.name,'research/concepts.md')});
  }
  const projection=getText(reader,'cogentia','llms.txt')||'';
  const seed=projection.split('## Key Seed Doctrines & Resolution Map')[1]?.split(/^## /m)[0]||'';
  const concepts=[];
  for(const match of seed.matchAll(/^- \*\*(.+?)\*\*: \[([^\n]+?)\]\((https?:\/\/[^\s)]+)\)\r?\n\s*- Aliases: ([^\n]+)/gm)){
    const target=resolver.resolve(match[3]);
    if(target)concepts.push({title:match[1],aliases:match[4].split(',').map(x=>x.trim()).filter(Boolean),url:target.local,canonical:target.canonical});
  }
  return {concepts,indexes};
}
export function createPublicPortalSearch(reader,{fetchImpl=fetch,baseUrl='http://127.0.0.1:8790',timeoutMs=5000}={}){
  const url=new URL(baseUrl);
  if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('invalid_public_search_origin');
  let active=0;
  return async query=>{
    if(active>=4)throw Error('search_busy');
    active++;
    try{
      const target=new URL('/api/context/search',url);
      target.search=new URLSearchParams({q:query,mode:'keyword',limit:'30'});
      const r=await fetchImpl(target,{headers:{Accept:'application/json','X-Cogentia-Entry':'public'},redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
      if(!r.ok)throw Error('search_unavailable');
      const body=await r.json();
      if(body?.ok!==true||body.view!=='public'||!Array.isArray(body.results))throw Error('search_not_public');
      const repos=new Set(reader.listRepos().map(x=>x.name)),cache=new Map(),seen=new Set(),results=[];
      const exact=reader.literalSearch?reader.literalSearch(query):[];
      for(const row of [...exact,...body.results.slice(0,30)]){
        if(row.visibility!=='public'||!repos.has(row.repo)||typeof row.path!=='string')continue;
        if(!cache.has(row.repo))cache.set(row.repo,reader.referenceInventory(row.repo));
        const inv=cache.get(row.repo),entry=inv?.files.get(row.path),key=row.repo+'\0'+row.path;
        if(!entry||entry.size>inv.maxResource||seen.has(key))continue;
        seen.add(key);
        // Rank from the existing public index, but display metadata only from
        // the currently admitted published blob, never stale indexed snippets.
        results.push({title:entry.metadata?.title||row.path,description:entry.metadata?.description||null,repo:row.repo,path:row.path,url:encodeCorpusPath(row.repo,row.path),revision:inv.revision,canonical:'https://github.com/'+inv.origin+'/blob/'+inv.revision+'/'+row.path.split('/').map(encodeURIComponent).join('/')});
        if(results.length>=15)break;
      }
      return {query,mode:'keyword',source:reader.literalSearch?'Published literal matches + Cogentia Context Search':'Cogentia Context Search',results};
    }finally{active--;}
  };
}

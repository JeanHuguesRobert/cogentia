// Public discovery over the existing Context Search and published navigation sources.
import * as yaml from 'js-yaml';
import {encodeCorpusPath} from './corpus-portal.js';
import {createCorpusReferenceResolver} from './corpus-reference-resolver.js';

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
    const manifest=getText(reader,'barons-Mariani',project+'/living-book.yml')||getText(reader,'barons-Mariani',project+'/manifest.yml');
    const meta=manifest?yaml.load(manifest)?.book:null;
    const title=meta?.title||guide?.match(/^# (.+)$/m)?.[1]||readme.metadata?.title||id;
    const description=meta?.description||readme.metadata?.description||guide?.match(/^> (.+)$/m)?.[1];
    const contribution=available(reader,'barons-Mariani',project+'/site/contribuer.html')?'https://'+book.canonical_host+'/contribuer.html':available(reader,'barons-Mariani',project+'/web/contribute.html')?'https://'+book.canonical_host+'/web/contribute.html':undefined;
    books.push({id,title:String(title),...(contribution?{contribution}:{}),...(description?{description:String(description).trim().slice(0,800)}:{}),site:'https://'+book.canonical_host+'/',source:encodeCorpusPath('barons-Mariani',project+'/README.md'),...(guide?{guide:encodeCorpusPath('barons-Mariani',guidePath)}:{})});
  }
  return books;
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

import http from 'node:http';
import {ADMITTED_DOCUMENT} from './corpus-discovery-observer.js';
import path from 'node:path';
import {sendReadRepresentation} from './http-representation.mjs';
import { Marked } from 'marked';
import { createCorpusReferenceResolver, adaptCorpusText } from './corpus-reference-resolver.js';
import { buildPortalModel, portalMarkdown, sitemapEntries, seoIndexable, normalizePublicBase } from './corpus-portal.js';

import { buildBookCatalogue, buildConceptCatalogue, situatedBookIds, buildSituatedBook, searchSituatedBook, buildSituatedIndex, readConceptKeys, buildConceptOccurrences, createCorpusConceptOccurrences, conceptKeyUrl } from './corpus-portal-navigation.js';
import { buildTagFilter, parseLabelSelector, tagFilterUrl, documentTags } from './corpus-tag-filter.js';
import { createCorpusBacklinks } from './corpus-backlinks.js';
import { buildCarnetsCatalogue, hasCarnetsCatalogue } from './corpus-carnets.js';

const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const encodePath = parts => '/' + parts.map(encodeURIComponent).join('/');
const decoder = new TextDecoder('utf-8', { fatal: true });
function safeLink(href) {
  if (typeof href !== 'string' || /[\x00-\x20\x7f\\]/.test(href) || href.startsWith('//')) return null;
  try {
    const target = new URL(href, 'https://corpus.invalid/');
    if (!['https:', 'http:'].includes(target.protocol)) return null;
    return href;
  } catch { return null; }
}
function markdown(text,resolver,{demoteHeadings=false}={}) {
  const anchors = new Map();
  const parser = new Marked({ renderer: {
    html({text}) { return escape(text); },
    link({href,tokens,text}) {
      const label = tokens ? this.parser.parseInline(tokens) : escape(text);
      const safe = safeLink(href);
      if(safe===null)return label;
      const found=resolver?.resolve(safe);
      if(!found)return '<a href="'+escape(safe)+'">'+label+'</a>';
      return '<a href="'+escape(found.local)+'" data-canonical-url="'+escape(found.canonical)+'">'+label+'</a> <small>(<a rel="external" href="'+escape(found.canonical)+'">GitHub source</a>)</small>';
    },
    image({href,text}) {
      const safe = safeLink(href);
      if (safe === null) return escape(text);
      const found=resolver?.resolve(safe);
      if(found) {
        const url=new URL(found.local,'https://corpus.invalid');url.searchParams.set('format','raw');
        return '<img src="'+escape(url.pathname+url.search)+'" alt="'+escape(text)+'" loading="lazy"> <small>(<a rel="external" href="'+escape(found.canonical)+'">GitHub source</a>)</small>';
      }
      // A repository asset is a byte resource, not an HTML file-browser page.
      if (/^(?:https?:|#)/i.test(safe)) return '<a href="' + escape(safe) + '">' + escape(text || safe) + '</a>';
      const raw = safe + (safe.includes('?') ? '&' : '?') + 'format=raw';
      return '<img src="' + escape(raw) + '" alt="' + escape(text) + '" loading="lazy">';
    },
    heading({tokens,depth,text}) {
      const base = String(text || '').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().replace(/\s+/g,'-') || 'section';
      const n = anchors.get(base) || 0; anchors.set(base,n+1);
      const id = n ? base+'-'+n : base;
      if(demoteHeadings)depth=Math.min(depth+1,6);
      return '<h'+depth+' id="'+escape(id)+'">'+this.parser.parseInline(tokens)+'</h'+depth+'>\n';
    }
  }});
  return parser.parse(text);
}
function html(title, body, options={}) {
  const {metadata={},canonical,alternates=[],schema,lang=/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(metadata.language||'')?metadata.language:'en',indexable=false}=options;
  const meta=(name,content,property=false)=>content?'<meta '+(property?'property':'name')+'="'+escape(name)+'" content="'+escape(content)+'">':'';
  const jsonLd=schema?'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,'\\u003c')+'</script>':'';
  const links=(canonical?'<link rel="canonical" href="'+escape(canonical)+'">':'')+alternates.map(a=>'<link rel="alternate" type="'+escape(a.type)+'" href="'+escape(a.url)+'">').join('');
  return '<!doctype html><html lang="'+escape(lang)+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title>'+meta('description',metadata.description)+meta('robots',indexable?'index,follow':'noindex,follow')+meta('og:title',title,true)+meta('og:description',metadata.description,true)+meta('og:url',canonical,true)+meta('og:type',schema?.['@type']==='Article'?'article':'website',true)+links+jsonLd+'<style>body{font:16px/1.6 system-ui,sans-serif;max-width:76rem;margin:2rem auto;padding:0 1.25rem;color:#25312f;background:#fafbf9}a{color:#18554d}header{border-bottom:1px solid #d5ded8;padding-bottom:.9rem;margin-bottom:1.75rem}header a{font-weight:650}nav,small{color:#53615b}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;text-align:left;padding:.4rem}pre{overflow:auto;background:#edf1ee;padding:1rem}code{overflow-wrap:anywhere}img{max-width:100%}article{max-width:72rem}.hero{max-width:58rem;padding:1.2rem 0}.hero h1{font-size:clamp(2rem,4vw,3rem);line-height:1.15;margin:.3rem 0}.hero p{font-size:1.15rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1rem;margin:1.3rem 0 2rem}.panel{background:white;border:1px solid #d5ded8;border-radius:.65rem;padding:1.1rem}.panel h2{margin:0;font-size:1.15rem}.panel p{margin:.5rem 0}.panel ul{padding-left:1.2rem;margin:.5rem 0}footer{margin-top:2rem;border-top:1px solid #d5ded8;padding-top:1rem;color:#53615b}h1,h2,h3{line-height:1.3}a:focus-visible{outline:2px solid #18554d;outline-offset:3px}</style></head><body><header><a href="/">Living Corpus</a> · <a href="/#depots">Dépôts / Repositories</a> · <a href="/llms.txt">LLM</a> <small>Corpus File Browser</small></header><main>'+body+'</main></body></html>';
}
function searchForm(query='',action='/search') {
  return '<form action="'+escape(action)+'" method="get" role="search"><label for="q">Rechercher dans le Corpus</label> <input id="q" name="q" type="search" maxlength="160" value="'+escape(query)+'" required> <button type="submit">Rechercher</button></form>';
}
function portalHTML(model,base) {
  const list=links=>'<ul>'+links.map(l=>'<li><a href="'+escape(l.url)+'">'+escape(l.title)+'</a></li>').join('')+'</ul>';
  const content='<section class="hero"><p>Cogentia Commons · Fractanet</p><h1>'+escape(model.title)+'</h1><p>'+escape(model.description)+'</p><p><a href="#comprendre">Commencer la lecture</a> · <a href="/nouveautes">Quoi de neuf ?</a> · <a href="#agents">Accès agents</a> · <a href="#depots">Sources</a></p></section>'+
    searchForm()+'<div class="grid">'+model.sections.map(s=>'<section class="panel" id="'+escape(s.id)+'"><h2>'+escape(s.title)+'</h2><p>'+escape(s.description)+'</p>'+list(s.links)+'</section>').join('')+'</div>'+
    '<section class="panel" id="agents"><h2>Accès direct pour les agents artificiels</h2><p>Mêmes connaissances, plusieurs représentations. Navigation sans JavaScript ni authentification.</p>'+list(model.agents)+'</section>'+
    '<section id="depots"><h2>Dépôts publics ('+model.repositories.length+')</h2>'+list(model.repositories.map(r=>({title:r.name,url:r.url})))+'</section>'+
    '<footer>Institut Mariani · Cogentia Commons · Nœud : '+escape(model.node)+' · <a href="/?format=markdown">Markdown</a> · <a href="/?format=json">JSON</a></footer>';
  const canonical=base?base+'/':undefined;
  return html(model.title,content,{metadata:model,canonical,indexable:true,lang:model.language,
    alternates:[{type:'text/markdown',url:'/?format=markdown'},{type:'application/json',url:'/?format=json'}],
    schema:{'@context':'https://schema.org','@type':'WebSite',name:model.title,description:model.description,inLanguage:model.language,...(canonical?{url:canonical}:{})}});
}
function stripFrontmatter(text) {
  return text.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/,'');
}
function docSchema(metadata,canonical,source) {
  const result={'@context':'https://schema.org','@type':'Article',headline:metadata.title,description:metadata.description,inLanguage:metadata.language,url:canonical,isBasedOn:source};
  if(metadata.creator||metadata.author)result.author={'@type':'Person',name:metadata.creator||metadata.author};
  if(/^\d{4}-\d{2}-\d{2}$/.test(metadata.last_modified_at||''))result.dateModified=metadata.last_modified_at;
  return result;
}
function crumbs(parts) {
  return '<nav><a href="/">Corpus</a>'+parts.map((p,i) => ' / <a href="'+escape(encodePath(parts.slice(0,i+1))+(i===parts.length-1?'':'/'))+'">'+escape(p)+'</a>').join('')+'</nav>';
}
function provenance(x) {
  return '<p><small>Branch: '+escape(x.branch)+' · Revision: <code>'+escape(x.revision)+'</code> · <a href="https://github.com/'+escape(x.origin)+'/tree/'+escape(x.revision)+'">GitHub source</a></small></p>';
}
function listing(x, parts) {
  return html(parts.join('/') || 'Corpus', crumbs(parts)+'<h1>'+escape(parts.at(-1) || 'Corpus')+'</h1>'+provenance(x)+
    '<p><a href="?format=json">JSON inventory</a></p><table><thead><tr><th>Name</th><th>Type</th><th>Bytes</th><th>Last modified (UTC)</th></tr></thead><tbody>'+
    '<tr><td><a href="'+escape(encodePath(parts.slice(0,-1))+(parts.length>1?'/':''))+'">../</a></td><td>Parent</td><td></td><td></td></tr>'+
    x.entries.map(e => '<tr><td><a href="'+escape(encodePath([...parts,e.name])+(e.type==='directory'?'/':''))+'">'+escape(e.name)+(e.type==='directory'?'/':'')+'</a></td><td>'+escape(e.type)+'</td><td>'+escape(e.size ?? '')+'</td><td>'+(e.modifiedAt?'<time datetime="'+escape(e.modifiedAt)+'">'+escape(e.modifiedAt.slice(0,16).replace('T',' '))+'</time>':'—')+'</td></tr>').join('')+'</tbody></table>');
}
function parseTarget(target) {
  const raw = target.split('?')[0];
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) throw Error('bad_path');
  const chunks = raw.slice(1).split('/');
  if (chunks.at(-1) === '') chunks.pop();
  const parts = chunks.map(p => {
    const x = decodeURIComponent(p);
    if (!x || x==='.' || x==='..' || /[\/\\\x00-\x1f\x7f]/.test(x) || x.toLowerCase()==='.git') throw Error('bad_path');
    return x;
  });
  const url = new URL(target,'http://localhost');
  const revision=url.searchParams.get('rev');
  if(revision&&!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(revision))throw Error('bad_revision');
  return {parts,format:url.searchParams.get('format') || 'html',explicitFormat:url.searchParams.has('format'),revision,slash:raw.endsWith('/')};
}
function contentType(file) {
  return ({'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon'})[path.extname(file).toLowerCase()];
}
function textOf(bytes) {
  try { const s = decoder.decode(bytes); return s.includes('\0') ? null : s; } catch { return null; }
}
const security = {'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'",'Referrer-Policy':'no-referrer','Cache-Control':'no-cache'};
function send(req,res,status,body,type='text/plain; charset=utf-8',extra={}) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const headers = {...security,'Content-Type':type,'X-Robots-Tag':'noindex, follow',...extra};
  res.setHeader('Content-Type',headers['Content-Type']);
  if (status===200) return sendReadRepresentation(req,res,bytes,headers);
  res.writeHead(status,{...headers,'Content-Length':bytes.length});
  res.end(req.method==='HEAD' ? undefined : bytes);
}
const formSecurity="sandbox allow-forms; default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'";
function discoveryPage(req,res,format,model,body,{base,route,indexable=false,form=false}={}){
  if(format==='json'){json(req,res,model);return;}
  if(format==='markdown'||format==='llm'){send(req,res,200,model.markdown,format==='markdown'?'text/markdown; charset=utf-8':'text/plain; charset=utf-8');return;}
  if(format==='raw'){send(req,res,400,'No RAW representation for a derived catalogue\n');return;}
  const canonical=indexable&&base?base+route:undefined;
  page(req,res,html(model.title,body,{metadata:{language:'fr',description:model.description},canonical,indexable,
    alternates:[{type:'text/markdown',url:model.markdownUrl},{type:'application/json',url:model.jsonUrl}]}),
    {'X-Robots-Tag':indexable?'index, follow':'noindex, follow',...(form?{'Content-Security-Policy':formSecurity}:{})});
}
const json = (req,res,value) => send(req,res,200,JSON.stringify(value,null,2)+'\n','application/json; charset=utf-8');
const page = (req,res,value,headers={}) => send(req,res,200,value,'text/html; charset=utf-8',headers);
export function createCorpusFileBrowser(reader,options) {
  return http.createServer(createCorpusRequestHandler(reader,options));
}
export function createCorpusRequestHandler(reader,{nodeId='unspecified',onError=()=>{},publicBaseUrl,search,workGraph,observeRequest,startupSource=null,indexCache}={}) {
  const base=normalizePublicBase(publicBaseUrl);
  const documentGraph=createCorpusBacklinks(reader);
  const corpusConcepts=indexCache&&createCorpusConceptOccurrences(reader,indexCache);
  return async (req,res)=>{
    if(observeRequest)observeRequest(req,res);
    if (!['GET','HEAD'].includes(req.method)) {send(req,res,405,'Method not allowed\n',undefined,{Allow:'GET, HEAD'});return;}
    let target;
    try {target=parseTarget(req.url);} catch {send(req,res,404,'Not found\n');return;}
    const {parts,format,explicitFormat,revision,slash}=target;
    if (!['html','json','raw','llm','markdown'].includes(format)) {send(req,res,400,'Unsupported format\n');return;}
    try {
      if(parts.length===1&&parts[0]==='graph'&&workGraph){
        if(revision){send(req,res,404,'Not found\n');return;}
        if(format==='raw'){send(req,res,400,'No RAW representation for a derived graph\n');return;}
        let graph;try{graph=await workGraph();}catch{send(req,res,503,'Graphe temporairement indisponible\n');return;}
        if(format==='json'){json(req,res,graph);return;}
        const title='Graphe vivant — Living Corpus',description=graph.summary.entities+' entités · '+graph.summary.relations+' relations · '+(graph.complete?'Sources observées':'Couverture partielle');
        const md='# '+title+'\n\n'+description+'\n\n[JSON](/graph?format=json)\n\n'+graph.entities.map(n=>'- ['+String(n.label||n.id).replace(/[\[\]<>]/g,'')+']('+(n.url||n.source)+')').join('\n')+'\n';
        const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p><a href="/graph?format=json">Graphe JSON</a></p><ul>'+graph.entities.map(n=>'<li><a href="'+escape(n.url||n.source)+'">'+escape(n.label||n.id)+'</a></li>').join('')+'</ul>';
        discoveryPage(req,res,format,{...graph,title,description,markdown:md,markdownUrl:'/graph?format=markdown',jsonUrl:'/graph?format=json'},body,{base,route:'/graph'});return;
      }
      if(parts[0]==='livres-vivants'&&parts.length>=2){
        if(revision||parts.length>3||parts.length===3&&!['llms.txt','search','index','graph'].includes(parts[2])){send(req,res,404,'Not found\n');return;}
        const book=buildSituatedBook(reader,parts[1]);
        if(!book){send(req,res,404,'Not found\n');return;}
        const route='/livres-vivants/'+book.id,actual=route+(parts[2]?'/'+parts[2]:''),params=new URL(req.url,'http://localhost').searchParams;
        if(slash){send(req,res,308,'Moved\n',undefined,{Location:actual+(params.size?'?'+params:'')});return;}
        if(parts[2]==='graph'){
          if(format==='raw'){send(req,res,400,'No RAW representation for a derived graph\n');return;}
          const graph=documentGraph.situated(book),title='Graphe documentaire — '+book.title;
          const {documents,internal,incoming,outgoing}=graph.summary;
          const description=documents+' documents Markdown · '+internal+' liens internes · '+incoming+' liens entrants du Corpus · '+outgoing+' liens sortants vers le Corpus.'+(graph.unavailable_declared_sources?' · Certaines sources déclarées ne sont pas accessibles.':'');
          const link=(u,t)=>'<a href="'+escape(u)+'">'+escape(t)+'</a>';
          const byUrl=new Map(graph.nodes.map(n=>[n.url,n]));
          const groups=[['internal','Liens internes'],['incoming','BackLinks depuis le Corpus'],['outgoing','Liens vers le Corpus']];
          const mdLink=u=>{const n=byUrl.get(u);return '['+n.title.replace(/[\[\]<>]/g,'')+']('+u+'?rev='+n.revision+')';};
          const docLink=u=>{const n=byUrl.get(u);return link(u+'?rev='+n.revision,n.title);};
          const md='# '+title+'\n\n'+description+'\n\n[Corpus situé]('+route+')\n\n## Documents du Livre\n\n'+graph.nodes.filter(n=>n.member).map(n=>'- '+mdLink(n.url)+' · [BackLinks]('+n.url+'?view=backlinks)').join('\n')+'\n\n'+groups.map(([kind,label])=>'## '+label+'\n\n'+graph.relations.filter(e=>e.kind===kind).map(e=>'- '+mdLink(e.from)+' → '+mdLink(e.to)).join('\n')).join('\n\n')+'\n';
          const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p>'+link(route,'Corpus situé')+' · '+link(actual+'?format=json','JSON')+'</p><h2>Documents du Livre</h2><ul>'+graph.nodes.filter(n=>n.member).map(n=>'<li>'+docLink(n.url)+' · '+link(n.url+'?view=backlinks','BackLinks')+'</li>').join('')+'</ul>'+groups.map(([kind,label])=>'<h2>'+escape(label)+'</h2><ul>'+graph.relations.filter(e=>e.kind===kind).map(e=>'<li>'+docLink(e.from)+' → '+docLink(e.to)+'</li>').join('')+'</ul>').join('');
          discoveryPage(req,res,format,{...graph,title,description,markdown:md,markdownUrl:actual+'?format=markdown',jsonUrl:actual+'?format=json'},body,{base,route:actual});return;
        }
        if(parts[2]==='index'){
          let index;
          try{index=indexCache&&buildSituatedIndex(reader,book,indexCache);}catch(error){onError(error);}
          if(!index){send(req,res,503,'Index en cours d’actualisation. Sources et recherche disponibles : '+route+'\n');return;}
          const title='Index analytique — '+book.title,description=index.description;
          const link=(u,t)=>'<a href="'+escape(u)+'">'+escape(t)+'</a>';
          const keyLink=e=>e.kind==='local'?null:conceptKeyUrl(e.id);
          const groups=e=>e.locations.filter((l,i)=>e.locations.findIndex(h=>h.document===l.document)===i);
          const md='# '+title+'\n\n'+description+'\n\n'+index.entries.map(e=>'- '+(keyLink(e)?'['+e.label+']('+keyLink(e)+')':'**'+e.label+'**')+' — '+groups(e).map(l=>'['+l.section+']('+l.url+')').join(' ; ')).join('\n')+'\n\n[Corpus situé]('+route+') · [Graphe documentaire]('+route+'/graph)\n';
          const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p>'+link(route,'Corpus situé')+' · '+link(route+'/graph','Graphe documentaire')+' · '+link(actual+'?format=json','Toutes les localisations (JSON)')+'</p><ul>'+index.entries.map(e=>'<li><strong>'+(keyLink(e)?link(keyLink(e),e.label):escape(e.label))+'</strong> ('+e.locations.length+' lignes)<ul>'+groups(e).map(l=>'<li>'+link(l.url,l.section)+' · '+escape(l.part)+'</li>').join('')+'</ul></li>').join('')+'</ul>';
          discoveryPage(req,res,format,{...index,title,markdown:md,markdownUrl:actual+'?format=markdown',jsonUrl:actual+'?format=json'},body,{base,route:actual});return;
        }
        const isSearch=parts[2]==='search',q=isSearch?(params.get('q')||'').trim():'';
        if(q.length>160||q&&q.length<2||/[\x00-\x1f\x7f]/.test(q)){send(req,res,400,'Invalid query\n');return;}
        const result=isSearch&&q?searchSituatedBook(reader,book,q):null;
        const docs=result?result.results:book.documents;
        const global='/search?'+new URLSearchParams({q}),absolute=u=>base?base+u:u;
        const link=(u,t)=>'<a href="'+escape(u)+'">'+escape(t)+'</a>';
        const title=book.title+' — Corpus situé',description=book.description;
        const note=result&&!result.complete?'Recherche partielle : certaines sources n’ont pas pu être interrogées. ':result&&result.total_matches>result.limit?'Les '+result.limit+' premiers résultats sur '+result.total_matches+' documents correspondants. ':'';
        const md='# '+title+'\n\n'+description+'\n\n[Site du Livre]('+book.site+') · [Vue située]('+absolute(route)+') · [Recherche située]('+absolute(route+'/search')+') · [Index analytique]('+absolute(route+'/index')+') · [Graphe documentaire]('+absolute(route+'/graph')+') · [Corpus général]('+absolute('/')+')\n\n'+note+(result?'Recherche littérale : '+q+'\n\n':'')+docs.map(d=>'- ['+d.title.replace(/[\[\]<>]/g,'')+']('+absolute(d.url)+'?rev='+d.revision+'&format=markdown) — '+d.role).join('\n')+'\n\n[Élargir explicitement la recherche]('+absolute(global)+')\n';
        const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p>'+link(book.site,'Site du Livre')+' · '+link(route,'Vue située')+' · '+link(route+'/llms.txt','Guide pour agents')+' · '+link(route+'/index','Index analytique')+' · '+link(route+'/graph','Graphe documentaire')+' · '+link('/tags?book='+book.id,'Tags')+' · '+link('/livres-vivants','Autres Livres')+'</p>'+searchForm(q,route+'/search')+'<p>'+escape(note)+docs.length+' documents'+(book.unavailable_declared_sources?' · Certaines sources déclarées ne sont pas accessibles.':'')+'</p><ul>'+docs.map(d=>'<li>'+link(d.url+'?rev='+d.revision,d.title)+' — '+escape(d.role)+'</li>').join('')+'</ul><p>'+link(global,'Élargir explicitement au Corpus général')+'</p>';
        const model={...book,title,description,indexUrl:route+'/index',graphUrl:route+'/graph',tagsUrl:'/tags?book='+book.id,...(result?{search:result}:{}),markdown:md,markdownUrl:actual+'?'+new URLSearchParams({...(q?{q}:{}),format:'markdown'}),jsonUrl:actual+'?'+new URLSearchParams({...(q?{q}:{}),format:'json'})};
        discoveryPage(req,res,parts[2]==='llms.txt'?'llm':format,model,body,{base,route:actual,form:true});return;
      }
      if(parts.length===1&&['concepts','livres-vivants','contribuer','search','nouveautes','carnets','tags'].includes(parts[0])){
        const route='/'+parts[0],params=new URL(req.url,'http://localhost').searchParams;
        if(revision){send(req,res,404,'Not found\n');return;}
        if(slash){send(req,res,308,'Moved\n',undefined,{Location:route+(params.size?'?'+params:'')});return;}
        const suffix=(format,query='')=>route+'?'+new URLSearchParams({...(query?{q:query}:{}),format});
        const list=(items,render)=>'<ul>'+items.map(x=>'<li>'+render(x)+'</li>').join('')+'</ul>';
        const link=(url,title)=>'<a href="'+escape(url)+'">'+escape(title)+'</a>';
        if(route==='/carnets'){
          const article=params.has('article')?params.get('article'):undefined;
          if(params.getAll('article').length>1||article!==undefined&&!/^substack:[1-9][0-9]*$/.test(article)){send(req,res,400,'Invalid article\n');return;}
          if(article!==undefined&&format!=='json'){send(req,res,400,'Article snapshots require format=json\n');return;}
          const result=buildCarnetsCatalogue(reader,{article});
          if(!result){send(req,res,404,'Not found\n');return;}
          if(article!==undefined){json(req,res,result);return;}
          const safeMD=s=>String(s).replace(/[\\\[\]<>]/g,'\\$&');
          const md='# '+result.title+'\n\n'+result.description+'\n\n[Guide de lecture]('+result.guide.markdown+') · [Archive]('+result.archive_url+')\n\n'+result.articles.map(x=>'- '+x.published_at.slice(0,10)+' · ['+safeMD(x.title)+']('+x.url+') · [Snapshot JSON]('+x.snapshot_url+')').join('\n')+'\n\n## Relations observées\n\n'+result.relations.map(r=>'- '+safeMD(result.articles.find(x=>x.id===r.from).title)+' → '+safeMD(result.articles.find(x=>x.id===r.to).title)).join('\n')+'\n\n[Relations et provenance (JSON)](/carnets?format=json)\n';
          const body='<h1>'+escape(result.title)+'</h1><p>'+escape(result.description)+'</p><p>'+link(result.guide.url,'Guide de lecture thématique')+' · '+link(result.archive_url,'Archive Substack')+' · '+link('/carnets?format=json','Graphe JSON')+'</p><p>'+result.articles.length+' articles · '+result.relations.length+' liens observés</p>'+list(result.articles,x=>escape(x.published_at.slice(0,10))+' · '+link(x.url,x.title)+' · '+link(x.snapshot_url,'Snapshot JSON')+' <small>'+x.outgoing.length+' lien(s) sortant(s)</small>'+(x.outgoing.length?list(x.outgoing,id=>{const target=result.articles.find(a=>a.id===id);return link(target.url,target.title);}):''));
          discoveryPage(req,res,format,{...result,markdown:md,markdownUrl:suffix('markdown'),jsonUrl:suffix('json')},body,{base,route,indexable:true});return;
        }
        if(route==='/tags'){
          const q=params.get('q')||'',book=params.get('book')||undefined,pageValue=params.get('page')||'1';
          if(['q','book','page'].some(k=>params.getAll(k).length>1)||book&&!/^[a-z0-9][a-z0-9-]{0,80}$/.test(book)||!/^\d{1,5}$/.test(pageValue)||Number(pageValue)<1){send(req,res,400,'Invalid filter parameters\n');return;}
          let tree;try{tree=parseLabelSelector(q);}catch(error){send(req,res,400,'Filtre invalide : '+error.message+'\n');return;}
          const result=buildTagFilter(reader,tree,{book,page:Number(pageValue)});
          if(!result||result.page>result.pages){send(req,res,404,'Not found\n');return;}
          const title='Tags — '+(result.scope.title||'Corpus public'),s=result.summary;
          const description=s.matched+' documents sélectionnés parmi '+s.known+' aux tags déclarés ('+s.documents+' documents examinés ; '+s.undeclared+' sans champ tags ; '+s.invalid+' invalides).';
          const href=(page,format)=>tagFilterUrl(tree,{book,page,format});
          const reset=tagFilterUrl({all:[]},{book});
          const nav=[...(result.page>1?[{url:href(result.page-1),label:'Précédent'}]:[]),...(result.page<result.pages?[{url:href(result.page+1),label:'Suivant'}]:[])];
          const tagLink=id=>link(tagFilterUrl({all:[id]},{book}),'#'+id);
          const tagActions=f=>['select','and','or','not'].filter(k=>f.links[k]).map(k=>link(f.links[k],{select:'#'+f.id,and:'ET',or:'OU',not:'SAUF'}[k])).join(' · ');
          const renderTree=x=>typeof x==='string'?'<span style="display:inline-block;background:#edf1ee;border-radius:.3rem;padding:.1rem .35rem">#'+escape(x)+'</span>':Object.hasOwn(x,'not')?'<span>NON '+renderTree(x.not)+'</span>':(x.all||x.any).length?'<span style="display:inline-block;border:1px solid #d5ded8;border-radius:.4rem;padding:.15rem .35rem">'+(x.all||x.any).map(renderTree).join(x.all?' <small>ET</small> ':' <small>OU</small> ')+'</span>':(x.all?'Tous':'Aucun');
          const form='<form action="/tags" method="get" role="search"><p><label for="book">Périmètre</label> <select id="book" name="book"><option value="">Corpus public</option>'+result.books.map(id=>'<option value="'+escape(id)+'"'+(id===book?' selected':'')+'>'+escape(id)+'</option>').join('')+'</select></p><p><label for="q">Filtre</label> <input id="q" name="q" type="search" maxlength="4096" style="width:min(100%,45rem)" value="'+escape(q)+'" placeholder="#corse AND (#energie OR #histoire)"> <button type="submit">Appliquer</button> '+link(reset,'Effacer')+'</p></form>';
          const note='Les documents sans affectation connue ne sont pas assimilés à des ensembles vides. Les facettes affichent le nombre courant / total dans le périmètre. ET, OU et SAUF composent le filtre courant avec le tag.';
          const md='# '+title+'\n\n'+description+'\n\nFiltre : `'+result.query+'`\n\n'+note+'\n\n## Facettes\n\n'+result.facets.map(f=>'- [#'+f.id+']('+f.links.select+') — '+f.matched+' / '+f.total).join('\n')+'\n\n## Documents\n\n'+result.documents.map(d=>'- ['+d.title+']('+d.url+'?rev='+d.revision+') — '+d.tags.map(t=>'#'+t).join(' ')).join('\n')+'\n\n'+nav.map(n=>'['+n.label+']('+n.url+')').join(' · ')+'\n';
          const body='<h1>'+escape(title)+'</h1>'+form+'<p><small>Syntaxe : AND (implicite ou explicite), OR, NOT, parenthèses, #"plusieurs mots".</small></p><p>'+renderTree(result.selector)+'</p><p>'+escape(description)+'</p><p><small>'+escape(note)+'</small></p><p>'+link(href(result.page,'json'),'JSON')+' · '+link(href(result.page,'markdown'),'Markdown')+'</p><h2>Facettes (30 premières)</h2>'+list(result.facets,f=>tagActions(f)+' <small>('+f.matched+' / '+f.total+')</small>')+'<h2>Documents — page '+result.page+' / '+result.pages+'</h2>'+list(result.documents,d=>link(d.url+'?rev='+d.revision,d.title)+' · '+link(d.url+'?view=backlinks','BackLinks')+'<p><small>'+d.tags.map(tagLink).join(' · ')+'</small></p>')+'<p>'+nav.map(n=>link(n.url,n.label)).join(' · ')+'</p>';
          discoveryPage(req,res,format,{...result,title,description,markdown:md,markdownUrl:href(result.page,'markdown'),jsonUrl:href(result.page,'json')},body,{base,route,form:true});return;
        }
        if(route==='/search'){
          const query=(params.get('q')||'').trim();
          if(query.length>160||/[\x00-\x1f\x7f]/.test(query)){send(req,res,400,'Invalid query\n');return;}
          if(query&&!/[\p{L}\p{N}]/u.test(query)){send(req,res,400,'Invalid query\n');return;}
          if(query&&!search){send(req,res,503,'Search temporarily unavailable\n');return;}
          const result=query?await search(query):{query,mode:'keyword',source:'Cogentia Context Search',results:[]};
          const title='Recherche dans le Corpus',description='Recherche par mots-clés dans les sources publiques.';
          const md='# '+title+'\n\n'+description+'\n\n'+(query?'Requête : '+query+'\n\n':'')+result.results.map(x=>'- ['+x.title+']('+x.url+') — '+x.repo+(x.description?' — '+x.description:'')).join('\n')+'\n';
          const body='<h1>'+title+'</h1>'+searchForm(query)+(query?'<p>'+result.results.length+' documents · '+escape(query)+'</p>':'')+list(result.results,x=>link(x.url,x.title)+' <small>'+escape(x.repo)+'</small>'+(x.description?'<p>'+escape(x.description)+'</p>':''));
          discoveryPage(req,res,format,{...result,title,description,markdown:md,markdownUrl:suffix('markdown',query),jsonUrl:suffix('json',query)},body,{base,route,form:true});return;
        }
        if(route==='/nouveautes'){
          const documents=reader.recentDocuments?reader.recentDocuments(40):[];
          const title='Quoi de neuf dans le Corpus ?',description='Sélection automatique de documents publics récemment modifiés dans les branches publiées. La date est celle du dernier changement Git, pas une validation éditoriale.';
          const md='# '+title+'\n\n'+description+'\n\n'+documents.map(x=>'- '+x.modifiedAt.slice(0,10)+' · ['+x.title+']('+x.url+') — '+x.repo).join('\n')+'\n';
          const body='<h1>'+title+'</h1><p>'+description+'</p>'+list(documents,x=>escape(x.modifiedAt.slice(0,16).replace('T',' '))+' UTC · '+link(x.url,x.title)+' <small>'+escape(x.repo)+'</small>'+(x.description?'<p>'+escape(x.description)+'</p>':''));
          discoveryPage(req,res,format,{title,description,documents,markdown:md,markdownUrl:suffix('markdown'),jsonUrl:suffix('json')},body,{base,route,indexable:true});return;
        }
        if(route==='/concepts'){
          const key=params.get('key');
          if(key!==null){
            if(!/^(?:global:[a-f0-9]{24}|shared:[a-z0-9][a-z0-9-]{0,63})$/.test(key)||params.getAll('key').length!==1){send(req,res,400,'Invalid key\n');return;}
            if(format==='raw'){send(req,res,400,'No RAW representation for a derived catalogue\n');return;}
            const scope=params.get('scope'),pageParam=params.get('page')||'1';
            if(scope!==null&&scope!=='corpus'||params.getAll('scope').length>1||params.getAll('page').length>1||!/^\d{1,5}$/.test(pageParam)||Number(pageParam)<1||scope!=='corpus'&&params.has('page')){send(req,res,400,'Invalid scope or page\n');return;}
            if(scope==='corpus'){
              const result=corpusConcepts&&corpusConcepts(key,Number(pageParam));
              if(!result){send(req,res,indexCache?404:503,indexCache?'Not found\n':'Index unavailable\n');return;}
              if(result.page>result.pages){send(req,res,404,'Page not found\n');return;}
              const {summary}=result,title=result.key.label+' — Corpus public',description=summary.documents+' documents correspondants · '+summary.lines+' lignes · '+summary.scanned_documents+' documents examinés dans '+summary.scanned_repositories+' dépôts.'+(summary.unavailable_repositories?' Couverture partielle : '+summary.unavailable_repositories+' dépôts indisponibles.':'')+' Mentions lexicales, hors blocs automatiques et catalogues générés.';
              const href=(page,format)=>conceptKeyUrl(key)+'&'+new URLSearchParams({scope:'corpus',page:String(page),...(format?{format}:{})});
              const nav=[...(result.page>1?[{url:href(result.page-1),label:'Précédent'}]:[]),...(result.page<result.pages?[{url:href(result.page+1),label:'Suivant'}]:[])];
              const note='Page '+result.page+' / '+result.pages+' — jusqu’à 3 localisations témoins par document ; nombre total de lignes exact.';
              const md='# '+title+'\n\n'+description+'\n\n[Revenir aux Livres Vivants]('+conceptKeyUrl(key)+')\n\n'+note+'\n\n'+result.documents.map(d=>'- ['+d.title+']('+d.document+'?rev='+d.revision+') — '+d.lines+' lignes ; '+d.locations.map(l=>'[L'+l.line+']('+l.url+')').join(' · ')).join('\n')+'\n\n'+nav.map(n=>'['+n.label+']('+n.url+')').join(' · ')+'\n';
              const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p>'+link(conceptKeyUrl(key),'Revenir aux Livres Vivants')+' · '+link(href(result.page,'json'),'JSON')+'</p><p>'+escape(note)+'</p>'+list(result.documents,d=>link(d.document+'?rev='+d.revision,d.title)+' — '+d.lines+' lignes · '+d.locations.map(l=>link(l.url,'L'+l.line)).join(' · ')+' · '+link(d.document+'?view=backlinks','BackLinks'))+'<p>'+nav.map(n=>link(n.url,n.label)).join(' · ')+'</p>';
              discoveryPage(req,res,format,{...result,title,description,markdown:md,markdownUrl:href(result.page,'markdown'),jsonUrl:href(result.page,'json')},body,{base,route});return;
            }
            const result=indexCache&&buildConceptOccurrences(reader,indexCache,key);
            if(!result){send(req,res,indexCache?404:503,indexCache?'Not found\n':'Index unavailable\n');return;}
            const title=result.key.label+' — Occurrences',description=result.summary.documents+' documents · '+result.summary.lines+' lignes distinctes · '+result.summary.indexed_books+' index de Livres Vivants consultés. Mentions lexicales, non liens explicites ni équivalences sémantiques.';
            const declarations=result.key.declarations||[],statuses={excluded:'Clé exclue par la politique éditoriale du Livre.',unavailable:'Index indisponible ou à actualiser.',indexed:'Aucune occurrence dans cet index.'};
            const md='# '+title+'\n\n'+description+'\n\nFormes : '+result.key.forms.join(' ; ')+'\n\n'+declarations.map(d=>'- [Déclaration : '+d.registry+']('+d.url+')').join('\n')+'\n\n'+result.books.map(b=>'## '+(b.title||b.id)+'\n\n'+(b.locations?.length?b.locations.map(h=>'- ['+h.title+' — '+h.section+', L'+h.line+']('+h.url+')').join('\n'):statuses[b.status])).join('\n\n')+'\n\n[Occurrences dans le Corpus public]('+conceptKeyUrl(key)+'&scope=corpus) · [Recherche générale]('+result.search_url+')\n';
            const body='<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p>'+link('/concepts','Concepts et clés')+' · '+link(conceptKeyUrl(key)+'&scope=corpus','Occurrences dans le Corpus public')+' · '+link(result.search_url,'Recherche générale')+' · '+link(conceptKeyUrl(key)+'&format=json','JSON')+'</p><p>Formes : '+escape(result.key.forms.join(' ; '))+'</p>'+list(declarations,d=>link(d.url,'Déclaration : '+d.registry))+result.books.map(b=>'<h2>'+link(b.url,b.title||b.id)+'</h2>'+(b.locations?.length?list(b.locations,h=>link(h.url,h.title+' — '+h.section+', L'+h.line)+' · '+link(h.document+'?view=backlinks','BackLinks')):'<p>'+escape(statuses[b.status])+'</p>')).join('');
            discoveryPage(req,res,format,{...result,title,description,markdown:md,markdownUrl:conceptKeyUrl(key)+'&format=markdown',jsonUrl:conceptKeyUrl(key)+'&format=json'},body,{base,route});return;
          }
          const result=buildConceptCatalogue(reader),title='Concepts et alias',description='Points d’entrée du registre conceptuel et des index publics existants.';
          let keys=[],keysAvailable=false;try{if(indexCache){keys=readConceptKeys(reader,indexCache).keys.map(k=>({id:k.id,label:k.label,forms:k.forms,kind:k.kind,url:conceptKeyUrl(k.id)}));keysAvailable=true;}}catch(error){onError(error);}
          const md='# '+title+'\n\n'+description+'\n\n## Clés lexicales transversales\n\n'+(keysAvailable?keys.map(k=>'- ['+k.label+']('+k.url+') — '+k.forms.join(', ')).join('\n'):'Index en cours d’actualisation.')+'\n\n'+result.concepts.map(x=>'- ['+x.title+']('+x.url+') — '+x.aliases.join(', ')).join('\n')+'\n\n## Index par dépôt\n\n'+result.indexes.map(x=>'- ['+x.title+']('+x.url+')').join('\n')+'\n';
          const body='<h1>'+title+'</h1><p>'+description+'</p><h2>Clés lexicales transversales</h2>'+(keysAvailable?list(keys,k=>link(k.url,k.label)+' <small>'+escape(k.forms.join(', '))+'</small>'):'<p>Index en cours d’actualisation.</p>')+'<h2>Doctrines de référence</h2>'+list(result.concepts,x=>link(x.url,x.title)+'<p><small>'+escape(x.aliases.join(', '))+'</small></p>')+'<h2>Index par dépôt</h2>'+list(result.indexes,x=>link(x.url,x.title));
          discoveryPage(req,res,format,{...result,keys,keysAvailable,title,description,markdown:md,markdownUrl:suffix('markdown'),jsonUrl:suffix('json')},body,{base,route,indexable:true});return;
        }
        if(route==='/contribuer'){
          const title='Contribuer au Corpus',description='Proposer une correction, une objection, une source ou une coopération.';
          const books=buildBookCatalogue(reader).filter(x=>x.contribution);
          const contact=buildPortalModel(reader,nodeId).sections.find(x=>x.id==='cooperation')?.links.find(x=>x.url.endsWith('#contact'));
          const instructions='Indiquez le document ou le passage concerné, la correction ou la proposition, et les éléments qui la motivent. Les sources et les révisions restent consultables depuis chaque document.';
          const links=[...(contact?[contact]:[]),{title:'Explorer les travaux et projets',url:'/#projets'}];
          const md='# '+title+'\n\n'+description+'\n\n'+instructions+'\n\n'+links.map(x=>'- ['+x.title+']('+x.url+')').join('\n')+'\n\n## Contribuer à un Livre Vivant\n\n'+books.map(x=>'- ['+x.title+']('+x.contribution+')').join('\n')+'\n';
          const body='<h1>'+title+'</h1><p>'+description+'</p><p>'+instructions+'</p>'+list(links,x=>link(x.url,x.title))+'<h2>Contribuer à un Livre Vivant</h2>'+list(books,x=>link(x.contribution,x.title));
          discoveryPage(req,res,format,{title,description,instructions,links,books,markdown:md,markdownUrl:suffix('markdown'),jsonUrl:suffix('json')},body,{base,route,indexable:true});return;
        }
        const situated=situatedBookIds(reader);
        const books=buildBookCatalogue(reader),title='Les Livres Vivants',description='Catalogue des publications déclarées dans les profils publics du Corpus.';
        const md='# '+title+'\n\n'+description+'\n\n## Corpus situés (pilote)\n\n'+situated.map(x=>'- ['+x.id+'](/livres-vivants/'+x.id+')').join('\n')+'\n\n'+books.map(x=>'- ['+x.title+']('+x.site+') — [Sources]('+x.source+')'+(x.guide?' · [Guide LLM]('+x.guide+')':'')+(x.contribution?' · [Contribuer]('+x.contribution+')':'')+(x.description?' — '+x.description:'')).join('\n')+'\n';
        const body='<h1>'+title+'</h1><p>'+description+'</p><h2>Corpus situés (pilote)</h2>'+list(situated,x=>link('/livres-vivants/'+x.id,x.id))+'<div class="grid">'+books.map(x=>'<section class="panel"><h2>'+link(x.site,x.title)+'</h2>'+(x.description?'<p>'+escape(x.description)+'</p>':'')+'<p>'+link(x.source,'Sources du projet')+(x.guide?' · '+link(x.guide,'Guide LLM'):'')+(x.contribution?' · '+link(x.contribution,'Contribuer'):'')+'</p></section>').join('')+'</div>';
        discoveryPage(req,res,format,{books,situated,title,description,markdown:md,markdownUrl:suffix('markdown'),jsonUrl:suffix('json')},body,{base,route,indexable:true});return;
      }
      if (parts.length===1 && parts[0]==='robots.txt') {send(req,res,200,'User-agent: *\nAllow: /\n'+(base?'Sitemap: '+base+'/sitemap.xml\n':''));return;}
      if (parts.length===1 && parts[0]==='sitemap.xml') {
        if(!base){send(req,res,503,'Public base URL not configured\n');return;}
        const entries=sitemapEntries(reader,base);
        const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+entries.map(e=>'<url><loc>'+escape(e.loc)+'</loc>'+(e.lastmod?'<lastmod>'+escape(e.lastmod)+'</lastmod>':'')+'</url>').join('\n')+'\n</urlset>\n';
        send(req,res,200,xml,'application/xml; charset=utf-8');return;
      }
      if (parts.length===1 && parts[0]==='health') {
        const repos=reader.listRepos(),count=repos.length;
        // Do not leak a formerly admitted origin after its admission is revoked.
        const admitted=startupSource&&repos.some(r=>r.name==='cogentia'&&r.origin===startupSource.origin&&r.branch===startupSource.branch);
        const source_at_startup={cogentia:admitted?{branch:startupSource.branch,revision:startupSource.revision}:null};
        send(req,res,count?200:503,JSON.stringify({ok:count>0,service:'corpus-file-browser',node:nodeId,repositories:count,source_at_startup})+'\n','application/json; charset=utf-8');return;
      }
      if (parts.length===1 && ['llms.txt','llms-full.txt'].includes(parts[0])) {
        const file=parts[0], repos=reader.listRepos();
        // These are global fan-out projections, not twenty distinct books.
        const preferred=[...repos].sort((a,b)=>(a.name==='cogentia'?-1:b.name==='cogentia'?1:0));
        let source=null;
        for(const repo of preferred) {
          const candidate=reader.read(repo.name,file,revision);
          if(candidate?.bytes && /Generated by cogentia\.js/.test(candidate.bytes.subarray(0,512).toString())){source=candidate;break;}
        }
        if(!source){
          if(file==='llms-full.txt'||revision){send(req,res,404,'Not found\n');return;}
          send(req,res,200,'# Public Corpus\n\nRead-only, robot-friendly resource browser. Directory indexes contain normal links. Use ?format=json for inventories and ?format=raw for exact file bytes.\n\n'+(hasCarnetsCatalogue(reader)?'[Carnets — reading paths and article graph](/carnets?format=json)\n\n':'')+repos.map(r=>'- ['+r.name+']('+encodePath([r.name])+'/)').join('\n')+'\n');return;
        }
        const {bytes,...meta}=source;
        const canonical='https://github.com/'+source.origin+'/blob/'+source.revision+'/'+file;
        const headers={'Link':'<'+canonical+'>; rel="via"','X-Corpus-Revision':source.revision};
        if(format==='raw'){send(req,res,200,bytes,'text/plain; charset=utf-8',headers);return;}
        if(format==='json'){json(req,res,{...meta,canonical,raw:'/'+file+'?format=raw',adapted:'/'+file});return;}
        const resolver=createCorpusReferenceResolver(reader);
        const adapted=adaptCorpusText(bytes.toString('utf8'),resolver);
        const guide=file==='llms.txt'?'# Public Corpus — local-first navigation\n\nUse the local links below; no GitHub request is required for admitted local documents. [Portal](/) · [Concepts](/concepts?format=markdown) · [Living Books](/livres-vivants?format=markdown)'+(hasCarnetsCatalogue(reader)?' · [Carnets — reading paths and article graph](/carnets?format=json)':'')+(workGraph?' · [Live graph](/graph?format=json)':'')+' · [Recent documents](/nouveautes?format=markdown) · [Search](/search?format=markdown) · [Contribute](/contribuer?format=markdown) · [Full text](/llms-full.txt) · [Original projection](/llms.txt?format=raw)\n\n'+repos.map(r=>'- ['+r.name+']('+encodePath([r.name])+'/)').join('\n')+'\n\n':'';
        send(req,res,200,guide+adapted.text,format==='markdown'?'text/markdown; charset=utf-8':'text/plain; charset=utf-8',{...headers,'X-Corpus-Links-Rewritten':String(adapted.rewritten)});return;
      }
      if (!parts.length) {
        const model=buildPortalModel(reader,nodeId);
        if(workGraph)model.agents.unshift({title:'Graphe vivant (JSON)',url:'/graph?format=json'});
        if (format==='json') {json(req,res,model);return;}
        if (format==='markdown'||format==='llm'){send(req,res,200,portalMarkdown(model),format==='markdown'?'text/markdown; charset=utf-8':'text/plain; charset=utf-8');return;}
        if(format==='raw'){send(req,res,400,'No RAW representation for a derived portal\n');return;}
        page(req,res,portalHTML(model,base),{'X-Robots-Tag':'index, follow','Content-Security-Policy':formSecurity});return;
      }
      const [name,...segments]=parts, file=segments.join('/');
      if (!slash && file) {
        const resource=reader.read(name,file,revision);
        if (resource?.tooLarge) {send(req,res,413,'Resource exceeds the current serving limit\n');return;}
        if (resource) {
          res[ADMITTED_DOCUMENT]=encodePath(parts);
          const {bytes,...meta}=resource;
          const text=textOf(bytes), imageType=contentType(file);
          const canonical='https://github.com/'+resource.origin+'/blob/'+resource.revision+encodePath(segments);
          const query=revision?'&rev='+revision:'';
          const metadata=resource.metadata||{};
          const seoCanonical=base?base+encodePath(parts):undefined;
          const indexable=!revision&&seoIndexable(file,metadata,resource.origin,resource.name);
          const alternates=[{type:'text/markdown',url:encodePath(parts)+'?format=markdown'+query},{type:'application/json',url:encodePath(parts)+'?format=json'+query}];
          const headers={'Link':'<'+canonical+'>; rel="via"'+(seoCanonical&&!revision?', <'+seoCanonical+'>; rel="canonical"':''),'X-Corpus-Revision':resource.revision,'X-Corpus-Blob':resource.blob};
          const supportsBacklinks=/\.md$/i.test(file);
          const backlinkUrl=encodePath(parts)+'?view=backlinks';
          if(new URL(req.url,'http://localhost').searchParams.get('view')==='backlinks'){
            if(revision||!supportsBacklinks){send(req,res,404,'Not found\n');return;}
            if(format==='raw'){send(req,res,400,'No RAW representation for a derived graph\n');return;}
            const graph=documentGraph.backlinks(name,file);
            if(graph.target.revision!==resource.revision)throw Error('backlink_snapshot_changed');
            const title='BackLinks — '+(metadata.title||file);
            const description=graph.backlinks.length+' documents publics référencent ce document.';
            const md='# '+title+'\n\n'+description+'\n\n[Document]('+encodePath(parts)+')\n\n'+graph.backlinks.map(x=>'- ['+x.title.replace(/[\[\]<>]/g,'')+']('+x.url+')').join('\n')+'\n';
            const body=crumbs(parts)+'<h1>'+escape(title)+'</h1><p>'+escape(description)+'</p><p><a href="'+escape(encodePath(parts))+'">Document</a> · <a href="'+escape(backlinkUrl+'&format=json')+'">JSON</a></p><ul>'+graph.backlinks.map(x=>'<li><a href="'+escape(x.url)+'">'+escape(x.title)+'</a> <small>'+escape(x.repo)+'</small></li>').join('')+'</ul>';
            discoveryPage(req,res,format,{...graph,title,description,markdown:md,markdownUrl:backlinkUrl+'&format=markdown',jsonUrl:backlinkUrl+'&format=json'},body,{base,route:encodePath(parts)});return;
          }
          if(format==='json') {json(req,res,{...meta,canonical,seoCanonical:revision?undefined:seoCanonical,indexable,raw:encodePath(parts)+'?format=raw'+query,adapted:encodePath(parts)+'?format=llm'+query,markdown:encodePath(parts)+'?format=markdown'+query,...(!revision&&supportsBacklinks?{backlinks:backlinkUrl}:{})});return;}
          if(format==='raw' || text===null) {
            send(req,res,200,bytes,imageType || (text!==null?'text/plain; charset=utf-8':'application/octet-stream'),{
              ...headers,
              ...(!imageType && text===null?{'Content-Disposition':'attachment'}:{})
            });return;
          }
          if(format==='markdown'||format==='llm'||(!explicitFormat&&/(^|\/)llms(?:-full)?\.txt$/i.test(file))){
            const adapted=adaptCorpusText(text,createCorpusReferenceResolver(reader));
            send(req,res,200,adapted.text,format==='markdown'?'text/markdown; charset=utf-8':'text/plain; charset=utf-8',{...headers,'X-Corpus-Links-Rewritten':String(adapted.rewritten)});return;
          }
          const isMarkdown=/\.(md|markdown)$/i.test(file);
          const rendered=/(\.(md|markdown)$|(^|\/)llms(?:-full)?\.txt$)/i.test(file) ? markdown(isMarkdown?stripFrontmatter(text):text,createCorpusReferenceResolver(reader),{demoteHeadings:!!metadata.title}) : '<pre><code>'+escape(text)+'</code></pre>';
          const title=metadata.title||file;
          const assigned=documentTags(metadata);
          const tagChips=!revision&&assigned.status==='known'&&assigned.tags.length?'<p>'+assigned.tags.map(id=>'<a href="'+escape(tagFilterUrl({all:[id]}))+'">#'+escape(id)+'</a>').join(' · ')+'</p>':'';
          const details=[metadata.description,metadata.document_role,metadata.lifecycle_state,metadata.status,metadata.license,metadata.last_modified_at].filter(Boolean).map(escape).join(' · ');
          page(req,res,html(title,crumbs(parts)+(metadata.title||!isMarkdown?'<h1>'+(!revision&&supportsBacklinks?'<a href="'+escape(backlinkUrl)+'" title="BackLinks">'+escape(title)+'</a>':escape(title))+'</h1>':'')+provenance(resource)+(details?'<p><small>'+details+'</small></p>':'')+'<p><a href="?format=raw'+query+'">Raw bytes</a> · <a href="?format=markdown'+query+'">Markdown</a> · <a href="?format=json'+query+'">Metadata</a> · <a href="'+escape(canonical)+'">Exact GitHub file</a>'+(!revision&&supportsBacklinks?' · <a href="'+escape(backlinkUrl)+'">BackLinks</a>':'')+'</p>'+tagChips+'<article>'+rendered+'</article>',{
            metadata,canonical:revision?undefined:seoCanonical,alternates,indexable,schema:indexable?docSchema(metadata,seoCanonical,canonical):undefined
          }),{...headers,'X-Robots-Tag':indexable?'index, follow':'noindex, follow'});return;
        }
      }
      const dir=reader.list(name,file,revision);
      if (!dir) {send(req,res,404,'Not found\n');return;}
      if (!slash) {send(req,res,308,'Directory moved\n',undefined,{Location:encodePath(parts)+'/'+([format!=='html'?'format='+format:'',revision?'rev='+revision:''].filter(Boolean).length?'?'+[format!=='html'?'format='+format:'',revision?'rev='+revision:''].filter(Boolean).join('&'):'')});return;}
      if (format==='json') {json(req,res,dir);return;}
      page(req,res,listing(dir,parts));
    } catch (error) {
      // The public error must not reveal physical paths or protected locators.
      onError(error);
      send(req,res,503,'Resource temporarily unavailable\n');
    }
  };
}

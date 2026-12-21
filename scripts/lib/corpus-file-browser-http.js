import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Marked } from 'marked';
import { createCorpusReferenceResolver, adaptCorpusText } from './corpus-reference-resolver.js';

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
function markdown(text,resolver) {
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
      return '<h'+depth+' id="'+escape(id)+'">'+this.parser.parseInline(tokens)+'</h'+depth+'>\n';
    }
  }});
  return parser.parse(text);
}
function html(title, body) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:76rem;margin:2rem auto;padding:0 1rem;color:#222}a{color:#16549e}nav,small{color:#555}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;text-align:left;padding:.4rem}pre{overflow:auto;background:#f5f5f5;padding:1rem}code{overflow-wrap:anywhere}img{max-width:100%}article{max-width:72rem}</style></head><body><header><a href="/">Corpus File Browser</a></header>'+body+'</body></html>';
}
function crumbs(parts) {
  return '<nav><a href="/">Corpus</a>'+parts.map((p,i) => ' / <a href="'+escape(encodePath(parts.slice(0,i+1))+(i===parts.length-1?'':'/'))+'">'+escape(p)+'</a>').join('')+'</nav>';
}
function provenance(x) {
  return '<p><small>Branch: '+escape(x.branch)+' · Revision: <code>'+escape(x.revision)+'</code> · <a href="https://github.com/'+escape(x.origin)+'/tree/'+escape(x.revision)+'">GitHub source</a></small></p>';
}
function listing(x, parts) {
  return html(parts.join('/') || 'Corpus', crumbs(parts)+'<h1>'+escape(parts.at(-1) || 'Corpus')+'</h1>'+provenance(x)+
    '<p><a href="?format=json">JSON inventory</a></p><table><thead><tr><th>Name</th><th>Type</th><th>Bytes</th></tr></thead><tbody>'+
    '<tr><td><a href="'+escape(encodePath(parts.slice(0,-1))+(parts.length>1?'/':''))+'">../</a></td><td>Parent</td><td></td></tr>'+
    x.entries.map(e => '<tr><td><a href="'+escape(encodePath([...parts,e.name])+(e.type==='directory'?'/':''))+'">'+escape(e.name)+(e.type==='directory'?'/':'')+'</a></td><td>'+escape(e.type)+'</td><td>'+escape(e.size ?? '')+'</td></tr>').join('')+'</tbody></table>');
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
  const headers = {...security,'Content-Type':type,...extra};
  if (status===200) {
    const etag = '"'+createHash('sha256').update(type).update('\0').update(bytes).digest('hex')+'"';
    headers.ETag=etag;
    if ((req.headers['if-none-match'] || '').split(',').some(t=>t.trim()==='*' || t.trim().replace(/^W\//,'')===etag)) {
      res.writeHead(304,headers); res.end(); return;
    }
  }
  res.writeHead(status,{...headers,'Content-Length':bytes.length});
  res.end(req.method==='HEAD' ? undefined : bytes);
}
const json = (req,res,value) => send(req,res,200,JSON.stringify(value,null,2)+'\n','application/json; charset=utf-8');
const page = (req,res,value) => send(req,res,200,value,'text/html; charset=utf-8');
export function createCorpusFileBrowser(reader,{nodeId='unspecified',onError=()=>{}}={}) {
  return http.createServer((req,res)=>{
    if (!['GET','HEAD'].includes(req.method)) {send(req,res,405,'Method not allowed\n',undefined,{Allow:'GET, HEAD'});return;}
    let target;
    try {target=parseTarget(req.url);} catch {send(req,res,404,'Not found\n');return;}
    const {parts,format,explicitFormat,revision,slash}=target;
    if (!['html','json','raw','llm'].includes(format)) {send(req,res,400,'Unsupported format\n');return;}
    try {
      if (parts.length===1 && parts[0]==='robots.txt') {send(req,res,200,'User-agent: *\nAllow: /\n');return;}
      if (parts.length===1 && parts[0]==='health') {const count=reader.listRepos().length;send(req,res,count?200:503,JSON.stringify({ok:count>0,service:'corpus-file-browser',node:nodeId,repositories:count})+'\n','application/json; charset=utf-8');return;}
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
          send(req,res,200,'# Public Corpus\n\nRead-only, robot-friendly resource browser. Directory indexes contain normal links. Use ?format=json for inventories and ?format=raw for exact file bytes.\n\n'+repos.map(r=>'- ['+r.name+']('+encodePath([r.name])+'/)').join('\n')+'\n');return;
        }
        const {bytes,...meta}=source;
        const canonical='https://github.com/'+source.origin+'/blob/'+source.revision+'/'+file;
        const headers={'Link':'<'+canonical+'>; rel="canonical"','X-Corpus-Revision':source.revision};
        if(format==='raw'){send(req,res,200,bytes,'text/plain; charset=utf-8',headers);return;}
        if(format==='json'){json(req,res,{...meta,canonical,raw:'/'+file+'?format=raw',adapted:'/'+file});return;}
        const resolver=createCorpusReferenceResolver(reader);
        const adapted=adaptCorpusText(bytes.toString('utf8'),resolver);
        const guide=file==='llms.txt'?'# Public Corpus — local-first navigation\n\nUse the local links below; no GitHub request is required for admitted local documents. [Directory inventory](/) · [Full text](/llms-full.txt) · [Original projection](/llms.txt?format=raw)\n\n'+repos.map(r=>'- ['+r.name+']('+encodePath([r.name])+'/)').join('\n')+'\n\n':'';
        send(req,res,200,guide+adapted.text,'text/plain; charset=utf-8',{...headers,'X-Corpus-Links-Rewritten':String(adapted.rewritten)});return;
      }
      if (!parts.length) {
        const repositories=reader.listRepos();
        if (format==='json') {json(req,res,{node:nodeId,repositories});return;}
        page(req,res,html('Public Corpus','<h1>Public Corpus</h1><p>Read-only · Node: '+escape(nodeId)+'</p><p><a href="?format=json">JSON inventory</a> · <a href="/llms.txt">Agent guide</a> · <a href="/llms-full.txt">Full text</a></p><ul>'+repositories.map(r=>'<li><a href="'+escape(encodePath([r.name])+'/')+'">'+escape(r.name)+'</a> <small>'+escape(r.branch)+'</small></li>').join('')+'</ul>'));return;
      }
      const [name,...segments]=parts, file=segments.join('/');
      if (!slash && file) {
        const resource=reader.read(name,file,revision);
        if (resource?.tooLarge) {send(req,res,413,'Resource exceeds the current serving limit\n');return;}
        if (resource) {
          const {bytes,...meta}=resource;
          const text=textOf(bytes), imageType=contentType(file);
          const canonical='https://github.com/'+resource.origin+'/blob/'+resource.revision+encodePath(segments);
          const query=revision?'&rev='+revision:'';
          const headers={'Link':'<'+canonical+'>; rel="canonical"','X-Corpus-Revision':resource.revision,'X-Corpus-Blob':resource.blob};
          if(format==='json') {json(req,res,{...meta,canonical,raw:encodePath(parts)+'?format=raw'+query,adapted:encodePath(parts)+'?format=llm'+query});return;}
          if(format==='raw' || text===null) {
            send(req,res,200,bytes,imageType || (text!==null?'text/plain; charset=utf-8':'application/octet-stream'),{
              ...headers,
              ...(!imageType && text===null?{'Content-Disposition':'attachment'}:{})
            });return;
          }
          if(format==='llm'||(!explicitFormat&&/(^|\/)llms(?:-full)?\.txt$/i.test(file))){
            const adapted=adaptCorpusText(text,createCorpusReferenceResolver(reader));
            send(req,res,200,adapted.text,'text/plain; charset=utf-8',{...headers,'X-Corpus-Links-Rewritten':String(adapted.rewritten)});return;
          }
          const rendered=/(\.(md|markdown)$|(^|\/)llms(?:-full)?\.txt$)/i.test(file) ? markdown(text,createCorpusReferenceResolver(reader)) : '<pre><code>'+escape(text)+'</code></pre>';
          page(req,res,html(file,crumbs(parts)+'<h1>'+escape(file)+'</h1>'+provenance(resource)+'<p><a href="?format=raw'+query+'">Raw bytes</a> · <a href="?format=llm'+query+'">LLM text</a> · <a href="?format=json'+query+'">Metadata</a> · <a href="https://github.com/'+escape(resource.origin)+'/blob/'+resource.revision+encodePath(segments)+'">Exact GitHub file</a></p><article>'+rendered+'</article>'));return;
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
  });
}

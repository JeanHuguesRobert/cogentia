// Deterministic working index: exact lexical evidence, not semantic endorsement.
// Explicit public inputs only. No inference and no modification of editions.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as yaml from 'js-yaml';
import {loadManifest,validateManifest} from './manifest.js';
import {loadWorkingSelection} from './projection-selection.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const norm=s=>s.normalize('NFC').replace(/[’‘]/g,"'").replace(/[‐‑–]/g,'-').replace(/\s+/g,' ').trim().toLocaleLowerCase('fr');
const cmp=(a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'})||(a<b?-1:a>b?1:0);
const reEscape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function readPublic(file){
 const raw=fs.readFileSync(file,'utf8'),fm=raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
 if(!fm||yaml.load(fm[1])?.visibility!=='public')throw Error('index_requires_public_source: '+file);
 const meta=yaml.load(fm[1]);
 if(meta.published===false||[meta.privacy_level,meta.confidentiality].some(v=>v&&v!=='public')||meta.public_presence&&meta.public_presence!=='full')throw Error('index_requires_public_source: '+file);
 return {raw,meta,body:raw.slice(fm[0].length),offset:fm[0].split('\n').length-1};
}
// Use the last published commit touching each input, not the current HEAD:
 // committing a derived index does not invalidate its own source locators.
function publishedInput(file,raw){
 const git=(...args)=>execFileSync('git',['-C',path.dirname(file),...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const root=git('rev-parse','--show-toplevel'),rel=path.relative(root,file).split(path.sep).join('/');
 const remote=git('remote','get-url','origin').match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/);
 if(!remote||rel.startsWith('../'))throw Error('index_source_origin_invalid');
 const branch=git('symbolic-ref','--short','HEAD'),published=git('rev-parse','refs/remotes/origin/'+branch);
 const ref=git('log','-1','--format=%H',published,'--',':(top)'+rel);
 if(!ref||execFileSync('git',['-C',root,'show',ref+':'+rel],{encoding:'utf8',maxBuffer:8*1024*1024})!==raw)throw Error('index_source_not_published: '+rel);
 return {repo:remote[1],path:rel,revision:ref,url:'https://github.com/'+remote[1]+'/blob/'+ref+'/'+rel.split('/').map(encodeURIComponent).join('/')};
}
function visibleLines(doc){
 let fence=null,comment=false;
 return doc.body.split(/\r?\n/).flatMap((raw,i)=>{
  let s=raw;
  if(comment){const j=s.indexOf('-->');if(j<0)return [];s=s.slice(j+3);comment=false;}
  s=s.replace(/<!--.*?-->/g,'');
  if(s.includes('<!--')){s=s.split('<!--')[0];comment=true;}
  const f=s.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(fence){if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim())fence=null;return [];}
  if(f){fence=f[1];return [];}
  if(/^ {4}|^\t/.test(s)||/^\s*\[[^\]]+\]:/.test(s))return [];
  const text=s.replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/https?:\/\/[^\s<>]+/g,'').replace(/`[^`]*`/g,'').replace(/<[^>]*>/g,'').replace(/[*_~]/g,'');
  const h=text.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
  return [{line:doc.offset+i+1,text:h?h[2]:text,heading:h?{level:h[1].length,title:h[2]}:null,bold:[...s.matchAll(/\*\*([^*\n]{3,80})\*\*/g)].map(m=>m[1]).filter(x=>text.includes(x))}];
 });
}
function candidates(registries){
 const concepts=new Map();
 for(const r of registries){
  for(const block of r.body.split(/^## /m).slice(1)){
   const label=block.split(/\r?\n/,1)[0].trim();
   if(!/^\*\*(?:Type|Status):\*\*/m.test(block)||label.length>160)continue;
   const forms=[label];
   const p=label.match(/^(.+?)\s*\(([^()]+)\)$/);
   if(p&&(/^[A-Z][A-Z0-9-]{2,}$/.test(p[1])||/^[A-Z][A-Z0-9-]{2,}$/.test(p[2])))forms.push(p[1],p[2]);
   const aliases=block.match(/^\*\*Aliases?:\*\*\s*([^\n]+)$/im);
   if(aliases)forms.push(...aliases[1].split(/[,;]+/).map(x=>x.trim()));
   const id=norm(label);
   if(!concepts.has(id))concepts.set(id,{label,forms:new Set(),registries:new Set()});
   const c=concepts.get(id);c.registries.add(r.ref);
   for(const form of forms)if(norm(form).length>=3)c.forms.add(form);
  }
 }
 return [...concepts.values()];
}
// A small closed function-word list is only an extraction policy; it is
 // not a semantic thesaurus. Recurrent lexical proposals require review.
const stop=new Set("après avant moment question questions manière autre existe notamment également souvent ainsi alors aussi autre autres avec avoir bien cette ces comme comment dans depuis doit donc dont elle elles encore entre est etre être fait faire faut fois il ils leur leurs mais même moins ne nos notre nous ont par pas peut peuvent plus pour quand que quel quelle qui sans selon sera ses sont sous sur tout toute tous très une vers votre vous voici cela celui celles ceux chaque être était été seront serait permet permettrait permet de des du la le les un une en au aux et ou à d l s se ce cet c n y".split(' '));
const validTerm=s=>s.length>=4&&s.length<=60&&s.split(/\s+/).length<=6&&/\p{L}/u.test(s)&&!/[.:;!?()\[\]{}]/u.test(s)&&!/^[-\d]/.test(s);
export function analyticalIndex({book,selectionSha256,documents,registries}){
 const registry=candidates(registries),terms=new Map(),headings=[],docs=[];
 function add(c,kind){const key=norm(c.label);if(!terms.has(key))terms.set(key,{label:c.label,kind,forms:[...c.forms],registries:[...c.registries],hits:[]});}
 for(const c of registry)add(c,'registered');
 for(const d of documents){
  let section=d.meta.title||d.path;
  const lines=visibleLines(d).map(l=>{
   if(l.heading){section=l.heading.title;headings.push({path:d.path,part:d.part,line:l.line,title:section});}
   return {...l,section};
  });
  docs.push({...d,lines});
 }
 // Candidate phrases are kept separate from registered identities. Repeated
 // emphasized phrases only; no automatic thesaurus or invented synonym.
 const observed=new Map();
 for(const d of docs)for(const l of d.lines)for(const raw of l.bold){
  const label=raw.trim(),key=norm(label);
  if(!validTerm(label)||terms.has(key)||stop.has(key))continue;
  const x=observed.get(key)||{label,places:new Set()};
  x.places.add(d.path+'\0'+l.section);observed.set(key,x);
 }
 for(const x of [...observed.values()].filter(x=>x.places.size>=2).sort((a,b)=>b.places.size-a.places.size||cmp(a.label,b.label)).slice(0,30))add({label:x.label,forms:[x.label],registries:[]},'candidate');
 // Recurrent visible words and two/three-token expressions. Count distinct
 // sections, not repeated boilerplate within a single paragraph. Bound the
 // candidate list; registered terms always remain exhaustive.
 const lexical=new Map();
 for(const d of docs)for(const l of d.lines){
  // Separate punctuation rather than fabricating a phrase across sentences.
  for(const segment of l.text.split(/[.,;:!?()[\]{}“”«»/]+/u)){
   const words=[...segment.matchAll(/[\p{L}][\p{L}\p{M}’'‐‑-]*/gu)].map(x=>x[0]);
   for(let i=0;i<words.length;i++)for(let n=1;n<=3&&i+n<=words.length;n++){
    const parts=words.slice(i,i+n),form=parts.join(' '),
     label=form.replace(/^(?:[ldjcsmnt]['’])/i,''),key=norm(label);
    if(!validTerm(label)||terms.has(key)||parts.some(w=>w.length>30)||stop.has(norm(label.split(' ')[0]))||stop.has(norm(parts.at(-1)))||n===1&&label.length<6)continue;
    const x=lexical.get(key)||{label,forms:new Set(),places:new Set(),count:0,n};
    x.forms.add(form);x.forms.add(label);
    x.places.add(d.path+'\0'+l.section);x.count++;lexical.set(key,x);
   }
  }
 }
 const rank=(a,b)=>b.places.size-a.places.size||b.count-a.count||b.label.length-a.label.length||cmp(a.label,b.label);
 const recurrent=[...lexical.values()].filter(x=>x.places.size>=2&&x.count>=2);
 for(const x of [...recurrent.filter(x=>x.n===1).sort(rank).slice(0,12),...recurrent.filter(x=>x.n>1).sort(rank).slice(0,20)])
  add({label:x.label,forms:x.forms,registries:[]},'candidate');
 for(const t of terms.values()){
  const patterns=t.forms.map(f=>{
   const n=norm(f),isAcronym=/^[A-Z][A-Z0-9-]{2,}$/.test(f);
   return {form:f,isAcronym,re:new RegExp('(?<![\\p{L}\\p{N}])'+reEscape(isAcronym?f:n)+'(?![\\p{L}\\p{N}])','gu')};
  });
  for(const d of docs)for(const l of d.lines){
   const matched=patterns.filter(p=>{p.re.lastIndex=0;return p.re.test(p.isAcronym?l.text.normalize('NFC'):norm(l.text));}).map(p=>p.form);
   if(matched.length)t.hits.push({path:d.path,part:d.part,line:l.line,section:l.section,forms:matched});
  }
 }
 const all=[...terms.values()].filter(t=>t.hits.length);
 const proposed=all.filter(t=>t.kind==='candidate');
 const locs=t=>t.hits.map(h=>h.path+'\0'+h.line).join('\n');
 const retained=all.filter(t=>t.kind!=='candidate'||!proposed.some(other=>other!==t&&norm(other.label).length>norm(t.label).length&&(' '+norm(other.label)+' ').includes(' '+norm(t.label)+' ')&&locs(other)===locs(t)));
 return {schema:'living-book.analytical-index/v0',book,selection_sha256:selectionSha256,
  inputs:{documents:documents.map(d=>({path:d.path,part:d.part,sha256:sha(d.raw),...(d.source?{source:d.source}:{})})),registries:registries.map(r=>({ref:r.ref,sha256:sha(r.raw),...(r.source?{source:r.source}:{})}))},
  entries:retained.sort((a,b)=>cmp(a.label,b.label)),
  headings,policy:'Exact lexical occurrences; registered labels and explicit variants; repeated emphasized terms and bounded recurrent expressions are candidates; headings are structural locators. No synonym inference, no page claims.'};
}
export function buildBookIndex(project,registryFiles){
 const projectDir=fs.realpathSync(project),root=path.resolve(projectDir,'../..');
 const manifestFile=path.join(projectDir,'living-book.yml');
 const {manifest}=loadManifest(manifestFile);
 if(!validateManifest(manifest).valid)throw Error('invalid_manifest');
 const s=loadWorkingSelection(projectDir,manifest);
 if(!s)throw Error('explicit_selection_required');
 const documents=s.sources.map(x=>{const d=readPublic(x.absolute);return {...d,path:path.relative(root,x.absolute).split(path.sep).join('/'),part:x.part,source:publishedInput(x.absolute,d.raw)};});
 const registries=[...new Set(registryFiles.map(f=>fs.realpathSync(f)))].map(file=>{
  const real=fs.realpathSync(file),owner=path.basename(path.dirname(path.dirname(real)));
  if(path.basename(real)!=='concepts.md'||path.basename(path.dirname(real))!=='research')throw Error('explicit_concept_registry_required');
  const d=readPublic(real);return {...d,ref:owner+'/research/concepts.md',source:publishedInput(real,d.raw)};
 });
 const result=analyticalIndex({book:manifest.book.id,selectionSha256:s.selectionSha256,documents,registries});
 result.inputs.manifest=publishedInput(manifestFile,fs.readFileSync(manifestFile,'utf8'));
 result.inputs.selection=publishedInput(s.selectionFile,fs.readFileSync(s.selectionFile,'utf8'));
 return result;
}
export function indexMarkdown(index){
 const sources=new Map(index.inputs.documents.map(d=>[d.path,d.source?.url]));
 const lines=['# Index analytique — '+index.book,'','Projection de travail ; références aux premières lignes par document, pas aux pages. Le JSON conserve toutes les lignes. Les termes candidats ne sont pas des concepts validés.',''];
 for(const [kind,title] of [['registered','Concepts enregistrés'],['candidate','Termes candidats']]){
  lines.push('## '+title,'');
  for(const e of index.entries.filter(e=>e.kind===kind)){
   const sections=new Map();
   for(const h of e.hits){const k=h.path;if(!sections.has(k))sections.set(k,h);}
   lines.push('- **'+e.label+'** ('+e.hits.length+' lignes, '+sections.size+' documents) — '+[...sections.values()].map(h=>(sources.get(h.path)?'['+h.section.replace(/[\[\]]/g,'')+']('+sources.get(h.path)+'#L'+h.line+')':h.section+' ('+h.path+':'+h.line+')')+' — '+h.part).join(' ; '));
  }
  lines.push('');
 }
 lines.push('## Repères structurels','');
 for(const h of index.headings){const url=sources.get(h.path);lines.push('- '+(url?'['+h.title.replace(/[\[\]]/g,'')+']('+url+'#L'+h.line+')':h.title+' ('+h.path+':'+h.line+')'));}
 return lines.join('\n').trimEnd()+'\n';
}

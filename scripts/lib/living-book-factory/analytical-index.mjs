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
// A key is lexical identity, not concept identity. Homonymous definitions
// retain their separate declaration references. Never infer equivalence.
const keyId=(label)=>'global:'+sha(norm(label)).slice(0,24);
export function globalIndexKeys(registries,sharedPolicy=null){
 registries=[...registries].sort((a,b)=>cmp(a.ref,b.ref));
 const concepts=new Map();
 for(const r of registries){
  const blocks=[...r.body.matchAll(/^## (.+)$/gm)];
  for(let i=0;i<blocks.length;i++){
   const m=blocks[i],label=m[1].trim(),block=r.body.slice(m.index,blocks[i+1]?.index??r.body.length);
   if(!/^\*\*(?:Type|Status):\*\*/m.test(block)||label.length>160)continue;
   const forms=[label];
   const p=label.match(/^(.+?)\s*\(([^()]+)\)$/);
   if(p&&(/^[A-Z][A-Z0-9-]{2,}$/.test(p[1])||/^[A-Z][A-Z0-9-]{2,}$/.test(p[2])))forms.push(p[1],p[2]);
   const aliases=block.match(/^\*\*Aliases?:\*\*\s*([^\n]+)$/im);
   if(aliases)forms.push(...aliases[1].split(/[,;]+/).map(x=>x.trim()));
   const id=keyId(label);
   if(!concepts.has(id))concepts.set(id,{id,label,forms:new Set(),registries:new Set(),declarations:[]});
   const c=concepts.get(id);c.registries.add(r.ref);
   const line=(r.offset??0)+r.body.slice(0,m.index).split('\n').length;
   c.declarations.push({registry:r.ref,line,...(r.source?{url:r.source.url+'#L'+line}:{})});
   for(const form of forms)if(norm(form).length>=3)c.forms.add(form);
  }
 }
 const shared=sharedPolicy===null?[]:sharedIndexAdditions(sharedPolicy,concepts);
 const dismissed=readDismissals(sharedPolicy?.dismiss);
 return {schema:'living-book.global-index-keys/v0',registries:registries.map(r=>({ref:r.ref,sha256:sha(r.raw),...(r.source?{source:r.source}:{})})),
  dismissed,keys:[...[...concepts.values()].map(c=>({...c,kind:'registered',forms:[...c.forms].sort(cmp),registries:[...c.registries].sort(cmp),declarations:c.declarations.sort((a,b)=>cmp(a.registry,b.registry)||a.line-b.line)})),...shared].sort((a,b)=>cmp(a.label,b.label)),
  policy:'Lexical lookup keys derived from explicit concept declarations and optional editorial additions; multiple declarations do not establish semantic identity.'};
}
function sharedIndexAdditions(policy,concepts){
 if(policy.schema!=='living-book.global-index-key-policy/v0'||policy.visibility!=='public'||
   Object.keys(policy).some(k=>!['schema','visibility','add','dismiss'].includes(k)))throw Error('invalid_global_index_key_policy');
 // Reuse the local declaration grammar; global keys use a distinct namespace.
 const local=localIndexKeys('shared',{keys:[...concepts.values()]},{
  schema:'living-book.index-key-policy/v0',book:'shared',visibility:'public',add:policy.add});
 return local.additions.map(k=>({...k,id:k.id.replace(/^local:shared:/,'shared:'),kind:'shared'}));
}
// Durable rejection of a proposal is distinct from excluding an inherited key.
function readDismissals(rows=[]){
 if(!Array.isArray(rows)||rows.length>1000)throw Error('invalid_index_dismissals');
 const seen=new Set();
 return rows.map(row=>{
  if(!row||Object.keys(row).sort().join(',')!=='label,reason'||typeof row.label!=='string'||!row.label.trim()||row.label.length>120||
     typeof row.reason!=='string'||!row.reason.trim()||row.reason.length>400||seen.has(norm(row.label)))throw Error('invalid_index_dismissal');
  seen.add(norm(row.label));return {label:row.label,reason:row.reason};
 }).sort((a,b)=>cmp(a.label,b.label));
}
// Local declarations are editorial inputs, not generated candidates.
export function localIndexKeys(book,global,policy=null){
 if(policy&&(policy.schema!=='living-book.index-key-policy/v0'||policy.book!==book||policy.visibility!=='public'||
   Object.keys(policy).some(k=>!['schema','book','visibility','add','exclude','dismiss'].includes(k))))throw Error('invalid_index_key_policy');
 const adds=policy?.add??[],excludes=policy?.exclude??[];
 if(!Array.isArray(adds)||!Array.isArray(excludes)||adds.length>200||excludes.length>200)throw Error('invalid_index_key_policy');
 const byLabel=new Map(global.keys.map(k=>[norm(k.label),k]));
 const excluded=new Set();
 for(const label of excludes){
  if(typeof label!=='string'||!byLabel.has(norm(label))||excluded.has(norm(label)))throw Error('unknown_or_duplicate_excluded_key');
  excluded.add(norm(label));
 }
 const ids=new Set(),labels=new Set(),local=[];
 for(const a of adds){
  if(!a||Object.keys(a).sort().join(',')!=='forms,id,label'||typeof a.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(a.id)||
    typeof a.label!=='string'||!a.label.trim()||a.label.length>120||!Array.isArray(a.forms)||!a.forms.length||a.forms.length>30||
    a.forms.some(f=>typeof f!=='string'||norm(f).length<3||f.length>120)||ids.has(a.id)||labels.has(norm(a.label))||byLabel.has(norm(a.label)))throw Error('invalid_local_index_key');
  ids.add(a.id);labels.add(norm(a.label));
  local.push({id:'local:'+book+':'+a.id,label:a.label,forms:[...new Set([a.label,...a.forms])].sort(cmp),registries:[],declarations:[]});
 }
 return {schema:'living-book.local-index-keys/v0',book,global_sha256:sha(JSON.stringify(global)),dismissed:readDismissals(policy?.dismiss),
   inherited:global.keys.filter(k=>!excluded.has(norm(k.label))).map(k=>k.id),excluded:global.keys.filter(k=>excluded.has(norm(k.label))).map(k=>k.id),additions:local.sort((a,b)=>cmp(a.label,b.label))};
}
// A small closed function-word list is only an extraction policy; it is
 // not a semantic thesaurus. Recurrent lexical proposals require review.
const stop=new Set("après avant moment question questions manière autre existe notamment également souvent ainsi alors aussi autre autres avec avoir bien cette ces comme comment dans depuis doit donc dont elle elles encore entre est etre être fait faire faut fois il ils leur leurs mais même moins ne nos notre nous ont par pas peut peuvent plus pour quand que quel quelle qui sans selon sera ses sont sous sur tout toute tous très une vers votre vous voici cela celui celles ceux chaque être était été seront serait permet permettrait permet de des du la le les un une en au aux et ou à d l s se ce cet c n y".split(' '));
const validTerm=s=>s.length>=4&&s.length<=60&&s.split(/\s+/).length<=6&&/\p{L}/u.test(s)&&!/[.:;!?()\[\]{}]/u.test(s)&&!/^[-\d]/.test(s);
// Author's typographic conventions are discovery evidence, not definitions.
// Detect consecutive capitalized words, internal capitals and uppercase sigla.
const capitalWord=/^\p{Lu}[\p{L}\p{M}'’\-]*$/u;
const acronymWord=/^\p{Lu}[\p{Lu}\p{N}]{1,11}$/u;
const camelWord=/^\p{L}[\p{L}\p{N}]*\p{Ll}\p{Lu}[\p{L}\p{N}]*$/u;
const joinWord=/^(?:de|du|des|d|la|le|les|à|of|the|for|in)$/iu;
function typography(text){
 const found=[];
 // Punctuation terminates a sequence, except apostrophes inside words.
 const re=/[\p{L}][\p{L}\p{M}\p{N}'’\-]*/gu;
 const tokens=[...text.matchAll(re)];
 const initials=s=>s.split(/\s+/).filter(w=>capitalWord.test(w)&&!joinWord.test(w)).map(w=>[...w][0]).join('');
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i],w=t[0];
  if(acronymWord.test(w))found.push({label:w,signal:'acronym'});
  else if(camelWord.test(w))found.push({label:w,signal:'camelcase'});
 }
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i],w=t[0];
  if(!capitalWord.test(w)||joinWord.test(w)||stop.has(norm(w)))continue;
  let end=i,caps=1;
  for(let j=i+1;j<tokens.length&&j-i<10;j++){
   const prev=tokens[j-1],next=tokens[j];
   if(!/^\s+$/u.test(text.slice(prev.index+prev[0].length,next.index)))break;
   if(capitalWord.test(next[0])&&!stop.has(norm(next[0]))){caps++;end=j;}
   else if(!joinWord.test(next[0]))break;
  }
  if(caps>=2){
   const last=tokens[end],label=text.slice(t.index,last.index+last[0].length);
   found.push({label,signal:'capitalized-phrase'});
   const after=text.slice(last.index+last[0].length).match(/^\s*\(([\p{Lu}\p{N}]{2,12})\)/u);
   if(after&&initials(label)===after[1])found.push({label,signal:'explicit-acronym-pair',alias:after[1]});
   i=end;
  }
 }
 // Also recognize "CPS (Cognitive Packet Switching)".
 for(const m of text.matchAll(/\b([A-Z][A-Z0-9]{1,11})\s*\(([^()\n]{3,100})\)/g)){
  if(initials(m[2])===m[1])found.push({label:m[2],signal:'explicit-acronym-pair',alias:m[1]});
 }
 return found;
}
export function analyticalIndex({book,selectionSha256,documents,registries,localPolicy=null,sharedPolicy=null,sharedPolicySource=null}){
 const global=globalIndexKeys(registries,sharedPolicy);
 if(sharedPolicySource)global.policy_source=sharedPolicySource;
 const local=localIndexKeys(book,global,localPolicy),terms=new Map(),headings=[],docs=[];
 const excluded=new Set(global.keys.filter(k=>local.excluded.includes(k.id)).map(k=>norm(k.label)));
 const dismissed=new Set([...global.dismissed,...local.dismissed].map(d=>norm(d.label)));
 const knownForms=new Set([...global.keys,...local.additions].flatMap(k=>k.forms.map(norm)));
 function add(c,kind){const key=norm(c.label);if(!terms.has(key)&&!excluded.has(key)&&!(kind==='candidate'&&(dismissed.has(key)||knownForms.has(key))))terms.set(key,{id:c.id??'candidate:'+book+':'+sha(key).slice(0,24),label:c.label,kind,forms:[...c.forms],registries:[...c.registries],...(c.signals?{signals:[...c.signals].sort(cmp)}:{}),...(c.aliasProposals?{alias_proposals:[...c.aliasProposals]}:{}),hits:[]});}
 for(const c of global.keys.filter(k=>local.inherited.includes(k.id)))add(c,c.kind);
 for(const c of local.additions)add(c,'local');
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
 // A single typographic occurrence can be significant. Preserve why it
 // was proposed. Do not silently add an inferred synonym to an authored key.
 const typographic=new Map();
 for(const d of docs)for(const l of d.lines)for(const t of typography(l.text)){
  const key=norm(t.label);
  if(!t.label.trim()||t.label.length>120||excluded.has(key))continue;
  const x=typographic.get(key)||{label:t.label,forms:[t.label],registries:[],signals:new Set(),aliasProposals:new Map(),places:new Set()};
  x.signals.add(t.signal);x.places.add(d.path+'\0'+l.line);
  if(t.alias){
   const evidence={alias:t.alias,path:d.path,line:l.line,signal:t.signal};
   x.aliasProposals.set(t.alias+'\0'+d.path+'\0'+l.line,evidence);
  }
  typographic.set(key,x);
 }
 const typographicRank=(a,b)=>Number(b.signals.has('explicit-acronym-pair'))-Number(a.signals.has('explicit-acronym-pair'))||b.places.size-a.places.size||cmp(a.label,b.label);
 for(const x of [...typographic.values()].sort(typographicRank).slice(0,100)){
  const existing=terms.get(norm(x.label));
  if(existing){
   existing.signals=[...new Set([...(existing.signals||[]),...x.signals])].sort(cmp);
   if(x.aliasProposals.size)existing.alias_proposals=[...x.aliasProposals.values()];
  }else add({...x,aliasProposals:x.aliasProposals.values()},'candidate');
 }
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
 const retained=all.filter(t=>t.kind!=='candidate'||t.signals?.length||!proposed.some(other=>other!==t&&norm(other.label).length>norm(t.label).length&&(' '+norm(other.label)+' ').includes(' '+norm(t.label)+' ')&&locs(other)===locs(t)));
 return {schema:'living-book.analytical-index/v0',book,selection_sha256:selectionSha256,global_keys:global,local_keys:local,
  inputs:{documents:documents.map(d=>({path:d.path,part:d.part,sha256:sha(d.raw),...(d.source?{source:d.source}:{})})),registries:global.registries},
  entries:retained.sort((a,b)=>cmp(a.label,b.label)),
  headings,policy:'Exact lexical occurrences; registered labels and explicit variants; typography, repeated emphasized terms and bounded recurrent expressions are discovery signals; headings are structural locators. No synonym inference, no page claims.'};
}
export function buildBookIndex(project,registryFiles,globalPolicyFile=null){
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
 const policyFile=path.join(projectDir,'indexing-keys.yml');
 let policy=null,policySource=null;
 if(fs.existsSync(policyFile)){
  const raw=fs.readFileSync(policyFile,'utf8');
  policy=yaml.load(raw);policySource={...publishedInput(policyFile,raw),sha256:sha(raw)};
 }
 let sharedPolicy=null,sharedPolicySource=null;
 if(globalPolicyFile){
  const real=fs.realpathSync(globalPolicyFile),raw=fs.readFileSync(real,'utf8');
  sharedPolicy=yaml.load(raw);sharedPolicySource={...publishedInput(real,raw),sha256:sha(raw)};
 }
 const result=analyticalIndex({book:manifest.book.id,selectionSha256:s.selectionSha256,documents,registries,localPolicy:policy,sharedPolicy,sharedPolicySource});
 if(policySource){result.inputs.local_policy=policySource;result.local_keys.policy_source=policySource;}
 result.inputs.manifest=publishedInput(manifestFile,fs.readFileSync(manifestFile,'utf8'));
 result.inputs.selection=publishedInput(s.selectionFile,fs.readFileSync(s.selectionFile,'utf8'));
 return result;
}
export function indexMarkdown(index){
 const sources=new Map(index.inputs.documents.map(d=>[d.path,d.source?.url]));
 const lines=['# Index analytique — '+index.book,'','Projection de travail ; références aux premières lignes par document, pas aux pages. Le JSON conserve toutes les lignes. Les termes candidats ne sont pas des concepts validés.',''];
 for(const [kind,title] of [['registered','Concepts enregistrés'],['shared','Clés éditoriales communes'],['local','Clés éditoriales locales'],['candidate','Termes candidats']]){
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

// Three separate products: global keys, local effective policy, locations.
// Candidate keys are suggestions, never part of the authored local policy.
export function indexKeyProducts(index){
 const {global_keys:global,local_keys:local}=index;
 const proposals=index.entries.filter(e=>e.kind==='candidate').map(({hits,...k})=>k);
 const associations=index.entries.flatMap(e=>(e.alias_proposals||[]).map(a=>({key_id:e.id,...a})));
 const locations={schema:'living-book.index-locations/v0',book:index.book,selection_sha256:index.selection_sha256,
  global_sha256:sha(JSON.stringify(global)),local_sha256:sha(JSON.stringify(local)),
  documents:index.inputs.documents,
  keys:index.entries.map(({id,hits})=>({id,hits})),headings:index.headings};
 return {global,local,proposals:{schema:'living-book.index-key-proposals/v0',book:index.book,keys:proposals,associations},locations};
}

// Compose one bounded review inbox from verified, compatible generated products.
// This is a projection, not a second store of decisions. Grouping by spelling
// is a request for review, never a statement of conceptual identity.
export function collectIndexKeyInbox(products){
 if(!Array.isArray(products)||!products.length||products.length>100)throw Error('invalid_index_inbox_inputs');
 const global=products[0].global,hash=sha(JSON.stringify(global)),books=new Set(),pending=new Map(),decisions=[];
 if(global.schema!=='living-book.global-index-keys/v0')throw Error('invalid_global_keys');
 for(const p of [...products].sort((a,b)=>cmp(a.local.book,b.local.book))){
  const {local,locations,proposals}=p,book=local.book;
  if(books.has(book)||sha(JSON.stringify(p.global))!==hash||local.global_sha256!==hash||
    locations.global_sha256!==hash||locations.local_sha256!==sha(JSON.stringify(local))||
    locations.book!==book||proposals.book!==book)throw Error('incompatible_index_products');
  books.add(book);
  const hits=new Map(locations.keys.map(k=>[k.id,k.hits]));
  const sources=new Map(locations.documents.map(d=>[d.path,d.source?.url]));
  decisions.push({book,accepted:local.additions,excluded:local.excluded,dismissed:local.dismissed});
  for(const k of proposals.keys){
   const evidence=hits.get(k.id);
   if(!evidence?.length)throw Error('missing_candidate_evidence');
   const label=norm(k.label),id='proposal:'+sha(label).slice(0,24);
   const item=pending.get(id)||{id,label:k.label,signals:new Set(),observations:[]};
   for(const signal of k.signals||['lexical'])item.signals.add(signal);
   const example=evidence[0];
   item.observations.push({book,key_id:k.id,lines:evidence.length,
    example:{...example,...(sources.get(example.path)?{url:sources.get(example.path)+'#L'+example.line}:{})},
    associations:(proposals.associations||[]).filter(a=>a.key_id===k.id)});
   pending.set(id,item);
  }
 }
 return {schema:'living-book.index-key-inbox/v0',global_sha256:hash,books:[...books],
   global_dismissed:global.dismissed,local_decisions:decisions,
   candidates:[...pending.values()].map(k=>({...k,signals:[...k.signals].sort(cmp),
    suggested_scope:k.observations.length>1?'shared-review':'local-review'}))
     .sort((a,b)=>b.observations.length-a.observations.length||cmp(a.label,b.label)),
   policy:'Review queue; same spelling across books is only lexical convergence. Promote by editing indexing-keys.yml or concepts.md, dismiss with a reason; no automatic semantic promotion.'};
}

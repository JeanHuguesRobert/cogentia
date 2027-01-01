/** Read-only candidate packet attachment. No new packet, mutation or authority. */
import fs from 'node:fs';
import {continuationRepository,continuationDatabasePath} from './continuation-sqlite-repository.mjs';
import path from 'node:path';
import {latestCpsCheckpoint,parseIssueRef} from './cps-work-control.js';

const STOP = new Set('the and for from with that this have into about work issue notes source status title type should would after before when where which comme dans pour avec cette sont plus nous vous mais sans donc aussi cela dont chaque tout leur tres etre avoir vers elle entre puis parce cette ses des les une aux par sur est ont qui que un du de la le en au ce et ou pas its not are was one can may our new use all any has why how what when been work possible possible'.split(' '));
const normalize = s => String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// Short proper names and acronyms (Pi, IA) carry meaning; do not admit
// every two-letter common word as a new search term.
const tokens = s => [...new Set((String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[A-Za-z0-9][A-Za-z0-9_-]+/g)||[])
 .filter(x=>x.length>=3||/^[A-Z][A-Za-z]$/.test(x)).map(normalize).filter(x=>!STOP.has(x)&&!/^\d+$/.test(x)))];
const capped = (s,n=500) => String(s||'').replace(/\s+/g,' ').trim().slice(0,n);
const safeRead = file => { try { if (fs.lstatSync(file).isSymbolicLink() || fs.statSync(file).size>200_000) return ''; return fs.readFileSync(file,'utf8'); }catch{return '';} };
const exclusions = new Set(['node_modules','.git','dist','build','private','memory','.cache','previews','generated']);
function enumerate(base, depth, out, max=3500){
  if(depth<0||out.length>=max)return;
  let entries;try{entries=fs.readdirSync(base,{withFileTypes:true});}catch{return;}
  for(const ent of entries.sort((a,b)=>a.name.localeCompare(b.name))){
    if(out.length>=max)break;
    if(ent.isSymbolicLink())continue;
    if(ent.isDirectory()){if(!exclusions.has(ent.name))enumerate(path.join(base,ent.name),depth-1,out,max);}
    else if(ent.isFile() && /\.(md|json)$/.test(ent.name))out.push(path.join(base,ent.name));
  }
}
function candidates(root,{providerIssues=false}={}){
  const files=[];
  // Canonical continuations are now SQLite records, not JSON files.
  for(const p of (providerIssues?['research']:['.cogentia/issues','research']))
    enumerate(path.join(root,p),p==='research'?1:3,files);
  if(!fs.existsSync(continuationDatabasePath(root)))return files;
  const store=continuationRepository(root);
  const continuations=store.list({limit:3500}).filter(c=>c.context?.protocol!=='cogentia.packet_relation_judgment.v1').map(c=>({
    virtual:true,rel:`continuation:${c.id}`,file:`sqlite:${c.id}.json`,
    content:JSON.stringify({
      id:c.id,packet_id:c.packet_id,title:c.title,subject:c.subject,
      status:c.status,kind:c.kind,visibility:c.visibility,description:c.description,
    }),
  }));
  return [...files,...continuations];
}
function meta(text,file){
  if (file.endsWith('.json')) {
    try { const data=JSON.parse(text); return {title:data.title||data.subject||data.mandate?.mission||path.basename(file),id:data.packet_id||data.id||null,status:data.status||null,visibility:data.visibility||null}; } catch {}
  }
  const front = text.startsWith('---\n') ? text.slice(4,text.indexOf('\n---',4)>0?text.indexOf('\n---',4):4_000) : text.slice(0,1300);
  const pick = key => (front.match(new RegExp(`^${key}:\\s*(.+)$`,'m'))?.[1]||'').replace(/^['"]|['"]$/g,'').trim();
  return {title:pick('title')||pick('subject')||path.basename(file),id:pick('packet_id')||pick('id')||pick('issue_url')||null,status:pick('status')||null,visibility:pick('visibility')||null};
}
// Only admitted provider observations enter here. Cite the comment carrying
// the checkpoint, not a local file or a private local semantic receipt.
function observedIssueCandidates(snapshot,query){
 const found=[];
 for(const {source,sourceRef} of snapshot.issues){
  const issue=source.issue;let ref;
  try{ref=parseIssueRef(issue.html_url);if(ref.repo.toLowerCase()!==snapshot.repository.toLowerCase()||ref.number!==issue.number)continue;}catch{continue;}
  const head=tokens(issue.title),body=String(issue.body||'');
  const latest=latestCpsCheckpoint({ref:ref.url,issue:{comments:source.comments}});
  const passages=[{ref:ref.url,text:body}];
  for(const comment of source.comments){
   const url=comment.html_url||comment.url;
   if(typeof url!=='string'||!url.startsWith(ref.url+'#issuecomment-'))continue;
   const receipt=latestCpsCheckpoint({ref:ref.url,issue:{comments:[comment]}});
   if(!receipt)continue;
   const text=[receipt.acquired,receipt.next_action].filter(Boolean).join('\n');
   passages.push({ref:url,text,receipt_id:receipt.receipt_id,latest:receipt.receipt_id===latest?.receipt_id});
  }
  const terms=new Set(passages.flatMap(p=>tokens(p.text)));
  const matches=query.filter(t=>terms.has(t)||head.includes(t));
  if(matches.length<2&&!(matches.length===1&&query.length===1))continue;
  const titleMatches=matches.filter(t=>head.includes(t));
  const rank=Math.round(100*(0.6*matches.length/query.length+0.4*titleMatches.length/query.length));
  if(rank<7)continue;
  const relevance=p=>{const t=new Set(tokens(p.text));return query.filter(x=>t.has(x)).length;};
  const relevant=passages.map(p=>({...p,hits:relevance(p)})).sort((a,b)=>b.hits-a.hits||Number(!!b.latest)-Number(!!a.latest));
  const evidence=relevant.filter(p=>p.hits||p.latest).slice(0,3).map(p=>{
   const sentences=p.text.split(/(?<=[.!?;])\s+|\n+/).filter(Boolean);
   let best=0,score=-1;for(let i=0;i<sentences.length;i++){const n=relevance({text:sentences[i]});if(n>score){best=i;score=n;}}
   const excerpt=capped(sentences.slice(Math.max(0,best-1),best+3).join(' '),1200);
   return {ref:p.ref,excerpt,...(p.receipt_id?{receipt_id:p.receipt_id,latest_checkpoint:!!p.latest}:{}),source_observation:sourceRef,observed_at:snapshot.observed_at};
  });
  found.push({reference:ref.url,packet_id:ref.url,title:issue.title,status:issue.state,rank_signal:rank,relation:'semantic_candidate',decision:'review_required',matched_terms:matches.slice(0,12),title_terms:titleMatches.slice(0,8),evidence,reason:`${matches.length}/${query.length} distinct query terms match observed provider issue/checkpoints; relation not verified.`});
 }
 return found;
}
/** Strict suggestion-only contract; a score is a ranking signal, not an identity probability. */
export function relatePacket({text,roots=[],limit=6,source='inline',maxFiles=3500,issueObservations=new Map(),issuesOnly=false}={}){
  if(typeof text!=='string'||!text.trim())throw new Error('Provide nonempty --text or --file content');
  const query=tokens(text.slice(0,12000));
  if(query.length<1)throw new Error('Input lacks searchable terms');
  const found=[],seen=new Set();let scanned=0,read=0;
  for(const rootArg of roots){
    const root=path.resolve(rootArg);
    const observed=issueObservations.get(root);
    if(observed){found.push(...observedIssueCandidates(observed,query));scanned+=observed.issues.length;read+=observed.issues.length;}
    if(issuesOnly&&observed)continue;
    for(const item of candidates(root,{providerIssues:!!observed}).slice(0,maxFiles)){
      scanned++;
      const file=typeof item==='string'?item:item.file;
      const rel=typeof item==='string'?path.relative(root,file):item.rel;
      const key=`${root}/${rel}`;
      if(seen.has(key))continue;seen.add(key);
      const content=typeof item==='string'?safeRead(file):item.content;
      if(!content)continue;read++;
      // Never rediscover the Judgment Continuation this command just emitted:
      // doing so changes the candidate set and defeats content-addressed deduplication.
      if (file.endsWith('.json') && content.includes('cogentia.packet_relation_judgment.v1')) {
        try { if (JSON.parse(content)?.context?.protocol === 'cogentia.packet_relation_judgment.v1') continue; } catch {}
      }
      const m=meta(content,file);
      // No silent eligibility for private/non-public sources.
      if(['private','confidential','restricted','internal','secret'].includes(normalize(m.visibility)))continue;
      if(issuesOnly){try{parseIssueRef(m.id);}catch{continue;}}
      const head=tokens(`${m.title} ${m.id||''} ${rel}`);
      const body=tokens(content.slice(0,16000));
      const matches=query.filter(t=>body.includes(t)||head.includes(t));
      if(matches.length<2 && !(matches.length===1 && query.length===1))continue;
      const titleMatches=matches.filter(t=>head.includes(t));
      const ratio=matches.length/query.length;
      const rank=Math.round(100*(0.6*ratio + 0.4*titleMatches.length/Math.max(1,query.length)));
      if(rank<7)continue;
      const lines=content.split('\n');
      const excerptLine=lines.findIndex(line=>matches.some(t=>tokens(line).includes(t)) && line.trim().length>22 && !/^(#|\s*[a-z_]+:)/.test(line));
      found.push({reference:`${path.basename(root)}/${rel}`,packet_id:m.id,title:m.title,status:m.status,rank_signal:rank,relation:'semantic_candidate',decision:'review_required',matched_terms:matches.slice(0,12),title_terms:titleMatches.slice(0,8),evidence:excerptLine>=0?{line:excerptLine+1,excerpt:capped(lines[excerptLine])}:null,reason:`${matches.length}/${query.length} distinct query terms match; ${titleMatches.length} appear in title, ID or path. Shared finality and provenance NOT verified.`});
    }
  }
  // At equal lexical coverage, preserve explicit named concepts rather than
  // let the filename alphabetically defeat the topic (Pi, Lean Mode, CPS).
  const named=new Set(tokens((text.slice(0,12000).match(/\b[A-Z][A-Za-z0-9_-]*\b/g)||[]).join(' ')));
  for(const c of found)c.named_terms=c.matched_terms.filter(t=>named.has(t));
  found.sort((a,b)=>b.rank_signal-a.rank_signal||b.named_terms.length-a.named_terms.length||a.reference.localeCompare(b.reference));
  return {protocol:'cogentia.packet_relation_proposal.v1',read_only:true,source,query_terms:query.slice(0,32),review_required:true,packet_creation_recommended:false,packet_creation_assessed:false,notices:['Lexical candidate discovery only; semantic relation and identity require review.','No COP mandate, packet mutation or authority is granted.','Private memory and private paths are excluded by default.',...([...issueObservations.values()].map(s=>`Provider issue observation ${s.repository} at ${s.observed_at}; last observed only.`)),...(issueObservations.size<roots.length?['Issue cache fallback may be stale or incomplete.']:[])],scanned_files:scanned,read_files:read,candidates:found.slice(0,Math.max(1,Math.min(25,limit)))};
}

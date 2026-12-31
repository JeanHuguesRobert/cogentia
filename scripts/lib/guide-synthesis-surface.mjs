/** The narrow public FractaVolta pilot. Search locally, then read the
 * admitted published Git bytes. Never send indexed snippets or history.
 */
import {readFileSync} from 'node:fs';
import {retrieveManifestGuide,createPublishedManifestLineReader,guidePassages} from './guide-manifest-retrieval.js';
import {sourceAllowedByProfile} from './public-guide-profiles.js';
import {documentaryFallback} from './guide-documentary-fallback.mjs';
import {createPublicResourceReader,readPublicOriginAttestation} from './corpus-file-browser.js';
const REPO='FractaVolta',ORIGIN='JeanHuguesRobert/FractaVolta';
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const stop=new Set('que qui quoi quel quelle quels quelles est sont dans pour avec les des une sur vous nous par comment fonctionne fonctionnent fonctionnement what which does about from the and how can tell'.split(' '));
const words=s=>[...new Set(normalize(s).match(/[a-z0-9]{3,}/g)||[])].filter(x=>!stop.has(x));
const intro=q=>/^(?:qu.est.ce que |c.est quoi |what is |what.s |presentez |presenter |expliquez )?fractavolta[?!. ]*$/.test(normalize(q).replace(/[’']/g,"'").trim());
function paragraphExcerpt(bytes,query,{introduction=false,hint=0}={}){
 const lines=bytes.toString('utf8').split(/\r?\n/);
 let start=0;
 if(lines[0]==='---'){
  const i=lines.findIndex((l,i)=>i>0&&l==='---');if(i<0)return null;start=i+1;
 }
 const terms=words(query);
 const backlinkStart=lines.findIndex((l,i)=>i>=start&&/<!-- BEGIN_AUTO: backlinks -->/.test(l));
 const limit=backlinkStart>=0?backlinkStart:lines.length;
 // Choose from admitted content, not stale index offsets. Introductory
 // sections include the status of the proposal alongside its thesis.
 let best=null;
 for(let i=start;i<limit;i+=6){
  const end=Math.min(limit,i+42);
  const text=lines.slice(i,end).join('\n').trim();
  if(text.length<80)continue;
  const lower=normalize(text);
  const matches=terms.filter(t=>lower.includes(t)).length;
  if(!matches&&!introduction)continue;
  const score=(introduction?100-Math.max(0,i-start):matches*20+Math.min(5,Math.max(0,5-Math.abs(i-hint)/40)));
  if(!best||score>best.score)best={score,start:i+1,end,text};
 }
 if(!best)return null;
 // Preserve exact line content and line coordinates when bounding context.
 let last=best.end;
 while(last>best.start&&lines.slice(best.start-1,last).join('\n').length>1800)last--;
 const text=lines.slice(best.start-1,last).join('\n').trim();
 return text&&text.length<=1800?{text,start:best.start,end:last}:null;
}
export function createGuidePublishedRetrieval({root,env=process.env,fetchImpl=fetch,reader}={}){
 if(!reader){
  const file=env.CORPUS_PUBLIC_ORIGINS_FILE;if(!file)throw Error('guide_public_origins_unconfigured');
  reader=createPublicResourceReader({root,registryPath:env.CORPUS_REGISTRY||env.COGENTIA_REGISTRY,
    admittedOrigins:()=>{const a=readPublicOriginAttestation(JSON.parse(readFileSync(file,'utf8')));return Object.hasOwn(a,REPO)?{[REPO]:a[REPO]}:{}}});
 }
 return async question=>{
  const inv=reader.referenceInventory(REPO);
  if(!inv||inv.origin!==ORIGIN)return [];
  const isIntro=intro(question),candidates=[];
  const add=(path,hint=0,first=false)=>{
   const e=inv.files.get(path);
   if(!e||!(/\.md$/i.test(path))||e.size>256000||candidates.some(x=>x.path===path)||
    /(^|\/)(?:archive|archives|generated|tests?|fixtures)(\/|$)/i.test(path)||
    /(^|\/)(?:AGENTS|corpus-status|index|llms)\.md$/i.test(path))return;
   candidates.push({path,hint,first});
  };
  if(isIntro){add('README.md',0,true);add('research/fractavolta_seconde_vie_corse.md',0,true);}
  if(!isIntro){
   const terms=words(question).slice(0,4);
   const queries=[...new Set([terms.join(' '),...terms])].filter(Boolean).slice(0,4);
   const batches=await Promise.all(queries.map(async q=>{
    try{
     const url=new URL('http://127.0.0.1:8790/api/context/search');
     url.search=new URLSearchParams({q,repo:REPO,mode:'keyword',limit:'20'});
     const r=await fetchImpl(url,{headers:{Accept:'application/json','X-Cogentia-Entry':'public'},redirect:'error',signal:AbortSignal.timeout(6000)});
     if(!r.ok)return [];
     const body=await r.json();
     return body.ok===true&&body.view==='public'&&Array.isArray(body.results)?body.results.slice(0,20):[];
    }catch{return [];}
   }));
   // Specific multi-term results precede broad single-term matches.
   for(const rows of batches)for(const row of rows)
    if(row.repo===REPO&&row.visibility==='public')add(row.path,Number(row.start_line)||0);
  }
  const sources=[];
  for(const c of candidates.slice(0,8)){
   if(sources.length>=4)break;
   const source=reader.read(REPO,c.path,inv.revision);
   if(!source?.bytes||source.revision!==inv.revision||source.origin!==ORIGIN)continue;
   const excerpt=paragraphExcerpt(source.bytes,question,{introduction:c.first,hint:c.hint});
   if(!excerpt)continue;
   sources.push({id:'S'+(sources.length+1),repo:REPO,visibility:'public',
    url:'https://github.com/'+ORIGIN+'/blob/'+inv.revision+'/'+c.path.split('/').map(encodeURIComponent).join('/')+'#L'+excerpt.start+'-L'+excerpt.end,
    text:excerpt.text});
  }
  return sources;
 };
}
// The existing exact-manifest RAG can supply any situated documentary surface.
// Resolve the same public binding and read the same public projection as the
// situated Wiki. Never use a caller-supplied instance, private credential,
// historical Survey DB, author metadata or GitHub archive for this branch.
async function readSituatedWikiPages(profile){
 const {publicCivicDatabase,readCivicBinding}=await import('../../../inseme/apps/platform/fracta/civic-platform-server.mjs');
 const {readPublicWikiProjection}=await import('../../../inseme/packages/brique-wiki/src/lib/publicWikiProjection.js');
 const origin=new URL(profile.wikiOrigin);
 const binding=await readCivicBinding(origin.hostname,await publicCivicDatabase());
 if(binding?.subdomain!==profile.id||binding.metadata.canonical_url!==origin.origin)throw Error('wiki_binding_unavailable');
 return readPublicWikiProjection(binding);
}
export function createCivicGuideRetrieval({profile,root,env,reader,readWikiPages=readSituatedWikiPages}={}){
 if(!profile?.wikiOrigin)throw Error('situated_wiki_origin_required');
 return createManifestGuidePublishedRetrieval({profile,root,env,reader,readWikiPages});
}
export function createManifestGuidePublishedRetrieval({profile,root,env,reader,readWikiPages}={}){
 return async question=>{
  let additionalRows=[];const additionalWarnings=[];
  if(readWikiPages){
   try{
    const pages=await readWikiPages(profile);
    additionalRows=pages.flatMap(p=>{
     if(!/^[a-z0-9][a-z0-9-]*$/.test(p.slug)||!/^[a-f0-9]{40}$/.test(p.revision)||
       p.url!==profile.wikiOrigin+'/wiki/'+p.slug||typeof p.content!=='string')throw Error('wiki_projection_mismatch');
     const path='pages/'+p.slug+'.md';
     return guidePassages({repo:'inseme-wiki',path,ref:'inseme-wiki:'+profile.id+':'+path+'@'+p.revision,
      title:p.title,lines:p.content.split(/\r?\n/),url:p.url,sourceKind:'wiki_current_projection',revision:p.revision});
    });
   }catch{additionalRows=[];additionalWarnings.push('wiki_public_projection_unavailable');}
  }
  let readLines;
  try{readLines=createPublishedManifestLineReader(profile,{root,env,reader});}
  catch{readLines=async()=>null;}
  const r=await retrieveManifestGuide(question,profile,{readLines,allowed:sourceAllowedByProfile,additionalRows,additionalWarnings});
  return {sources:r.sources.map((s,i)=>({id:'S'+(i+1),repo:s.repo,visibility:'public',url:s.url,
    text:r.context.find(c=>c.source_id===s.source_id)?.text??'',...(s.source_kind?{
      title:s.title+' — Wiki, révision '+s.revision.slice(0,12)+' (lien vers la page courante)',source_ref:s.source_id,source_kind:s.source_kind}: {})})).filter(s=>s.text),warnings:r.warnings};
 };
}
export function createGuideSynthesisSurface({retrieve,client,profile='fractavolta',service='fractavolta-guide',entryPoints}={}){
 if(typeof retrieve!=='function'||(client!==undefined&&typeof client!=='function'))throw TypeError('guide_synthesis_surface_unconfigured');
 return async ({question,locale='fr',payload={}}={})=>{
  let warnings=[];
  const fallback=extra=>{
   const result=documentaryFallback({question,locale,profile,service,entryPoints,...extra});
   result.body.warnings=[...new Set([...result.body.warnings,...warnings])];
   return result;
  };
  const error=(status,code,message,extra={})=>({status,body:{ok:false,service,mode:'cloudflare_resident',error:code,message,...extra}});
  if(client&&payload.cloudflare_disclosure_confirmed!==true)return error(400,'guide_disclosure_required',
    locale==='fr'?'Confirmez la transmission de cette question à Cloudflare.':'Confirm sending this question to Cloudflare.');
  let sources;
  try{
   const retrieved=await retrieve(question);
   sources=Array.isArray(retrieved)?retrieved:retrieved.sources;
   if(!Array.isArray(retrieved)&&Array.isArray(retrieved.warnings))warnings=retrieved.warnings;
  }catch{return fallback({reason:'guide_public_retrieval_unavailable'});}
  if(!sources.length)return fallback({reason:'guide_no_public_sources'});
  if(!client)return fallback({sources,excerpts:sources,reason:'guide_synthesis_unavailable'});
  let result;
  try{result=await client({question,sources:sources.map(({id,repo,visibility,url,text})=>({id,repo,visibility,url,text})),disclosureConfirmed:true});}catch{result={ok:false,code:'guide_resident_outcome_unknown'};}
  const evidence=result.receipt_ref?{inference:{provider:result.provider,model:result.model,usage:result.usage,receipt_ref:result.receipt_ref}}:{};
  if(!result.ok)return fallback({sources,excerpts:sources,reason:result.code,...evidence});
  return {status:200,body:{ok:true,service,mode:'cloudflare_resident',locale,synthesis_available:true,
    answer:result.answer,sources:result.sources.map(s=>{
     const source=sources.find(x=>x.id===s.id);
     return {source_id:s.id,url:s.url,title:source?.title||s.id,repo:source?.repo,
      ...(source?.source_kind?{source_kind:source.source_kind,source_ref:source.source_ref}:{github_url:s.url})};
    }),
    warnings:[...new Set(['citation_shape_pass_review_required',...warnings])],epistemic_status:result.epistemic_status,...evidence}};
 };
}

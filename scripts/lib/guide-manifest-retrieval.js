/** Local, bounded retrieval over the explicitly admitted reading units.
 * The public Librarian remains the source/visibility authority. No provider
 * call, global search, filesystem shortcut, or widening on an empty result.
 */
const stop=new Set('avec dans pour sont cette comme quel quelle quels quelles quand pourquoi comment commence est il elle ils elles les des une du de le la et en au aux par sur que qui son ses the what which when why how does from with this that'.split(' '));
const tokens=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const terms=s=>[...new Set(tokens(s).filter(t=>t.length>=2&&!stop.has(t)))].slice(0,32);
export function usesManifestRetrieval(profile){
 return profile?.retrievalStrategy==='manifest-local';
}
export async function retrieveManifestGuide(question,profile,{readLines,allowed,limit=8,budget=4000}={}){
 const started=performance.now();
 const paths=[...(profile?.sourceScope?.exactPaths||[])].sort();
 const warnings=[];const rows=[];
 const result=(sources=[],context=[],read=0)=>({
  strategy:'guide-manifest-local-v1',retrieval_backend:'local-public-librarian',
  queries:[question],sources,context,warnings:[...new Set(warnings)],attempts:[{query:question,ok:read>0,count:sources.length,mode:'keyword',retrieval:{mode:'keyword',semantic_attempted:false}}],
  manifest:{selected:paths.length,read},timings_ms:{total:Math.round(performance.now()-started)},
  s7:{ok:false,mode:'manifest_local'},orientation:{ok:false,skipped:'manifest_local'},
 });
 if(!usesManifestRetrieval(profile)||profile.sourceScope?.exactOnly!==true||
    profile.sourceScope.mode!=='manifest'||!paths.length||paths.length>40){
  warnings.push('manifest_scope_unavailable_or_exceeds_bound');return result();
 }
 let read=0;
 for(const path of paths){
  const remaining=6000-(performance.now()-started);
  if(remaining<=0){warnings.push('manifest_read_budget_exhausted');break}
  const repo='barons-Mariani',ref=repo+':'+path;
  if(!/^[a-zA-Z0-9_./-]+\.md$/.test(path)||path.split('/').some(x=>!x||x==='..'||x==='.')||!allowed({repo,path},profile)){
   warnings.push('manifest_source_rejected');continue;
  }
  let x;
  let timer;
  try{x=await Promise.race([readLines({ref,start:1,end:200}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('manifest_read_timeout')),Math.min(remaining,3000))})])}
  catch{warnings.push('manifest_source_unavailable');continue}
  finally{clearTimeout(timer)}
  if(x?.ok!==true||x.view!=='public'||x.ref!==ref||x.start_line!==1||
    !Number.isInteger(x.end_line)||x.end_line<1||x.end_line>200||typeof x.text!=='string'||
    x.text.length>48000||x.source_id!==ref+'#L1-L'+x.end_line){
   warnings.push('manifest_source_unavailable');continue;
  }
  const lines=x.text.split(/\r?\n/);
  if(lines.length!==x.end_line){warnings.push('manifest_line_range_mismatch');continue}
  read++;
  if(x.line_count>x.end_line)warnings.push('manifest_source_truncated_at_200_lines');
  let first=0;
  if(lines[0]==='---'){const end=lines.indexOf('---',1);if(end<0){warnings.push('manifest_frontmatter_unclosed');continue}first=end+1}
  const title=lines.slice(first).find(s=>/^#\s+/.test(s))?.replace(/^#\s+/,'')||path.split('/').at(-1);
  // Overlapping bounded passages retain exact line coordinates.
  for(let i=first;i<lines.length;i+=12){
   const end=Math.min(lines.length,i+24);
   const text=lines.slice(i,end).join('\n');
   if(!text.trim()||text.length>12000)continue;
   rows.push({repo,path,ref,title,start:i+1,end,text,words:new Set(tokens(text)),titleWords:new Set(tokens(title)),url:x.github_url});
  }
 }
 const q=terms(question);
 const df=new Map(q.map(t=>[t,rows.filter(r=>r.words.has(t)).length]));
 for(const r of rows){
  r.score=q.reduce((n,t)=>n+(r.words.has(t)?Math.log(1+(rows.length+1)/(1+(df.get(t)||0))):0)+(r.titleWords.has(t)?2:0),0);
 }
 rows.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.start-b.start);
 const sources=[],context=[],perPath=new Map();let used=0;
 const maxChars=Math.min(16000,Math.max(0,budget*4));
 for(const r of rows){
  if(sources.length>=Math.min(8,limit)||r.score<=0)break;
  if((perPath.get(r.path)||0)>=2||used+r.text.length>maxChars)continue;
  if(sources.some(s=>s.path===r.path&&s.start_line<=r.end&&s.end_line>=r.start))continue;
  const source_id=r.ref+'#L'+r.start+'-L'+r.end;
  const url=String(r.url||'').replace(/#L\d+-L\d+$/,'')+'#L'+r.start+'-L'+r.end;
  sources.push({source_id,repo:r.repo,path:r.path,title:r.title,start_line:r.start,end_line:r.end,github_url:url,url});
  context.push({source_id,text:r.text});used+=r.text.length;perPath.set(r.path,(perPath.get(r.path)||0)+1);
 }
 if(!sources.length)warnings.push('profile_no_admissible_matching_sources');
 return result(sources,context,read);
}

// Public Carnets catalogue: project Ubikia's admitted Git graph, never query
// Substack per request or expose editing plans. The guide is a separate trail.
import {createHash} from 'node:crypto';
const repo='ubikia',graphPath='publications/ledger/substack-navigation.json',
 ledgerPath='publications/ledger/publications.json',guidePath='research/trails/carnets.md';
const local=path=>'/'+repo+'/'+path;
const digest=/^[a-f0-9]{64}$/;
const idPattern=/^substack:[1-9][0-9]*$/;
const publicURL=/^https:\/\/jeanhugues\.substack\.com\/p\/[A-Za-z0-9_-]+$/;
const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const cleanText=(v,max=1000)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const sha=s=>createHash('sha256').update(s).digest('hex');
export function hasCarnetsCatalogue(reader){
 const inv=reader.referenceInventory(repo);
 return !!inv&&[graphPath,ledgerPath,guidePath].every(p=>{
  const e=inv.files.get(p);return e&&e.size<=inv.maxResource;
 });
}
function provenance(resource,path){
 return {repository:resource.origin,path,revision:resource.revision,blob:resource.blob,sha256:resource.sha256,
  canonical:'https://github.com/'+resource.origin+'/blob/'+resource.revision+'/'+path,
  raw:local(path)+'?format=raw'};
}
export function buildCarnetsCatalogue(reader,{article}={}){
 if(!hasCarnetsCatalogue(reader))return null;
 const source=reader.read(repo,graphPath);
 if(!source?.bytes||source.bytes.length>2_000_000)return null;
 const data=JSON.parse(source.bytes.toString('utf8'));
 if(data.schema!=='ubikia.substack-navigation-audit/v1'||data.archive_url!=='https://jeanhugues.substack.com/archive'||
    !validDate(data.updated_at)||!Array.isArray(data.posts)||!Array.isArray(data.relations)||
    data.posts.length>1000||data.relations.length>10000)throw Error('carnets_graph_invalid');
 const articles=new Map(),urls=new Set();
 for(const p of data.posts){
  if(!idPattern.test(p.id||'')||!publicURL.test(p.url||'')||!cleanText(p.title)||!validDate(p.published_at)||
     !validDate(p.observed_at)||!digest.test(p.body_sha256||'')||articles.has(p.id)||urls.has(p.url)||
     !Array.isArray(p.outgoing_urls))throw Error('carnets_article_invalid');
  urls.add(p.url);articles.set(p.id,{id:p.id,title:p.title,url:p.url,published_at:p.published_at,
   observed_at:p.observed_at,body_sha256:p.body_sha256,coverage:p.coverage==='observed_in_latest_scan'?'registered_observation':'not_observed_in_latest_scan',
   snapshot_url:'/carnets?'+new URLSearchParams({article:p.id,format:'json'}),outgoing:[],incoming:[]});
 }
 const relations=[],seen=new Set();
 for(const r of data.relations){
  if(r.status!=='observed_public')continue;
  const from=articles.get(r.from),to=articles.get(r.to),raw=data.posts.find(p=>p.id===r.from);
  if(!from||!to||from===to||r.id!==r.from+'->'+r.to||seen.has(r.id)||
     r.last_present?.source_body_sha256!==from.body_sha256||r.last_present.target_url!==to.url||
     !validDate(r.last_present.observed_at)||!raw.outgoing_urls.includes(to.url))throw Error('carnets_relation_invalid');
  seen.add(r.id);from.outgoing.push(to.id);to.incoming.push(from.id);
  relations.push({from:from.id,to:to.id,observed_at:r.last_present.observed_at,
   source_body_sha256:from.body_sha256,...(cleanText(r.proposal?.theme)?{theme:r.proposal.theme}:{}),
   ...(cleanText(r.proposal?.reason)?{editorial_reason:r.proposal.reason}:{})});
 }
 const posts=[...articles.values()].sort((a,b)=>a.published_at.localeCompare(b.published_at)||a.id.localeCompare(b.id));
 const model={schema:'cogentia.carnets-catalogue/v1',title:'Les Carnets du baron Mariani',
  description:'Articles publics conservés, chemins de lecture et liens interarticles observés. Les dates attestent les observations enregistrées, non un contrôle en temps réel.',
  archive_url:data.archive_url,updated_at:data.updated_at,coverage:'loaded_archive_links_only_not_certified_exhaustive',
  guide:{url:local(guidePath),markdown:local(guidePath)+'?format=markdown'},
  provenance:provenance(source,graphPath),articles:posts,relations,
  isolated:posts.filter(p=>!p.outgoing.length&&!p.incoming.length).map(p=>p.id)};
 if(article!==undefined){
  if(!idPattern.test(article)||!articles.has(article))return null;
  const post=articles.get(article),ledger=reader.read(repo,ledgerPath);
  if(!ledger?.bytes||ledger.revision!==source.revision||ledger.bytes.length>4_000_000)throw Error('carnets_snapshot_unavailable');
  const records=JSON.parse(ledger.bytes.toString('utf8')).entries;
  if(!Array.isArray(records))throw Error('carnets_ledger_invalid');
  const matches=records.filter(e=>e.id===article&&e.platform==='substack'&&e.status==='published'&&e.visibility==='public');
  if(matches.length!==1)throw Error('carnets_snapshot_identity');
  const e=matches[0],last=e.revisions?.at(-1)??e;
  if(e.url!==post.url||e.title!==post.title||e.published_at!==post.published_at||
     last.evidence?.remote_verification!=='confirmed'||last.evidence.body_html_sha256!==post.body_sha256||
     typeof last.published_html!=='string'||sha(last.published_html)!==post.body_sha256)throw Error('carnets_snapshot_conflict');
  return {...model,articles:undefined,relations:relations.filter(r=>r.from===article||r.to===article),article:post,
   snapshot:{body_html:last.published_html,body_sha256:post.body_sha256,evidence_type:last.evidence.type,
    observed_at:last.evidence.observed_at??last.recorded_at??e.recorded_at,provenance:provenance(ledger,ledgerPath)}};
 }
 return model;
}

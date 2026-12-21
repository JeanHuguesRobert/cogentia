// Read-only weekly synthesis over the observer's bounded public aggregate.
// No provider calls, raw traffic, inferred zero days or individual identities.
import fs from 'node:fs';
import os from 'node:os';
import {dirname,join} from 'node:path';
import {readDiscoveryReport,DISCOVERY_FIELDS,DISCOVERY_SCHEMA} from './corpus-discovery-observer.js';

const DAY=86400000;
const day=t=>new Date(t).toISOString().slice(0,10);
const knownRoutes=['/','/health','/robots.txt','/sitemap.xml','/concepts','/livres-vivants','/search?q=Potentics','/contribuer'];
export function previousCompleteUtcWeek(now){
  const n=new Date(now);
  if(!Number.isFinite(+n))throw Error('invalid_week_time');
  n.setUTCHours(0,0,0,0);
  n.setUTCDate(n.getUTCDate()-((n.getUTCDay()+6)%7));
  const end=+n,start=end-7*DAY;
  return {start:day(start),end_exclusive:day(end),days:Array.from({length:7},(_,i)=>day(start+i*DAY))};
}
function readWebSnapshot(file,now,portal){
  if(!file||!portal)return {status:'unknown',reason:'not_configured'};
  try{
    const stat=fs.statSync(file);
    if(!stat.isFile()||stat.size>1024*1024)return {status:'unknown',reason:'invalid_report'};
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    const at=Date.parse(data.observed_at);
    if(!Number.isFinite(at)||at>now||!Array.isArray(data.checks))return {status:'unknown',reason:'invalid_report'};
    const urls=knownRoutes.map(p=>portal+p);
    const checks=urls.flatMap((url,i)=>{
      const matches=data.checks.filter(r=>r?.url===url);
      if(matches.length!==1||typeof matches[0].ok!=='boolean')return [];
      return [{route:knownRoutes[i],ok:matches[0].ok}];
    });
    return {status:!checks.length?'unknown':now-at>2*DAY?'stale':'observed',observed_at:new Date(at).toISOString(),checks};
  }catch{return {status:'unknown',reason:'unavailable'};}
}
function safePortal(value){
  try{const u=new URL(value);return u.protocol==='https:'&&u.pathname==='/'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash?u.origin:null;}catch{return null;}
}
export function collectWeeklyDiscovery({now=Date.now(),file,webFile,portal,node,registryRevision}={}){
  const at=+new Date(now),window=previousCompleteUtcWeek(at);
  const source_node=node==='fracta2'?'fracta2':'unspecified';
  const base={schema:'cogentia.corpus-discovery-weekly/v1',generated_at:new Date(at).toISOString(),window,
    source_node,source_schema:DISCOVERY_SCHEMA,registry_checkout_revision:/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(registryRevision||'')?registryRevision:'unknown',observed_days:[],missing_days:window.days,
    coverage:'unknown',totals:null,comparison:null,web:readWebSnapshot(webFile,at,safePortal(portal))};
  if(!file)return {...base,reason:'source_not_configured'};
  let report;
  try{report=readDiscoveryReport(file,{now:at,strict:true});}
  catch(e){return {...base,reason:e.code==='ENOENT'?'source_missing':'source_invalid_or_unreadable'};}
  const updated=Date.parse(report.updated_at);
  if(!Number.isFinite(updated)||updated>at)return {...base,reason:'source_timestamp_invalid'};
  const observed=window.days.filter(d=>Object.hasOwn(report.days,d)),missing=window.days.filter(d=>!observed.includes(d));
  // v1 records days with requests, not uptime/coverage. Even seven populated
  // dates do not prove that the entire week was monitored.
  const source_updated_at=new Date(updated).toISOString();
  if(!observed.length)return {...base,source_updated_at,reason:'no_observed_days_in_window'};
  const totals={requests:0,...Object.fromEntries(Object.entries(DISCOVERY_FIELDS).map(([field,keys])=>[field,Object.fromEntries(keys.map(k=>[k,0]))]))};
  for(const d of observed){
    const row=report.days[d];
    if(updated<Date.parse(d+'T00:00:00Z'))return {...base,reason:'source_timestamp_invalid'};
    totals.requests+=row.requests;
    for(const [field,keys] of Object.entries(DISCOVERY_FIELDS))for(const k of keys)totals[field][k]+=row[field][k];
  }
  if(!Number.isSafeInteger(totals.requests))return {...base,reason:'aggregate_overflow'};
  const stale=updated<Date.parse(window.end_exclusive+'T00:00:00Z');
  return {...base,source_updated_at,observed_days:observed,missing_days:missing,totals,
    coverage:missing.length||stale?'partial':'daily_presence_only',
    reason:stale?'source_not_updated_after_window':missing.length?'missing_days':'continuous_coverage_unverified'};
}
export function localWeeklyDiscovery({now,portal,file,webFile,registryRevision}={}){
  // Default only on the established public node; other nodes must explicitly
  // configure the source rather than borrowing a private host's name.
  const local=os.hostname().split('.')[0]==='fracta2';
  const state=file??process.env.CORPUS_DISCOVERY_STATE??(local?join(dirname(process.env.CORPUS_PUBLIC_ORIGINS_FILE||'/var/lib/cogentia/state/public-corpus/origins.json'),'discovery-counts.json'):undefined);
  return collectWeeklyDiscovery({now,portal,file:state,webFile:webFile??(local?'/var/lib/cogentia/state/public-web/latest.json':undefined),node:local?'fracta2':undefined,registryRevision});
}
export function renderWeeklyDiscovery(report){
  const w=report.window;
  const lines=['## Corpus discoverability — previous complete UTC week','',
    '- Interval: '+w.start+' through '+w.days.at(-1)+' inclusive (end exclusive '+w.end_exclusive+').',
    '- Source: '+report.source_schema+'; node: '+report.source_node+'; generated: '+report.generated_at+'.',
    '- Aggregate updated: '+(report.source_updated_at||'unknown')+'.',
    '- Registry checkout revision: '+report.registry_checkout_revision+' (not a worktree cleanliness attestation).',
    '- Observed days: '+report.observed_days.length+'/7; missing days: '+(report.missing_days.join(', ')||'none recorded')+'.',
    '- Coverage: '+report.coverage+' ('+report.reason+'). Missing days are unknown, not zero.'];
  if(report.totals){
    lines.push('- Completed requests on observed days: '+report.totals.requests+'.');
    for(const [field,values] of Object.entries(report.totals)){
      if(field==='requests')continue;
      lines.push('- '+field+': '+Object.entries(values).map(([k,v])=>k+'='+v).join(', ')+'.');
    }
  }else lines.push('- Completed requests: unknown (no usable evidence for this interval).');
  lines.push('- No week-on-week comparison: continuous comparable coverage is not established by this observer schema.',
    '- Counts are requests, not unique visitors; claimed crawler families are not authenticated; synthetic probes are separately labelled when identifiable.',
    '', '### External evidence (latest available snapshot, not weekly traffic)',
    '- Scheduled public HTTP report: '+report.web.status+(report.web.observed_at?' at '+report.web.observed_at:'')+'.');
  if(report.web.checks?.length)lines.push(...report.web.checks.map(x=>'- '+x.route+': '+(x.ok?'pass':'fail')+'.'));
  lines.push('- Publication convergence, search-engine indexing, independent comprehension and cooperation: not verified by this pipeline.',
    '- Review gaps and observed failures before choosing corrections; no automatic judgment or outreach.','');
  return lines.join('\n');
}

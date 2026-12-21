// Aggregate request evidence only. No raw identifiers, paths, query terms,
// cookies, IPs or individual request records are retained.
import fs from 'node:fs';
import {dirname} from 'node:path';

export const DISCOVERY_SCHEMA='cogentia.corpus-discovery/v1';
const SCHEMA=DISCOVERY_SCHEMA;
export const DISCOVERY_FIELDS=Object.freeze({
  methods:['GET','HEAD','other'],
  responses:['success','not_modified','redirect','client_error','server_error','other'],
  representations:['html','markdown','json','raw','llm','xml','text','binary','other'],
  routes:['home','concepts','books','contribution','search','llms','llms_full','robots','sitemap','corpus_resource','other'],
  agents:['claimed_googlebot','claimed_bingbot','claimed_oai_searchbot','claimed_chatgpt_user','claimed_gptbot','claimed_other_crawler','synthetic_probe','unclassified'],
  referrals:['none','same_origin','github','search_engine','other']
});
const fields=DISCOVERY_FIELDS;
const utcDay=now=>new Date(now).toISOString().slice(0,10);
const blank=()=>({requests:0,...Object.fromEntries(Object.entries(fields).map(([field,keys])=>[field,Object.fromEntries(keys.map(k=>[k,0]))]))});
const safeCount=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const routes={'/':'home','/concepts':'concepts','/livres-vivants':'books','/contribuer':'contribution','/search':'search','/llms.txt':'llms','/llms-full.txt':'llms_full','/robots.txt':'robots','/sitemap.xml':'sitemap'};
function agent(value){
  const ua=String(value||'').slice(0,1024).toLowerCase();
  if(/corpus-realitytest-bot|corpus-discovery-test|operium-public-web/.test(ua))return 'synthetic_probe';
  for(const [term,key] of [['oai-searchbot','claimed_oai_searchbot'],['chatgpt-user','claimed_chatgpt_user'],['gptbot','claimed_gptbot'],['googlebot','claimed_googlebot'],['bingbot','claimed_bingbot']])if(ua.includes(term))return key;
  return /bot|crawler|spider/.test(ua)?'claimed_other_crawler':'unclassified';
}
function referral(value,base){
  if(!value)return 'none';
  try {
    const u=new URL(String(value).slice(0,2048));
    if(base&&u.origin===base)return 'same_origin';
    if(u.hostname==='github.com')return 'github';
    if(['www.google.com','www.google.fr','www.bing.com','www.google.co.uk','search.yahoo.com','duckduckgo.com'].includes(u.hostname))return 'search_engine';
  }catch{}
  return 'other';
}
function cleanDays(data,now,retentionDays,strict=false){
  const days={};
  if(data?.schema!==SCHEMA||!data.days||typeof data.days!=='object')throw Error('invalid_discovery_state');
  const start=utcDay(now-(retentionDays-1)*86400000),end=utcDay(now);
  for(const [day,value] of Object.entries(data.days)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<start||day>end||!value||typeof value!=='object')continue;
    if(strict){
      if(!Number.isSafeInteger(value.requests)||value.requests<0)throw Error('invalid_discovery_counts');
      for(const [field,keys] of Object.entries(fields)){
        const counts=keys.map(key=>value[field]?.[key]);
        if(counts.some(x=>!Number.isSafeInteger(x)||x<0)||counts.reduce((a,b)=>a+b,0)!==value.requests)throw Error('invalid_discovery_counts');
      }
    }
    const record=blank();record.requests=safeCount(value.requests);
    for(const [field,keys] of Object.entries(fields))for(const key of keys)record[field][key]=safeCount(value[field]?.[key]);
    days[day]=record;
  }
  return days;
}
export function readDiscoveryReport(file,{now=Date.now(),retentionDays=30,strict=false}={}){
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>1024*1024)throw Error('invalid_discovery_state');
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  return {schema:SCHEMA,updated_at:typeof data.updated_at==='string'&&/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(data.updated_at)?data.updated_at:null,retention_days:retentionDays,days:cleanDays(data,now,retentionDays,strict)};
}
export function createDiscoveryObserver({file,base,clock=Date.now,retentionDays=30,onError=()=>{}}){
  if(!Number.isInteger(retentionDays)||retentionDays<1||retentionDays>90)throw Error('invalid_retention');
  if(!fs.statSync(dirname(file)).isDirectory())throw Error('discovery_state_directory_missing');
  let days={};
  try{days=readDiscoveryReport(file,{now:clock(),retentionDays}).days;}catch(e){if(e.code!=='ENOENT')throw e;}
  let dirty=false,activeDay=null;
  function observe(req,res){
    res.once('finish',()=>{
      try{
        const u=new URL(req.url,'http://localhost'),path=u.pathname;
        if(path==='/health')return;
        const now=clock(),day=utcDay(now);
        if(day!==activeDay){days=cleanDays({schema:SCHEMA,days},now,retentionDays);activeDay=day;}
        const d=days[day]||(days[day]=blank());
        const explicit=u.searchParams.get('format');
        const content=String(res.getHeader('content-type')||'').split(';')[0];
        const representation=explicit?(fields.representations.includes(explicit)?explicit:'other'):
          (path==='/llms.txt'||path==='/llms-full.txt'||/\/llms(?:-full)?\.txt$/.test(path)?'llm':
           content==='text/html'?'html':content==='application/json'?'json':content==='text/markdown'?'markdown':
           content==='application/xml'?'xml':content.startsWith('text/')?'text':
           content.startsWith('image/')||content==='application/octet-stream'?'binary':'other');
        const route=Object.hasOwn(routes,path)?routes[path]:res.statusCode===200||res.statusCode===304?'corpus_resource':'other';
        const response=res.statusCode===304?'not_modified':res.statusCode>=200&&res.statusCode<300?'success':res.statusCode>=300&&res.statusCode<400?'redirect':res.statusCode>=400&&res.statusCode<500?'client_error':res.statusCode>=500?'server_error':'other';
        const dims={methods:fields.methods.includes(req.method)?req.method:'other',responses:response,representations:representation,routes:route,agents:agent(req.headers['user-agent']),referrals:referral(req.headers.referer,base)};
        d.requests=Math.min(Number.MAX_SAFE_INTEGER,d.requests+1);
        for(const [field,key] of Object.entries(dims))d[field][key]=Math.min(Number.MAX_SAFE_INTEGER,d[field][key]+1);
        dirty=true;
      }catch{onError();}
    });
  }
  function flush(){
    if(!dirty)return;
    const now=clock();days=cleanDays({schema:SCHEMA,days},now,retentionDays);
    const tmp=file+'.'+process.pid+'.tmp';
    try{
      fs.writeFileSync(tmp,JSON.stringify({schema:SCHEMA,updated_at:new Date(now).toISOString(),retention_days:retentionDays,days},null,2)+'\n',{mode:0o600,flag:'wx'});
      fs.renameSync(tmp,file);dirty=false;
    }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  }
  return {observe,flush};
}

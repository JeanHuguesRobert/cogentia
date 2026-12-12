/** Experimental local, in-memory projection. No transport, I/O or inference.
 * Deliberately conservative French parser; not a natural-language oracle.
 * Source references are local message IDs; never publish them.
 */
const normalize = s => String(s || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ').trim();
const civilFormatter = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function civil(instant) {
  const d = new Date(instant);
  if (!Number.isFinite(d.getTime())) return null;
  const p = Object.fromEntries(civilFormatter.formatToParts(d).map(x=>[x.type,x.value]));
  return {date:p.year+'-'+p.month+'-'+p.day,minute:Number(p.hour)*60+Number(p.minute)};
}
function dayPlus(date,n) {const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function validDate(s) {const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
function minute(h,m) {const a=Number(h),b=Number(m||0);return a<24&&b<60?a*60+b:null;}
export function extractCarpool(text, observedAt, places=['Corte','Bastia','Ajaccio','Calvi','Île-Rousse']) {
  const t=normalize(text), at=civil(observedAt);
  if (!at) return {kind:'review',reason:'invalid_date'};
  if (/\b(?:annule|annulee|annulation|finalement|report[ea]?)\b/.test(t)) return {kind:'change',reason:'requires_author_confirmation'};
  const offer=/\b(?:je propose|j'ai \d+ places?|je pars|je peux emmener)\b/.test(t);
  const request=/\b(?:je cherche|je recherche|besoin d'un trajet|quelqu'un (?:va|part))\b/.test(t);
  if (!offer&&!request) return {kind:'irrelevant'};
  if (offer===request || /\b(?:pas de place|ne pars pas|ne cherche plus|complet|si jamais|peut-etre|vers \d{1,2}h|environ|ou bien)\b/.test(t)) return {kind:'review',reason:'uncertain_intent'};
  const known=places.map(normalize).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).sort((a,b)=>b.length-a.length).join('|');
  const routes=[...t.matchAll(new RegExp('(?:^|\\b(?:de|depuis)\\s+|\\s)('+known+')\\s*(?:→|->|vers|a)\\s*('+known+')(?=\\b|\\s|$)','g'))];
  if(routes.length!==1||routes[0][1]===routes[0][2]) return {kind:'review',reason:'route_ambiguous'};
  const dates=[...t.matchAll(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|demain|aujourd'hui)\b/g)];
  if(dates.length!==1) return {kind:'review',reason:'date_ambiguous'};
  let date=dates[0][1];
  if(date==='demain') date=dayPlus(at.date,1);
  else if(date==="aujourd'hui") date=at.date;
  else if(date.includes('/')) {const [d,m,y]=date.split('/');date=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');}
  if(!validDate(date)||date<at.date||date>dayPlus(at.date,7)) return {kind:'review',reason:'date_out_of_range'};
  const range=t.match(/\bentre\s+(\d{1,2})h(\d{2})?\s+et\s+(\d{1,2})h(\d{2})?\b/);
  const times=[...t.matchAll(/\b(\d{1,2})h(\d{2})?\b/g)];
  if((range&&times.length!==2)||(!range&&times.length!==1)) return {kind:'review',reason:'time_ambiguous'};
  const start=minute(times[0][1],times[0][2]),end=range?minute(times[1][1],times[1][2]):start;
  if(start===null||end===null||end<start) return {kind:'review',reason:'invalid_time'};
  const seats=t.match(/\b(\d+) places?\b/);
  if(seats&&(!Number(seats[1])||Number(seats[1])>8)) return {kind:'review',reason:'invalid_capacity'};
  return {kind:offer?'offer':'request',from:routes[0][1],to:routes[0][2],date,start,end,seats:seats?Number(seats[1]):offer?null:1};
}
export function createCarpoolShadow({now=Date.now,maxRecords=256,places}={}) {
  const rows=new Map(),seen=new Map();
  let coverageLost=false;
  const stats={offers:0,requests:0,review:0,irrelevant:0,changes:0,duplicates:0,expired:0};
  function prune() {
    const at=civil(now());if(!at)throw Error('invalid clock');
    for(const [k,r] of rows) if(r.date<at.date||(r.date===at.date&&r.end<at.minute)){rows.delete(k);stats.expired++;}
    for(const [k,ts] of seen) if(now()-ts>8*86400000) seen.delete(k);
    return at;
  }
  function observe(n) {
    const at=prune();
    if(!n?.group_id||!n.author_jid||!n.platform_message_id||!n.observed_at) return 'unidentified';
    const key=JSON.stringify([n.group_id,n.platform_message_id]);
    if(seen.has(key)){stats.duplicates++;return 'duplicate';}
    if(seen.size>=maxRecords*4||rows.size>=maxRecords){coverageLost=true;return 'capacity_limit';}
    seen.set(key,now());
    const r=extractCarpool(n.text,n.observed_at,places);
    if(r.kind==='change'){
      stats.changes++;
      // A cancellation/correction without a reliable specific reference is
      // not a proven cancellation. Suppress this author's candidates pending review.
      for(const row of rows.values())if(row.group===n.group_id&&row.author===n.author_jid)row.review=true;
      return 'change_review';
    }
    if(r.kind==='review'||r.kind==='irrelevant'){stats[r.kind]++;return r.kind;}
    if(r.date<at.date||(r.date===at.date&&r.end<at.minute)){stats.expired++;return 'expired';}
    stats[r.kind==='offer'?'offers':'requests']++;
    rows.set(key,{...r,group:n.group_id,author:n.author_jid,ref:n.platform_message_id,review:false});
    return r.kind;
  }
  function snapshot(){
    prune();const active=[...rows.values()].filter(r=>!r.review);
    const candidates=[];
    for(const o of active.filter(r=>r.kind==='offer'))for(const q of active.filter(r=>r.kind==='request')){
      if(o.group!==q.group||o.author===q.author||o.from!==q.from||o.to!==q.to||o.date!==q.date||Math.max(o.start,q.start)>Math.min(o.end,q.end)||o.seats===null||o.seats<q.seats)continue;
      candidates.push({offer_ref:o.ref,request_ref:q.ref,kind:'candidate_only'});
    }
    return {stats:{...stats},active:active.length,review_pending:[...rows.values()].filter(r=>r.review).length,coverage_complete:!coverageLost,candidates:coverageLost?[]:candidates};
  }
  return {observe,snapshot};
}

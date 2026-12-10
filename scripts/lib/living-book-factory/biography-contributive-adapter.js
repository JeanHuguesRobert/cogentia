/** Read-only adapter for explicitly associated public copy records.
 * No campaign discovery by name, private messages, registrations or writes.
 * A public declaration is not a John registration, a physical act or acceptance.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const SERVICE='https://services.acorsica.org/3code';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const BOOK=/^[a-z0-9][a-z0-9-]*$/;
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const date=s=>{
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,19)!==s.slice(0,19))throw Error('Invalid public event timestamp');
  return s.slice(0,10);
};
export function validateBindings(bookId,binding){
  if(!BOOK.test(bookId)||!keys(binding,['schema','book_id','copies'])||
     binding.schema!=='living-book.contributive-bindings/v1'||binding.book_id!==bookId||!Array.isArray(binding.copies)||binding.copies.length>1000)
    throw Error('Invalid contributive binding');
  const seen=new Set();
  for(const copy of binding.copies){
    if(!keys(copy,['copy_id','campaign_id','mission_id'])||!UUID.test(copy.copy_id||'')||
       !UUID.test(copy.campaign_id||'')||!(copy.mission_id===null||UUID.test(copy.mission_id||''))||seen.has(copy.copy_id))
      throw Error('Invalid or duplicate explicit copy binding');
    seen.add(copy.copy_id);
  }
  return binding;
}
export function normalizePublicCopy(binding,response) {
  const {copy,contributions}=response||{};
  if(!copy||copy.id!==binding.copy_id||copy.campaign_id!==binding.campaign_id||
     copy.mission_id!==binding.mission_id||copy.status!=='declared'||!Array.isArray(contributions)||contributions.length>100)
    throw Error('Public copy identity or scope differs from binding');
  const created=date(copy.created_at);
  const ref=SERVICE+'/e/'+copy.id;
  const events=[{id:'cs-copy-'+copy.id,kind:'copy.declared',date:created,
    summary:'Déclaration numérique d’un exemplaire dans le service contributif ; aucune preuve de matérialisation ou d’enregistrement par John.',
    source_url:ref,copy_ref:copy.id,mission_ref:copy.mission_id}];
  const seen=new Set();
  for(const c of contributions){
    if(!UUID.test(c?.id||'')||seen.has(c.id))throw Error('Invalid or duplicate public contribution identity');
    seen.add(c.id);
    // GET /api/copies/:id returns only currently accepted public contributions.
    // created_at is receipt time, not the time of review; do not invent the latter.
    events.push({id:'cs-contribution-'+c.id,kind:'contribution.received',date:date(c.created_at),
      summary:'Contribution reçue, actuellement publiée après examen par le service contributif ; intégration au Livre non établie.',
      source_url:ref,copy_ref:copy.id,mission_ref:copy.mission_id});
  }
  return events;
}
export async function collectContributiveBiography(bookId,binding,{fetcher=globalThis.fetch,now=()=>new Date().toISOString()}={}){
  validateBindings(bookId,binding);
  const events=[],ids=new Set();
  for(const copy of binding.copies){
    const url=SERVICE+'/api/copies/'+copy.copy_id;
    const r=await fetcher(url,{method:'GET',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
    if(!r.ok||r.url!==url)throw Error('Public source unavailable or redirected: '+copy.copy_id);
    const raw=await r.text();
    if(Buffer.byteLength(raw)>1048576)throw Error('Public source response too large');
    for(const event of normalizePublicCopy(copy,JSON.parse(raw))){
      if(ids.has(event.id))throw Error('Duplicate public event identity across copies');
      ids.add(event.id);events.push(event);
    }
  }
  const collected_at=now();date(collected_at);
  return {schema:'living-book.contributive-observation/v1',book_id:bookId,service:SERVICE,collected_at,
    coverage:'explicit-copies-currently-public',bindings_sha256:crypto.createHash('sha256').update(JSON.stringify(binding)).digest('hex'),
    events:events.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))};
}
export function validateObservation(bookId,binding,snapshot){
  validateBindings(bookId,binding);
  if(!keys(snapshot,['schema','book_id','service','collected_at','coverage','bindings_sha256','events'])||
     snapshot.schema!=='living-book.contributive-observation/v1'||snapshot.book_id!==bookId||snapshot.service!==SERVICE||
     snapshot.coverage!=='explicit-copies-currently-public'||snapshot.bindings_sha256!==crypto.createHash('sha256').update(JSON.stringify(binding)).digest('hex')||
     !Array.isArray(snapshot.events))throw Error('Invalid contributive observation');
  date(snapshot.collected_at);
  const byCopy=new Map(binding.copies.map(c=>[c.copy_id,c])),seen=new Set(),declared=new Set();
  for(const e of snapshot.events){
    const copy=byCopy.get(e.copy_ref);
    if(!keys(e,['id','kind','date','summary','source_url','copy_ref','mission_ref'])||!copy||
       e.mission_ref!==copy.mission_id||e.source_url!==SERVICE+'/e/'+copy.copy_id||seen.has(e.id)||
       !['copy.declared','contribution.received'].includes(e.kind)||typeof e.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||
       date(e.date+'T00:00:00Z')!==e.date||e.date>snapshot.collected_at.slice(0,10))throw Error('Invalid public observation event');
    if(e.kind==='copy.declared'){
      if(e.id!=='cs-copy-'+copy.copy_id||e.summary!=='Déclaration numérique d’un exemplaire dans le service contributif ; aucune preuve de matérialisation ou d’enregistrement par John.')throw Error('Invalid copy declaration');
      declared.add(copy.copy_id);
    }else if(!e.id.startsWith('cs-contribution-')||!UUID.test(e.id.slice(16))||
      e.summary!=='Contribution reçue, actuellement publiée après examen par le service contributif ; intégration au Livre non établie.')throw Error('Invalid contribution observation');
    seen.add(e.id);
  }
  if(declared.size!==byCopy.size)throw Error('Incomplete bound copy observation');
  return snapshot;
}
export function readPublicObservation(project,bookId){
  const files=['contributive-bindings.json','contributive-observation.json'].map(n=>path.join(project,'projections',n));
  const present=files.map(p=>fs.existsSync(p));
  if(!present[0]&&!present[1])return null;
  if(!present[0]||!present[1])throw Error('Contributive bindings and observation must be paired');
  for(const f of files)if(!fs.realpathSync(f).startsWith(fs.realpathSync(project)+path.sep))throw Error('Contributive input outside project');
  return validateObservation(bookId,...files.map(p=>JSON.parse(fs.readFileSync(p,'utf8'))));
}

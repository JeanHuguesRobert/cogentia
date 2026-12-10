/** Public projection of reviewed references, not an event store or registrar. */
import fs from 'node:fs';
import path from 'node:path';
import {readPublicObservation} from './biography-contributive-adapter.js';

const LABELS=Object.freeze({
  'editorial.source-published':'Source éditoriale publiée',
  'model.prepared':'Modèle de tract fabriqué',
  'contribution.received':'Contribution reçue',
  'contribution.accepted':'Contribution acceptée',
  'correction.integrated':'Correction intégrée',
  'copy.declared':'Exemplaire déclaré dans le service contributif',
  'copy.registered':'Exemplaire enregistré',
  'copy.vivified':'Vivification attestée',
  'copy.transmission-declared':'Transmission déclarée',
  'mission.proposed':'Mission proposée'
});
const GROUPS=[
 ['contributions','Contributions reçues',['contribution.received']],
 ['corrections','Corrections intégrées',['correction.integrated']],
 ['declarations','Exemplaires déclarés',['copy.declared']],
 ['copies','Exemplaires enregistrés',['copy.registered']],
 ['transmissions','Transmissions déclarées',['copy.transmission-declared']],
 ['missions','Missions proposées',['mission.proposed']]
];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const validDate=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
// Only immutable Git commits and exact public CI runs / issue comments are
// supported in this initial reviewed reference adapter. No private payloads.
const evidence=/^https:\/\/github\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\/(?:commit\/[a-f0-9]{40}|actions\/runs\/[1-9][0-9]*|issues\/[1-9][0-9]*#issuecomment-[1-9][0-9]*)$/;
export function publicBiography(bookId, input) {
  if(input===undefined)input={schema:'living-book.biography-references/v1',book_id:bookId,events:[]};
  if(input.schema!=='living-book.biography-references/v1'||input.book_id!==bookId||!Array.isArray(input.events)||
      Object.keys(input).some(k=>!['schema','book_id','events'].includes(k)))throw Error('Invalid public biography reference set');
  const ids=new Set(), sources=new Set();
  const events=input.events.map(event=>{
    if(!event||Object.keys(event).some(k=>!['id','kind','date','summary','source_url'].includes(k))||
       !/^[a-z0-9][a-z0-9.-]{0,99}$/.test(event.id||'')||ids.has(event.id)||
       !Object.hasOwn(LABELS,event.kind)||!validDate(event.date)||
       typeof event.summary!=='string'||!event.summary.trim()||event.summary.length>320||
       !evidence.test(event.source_url||''))throw Error('Invalid or duplicate public biography reference');
    const key=event.kind+' '+event.source_url;
    if(sources.has(key))throw Error('Duplicate public biography evidence');
    ids.add(event.id);sources.add(key);
    return {...event,label:LABELS[event.kind],evidence_kind:'reviewed-public-reference'};
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  return {schema:'living-book.biography/v1',book_id:bookId,coverage:'partial-reviewed-references',
    events,indicators:GROUPS.map(([id,label,kinds])=>({id,label,documented_events:events.filter(e=>kinds.includes(e.kind)).length,total:null})),
    sources:{editorial:'reviewed-references',contributive_service:'not-connected',john_registrar:'not-connected'}};
}
export function loadBookBiography(project,bookId){
  const file=path.join(project,'projections','biography-references.json');
  let biography;
  if(!fs.existsSync(file))biography=publicBiography(bookId);
  else {
    if(!fs.realpathSync(file).startsWith(fs.realpathSync(project)+path.sep))throw Error('Biography reference file outside project');
    biography=publicBiography(bookId,JSON.parse(fs.readFileSync(file,'utf8')));
  }
  const observation=readPublicObservation(project,bookId);
  if(!observation)return biography;
  const ids=new Set(biography.events.map(e=>e.id));
  for(const e of observation.events){
    if(ids.has(e.id))throw Error('Duplicate editorial and service event identity');
    ids.add(e.id);
    biography.events.push({...e,label:LABELS[e.kind],evidence_kind:'observed-public-service'});
  }
  biography.events.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  biography.indicators=GROUPS.map(([id,label,kinds])=>({id,label,documented_events:biography.events.filter(e=>kinds.includes(e.kind)).length,total:null}));
  biography.sources.contributive_service='public-observation';
  biography.contributive_observed_at=observation.collected_at;
  return biography;
}
export function biographyHtml(tract, biography){
  const m=tract.model;
  const rows=biography.indicators.map(i=>'<tr><th scope="row">'+esc(i.label)+'</th><td>'+i.documented_events+'</td><td>Non établi</td></tr>').join('');
  const events=biography.events.slice().reverse().map(e=>'<article><p><time datetime="'+esc(e.date)+'">'+esc(e.date)+'</time> — <strong>'+esc(e.label)+'</strong></p><p>'+esc(e.summary)+'</p><p><a href="'+esc(e.source_url)+'">Source publique du jalon</a></p></article>').join('');
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Biographie contributive — '+esc(m.title)+'</title><link rel="canonical" href="'+esc(m.canonical_url)+'tract/biographie.html"><style>body{font:17px/1.6 system-ui,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;color:#222}a{color:#174c85}table{border-collapse:collapse;width:100%}td,th{padding:.5rem;text-align:left;border-bottom:1px solid #ccc}article{border-bottom:1px solid #ccc;padding:.5rem 0}</style></head><body><header><a href="index.html">Faire vivre ce Livre</a></header><main><h1>Biographie contributive</h1><p>'+esc(m.title)+'</p><h2>Mission de base</h2><p>'+esc(m.mission.text)+'</p><p><a href="'+esc(m.contribution_url)+'">Contribuer au Livre</a></p><h2>Indicateurs</h2><p>Les nombres portent uniquement sur les références publiques recensées ci-dessous. Les totaux réels ne sont pas établis. Le registre John n’est pas encore raccordé. '+(biography.contributive_observed_at?'Le service contributif est observé au '+esc(biography.contributive_observed_at)+' ; seules les copies explicitement associées et les contributions actuellement publiques sont couvertes.':'Aucune observation du service contributif n’est encore raccordée.')+'</p><table><thead><tr><th>Activité</th><th>Jalons recensés</th><th>Total réel</th></tr></thead><tbody>'+rows+'</tbody></table><h2>Chronologie des jalons publics</h2>'+(events||'<p>Aucun jalon référencé dans cette projection pour le moment. Cela ne signifie pas que le Livre n’a reçu aucune contribution.</p>')+'<p><a href="biographie.json">Données de la projection (JSON)</a></p></main></body></html>';
}

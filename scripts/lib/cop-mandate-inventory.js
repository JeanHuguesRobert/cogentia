/** Read-only projections of the canonical COP mandate journal. */
import {openExistingJohnCopStore} from './john-cop-existing-store.js';
import {resolveMandate,isMandateActive} from '../../../inseme/packages/cop-core/src/governed-act.js';

export const DEFAULT_MANDATE_STORE='/var/lib/cogentia/cop/john-root-v1.sqlite';
export const MANDATE_LIST_ENTITIES=['principals','mandataries','mandates'];

export function projectMandateInventory(store,now=new Date()){
 const ids=new Set();
 for(const event of store.replay()){
  const p=event.payload;
  if(p?.kind==='MandateDeclaration'||p?.artifactType==='identity/mandate'||p?.kind==='MandateGranted'||event.event_type==='MandateGranted'){
   const id=p?.mandate_id||p?.mandate_ref||event.mandate_ref;
   if(typeof id==='string'&&id)ids.add(id.split('@')[0]);
  }
 }
 const mandates=[...ids].sort().map(mandate_ref=>{
  const m=resolveMandate(store,mandate_ref);
  if(!m)throw Error('mandate_resolution_failed:'+mandate_ref);
  const declared_status=m.status??null;
  const controlled=!isMandateActive(store,mandate_ref);
  const from=m.valid_from?Date.parse(m.valid_from):null;
  const until=m.valid_until?Date.parse(m.valid_until):null;
  const status=controlled?'controlled':declared_status&&declared_status!=='active'?'inactive':
   Number.isNaN(from)||Number.isNaN(until)?'invalid_dates':
   from!==null&&from>+now?'not_yet_valid':until!==null&&until<+now?'expired':'active';
  return {mandate_ref,version:m.version??null,principal_ref:m.principal_ref||m.principal_subject_id||null,
   mandatary_ref:m.logical_agent_ref||m.representative_subject_id||null,parent_mandate_ref:m.parent_mandate_ref??null,
   declared_status,status,valid_from:m.valid_from??null,valid_until:m.valid_until??null};
 });
 function group(key){
  const groups=new Map();
  for(const m of mandates){
   const ref=m[key];if(!ref)continue;
   if(!groups.has(ref))groups.set(ref,{[key]:ref,mandate_refs:[],active_mandates:0});
   const g=groups.get(ref);g.mandate_refs.push(m.mandate_ref);if(m.status==='active')g.active_mandates++;
  }
  return [...groups.values()].sort((a,b)=>a[key].localeCompare(b[key])).map(g=>({...g,mandate_count:g.mandate_refs.length}));
 }
 return {principals:group('principal_ref'),mandataries:group('mandatary_ref'),mandates};
}

export function listMandateEntities(entity,path=DEFAULT_MANDATE_STORE){
 if(!MANDATE_LIST_ENTITIES.includes(entity))return {ok:false,error:'unknown_mandate_entity'};
 const opened=openExistingJohnCopStore(path);
 if(!opened.ok)return {ok:false,error:opened.error,store:path};
 try{
  const now=new Date(),rows=projectMandateInventory(opened.store,now)[entity];
  return {ok:true,store:path,observed_at:now.toISOString(),count:rows.length,[entity]:rows};
 }catch(error){return {ok:false,error:error.message,store:path};}finally{opened.close();}
}

export function formatMandateList(result,entity){
 if(!result.ok)return `Error: ${result.error}`;
 const rows=result[entity],keys=entity==='mandates'?['mandate_ref','version','principal_ref','mandatary_ref','status','valid_until']:
  [entity==='principals'?'principal_ref':'mandatary_ref','mandate_count','active_mandates'];
 return [`${entity[0].toUpperCase()+entity.slice(1)} (${result.count}) — ${result.store}`,
  keys.join('\t'),...rows.map(row=>keys.map(k=>row[k]??'-').join('\t'))].join('\n');
}

import {DatabaseSync} from 'node:sqlite';
import {dirname} from 'node:path';
import {continuationDatabasePath} from './continuation-sqlite-repository.mjs';
import {judgmentOptions} from './judgment-response.js';
import {judgmentAddress} from './judgment-addressing.js';

// Same registry locality used by the existing production frontier; a host
// may supply its configured registry root. No client path in HTTP or MCP.
export function judgmentRegistryRoot(env=process.env){
 return env.COGENTIA_WORK_FRONTIER_REGISTRY_ROOT||
   (env.COGENTIA_REGISTRY?dirname(env.COGENTIA_REGISTRY):'/srv/cogentia/repos/JeanHuguesRobert');
}
export function judgmentStorePath(env=process.env){
 return env.COGENTIA_CONTINUATIONS_DB||continuationDatabasePath(judgmentRegistryRoot(env));
}
export function readJudgmentNotebook({continuationsPath,principal_ref,identity_ref,limit=30,now=()=>new Date()}={}){
 if(typeof principal_ref!=='string'||!/^principal:[A-Za-z0-9_.:-]+$/.test(principal_ref)||
    typeof identity_ref!=='string'||!/^(?:principal|agent|logical-agent):[A-Za-z0-9_.:/-]+$/.test(identity_ref)||
    (identity_ref.startsWith('principal:')&&identity_ref!==principal_ref)||
    !Number.isSafeInteger(limit)||limit<1||limit>100)throw Object.assign(Error('invalid_judgment_notebook_scope'),{error_class:'invalid_input'});
 const result={schema:'cogentia.nasa.work/v1',generated_at:now().toISOString(),
   scope:'local-continuations',notebook:'judgment',principal_ref,identity_ref,
   sources:{continuations:'unavailable'},total:null,items:[],
   coverage:{source:'local-continuations',all_cps_packets:false,unaddressed_live_continuations:null,invalid_address_count:null}};
 if(typeof continuationsPath!=='string'||!continuationsPath)return result;
 let db;
 try{
  db=new DatabaseSync(continuationsPath,{readOnly:true,timeout:1000});
  const rows=db.prepare("SELECT id,kind,status,revision,body_json,updated_at FROM primitive_continuations WHERE status IN ('active','hibernating') AND kind<>'conversation_turn' ORDER BY updated_at DESC,id").all();
  const claims=new Set();
  for(const table of ['cop_claim_epochs','resolver_claims']){
   if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))
    for(const row of db.prepare('SELECT DISTINCT continuation_id FROM '+table).all())claims.add(row.continuation_id);
  }
  const items=[];let unaddressed=0,invalid=0;
  for(const row of rows){
   let c,a;
   try{
    const body=JSON.parse(row.body_json);
    c=body.source_format==='json-continuation'?body.original:body;
    if(!c||!c.addressed_to){unaddressed++;continue}
    a=judgmentAddress(c);
    if(!a||c.id!==row.id||c.status!==row.status||c.kind!==row.kind||c.resolution!=null)throw Error('invalid_record');
   }catch{invalid++;continue}
   if(a.principal_ref!==principal_ref||a.addressed_to!==identity_ref)continue;
   items.push({continuation_id:row.id,packet_ref:'continuation:'+row.id,
    work_status:'awaiting_judgment',
    judgment:{question:c.question,requested_by_ref:a.requested_by_ref,addressed_to:a.addressed_to,
      allowed_decisions:judgmentOptions(c),
      answerable:row.status==='active'&&!claims.has(row.id)&&c.return_contract?.result_ref==='continuation:'+row.id+'/resolution'&&Array.isArray(c.expected_response?.required)&&c.expected_response.required.every(k=>['decision','reason','answer'].includes(k))&&(c.expected_response.allowed_decisions===undefined||!!judgmentOptions(c)),
      return_ref:c.return_contract?.result_ref==='continuation:'+row.id+'/resolution'?c.return_contract.result_ref:null},
    continuation_status:row.status,revision:row.revision,updated_at:row.updated_at});
  }
  result.sources.continuations='available';result.total=items.length;
  result.coverage.unaddressed_live_continuations=unaddressed;
  result.coverage.invalid_address_count=invalid;
  // Both existing HTTP relays bound their replies to 16 KiB. Keep complete
  // questions and a truthful total; never silently truncate a question.
  result.coverage.truncated_by_bytes=false;
  for(const item of items.slice(0,limit)){
   result.items.push(item);
   if(Buffer.byteLength(JSON.stringify(result),'utf8')>15000){
    result.items.pop();result.coverage.truncated_by_bytes=true;break;
   }
  }
  return result;
 }catch{return result}
 finally{db?.close()}
}

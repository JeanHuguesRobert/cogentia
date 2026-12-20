// Local operational evidence belongs in ONA's existing durable event journal.
// The Sleep Cycle and ONA share the node-owner Unix identity. This is a
// producer append, not HTTP admission, calendar scheduling or COP authority.
import {statSync} from "node:fs";
import {hostname} from "node:os";
import {DatabaseSync} from "node:sqlite";
import {isDeepStrictEqual} from "node:util";
import {appendCopEvent,getCopEvent,normalizeCopCalendarEvent,COP_CALENDAR_KINDS} from "../../../operium/lib/node-agent/cop-events.js";
import {resolveNodeMemoryPath} from "../../../operium/lib/node-agent/paths.js";

export const COP_EVIDENCE_SCHEMA = COP_CALENDAR_KINDS.EVIDENCE;
const localDbPath=()=>resolveNodeMemoryPath({
  ...process.env,
  COGENTIA_OPS_STATE_DIR:process.env.COGENTIA_OPS_STATE_DIR||
    (process.platform==="linux"&&hostname()==="fracta2"?"/var/lib/cogentia/.ops":undefined)
});

// Also supports replay of an actual logged receipt with its original ID/time.
// No new obligation or run count; systemd remains the sole scheduler.
export function persistLocalCopEvidence(envelope,{dbPath=localDbPath(),nodeId="resource://"+hostname()}={}){
  const payload=envelope?.payload;
  const eventId=envelope?.id;
  const fallback=code=>({ok:false,published:false,method:"logged_only",eventId,code,envelope});
  if(envelope?.packet_type!==COP_EVIDENCE_SCHEMA||payload?.schema!==COP_EVIDENCE_SCHEMA||
     payload.obligation_id!=="cogentia:sleep-cycle"||
     eventId!==`cop:evidence:${payload.obligation_id}:${envelope.created_at}`||
     !Number.isFinite(Date.parse(envelope.created_at))||
     payload.evidence?.emitted_at!==envelope.created_at||
     typeof payload.ok!=="boolean"||payload.closed!==false||payload.status!=="active"||
     payload.next_run_at!==null||!payload.evidence||typeof payload.evidence!=="object"||
     Buffer.byteLength(JSON.stringify(envelope))>256*1024)
    return fallback("invalid_sleep_cycle_evidence");
  let db,transaction=false;
  try{
    if(!statSync(dbPath).isFile())return fallback("ona_journal_unavailable");
    db=new DatabaseSync(dbPath,{timeout:100});
    if(!db.prepare("SELECT node_id FROM local_state WHERE node_id=?").get(nodeId))
      return fallback("ona_journal_node_mismatch");
    db.exec("BEGIN IMMEDIATE");transaction=true;
    const expected=normalizeCopCalendarEvent(envelope);
    const previous=getCopEvent(db,eventId);
    if(!previous)appendCopEvent(db,envelope);
    const observed=getCopEvent(db,eventId);
    if(!observed||observed.kind!==expected.kind||
       observed.obligation_id!==expected.obligation_id||
       observed.created_at!==expected.created_at||
       !isDeepStrictEqual(observed.envelope,expected.envelope))
      return fallback("ona_evidence_identity_conflict");
    db.exec("COMMIT");transaction=false;
    return {ok:true,published:true,method:"ona_local_journal",eventId,
      seq:observed.seq,node_id:nodeId,duplicate:Boolean(previous)};
  }catch(error){
    return fallback(error.code==="ENOENT"?"ona_journal_unavailable":"ona_journal_write_failed");
  }finally{
    if(transaction)try{db.exec("ROLLBACK");}catch{}
    db?.close();
  }
}

export async function emitCopEvidence({
  obligationId,ok=true,closed=false,status="active",nextRunAt=null,evidence={},options={}
}={}){
  if(!obligationId)throw Error("emitCopEvidence requires obligationId");
  const now=new Date().toISOString();
  const envelope={
    id:`cop:evidence:${obligationId}:${now}`,
    packet_type:COP_EVIDENCE_SCHEMA,artifact_type:"cop/cognitive-packet",
    sender:{node_id:"resource://"+hostname(),hostname:hostname()},
    created_at:now,
    payload:{schema:COP_EVIDENCE_SCHEMA,obligation_id:obligationId,ok:Boolean(ok),
      closed:Boolean(closed),status,next_run_at:nextRunAt,evidence:{...evidence,emitted_at:now}}
  };
  return persistLocalCopEvidence(envelope,options);
}

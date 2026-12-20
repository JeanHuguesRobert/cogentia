import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,existsSync} from "node:fs";
import {tmpdir,hostname} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {emitCopEvidence,persistLocalCopEvidence} from "./cop-evidence-emitter.js";
import {getCopEvent} from "../../../operium/lib/node-agent/cop-events.js";
test("local ONA evidence appends once, verifies exact replay, never creates a store or an obligation",async()=>{
 const root=mkdtempSync(join(tmpdir(),"sleep-cop-evidence-")),dbPath=join(root,"node_memory.sqlite"),nodeId="resource://"+hostname();
 let db;
 try{
  const args={obligationId:"cogentia:sleep-cycle",evidence:{status:"completed_partial",candidate_count:0},options:{dbPath,nodeId}};
  const missing=await emitCopEvidence(args);
  assert.equal(missing.ok,false);assert.equal(missing.published,false);assert.equal(missing.method,"logged_only");assert.equal(existsSync(dbPath),false);
  db=new DatabaseSync(dbPath);
  db.exec("CREATE TABLE local_state(node_id TEXT PRIMARY KEY); CREATE TABLE cop_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,kind TEXT NOT NULL,obligation_id TEXT,envelope_json TEXT NOT NULL,created_at TEXT NOT NULL); CREATE TABLE calendar_obligations(id TEXT PRIMARY KEY)");
  db.prepare("INSERT INTO local_state VALUES(?)").run(nodeId);
  const event=missing.envelope;
  const wrong=persistLocalCopEvidence(event,{dbPath,nodeId:"resource://wrong"});
  assert.equal(wrong.code,"ona_journal_node_mismatch");
  const first=persistLocalCopEvidence(event,{dbPath,nodeId});
  assert.equal(first.published,true);assert.equal(first.duplicate,false);
  const stored=getCopEvent(db,event.id);
  assert.deepEqual(stored.envelope.payload,event.payload);
  const repeated=persistLocalCopEvidence(event,{dbPath,nodeId});
  assert.equal(repeated.duplicate,true);assert.equal(repeated.seq,first.seq);
  const changed=structuredClone(event);changed.payload.evidence.candidate_count=7;
  assert.equal(persistLocalCopEvidence(changed,{dbPath,nodeId}).code,"ona_evidence_identity_conflict");
  assert.deepEqual(getCopEvent(db,event.id),stored);
  const invalid=structuredClone(event);invalid.payload.closed=true;
  assert.equal(persistLocalCopEvidence(invalid,{dbPath,nodeId}).published,false);
  assert.equal(db.prepare("SELECT count(*) n FROM cop_events").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM calendar_obligations").get().n,0);
  const actual=await emitCopEvidence(args);assert.equal(actual.published,true);
  assert.equal(db.prepare("SELECT count(*) n FROM cop_events").get().n,2);
 }finally{db?.close();rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createDeltaIndexWriter} from './index-delta-projection.js';
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE documents(id INTEGER PRIMARY KEY,repo TEXT,branch TEXT,path TEXT,title TEXT,role TEXT,role_source TEXT,role_confidence TEXT,visibility TEXT,public_presence TEXT,trace_level TEXT,github_url TEXT,full_path TEXT,content_hash TEXT,indexed_at TEXT,searchable_public INTEGER,ignored INTEGER,UNIQUE(repo,path));
 CREATE TABLE chunks(id INTEGER PRIMARY KEY,document_id INTEGER,repo TEXT,path TEXT,title TEXT,heading_path TEXT,start_line INTEGER,end_line INTEGER,text TEXT,word_estimate INTEGER,content_hash TEXT,role TEXT,visibility TEXT,public_presence TEXT,trace_level TEXT,github_url TEXT,searchable_public INTEGER);
 CREATE VIRTUAL TABLE chunks_fts USING fts5(chunk_id UNINDEXED,repo UNINDEXED,path UNINDEXED,title,heading_path,text);
 CREATE TABLE document_edges(id INTEGER PRIMARY KEY);
 CREATE TABLE index_state(key TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE embeddings(id INTEGER PRIMARY KEY,chunk_id INTEGER REFERENCES chunks(id) ON DELETE CASCADE,content_hash TEXT,start_line INTEGER,end_line INTEGER,embedding TEXT);
 `);
 return db;
}
const doc=(path,visibility='public')=>['r','main',path,'title','source','explicit','strong',visibility,'full','public','','/r/'+path,'doc-'+path,'now',visibility==='public'?1:0,0];
const chunk=(id,path,text,hash,visibility='public',end=1)=>[id,'r',path,'title','heading',1,end,text,1,hash,'source',visibility,'full','public','',visibility==='public'?1:0];
function transaction(db,fn){db.exec('BEGIN IMMEDIATE');try{const w=createDeltaIndexWriter(db);const r=fn(w);const receipt=w.finish();db.exec('COMMIT');return {r,receipt}}catch(e){db.exec('ROLLBACK');throw e}}
test('update retains row IDs and vector bytes, deletes changed hashes and maintains FTS',()=>{
 const db=setup();try{
  const {r:initial}=transaction(db,w=>{
   const a=w.putDocument(...doc('a.md')).lastInsertRowid,b=w.putDocument(...doc('b.md')).lastInsertRowid;
   return [w.putChunk(...chunk(a,'a.md','alpha stable','ha')).lastInsertRowid,w.putChunk(...chunk(a,'a.md','obsolete text','hb')).lastInsertRowid,w.putChunk(...chunk(b,'b.md','deleted doc','hc')).lastInsertRowid]
  });
  const put=db.prepare("INSERT INTO embeddings(chunk_id,content_hash,start_line,end_line,embedding) VALUES(?,?,1,1,?)");
  for(let i=0;i<3;i++)put.run(initial[i],['ha','hb','hc'][i],JSON.stringify([i,0.2]));
  const before=db.prepare('SELECT * FROM embeddings WHERE chunk_id=?').get(initial[0]);
  db.exec(`CREATE TRIGGER protect_payload BEFORE UPDATE OF embedding ON embeddings BEGIN SELECT RAISE(ABORT,'unchanged_vector_rewritten'); END;
   CREATE TRIGGER protect_retained BEFORE DELETE ON embeddings WHEN OLD.chunk_id=${initial[0]} BEGIN SELECT RAISE(ABORT,'unchanged_vector_deleted'); END;`);

  const {r,receipt}=transaction(db,w=>{
   const a=w.putDocument(...doc('a.md')).lastInsertRowid;
   const keep=w.putChunk(...chunk(a,'a.md','alpha stable','ha','public',2)).lastInsertRowid;
   const changed=w.putChunk(...chunk(a,'a.md','replacement words','hd')).lastInsertRowid;
   return [keep,changed];
  });
  assert.equal(r[0],initial[0]);assert.notEqual(r[1],initial[1]);
  assert.equal(receipt.preserved,3);assert.equal(receipt.restored,1);assert.equal(receipt.chunks.removed,2);
  assert.deepEqual(db.prepare('SELECT * FROM embeddings').all().map(row=>({...row})),[{...before,end_line:2}]);
  assert.equal(db.prepare("SELECT count(*) n FROM chunks_fts WHERE chunks_fts MATCH 'obsolete'").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM chunks_fts WHERE chunks_fts MATCH 'replacement'").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM documents").get().n,1);
  const old=db.prepare("SELECT * FROM chunks").all();
  assert.throws(()=>transaction(db,w=>{const a=w.putDocument(...doc('a.md')).lastInsertRowid;w.putChunk(...chunk(a,'a.md','collision','ha'))}),/chunk_hash_identity_conflict/);
  assert.deepEqual(db.prepare("SELECT * FROM chunks").all(),old);
  const same=transaction(db,w=>{const a=w.putDocument(...doc('a.md','private')).lastInsertRowid;w.putChunk(...chunk(a,'a.md','alpha stable','ha','private',2));w.putChunk(...chunk(a,'a.md','replacement words','hd','private'))});
  assert.equal(same.receipt.restored,1);assert.equal(db.prepare('SELECT searchable_public FROM chunks WHERE id=?').get(initial[0]).searchable_public,0);
 }finally{db.close()}
});
test('unmatched FTS rowid is repaired without rewriting vectors',()=>{
 const db=setup();try{
  const {r:id}=transaction(db,w=>{const d=w.putDocument(...doc('a.md')).lastInsertRowid;return w.putChunk(...chunk(d,'a.md','alpha stable','ha')).lastInsertRowid});
  db.prepare("INSERT INTO embeddings(chunk_id,content_hash,start_line,end_line,embedding) VALUES(?,?,1,1,'[1,2]')").run(id,'ha');
  db.prepare("UPDATE chunks_fts SET rowid=99 WHERE rowid=?").run(id);
  const r=transaction(db,w=>{const d=w.putDocument(...doc('a.md')).lastInsertRowid;w.putChunk(...chunk(d,'a.md','alpha stable','ha'))});
  assert.equal(r.receipt.fts_rebuilt,true);assert.equal(r.receipt.restored,1);assert.equal(db.prepare('SELECT rowid FROM chunks_fts').get().rowid,id);
 }finally{db.close()}
});

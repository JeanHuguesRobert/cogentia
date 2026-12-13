import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {searchExactSemanticSnapshot as search} from './exact-semantic-retrieval.js';
const profile={provider:'cf',model_name:'gemma',dimensions:2,policy:'v1',limit:2};
function fixture(db){
 db.exec(`CREATE TABLE chunks(id INTEGER PRIMARY KEY,repo TEXT,path TEXT,title TEXT,heading_path TEXT,start_line INTEGER,end_line INTEGER,role TEXT,visibility TEXT,public_presence TEXT,github_url TEXT,text TEXT,content_hash TEXT,searchable_public INTEGER);
 CREATE TABLE embeddings(id INTEGER PRIMARY KEY,chunk_id INTEGER,provider TEXT,model_name TEXT,dimensions INTEGER,policy TEXT,content_hash TEXT,embedding TEXT,UNIQUE(chunk_id,provider,model_name));
 CREATE TABLE index_state(key TEXT PRIMARY KEY,value TEXT);
 INSERT INTO index_state VALUES('index_hash','same-doc-revision');`);
 const c=db.prepare("INSERT INTO chunks VALUES(? ,?,?,'title','heading',1,2,'source','public','full','','text',?,?)");
 const e=db.prepare("INSERT INTO embeddings VALUES(?,?,?,?,?,?,?,?)");
 for(const [id,repo,publicFlag,vector,hash,p,model,policy] of [
  [1,'a',1,[10,0],'h1','cf','gemma','v1'], // cosine 1, L2 far
  [2,'a',1,[.9,.1],'h2','cf','gemma','v1'],
  [3,'b',1,[1,0],'h3','cf','gemma','v1'],
  [4,'a',0,[1,0],'h4','cf','gemma','v1'],
  [5,'a',1,[1,0],'STALE','cf','gemma','v1'],
  [6,'a',1,[1,0],'h6','other','other','v1'],
  [7,'a',1,null,'h7','cf','gemma','v1'],
 ]){
  c.run(id,repo,id+'.md','h'+id,publicFlag);
  if(vector)e.run(id,id,p,model,2,policy,hash,JSON.stringify(vector));
 }
}
test('exact top K uses current source hashes, visibility, repo, cosine and space policy before ranking',()=>{
 const db=new DatabaseSync(':memory:');try{
 fixture(db);
 const r=search(db,[1,0],{...profile,repo:'a'});
 assert.equal(r.ok,true);assert.deepEqual(r.rows.map(x=>x.chunk_id),[1,2]);assert.equal(r.examined,2);
 assert.equal(r.eligible_chunks,5);assert.equal(r.coverage_complete,false);
 assert.equal(search(db,[1,0],{...profile,policy:'v2'}).error,'query_embedding_policy_mismatch');
 assert.equal(search(db,[1,0],{...profile,policy:null}).error,'query_embedding_policy_mismatch');
 assert.equal(search(db,[1,0],{...profile,provider:null}).error,'query_embedding_space_required');
 assert.equal(search(db,[0,0],profile).error,'invalid_query_embedding_vector');
 db.prepare("UPDATE embeddings SET policy='v2' WHERE id=2").run();
 assert.equal(search(db,[1,0],profile).error,'ambiguous_embedding_policy');
 db.prepare("UPDATE embeddings SET policy='v1',embedding='[1,null]' WHERE id=2").run();
 assert.equal(search(db,[1,0],profile).error,'invalid_stored_embedding_vector');
 }finally{db.close()}
});
test('read-only WAL reader observes append and replacement without document hash change',()=>{
 const dir=mkdtempSync(join(tmpdir(),'semantic-wal-'));const file=join(dir,'index.db');
 const writer=new DatabaseSync(file);let reader;
 try{
 writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');fixture(writer);
 reader=new DatabaseSync(file,{readOnly:true});
 assert.deepEqual(search(reader,[1,0],{...profile,repo:'a'}).rows.map(x=>x.chunk_id),[1,2]);
 writer.prepare("UPDATE embeddings SET embedding='[-1,0]' WHERE id=1").run();
 writer.prepare("INSERT INTO embeddings VALUES(7,7,'cf','gemma',2,'v1','h7','[1,0]')").run();
 const r=search(reader,[1,0],{...profile,repo:'a'});
 assert.equal(r.index_hash,'same-doc-revision');
 assert.deepEqual(r.rows.map(x=>x.chunk_id),[7,2]);assert.equal(r.examined,3);
 }finally{reader?.close();writer.close();rmSync(dir,{recursive:true,force:true})}
});

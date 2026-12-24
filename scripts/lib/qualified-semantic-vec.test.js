import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import * as vec from 'sqlite-vec';
import {searchExactSemanticSnapshot as exact} from './exact-semantic-retrieval.js';
import {rebuildQualifiedVec as rebuild,searchQualifiedVecSnapshot as search,qualifiedVecStatus as status} from './qualified-semantic-vec.js';

const opts={provider:'cf',model_name:'gemma',dimensions:2,policy:'v1',limit:2};
function open(file=':memory:',readOnly=false){
 const db=new DatabaseSync(file,{allowExtension:true,readOnly});vec.load(db);return db;
}
function fixture(db){
 db.exec(`CREATE TABLE chunks(id INTEGER PRIMARY KEY,repo TEXT,path TEXT,title TEXT,heading_path TEXT,start_line INTEGER,end_line INTEGER,role TEXT,visibility TEXT,public_presence TEXT,github_url TEXT,text TEXT,content_hash TEXT,searchable_public INTEGER);
 CREATE TABLE embeddings(id INTEGER PRIMARY KEY,chunk_id INTEGER,provider TEXT,model_name TEXT,dimensions INTEGER,policy TEXT,content_hash TEXT,embedding TEXT,UNIQUE(chunk_id,provider,model_name));
 CREATE TABLE index_state(key TEXT PRIMARY KEY,value TEXT);
 INSERT INTO index_state VALUES('index_hash','same-doc-revision');
 CREATE TABLE query_embeddings(id INTEGER PRIMARY KEY,embedding TEXT);`);
 for(const [id,repo,publicFlag,vector,hash,p,model,policy] of [
  [1,'a',1,[10,0],'h1','cf','gemma','v1'],
  [2,'a',1,[.9,.1],'h2','cf','gemma','v1'],
  [3,'b',1,[1,0],'h3','cf','gemma','v1'],
  [4,'a',0,[1,0],'h4','cf','gemma','v1'],
  [5,'a',1,[1,0],'STALE','cf','gemma','v1'],
  [6,'a',1,[1,0],'h6','other','other','v1'],
  [7,'a',1,null,'h7','cf','gemma','v1'],
 ])add(db,id,repo,publicFlag,vector,hash,p,model,policy);
}
function add(db,id,repo='a',flag=1,vector=[1,0],hash='h'+id,p='cf',model='gemma',policy='v1'){
 db.prepare("INSERT INTO chunks VALUES(? ,?,?,'title','heading',1,2,'source','public','full','','text',?,?)").run(id,repo,id+'.md','h'+id,flag);
 if(vector)db.prepare("INSERT INTO embeddings VALUES(?,?,?,?,?,?,?,?)").run(id,id,p,model,2,policy,hash,JSON.stringify(vector));
}
function compare(db,repo='a',limit=2){
 const r=search(db,[1,0],{...opts,repo,limit}),e=exact(db,[1,0],{...opts,repo,limit});
 assert.equal(r.ok,true,JSON.stringify(r));assert.equal(e.ok,true);
 assert.deepEqual(r.rows,e.rows);assert.equal(r.examined,e.examined);assert.equal(r.eligible_chunks,e.eligible_chunks);
 return r;
}
test('cosine, scope, current hashes, policy, no private reads; repeated rebuild idempotent',()=>{
 const db=open();try{
 fixture(db);assert.equal(search(db,[1,0],opts).ok,false);
 const b=rebuild(db);assert.equal(b.ok,true,JSON.stringify(b));assert.equal(b.rebuilt.length,2);
 assert.equal(status(db).qualified_for_search,true);
 assert.deepEqual(compare(db).rows.map(r=>r.chunk_id),[1,2]);compare(db,'all');
 assert.equal(search(db,[1,0],{...opts,policy:'v2'}).error,'query_embedding_policy_mismatch');
 assert.equal(search(db,[1,0],{...opts,publicOnly:false}).error,'sqlite_vec_public_projection_only');
 assert.equal(search(db,[0,0],opts).ok,false);
 assert.equal(rebuild(db).unchanged.length,2);
 db.prepare("INSERT INTO query_embeddings VALUES(1,'[1,0]')").run();compare(db);
 }finally{db.close()}
});
test('unqualified ties beyond candidate window defer; near ties inside it retain exact ordering',()=>{
 const db=open();try{
 fixture(db);
 for(let id=8;id<100;id++)add(db,id);
 assert.equal(rebuild(db).ok,true);
 assert.equal(search(db,[1,0],{...opts,repo:'a'}).error,'sqlite_vec_uncertain_boundary');
 }finally{db.close()}
 const small=open();try{fixture(small);add(small,8,'a',1,[1,1e-9]);assert.equal(rebuild(small).ok,true);compare(small)}finally{small.close()}
});
test('cross-process writes invalidate atomically even without document hash change',()=>{
 const dir=mkdtempSync(join(tmpdir(),'qualified-vec-'));const file=join(dir,'index.db');
 const writer=open(file);let reader;
 try{
 writer.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');fixture(writer);assert.equal(rebuild(writer).ok,true);
 reader=open(file,true);compare(reader);
 // Normal writer connection, deliberately without the extension.
 const plain=new DatabaseSync(file);
 try{
 plain.exec('BEGIN');plain.prepare("UPDATE embeddings SET embedding='[-1,0]' WHERE id=1").run();compare(reader);plain.exec('ROLLBACK');compare(reader);
 plain.prepare("UPDATE embeddings SET embedding='[-1,0]' WHERE id=1").run();
 assert.equal(search(reader,[1,0],opts).error,'sqlite_vec_stale_or_missing');
 assert.equal(rebuild(writer).ok,true);compare(reader);
 plain.prepare("UPDATE chunks SET searchable_public=0 WHERE id=2").run();assert.equal(search(reader,[1,0],opts).ok,false);
 assert.equal(rebuild(writer).ok,true);compare(reader,'a');
 plain.prepare("DELETE FROM embeddings WHERE id=3").run();assert.equal(search(reader,[1,0],opts).ok,false);
 assert.equal(rebuild(writer).ok,true);compare(reader);
 plain.prepare("UPDATE chunks SET repo='b' WHERE id=1").run();assert.equal(search(reader,[1,0],opts).ok,false);
 assert.equal(rebuild(writer).ok,true);compare(reader,'all');
 }finally{plain.close()}
 }finally{reader?.close();writer.close();rmSync(dir,{recursive:true,force:true})}
});
test('mixed policy, invalid vector, missing witness, and transaction rollback fail closed',()=>{
 const db=open();try{
 fixture(db);assert.equal(rebuild(db).ok,true);
 db.prepare("UPDATE embeddings SET policy='v2' WHERE id=3").run();
 assert.equal(rebuild(db).ok,true);assert.equal(search(db,[1,0],opts).error,'sqlite_vec_no_unique_space');compare(db);
 db.prepare("UPDATE embeddings SET embedding='[1,null]' WHERE id=2").run();assert.equal(rebuild(db).ok,false);assert.equal(search(db,[1,0],{...opts,repo:'a'}).ok,false);
 db.prepare("UPDATE embeddings SET embedding='[0.9,0.1]' WHERE id=2").run();assert.equal(rebuild(db).ok,true);compare(db);
 db.exec("DROP TRIGGER semantic_vec_invalidate_embeddings_update");
 db.prepare("UPDATE embeddings SET embedding='[-1,0]' WHERE id=1").run();assert.equal(search(db,[1,0],{...opts,repo:'a'}).error,'sqlite_vec_missing_witness');
 assert.equal(rebuild(db).ok,true);compare(db);
 }finally{db.close()}
});

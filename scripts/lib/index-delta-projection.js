/** FBF #338: update a derived index without rewriting unchanged vector rows.
 * The caller owns a single transaction and the authoritative inventory.
 * No external inference, no second job queue, no new permanent table.
 */
const docFields=['repo','branch','path','title','role','role_source','role_confidence','visibility','public_presence','trace_level','github_url','full_path','content_hash','indexed_at','searchable_public','ignored'];
const chunkFields=['document_id','repo','path','title','heading_path','start_line','end_line','text','word_estimate','content_hash','role','visibility','public_presence','trace_level','github_url','searchable_public'];
const ftsFields=['repo','path','title','heading_path','text'];
const params=fields=>fields.map(()=>'?').join(',');
const assignments=fields=>fields.map(x=>x+'=?').join(',');
export function createDeltaIndexWriter(db){
 if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)throw Error('index_delta_foreign_keys_required');
 db.exec(`CREATE INDEX IF NOT EXISTS idx_chunks_document_hash ON chunks(document_id,content_hash);
 CREATE TEMP TABLE delta_seen_documents(id INTEGER PRIMARY KEY);
 CREATE TEMP TABLE delta_seen_chunks(id INTEGER PRIMARY KEY);
 DELETE FROM document_edges;
 DELETE FROM index_state;`);
 const hasEmbeddings=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='embeddings'").get();
 const countVectors=()=>hasEmbeddings?Number(db.prepare("SELECT count(*) n FROM embeddings e JOIN chunks c ON c.id=e.chunk_id AND c.content_hash=e.content_hash").get().n):0;
 const preserved=countVectors();
 const docs=db.prepare(`INSERT INTO documents(${docFields.join(',')}) VALUES(${params(docFields)})
 ON CONFLICT(repo,path) DO UPDATE SET ${docFields.filter(f=>!['repo','path'].includes(f)).map(f=>f+'=excluded.'+f).join(',')}
 RETURNING id`);
 const seenDoc=db.prepare('INSERT INTO delta_seen_documents VALUES(?)');
 const seenChunk=db.prepare('INSERT INTO delta_seen_chunks VALUES(?)');
 const previous=db.prepare('SELECT * FROM chunks WHERE document_id=? AND content_hash=?');
 const insert=db.prepare(`INSERT INTO chunks(${chunkFields.join(',')}) VALUES(${params(chunkFields)})`);
 const update=db.prepare(`UPDATE chunks SET ${assignments(chunkFields)} WHERE id=?`);
 const ftsAligned=Number(db.prepare("SELECT count(*) n FROM chunks_fts").get().n)===Number(db.prepare("SELECT count(*) n FROM chunks").get().n)&&
  !db.prepare("SELECT 1 FROM chunks_fts f LEFT JOIN chunks c ON c.id=f.rowid WHERE c.id IS NULL OR CAST(f.chunk_id AS INTEGER) IS NOT f.rowid LIMIT 1").get();
 const ftsDelete=db.prepare('DELETE FROM chunks_fts WHERE rowid=?');
 const ftsInsert=db.prepare('INSERT INTO chunks_fts(rowid,chunk_id,repo,path,title,heading_path,text) VALUES(?,?,?,?,?,?,?)');
 const location=hasEmbeddings?db.prepare("UPDATE embeddings SET start_line=?,end_line=? WHERE chunk_id=? AND content_hash=? AND (start_line<>? OR end_line<>?)"):null;
 let inserted=0,reused=0,updated=0;
 function putDocument(...values){
  const id=docs.get(...values).id;
  seenDoc.run(id);
  return {lastInsertRowid:id};
 }
 function putChunk(...values){
  const next=Object.fromEntries(chunkFields.map((f,i)=>[f,values[i]]));
  const matches=previous.all(next.document_id,next.content_hash);
  if(matches.length>1)throw Error('duplicate_old_chunk_identity');
  const old=matches[0];
  let id;
  if(old){
   // A hash is an address, not proof of equality in the presence of a collision.
   if(['repo','path','heading_path','start_line','text'].some(f=>old[f]!==next[f]))
    throw Error('chunk_hash_identity_conflict');
   id=old.id;reused++;
   if(chunkFields.some(f=>old[f]!==next[f])){
    update.run(...values,id);updated++;
    if(old.end_line!==next.end_line)location?.run(next.start_line,next.end_line,id,next.content_hash,next.start_line,next.end_line);
    if(ftsAligned&&ftsFields.some(f=>old[f]!==next[f])){
     ftsDelete.run(id);ftsInsert.run(id,id,...ftsFields.map(f=>next[f]));
    }
   }
  }else{
   id=Number(insert.run(...values).lastInsertRowid);inserted++;
   if(ftsAligned)ftsInsert.run(id,id,...ftsFields.map(f=>next[f]));
  }
  seenChunk.run(id);
  return {lastInsertRowid:id};
 }
 function finish(){
  if(ftsAligned)db.exec('DELETE FROM chunks_fts WHERE rowid IN (SELECT id FROM chunks WHERE id NOT IN (SELECT id FROM delta_seen_chunks))');
  const removed=Number(db.prepare('DELETE FROM chunks WHERE id NOT IN (SELECT id FROM delta_seen_chunks)').run().changes);
  db.exec('DELETE FROM documents WHERE id NOT IN (SELECT id FROM delta_seen_documents)');
  if(hasEmbeddings)db.exec("DELETE FROM embeddings WHERE NOT EXISTS(SELECT 1 FROM chunks c WHERE c.id=embeddings.chunk_id AND c.content_hash=embeddings.content_hash)");
  if(!ftsAligned)db.exec(`DELETE FROM chunks_fts;
   INSERT INTO chunks_fts(rowid,chunk_id,repo,path,title,heading_path,text)
   SELECT id,id,repo,path,title,heading_path,text FROM chunks ORDER BY id;`);
  const restored=countVectors();
  db.exec('DROP TABLE delta_seen_chunks; DROP TABLE delta_seen_documents;');
  return {preserved,restored,mode:'in_place',chunks:{reused,updated,inserted,removed},fts_rebuilt:!ftsAligned};
 }
 return {putDocument,putChunk,finish};
}

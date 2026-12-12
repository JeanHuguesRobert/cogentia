export const QUERY_EMBEDDINGS_TABLE_SCHEMA = `
CREATE TABLE IF NOT EXISTS query_embeddings (
  id INTEGER PRIMARY KEY,
  query_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  model_name TEXT NOT NULL,
  dimensions INTEGER NOT NULL,
  policy TEXT NOT NULL,
  embedding JSON NOT NULL,
  source TEXT NOT NULL,
  metadata JSON NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  UNIQUE(query_hash, provider, model_name, dimensions, policy)
);

CREATE INDEX IF NOT EXISTS idx_query_embeddings_lookup
  ON query_embeddings(query_hash, provider, model_name, dimensions, policy);
`;

import {createHash} from "node:crypto";
export function normalizeEmbeddingQuery(query) {
  return String(query || "").normalize("NFC").trim().replace(/\s+/g," ");
}
export function queryEmbeddingHash(query) {
  return createHash("sha256").update(normalizeEmbeddingQuery(query)).digest("hex");
}
export function storeQueryEmbedding(db,{query,provider,model_name,dimensions,policy,embedding,source,metadata="{}"}) {
  if(!normalizeEmbeddingQuery(query)||!provider||!model_name||!policy||!Number.isSafeInteger(dimensions)||
     dimensions<1||!Array.isArray(embedding)||embedding.length!==dimensions||
     !embedding.every(x=>typeof x==="number"&&Number.isFinite(x)))throw Error("invalid_query_embedding");
  const query_hash=queryEmbeddingHash(query);
  db.exec(QUERY_EMBEDDINGS_TABLE_SCHEMA);
  db.prepare(`
    INSERT INTO query_embeddings
    (query_hash, provider, model_name, dimensions, policy, embedding, source, metadata, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(query_hash, provider, model_name, dimensions, policy) DO UPDATE SET
      embedding=excluded.embedding, source=excluded.source,
      metadata=excluded.metadata, created_at=excluded.created_at
  `).run(query_hash,provider,model_name,dimensions,policy,JSON.stringify(embedding),source,metadata,new Date().toISOString());
  return query_hash;
}

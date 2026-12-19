#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { execFile } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cogentia-query-cache-"));
const queryPayload = path.join(tempRoot, "query.json");
const port = await freePort();
const base = `http://127.0.0.1:${port}`;

try {
  createIndexFixture(tempRoot);
  fs.writeFileSync(queryPayload, `${JSON.stringify({
    query: "alpha topic",
    provider: "openai",
    model_name: "text-embedding-3-small",
    dimensions: 2,
    query_embedding: [1, 0],
  }, null, 2)}\n`, "utf8");

  const cached = await runCogentia([
    "embeddings",
    "search-with",
    queryPayload,
    "--query",
    "alpha topic",
    "--repo",
    "all",
    "--limit",
    "2",
    "--view",
    "public",
    "--cache-query",
    "--json",
  ]);
  assert.equal(cached.ok, true);
  assert.equal(cached.query_cache.ok, true);
  assert.equal(cached.query_cache.dimensions, 2);
  assert.equal(cached.semantic_result_cache.ok, false);
  assert.equal(cached.semantic_result_cache.error,"semantic_result_cache_requires_embedding_revision");
  assert.equal(cached.results[0].path, "alpha.md");

  // Same 2-dimension space, different provider/model: a Cloudflare query must
  // NOT rank the OpenAI alpha vector, even if its coordinates are identical.
  const cloudflarePayload = path.join(tempRoot, "cloudflare-query.json");
  fs.writeFileSync(cloudflarePayload, JSON.stringify({
    query: "beta topic", provider: "cloudflare",
    model_name: "qwen3-embedding-test", dimensions: 2,
    query_embedding: [1, 0],
  }), "utf8");
  const isolated = await runCogentia([
    "embeddings", "search-with", cloudflarePayload, "--query", "beta topic",
    "--repo", "all", "--limit", "1", "--view", "public", "--json",
  ]);
  assert.equal(isolated.ok, true);
  assert.equal(isolated.results.length, 1);
  assert.equal(isolated.results[0].path, "beta.md");
  const policyDb=new DatabaseSync(path.join(tempRoot,'.cogentia','index','corpus.sqlite'));
  try{
    policyDb.exec("ALTER TABLE embeddings ADD COLUMN policy TEXT");
    policyDb.prepare("UPDATE embeddings SET policy='explicit-v1' WHERE provider='cloudflare'").run();
  }finally{policyDb.close()}
  // The actual CLI must refuse a query missing the explicit input policy.
  async function refused(args,code){
    let result;
    try{result=await runCogentia(args)}catch(e){result=JSON.parse(e.stdout)}
    assert.equal(result.ok,false);assert.equal(result.error,code);
  }
  await refused(["embeddings","search-with",cloudflarePayload,"--json"],"query_embedding_policy_mismatch");
  const typed=JSON.parse(fs.readFileSync(cloudflarePayload,"utf8"));
  typed.policy="explicit-v1";
  fs.writeFileSync(cloudflarePayload,JSON.stringify(typed));
  const qualified=await runCogentia(["embeddings","search-with",cloudflarePayload,"--json"]);
  assert.equal(qualified.ok,true);assert.equal(qualified.policy,"explicit-v1");
  await refused(["embeddings","search-with",cloudflarePayload,"--provider","openai","--json"],"query_embedding_identity_mismatch");


  const legacyDb=new DatabaseSync(path.join(tempRoot,'.cogentia','index','corpus.sqlite'));
  try{
    legacyDb.exec(`CREATE TABLE query_semantic_results(query_hash TEXT,provider TEXT,model_name TEXT,dimensions INTEGER,policy TEXT,view TEXT,repo TEXT,index_hash TEXT,result_limit INTEGER,results TEXT,created_at TEXT)`);
    legacyDb.prepare("INSERT INTO query_semantic_results VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(
      cached.query_cache.query_hash,"openai","text-embedding-3-small",2,cached.query_cache.policy,"public","all","query-cache-fixture",2,
      JSON.stringify(cached.results.map(x=>({id:x.id,score:x.score}))),"2026-06-30");
    legacyDb.exec("PRAGMA journal_mode=WAL");
  }finally{legacyDb.close()}
  const daemon = spawn(process.execPath, ["scripts/cogentia.js", "daemon", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env: {
      ...process.env,
      COGENTIA_REGISTRY: path.join(tempRoot, ".cogentia.json"),
      COGENTIA_DATA_DIR: tempRoot,
      COGENTIA_DAEMON_VIEW: "public",
      COGENTIA_CONTINUATIONS_DB: path.join(tempRoot,"continuations.sqlite"),
      COGENTIA_RATE_LIMIT_MAX: "20",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let daemonLog = "";
  daemon.stdout.on("data", chunk => { daemonLog += chunk; });
  daemon.stderr.on("data", chunk => { daemonLog += chunk; });

  try {
    await waitForHealth(() => daemonLog);
    const semantic = await getJson("/api/context/search?q=alpha%20topic&mode=semantic&limit=2");
    assert.equal(semantic.ok, true);
    assert.equal(semantic.mode, "semantic");
    assert.equal(semantic.count, 2);
    assert.equal(semantic.results[0].path, "alpha.md");
    assert.match(semantic.warnings.join("\n"), /cached query embedding/);
    // Keep an actual legacy ranked cache, then change vectors in the WAL.
    // The old document revision is unchanged: ranked cache must not mask this.
    const writer=new DatabaseSync(path.join(tempRoot,'.cogentia','index','corpus.sqlite'));
    try{
      writer.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0");
      writer.prepare("UPDATE embeddings SET embedding='[-1,0]' WHERE chunk_id=1 AND provider='openai'").run();
      const changed=await getJson("/api/context/search?q=alpha%20topic&mode=semantic&limit=2");
      assert.equal(changed.results[0].path,"beta.md");
      assert.equal(changed.index_hash,"query-cache-fixture");
    }finally{writer.close()}


    // Public cache miss is observational for every provider, not a queued obligation.
    const missResponse = await fetch(`${base}/api/context/search?q=uncached%20query&mode=semantic&limit=2`);
    const miss = await missResponse.json();
    assert.equal(miss.ok, false);
    assert.equal(miss.error, "semantic_query_requires_admission");
    assert.equal(miss.continuation_emitted, false);
    assert.equal(miss.continuation_id,undefined);
    assert.equal(missResponse.status,409);

    // Hybrid must not call a provider inline; fixture has no FTS so keyword may fail,
    // but the error must surface continuation/keyword path, not a live embed provider error.
    const hybridResponse = await fetch(`${base}/api/context/search?q=uncached%20query&mode=hybrid&limit=2`);
    const hybrid = await hybridResponse.json();
    assert.notEqual(hybrid.error, "query_embedding_failed");
    assert.notEqual(hybrid.error, "missing_openai_api_key");
    if (hybrid.ok) {
      assert.equal(hybrid.mode, "hybrid");
      assert.match((hybrid.warnings || []).join("\n"), /keyword|continuation|Semantic/i);
    } else {
      assert.match(
        String(hybrid.error || hybrid.warnings?.join(" ") || ""),
        /admission|keyword|fts|empty/i,
      );
    }
    // A qualified public Gemma space is preferred even when historical
    // OpenAI is still present. Guide packs and ordinary search share it.
    const gemmaDb=new DatabaseSync(path.join(tempRoot,'.cogentia','index','corpus.sqlite'));
    const gemmaModel='@cf/google/embeddinggemma-2',gemmaPolicy='cloudflare-gemma2-public-search-v1';
    const vector=JSON.stringify([1,...Array(767).fill(0)]);
    try{
      gemmaDb.prepare(`INSERT INTO embeddings(chunk_id,content_hash,provider,repo,path,start_line,end_line,embedding,model_name,dimensions,created_at,policy)
        SELECT id,content_hash,'cloudflare',repo,path,start_line,end_line,?, ?,768,'fixture',? FROM chunks WHERE id=2`).run(vector,gemmaModel,gemmaPolicy);
      const crypto=await import('node:crypto');
      const hash=crypto.createHash('sha256').update('gemma known query').digest('hex');
      gemmaDb.prepare("INSERT INTO query_embeddings(query_hash,provider,model_name,dimensions,policy,embedding,source,created_at) VALUES(?,'cloudflare',?,768,?,?,'governed-public-query-v1','fixture')").run(hash,gemmaModel,gemmaPolicy,vector);
    }finally{gemmaDb.close()}
    const ranked=await getJson("/api/context/search?q=gemma%20known%20query&mode=semantic&limit=2");
    assert.equal(ranked.provider,'cloudflare');assert.equal(ranked.model_name,gemmaModel);
    assert.equal(ranked.results[0].path,'beta.md');assert.equal(ranked.coverage_complete,false);
    const pack=await getJson("/api/context/pack?q=gemma%20known%20query&mode=hybrid&limit=2");
    assert.equal(pack.ok,true);assert.equal(pack.retrieval.query_embedding_cache,true);
    assert.equal(pack.retrieval.sqlite_vec,false);assert.equal(pack.sources[0].path,'beta.md');
    const fresh=await (await fetch(base+"/api/context/search?q=gemma%20not%20cached&mode=semantic")).json();
    assert.equal(fresh.error,"semantic_query_requires_admission");assert.equal(fresh.continuation_emitted,false);
    const unqualified=new DatabaseSync(path.join(tempRoot,'.cogentia','index','corpus.sqlite'));
    try{unqualified.prepare("UPDATE query_embeddings SET source='generic-import' WHERE model_name=?").run(gemmaModel)}finally{unqualified.close()}
    const refusedCache=await (await fetch(base+"/api/context/search?q=gemma%20known%20query&mode=semantic")).json();
    assert.equal(refusedCache.error,"semantic_query_requires_admission");
    const statePath=path.join(tempRoot,"continuations.sqlite");
    if(fs.existsSync(statePath)){
      const state=new DatabaseSync(statePath,{readOnly:true});
      try{assert.equal(state.prepare("select count(*) n from primitive_continuations where kind='semantic-search'").get().n,0);}
      finally{state.close();}
    }

  } finally {
    await stopDaemon(daemon);
  }

  console.log(JSON.stringify({ ok: true, cached: cached.query_cache.query_hash, ranked_cache: cached.semantic_result_cache.error }, null, 2));
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}

async function runCogentia(args) {
  const { stdout } = await execFileAsync(process.execPath, ["scripts/cogentia.js", ...args], {
    cwd: root,
    env: {
      ...process.env,
      COGENTIA_REGISTRY: path.join(tempRoot, ".cogentia.json"),
      COGENTIA_DATA_DIR: tempRoot,
    },
    maxBuffer: 1024 * 1024,
  });
  return JSON.parse(stdout);
}

function createIndexFixture(dataRoot) {
  fs.mkdirSync(path.join(dataRoot, ".cogentia", "index"), { recursive: true });
  fs.writeFileSync(path.join(dataRoot, ".cogentia.json"), `${JSON.stringify({ repos: [] }, null, 2)}\n`, "utf8");
  const db = new DatabaseSync(path.join(dataRoot, ".cogentia", "index", "corpus.sqlite"));
  try {
    db.exec(`
      CREATE TABLE index_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE chunks (
        id INTEGER PRIMARY KEY,
        repo TEXT NOT NULL,
        path TEXT NOT NULL,
        title TEXT NOT NULL,
        heading_path TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL,
        text TEXT NOT NULL,
        word_estimate INTEGER NOT NULL,
        content_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        visibility TEXT NOT NULL,
        public_presence TEXT NOT NULL,
        trace_level TEXT NOT NULL,
        github_url TEXT NOT NULL,
        searchable_public INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE embeddings (
        id INTEGER PRIMARY KEY,
        chunk_id INTEGER NOT NULL,
        content_hash TEXT NOT NULL,
        provider TEXT NOT NULL,
        repo TEXT NOT NULL,
        path TEXT NOT NULL,
        start_line INTEGER NOT NULL,
        end_line INTEGER NOT NULL,
        embedding JSON NOT NULL,
        model_name TEXT NOT NULL,
        dimensions INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(chunk_id, provider, model_name)
      );
    `);
    db.prepare("INSERT INTO index_state (key, value) VALUES (?, ?)").run("index_hash", "query-cache-fixture");
    db.prepare("INSERT INTO index_state (key, value) VALUES (?, ?)").run("indexing_policy_version", "test-v1");
    const insertChunk = db.prepare(`
      INSERT INTO chunks
      (id, repo, path, title, heading_path, start_line, end_line, text, word_estimate, content_hash, role, visibility, public_presence, trace_level, github_url, searchable_public)
      VALUES (?, 'demo', ?, ?, ?, 1, 3, ?, 4, ?, 'source', 'public', 'full', 'public', '', 1)
    `);
    insertChunk.run(1, "alpha.md", "Alpha", "Alpha", "Alpha topic public content.", "hash-alpha");
    insertChunk.run(2, "beta.md", "Beta", "Beta", "Beta topic public content.", "hash-beta");
    const insertEmbedding = db.prepare(`
      INSERT INTO embeddings
      (chunk_id, content_hash, provider, repo, path, start_line, end_line, embedding, model_name, dimensions, created_at)
      SELECT id, content_hash, 'openai', repo, path, start_line, end_line, ?, 'text-embedding-3-small', 2, '2026-06-30T00:00:00.000Z'
      FROM chunks WHERE id = ?
    `);
    insertEmbedding.run(JSON.stringify([1, 0]), 1);
    insertEmbedding.run(JSON.stringify([0, 1]), 2);
    db.prepare(`
      INSERT INTO embeddings
      (chunk_id, content_hash, provider, repo, path, start_line, end_line, embedding, model_name, dimensions, created_at)
      SELECT id, content_hash, 'cloudflare', repo, path, start_line, end_line,
             '[1,0]', 'qwen3-embedding-test', 2, '2026-11-17'
      FROM chunks WHERE id = 2
    `).run();
  } finally {
    db.close();
  }
}

async function waitForHealth(readDaemonLog) {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(`${base}/api/context/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Daemon did not start: ${readDaemonLog()}`);
}

async function getJson(route) {
  const response = await fetch(`${base}${route}`);
  const body = await response.json();
  assert.equal(response.ok, true, JSON.stringify(body));
  return body;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

async function stopDaemon(child) {
  if (child.exitCode != null || child.signalCode != null) return;
  await new Promise(resolve => {
    child.once("exit", resolve);
    child.kill();
  });
}

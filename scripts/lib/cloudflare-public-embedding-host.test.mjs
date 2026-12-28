import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {createEventSourcedExecutionBudgetLedger,recordExecutionBudgetGrant} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {resolveCallerAuth} from './cogentia-mcp-auth.js';
import {createMcpCore} from './cogentia-mcp-core.js';
import {createCanonicalStandingMissionResolver,STANDING_MANDATE_REF,STANDING_BUDGET_ID,STANDING_TRANSPORT_LABEL} from './john-standing-mission-authority.js';
import {createJohnDailyNativePoolIssuer} from './john-native-resource-policy.mjs';
import {JOHN_NATIVE_RESOURCE_POLICY} from './john-native-resource-scope.mjs';
import {createHostCapabilityRouter} from './host-capability-router.js';
import {createCloudflarePublicEmbeddingHost,publicEmbeddingRecipeCommand,PUBLIC_EMBEDDING_QUERY_FIXTURES} from './cloudflare-public-embedding-host.mjs';
import {DatabaseSync} from 'node:sqlite';
import {runConfiguredEmbeddings} from './corpus-sleep-cycle/configured-embeddings.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CF_EMBEDDING_MODEL,CF_EMBEDDING_POLICY} from './cloudflare-governed-embedding-provider.js';

test('public embeddings share admitted pool, persist without replacing OpenAI and replay without inference',async()=>{
 const store=createSqliteCopEventStore(':memory:');
 const verifyIssuer=()=>({verified:true,principal_ref:'principal:jhn',mandate_ref:STANDING_MANDATE_REF});
 const vault={withSecret:async(ref,fn)=>fn(ref.endsWith('account_id')?'a'.repeat(32):'fixture-secret')};
 const dir=mkdtempSync(join(tmpdir(),'cf-embedding-host-'));
 const path=join(dir,'index.sqlite');
 let indexFault=null;
 const openIndex=()=>{if(indexFault)throw indexFault;return new DatabaseSync(path)};
 const ref={chunk_id:1,content_hash:'public_hash_1'};
 const db=openIndex();
 db.exec('CREATE TABLE chunks(id INTEGER PRIMARY KEY,repo TEXT,path TEXT,content_hash TEXT,start_line INTEGER,end_line INTEGER,text TEXT,searchable_public INTEGER); CREATE TABLE embeddings(id INTEGER PRIMARY KEY,chunk_id INTEGER,content_hash TEXT,provider TEXT,repo TEXT,path TEXT,start_line INTEGER,end_line INTEGER,embedding TEXT,model_name TEXT,dimensions INTEGER,created_at TEXT,UNIQUE(chunk_id,provider,model_name));');
 db.prepare('INSERT INTO chunks VALUES(1,?,?,?,?,?,?,1)').run('fixture','public.md',ref.content_hash,1,1,'public fixture');
 db.prepare('INSERT INTO chunks VALUES(2,?,?,?,?,?,?,0)').run('fixture','private.md','private_hash',1,1,'private fixture');
 db.prepare('INSERT INTO embeddings(chunk_id,content_hash,provider,repo,path,start_line,end_line,embedding,model_name,dimensions,created_at) VALUES(1,?,?,?,?,?,?,?,?,?,?)').run(ref.content_hash,'openai','fixture','public.md',1,1,'[0.1,0.2]','fixture-openai',2,'fixture');
 db.prepare('INSERT INTO chunks VALUES(3,?,?,?,?,?,?,1)').run('fixture','second.md','public_hash_3',1,1,'second public fixture');
 db.close();
 let posts=0,ordinary=0,leases=0,router,backgroundGate=()=>null;
 try{
 recordMandateDeclaration(store,{mandate_id:STANDING_MANDATE_REF,version:'v10',principal_ref:'principal:jhn',logical_agent_ref:'agent:jhn',
  valid_from:'2026-01-01T00:00:00Z',valid_until:'2027-01-01T00:00:00Z',
  scope:{allowed_actions:['host.process.run','vault.secret.use'],budget_ceiling:{max_steps:50},vault_policy:{agent_visible_values:false},
   standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}],
   native_resource_allowance:JOHN_NATIVE_RESOURCE_POLICY}});
 recordExecutionBudgetGrant(store,{budget_id:STANDING_BUDGET_ID,mandate_ref:STANDING_MANDATE_REF,principal_ref:'principal:jhn',limits:{max_steps:50}});
 const funded=await createJohnDailyNativePoolIssuer({store,verifyIssuer,vault})();
 assert.equal(funded.ok,true,JSON.stringify(funded));
 const native=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:funded.budget_id,require_authority_grant:true});
 const resolver=createCloudflarePublicEmbeddingHost({store,verifyIssuer,openIndex,backgroundGate:()=>backgroundGate(),getVault:async()=>{leases++;return vault;},fetchImpl:async(url,opts)=>{
   if(opts.method==='GET')return Response.json({success:true,result:url.endsWith('/tokens/verify')?{status:'active'}:url.endsWith('/subscriptions')?[]:{configured:true}});
   posts++;
   assert.equal(store.listTopic('execution-budget:'+funded.budget_id).at(-1).event_type,'ExecutionBudgetUsageUnknown');
   if(posts===6){
     assert.deepEqual(JSON.parse(opts.body),{input:['task: search result | query: Question publique nouvelle ?']});
     return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:[{index:0,embedding:Array(768).fill(.2)}],usage:{neurons:.125,prompt_tokens:5}}});
   }
   if(posts===7){
     assert.deepEqual(JSON.parse(opts.body),{input:['title: none | text: bulk fixture 200']});
     return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:[{index:0,embedding:Array(768).fill(.2)}],usage:{neurons:.125,prompt_tokens:5}}});
   }
   if(posts>4){
     const inputs=JSON.parse(opts.body).input;
     assert.equal(inputs.length,32);
     assert.ok(inputs.every((v,i)=>v==='title: none | text: bulk fixture '+i));
     return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:inputs.map((_,i)=>({index:i,embedding:Array(768).fill(.2)})).reverse(),usage:{neurons:.5,prompt_tokens:128}}});
   }
   assert.deepEqual(JSON.parse(opts.body),{input:[posts===1?'title: none | text: public fixture':
     posts===2?'task: search result | query: '+PUBLIC_EMBEDDING_QUERY_FIXTURES['fractavolta-packets']:posts===3?'title: none | text: second public fixture':'title: none | text: third public fixture']});
   return Response.json({success:true,result:{model:CF_EMBEDDING_MODEL,data:[{index:0,embedding:Array(768).fill(.2)}],usage:{neurons:.125,prompt_tokens:5}}});
 }});
 const auth=resolveCallerAuth({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'},{headers:{authorization:'Bearer fixture-token'},meta:{'cogentia.actor':'agent:jhn','cogentia.mandate_ref':STANDING_TRANSPORT_LABEL}});
 const ctx={auth:{...auth,lockers:{private:{read:true,write:true}}},trustedCallerAuth:auth,actor:auth.actor,principal:auth.principal_ref,mandate:auth.mandate_ref,target:'node:fracta2',provider:'unix-process'};
 router=createHostCapabilityRouter({cacheKey:'public-embedding-fixture',providerName:'unix-process',
   missionAuthorityResolver:createCanonicalStandingMissionResolver({store,verifyIssuer}),
   resolveAdmittedRecipe:resolver,
   providerFactory:async()=>({start:async()=>{},invoke:async()=>{ordinary++;return {ok:true,exit_code:0,stdout:'ordinary',stderr:''}}})});
 const call=command=>router.invoke('host.process.run',{command,execution_mode:'normal',timeout_ms:30000},ctx);
 const direct=await resolver({command:publicEmbeddingRecipeCommand([ref]),capability:'host.process.run',target:'node:fracta2',provider:'unix-process',executionMode:'normal',callerAuth:auth,timeoutMs:5000});
 assert.equal((await direct.invoke()).ok,false);
 assert.equal(leases,0);assert.equal(posts,0);
 for(const invalid of ['cogentia-internal public-embedding-v1 invalid',publicEmbeddingRecipeCommand([{chunk_id:2,content_hash:'private_hash'}]),publicEmbeddingRecipeCommand([{...ref,content_hash:'stale_hash'}])]){
  assert.equal((await call(invalid)).ok,false);
 }
 assert.equal(leases,0);assert.equal(posts,0);assert.equal(ordinary,0);
 const result=await call(publicEmbeddingRecipeCommand([ref]));
 const report=JSON.parse(result.stdout);assert.equal(report.ok,true,JSON.stringify(report));assert.equal(report.stored,1);assert.equal(posts,1);
 assert.equal(result.trace.verification.accounting_complete,true);
 assert.equal(native().snapshot().settled[funded.dimension],1250);
 assert.equal(native().snapshot().reserved[funded.dimension]??0,0);
 const again=JSON.parse((await call(publicEmbeddingRecipeCommand([ref]))).stdout);
 assert.equal(again.ok,true);assert.equal(again.reused,1);assert.equal(posts,1);assert.equal(leases,1);
 const after=openIndex();
 try{
  assert.equal(after.prepare('SELECT count(*) n FROM embeddings').get().n,2);
  assert.equal(after.prepare("SELECT embedding FROM embeddings WHERE provider='openai'").get().embedding,'[0.1,0.2]');
  assert.equal(after.prepare("SELECT policy FROM embeddings WHERE provider='cloudflare'").get().policy,CF_EMBEDDING_POLICY);
 }finally{after.close();}
 const query=await call('cogentia-internal public-embedding-query-v1 fractavolta-packets');
 const q=JSON.parse(query.stdout);assert.equal(q.ok,true,JSON.stringify(q));assert.equal(q.cached,true);assert.equal(posts,2);
 const q2=JSON.parse((await call('cogentia-internal public-embedding-query-v1 fractavolta-packets')).stdout);
 assert.equal(q2.reused,1);assert.equal(posts,2);
 assert.equal((await call('cogentia-internal public-embedding-query-v1 private-text')).ok,false);assert.equal(posts,2);
 const fill=JSON.parse((await call('cogentia-internal public-embedding-fill-v1 {"repo":"fixture","max_batches":2}')).stdout);
 assert.equal(fill.ok,true,JSON.stringify(fill));assert.equal(fill.stored,1);assert.equal(fill.complete_eligible,true);assert.equal(posts,3);
 const finalDb=openIndex();
 try{
  assert.equal(finalDb.prepare('SELECT count(*) n FROM query_embeddings WHERE policy=?').get(CF_EMBEDDING_POLICY).n,1);
  assert.equal(finalDb.prepare("SELECT count(*) n FROM embeddings WHERE provider='cloudflare'").get().n,2);
  assert.equal(finalDb.prepare("SELECT count(*) n FROM embeddings WHERE chunk_id=2").get().n,0);
 }finally{finalDb.close();}
 // Actual scheduled composition, with fixture authority and the same native
 // ledger, router and public provider. A separate public repo is discoverable
 // without any new task list. The private fixture must remain unembedded.
 const fresh=openIndex();
 try{fresh.prepare('INSERT INTO chunks VALUES(4,?,?,?,?,?,?,1)').run('other','third.md','public_hash_4',1,1,'third public fixture');}finally{fresh.close();}
 let checks=0,closed=0;
 const env={COGENTIA_SLEEP_EMBEDDINGS_ENABLED:'1',COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'};
 const scheduled=()=>runConfiguredEmbeddings({env,maxWallTimeMs:30000,isIdle:()=>++checks<4,hasDisk:()=>true,
  openRuntime:async(_env,opts)=>{backgroundGate=opts.embeddingBackgroundGate;return {enabled:true,extras:{
    missionAuthorityResolver:createCanonicalStandingMissionResolver({store,verifyIssuer}),resolveAdmittedRecipe:resolver,
  },close(){closed++;}};},
  createRouter:async opts=>createHostCapabilityRouter({...opts,providerFactory:async()=>({start:async()=>{},invoke:async()=>{assert.fail('unexpected Unix fallback')}})}),
 });
 const scheduledReceipt=await scheduled();
 assert.equal(scheduledReceipt.status,'deferred',JSON.stringify(scheduledReceipt));
 assert.equal(scheduledReceipt.code,'foreground_or_system_demand');
 assert.equal(scheduledReceipt.stored,1);
 assert.equal(scheduledReceipt.batches.length,1);
 assert.ok(scheduledReceipt.batches[0].reservation_id);
 for(const k of ['selection','source_load','pool_resolution','persistence','batch']){
   const v=scheduledReceipt.batches[0].performance[k];
   assert.ok(Number.isFinite(v.node_cpu_ms)&&v.node_cpu_ms>=0);
   assert.ok(Number.isFinite(v.wall_ms)&&v.wall_ms>=0);
 }
 assert.equal(posts,4);
 assert.equal(closed,1);
 // Fresh invocation resumes from the durable index and does not replay the POST.
 checks=0;
 const resumed=await scheduled();
 assert.equal(resumed.status,'completed',JSON.stringify(resumed));
 assert.equal(resumed.complete_eligible,true);
 assert.equal(resumed.stored,0);
 assert.equal(posts,4);
 assert.equal(closed,2);
 const finished=openIndex();
 try{assert.equal(finished.prepare("SELECT count(*) n FROM embeddings WHERE provider='cloudflare'").get().n,3);
  assert.equal(finished.prepare("SELECT count(*) n FROM embeddings WHERE chunk_id=2").get().n,0);
 }finally{finished.close();}
 // Bulk qualification shares the same guarded transport, quota and replay
 // semantics. Invalid size is refused without opening the provider.
 const bulkDb=openIndex();
 try{for(let i=0;i<32;i++)bulkDb.prepare('INSERT INTO chunks VALUES(?,?,?,?,?,?,?,1)').run(100+i,'bulk','bulk.md','bulk_hash_'+i,1,1,'bulk fixture '+i);}finally{bulkDb.close();}
 const invalidSize=await call('cogentia-internal public-embedding-fill-v1 {"repo":"bulk","max_batches":1,"batch_size":129}');
 assert.equal(invalidSize.ok,false);assert.equal(posts,4);
 backgroundGate=()=>null;
 const bulkCommand='cogentia-internal public-embedding-fill-v1 {"repo":"bulk","max_batches":1,"batch_size":32}';
 const bulk=JSON.parse((await call(bulkCommand)).stdout);
 assert.equal(bulk.ok,true,JSON.stringify(bulk));assert.equal(bulk.stored,32);assert.equal(bulk.batch_size,32);assert.equal(posts,5);
 assert.equal(native().snapshot().reserved[funded.dimension]??0,0);
 const replay=JSON.parse((await call(bulkCommand)).stdout);
 assert.equal(replay.complete_eligible,true);assert.equal(replay.stored,0);assert.equal(posts,5);
 const schema=openIndex();
 try{
  for(const name of ['title','heading_path','role','visibility','public_presence','github_url'])
    schema.exec("ALTER TABLE chunks ADD COLUMN "+name+" TEXT DEFAULT ''");
  schema.exec("CREATE TABLE index_state(key TEXT PRIMARY KEY,value TEXT); INSERT INTO index_state VALUES('index_hash','fixture-revision')");
 }finally{schema.close()}
 const searchCommand=a=>'cogentia-internal public-embedding-search-v1 '+JSON.stringify(a);
 const args={query:'  Question   publique nouvelle ? ',disclosure:'public',repo:'fixture',limit:2};
 for(const invalid of [{...args,disclosure:'private'},{...args,disclosure:undefined},{...args,repo:'missing'}, {...args,limit:21},{...args,query:'a'.repeat(2001)}]){
  assert.equal((await call(searchCommand(invalid))).ok,false);
 }
 assert.equal(posts,5);
 const ranked=await call(searchCommand(args)),r=JSON.parse(ranked.stdout);
 assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.examined,2);
 assert.equal(r.eligible_chunks,2);assert.equal(r.coverage_complete,true);
 assert.equal(r.results.length,2);assert.ok(r.results.every(x=>x.repo==='fixture'&&x.path!=='private.md'&&x.fragment_id));
 assert.equal(r.reused,0);assert.equal(posts,6);assert.equal(ranked.trace.verification.accounting_complete,true);
 const repeated=JSON.parse((await call(searchCommand({...args,query:'Question publique nouvelle ?'}))).stdout);
 assert.equal(repeated.ok,true);assert.equal(repeated.reused,1);assert.equal(posts,6);
 assert.deepEqual(repeated.results,r.results);
 // Ordinary MCP operation must reuse this same router and caller identity.
 const core=createMcpCore({COGENTIA_MCP_VIEW:'public'},{
   hostRouter:router,resolveAdmittedRecipe:resolver,
   missionAuthorityResolver:createCanonicalStandingMissionResolver({store,verifyIssuer})});
 await assert.rejects(core.callTool('cogentia_semantic_search',args),/tier_forbidden/);
 const forged=await core.callTool('cogentia_semantic_search',args,{auth:{...auth}});
 assert.equal(forged.error,'semantic_search_authority_required');
 const bad=await core.callTool('cogentia_semantic_search',{...args,disclosure:'private'},{auth});
 assert.equal(bad.error,'invalid_public_semantic_search');
 const surfaced=await core.callTool('cogentia_semantic_search',args,{auth});
 assert.equal(surfaced.ok,true,JSON.stringify(surfaced));assert.equal(surfaced.reused,1);
 assert.equal(surfaced.trace.verification.accounting_complete,true);
 assert.deepEqual(surfaced.results,r.results);assert.equal(posts,6);
 // An actual early host exception must be distinguishable from a malformed receipt.
 indexFault=Object.assign(new Error('secret fixture'),{code:'ERR_SQLITE_ERROR',errcode:5});
 const failed=await call(bulkCommand),fr=JSON.parse(failed.stdout);
 assert.equal(fr.code,'public_embedding_runtime_error');assert.equal(fr.outcome,'uncertain');
 assert.deepEqual(fr.diagnostic,{phase:'index_open',exception_kind:'Error',error_code:'ERR_SQLITE_ERROR',sqlite_errcode:5});
 assert.equal(fr.stored,undefined);assert.doesNotMatch(failed.stdout,/secret fixture/);
 assert.equal(failed.trace.verification.accounting_complete,true);indexFault=null;
 // Failure after the first completed batch: use a reused fixture via a newly
 // added public chunk and a provider fixture that admits one additional POST.
 const more=openIndex();try{more.prepare('INSERT INTO chunks(id,repo,path,content_hash,start_line,end_line,text,searchable_public) VALUES(?,?,?,?,?,?,?,1)').run(200,'bulk','bulk.md','bulk_hash_200',1,1,'bulk fixture 200');}finally{more.close();}
 let gateCalls=0;backgroundGate=()=>{if(++gateCalls===2)throw new TypeError('secret fixture');return null;};
 const interrupted=await call('cogentia-internal public-embedding-fill-v1 {"repo":"bulk","max_batches":2,"batch_size":1}');
 const ir=JSON.parse(interrupted.stdout);assert.equal(ir.code,'public_embedding_runtime_error');assert.equal(ir.outcome,'uncertain');
 assert.equal(ir.stored,1);assert.equal(ir.batches.length,1);assert.equal(ir.batches[0].stored,1);
 assert.equal(ir.diagnostic.phase,'batch_gate');assert.doesNotMatch(interrupted.stdout,/secret fixture/);
 backgroundGate=()=>null;
 assert.equal((await call('printf ordinary')).stdout,'ordinary');assert.equal(ordinary,1);
 assert.equal(store.auditCommitments().ok,true);
 }finally{await router?.stop();store.close();rmSync(dir,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createContinuationSqliteRepository} from '../scripts/lib/continuation-sqlite-repository.mjs';
import {emitContinuationRecord} from '../scripts/lib/continuation-emitter.mjs';
import {observeWork} from '../scripts/lib/work-observation.js';
import {createMcpCore,transportFromHttpRequest} from '../scripts/lib/cogentia-mcp-core.js';
import {createJhnConsentHttpHandler} from '../scripts/lib/jhn-consent-http-handler.js';

const principal_ref='principal:jhn',agent='agent:jhn',child='agent:fixture';
const auth={lockers:{private:{read:true}}},clean=({generated_at,...r})=>r;
test('addressed judgments are existing continuations; Core, CLI, HTTP and MCP agree',async()=>{
 const root=mkdtempSync(join(tmpdir(),'judgment-notebook-')),continuationsPath=join(root,'c.sqlite');
 const repo=createContinuationSqliteRepository({registryRoot:root,dbPath:continuationsPath});
 try{
  let seq=0;
  const adapter={loadContinuations:()=>repo.list(),findActiveByDedupeKey:(_,key)=>repo.findActiveByDedupeKey(key),
   saveContinuation:(_,r)=>repo.save(r),continuationPath:(_,id)=>id,continuationId:()=>('ctn_fixture_'+(++seq))};
  const ctx={configPath:join(root,'registry.json')};
  const emit=(overrides={})=>emitContinuationRecord(ctx,{kind:'judgment',question:'Which option?',
    principal_ref,requested_by_ref:agent,addressed_to:principal_ref,visibility:'restricted',
    context:{private:'NEVER_SHOW'},...overrides},adapter).continuation;
  const direct=emit({dedupe_key:'direct'});
  assert.equal(emit({dedupe_key:'direct'}).id,direct.id);
  assert.throws(()=>emit({dedupe_key:'direct',question:'Different?'}),/dedupe_conflict/);
  assert.deepEqual(direct.required_capabilities,['human.judgment']);
  assert.throws(()=>emit({addressed_to:'principal:other'}),/invalid_judgment_address/);
  const delegated=emit({requested_by_ref:child,addressed_to:agent});
  const answered=emit({question:'Answered?'});
  answered.status='resolved';answered.resolution={decision:'done'};repo.save(answered);
  emit({principal_ref:'principal:other',requested_by_ref:'agent:other',addressed_to:'principal:other'});
  emitContinuationRecord(ctx,{kind:'judgment',question:'Legacy unaddressed',result_recipient:{address:principal_ref}},adapter);
  const base={continuationsPath,notebook:'judgment',principal_ref,identity_ref:principal_ref,limit:12};
  const get=opts=>observeWork({...base,...opts},auth);
  const expected=await get({});
  assert.equal(expected.total,1);
  assert.equal(expected.items[0].continuation_id,direct.id);
  assert.equal(expected.items[0].judgment.return_ref,direct.return_contract.result_ref);
  assert.equal(expected.coverage.unaddressed_live_continuations,1);
  assert.equal((await get({identity_ref:agent})).items[0].continuation_id,delegated.id);
  assert.ok(!JSON.stringify(expected).includes('NEVER_SHOW'));
  const missing=join(root,'absent.sqlite');
  assert.equal((await get({continuationsPath:missing})).total,null);
  assert.equal(existsSync(missing),false);
  await assert.rejects(()=>observeWork(base,{lockers:{private:{read:false}}}),e=>e.error_class==='tier_forbidden');
  const cli=JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js','work','list','--principal',principal_ref,
    '--notebook','judgment','--limit','12','--continuations-store',continuationsPath,'--json'],
    {cwd:new URL('../',import.meta.url),encoding:'utf8'}));
  assert.deepEqual(clean(cli),clean(expected));
  const origin='https://fixture.example';
  const handler=createJhnConsentHttpHandler({origin,workflow:{inspect(){},decide(){},authenticate:async({session})=>
    ({ok:true,authenticated:session.accessToken==='fixture-owner',principal_ref})},workObservation:args=>get(args)});
  const url=origin+'/api/cop/principal-consent/work-observation?notebook=judgment';
  assert.equal((await handler(new Request(url))).status,401);
  const res=await handler(new Request(url,{headers:{authorization:'Bearer fixture-owner'}}));
  assert.equal(res.status,200);assert.deepEqual(clean(await res.json()),clean(expected));
  const mcp=createMcpCore({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token',
    COGENTIA_JHN_WORK_COMMISSION_STORE:join(root,'unused-work'),COGENTIA_JHN_CANONICAL_STORE_PATH:join(root,'unused-root'),
    COGENTIA_CONTINUATIONS_DB:continuationsPath});
  const message={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'cogentia_work_observe',
    arguments:{notebook:'judgment',identity_ref:principal_ref,limit:12}}};
  const transport=transportFromHttpRequest({headers:{authorization:'Bearer fixture-token','x-cogentia-actor':'agent:jhn'}});
  const answer=await mcp.handleJsonRpc(message,transport);
  assert.equal(answer.result.isError??false,false,JSON.stringify(answer));
  assert.deepEqual(clean(answer.result.structuredContent.data),clean(expected));
  assert.equal((await mcp.handleJsonRpc(message,transportFromHttpRequest({headers:{}}))).result.isError,true);
  direct.status='resolved';direct.resolution={decision:'chosen'};repo.save(direct);
  assert.equal((await get({})).total,0);
  assert.equal(repo.load(direct.id).resolution.decision,'chosen');
 }finally{repo.close();rmSync(root,{recursive:true,force:true});}
});

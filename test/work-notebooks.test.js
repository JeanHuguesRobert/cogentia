import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createSqliteCopEventStore} from '../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {declareLogicalAgent} from '../../inseme/packages/cop-core/src/logical-agent-composition.js';
import {assignPacketWork} from '../../inseme/packages/cop-core/src/packet-work-assignment.js';
import {observeWork} from '../scripts/lib/work-observation.js';
import {cpsWorkControl} from '../scripts/lib/cps-work-control.js';
import {createMcpCore,transportFromHttpRequest} from '../scripts/lib/cogentia-mcp-core.js';
import {createJhnConsentHttpHandler} from '../scripts/lib/jhn-consent-http-handler.js';

const principal_ref='principal:jhn',agent='agent:jhn',child='agent:jhn:chatgpt';
const auth={lockers:{private:{read:true}}};
const clean=({generated_at,...rest})=>rest.participation?{...rest,participation:{...rest.participation,
 handlers:rest.participation.handlers.map(({signal_age_seconds,...h})=>h)}}:rest;
const root=new URL('../',import.meta.url);
test('same canonical notebooks through CLI, core, authenticated HTTP and MCP; no new state',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'work-notebooks-')),workPath=join(dir,'work.sqlite'),rootPath=join(dir,'root.sqlite');
 const previousEnv={COGENTIA_GH_EXEC:process.env.COGENTIA_GH_EXEC,COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS:process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS};
 try{
  const w=createSqliteCopEventStore(workPath),r=createSqliteCopEventStore(rootPath);
  const add=(n,{commissioner=principal_ref,responsible=agent,status='active',principal=principal_ref,visibility='restricted',assigned=true}={})=>{
   const packet='packet:pkt-mcp-00000000-0000-5000-8000-'+String(n).padStart(12,'0');
   const event=(phase,extra={})=>{
    const a=w.append({topic_id:packet,event_type:'cop.event/v1',actor_id:agent,subject_ref:packet,
      visibility:'restricted',epistemic_status:'observed',idempotency_key:'fixture:'+n+':'+phase,
      payload:{profile:'cogentia.mcp-tasks-cop-pilot/v1',phase,...extra}});
    assert.equal(a.ok,true,JSON.stringify(a));
   };
   event('created',{createdAt:'2026-12-18T10:00:'+String(n).padStart(2,'0')+'Z',
     args:{request:{purpose:'Fixture '+n,work_ref:'https://github.com/a/b/issues/'+(n===2?1:n),secret:'NEVER'}},
     access_context:{schema:'cogentia.work-commissioning/v1',principal_ref:principal,delivery:{visibility}}});
   if(assigned)assert.equal(assignPacketWork(w,{packet_ref:packet,assignment_id:'fixture',responsible_agent_ref:responsible,
     ...(commissioner.startsWith('agent:')?{commissioned_by_agent_ref:commissioner}:{commissioned_by_principal_ref:commissioner})}).ok,true);
   if(status==='completed')event('completed',{result:{work_complete:true,postcondition_status:'agent_assessed'}});
   if(status==='blocked')event('completed',{result:{work_complete:false,packet_status:'blocked',postcondition_status:'agent_assessed'}});
   if(status==='cancelled')event('cancelled');
   return packet;
  };
  const direct=add(1),delegated=add(2,{commissioner:agent,responsible:child}),completed=add(3,{status:'completed'}),
    blocked=add(4,{status:'blocked'});add(5,{status:'cancelled'});add(6,{principal:'principal:other',commissioner:'principal:other'});add(7,{visibility:'sealed'});add(8,{assigned:false});
  for(const [agent_ref,twin_root_ref] of [[child,'twin:jhn'],['agent:foreign','twin:foreign']]){
   const declared=declareLogicalAgent(r,{agent_ref,twin_root_ref,profile_ref:'profile:fixture',
     member_of:[twin_root_ref],reports_to:agent,issued_by_ref:agent,declaration_id:'fixture-declare'});
   assert.equal(declared.ok,true,JSON.stringify(declared));
  }
  w.close();r.close();
  const base={workPath,rootPath,principal_ref,identity_ref:principal_ref,notebook:'orders',limit:12};
  const get=opts=>observeWork({...base,...opts},auth);
  const expected=await get({});
  assert.deepEqual(expected.items.map(x=>x.packet_ref),[blocked,direct]);
  assert.equal(expected.coverage.unverified_assignment_count,1);
  assert.equal(expected.coverage.all_cps_packets,false);
  assert.deepEqual((await get({identity_ref:agent,notebook:'orders'})).items.map(x=>x.packet_ref),[delegated]);
  assert.deepEqual((await get({identity_ref:agent,notebook:'work'})).items.map(x=>x.packet_ref),[blocked,direct]);
  assert.deepEqual((await get({notebook:'results'})).items.map(x=>x.packet_ref),[completed]);
  assert.equal((await get({limit:1})).total,2);
  assert.equal((await get({limit:1})).items[0].packet_ref,blocked);
  assert.ok(!JSON.stringify(expected).includes('NEVER'));
  await assert.rejects(()=>observeWork(base,{lockers:{private:{read:false}}}),e=>e.error_class==='tier_forbidden');
  const cli=JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js','work','list','--principal',principal_ref,
    '--notebook','orders','--limit','12','--work-store',workPath,'--root-store',rootPath,'--json'],{cwd:root,encoding:'utf8'}));
  assert.deepEqual(clean(cli),clean(expected));
  const origin='https://fixture.example';
  const handler=createJhnConsentHttpHandler({origin,workflow:{inspect(){},decide(){},authenticate:async({session})=>
    ({ok:true,authenticated:session.accessToken==='fixture-owner',principal_ref})},
    workObservation:args=>get(args)});
  const url=origin+'/api/cop/principal-consent/work-observation?notebook=orders';
  assert.equal((await handler(new Request(url))).status,401);
  assert.equal((await handler(new Request(url+'&identity_ref=agent:jhn',{headers:{authorization:'Bearer fixture-owner'}}))).status,405);
  const res=await handler(new Request(url,{headers:{authorization:'Bearer fixture-owner'}}));
  assert.equal(res.status,200);assert.deepEqual(clean(await res.json()),clean(expected));
  const mcp=createMcpCore({COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token',
    COGENTIA_JHN_WORK_COMMISSION_STORE:workPath,COGENTIA_JHN_CANONICAL_STORE_PATH:rootPath});
  const message={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'cogentia_work_observe',
    arguments:{notebook:'orders',identity_ref:principal_ref,limit:12}}};
  const transport=transportFromHttpRequest({headers:{authorization:'Bearer fixture-token','x-cogentia-actor':'agent:jhn'}});
  const answer=await mcp.handleJsonRpc(message,transport);
  assert.equal(answer.result.isError??false,false,JSON.stringify(answer));
  assert.deepEqual(clean(answer.result.structuredContent.data),clean(expected));
  const source_ref='https://github.com/a/b/issues/1';
  const issue={url:source_ref,state:'OPEN',number:1,comments:[]};
  const handlerInstanceRef='handler:00000000-0000-4000-8000-000000000001';
  cpsWorkControl({op:'resume',ref:source_ref,issue,participate:true,handlerInstanceRef,scope:'read fixture',
    writeComment:(_,body)=>{issue.comments.push({body,createdAt:'2026-12-18T10:00:00Z',url:source_ref+'#issuecomment-1'});return true;}});
  const fixture=join(dir,'gh-fixture.cjs');
  writeFileSync(fixture,'if(JSON.stringify(process.argv.slice(2))!==JSON.stringify(["issue","view","1","--repo","a/b","--json","number,title,state,url,updatedAt,comments"]))process.exit(2);process.stdout.write('+JSON.stringify(JSON.stringify(issue))+');');
  process.env.COGENTIA_GH_EXEC=JSON.stringify([process.execPath,fixture]);
  process.env.COGENTIA_GUIDE_ISSUE_LOOKUP_REPOS='a/b';
  const inspect=await observeWork({workPath,rootPath,principal_ref,source_ref,limit:12},auth);
  assert.equal(inspect.lookup_status,'multiple_matches');
  assert.deepEqual(inspect.items.map(x=>x.packet_ref),[delegated,direct]);
  assert.equal(inspect.participation.status,'declarations_observed');
  assert.equal(inspect.participation.handlers[0].handler_instance_ref,handlerInstanceRef);
  assert.equal(inspect.participation.handlers[0].last_declared_status,'participating');
  assert.equal(inspect.participation.handler_presence,'unknown');
  const cliInspect=JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js','work','inspect','a/b#1','--principal',principal_ref,'--limit','12','--work-store',workPath,'--root-store',rootPath,'--json'],{cwd:root,encoding:'utf8'}));
  assert.deepEqual(clean(cliInspect),clean(inspect));
  const mcpInspect=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:{source_ref,limit:12}}},transport);
  assert.equal(mcpInspect.result.isError??false,false,JSON.stringify(mcpInspect));
  assert.deepEqual(clean(mcpInspect.result.structuredContent.data),clean(inspect));
  await assert.rejects(()=>observeWork({...base,source_ref,notebook:'judgment'},auth),/invalid_work_source_scope/);
  const mixed=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:{source_ref,notebook:'orders'}}},transport);
  assert.equal(mixed.result.isError,true);
  const denied=await mcp.handleJsonRpc(message,transportFromHttpRequest({headers:{}}));
  assert.equal(denied.result.isError,true);
  const memberArgs={notebook:'work',identity_ref:child,limit:12};
  const member=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:memberArgs}},transport);
  assert.equal(member.result.isError??false,false,JSON.stringify(member));
  assert.deepEqual(member.result.structuredContent.data.items.map(x=>x.packet_ref),[delegated]);
  assert.deepEqual(clean(member.result.structuredContent.data),clean(await get(memberArgs)));
  for(const identity_ref of ['agent:unknown','agent:foreign','principal:other']){
   const foreign=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:{...memberArgs,identity_ref}}},transport);
   assert.equal(foreign.result.isError,true);
  }
  const memberSource=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:{source_ref,identity_ref:child}}},transport);
  assert.equal(memberSource.result.isError,true);
  const noAuthMember=await mcp.handleJsonRpc({...message,params:{...message.params,arguments:memberArgs}},transportFromHttpRequest({headers:{}}));
  assert.equal(noAuthMember.result.isError,true);
 }finally{
  for(const [k,v] of Object.entries(previousEnv)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  rmSync(dir,{recursive:true,force:true});
 }
});

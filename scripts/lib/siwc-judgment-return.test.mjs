// Cross-repository Reality fixture: native Magistral offer, canonical COP
// journal and existing CPS pull/return seam. No real account or provider call.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {observeSiwcJudgmentOffers} from '../../../inseme/packages/magistral/src/siwc-judgment.js';
import {createSiwcGovernedJudgment} from '../../../inseme/packages/magistral/pilots/siwc-local/governed-judgment.mjs';
import {createContinuationJudgmentHandler} from './continuation-judgment-handler.mjs';
import {packetRelateJudgmentRequest} from './packet-relate-judgment.js';
import {pullReadyContinuations} from './continuation-pull.js';

test('semantic Judgment crosses existing CPS pull and returns once under COP after restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'siwc-cps-')),file=join(dir,'cop.sqlite');let store=createSqliteCopEventStore(file),calls=0;
 const model='gpt-5.6-luna',id='fixture-siwc-relation',topic='continuation:'+id;
 const identity={principal_ref:'principal:fixture',logical_agent_ref:'agent:fixture',mandate_ref:'mandate:fixture',version_pin:'v1',topic_id:topic};
 const ref='https://github.com/fixture/repo/issues/42';
 const proposal=packetRelateJudgmentRequest({protocol:'cogentia.packet_relation_proposal.v1',candidates:[{reference:ref,title:'Fixture',evidence:[{ref,text:'Relevant but inconclusive evidence'}]}]}, {input:'Does this work depend on the fixture?'});
 const request={input:JSON.stringify({question:proposal.question,context:proposal.context,expected_response:proposal.expected_response})};
 const choice={decision:'needs_evidence',reason:'The relation is not established',relations:[{reference:ref,relation:'needs_evidence',reason:'Inconclusive evidence',evidence_refs:[ref]}]};
 const client={getSession:async()=>({status:'connected',sharing:true}),listModels:async()=>[{slug:model}],async streamResponse(o){calls++;assert.equal(o.model,model);assert.equal(o.input,request.input);o.onCompleted({status:'completed',model,responseId:'resp_fixture',usage:{total_tokens:2373}});return {text:JSON.stringify(choice)}}};
 try{
  recordMandateDeclaration(store,{mandate_id:identity.mandate_ref,version:'v1',principal_ref:identity.principal_ref,logical_agent_ref:identity.logical_agent_ref,scope:{allowed_actions:['host.process.run']}});
  recordExecutionBudgetGrant(store,{budget_id:'fixture-budget',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{max_steps:2}});
  const {offers}=await observeSiwcJudgmentOffers({client,qualifiedModels:[model]});
  const ledger=()=>createEventSourcedExecutionBudgetLedger({store,budget_id:'fixture-budget',require_authority_grant:true});
  const resolve=createContinuationJudgmentHandler({requiredCapability:'semantic_judgment',loadRequest:async()=>request,
   invokeAdmitted:async({binding,request})=>createSiwcGovernedJudgment({store,ledger:ledger(),identity,client,offers,
    verifyAdmission:async i=>binding.authorization_ref==='fixture:approved'&&i.packet_ref===binding.packet_ref,
    decodeJudgment:c=>{const parsed=JSON.parse(c.message.content);assert.deepEqual(parsed,choice);return parsed;}})({packet_ref:binding.packet_ref,attempt_ref:binding.authorization_ref,requirement_ref:'continuation:'+binding.continuation_id,model,request}),
   persistResult:async r=>{
    const trace=store.listTopic(topic).find(e=>'cop:event:'+e.event_id===r.receipt_ref&&e.payload.kind==='Trace');
    assert.equal(trace.payload.effect.result_hash,r.result_hash);
    const saved=store.append({topic_id:topic,event_type:'cop.event/v1',actor_id:'test:judgment',subject_ref:topic,visibility:'restricted',epistemic_status:'observed',idempotency_key:'fixture:siwc-return',payload:{profile:'test.judgment-result/v1',...r}});
    return {ok:saved.ok,result_hash:r.result_hash,receipt_ref:r.receipt_ref};
   }});
  const c={id,version:1,status:'active',created_at:'2026-12-31T12:00:00Z',resumeTo:'semantic_judgment',required_capabilities:['semantic_judgment']};
  const pull=granted=>pullReadyContinuations({store,continuations:[c],handlers:[{id:'handler:siwc',node:'fracta2',available:true,capabilities:['semantic_judgment']}],node:'fracta2',admit:async()=>({granted,authorization_ref:'fixture:approved'}),handlerResolver:resolve});
  assert.equal((await pull(false)).work_executed,0);assert.equal(calls,0);
  const first=await pull(true);assert.equal(first.work_executed,1,JSON.stringify(first));assert.equal(calls,1);
  store.close();store=createSqliteCopEventStore(file);
  assert.equal((await pull(true)).work_executed,0);assert.equal(calls,1);
  const returns=store.listTopic(topic).filter(e=>e.payload?.profile==='test.judgment-result/v1');assert.equal(returns.length,1);assert.deepEqual(returns[0].payload.choice,choice);
  assert.equal(ledger().snapshot().settled.max_steps,1);assert.ok(store.auditCommitments().ok);
 }finally{store.close();rmSync(dir,{recursive:true,force:true})}
});

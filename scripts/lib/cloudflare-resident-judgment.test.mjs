import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {recordMandateDeclaration} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {recordExecutionBudgetGrant,createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {CF_FREE_CHAT_NODE,CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {cloudflarePoolDimension} from './cloudflare-native-pool.mjs';
const lib=resolve(fileURLToPath(new URL('.',import.meta.url)));
const inseme=resolve(lib,'../../../inseme');
const mag=join(inseme,'packages/magistral');
const cop=join(inseme,'packages/cop-core/src');
const uri=p=>JSON.stringify(pathToFileURL(p).href);
const identity={principal_ref:'principal:fixture',logical_agent_ref:'agent:fixture',mandate_ref:'mandate:fixture',version_pin:'v1'};
const account='a'.repeat(32);
const request=id=>({messages:[{role:'user',content:'Synthetic public request '+id}],
 tools:[{type:'function',function:{name:'observe',description:'Synthetic observation',parameters:{type:'object'}}}],tool_choice:'auto',max_tokens:256});
async function freePort(){
 const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');
 const p=s.address().port;await new Promise(r=>s.close(r));return p;
}

test('resident Deno HTTP Judgment, existing COP gate, measured durable receipt and cross-restart replay', {timeout:40000},async()=>{
 const cwd=mkdtempSync(join(tmpdir(),'resident-cop-judgment-')),db=join(cwd,'cop.sqlite'),script=join(cwd,'pilot.mjs');
 const dimension=cloudflarePoolDimension(account,Math.floor(Date.now()/86400000)*86400000),token='fixture-service-token';
 const store=createSqliteCopEventStore(db,{guardBudgetHistory:true});
 try {
  assert.equal(recordMandateDeclaration(store,{mandate_id:identity.mandate_ref,version:'v1',principal_ref:identity.principal_ref,
    logical_agent_ref:identity.logical_agent_ref,scope:{allowed_actions:['host.process.run'],
      standing_operations:[{profile:'host.process-general/v1',capability:'host.process.run',target:'node:fracta2',provider:'unix-process',execution_mode:'normal'}]}}).ok,true);
  assert.equal(recordExecutionBudgetGrant(store,{budget_id:'fixture-budget',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{max_steps:3}}).ok,true);
  assert.equal(recordExecutionBudgetGrant(store,{budget_id:'fixture-native',mandate_ref:identity.mandate_ref,principal_ref:identity.principal_ref,limits:{[dimension]:1000000}}).ok,true);
 } finally{store.close()}
 // Trusted test composition, no production identity, signing key or provider credential.
 writeFileSync(script,`
import {boot} from ${uri(join(mag,'pilots/reference-js/src/main.js'))};
import {createSqliteCopEventStore} from ${uri(join(cop,'sqlite-cop-event-store.js'))};
import {createEventSourcedExecutionBudgetLedger} from ${uri(join(cop,'execution-budget.js'))};
import {hashPayload} from ${uri(join(cop,'cop-event-envelope.js'))};
import {createCloudflareFreeCopOperation} from ${uri(join(lib,'cloudflare-free-judgment-cop.mjs'))};
import {cloudflareQuantity} from ${uri(join(lib,'cloudflare-native-pool.mjs'))};
const identity=${JSON.stringify(identity)},dimension=${JSON.stringify(dimension)},account=${JSON.stringify(account)};
const store=createSqliteCopEventStore("cop.sqlite",{guardBudgetHistory:true});
const ledger=id=>createEventSourcedExecutionBudgetLedger({store,budget_id:id,require_authority_grant:true});
const expected=${JSON.stringify({a:request('a'),b:request('b')})};
await boot({resolveNativeOperation:async ({request,httpRequest})=>{
 const id=httpRequest.headers.get("x-fixture-admission");
 if(!Object.hasOwn(expected,id)||hashPayload(expected[id])!==hashPayload(request))return null;
 const signal=AbortSignal.timeout(10000);
 return createCloudflareFreeCopOperation({store,authorityStore:store,ledger:ledger("fixture-budget"),identity,
  packet_id:"fixture-packet",attempt_ref:"fixture:"+id,
  verifyAdmission:async input=>input.attempt_ref==="fixture:"+id&&input.request_hash===hashPayload(expected[id]),
  vault:{withSecret:async(ref,fn)=>fn(ref.endsWith("api_key")?"fixture-provider-token":account)},
  nativePool:{store,ledger:ledger("fixture-native"),dimension,reserveQuantity:cloudflareQuantity(10),verifyAdmission:async input=>input.attempt_ref==="fixture:"+id},
  signal,fetchImpl:async(url,opts)=>{
   if(opts.method==="GET")return Response.json({success:true,result:url.endsWith("/tokens/verify")?{status:"active"}:url.endsWith("/subscriptions")?[]:{configured:true}});
   const req=JSON.parse(opts.body);
   if(req.messages[0].content!==expected[id].messages[0].content)throw Error("wrong dispatch");
   if(store.listTopic("execution-budget:fixture-native").at(-1).event_type!=="ExecutionBudgetUsageUnknown")throw Error("missing pre-dispatch reservation");
   await Deno.writeTextFile("posts.ndjson",JSON.stringify({id,pid:Deno.pid})+"\\n",{append:true});
   return Response.json({choices:[{finish_reason:"tool_calls",message:{content:null,tool_calls:[{id:"fixture",type:"function",function:{name:"observe",arguments:"{}"}}]}}],usage:{neurons:4.8078,prompt_tokens:166,completion_tokens:107,total_tokens:273}});
  }});
}});
`);
 async function withPilot(fn){
  const port=await freePort();
  const child=spawn('deno',['run','--no-lock','--config',join(mag,'deno.json'),'--allow-read','--allow-write='+cwd,'--allow-env','--allow-net=127.0.0.1:'+port,script],
    {cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME,DENO_DIR:process.env.DENO_DIR||join(process.env.HOME,'.cache/deno')},stdio:['pipe','pipe','pipe']});
  let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  const done=once(child,'close');child.stdin.end(JSON.stringify({runtime:{host:'127.0.0.1',port},input:{map:[{...CF_FREE_CHAT_NODE},{id:'paid',tier:'fallback',model:'paid',url:'https://paid.invalid'}]},secrets:{MAGISTRAL_API_KEY:token}}));
  try{
   for(let i=0;i<100&&!output.includes('MAGISTRAL_READY');i++){if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,100))}
   assert.ok(output.includes('MAGISTRAL_READY'),output);
   const submit=(id,input=request(id))=>fetch('http://127.0.0.1:'+port+'/v1/chat/completions',{method:'POST',
    headers:{'content-type':'application/json',authorization:'Bearer '+token,'x-fixture-admission':id},
    body:JSON.stringify({model:'cloudflare-free',stream:false,...input})});
   return await fn(submit,child.pid);
  }finally{child.kill('SIGTERM');await done}
 }
 try{
  const first=await withPilot(async submit=>{
   assert.equal((await submit('a',request('b'))).status,403);
   const res=await submit('a');assert.equal(res.status,200,await res.clone().text());
   const body=await res.json();assert.equal(body.usage.neurons,4.8078);assert.equal(body.model,CF_FREE_CHAT_MODEL);
   assert.equal(res.headers.get('X-COP-Accounting-Receipt'),body._cloudflare_receipt_ref);return body._cloudflare_receipt_ref;
  });
  const second=await withPilot(async submit=>{
   assert.notEqual((await submit('a')).status,200);
   const res=await submit('b');assert.equal(res.status,200,await res.clone().text());
   return (await res.json())._cloudflare_receipt_ref;
  });
  assert.notEqual(first,second);
  const check=createSqliteCopEventStore(db,{guardBudgetHistory:true});
  try{
   for(const receipt of [first,second]){
    const e=check.replay().find(e=>'cop:event:'+e.event_id===receipt);
    assert.equal(e.payload.kind,'Trace');assert.deepEqual(e.payload.resource_assessments[0].quantity,{coefficient:'48078',scale:4,unit:'neurons'});
   }
   assert.equal(createEventSourcedExecutionBudgetLedger({store:check,budget_id:'fixture-budget',require_authority_grant:true}).snapshot().settled.max_steps,2);
   assert.equal(createEventSourcedExecutionBudgetLedger({store:check,budget_id:'fixture-native',require_authority_grant:true}).snapshot().settled[dimension],96156);
   assert.equal(check.auditCommitments().ok,true);
  }finally{check.close()}
 }finally{rmSync(cwd,{recursive:true,force:true})}
});

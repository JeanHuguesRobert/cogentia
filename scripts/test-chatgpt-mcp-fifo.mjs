import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {createHash} from "node:crypto";
import {createPrimitiveContinuationStore} from "./lib/primitive-continuations.mjs";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {createChatgptMcpLifecycle} from "./lib/chatgpt-mcp-lifecycle.mjs";
import {createChatgptMcpFifo} from "./lib/chatgpt-mcp-fifo.mjs";
import {createChatgptOpenAiHttpServer} from "./lib/chatgpt-openai-http.mjs";

const model="chatgpt-browser", browserInstanceId="fracta2-hosted";
const key="test-only-loopback-credential";
const body=(content)=>({model,messages:[{role:"user",content}]});
const turn=(answer,tabId=41)=>({answer,receiptRef:"test:receipt:"+tabId,
  tab:{browserInstanceId,tabId,expectedUrl:"https://chatgpt.com/c/aaaa"}});
const latch=()=>{let open;const ready=new Promise(r=>open=r);return {ready,open};};
async function until(get, testValue){
  const end=Date.now()+2000;
  let x;
  do {x=await get();if(testValue(x))return x;await delay(8);}while(Date.now()<end);
  assert.fail("condition not reached");
}
async function withStore(run){
  const dir=mkdtempSync(join(tmpdir(),"mcp-browser-fifo-"));
  const qs=[];
  const make=opts=>{
    const q=createChatgptMcpFifo({path:join(dir,"queue.sqlite"),browserInstanceId,waitMs:0,tickMs:5,...opts});
    qs.push(q);
    return q;
  };
  try{await run(make,join(dir,"queue.sqlite"));}finally{
    await Promise.allSettled(qs.map(q=>q.stop()));
    rmSync(dir,{recursive:true,force:true});
  }
}

test("two simultaneous HTTP requests share one slot; FIFO survives as the first waits for tab close",()=>withStore(async make=>{
  const closed=latch(), firstClose=latch(), sent=[];
  const q=make({runTurn:async (question)=>{
    sent.push(question);
    assert.ok(sent.length<3);
    return turn(question.includes("premier")?"R1":"R2",40+sent.length);
  },closeTab:async tab=>{
    if(tab.tabId===41){firstClose.open();await closed.ready;}
    return {closedTabId:tab.tabId};
  }});
  const server=createChatgptOpenAiHttpServer({complete:q.complete,key,maxInflight:Infinity});
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const post=async(name,message)=>{
    const res=await fetch("http://127.0.0.1:"+server.address().port+"/v1/chat/completions",
      {method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json","x-client-request-id":name},
      body:JSON.stringify(body(message))});
    return {code:res.status,data:await res.json()};
  };
  try {
    const a=post("a","premier");
    await firstClose.ready;
    const [ra,rb,dup]=await Promise.all([a,post("b","second"),post("b","second")]);
    assert.ok([200,202].includes(ra.code));
    assert.equal(rb.code,202);
    assert.equal(rb.data.state,"queued");
    assert.equal(rb.data.request_id,dup.data.request_id);
    assert.equal((await post("b","modifié")).code,409);
    assert.equal(sent.length,1);
    assert.equal((await post("a","premier")).data.choices[0].message.content,"R1");
    assert.equal(sent.length,1);
    closed.open();
    const done=await until(()=>post("b","second"),r=>r.code===200);
    assert.equal(done.data.choices[0].message.content,"R2");
    assert.equal(done.data._provider.mcp_receipt,"test:receipt:42");
    assert.equal(sent.length,2);
  }finally{closed.open();server.closeAllConnections();await new Promise(r=>server.close(r));}
}));

test("two independent workers sharing SQLite do not overtake and the queue persists",()=>withStore(async make=>{
  const release=latch(), inFirst=latch(), submitted=[];
  const runTurn=async (q)=>{
    submitted.push(q);
    if(q.includes("first")){inFirst.open();await release.ready;}
    return turn(q);
  };
  const opts={runTurn,closeTab:async t=>({closedTabId:t.tabId})};
  const first=make(opts), second=make(opts);
  try{
    await first.complete(body("first"),{client_request_id:"first"});
    await inFirst.ready;
    const b=await second.complete(body("second"),{client_request_id:"second"});
    const c=await second.complete(body("third"),{client_request_id:"third"});
    assert.equal(b.body.state,"queued");
    assert.equal(c.body.state,"queued");
    await second.stop();
    const restarted=make(opts);
    restarted.start();
    assert.equal(restarted.status(b.body.request_id).status,"queued");
    assert.equal(submitted.length,1);
    release.open();
    await until(()=>restarted.status(c.body.request_id),r=>r.status==="done");
    assert.deepEqual(submitted.map(q=>JSON.parse(q.split("\n")[1])[0].content),["first","second","third"]);
  }finally{release.open();}
}));

test("a missing close receipt keeps the answer, holds the slot and never replays after restart",()=>withStore(async make=>{
  let turns=0;
  const opts={maxQueued:1,runTurn:async()=>{turns++;return turn("verified");},
    closeTab:async()=>{throw Error("close_timeout");}};
  const q=make(opts);
  const a=await q.complete(body("A"),{client_request_id:"a"});
  const rid=a.body.request_id??a.body._provider.request_id;
  await until(()=>q.status(rid),r=>r.status==="uncertain");
  assert.equal((await q.complete(body("A"),{client_request_id:"a"})).status,200);
  assert.equal((await q.complete(body("B"),{client_request_id:"b"})).status,202);
  assert.equal((await q.complete(body("C"),{client_request_id:"c"})).status,429);
  await q.stop();
  const restarted=make(opts);
  restarted.start();
  assert.equal((await restarted.complete(body("B"),{client_request_id:"b"})).status,202);
  assert.equal(turns,1);
}));

test("the original HTTP call gets the 504 reason; the next turn waits for timeout cleanup",()=>withStore(async make=>{
  const firstStarted=latch(), firstClosed=latch(), releaseClose=latch(), late=latch();
  let attempts=0, signalSeen;
  const q=make({timeoutMs:45,closeTimeoutMs:1000,waitMs:450,
    runTurn:async (question,{onTab,signal})=>{
      attempts++;
      const first=question.includes("slow");
      const result=turn(first?"late":"next",first?41:42);
      onTab(result.tab);
      if(first){signalSeen=signal;firstStarted.open();await late.ready;}
      return result;
    },
    closeTab:async (tab,{reason})=>{
      if(reason==="timed_out"){firstClosed.open();await releaseClose.ready;}
      return {closedTabId:tab.tabId};
    }});
  const server=createChatgptOpenAiHttpServer({complete:q.complete,key,maxInflight:Infinity});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const post=async(name,message)=>{
    const resp=await fetch("http://127.0.0.1:"+server.address().port+"/v1/chat/completions",
      {method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json","x-client-request-id":name},
      body:JSON.stringify(body(message))});
    return {code:resp.status,data:await resp.json()};
  };
  try{
    const original=post("slow","slow");
    await firstStarted.ready;
    const queued=post("next","next");
    await firstClosed.ready;
    const failed=await original;
    assert.equal(failed.code,504);
    assert.equal(failed.data.error.code,"browser_turn_timeout");
    assert.equal(failed.data.error.timeout_ms,45);
    assert.equal(signalSeen.aborted,true);
    assert.equal(attempts,1);
    releaseClose.open();
    assert.equal((await queued).data.choices[0].message.content,"next");
    late.open();
    assert.deepEqual(await post("slow","slow"),failed);
    assert.equal(attempts,2);
  }finally{releaseClose.open();late.open();server.closeAllConnections();await new Promise(r=>server.close(r));}
}));

test("timeout with an unconfirmed tab keeps a single uncertain slot, but still answers 504",()=>withStore(async make=>{
  const q=make({timeoutMs:20,waitMs:100,runTurn:async()=>new Promise(()=>{}),
    closeTab:async()=>assert.fail("no bound tab to close")});
  const first=await q.complete(body("A"),{client_request_id:"a"});
  assert.equal(first.status,504);
  assert.equal(q.status(first.body.error.request_id).status,"uncertain");
  assert.equal(q.status(first.body.error.request_id).reason,"timeout_tab_unconfirmed");
  const queued=await q.complete(body("B"),{client_request_id:"b"});
  assert.equal(queued.status,202);
  assert.equal(queued.body.state,"queued");
}));

test("colon-bearing request IDs are isolated by browser, even with a legacy colliding row",()=>withStore(async(make,path)=>{
  const old=createPrimitiveContinuationStore(path);
  const oldBrowser="browser:a", legacyRequest="b";
  const requestHash=createHash("sha256").update(JSON.stringify({body:{messages:[{content:"original",role:"user"}],model},legacy:false})).digest("hex");
  const saved=old.create({id:"old-complete",kind:"chatgpt_mcp_turn",
    scope:"chatgpt-mcp-fifo:"+oldBrowser,idempotency_key:"chatgpt-mcp-fifo:browser:a:b",
    request_hash:requestHash,status:"done",body:{answer:"original result",receiptRef:"test:old"}});
  assert.equal(saved.ok,true);
  old.close();
  const runs=[];
  const makeBrowser=id=>make({browserInstanceId:id,
    runTurn:async()=>{runs.push(id);return {...turn(id),tab:{...turn(id).tab,browserInstanceId:id}};},
    closeTab:async tab=>({closedTabId:tab.tabId})});
  const first=makeBrowser(oldBrowser),second=makeBrowser("browser");
  const oldPoll=()=>first.complete(body("original"),{client_request_id:legacyRequest});
  const newPoll=()=>second.complete(body("new"),{client_request_id:"a:b"});
  const [a,b]=await Promise.all([oldPoll(),until(newPoll,x=>x.status!==202)]);
  assert.equal(a.status,200);
  assert.equal(a.body._provider.request_id,"old-complete");
  assert.equal(b.status,200);
  assert.notEqual(b.body._provider.request_id,"old-complete");
  assert.deepEqual(await newPoll(),b);
  assert.equal((await second.complete(body("different"),{client_request_id:"a:b"})).status,409);
  assert.deepEqual(runs,["browser"]);
  // The same old-join collision between two entirely new admissions.
  const [c,d]=await Promise.all([
    until(()=>first.complete(body("first"),{client_request_id:"new"}),x=>x.status!==202),
    until(()=>second.complete(body("second"),{client_request_id:"a:new"}),x=>x.status!==202),
  ]);
  assert.equal(c.status,200);
  assert.equal(d.status,200);
  assert.notEqual(c.body._provider.request_id,d.body._provider.request_id);
}));

// Exercise the actual FIFO and native MCP lifecycle together, with isolated
// provider fixtures only: no browser, live credentials or provider requests.
test("native lifecycle timeout after submit preserves 504 and resumes only after verified close",{timeout:5000},()=>withStore(async make=>{
  const submitted=latch(),closeStarted=latch(),releaseClose=latch();
  const calls=[],byContinuation=new Map(),events=new Map();
  let firstBinding;
  const lifecycle=createChatgptMcpLifecycle({browserInstanceId,pollMs:10,
    admit:async()=>({granted:true,permissionRef:"fixture:channel",mandateRef:"fixture:mandate",budgetRef:"fixture:budget"}),
    prepare:async({question,requestId})=>{
      const slow=question.includes("slow"), id="ctn_chatgpt_browser_"+(slow?"a":"b").repeat(32);
      const binding={continuationId:id,attemptId:"a1",bindingRef:"binding:"+id,prompt:"fixture "+id,duplicate:false};
      byContinuation.set(id,{slow,requestId,tabId:slow?41:42,binding});
      if(slow)firstBinding=binding;
      return binding;
    },
    invoke:async(action,id,args,_try,{signal})=>{
      signal.throwIfAborted();
      const {slow,tabId,binding}=byContinuation.get(id);
      calls.push(action+":"+tabId);
      const request_id="fixture:"+action+":"+tabId;
      if(action==="ensure_tab")return {ok:true,request_id,observation:{created:true,reused:false,tab_id:tabId,
        ownership_ref:"owned-tab:"+(slow?"1":"2").repeat(8)+"-2222-4333-a444-555555555555"}};
      assert.equal(args.tab_id,tabId);
      assert.equal(args.expected_continuation_id,id);
      if(action==="status")return {ok:true,request_id,observation:{tab_id:tabId,stable_composer:true,composer_blank:true,generating:false}};
      assert.equal(action,"submit");
      if(slow)submitted.open();else events.set(id,receipt(binding,"next"));
      return {ok:true,request_id,observation:{tab_id:tabId,submitted:true,delivery_state:"ui_click_dispatched_not_model_result"}};
    },
    readTopic:async topic=>events.get(topic.slice("continuation:".length))??[],
    closeOwnedTab:async({ownership,reason,signal})=>{
      const {tabId}=ownership.tab;
      calls.push("close:"+reason+":"+tabId);
      assert.equal(ownership.creationRef,"fixture:ensure_tab:"+tabId);
      assert.equal(signal.aborted,false);
      if(tabId===41){closeStarted.open();await releaseClose.ready;}
      return {closedTabId:tabId,receiptRef:"fixture:close:"+tabId};
    }});
  function receipt(binding,answer){
    const id=binding.continuationId,topic={id:"continuation:"+id},key="mcp-result:"+id;
    const step={protocol:"cogentia.step_result/v1",continuation_id:id,status:"answered",result:{answer}};
    return [{topic,idempotency_key:key,meta:{transport:"mcp"},payload:{surface:"mcp",attempt_id:"a1",execution_binding_ref:binding.bindingRef,candidate_result:step}},
      {topic,actor_ref:"cop:continuation-result-recognizer",event_id:"fixture:return:"+id,parent_event_ids:[key],payload:{profile:"cop.continuation-result/v1",phase:"returned",continuation_id:id,correlation_valid:true,schema_valid:true,candidate_result:step}}];
  }
  const q=make({...lifecycle,timeoutMs:150,closeTimeoutMs:1500,waitMs:1000});
  const server=createChatgptOpenAiHttpServer({complete:q.complete,key,maxInflight:Infinity});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const post=async(name,message)=>{
    const res=await fetch("http://127.0.0.1:"+server.address().port+"/v1/chat/completions",{
      method:"POST",headers:{authorization:"Bearer "+key,"content-type":"application/json","x-client-request-id":name},body:JSON.stringify(body(message))});
    return {code:res.status,data:await res.json()};
  };
  try{
    const first=post("native-slow","slow");await submitted.ready;
    const second=post("native-next","next");await closeStarted.ready;
    const timeout=await first;assert.equal(timeout.code,504);assert.equal(timeout.data.error.code,"browser_turn_timeout");
    assert.deepEqual(calls,["ensure_tab:41","status:41","submit:41","close:timed_out:41"]);
    // Even a valid late native receipt cannot undo the already reported 504.
    events.set(firstBinding.continuationId,receipt(firstBinding,"late"));
    releaseClose.open();
    const next=await second;assert.equal(next.code,200);assert.equal(next.data.choices[0].message.content,"next");
    assert.equal(next.data._provider.mcp_receipt,"fixture:return:ctn_chatgpt_browser_"+"b".repeat(32));
    await until(()=>q.status(next.data._provider.request_id),r=>r.status==="done");
    assert.deepEqual(await post("native-slow","slow"),timeout);
    assert.deepEqual(calls,["ensure_tab:41","status:41","submit:41","close:timed_out:41","ensure_tab:42","status:42","submit:42","close:answered:42"]);
  }finally{releaseClose.open();server.closeAllConnections();await new Promise(r=>server.close(r));}
}));

import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {createHash} from "node:crypto";
import {createPrimitiveContinuationStore} from "./lib/primitive-continuations.mjs";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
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

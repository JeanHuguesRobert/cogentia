/** A single durable FIFO at the browser executor, not in the Magistral router.
 * Inject the existing governed lifecycle. runTurn must resolve only from a
 * verified MCP receipt. runTurn must report the tab before dispatch and
 * check the abort signal before opening a tab or sending. closeTab must
 * recheck the same tab (allowing its normal ChatGPT navigation) and receipt.
 * This module never reads model output from a browser.
 */
import {createHash,randomUUID} from "node:crypto";
import {setTimeout as wait} from "node:timers/promises";
import {normalizeConversationRequest} from "./openai-conversation-bridge.mjs";
import {createPrimitiveContinuationStore} from "./primitive-continuations.mjs";

const model="chatgpt-browser";
const kind="chatgpt_mcp_turn";
const error=(status,code)=>({status,body:{error:{type:"provider_error",code}}});
const requestKey=/^[A-Za-z0-9_.:-]{1,128}$/;
const browserId=/^[A-Za-z0-9_.:-]{1,128}$/;
const timedOut=new Error("browser_turn_timeout");
const notClosed=new Error("browser_close_timeout");
const isRef=x=>typeof x==="string"&&x.length>0&&x.length<=512;
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?
  Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;

async function within(ms,timeoutError,fn){
  const controller=new AbortController();
  let timer;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>{reject(timeoutError);controller.abort(timeoutError);},ms);
  });
  try{return await Promise.race([deadline,Promise.resolve().then(()=>fn(controller.signal))]);}
  finally{clearTimeout(timer);}
}

export function createChatgptMcpFifo({path,browserInstanceId,runTurn,closeTab,
  maxQueued=32,waitMs=2000,tickMs=120,timeoutMs=60000,closeTimeoutMs=10000}={}){
  if(typeof browserInstanceId!=="string"||!browserId.test(browserInstanceId)||typeof runTurn!=="function"||
     typeof closeTab!=="function"||!Number.isSafeInteger(maxQueued)||maxQueued<1||
     !Number.isSafeInteger(waitMs)||waitMs<0||waitMs>300000||
     !Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000||
     !Number.isSafeInteger(closeTimeoutMs)||closeTimeoutMs<1||closeTimeoutMs>60000||
     !Number.isSafeInteger(tickMs)||tickMs<1||tickMs>10000)throw Error("invalid_chatgpt_mcp_queue");
  const scope="chatgpt-mcp-fifo:"+browserInstanceId;
  const store=createPrimitiveContinuationStore(path);
  const own=r=>r?.kind===kind&&r.scope===scope?r:null;
  let draining=null,stopped=false,interval=null,shutdown=null;
  function change(row,status,verb,patch={}){
    const changed=store.compareAndSwap(row.id,row.revision,{
      status,verb,body:{...row.body,...patch},
    });
    if(!changed.ok)throw Error("chatgpt_queue_state_conflict");
    return changed.row;
  }
  async function drain(){
    while(!stopped){
      const claim=store.claimNext({kind,scope});
      if(!claim.ok)return;
      let row=claim.row,phase="result_unconfirmed";
      const requestId=row.id;
      const validTab=target=>target?.browserInstanceId===browserInstanceId&&
        Number.isSafeInteger(target.tabId)&&target.tabId>0&&typeof target.expectedUrl==="string"&&
        /^https:\/\/chatgpt\.com\/(?:c\/[a-f0-9-]+)?$/i.test(target.expectedUrl);
      const sameTab=(a,b)=>a?.tabId===b?.tabId&&a?.browserInstanceId===b?.browserInstanceId;
      const close=async(target,reason)=>{
        const closed=await within(closeTimeoutMs,notClosed,signal=>closeTab(target,{signal,requestId,reason}));
        if(closed?.closedTabId!==target.tabId)throw Error("close_unconfirmed");
        return {closedTabId:closed.closedTabId,
          ...(isRef(closed.receiptRef)?{closeReceiptRef:closed.receiptRef}:{})};
      };
      try{
        const result=await within(timeoutMs,timedOut,signal=>runTurn(row.body.question,{
          requestId,browserInstanceId,signal,
          onTab(target){
            signal.throwIfAborted();
            if(!validTab(target)||(row.body.tab&&!sameTab(row.body.tab,target)))
              throw Error("tab_binding_conflict");
            row=change(row,"running","tab_bound_before_dispatch",{tab:target});
          },
        }));
        const target=result?.tab;
        if(!isRef(result?.receiptRef)||typeof result?.answer!=="string"||!result.answer.trim()||
           !validTab(target)||(row.body.tab&&!sameTab(row.body.tab,target)))
          throw Error("invalid_mcp_result_or_tab");
        row=change(row,"running","mcp_receipt_observed",{
          answer:result.answer,receiptRef:result.receiptRef,tab:target,
        });
        phase="close_unconfirmed";
        const closed=await close(target,"answered");
        change(row,"done","tab_close_confirmed",closed);
      }catch(e){
        let current=own(store.get(requestId));
        if(current?.status!=="running")return;
        if(e===timedOut){
          // Publish the terminal client error immediately; keep ownership until
          // this tab has been independently confirmed closed. A late MCP
          // response does not reverse a reported timeout or trigger a resend.
          current=change(current,"running","browser_turn_timeout",{reason:"browser_turn_timeout",
            httpError:{status:504,code:"browser_turn_timeout",timeout_ms:timeoutMs}});
          if(current.body.tab){
            try{
              const closed=await close(current.body.tab,"timed_out");
              change(current,"failed","timeout_tab_close_confirmed",closed);
              continue;
            }catch{phase="timeout_close_unconfirmed";}
          }else phase="timeout_tab_unconfirmed";
        }
        change(current,"uncertain",phase,{reason:phase});
        return; // Hold only this browser; never replay an uncertain click or close.
      }
    }
  }
  const kick=()=>{
    if(!stopped&&!draining)draining=drain().finally(()=>{draining=null;});
    return draining;
  };
  function start(){
    if(stopped)throw Error("chatgpt_queue_stopped");
    if(!interval){
      interval=setInterval(()=>{kick()?.catch(()=>{});},tickMs);
      interval.unref();
    }
    kick()?.catch(()=>{});
  }
  const pending=row=>({status:202,body:{object:"magistral.pending",request_id:row.id,state:row.status}});
  const response=(row,legacy)=>({status:200,body:{
    id:"chatcmpl-"+row.id,object:legacy?"text_completion":"chat.completion",
    created:Math.floor(Date.parse(row.created_at.replace(" ","T")+"Z")/1000),
    model,choices:legacy?[{index:0,text:row.body.answer,finish_reason:"stop"}]:
      [{index:0,message:{role:"assistant",content:row.body.answer},finish_reason:"stop"}],
    _provider:{request_id:row.id,mcp_receipt:row.body.receiptRef},
  }});
  async function complete(body,{legacy=false,client_request_id:key,call_chain:lineage}={}){
    if(stopped)return error(503,"queue_stopped");
    if(!requestKey.test(key??"")||typeof key!=="string")return error(422,"client_request_id_required");
    if(body?.stream===true)return error(422,"stream_not_supported_for_mcp_queue");
    const n=normalizeConversationRequest(body,{legacy,model});
    if(!n.ok)return error(n.error==="browser_prompt_too_long"?413:422,n.error);
    const hash=createHash("sha256").update(JSON.stringify(canonical({legacy,body}))).digest("hex");
    // Encode the pair, not a delimiter join: each ID may contain colons.
    // The new prefix cannot overlap a legacy key. Old rows remain replayable
    // only in their original scope; never accept an unrelated legacy row.
    const idempotency_key="chatgpt-mcp-fifo/v2:"+JSON.stringify([browserInstanceId,key]);
    const oldKey="chatgpt-mcp-fifo:"+browserInstanceId+":"+key;
    const existing=own(store.getByKey(idempotency_key))??own(store.getByKey(oldKey));
    let row=existing;
    if(!row){
      const put=store.create({id:"local_"+randomUUID().replaceAll("-",""),kind,scope,
        idempotency_key,request_hash:hash,status:"queued",body:{question:n.question},maxQueued});
      if(put.code==="queue_full")return {...error(429,"browser_queue_full"),headers:{"retry-after":"2"}};
      row=own(put.row??put.current);
    }
    if(!row||row.request_hash!==hash)return error(409,"request_id_conflict");
    start(); // A disconnected HTTP caller does not cancel admitted work.
    const reentrant=typeof lineage==="string"&&lineage.split(",").some(s=>s.trim()===model);
    const end=Date.now()+(reentrant?0:waitMs);
    do{
      row=own(store.get(row.id));
      if(row?.body?.answer&&row.body.receiptRef)return response(row,legacy);
      if(row?.body?.httpError){
        const {status,code,timeout_ms}=row.body.httpError;
        return {status,body:{error:{type:"timeout_error",code,timeout_ms,request_id:row.id,
          message:"No correlated MCP result arrived within the browser execution deadline."}}};
      }
      if(!row||Date.now()>=end||row.status==="uncertain"||stopped)break;
      await wait(Math.min(tickMs,Math.max(1,end-Date.now())));
    }while(true);
    return row?pending(row):error(503,"queue_state_unavailable");
  }
  return {
    complete,start,
    status(id){
      const row=own(store.get(id));
      return row?{id:row.id,status:row.status,reason:row.body.reason,answer:row.body.answer}:null;
    },
    stop(){
      if(shutdown)return shutdown;
      stopped=true;
      clearInterval(interval);
      shutdown=Promise.resolve(draining).finally(()=>store.close());
      return shutdown;
    },
  };
}

/** CPS handler participation over an existing GitHub Issue packet. */
import { createHash } from "node:crypto";
export const CPS_WORK_SCHEMA = "cogentia.cps-work-control.v1";
const OPS = new Set(["park", "handoff", "resume"]);
const clip = (s, max = 8000) => String(s || "").trim().slice(0,max);
export function parseIssueRef(ref) {
  const input = String(ref || "").trim();
  const m = /^(?:https:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/.exec(input)
    || /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/.exec(input);
  if (!m || Number(m[3]) < 1) throw new Error("Expected an existing GitHub Issue URL or owner/repo#number");
  return { repo: m[1] + "/" + m[2], number:Number(m[3]), url:"https://github.com/" + m[1] + "/" + m[2] + "/issues/" + m[3] };
}
const digest = value => createHash("sha256").update(value).digest("hex").slice(0,20);
// Public correlation alias, not the provider's private conversation ID or URL.
const instancePattern=/^handler:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const signalPattern=/^signal:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const declaredState=op=>op==="resume"?"participating":op==="park"?"parked":"handed_off";

function parseReceipt(body) {
  const marker = String(body || "").match(/<!-- cogentia:cps-work-control:v1 ([a-f0-9]{20}) -->/);
  if (!marker) return null;
  const section = String(body).match(/~~~json\s*\n([\s\S]*?)\n~~~/);
  if (!section) return null;
  try {
    const value = JSON.parse(section[1]);
    if(value.schema!==CPS_WORK_SCHEMA||value.receipt_id!==marker[1])return null;
    if(value.handler_instance_ref!==undefined){
      const {baseline:_baseline,receipt_id,...identity}=value;
      if(!instancePattern.test(value.handler_instance_ref)||!OPS.has(value.operation)||
         typeof value.scope!=="string"||!value.scope.trim()||
         (value.signal_ref!=null&&!signalPattern.test(value.signal_ref))||digest(JSON.stringify(identity))!==receipt_id)
        return null;
    }
    return value;
  } catch { return null; }
}
function observedReceipts(issue,target){
  return (issue?.comments||[]).map(comment=>({comment,receipt:parseReceipt(comment.body)}))
    .filter(x=>x.receipt&&x.receipt.packet_ref===target.url);
}
function latestSemanticCheckpoint(receipts) {
  return receipts.filter(c=>c.operation!=="resume").at(-1)||null;
}
// Shared read-only selector for every consumer of the owning Issue journal.
export function latestCpsCheckpoint({ref,issue}) {
  return latestSemanticCheckpoint(observedReceipts(issue,parseIssueRef(ref)).map(x=>x.receipt));
}
// The Issue's durable declarations are observations of statements, not live
// process detection or COP authority. Legacy receipts do not identify instances.
export function projectCpsParticipation({ref,issue,now=new Date()}={}){
  const target=parseIssueRef(ref);
  const base={packet_ref:target.url,coverage:{all_handlers:false,source:"owning_issue_cps_receipts"},
    handler_presence:"unknown",handlers:[]};
  if(!issue||!Array.isArray(issue.comments)||(issue.url&&issue.url!==target.url))
    return {...base,status:"source_unavailable"};
  const seen=new Set(),byHandler=new Map();
  let legacy=0;
  for(const {comment,receipt:r} of observedReceipts(issue,target)){
    if(seen.has(r.receipt_id))continue;
    seen.add(r.receipt_id);
    if(!r.handler_instance_ref){legacy++;continue;}
    const raw=comment.createdAt||comment.created_at;
    const time=Date.parse(raw);
    const age=Number.isFinite(time)?Math.floor((new Date(now).getTime()-time)/1000):null;
    const previous=byHandler.get(r.handler_instance_ref);
    const chainConsistent=(!previous||previous.chain_status==="consistent")&&
      (r.prior_participation_ref||null)===(previous?.receipt_id||null);
    byHandler.set(r.handler_instance_ref,{
      handler_instance_ref:r.handler_instance_ref,handler:r.handler,scope:r.scope,
      last_declared_status:declaredState(r.operation),last_signal_at:Number.isFinite(time)?new Date(time).toISOString():null,
      signal_age_seconds:Number.isFinite(age)&&age>=0?age:null,
      receipt_id:r.receipt_id,receipt_ref:typeof comment.url==="string"?comment.url:null,
      declared_by:comment.author?.login||comment.user?.login||null,
      chain_status:chainConsistent?"consistent":"incomplete_or_conflicting",
      evidence:"issue_comment_declaration",live_presence:"unknown",
    });
  }
  return {...base,status:byHandler.size?"declarations_observed":"not_observed",
    issue_state:issue.state||null,legacy_receipt_count:legacy,handlers:[...byHandler.values()]};
}
export function cpsWorkControl({op,ref,acquired="",next="",blocker="",handler="conversation",
    handlerInstanceRef=null,scope="",participate=false,signalRef=null,issue,writeComment,now=new Date()}) {
  if (!OPS.has(op)) throw new Error("Unsupported CPS action");
  const target = parseIssueRef(ref);
  if (!issue || String(issue.state).toUpperCase() === "CLOSED") throw new Error("Packet Issue unavailable or closed");
  const comments=observedReceipts(issue,target).map(x=>x.receipt);
  const latest=latestSemanticCheckpoint(comments);
  const explicitInstance=handlerInstanceRef!==null;
  if(participate&&op!=="resume")throw new Error("--participate applies to resume only");
  if((participate||explicitInstance||scope)&&(!instancePattern.test(handlerInstanceRef)||!clip(scope,300)))
    throw new Error("Participation requires an explicit public handler:UUID alias and --scope");
  if(signalRef!==null&&(!explicitInstance||!signalPattern.test(signalRef)))
    throw new Error("Signal requires an explicit handler and public signal:UUID alias");
  if(op==="resume"&&explicitInstance&&!participate)
    throw new Error("Use --participate to declare resume participation; plain resume stays read-only");
  if (op === "resume"&&!participate) return {
    ok:true,schema:CPS_WORK_SCHEMA,operation:op,packet_ref:target.url,
    issue_title:issue.title,issue_state:issue.state,latest_receipt:latest,
    next_action:latest?.next_action || null,blocked_reason:latest?.blocker || null,
    continuity:latest ? "checkpoint_found" : "no_cps_checkpoint",
    participation:projectCpsParticipation({ref,issue,now}),
    claim_acquired:false,authority_granted:false,execution_performed:false,
  };
  if (op!=="resume"&&(!clip(acquired) || !clip(next))) throw new Error("park/handoff requires explicit --acquired and --next; cannot infer unpersisted conversation knowledge");
  if(op==="resume"&&(clip(acquired)||clip(next)||clip(blocker)))
    throw new Error("Resume participation records scope only, not a semantic checkpoint");
  if (typeof writeComment !== "function") throw new Error("A durable Issue comment writer is required");
  const record = {
    schema:CPS_WORK_SCHEMA,operation:op,packet_ref:target.url,
    acquired:clip(acquired),next_action:clip(next),blocker:clip(blocker),
    handler:clip(handler,200),baseline:issue.updatedAt || null,
  };
  // Deduplicate a retry of the latest declaration by this handler, not a
  // later resume after park/handoff. Legacy checkpoint semantics remain intact.
  let previous=null;
  if(explicitInstance){
    record.handler_instance_ref=handlerInstanceRef;
    record.scope=clip(scope,300);
    const history=comments.filter(c=>c.handler_instance_ref===handlerInstanceRef);
    previous=history.at(-1)||null;
    const same=x=>x&&["operation","acquired","next_action","blocker","handler","scope"].every(k=>x[k]===record[k]);
    // A caller can distinguish a new observation from a retry, including a
    // delayed retry that must not reactivate a handler after it has parked.
    const retry=signalRef?history.find(c=>c.signal_ref===signalRef):same(previous)?previous:null;
    if(retry){
      if(!same(retry))throw new Error("Participation signal reused with different content");
      return {ok:true,deduplicated:true,receipt:retry,packet_ref:target.url,persisted:true,
        claim_acquired:false,authority_granted:false,execution_performed:false};
    }
    if(signalRef)record.signal_ref=signalRef;
    record.prior_participation_ref=previous?.receipt_id||null;
  }
  const {baseline: _baseline, ...identity} = record;
  const receiptId = digest(JSON.stringify(identity));
  const prior = !explicitInstance&&comments.find(c=>c.receipt_id === receiptId);
  if (prior) return {ok:true,deduplicated:true,receipt:prior,packet_ref:target.url,persisted:true};
  const receipt = {...record,receipt_id:receiptId};
  const body = "<!-- cogentia:cps-work-control:v1 " + receiptId + " -->\n### CPS " + op + " — handler checkpoint\n\n~~~json\n"
    + JSON.stringify(receipt,null,2) + "\n~~~\n\nHandler receipt only; no COP claim, grant or mandate.";
  const delivery = writeComment(target,body);
  if (delivery === false) throw new Error("CPS checkpoint delivery was not verified");
  return {ok:true,schema:CPS_WORK_SCHEMA,operation:op,packet_ref:target.url,persisted:true,deduplicated:false,receipt,
    claim_acquired:false,authority_granted:false,execution_performed:false};
}

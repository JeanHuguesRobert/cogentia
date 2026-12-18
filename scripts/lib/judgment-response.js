/** Shared addressed-Judgment answer, on the existing local CPS result slot.
 * No inferred authority, new queue, provider invocation or arbitrary command.
 * The adapter supplies the verified identity, never the client payload. */
import {existsSync,readFileSync,statSync,realpathSync} from 'node:fs';
import {join,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {registerModule,invokeCapability} from './v3-modules.js';
import {createContinuationSqliteRepository} from './continuation-sqlite-repository.mjs';
import {judgmentAddress} from './judgment-addressing.js';
import {normalizeRegistryContext} from './registry-context.js';
import {repoVisibility} from './privacy-views.js';
import {PUBLIC_INDEX_REENTRY_HANDLER,resumePublicIndexJudgment,verifyPublicIndexReentry} from './public-index-judgment-reentry.mjs';
import {chunkMarkdown} from './markdown-chunker.js';

const fail=status=>({ok:false,status});
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id=x=>typeof x==='string'&&/^ctn_[A-Za-z0-9_-]{4,150}$/.test(x);
export function judgmentOptions(c){
 const xs=c?.expected_response?.allowed_decisions;
 return Array.isArray(xs)&&xs.length>0&&xs.length<=12&&xs.every(x=>typeof x==='string'&&x.trim()&&Buffer.byteLength(x)<=120)&&new Set(xs).size===xs.length
   ?xs: null;
}
export function judgmentResponseInput(x){
 if(!x||Object.keys(x).some(k=>!['continuation_id','revision','decision','reason'].includes(k))||
    !id(x.continuation_id)||!Number.isSafeInteger(x.revision)||x.revision<0||
    typeof x.decision!=='string'||!x.decision.trim()||Buffer.byteLength(x.decision)>400||
    typeof x.reason!=='string'||!x.reason.trim()||Buffer.byteLength(x.reason)>800)
   return null;
 return {continuation_id:x.continuation_id,revision:x.revision,decision:x.decision.trim(),reason:x.reason.trim()};
}
// Only this pre-existing pure reentry handler is admitted by this adapter.
// A declared arbitrary command or a private source is not executed here.
function reenter(c,repository,registryRoot){
 const target=c.resumption_target;
 if(!target)return {status:'result_available',resumed:false};
 if(c.kind!=='index.document_role_judgment'||target.kind!=='handler'||target.handler_ref!==PUBLIC_INDEX_REENTRY_HANDLER)
   return {status:'awaiting_requester_reentry',resumed:false};
 try{
  const path=join(registryRoot,'.cogentia.json');
  const ctx=normalizeRegistryContext(JSON.parse(readFileSync(path,'utf8')),path);
  const source=ctx.repos.find(r=>r.name===c.subject?.repo);
  if(!source||repoVisibility(source)!=='public')return {status:'source_not_public',resumed:false};
  const root=realpathSync(source.path),file=realpathSync(join(root,c.subject.path));
  const inside=relative(root,file);
  if(!inside||inside==='..'||inside.startsWith('..'+sep)||isAbsolute(inside)||statSync(file).size>1_000_000)
    return {status:'source_not_public',resumed:false};
  const raw=readFileSync(file,'utf8'),fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1];
  const visibility=fm?.split(/\r?\n/).filter(x=>/^visibility\s*:/.test(x))||[];
  if(visibility.length!==1||!/^visibility:[ \t]*["']?public["']?[ \t]*$/.test(visibility[0]))
    return {status:'source_not_public',resumed:false};

  // This route does not emit a new followup or publish the global index.
  // Decisions requiring additional Judgment stay available to the requester.
  if(['public','needs_more_context'].includes(c.resolution.decision))
    return {status:'awaiting_requester_reentry',resumed:false};
  const r=resumePublicIndexJudgment({continuation:c,repository,repoRoot:source.path,chunkMarkdown});
  if(!r.ok||!['resumed','already_resumed'].includes(r.status))
    return {status:r.status,resumed:false};
  const verified=verifyPublicIndexReentry({continuation:repository.load(c.id),artifact:r.artifact,
    sourceDigest:createHash('sha256').update(raw).digest('hex')});
  if(!verified.ok||verified.status!=='computed')return {status:'reentry_evidence_unverified',resumed:false};
  return {status:r.status,resumed:true,receipt_ref:r.receipt_ref,artifact_ref:r.artifact_ref};
 }catch{return {status:'reentry_pending',resumed:false}}
}
function answer({continuationsPath,registryRoot,principal_ref,identity_ref,response,auth}){
 const input=judgmentResponseInput(response);
 if(!input)return fail('invalid_judgment_response');
 if(auth?.principal_ref!==principal_ref||auth?.judgment_identity_ref!==identity_ref)return fail('judgment_identity_not_verified');
 if(!existsSync(continuationsPath||'')||!registryRoot)return fail('continuation_store_unavailable');
 const repo=createContinuationSqliteRepository({registryRoot,dbPath:continuationsPath});
 try{
  const c=repo.load(input.continuation_id);
  if(!c)return fail('judgment_not_found');
  let a;try{a=judgmentAddress(c)}catch{return fail('judgment_not_found')}
  if(!a||a.principal_ref!==principal_ref||a.addressed_to!==identity_ref)
    return fail('judgment_not_found');
  if(c.return_contract?.result_ref!=='continuation:'+c.id+'/resolution')return fail('return_slot_missing');
  const allowed=judgmentOptions(c);
  if(c.expected_response?.allowed_decisions!==undefined&&(!allowed||!allowed.includes(input.decision)))
    return fail('decision_not_allowed');
  // Do not guess payloads required by specialized schemas.
  if(!Array.isArray(c.expected_response?.required)||c.expected_response.required.some(k=>!['decision','reason','answer'].includes(k)))
    return fail('unsupported_response_contract');
  const response_hash=digest({...input,identity_ref,principal_ref});
  const reply=duplicate=>{
    const reentry=reenter(repo.load(c.id),repo,registryRoot);
    return {ok:true,status:'answer_recorded',duplicate,continuation_id:c.id,
      result_ref:c.return_contract.result_ref,response_hash,reentry};
  };
  if(c.status==='resolved'){
    return c.resolution?.addressed_response?.response_hash===response_hash?reply(true):fail('judgment_already_resolved');
  }
  if(c.status!=='active'||c.resolution!=null)return fail('judgment_not_active');
  if(c[Symbol.for('cogentia.continuation.sqlite_revision')]!==input.revision)return fail('stale_judgment_revision');
  const now=new Date().toISOString();
  c.status='resolved';c.updated_at=now;
  c.resolution={resolved_at:now,decision:input.decision,reason:input.reason,
    payload:{decision:input.decision,reason:input.reason,...(c.expected_response.required.includes('answer')?{answer:input.decision}:{})},
    addressed_response:{response_hash,responded_by_ref:identity_ref,request_revision:input.revision},
    return_state:{result_available:true,delivered:false,result_ref:c.return_contract.result_ref}};
  c.history=[...(c.history||[]),{at:now,event:'resolved',responded_by_ref:identity_ref,response_hash}];
  try{repo.save(c,{allowUnversionedCreate:false,requireUnclaimed:true})}catch(e){
    if(e.message==='claim_requires_guarded_terminal')return fail(e.message);
    const latest=repo.load(c.id);
    return latest?.resolution?.addressed_response?.response_hash===response_hash?reply(true):fail('stale_judgment_revision');
  }
  return reply(false);
 }finally{repo.close()}
}
registerModule({id:'judgment.respond',kind:'capability_provider',provides:{capabilities:['judgment.respond']},
 governance:{requires:[{locker:'private',mode:'write'}]},run:answer});
export function respondJudgment(input,auth){return invokeCapability('judgment.respond',input,{auth,moduleId:'judgment.respond'})}

#!/usr/bin/env node
/** #330/#338: reconcile a failed, source-fixed public Judgment from
 * authenticated provider analytics. Not an inference/retry, grant, arbitrary
 * amount entry, or MCP authority surface. The original failed Act remains.
 */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolveMandate,evaluateMandate} from '../../../inseme/packages/cop-core/src/governed-act.js';
import {hashPayload} from '../../../inseme/packages/cop-core/src/cop-event-envelope.js';
import {createEventSourcedExecutionBudgetLedger} from '../../../inseme/packages/cop-core/src/execution-budget.js';
import {createSqliteCopEventStore} from '../../../inseme/packages/cop-core/src/sqlite-cop-event-store.js';
import {parseNativeBudgetDimension,encodeNativeBudgetQuantity} from '../../../inseme/packages/cop-core/src/native-budget-dimension.js';
import {CF_FREE_CHAT_MODEL} from '../../../inseme/packages/magistral/src/cloudflare-free-chat.js';
import {openExistingJohnCopStore} from '../lib/john-cop-existing-store.js';
import {createOfflineJohnIssuerVerifier} from '../lib/john-offline-issuer-verifier.js';
import {sshFingerprint} from '../lib/john-sshsig-approval.js';
import {JOHN_NATIVE_OBSERVATION_POLICY} from '../lib/john-native-resource-scope.mjs';
import {resolvePublicJudgmentRecipe} from '../lib/public-judgment-recipes.mjs';
import {ceilCloudflareMeasuredQuantity,cloudflareQuantity} from '../lib/cloudflare-native-pool.mjs';

const DB='/var/lib/cogentia/cop/john-root-v1.sqlite';
const REF='mandate:jhn:john-root';
const FP='SHA256:lG9BC3fIjurrBccYLO1w7VQpmc9ZMr8MvM1o3zJ6L3c';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=code=>{throw Error(code)};
const requireThat=(condition,code)=>{if(!condition)fail(code)};
const utc=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z');
const DAY=86400000;
const time=e=>Date.parse(e.time.recorded_at);
const quantity=q=>q?.unit==='neurons'&&typeof q.coefficient==='string'&&/^\d+$/.test(q.coefficient)&&
  Number.isInteger(q.scale)&&q.scale>=0&&q.scale<=18?Number(q.coefficient)*10**(-q.scale):NaN;

// A raw row must be unique, unsampled, terminal and match BOTH ends of the
// local attempt. Account-wide count and usage independently corroborate it.
// Analytics alone, empty rows, multiple rows or guessed zero are insufficient.
export function matchProviderEvidence({report,scope,day,start,end,model,knownCount,knownNeurons}){
 requireThat(Number.isFinite(start)&&Number.isFinite(end)&&end>start,'invalid_local_interval');
 requireThat(report?.read_only===true&&report.plan_verified_free===true&&report.account_scope===scope,'provider_account_or_plan_unverified');
 const a=report.analytics,i=report.incident;
 requireThat(a?.status==='aggregate_observed'&&Date.parse(a.start)===day&&Date.parse(a.end)>=end+2000&&
  a.requests===knownCount+1&&Number.isFinite(a.neurons)&&a.neurons>=0,'provider_aggregate_unmatched');
 requireThat(i?.status==='rows_observed'&&Date.parse(i.start)<=start&&Date.parse(i.end)>=end&&
  Array.isArray(i.rows)&&i.rows.length===1,'provider_incident_not_unique');
 const r=i.rows[0],at=Date.parse(r.datetime),duration=r.inferenceTimeMs;
 requireThat(r.modelId===model&&r.sampleInterval===1&&Number.isSafeInteger(r.errorCode)&&r.errorCode!==0&&
  Number.isFinite(duration)&&duration>=0&&Number.isFinite(at)&&Number.isFinite(r.neurons)&&r.neurons>=0&&
  [r.inputTokens,r.outputTokens].every(n=>Number.isFinite(n)&&n>=0),'provider_terminal_row_unverified');
 // Cloudflare's observed row may timestamp the start or completion. Accept
 // either convention only if the other endpoint also matches within 2 s.
 requireThat((Math.abs(at-start)<=2000&&Math.abs(at+duration-end)<=2000)||
  (Math.abs(at-end)<=2000&&Math.abs(at-duration-start)<=2000),'provider_interval_unmatched');
 requireThat(Number.isFinite(knownNeurons)&&knownNeurons>=0&&Math.abs(a.neurons-knownNeurons-r.neurons)<0.0001,'provider_usage_unmatched');
 return {row:r,aggregate:a,correlation:'unique_unsampled_terminal_row_both_endpoints_and_account_total'};
}
function inspect(store,recipe,verifyIssuer){
 const mandate=resolveMandate(store,REF);
 requireThat(mandate&&store.auditTopicCommitment('mandate:'+REF).ok&&
  verifyIssuer({store,mandate,mandate_ref:REF}).verified===true&&
  hashPayload(mandate.scope.native_resource_allowance)===hashPayload(JOHN_NATIVE_OBSERVATION_POLICY),'root_native_policy_unverified');
 for(const capability of ['host.process.run','vault.secret.use'])
  requireThat(evaluateMandate(store,{mandate_ref:REF,version_pin:mandate.version,capability,
   expected_principal_ref:'principal:jhn',expected_actor_ref:'agent:jhn'}).granted,'root_authority_unavailable');
 const key='cloudflare-native:'+hash({packet_ref:recipe.source_ref,attempt_ref:recipe.attempt_ref,consumer:'judgment'});
 const wire=JSON.stringify({...recipe.request(),model:CF_FREE_CHAT_MODEL,temperature:0,stream:false});
 const candidates=store.replay().filter(e=>e.event_type==='ExecutionBudgetObservationStarted'&&
  e.idempotency_key?.endsWith(':'+key)&&e.payload.request_hash==='sha256:'+hash(wire));
 requireThat(candidates.length===1,'exact_observation_not_found');
 const started=candidates[0],budget_id=started.payload.budget_id,topic='execution-budget:'+budget_id;
 requireThat(store.auditTopicCommitment(topic).ok,'budget_history_unverified');
 const rows=store.listTopic(topic),grant=rows.findLast(e=>e.event_type==='ExecutionBudgetGrant');
 const ledger=createEventSourcedExecutionBudgetLedger({store,budget_id,require_authority_grant:true});
 const s=ledger.snapshot(),dimension=Object.keys(s.limits)[0],spec=parseNativeBudgetDimension(dimension);
 requireThat(spec&&spec.start===Math.floor(Date.now()/DAY)*DAY&&spec.end===spec.start+DAY&&spec.scale===4&&
  spec.resource==='neurons'&&spec.unit==='neurons'&&s.limits[dimension]===100000000&&
  Object.keys(s.limits).length===1&&s.accounting_mode==='observed-serial/v1'&&s.reserved[dimension]===0&&
  budget_id==='budget:cloudflare:'+spec.scope+':'+spec.start&&
  grant?.actor_ref==='principal:jhn'&&grant.payload.mandate_ref===REF&&grant.payload.principal_ref==='principal:jhn'&&
  grant.payload.authority_version===Number(mandate.version.slice(1))&&
  grant.payload.reason==='derived-native-policy:'+hashPayload({mandate_ref:REF,version:mandate.version,policy:mandate.scope.native_resource_allowance,budget_id}),
  'exact_current_daily_grant_unverified');
 const prior=rows.find(e=>e.event_type==='ExecutionBudgetObservationRecorded'&&e.payload.observation_id===started.payload.observation_id);
 if(prior)return {already_recorded:true,receipt_ref:'cop:event:'+prior.event_id};
 requireThat(s.pending_observation?.observation_id===started.payload.observation_id&&
  s.pending_observation.request_hash===started.payload.request_hash&&rows.at(-1)?.event_id===started.event_id,'observation_not_exclusive_pending');
 const invocations=store.replay().filter(e=>e.payload?.kind==='CapabilityInvocation'&&
  e.payload.input?.attempt_ref===recipe.attempt_ref&&e.payload.input?.provider==='cloudflare_workers_free'&&
  e.payload.input.model===CF_FREE_CHAT_MODEL&&e.payload.input.request_hash===hashPayload(recipe.request()));
 requireThat(invocations.length===1,'exact_failed_invocation_not_found');
 const inv=invocations[0];
 requireThat(store.auditTopicCommitment(inv.topic.id).ok,'failed_act_history_unverified');
 const actRows=store.listTopic(inv.topic.id).filter(e=>e.payload?.act_id===inv.payload.act_id);
 const trace=actRows.find(e=>e.payload.kind==='Trace');
 requireThat(trace?.payload.outcome==='failed'&&trace.payload.effect?.error==='uncertain'&&
  trace.payload.effect?.execution_budget_settlement?.usage?.max_steps===1&&
  actRows.some(e=>e.payload.kind==='Imputation'&&e.payload.packet_id===recipe.source_ref),'terminal_failure_unverified');
 const start=time(started),end=time(trace);
 requireThat(end>start&&end-start<=120000&&Date.now()-end>=120000,'attempt_not_ready_for_reconciliation');
 const known=rows.filter(e=>['ExecutionBudgetSettlement','ExecutionBudgetObservationRecorded'].includes(e.event_type));
 const knownNeurons=known.reduce((sum,e)=>sum+quantity(e.payload.evidence?.measurement?.quantity),0);
 requireThat(Number.isFinite(knownNeurons),'prior_measurements_incomplete');
 return {ledger,s,dimension,spec,started,trace,start,end,knownCount:known.length,knownNeurons,requestBytes:Buffer.byteLength(wire),mandateVersion:mandate.version};
}
function main(){
 const [selector,mode,...extra]=process.argv.slice(2);
 requireThat(!extra.length&&['--inspect','--apply'].includes(mode)&&typeof selector==='string','usage: reconcile-cloudflare-judgment-observation.mjs <fixed public recipe command> --inspect|--apply');
 const recipe=resolvePublicJudgmentRecipe(selector);
 requireThat(recipe&&recipe.source_ref&&recipe.attempt_ref,'unknown_fixed_recipe');
 requireThat(realpathSync(DB)===DB&&statSync(DB).isFile()&&process.getuid()===statSync(DB).uid,'canonical_store_owner_required');
 const key=readFileSync('/home/ubuntu/.ssh/authorized_keys','utf8').split('\n').find(line=>{
  try{return sshFingerprint(line)===FP}catch{return false}
 });
 requireThat(key,'trusted_issuer_key_missing');
 const verifyIssuer=createOfflineJohnIssuerVerifier({trustedSshPublicKey:key,expectedSshFingerprint:FP});
 const ro=openExistingJohnCopStore(DB);
 requireThat(ro.ok,'canonical_store_unavailable');
 let local;
 try{local=inspect(ro.store,recipe,verifyIssuer)}finally{ro.close()}
 if(local.already_recorded){console.log(JSON.stringify({ok:true,duplicate:true,...local}));return}
 const start=utc(Math.floor(local.start/1000)*1000-2000),end=utc(Math.ceil(local.end/1000)*1000+2000);
 const report=JSON.parse(execFileSync(process.execPath,['/srv/cogentia/repos/operium/runtimes/serverless/deploy/cloudflare-jhn-ai-audit-launch.js','usage',start,end],
  {encoding:'utf8',timeout:45000,maxBuffer:65536}));
 const proof=matchProviderEvidence({report,scope:local.spec.scope,day:local.spec.start,start:local.start,end:local.end,model:CF_FREE_CHAT_MODEL,knownCount:local.knownCount,knownNeurons:local.knownNeurons});
 const measurement={status:'measured',resource_type:'compute/cloudflare_neurons',quantity:cloudflareQuantity(proof.row.neurons),method:'workers_ai_unsampled_terminal_analytics_reconciliation'};
 const accounting_quantity=ceilCloudflareMeasuredQuantity(local.dimension,measurement.quantity);
 const amount=encodeNativeBudgetQuantity(local.dimension,accounting_quantity);
 const evidence={evidence_ref:'cop:event:'+local.trace.event_id,observation_started_ref:'cop:event:'+local.started.event_id,
  measurement,accounting_quantity,accounting_rounding:'ceiling_at_grant_scale',provider_observation:proof,
  local_request_bytes:local.requestBytes,known_prior_count:local.knownCount,known_prior_neurons:local.knownNeurons,
  provider_report_sha256:'sha256:'+hash(report),reconciliation_kind:'authenticated_provider_analytics',result_status:'original_act_failed_not_retried'};
 const summary={ok:true,mode,attempt_ref:recipe.attempt_ref,observation_started_ref:evidence.observation_started_ref,
  provider:proof.row,aggregate:proof.aggregate,known_prior_count:local.knownCount,known_prior_neurons:local.knownNeurons,accounting_quantity};
 if(mode==='--inspect'){console.log(JSON.stringify(summary));return}
 // Re-observe the exact grant, signed mandate, pending ID and journal head.
 // CAS protects against another reconciler or an intervening effect.
 const store=createSqliteCopEventStore(DB,{guardBudgetHistory:true});
 try{
  const fresh=inspect(store,recipe,verifyIssuer);
  if(fresh.already_recorded){console.log(JSON.stringify({ok:true,duplicate:true,...fresh}));return}
  requireThat(fresh.s.version===local.s.version&&fresh.mandateVersion===local.mandateVersion&&
   fresh.started.event_id===local.started.event_id&&fresh.trace.event_id===local.trace.event_id,'reconciliation_baseline_changed');
  const r=fresh.ledger.recordObservation({observation_id:fresh.started.payload.observation_id,expected_version:fresh.s.version,
   usage:{[fresh.dimension]:amount},evidence});
  requireThat(r.ok,'record_observation_failed:'+r.error);
  requireThat(r.snapshot.pending_observation===null&&store.auditTopicCommitment(fresh.started.topic.id).ok,'reconciliation_not_verified');
  console.log(JSON.stringify({...summary,receipt_ref:'cop:event:'+r.event.event_id,duplicate:r.duplicate,
   settled_neurons:r.snapshot.settled[fresh.dimension]/10000,available_neurons:r.snapshot.available[fresh.dimension]/10000,pending:false}));
 }finally{store.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main()}catch(e){console.error(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
}

import assert from 'node:assert/strict';
import {resolvePublicCpsContext,reconcilePublicCpsBaseline} from './lib/cps-public-context.js';
import {createHash} from 'node:crypto';
import {offlineCpsWorkControl,resolveCpsArtifactSource,readCpsProviderIssues,CPS_ARTIFACT_BINDING} from './lib/cps-artifact-source.js';
const target='fixture/repo#82',url='https://github.com/fixture/repo/issues/82';
const store=()=>{const m=new Map();return {put(body){const artifact_ref='artifact:file:sha256:'+createHash('sha256').update(body).digest('hex');m.set(artifact_ref,Buffer.from(body));return {artifact_ref};},get(r){return m.has(r)?{body:m.get(r)}:null;},keys:()=>[...m.keys()]};};
const refs=store(),objects=store(),archive={refs,objects,listRefs:refs.keys};const put=(s,v)=>s.put(Buffer.from(JSON.stringify(v))).artifact_ref;const hash=r=>r.split(':').at(-1);
function capture(title,time){const obs=put(objects,{schema:'cop.github-issue-observation/v1',repository:'fixture/repo',issue:{number:82,id:1,state:'open',title,updated_at:time},comments:[]});const m=put(refs,{schema:'cop.github-issue-observation-manifest/v1',repository:'fixture/repo',completed_at:time,issues:[{number:82,id:1,state:'open',comments:0,sha256:hash(obs)}]});put(refs,{schema:'cop.github-issue-backup-sweep/v1',completed_at:time,repositories:[{repository:'fixture/repo',manifest:hash(m)}]});return obs;}
const source=capture('work','2026-12-22T00:00:00Z'),evidence=put(objects,{observation:'measured'});
const args={op:'handoff',ref:target,acquired:'Measured actual state',next:'Next local task',evidenceRef:evidence};
const first=offlineCpsWorkControl(archive,args);assert(first.ok&&first.persisted&&first.local_checkpoint);assert.equal(first.source_observation,source);const n=refs.keys().length;assert.equal(offlineCpsWorkControl(archive,args).deduplicated,true);assert.equal(refs.keys().length,n);
const resume=offlineCpsWorkControl(archive,{op:'resume',ref:target});assert.equal(resume.next_action,args.next);assert.equal(resume.local_checkpoint,first.local_checkpoint);assert.deepEqual(resume.evidence_refs,[evidence]);assert.equal(resume.github_mutation,false);assert.equal(resume.authority_granted,false);assert.equal(refs.keys().length,n);
const provider=readCpsProviderIssues(archive,'fixture/repo');
assert.equal(provider.issues.length,1);assert.equal(provider.issues[0].sourceRef,source);
assert.equal(provider.issues[0].source.comments.length,0); // local checkpoint is never a provider comment
assert(!JSON.stringify(provider).includes(args.acquired));assert.equal(refs.keys().length,n);
const packetRef='packet:'+url;
assert.throws(()=>resolvePublicCpsContext(archive,packetRef),/explicit_public_checkpoint_projection_required/);
const publicSource=put(objects,{schema:'cogentia.public-github-comment-observation/v1',access:'unauthenticated',observed_at:'2026-12-22T00:01:00Z',comment:{html_url:'https://github.com/fixture/repo/issues/1#issuecomment-2',body:'Public next task.'}});
put(refs,{schema:'cogentia.cps-public-context/v1',packet_ref:url,checkpoint_ref:first.local_checkpoint,visibility:'public',public_source_ref:publicSource,excerpt:'Public next task.'});
const publicContext=resolvePublicCpsContext(archive,packetRef);assert.equal(publicContext.text,'Public next task.');assert.equal(publicContext.checkpoint_ref,first.local_checkpoint);assert(!JSON.stringify(publicContext).includes(args.acquired));
const second=offlineCpsWorkControl(archive,{...args,acquired:'Another observation',next:'Second task'});assert.equal(offlineCpsWorkControl(archive,{op:'resume',ref:target}).next_action,'Second task');assert.equal(resolveCpsArtifactSource(archive,target).chain.length,2);
const branch=JSON.parse(refs.get(second.local_checkpoint).body);put(refs,{...branch,recorded_at:'2026-12-22T01:00:00Z'});assert.throws(()=>resolveCpsArtifactSource(archive,target),/fork_requires_reconciliation/);
const freshRefs=store(),freshObjects=store();const fresh={refs:freshRefs,objects:freshObjects,listRefs:freshRefs.keys};for(const r of refs.keys().slice(0,-1))freshRefs.put(refs.get(r).body);for(const r of objects.keys())freshObjects.put(objects.get(r).body);const newer='2026-12-23T00:00:00Z';const nextObs=put(freshObjects,{repository:'fixture/repo',issue:{number:82,id:1,state:'open',title:'changed upstream',updated_at:newer},comments:[]});const nextM=put(freshRefs,{schema:'cop.github-issue-observation-manifest/v1',repository:'fixture/repo',completed_at:newer,issues:[{number:82,id:1,state:'open',comments:0,sha256:hash(nextObs)}]});put(freshRefs,{schema:'cop.github-issue-backup-sweep/v1',completed_at:newer,repositories:[{repository:'fixture/repo',manifest:hash(nextM)}]});assert.equal(offlineCpsWorkControl(fresh,{op:'resume',ref:target}).continuity,'provider_baseline_changed_requires_reconciliation');
console.log(JSON.stringify({ok:true,checkpoint_resume:true,idempotency:true,chain:true,fork_refusal:true,provider_baseline_conflict:true,no_provider_mutation:true}));

// Reviewed append-only provider evolution preserves the local semantic receipt
// and the exact prior public disclosure, without copying private checkpoint text.
function reconciliationFixture({edit=false,semantic=false}={}){
 const rr=store(),oo=store(),a={refs:rr,objects:oo,listRefs:rr.keys};
 for(const r of refs.keys()){
  const v=JSON.parse(refs.get(r).body);
  if(v.schema===CPS_ARTIFACT_BINDING&&r!==first.local_checkpoint)continue;
  rr.put(refs.get(r).body);
 }
 for(const r of objects.keys())oo.put(objects.get(r).body);
 const previous=JSON.parse(oo.get(source).body),updated_at='2026-12-24T00:00:00Z';
 const extra=semantic?{id:2,body:JSON.parse(refs.get(second.local_checkpoint).body).checkpoint_body}:{id:2,body:'Later diagnostic evidence, not a new task.'};
 const observation=put(oo,{...previous,issue:{...previous.issue,updated_at,...(edit?{title:'new task'}:{})},comments:[...previous.comments,extra]});
 const manifest=put(rr,{schema:'cop.github-issue-observation-manifest/v1',repository:'fixture/repo',completed_at:updated_at,issues:[{number:82,id:1,state:'open',comments:1,sha256:hash(observation)}]});
 put(rr,{schema:'cop.github-issue-backup-sweep/v1',completed_at:updated_at,repositories:[{repository:'fixture/repo',manifest:hash(manifest)}]});
 const options={ref:target,expected_checkpoint:first.local_checkpoint,expected_source:observation,public_projection:publicContext.projection_ref,review:'Reviewed the diagnostic addition; existing next action remains relevant.',now:new Date(updated_at)};
 return {a,options};
}
{
 const {a,options}=reconciliationFixture();const before=a.listRefs().length;
 assert.throws(()=>reconcilePublicCpsBaseline(a,{...options,expected_source:source}),/baseline_advanced/);
 assert.equal(a.listRefs().length,before);
 const reconciled=reconcilePublicCpsBaseline(a,options);assert(reconciled.ok);assert.equal(reconciled.added_comments,1);assert.equal(a.listRefs().length,before+2);
 const latest=resolvePublicCpsContext(a,packetRef);assert.equal(latest.text,publicContext.text);assert.equal(latest.public_source_ref,publicContext.public_source_ref);assert.equal(latest.checkpoint_ref,reconciled.checkpoint_ref);
 assert.equal(offlineCpsWorkControl(a,{op:'resume',ref:target}).next_action,args.next);
 assert.equal(resolveCpsArtifactSource(a,target).chain.length,2);
 assert.equal(reconciled.authority_granted,false);assert.equal(reconciled.execution_performed,false);
 assert(!JSON.stringify(latest).includes(options.review));
 assert.throws(()=>reconcilePublicCpsBaseline(a,options),/baseline_advanced/);assert.equal(a.listRefs().length,before+2);
}
for(const [opts,error] of [[{edit:true},/not_append_only/],[{semantic:true},/semantic_checkpoint_changed/]]){
 const {a,options}=reconciliationFixture(opts),before=a.listRefs().length;
 assert.throws(()=>reconcilePublicCpsBaseline(a,options),error);assert.equal(a.listRefs().length,before);
}
console.log('CPS_REVIEWED_BASELINE_RECONCILIATION_PASS');

// A commissioned mission retains its journal-bound historical public context
// when independent work advances the shared issue. Generic resume stays stale.
{
 const {a}=reconciliationFixture({semantic:true}),before=a.listRefs().length;
 assert.throws(()=>resolvePublicCpsContext(a,packetRef),/local_checkpoint_unavailable_or_conflicting/);
 assert.deepEqual(resolvePublicCpsContext(a,packetRef,{pinned:publicContext}),publicContext);
 assert.throws(()=>resolvePublicCpsContext(a,packetRef,{pinned:{...publicContext,projection_ref:source}}),/commissioned_context_binding_invalid/);
 assert.throws(()=>resolvePublicCpsContext(a,packetRef,{pinned:{...publicContext,public_source_ref:source}}),/commissioned_context_binding_invalid/);
 assert.equal(a.listRefs().length,before);
 const changed=reconciliationFixture({edit:true});
 assert.throws(()=>resolvePublicCpsContext(changed.a,packetRef,{pinned:publicContext}),/commissioned_context_source_changed/);
}
console.log('CPS_COMMISSIONED_CONTEXT_PIN_PASS');

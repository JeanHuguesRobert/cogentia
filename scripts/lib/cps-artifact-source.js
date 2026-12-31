// Local binding for the existing CPS checkpoint protocol. No provider calls,
// no new packet identity, no synthetic provider comments persisted.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import { cpsWorkControl, parseIssueRef } from './cps-work-control.js';
export const CPS_ARTIFACT_BINDING = 'cogentia.cps-work-control-artifact/v1';
const ref=h=>'artifact:file:sha256:'+h;
const hex=/^[a-f0-9]{64}$/;
const refPattern=/^artifact:file:sha256:([a-f0-9]{64})$/;
export function defaultCpsArchiveRoot(){return process.platform==='win32'?path.join(os.homedir(),'operium-handoffs','snapshots','github-issues'):path.join(os.homedir(),'.local/state/cogentia/cognitive-backup/issues');}
export async function openCpsArchive(root=defaultCpsArchiveRoot(),{readOnly=true}={}){
  const {createFsArtifactStore}=await import('../../../inseme/packages/cop-core/src/cop-event-artifacts.js');
  const stat=fs.lstatSync(root);if(!stat.isDirectory()||stat.isSymbolicLink()||(process.platform!=='win32'&&((stat.mode&0o077)!==0||stat.uid!==process.getuid())))throw Error('cps_archive_not_private');
  if(process.platform==='win32'){
    const quoted="'"+root.replaceAll("'","''")+"'";
    const script=`$ErrorActionPreference='Stop';$a=Get-Acl -LiteralPath ${quoted};$s=[System.Security.Principal.WindowsIdentity]::GetCurrent().User;if(-not $a.AreAccessRulesProtected -or @($a.Access).Count -ne 1 -or $a.Access[0].IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -ne $s.Value){exit 1}`;
    execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,stdio:'ignore',timeout:15000});
  }
  const opts={layout:'flat',sidecars:false,contentType:'application/json'};
  for(const kind of ['refs','objects']){const s=fs.lstatSync(path.join(root,kind));if(!s.isDirectory()||s.isSymbolicLink())throw Error('cps_archive_invalid_binding');}
  const refs=createFsArtifactStore({...opts,rootDir:path.join(root,'refs'),suffix:'.json',readOnly});
  const objects=createFsArtifactStore({...opts,rootDir:path.join(root,'objects'),suffix:'.json.gz',compression:'gzip',readOnly:true});
  return {refs,objects,listRefs:()=>fs.readdirSync(path.join(root,'refs'),{withFileTypes:true}).filter(e=>e.isFile()&&/^[a-f0-9]{64}\.json$/.test(e.name)).map(e=>ref(e.name.slice(0,64)))};
}
function read(store,r){if(!refPattern.test(r))throw Error('invalid_artifact_ref');const a=store.get(r);if(!a)throw Error('missing_cps_artifact');return JSON.parse(a.body.toString('utf8'));}
function newest(a){return a.sort((x,y)=>Date.parse(y.value.completed_at)-Date.parse(x.value.completed_at)||x.ref.localeCompare(y.ref))[0];}
// The same committed provider source is used for individual resume and discovery.
function providerSnapshot(archive,repository,entries){
  const sameRepo=r=>String(r||'').toLowerCase()===repository.toLowerCase();
  const manifests=entries.filter(e=>e.value.schema==='cop.github-issue-observation-manifest/v1'&&sameRepo(e.value.repository));
  if(!manifests.length||manifests.some(e=>!Number.isFinite(Date.parse(e.value.completed_at))))throw Error('cps_provider_observation_unavailable');
  const latest=newest(manifests);
  const sweeps=entries.filter(e=>e.value.schema==='cop.github-issue-backup-sweep/v1'&&e.value.repositories?.some(r=>sameRepo(r.repository)&&ref(r.manifest)===latest.ref));
  if(!sweeps.length||sweeps.some(e=>!Number.isFinite(Date.parse(e.value.completed_at))))throw Error('cps_latest_observation_not_committed');
  return {latest,sweep:newest(sweeps),sameRepo};
}
function providerIssue(archive,snapshot,item){
  if(!hex.test(item.sha256))throw Error('cps_issue_observation_invalid');
  const sourceRef=ref(item.sha256),source=read(archive.objects,sourceRef);
  if(!snapshot.sameRepo(source.repository)||source.issue.number!==item.number||source.issue.id!==item.id||source.issue.state!==item.state||source.comments.length!==item.comments)throw Error('cps_observation_identity_mismatch');
  return {source,sourceRef};
}
// Caller supplies an admitted repository; only observed provider content, not
// private local checkpoints or invented provider comments, enters discovery.
export function readCpsProviderIssues(archive,repository){
  const entries=archive.listRefs().map(r=>({ref:r,value:read(archive.refs,r)}));
  const snapshot=providerSnapshot(archive,repository,entries);
  return {repository,observed_at:snapshot.latest.value.completed_at,manifest_ref:snapshot.latest.ref,
    issues:snapshot.latest.value.issues.map(item=>providerIssue(archive,snapshot,item))};
}
export function resolveCpsArtifactSource(archive,rawRef){
  const target=parseIssueRef(rawRef),entries=archive.listRefs().map(r=>({ref:r,value:read(archive.refs,r)}));
  const snapshot=providerSnapshot(archive,target.repo,entries),{latest,sweep,sameRepo}=snapshot;
  const items=latest.value.issues.filter(i=>i.number===target.number);
  if(items.length!==1||!hex.test(items[0].sha256))throw Error('cps_issue_not_in_latest_observation');
  const {source,sourceRef}=providerIssue(archive,snapshot,items[0]);
  const local=entries.filter(e=>e.value.schema===CPS_ARTIFACT_BINDING&&e.value.packet_ref===target.url);
  const byRef=new Map(local.map(e=>[e.ref,e]));const children=new Map();
  for(const e of local){const v=e.value;if(!refPattern.test(v.source_observation)||!refPattern.test(v.source_manifest)||!refPattern.test(v.source_sweep)||typeof v.checkpoint_body!=='string'||!Number.isFinite(Date.parse(v.recorded_at)))throw Error('invalid_local_cps_checkpoint');
    const prior=v.previous_checkpoint??null;if(prior!==null&&!byRef.has(prior))throw Error('cps_checkpoint_ancestor_missing');if(children.has(prior))throw Error('cps_checkpoint_fork_requires_reconciliation');children.set(prior,e);
    if(!Array.isArray(v.evidence_refs)||!v.evidence_refs.length)throw Error('cps_checkpoint_evidence_missing');
    const basis=read(archive.objects,v.source_observation),manifest=read(archive.refs,v.source_manifest),campaign=read(archive.refs,v.source_sweep);
    if(!sameRepo(basis.repository)||basis.issue.number!==target.number||!sameRepo(manifest.repository)||!manifest.issues?.some(i=>i.number===target.number&&ref(i.sha256)===v.source_observation)||!campaign.repositories?.some(r=>sameRepo(r.repository)&&ref(r.manifest)===v.source_manifest))throw Error('cps_checkpoint_basis_mismatch');
    for(const evidence of v.evidence_refs)read(archive.objects,evidence);
  }
  const chain=[];let cursor=null;while(children.has(cursor)){const e=children.get(cursor);if(chain.includes(e))throw Error('cps_checkpoint_cycle');chain.push(e);cursor=e.ref;}if(chain.length!==local.length)throw Error('cps_checkpoint_chain_incomplete');
  const head=chain.at(-1)||null;
  // Never silently carry a local next action across a different provider baseline.
  const stale=!!head&&head.value.source_observation!==sourceRef;
  const issue={state:source.issue.state,title:source.issue.title,url:target.url,updatedAt:source.issue.updated_at,comments:[...source.comments]};
  if(!stale)for(const e of chain){issue.comments.push({body:e.value.checkpoint_body,created_at:e.value.recorded_at,local_artifact_ref:e.ref});}
  return {target,issue,sourceRef,manifestRef:latest.ref,sweepRef:sweep.ref,sourceUpdatedAt:source.issue.updated_at,head,chain,stale};
}
export function offlineCpsWorkControl(archive,args){
  const s=resolveCpsArtifactSource(archive,args.ref);
  const provenance={mode:'offline',source_observation:s.sourceRef,source_manifest:s.manifestRef,source_sweep:s.sweepRef,source_updated_at:s.sourceUpdatedAt,local_checkpoint:s.head?.ref||null,local_history:s.chain.map(e=>e.ref),provider_freshness:'last_observed_only',control_refs:['cogentia/instructions/AGENTS.shared.md',s.target.repo.split('/')[1]+'/AGENTS.md']};
  if(s.stale)return {ok:false,packet_ref:s.target.url,continuity:'provider_baseline_changed_requires_reconciliation',...provenance,authority_granted:false,execution_performed:false};
  if(args.participate||args.handlerInstanceRef||args.signalRef||args.scope)throw Error('offline CPS v1 supports semantic checkpoint handoff, not participation declarations');
  const evidence=args.evidenceRef?[args.evidenceRef]:[];for(const e of evidence)read(archive.objects,e);
  if(args.op==='resume'&&evidence.length)throw Error('offline resume is read-only');
  if(args.op!=='resume'&&!evidence.length)throw Error('offline checkpoint requires --evidence artifact reference');
  let published=null;
  const result=cpsWorkControl({...args,issue:s.issue,writeComment:(_target,body)=>{
    const value={schema:CPS_ARTIFACT_BINDING,packet_ref:s.target.url,source_observation:s.sourceRef,source_manifest:s.manifestRef,source_sweep:s.sweepRef,previous_checkpoint:s.head?.ref||null,recorded_at:new Date().toISOString(),evidence_refs:evidence,checkpoint_body:body};
    const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');const p=archive.refs.put(bytes);if(!archive.refs.get(p.artifact_ref)?.body.equals(bytes))throw Error('cps_checkpoint_readback_failed');published=p.artifact_ref;return true;
  }});
  if(result.deduplicated&&args.op!=='resume'&&!published){
    if(!s.head||!s.head.value.checkpoint_body.includes(result.receipt.receipt_id)||JSON.stringify(s.head.value.evidence_refs)!==JSON.stringify(evidence))throw Error('checkpoint_reuse_requires_matching_local_evidence');
  }
  // The merged comment array is only an in-memory binding for the existing
  // CPS parser. It is not a provider projection, nor evidence of participation.
  if(result.participation){result.participation.coverage.source='archived_provider_comments_and_local_semantic_checkpoints';}
  return {...result,...provenance,local_checkpoint:published||provenance.local_checkpoint,evidence_refs:published?evidence:(s.head?.value.evidence_refs||[]),github_mutation:false,authority_granted:false,execution_performed:false};
}

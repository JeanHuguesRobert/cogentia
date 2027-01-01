/** #402 / #341. Resident, reconstructible work projection. The owning Issue
 * journal is the source of explicit graph declarations, never this Map.
 * Public/private filtering precedes traversal and counts. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {openCpsArchive} from './cps-artifact-source.js';
import {upstream,downstream} from './dependency-janus.js';
import {publicVisibility,combinePublicVisibility} from './graph-visibility.js';
const exec=promisify(execFile), marker='<!-- cogentia:work-graph -->';
const predicates=new Set(['has_part','depends_on','references','derived_from','supersedes','contradicts','materializes']);
const issuePattern=/^https:\/\/github\.com\/([a-z0-9_.-]+\/[a-z0-9_.-]+)\/issues\/([1-9]\d*)(?:::([a-z0-9][a-z0-9_-]{0,79}))?$/i;
export function workId(raw){
 const s=String(raw||'').trim().replace(/^([\w.-]+\/[\w.-]+)#([1-9]\d*)(?=::|$)/,'https://github.com/$1/issues/$2');
 const m=issuePattern.exec(s);
 if(!m||!Number.isSafeInteger(Number(m[2])))throw Error('invalid_work_id');
 return 'https://github.com/'+m[1].toLowerCase()+'/issues/'+m[2]+(m[3]?'::'+m[3]:'');
}
const owner=id=>workId(id).split('::')[0], repoOf=id=>issuePattern.exec(workId(id))[1].toLowerCase();
const bounded=(x,n)=>typeof x==='string'&&x.trim()&&x.length<=n?x.trim():null;
export function normalizeWorkDeclaration(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid_declaration');
 const op=raw.op,subject=workId(raw.subject);
 if(op==='declare'){
  if(!subject.includes('::')||!bounded(raw.label,240)||Object.keys(raw).some(k=>!['op','subject','label','state'].includes(k))||
   (raw.state!==undefined&&!bounded(raw.state,120)))throw Error('invalid_local_work');
  return {op,subject,label:raw.label.trim(),...(raw.state!==undefined?{state:raw.state.trim()}:{})};
 }
 if(!['relate','unrelate'].includes(op)||!predicates.has(raw.predicate)||Object.keys(raw).some(k=>!['op','subject','predicate','object'].includes(k)))throw Error('invalid_relation');
 const object=workId(raw.object);
 if(subject===object)throw Error('self_relation');
 if(raw.predicate==='materializes'&&(subject.includes('::')||!object.includes('::')||owner(object)===subject))throw Error('invalid_materialization');
 return {op,subject,predicate:raw.predicate,object};
}
export function declarationBody(raw){return marker+'\n~~~json\n'+JSON.stringify(normalizeWorkDeclaration(raw))+'\n~~~';}
function parseDeclaration(body,issue){
 const match=/^<!-- cogentia:work-graph -->\r?\n~~~json\r?\n([^\r\n]+)\r?\n~~~\s*$/.exec(String(body||''));
 if(!match)return null;
 try{const x=normalizeWorkDeclaration(JSON.parse(match[1]));return owner(x.subject)===issue?x:null;}catch{return null;}
}
function references(text,repo){
 const ids=new Set();
 const take=(_,r,n)=>{try{ids.add(workId(r+'#'+n));}catch{}return ' ';};
 const rest=String(text||'').replace(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)/gi,take)
  .replace(/\b([\w.-]+\/[\w.-]+)#(\d+)\b/g,take);
 for(const m of rest.matchAll(/(?:^|[^\w])#(\d+)\b/g))take('',repo,m[1]);
 return ids;
}
const relationKey=(s,p,o)=>JSON.stringify([s,p,o]);
export function projectIssue({repository,issue,comments},observedAt){
 const id=workId(issue.html_url||issue.url),repo=String(repository).toLowerCase();
 if(repoOf(id)!==repo||issue.pull_request||!Array.isArray(comments))throw Error('invalid_issue_observation');
 const url=issue.html_url||issue.url;
 const node={id,url,kind:'packet',constitution:'constituted',observation:'observed',label:String(issue.title||'').slice(0,240),state:String(issue.state||'').toLowerCase(),
  repository:repo,updated_at:issue.updated_at||issue.updatedAt||null,observed_at:observedAt,source:url};
 const locals=new Map(),edges=new Map(),candidates=new Map(),history=[];
 const sourceDates=record=>({source_created_at:record.created_at??record.createdAt??null,
  source_updated_at:record.updated_at??record.updatedAt??null,observed_at:observedAt});
 function observe(body,source,record){
  const d=parseDeclaration(body,id);
  if(d){
   const dates=sourceDates(record);let effective_change;
   if(d.op==='declare'){
    const prior=locals.get(d.subject);
    effective_change=!prior||prior.label!==d.label||prior.declared_state!==(d.state??null);
    locals.set(d.subject,{id:d.subject,kind:'packet',constitution:'potential',observation:'observed',label:d.label,declared_state:d.state??null,
      repository:repo,owner_ref:id,source,...dates});
   }else{
    const key=relationKey(d.subject,d.predicate,d.object),prior=edges.has(key);
    effective_change=d.op==='relate'?!prior:prior;
    if(d.op==='unrelate')edges.delete(key);
    else edges.set(key,{subject:d.subject,predicate:d.predicate,object:d.object,source,epistemic_status:'declared',...dates});
   }
   // Reconstruct from the declarations actually visible today. The dates
   // belong to the source records, not invented dates of semantic validity.
   history.push({...d,source,...dates,effective_change});
   return;
  }
  for(const target of references(body,repo))if(target!==id&&!candidates.has(target))
   candidates.set(target,{subject:id,predicate:'potential_reference',object:target,source,epistemic_status:'candidate_unverified'});
 }
 observe(issue.body,url,issue);
 for(const c of [...comments].sort((a,b)=>String(a.created_at||a.createdAt||'').localeCompare(String(b.created_at||b.createdAt||''))||Number(a.id||0)-Number(b.id||0))){
  const source=c.html_url||c.url;
  if(typeof source==='string'&&source.startsWith(url+'#issuecomment-'))observe(c.body,source,c);
 }
 return {node,locals:[...locals.values()],edges:[...edges.values()],candidates:[...candidates.values()],
  comment_count:comments.length,history};
}
async function gh(args){
 const {stdout}=await exec('gh',args,{encoding:'utf8',timeout:45000,maxBuffer:64*1024*1024,env:{...process.env,GH_PROMPT_DISABLED:'1'}});
 return stdout;
}
function jsonLines(raw){return raw.split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s));}
async function pages(endpoint){return jsonLines(await gh(['api','--paginate',endpoint,'--jq','.[] | @json']));}
export const githubWorkSource={
 async list(repo){return (await pages('repos/'+repo+'/issues?state=open&per_page=100')).filter(i=>!i.pull_request);},
 async issue(id){const base=owner(id),m=issuePattern.exec(base);
  const endpoint='repos/'+m[1]+'/issues/'+m[2];
  const issue=JSON.parse(await gh(['api',endpoint]));
  if(issue.pull_request||workId(issue.html_url)!==base)throw Error('not_an_issue');
  const comments=await pages(endpoint+'/comments?per_page=100');
  if(issue.comments!==comments.length)throw Error('issue_changed_during_read');
  return {repository:m[1],issue,comments};
 },
 async write(id,body){
  const m=issuePattern.exec(owner(id));
  return JSON.parse(await gh(['api','--method','POST','repos/'+m[1]+'/issues/'+m[2]+'/comments','-f','body='+body]));
 }
};
export async function archiveWorkRows({archive,admitted}={}){
 const a=archive||await openCpsArchive();
 const read=(store,ref)=>JSON.parse(store.get(ref).body.toString('utf8'));
 const ref=h=>'artifact:file:sha256:'+h;
 const sweeps=a.listRefs().map(r=>({ref:r,value:read(a.refs,r)})).filter(e=>e.value.schema==='cop.github-issue-backup-sweep/v1')
  .sort((a,b)=>Date.parse(b.value.completed_at)-Date.parse(a.value.completed_at));
 const rows=new Map(),coverage=new Map();
 // Latest committed manifest per admitted repository (partial sweep keeps its
 // preceding repository observation, not an orphan manifest).
 for(const {value:sweep} of sweeps)for(const r of sweep.repositories||[]){
  const repo=String(r.repository||'').toLowerCase();
  if(!admitted.has(repo)||coverage.has(repo))continue;
  const manifest=read(a.refs,ref(r.manifest));
  if(manifest.repository.toLowerCase()!==repo)throw Error('manifest_identity_mismatch');
  const projected=[];
  for(const item of manifest.issues){
   if(item.state!=='open')continue;
   const source=read(a.objects,ref(item.sha256));
   if(source.repository.toLowerCase()!==repo||source.issue.id!==item.id||source.issue.number!==item.number||
    source.issue.state!==item.state||source.comments.length!==item.comments)throw Error('observation_identity_mismatch');
   projected.push(projectIssue(source,manifest.completed_at));
  }
  for(const row of projected)rows.set(row.node.id,row);
  coverage.set(repo,{repository:repo,status:'archive',observed_at:manifest.completed_at});
 }
 return {rows,coverage};
}
function allowedRepo(repo,admitted,scope){const p=admitted.get(repo);return p==='public'||(scope==='private'&&p==='private');}
export function projectWorkGraph(rows,coverage,admitted,{scope='public',id=null,direction=null,depth=4,detail='full'}={}){
 if(!['public','private'].includes(scope)||!['summary','full'].includes(detail))throw Error('invalid_graph_view');
 const nodes=new Map();let relations=[];
 const visible=id=>allowedRepo(repoOf(id),admitted,scope);
 const visibilityOf=id=>publicVisibility(admitted.get(repoOf(id)));
 const annotate=n=>({...n,public_visibility:visibilityOf(n.id)});
 for(const row of rows.values()){
  if(!visible(row.node.id)||row.node.state!=='open')continue;
  nodes.set(row.node.id,annotate(row.node));
  for(const n of row.locals)nodes.set(n.id,annotate(n));
 }
 // A materialized work can outlive its original owning Issue. Include only
 // the explicitly referenced local work from a retained historical observation.
 for(const row of rows.values())if(nodes.has(row.node.id))for(const e of row.edges){
  if(e.predicate!=='materializes'||!visible(e.object)||nodes.has(e.object))continue;
  const local=rows.get(owner(e.object))?.locals.find(n=>n.id===e.object);
  if(local)nodes.set(local.id,annotate(local));
 }
 for(const row of rows.values())for(const edge of [...row.edges,...row.candidates]){
  if(!nodes.has(edge.subject)||!visible(edge.object))continue;
  // Do not infer the existence/closure of a target absent from this snapshot.
  // Explicit declared references to a non-observed target remain inspectable.
  if(!nodes.has(edge.object)&&edge.epistemic_status==='declared'){
   nodes.set(edge.object,{id:edge.object,kind:null,constitution:null,observation:'not_observed',repository:repoOf(edge.object),state:null,public_visibility:combinePublicVisibility(visibilityOf(edge.object),'unknown')});
  }
  if(nodes.has(edge.object))relations.push(edge);
 }
 // Resolve an explicit, unambiguous incarnation without copying its source
 // description or dependency declarations. Conflicts stay as inspectable
 // relations; never choose an incarnation by arrival order.
 const byIssue=new Map(),byWork=new Map(),aliases=new Map();
 for(const edge of relations)if(edge.predicate==='materializes'){
  const a=byIssue.get(edge.subject)||[],b=byWork.get(edge.object)||[];
  a.push(edge);b.push(edge);byIssue.set(edge.subject,a);byWork.set(edge.object,b);
 }
 for(const [issue,edges] of byIssue){
  if(edges.length!==1)continue;
  const edge=edges[0],local=nodes.get(edge.object),actual=nodes.get(issue);
  if(byWork.get(edge.object).length!==1||local?.kind!=='packet'||local.constitution!=='potential'||actual?.kind!=='packet'||actual.constitution!=='constituted')continue;
  aliases.set(issue,local.id);
  nodes.set(local.id,{...local,public_visibility:combinePublicVisibility(local.public_visibility,actual.public_visibility),constitution:'constituted',url:actual.url,state:actual.state,materialization:{id:issue,url:actual.url,source:edge.source,observed_at:actual.observed_at}});
  nodes.delete(issue);
 }
 const canonical=x=>aliases.get(x)||x;
 relations=relations.filter(e=>!(e.predicate==='materializes'&&aliases.get(e.subject)===e.object)).map(e=>{
  const subject=canonical(e.subject),object=canonical(e.object);
  const public_visibility=combinePublicVisibility(visibilityOf(e.subject),nodes.get(subject)?.public_visibility,nodes.get(object)?.public_visibility);
  return {...e,public_visibility,...(subject===e.subject&&object===e.object?{}:{subject,object,asserted_subject:e.subject,asserted_object:e.object})};
 });
 const meta=[...admitted].filter(([r])=>allowedRepo(r,admitted,scope)).map(([r])=>coverage.get(r)||{repository:r,status:'not_observed',observed_at:null});
 const report={ok:true,coverage:meta,complete:meta.length>0&&meta.every(x=>x.status==='live'),summary:{entities:nodes.size,relations:relations.length},
  entities:[...nodes.values()],relations};
 if(id!==null){
  const requested=workId(id);id=canonical(requested);
  const lookup=requested===id?{}:{requested_id:requested};
  if(!nodes.has(id))return {ok:false,error:'not_observed'};
  if(direction&&!['upstream','downstream'].includes(direction))throw Error('invalid_direction');
  if(direction)return {ok:true,...lookup,entity:nodes.get(id),...((direction==='upstream'?upstream:downstream)(relations,id,{depth})),coverage:meta,complete:report.complete};
  // History is an exact-node view, not another active edge set. Retractions
  // survive reconstruction; Janus still traverses only current relations.
  const declaration_history=[];
  for(const row of rows.values())for(const h of row.history||[]){
   if(!visible(h.subject)||h.object&&!visible(h.object))continue;
   const subject=canonical(h.subject),object=h.object?canonical(h.object):null;
   if(subject!==id&&object!==id)continue;
   declaration_history.push({...h,public_visibility:combinePublicVisibility(visibilityOf(h.subject),visibilityOf(h.object||h.subject),nodes.get(subject)?.public_visibility??visibilityOf(h.subject),object?(nodes.get(object)?.public_visibility??visibilityOf(h.object)):visibilityOf(h.subject)),
    ...(subject!==h.subject?{projected_subject:subject}:{}),...(object&&object!==h.object?{projected_object:object}:{})});
  }
  declaration_history.sort((a,b)=>String(a.source_created_at??'').localeCompare(String(b.source_created_at??''))||a.source.localeCompare(b.source,undefined,{numeric:true}));
  return {ok:true,...lookup,entity:nodes.get(id),incoming:relations.filter(r=>r.object===id),outgoing:relations.filter(r=>r.subject===id),declaration_history,coverage:meta,complete:report.complete};
 }
 if(detail==='summary'){delete report.entities;delete report.relations;}
 return report;
}
export function createWorkGraph({source=githubWorkSource,loadArchive=archiveWorkRows,now=()=>new Date(),refreshMs=300000}={}){
 let rows=new Map(),coverage=new Map(),boot=null,lastRefresh=0,inflight=null,queue=Promise.resolve();
 const serial=fn=>{const job=queue.then(fn);queue=job.catch(()=>{});return job;};
 async function initialize(admitted){
  if(!boot)boot=loadArchive({admitted}).then(x=>{rows=x.rows;coverage=x.coverage;}).catch(()=>{});
  await boot;
 }
 // Retrieve an explicitly referenced historical owner only when absent from
 // the open projection. No broad historical scan and no hidden endpoint read.
 async function hydrateMaterializations(admitted,scope){
  const needed=new Set();
  for(const row of rows.values())if(row.node.state==='open'&&allowedRepo(row.node.repository,admitted,scope))
   for(const e of row.edges)if(e.predicate==='materializes'&&allowedRepo(repoOf(e.object),admitted,scope)&&!rows.has(owner(e.object)))needed.add(owner(e.object));
  if(!needed.size)return;
  await serial(async()=>{for(const id of needed){
   if(rows.has(id))continue;
   try{const row=projectIssue(await source.issue(id),now().toISOString());if(row.node.id===id)rows.set(id,row);}catch{/* unresolved remains explicit */}
  }});
 }
 async function refresh(admitted){
  await initialize(admitted);
  if(inflight)return inflight;
  inflight=serial(async()=>{
   const next=new Map(rows),cov=new Map(coverage),jobs=[...admitted.keys()];
   // Only the repository's current open list is needed; unchanged comments
   // already have a source observation in RAM. Bounded concurrent providers.
   await Promise.all(Array.from({length:Math.min(3,jobs.length)},async()=>{
    for(;;){
     const repo=jobs.shift();if(!repo)break;
     try{
      const list=await source.list(repo), fresh=new Map();
      for(const issue of list){
       const id=workId(issue.html_url||issue.url),old=rows.get(id);
       if(repoOf(id)!==repo||issue.state!=='open'||fresh.has(id))throw Error('invalid_open_list');
       const at=now().toISOString();
       if(old&&old.node.updated_at===issue.updated_at&&old.comment_count===issue.comments)
        fresh.set(id,{...old,node:{...old.node,observed_at:at}});
       else fresh.set(id,projectIssue(await source.issue(id),at));
      }
      for(const [id,row] of next)if(row.node.repository===repo)next.delete(id);
      for(const [id,row] of fresh)if(row.node.state==='open')next.set(id,row);
      cov.set(repo,{repository:repo,status:'live',observed_at:now().toISOString()});
     }catch{cov.set(repo,{...cov.get(repo),repository:repo,status:'unavailable',observed_at:cov.get(repo)?.observed_at??null});}
    }
   }));
   rows=next;coverage=cov;lastRefresh=now().getTime();
  }).finally(()=>{inflight=null;});
  return inflight;
 }
 return {
  async read(admitted,options={}){
   if(options.scope!==undefined&&!['public','private'].includes(options.scope))throw Error('invalid_graph_view');
   await initialize(admitted);
   if(options.refresh&&options.id){
    const id=owner(options.id);
    if(!allowedRepo(repoOf(id),admitted,options.scope||'public'))return {ok:false,error:'not_observed'};
    await serial(async()=>{
     const row=projectIssue(await source.issue(id),now().toISOString());
     if(row.node.state==='open')rows.set(id,row);else rows.delete(id);
    });
   }else if(options.refresh||rows.size===0)await refresh(admitted);
   else if(options.autoRefresh!==false&&now().getTime()-lastRefresh>=refreshMs&&!inflight)void refresh(admitted).catch(()=>{});
   await hydrateMaterializations(admitted,options.scope||'public');
   return projectWorkGraph(rows,coverage,admitted,options);
  },
  async write(admitted,raw){
   const d=normalizeWorkDeclaration(raw),repo=repoOf(d.subject),scope=admitted.get(repo);
   if(!['public','private'].includes(scope)||d.object&&(!admitted.has(repoOf(d.object))||scope==='public'&&admitted.get(repoOf(d.object))!=='public'))
    throw Error('relation_target_not_admitted');
   await initialize(admitted);
   return serial(async()=>{
    const sourceId=owner(d.subject),before=await source.issue(sourceId);
    if(before.issue.state!=='open')throw Error('owning_issue_not_open');
    const row=projectIssue(before,now().toISOString());
    if(d.op!=='declare'&&d.subject!==sourceId&&!row.locals.some(n=>n.id===d.subject))throw Error('unknown_subject');
    if(d.op==='relate'&&owner(d.object)!==sourceId){
     const target=projectIssue(await source.issue(owner(d.object)),now().toISOString());
     if(d.object!==target.node.id&&!target.locals.some(n=>n.id===d.object))throw Error('unknown_object');
    }else if(d.op==='relate'&&d.object!==sourceId&&!row.locals.some(n=>n.id===d.object))throw Error('unknown_object');
    const key=d.op==='declare'?null:relationKey(d.subject,d.predicate,d.object);
    const current=d.op==='declare'?row.locals.find(n=>n.id===d.subject):row.edges.find(e=>relationKey(e.subject,e.predicate,e.object)===key);
    const same=d.op==='declare'?current?.label===d.label&&current.declared_state===(d.state??null):d.op==='relate'?!!current:!current;
    if(same){rows.set(sourceId,row);return {ok:true,deduplicated:true,persisted:!!current,source:current?.source??null};}
    const body=declarationBody(d),receipt=await source.write(sourceId,body);
    const after=await source.issue(sourceId);
    const comment=after.comments.find(c=>c.id===receipt.id&&c.body===body);
    if(!comment||typeof comment.html_url!=='string')throw Error('source_write_unconfirmed');
    rows.set(sourceId,projectIssue(after,now().toISOString()));
    return {ok:true,persisted:true,deduplicated:false,source:comment.html_url,declaration:d};
   });
  }
 };
}

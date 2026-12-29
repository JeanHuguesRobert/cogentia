// The same index generator, with immutable Git inputs rather than checkout
// content. Scope is public and explicit; no checkout, fetch or inference here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import * as yaml from 'js-yaml';
import {publishedRepos,pinPublishedCorpus,readPublishedFileAtRevision} from './published-corpus.js';
import {buildIndexRefresh,publishIndexRefresh} from '../living-book-factory/index-refresh.mjs';

const phase='book_index_refresh',scopeRel='research/indexing-scope.yml';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const safeRel=s=>typeof s==='string'&&s.length>0&&s.length<=512&&!/[\\\x00-\x1f]/.test(s)&&!s.split('/').some(v=>!v||v==='.'||v==='..');
const pilotScope=(raw)=>{
 const s=yaml.load(raw);
 if(s?.schema!=='living-book.index-refresh-scope/v0'||s.visibility!=='public'||
 !Array.isArray(s.registries)||!s.registries.length||s.registries.length>100||
 !Array.isArray(s.books)||!s.books.length||s.books.length>100||
 ![...s.registries,s.global_policy,...s.books].every(safeRel))throw Error('invalid_index_scope');
 return s;
};

export function runConfiguredBookIndexRefresh({root,registryPath,cacheRoot,cacheOnly=false,
 scope='all',view='public',maxWallTimeMs=20000,isIdle=()=>false,
 indexCache=path.join(os.homedir(),'.local/state/cogentia/book-indexes'),
 reportOnly=false,refreshEvidence}={}){
 const started=Date.now(),deadline=started+Math.min(20000,maxWallTimeMs);
 const receipt=(status,code,extra={})=>({phase,status,code,elapsed_ms:Date.now()-started,...extra});
 const guard=()=>{
  const reason=Date.now()>=deadline?'book_index_wall_budget_exhausted':!isIdle()?'foreground_or_system_demand':null;
  if(reason)throw Object.assign(Error(reason),{deferred:true});
 };
 if(view!=='public'||scope!=='all')return receipt('skipped','outside_public_pilot_scope');
 if(!Number.isFinite(maxWallTimeMs)||maxWallTimeMs<=0)return receipt('deferred','book_index_wall_budget_exhausted');
 let stage;
 try{
  guard();
  const opts={root,registryPath,view:'public',scope:'all',cacheRoot,cacheOnly};
  const admitted=new Map(publishedRepos(opts).map(r=>[r.name,r]));
  const pins=new Map(),origins=new Map();
  function pin(repo){
   guard();
   if(!admitted.has(repo))throw Error('index_repo_not_admitted');
   if(!pins.has(repo)){
    const [p]=pinPublishedCorpus({...opts,scope:repo,deadlineMs:deadline});
    pins.set(repo,p);
   }
   return pins.get(repo);
  }
  function read(repo,rel,{optional=false}={}){
   guard();
   if(!safeRel(rel))throw Error('invalid_index_source_path');
   const p=pin(repo),r=admitted.get(repo);
   let file;
   try{file=readPublishedFileAtRevision(r,p.revision,rel,{deadline,maxBytes:2*1024*1024});}
   catch(e){if(optional&&e.message==='published_file_not_found')return null;throw e;}
   return file.bytes;
  }
  const scopeBytes=read('cogentia',scopeRel),cfg=pilotScope(scopeBytes.toString('utf8'));
  const needed=new Set(['cogentia',...[...cfg.registries,cfg.global_policy,...cfg.books].map(s=>s.split('/')[0])]);
  const blocked=refreshEvidence?.health?.blocked;
  // A failure in a dependency must not be presented as a fresh generation.
  if(refreshEvidence?.failed&&(!Array.isArray(blocked)||!blocked.length||blocked.some(r=>needed.has(r.repo))))return receipt('PARTIAL','published_refresh_failed');
  for(const name of needed)pin(name);
  stage=fs.mkdtempSync(path.join(os.tmpdir(),'cogentia-index-snapshot-'));
  let count=0,totalBytes=0;
  function materialize(repo,rel,{optional=false,bytes}={}){
   guard();
   if(!safeRel(rel))throw Error('invalid_index_source_path');
   const target=path.join(stage,repo,rel);
   if(origins.has(target))return target;
   const body=bytes??read(repo,rel,{optional});
   if(body===null)return null;
   if(++count>2000||(totalBytes+=body.length)>32*1024*1024)throw Error('index_snapshot_limit');
   // No private Markdown enters a staged public index, including notes/resources.
   if(rel.endsWith('.md')){
    const fm=body.toString('utf8').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    const m=fm?yaml.load(fm[1]):null;
    if(m?.visibility!=='public'||m.published===false||[m.privacy_level,m.confidentiality].some(v=>v&&v!=='public')||m.public_presence&&m.public_presence!=='full')throw Error('index_requires_public_source');
   }
   fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
   fs.writeFileSync(target,body,{flag:'wx',mode:0o600});
   origins.set(target,{repo,rel,sha256:sha(body)});
   return target;
  }
  const split=s=>{const [repo,...rest]=s.split('/');return [repo,rest.join('/')];};
  materialize('cogentia',scopeRel,{bytes:scopeBytes});
  for(const item of [...cfg.registries,cfg.global_policy])materialize(...split(item));
  for(const item of cfg.books){
   const [repo,project]=split(item);
   if(!/^projects\/[a-z0-9-]+$/.test(project))throw Error('invalid_index_project');
   const mf=materialize(repo,project+'/living-book.yml'),manifest=yaml.load(fs.readFileSync(mf,'utf8'));
   const rel=manifest?.projection?.selection;
   if(!safeRel(rel))throw Error('invalid_index_selection');
   const sf=materialize(repo,project+'/'+rel),selection=yaml.load(fs.readFileSync(sf,'utf8'));
   const selectedPath=declared=>{
    if(!safeRel(declared))throw Error('invalid_index_selection_source');
    const global=declared.startsWith('projects/')||selection.source_scope==='corpus-public'&&declared.startsWith('research/');
    const relative=global?declared:project+'/'+declared;
    if(!relative.startsWith(project+'/')&&!(selection.source_scope==='corpus-public'&&relative.startsWith('research/')))throw Error('index_selection_scope_escape');
    return relative;
   };
   for(const k of ['chapters','magazine','cases','annexes','editorial_notes']){
    const v=selection[k]||[],values=typeof v==='string'?[v]:v;
    if(!Array.isArray(values))throw Error('invalid_index_selection_source');
    for(const d of values)materialize(repo,selectedPath(d));
   }
   if(selection.edition_identity){
    if(!safeRel(selection.edition_identity))throw Error('invalid_index_edition_identity');
    materialize(repo,project+'/'+selection.edition_identity);
   }
   for(const resource of selection.resources||[]){
    if(!safeRel(resource?.source))throw Error('invalid_index_resource');
    materialize(repo,resource.source);
   }
   materialize(repo,project+'/indexing-keys.yml',{optional:true});
  }
  // Match the manual builder's per-file revision, not the unrelated tip.
  const sourceCache=new Map();
  function sourceFor(file,raw){
   guard();
   const origin=origins.get(file);
   if(!origin||sha(raw)!==origin.sha256)throw Error('index_snapshot_source_mismatch');
   if(sourceCache.has(file))return sourceCache.get(file);
   const p=pin(origin.repo),r=admitted.get(origin.repo);
   const revision=execFileSync('git',['-C',r.path,'log','-1','--format=%H',p.revision,'--',':(top)'+origin.rel],{
    encoding:'utf8',timeout:Math.max(1,deadline-Date.now()),maxBuffer:4096,
    env:{...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1',GIT_ALLOW_PROTOCOL:''}
   }).trim();
   if(!/^[a-f0-9]{40,64}$/.test(revision))throw Error('index_source_revision_unavailable');
   const fullName=r.github_full_name||'JeanHuguesRobert/'+r.name;
   const source={repo:fullName,path:origin.rel,revision,sha256:origin.sha256,url:'https://github.com/'+fullName+'/blob/'+revision+'/'+origin.rel.split('/').map(encodeURIComponent).join('/')};
   sourceCache.set(file,source);return source;
  }
  const bundle=buildIndexRefresh({reposRoot:stage,scopeFile:path.join(stage,'cogentia',scopeRel),sourceFor,guard});
  // Guard against ref changes during the build and publishing into a real checkout.
  function publishGuard(){
   guard();
   for(const [name,p] of pins){
    const [current]=pinPublishedCorpus({...opts,scope:name,deadlineMs:deadline});
    if(current.revision!==p.revision)throw Error('index_published_refs_changed');
   }
  }
  bundle.root=path.resolve(root);
  bundle.checkouts=[...needed].map(name=>fs.realpathSync(admitted.get(name).path));
  publishGuard();
  if(reportOnly&&!fs.existsSync(indexCache))return receipt('completed','index_cache_not_initialized',{report_only:true,generation:bundle.generation,global_keys:bundle.manifest.global_keys,candidates:bundle.manifest.candidates});
  if(!reportOnly&&!fs.existsSync(indexCache))fs.mkdirSync(indexCache,{recursive:true,mode:0o700});
  const result=publishIndexRefresh(bundle,{cache:indexCache,check:reportOnly,guard:publishGuard});
  return receipt('completed',result.status,{report_only:reportOnly,current:result.ok,generation:result.generation,global_keys:result.global_keys,
   books:result.books.length,documents:result.books.reduce((n,b)=>n+b.documents,0),candidates:result.candidates,
   source_revisions:[...pins.values()].map(({repo,revision})=>({repo,revision}))});
 }catch(e){
  if(e.deferred||e.code==='AUDIT_DEADLINE'||e.code==='ETIMEDOUT')return receipt('deferred',e.deferred?e.message:'book_index_wall_budget_exhausted');
  // Do not leak local file paths or command output into shared COP receipts.
  return receipt('PARTIAL',/^[a-z_]+$/.test(e.message)&&/^(index_|invalid_index_|published_)/.test(e.message)?e.message:'book_index_refresh_unavailable');
 }finally{if(stage)fs.rmSync(stage,{recursive:true,force:true});}
}

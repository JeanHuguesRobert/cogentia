// Rebuild a coherent derived generation. No authored file is modified.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import * as yaml from 'js-yaml';
import {buildBookIndex,indexMarkdown,indexKeyProducts,collectIndexKeyInbox} from './analytical-index.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=x=>JSON.stringify(x,null,2)+'\n';
const inside=(root,file)=>file===root||file.startsWith(root+path.sep);
function admittedPath(root,relative){
 if(typeof relative!=='string'||!relative||path.isAbsolute(relative)||relative.split('/').some(s=>!s||s==='.'||s==='..'||!/^[-\w.]+$/.test(s)))throw Error('invalid_index_scope_path');
 // The registry can intentionally alias a repository checkout (e.g.
 // barons-Mariani on Fracta2). Resolve that checkout once, never a link
 // within it. Source bytes are still checked against published Git.
 const [repo,...rest]=relative.split('/');
 const checkout=fs.realpathSync(path.join(root,repo));
 const expected=path.join(checkout,...rest),target=fs.realpathSync(expected);
 if(!inside(checkout,target)||target!==expected)throw Error('index_scope_path_escape');
 return target;
}
export function buildIndexRefresh({reposRoot,scopeFile,sourceFor,guard=()=>{}}){
 const root=fs.realpathSync(reposRoot),scope=fs.realpathSync(scopeFile),raw=fs.readFileSync(scope,'utf8');
 if(!inside(root,scope))throw Error('index_scope_outside_repositories');
 const cfg=yaml.load(raw);
 if(cfg?.schema!=='living-book.index-refresh-scope/v0'||cfg.visibility!=='public'||
   Object.keys(cfg).some(k=>!['schema','visibility','registries','global_policy','books'].includes(k))||
   !Array.isArray(cfg.registries)||!cfg.registries.length||cfg.registries.length>100||
   !Array.isArray(cfg.books)||!cfg.books.length||cfg.books.length>100||
   new Set(cfg.books).size!==cfg.books.length||new Set(cfg.registries).size!==cfg.registries.length)throw Error('invalid_index_scope');
 const registries=cfg.registries.map(r=>admittedPath(root,r)),policy=admittedPath(root,cfg.global_policy);
 const books=cfg.books.map(r=>admittedPath(root,r)).sort();
 const files=new Map(),products=[],summaries=[],inputs=[];
 const checkouts=[...new Set([...cfg.registries,cfg.global_policy,...cfg.books].map(r=>fs.realpathSync(path.join(root,r.split('/')[0]))))];
 for(const project of books){
  guard();
  const index=buildBookIndex(project,registries,policy,{sourceFor}),p=indexKeyProducts(index),book=index.book;
  if(!/^[a-z0-9][a-z0-9-]{0,80}$/.test(book)||summaries.some(s=>s.book===book))throw Error('invalid_or_duplicate_book');
  products.push(p);inputs.push(index.inputs);
  files.set(book+'/analytical-index.md',indexMarkdown(index));
  files.set(book+'/analytical-index.json',json(index));
  for(const name of ['local','locations','proposals'])files.set(book+'/index-'+name+'.json',json(p[name]));
  summaries.push({book,documents:index.inputs.documents.length,entries:index.entries.length,local_keys:p.local.additions.length,proposals:p.proposals.keys.length});
 }
 const inbox=collectIndexKeyInbox(products);
 files.set('index-global.json',json(products[0].global));
 files.set('index-inbox.json',json(inbox));
 // Revalidate all pinned input bytes after building: concurrent changes
 // cannot silently create a mixed set of derivatives.
 for(const input of inputs){
  for(const d of [...input.registries,...input.documents,input.local_policy,input.manifest,input.selection,products[0].global.policy_source].filter(Boolean)){
   const source=d.source??d;
   if(!source.repo||!source.path||!d.sha256)throw Error('missing_index_input_provenance');
   const file=admittedPath(root,source.repo.split('/').at(-1)+'/'+source.path);
   if(sha(fs.readFileSync(file))!==d.sha256)throw Error('index_inputs_changed_during_refresh');
  }
 }
 if(fs.readFileSync(scope,'utf8')!==raw)throw Error('index_scope_changed_during_refresh');
 const manifest={schema:'living-book.index-refresh/v0',scope_sha256:sha(raw),global_keys:products[0].global.keys.length,
  books:summaries,candidates:inbox.candidates.length,files:[...files].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([name,bytes])=>({name,sha256:sha(bytes)}))};
 const generation=sha(json(manifest));
 files.set('manifest.json',json({...manifest,generation}));
 return {root,checkouts,files,generation,manifest};
}
// Single verified reader for the current derivative, used by editorial
// review and public navigation. Never expose the cache directory as a server.
export function readIndexGeneration(cache,expectedGeneration){
 const root=fs.realpathSync(cache);
 const bounded=(file,max)=>{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>max||fs.realpathSync(file)!==file)throw Error('index_cache_input_invalid');
  return fs.readFileSync(file);
 };
 const pointer=JSON.parse(bounded(path.join(root,'current.json'),4096)),generation=pointer.generation;
 if(!/^[a-f0-9]{64}$/.test(generation)||pointer.manifest!==generation+'/manifest.json'||expectedGeneration&&generation!==expectedGeneration)throw Error('index_cache_generation_mismatch');
 const dir=path.join(root,generation);
 const manifest=JSON.parse(bounded(path.join(dir,'manifest.json'),65536));
 const {generation:g,...body}=manifest;
 if(g!==generation||sha(json(body))!==generation)throw Error('index_cache_generation_mismatch');
 function read(name){
  if(!/^(?:[a-z0-9-]+\/)?[a-z0-9-]+\.json$/.test(name))throw Error('index_cache_input_invalid');
  const bytes=bounded(path.join(dir,name),8*1024*1024),entry=manifest.files.find(f=>f.name===name);
  if(!entry||sha(bytes)!==entry.sha256)throw Error('index_cache_input_digest_mismatch');
  return JSON.parse(bytes);
 }
 return {generation,manifest,read};
}
function verifyGeneration(dir,files){
 if(!fs.existsSync(dir)||fs.realpathSync(dir)!==dir||!fs.statSync(dir).isDirectory())return false;
 for(const [name,bytes] of files){
  const file=path.join(dir,name);
  if(!fs.existsSync(file)||fs.realpathSync(file)!==file||!fs.statSync(file).isFile()||fs.readFileSync(file,'utf8')!==bytes)return false;
 }
 return true;
}
export function publishIndexRefresh(bundle,{cache,check=false,guard=()=>{}}){
 const target=path.resolve(cache);
 // No output in authored repositories. Cache must be an explicit, existing
 // directory outside the shared repository root, not a symlink.
 if(!fs.existsSync(target)||fs.realpathSync(target)!==target||!fs.statSync(target).isDirectory()||inside(bundle.root,target)||inside(target,bundle.root)||bundle.checkouts.some(root=>inside(root,target)||inside(target,root)))throw Error('index_cache_requires_separate_existing_directory');
 const dir=path.join(target,bundle.generation),current=path.join(target,'current.json');
 const pointer=json({schema:'living-book.index-refresh-pointer/v0',generation:bundle.generation,manifest:bundle.generation+'/manifest.json'});
 if(fs.existsSync(current)&&(!fs.lstatSync(current).isFile()||fs.realpathSync(current)!==current))throw Error('invalid_index_current_pointer');
 const identical=verifyGeneration(dir,bundle.files);
 const currentMatches=fs.existsSync(current)&&fs.readFileSync(current,'utf8')===pointer;
 if(check)return {ok:identical&&currentMatches,status:identical&&currentMatches?'current':'stale',generation:bundle.generation,...bundle.manifest};
 if(fs.existsSync(dir)&&!identical)throw Error('index_generation_integrity_failure');
 guard();
 if(!identical){
  const tmp=fs.mkdtempSync(path.join(target,'.index-refresh-'));
  try{
   for(const [name,bytes] of bundle.files){
    const file=path.join(tmp,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes,{flag:'wx'});
   }
   if(!verifyGeneration(tmp,bundle.files))throw Error('index_generation_verification_failed');
   try{fs.renameSync(tmp,dir);}catch(e){if(!verifyGeneration(dir,bundle.files))throw e;}
  }finally{if(fs.existsSync(tmp))fs.rmSync(tmp,{recursive:true,force:true});}
 }
 guard();
 if(!currentMatches){
  const tmp=fs.mkdtempSync(path.join(target,'.index-pointer-'));
  try{const file=path.join(tmp,'current.json');fs.writeFileSync(file,pointer,{flag:'wx'});fs.renameSync(file,current);}
  finally{fs.rmSync(tmp,{recursive:true,force:true});}
 }
 return {ok:true,status:identical&&currentMatches?'unchanged':'refreshed',generation:bundle.generation,...bundle.manifest};
}

// Private Handler-side source qualification (#375). A read-only structural
// step; not a Judgment, claim, authorization, write, or publication.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {load} from 'js-yaml';
import {marked} from 'marked';
import {readEditorialPayload} from './editorial-intake.mjs';
import {readerProfiles,editorialContext} from './editorial-profiles.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const rev=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const rel=x=>typeof x==='string'&&x.length<=512&&x.split('/').every(p=>/^[A-Za-z0-9_.-]+$/.test(p)&&p!=='.'&&p!=='..');
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]*$/.test(x);
const blocked=reason=>({ok:false,status:'blocked',reason});
function git(root,...args){return execFileSync('git',['-C',root,...args],{stdio:['ignore','pipe','ignore'],timeout:10000,maxBuffer:8*1024*1024});}
function text(root,...args){return git(root,...args).toString('utf8').trim();}
function blob(root,revision,name){
 if(!rev(revision)||!rel(name))throw Error('invalid_source_reference');
 const tree=text(root,'ls-tree',revision,'--',name);
 if(!/^100(644|755) blob [a-f0-9]+\t/.test(tree)||tree.split('\t')[1]!==name)throw Error('regular_committed_source_required');
 return git(root,'show',revision+':'+name);
}
function metadata(bytes){
 const raw=bytes.toString('utf8'),m=raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
 if(!m)throw Error('explicit_public_source_required');
 const meta=load(m[1]);
 if(meta?.visibility!=='public')throw Error('explicit_public_source_required');
 return {meta,body:raw.slice(m[0].length),bodyOffset:m[0].length};
}
function yaml(root,head,name){return load(blob(root,head,name).toString('utf8'));}
function sourcePath(book,p){
 if(!rel(p)||!p.endsWith('.md'))throw Error('invalid_selection_path');
 return p.startsWith('projects/')||p.startsWith('research/')?p:'projects/'+book+'/'+p;
}
// Resolve the CURRENT declared public reader, not an arbitrary path supplied
// by the page. Resource and integrated reader remain two forms of selection.
function selected(root,head,book,pathname,target){
 const prefix='projects/'+book+'/';
 if(pathname.startsWith('/ressources/')){
  const selection=prefix+'projections/resources-working.yml',data=yaml(root,head,selection);
  if(data.status!=='working'||data.frozen===true)throw Error('working_selection_required');
  const matches=(data.resources||[]).filter(r=>r.route===pathname&&r.editorial_edit===true&&r.source===target.source.path);
  if(matches.length!==1||target.anchor!=='resource-'+matches[0].id)throw Error('source_not_selected');
  return {selection,entry:matches[0],reader:'resource'};
 }
 const exists=text(root,'ls-tree',head,'--',prefix+'living-book.yml');
 const manifest=prefix+(exists?'living-book.yml':'manifest.yml'),m=yaml(root,head,manifest);
 if(m.book?.id!==book||!rel(m.projection?.selection))throw Error('working_manifest_required');
 const selection=prefix+m.projection.selection,data=yaml(root,head,selection);
 if(data.status!=='working'||data.frozen!==false)throw Error('working_selection_required');
 // Reader opt-in is the explicit, locally selected publication profile.
 const paths=['chapters','magazine','cases','annexes'].flatMap(k=>[data[k]||[]].flat().map(p=>sourcePath(book,p)));
 if(paths.filter(p=>p===target.source.path).length!==1)throw Error('source_not_selected');
 return {selection,manifest,reader:'integrated',index:paths.indexOf(target.source.path)};
}
function originalBlob(root,head,source){
 if(source.revision!==undefined){
  if(!rev(source.revision))throw Error('invalid_source_revision');
  git(root,'merge-base','--is-ancestor',source.revision,head);
  const bytes=blob(root,source.revision,source.path);
  if(sha(bytes)!==source.sha256)throw Error('original_source_hash_mismatch');
  return {bytes,revision:source.revision};
 }
 // Historical Capable notes predate explicit Git revision. Search only the
 // bounded history of the already admitted source, never the entire Corpus.
 const candidates=[head,...text(root,'log','-64','--format=%H',head,'--',source.path).split('\n')];
 for(const revision of new Set(candidates)){
  if(!rev(revision))continue;
  let bytes;try{bytes=blob(root,revision,source.path)}catch{continue}
  if(sha(bytes)===source.sha256)return {bytes,revision};
 }
 throw Error('original_source_revision_unresolved');
}
function locate(body,target){
 const exact=target.selector.exact;
 if(target.object?.type==='table'){
  const tables=[];
  marked.walkTokens(marked.lexer(body),token=>{if(token.type==='table')tables.push(token);});
  // Plain marked HTML has newline separators between cells. DataTables
  // may remove them when it enhances the same table. Both witnessed DOM
  // encodings refer to the same header; never use the ordinal alone.
  const norm=x=>x.replace(/\s+/gu,' ').trim();
  const matches=tables.map((t,i)=>({i,cells:t.header.map(c=>c.text)}))
    .filter(t=>['',' '].some(separator=>norm(t.cells.join(separator))===norm(exact)));
  if(matches.length===1)return {kind:'table_header',object:{type:'table',id:'table-'+(matches[0].i+1)}};
  return {kind:'semantic_review_required',reason:'table_header_not_unique'};
 }
 const positions=[];
 for(let i=body.indexOf(exact);i>=0;i=body.indexOf(exact,i+1)){positions.push(i);if(positions.length>1)break;}
 if(positions.length===1)return {kind:'literal_unique',start:positions[0],end:positions[0]+exact.length};
 // DOM positions/context refer to rendered text, not Markdown offsets.
 return {kind:'semantic_review_required',reason:positions.length?'quote_not_unique':'quote_not_literal_markdown'};
}
function derivedRoute(root,head,selection,current){
 const generator=selection.entry?.editorial_generator;
 const batches=current.meta.documentary_provenance?.register_batches;
 if(!generator&&!batches&&current.meta.document_role!=='derived')return null;
 const inputs=[];
 if(Array.isArray(batches)){
  for(const entry of batches){
   if(!rel(entry.source)||!rev(entry.revision)||!hash(entry.sha256))throw Error('invalid_derived_provenance');
   git(root,'merge-base','--is-ancestor',entry.revision,head);
   if(sha(blob(root,entry.revision,entry.source))!==entry.sha256)throw Error('derived_input_hash_mismatch');
   inputs.push({path:entry.source,revision:entry.revision,sha256:entry.sha256,
      current_sha256:sha(blob(root,head,entry.source))});
  }
 }
 if(generator!==undefined&&(!rel(generator)||!generator.startsWith('scripts/')))throw Error('invalid_editorial_generator');
 return {kind:'generated_projection',direct_edit:false,inputs,
   generator:generator?{path:generator,revision:head,sha256:sha(blob(root,head,generator))}:null};
}
export function resolveEditorialSource(state,{root,repository,profile}={}){
 try{
  const t=state?.target,s=t?.source;
  if(!slug(profile?.book_id)||t?.book!==profile.book_id||!rel(s?.path)||!hash(s.sha256)||
     typeof t.selector?.exact!=='string'||!t.selector.exact.trim()||t.selector.exact.length>8000||
     (s.repository!==undefined&&s.repository!==repository))return blocked('source_scope_mismatch');
  const url=new URL(t.url);
  if(!profile.readers.includes(url.origin+url.pathname)||url.username||url.password)return blocked('reader_scope_mismatch');
  root=fs.realpathSync(root);
  if(fs.realpathSync(text(root,'rev-parse','--show-toplevel'))!==root)return blocked('corpus_root_mismatch');
  const remote=text(root,'remote','get-url','origin').match(/^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/);
  if(!remote||remote[1]!==repository)return blocked('repository_identity_mismatch');
  const head=text(root,'rev-parse','HEAD');
  const selection=selected(root,head,t.book,url.pathname,t);
  const bytes=blob(root,head,s.path),current=metadata(bytes);
  const original=originalBlob(root,head,s),old=metadata(original.bytes);
  const route=derivedRoute(root,head,selection,current)||{kind:'editorial_source',direct_edit:true};
  const touched=[s.path,selection.selection,...(selection.manifest?[selection.manifest]:[]),
    ...(route.generator?[route.generator.path]:[]),...(route.inputs||[]).map(i=>i.path)];
  if(text(root,'status','--porcelain','--',...touched))return blocked('working_source_has_uncommitted_changes');
  const before=locate(old.body,t),after=locate(current.body,t);
  const unchanged=sha(bytes)===s.sha256;
  let status='source_verified';
  if(before.kind==='semantic_review_required'||after.kind==='semantic_review_required'||
     (t.object&&before.object?.id!==t.object.id))status='needs_judgment';
  else if(!unchanged)status='reanchored_candidate';
  if(route.kind==='generated_projection'&&!route.generator)status='needs_judgment';
  return {ok:true,status,source_ref:{repository,path:s.path,revision:head,sha256:sha(bytes)},
    original_ref:{repository,path:s.path,revision:original.revision,sha256:s.sha256},
    selection:selection.selection,unchanged,anchor:{original:before,current:after},route,
    // These are UTF-16 offsets in the current Markdown body, not a patch.
    ...(route.direct_edit&&status!=='needs_judgment'&&after.kind==='literal_unique'?{literal_range:{start:current.bodyOffset+after.start,end:current.bodyOffset+after.end}}:{})};
 }catch(e){return blocked(e?.code?'source_git_evidence_unavailable':String(e.message).slice(0,200));}
}
// The explicit caller owns the existing private handler authority. This
// function reads its single CPS payload, not a list of other user notes.
export function prepareEditorialWork({registry,repository,id,book}={}){
 const profile=readerProfiles(registry,[book])[0],context=editorialContext(profile);
 const record=repository.load(id),p=record?.context?.production_proposal;
 if(p?.origin_ref!==context.origin_ref||p.return_contract?.owner_ref!==context.owner_ref||
    p.work_ref!==context.work_ref)return blocked('continuation_scope_mismatch');
 const state=readEditorialPayload(repository,id);
 if(!state)return blocked('editorial_payload_unavailable');
 const config=JSON.parse(fs.readFileSync(registry,'utf8'));
 const entries=config.repos.filter(x=>x.name==='barons-Mariani');
 if(entries.length!==1)return blocked('canonical_corpus_required');
 const root=path.resolve(path.dirname(registry),entries[0].path);
 const qualification=resolveEditorialSource(state,{root,repository:'JeanHuguesRobert/barons-Mariani',profile});
 return {ok:qualification.ok,status:qualification.status,continuation_id:id,qualification,
   ...(qualification.ok?{intention:state.intention,target:state.target}:{}),
   provider_dispatched:false,publication_authorized:false};
}

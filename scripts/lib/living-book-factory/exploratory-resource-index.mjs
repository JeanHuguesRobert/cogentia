/** Local discovery projection. Never part of chunks, embeddings or Guide serving. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {loadManifest,validateManifest} from './manifest.js';
import {loadWorkingSelection} from './projection-selection.js';
import {chunkMarkdown} from '../markdown-chunker.js';
import {extractFrontmatter} from '../frontmatter-validator.js';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
export const EXPLORATORY_POLICY='living-book-resource-local-fts/v1';
export const PUBLIC_LOCAL_POLICY='public-local-fts/v1';
const key=(repo,rel)=>JSON.stringify([repo,rel]);
export const exploratoryKey=key;

// The pilot uses exactly the existing validated working resource selections,
// not directory membership or a guess about documentary authority.
export function resourceDiscoveryEvidence(root){
 const result=new Map();let base,entries;
 try{base=fs.realpathSync(root);const projects=path.join(base,'projects');
  if(fs.realpathSync(projects)!==projects)return result;
  entries=fs.readdirSync(projects,{withFileTypes:true}).filter(e=>e.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name));
 }catch{return result;}
 for(const e of entries){
  if(!/^[a-z0-9][a-z0-9-]*$/.test(e.name))continue;
  const dir=path.join(base,'projects',e.name),manifest=path.join(dir,'living-book.yml'),selection='projections/resources-working.yml',selectionPath=path.join(dir,selection);
  try{
   if(fs.realpathSync(dir)!==dir||fs.realpathSync(manifest)!==manifest||fs.realpathSync(selectionPath)!==selectionPath)continue;
   if(fs.statSync(manifest).size>256000||fs.statSync(selectionPath).size>256000)continue;
   const raw=fs.readFileSync(manifest,'utf8'),{manifest:m}=loadManifest(raw);
   if(m.book?.id!==e.name||!validateManifest(m).valid)continue;
   const selected=loadWorkingSelection(dir,{...m,projection:{selection}},{resourcesOnly:true});
   for(const resource of selected.resources){
    const rel=path.relative(base,resource.absolute).split(path.sep).join('/');
    if(rel!==resource.source||result.has(rel))continue;
    result.set(rel,{policy:EXPLORATORY_POLICY,manifest:path.relative(base,manifest),manifest_sha256:sha(raw),
      selection:path.relative(base,selected.selectionFile),selection_sha256:selected.selectionSha256,
      resource_id:resource.id,source_sha256:resource.sha256});
   }
  }catch{/* invalid or absent producer contract: no admission */}
 }
 return result;
}
// Public-local is an explicit registry rollout policy. Scope is checked by
// the caller using the same repo/document visibility and ignore predicates.
export function readExploratorySource(root,rel){
 if(typeof rel!=='string'||!rel.endsWith('.md')||path.isAbsolute(rel)||rel.includes('\\')||rel.split('/').some(s=>!s||s==='.'||s==='..'))return null;
 try{const base=fs.realpathSync(root),file=path.join(base,rel),stat=fs.statSync(file);
  if(fs.realpathSync(file)!==file||!stat.isFile()||stat.size>1000000)return null;
  return fs.readFileSync(file,'utf8');
 }catch{return null;}
}
export function publicLocalDiscoveryEvidence(repo,doc,raw){
 if(typeof raw!=='string')return null;
 const parsed=extractFrontmatter(raw);
 if(parsed.attempted&&parsed.error)return null; // malformed visibility is not public evidence
 const fm=parsed.data||{};
 for(const v of [fm.visibility,fm.privacy_level,fm.confidentiality,repo.policy?.visibility,repo.policy?.privacy])
  if(v!==undefined&&v!==null&&v!==''&&String(v).toLowerCase()!=='public')return null;
 for(const v of [fm.public_presence,fm.publicPresence,repo.policy?.public_presence])
  if(v!==undefined&&v!==null&&v!==''&&String(v).toLowerCase()!=='full')return null;
 return {policy:PUBLIC_LOCAL_POLICY,visibility_source:doc.visibility.source,
  registry_policy_sha256:sha(JSON.stringify(repo.policy||{})),source_sha256:sha(raw)};
}
export function exploratoryDocument(doc,evidence,raw){
 if(!evidence||doc.role!=='unknown'||doc.role_confidence!=='weak'||(evidence.policy===EXPLORATORY_POLICY&&doc.frontmatter?.visibility!=='public')||
    doc.visibility?.level!=='public'||doc.visibility?.public_presence!=='full'||doc.index?.ignored||
    sha(raw)!==evidence.source_sha256)return null;
 const fragments=chunkMarkdown(raw,doc.title);
 if(!fragments.length)return null;
 return {repo:doc.repo,path:doc.rel,title:doc.title,role:doc.role,role_confidence:doc.role_confidence,proof:evidence,fragments};
}
export function writeExploratoryProjection(db,entries,{scope="selected-resources"}={}){
 db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS exploratory_fts USING fts5(
  repo UNINDEXED,path UNINDEXED,title,heading_path,start_line UNINDEXED,end_line UNINDEXED,text,
  proof UNINDEXED,tokenize='unicode61 remove_diacritics 2');
  DELETE FROM exploratory_fts;`);
 const put=db.prepare('INSERT INTO exploratory_fts(repo,path,title,heading_path,start_line,end_line,text,proof) VALUES(?,?,?,?,?,?,?,?)');
 const ordered=[...entries.values()].sort((a,b)=>key(a.repo,a.path).localeCompare(key(b.repo,b.path)));
 let fragments=0;
 for(const d of ordered)for(const c of d.fragments){put.run(d.repo,d.path,d.title,c.heading_path,c.start_line,c.end_line,c.text,JSON.stringify(d.proof));fragments++;}
 return {policy:scope==="public-local"?PUBLIC_LOCAL_POLICY:EXPLORATORY_POLICY,scope,documents:ordered.length,fragments,hash:sha(JSON.stringify(ordered)),external_eligible:false};
}
export function hasExploratoryProjection(db){
 return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='exploratory_fts'").get();
}
export function verifyExploratoryProjection(db,doc){
 if(!doc||!hasExploratoryProjection(db))return false;
 const rows=db.prepare('SELECT title,heading_path,start_line,end_line,text,proof FROM exploratory_fts WHERE repo=? AND path=? ORDER BY rowid').all(doc.repo,doc.path);
 return rows.length===doc.fragments.length&&rows.every((r,i)=>{
  const c=doc.fragments[i];return r.title===doc.title&&r.heading_path===c.heading_path&&r.start_line===c.start_line&&r.end_line===c.end_line&&r.text===c.text&&r.proof===JSON.stringify(doc.proof);
 });
}

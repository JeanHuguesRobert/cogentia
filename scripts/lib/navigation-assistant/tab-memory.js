/** Private lightweight tab working memory. One transaction = one attributable edit.
 * No page access, provider storage or work authority. Only native tab metadata. */
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const MAX=4096, empty=()=>({revision:0,value:{},recent:[]});
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const validRef=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function tabMemoryRef(browserId,tab){
 if(typeof browserId!=='string'||!Number.isSafeInteger(tab.id)||typeof tab.url!=='string'||!tab.url)return null;
 return createHash('sha256').update(JSON.stringify([browserId,tab.id,tab.url])).digest('hex');
}
/** Resolve only an already known, exact URL against native inventory metadata.
 * Do not choose a browser, duplicate tab or unavailable inventory by guess. */
export function locateTabMemory(inventories,url,store){
 if(typeof url!=='string'||!url||url.length>4096)throw Error('exact_tab_url_required');
 const matches=inventories.flatMap(b=>b.tabs.filter(t=>t.url===url).map(t=>({browser_id:b.browser_id,tab_id:t.id,ref:tabMemoryRef(b.browser_id,t)}))).filter(t=>t.ref);
 if(matches.length!==1)return {status:matches.length?'ambiguous':'not_observed',matches,complete:inventories.every(b=>b.status==='connected')};
 if(inventories.some(b=>b.status!=='connected'))return {status:'partial_inventory',matches,complete:false};
 const match=matches[0];return {status:'exact',...match,memory:store.read(match.ref),complete:true};
}
export function briefTabMemories(rows){
 return rows.filter(t=>t.memory?.revision>0).map(({memory,...t})=>({...t,revision:memory.revision,value:memory.value,last_write:memory.recent[0]?{at:memory.recent[0].at,declared_author:memory.recent[0].declared_author,source_ref:memory.recent[0].source_ref}:null}))
 .sort((a,b)=>(b.last_write?.at||'').localeCompare(a.last_write?.at||''));
}
function privatePath(p,dir){const s=fs.lstatSync(p);if((dir?!s.isDirectory():!s.isFile())||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('tab_memory_not_private');}
function checkJson(x,depth=0){if(depth>12)throw Error('memory_depth');if(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x))return;if(Array.isArray(x)){for(const v of x)checkJson(v,depth+1);return;}if(!plain(x))throw Error('memory_json_required');for(const [k,v] of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('memory_key_invalid');checkJson(v,depth+1);}}
function parsePatch(p){if(!plain(p)||!Object.keys(p).length)throw Error('memory_patch_object_required');checkJson(p);if(Buffer.byteLength(JSON.stringify(p))>MAX)throw Error('memory_patch_too_large');return p;}
export function createTabMemoryStore(root='/srv/cogentia/state'){
 if(!path.isAbsolute(root))throw Error('memory_absolute_root_required');privatePath(root,true);
 const file=path.join(root,'tab-memory.sqlite');
 function open(write=false){
  if(!fs.existsSync(file)){if(!write)return null;try{fs.closeSync(fs.openSync(file,'wx',0o600));}catch(e){if(e.code!=='EEXIST')throw e;}}
  privatePath(file,false);
  const db=new DatabaseSync(file,{readOnly:!write});
  try{db.exec('PRAGMA busy_timeout=5000');if(write)db.exec(`CREATE TABLE IF NOT EXISTS tab_memory_events(ref TEXT NOT NULL,revision INTEGER NOT NULL,at TEXT NOT NULL,declared_author TEXT NOT NULL,source_ref TEXT,uid INTEGER NOT NULL,patch TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(ref,revision));`);return db;}catch(e){db.close();throw e;}
 }
 function read(db,ref,limit=5){
  if(!validRef(ref))throw Error('invalid_memory_ref');if(!db)return empty();
  // The initial empty file may be observed while its first writer initializes.
  if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tab_memory_events'").get())return empty();
  const rows=db.prepare('SELECT revision,at,declared_author,source_ref,uid,patch,value FROM tab_memory_events WHERE ref=? ORDER BY revision DESC LIMIT ?').all(ref,limit);
  if(!rows.length)return empty();
  return {revision:rows[0].revision,value:JSON.parse(rows[0].value),recent:rows.map(({value,...e})=>({...e,patch:JSON.parse(e.patch)}))};
 }
 return {read(ref){const db=open();try{return read(db,ref)}finally{db?.close()}},readMany(refs){const db=open();try{if(db)db.exec('BEGIN');const result=new Map(refs.map(ref=>[ref,read(db,ref)]));if(db)db.exec('COMMIT');return result;}finally{db?.close()}},
 patch(ref,{revision,patch,declared_author,source_ref=null}){
  if(!validRef(ref)||!Number.isSafeInteger(revision)||revision<0)throw Error('memory_revision_required');
  if(typeof declared_author!=='string'||!declared_author.trim()||declared_author.length>120||source_ref!==null&&(typeof source_ref!=='string'||source_ref.length>500))throw Error('memory_provenance_required');
  parsePatch(patch);const db=open(true);try{db.exec('BEGIN IMMEDIATE');const before=read(db,ref);if(before.revision!==revision)throw Error('memory_revision_conflict');
   const value=Object.assign(Object.create(null),before.value);for(const [k,v] of Object.entries(patch)){if(v===null)delete value[k];else value[k]=v;}
   const encoded=JSON.stringify(value);if(Buffer.byteLength(encoded)>MAX)throw Error('memory_too_large');
   db.prepare('INSERT INTO tab_memory_events VALUES(?,?,?,?,?,?,?,?)').run(ref,revision+1,new Date().toISOString(),declared_author.trim(),source_ref,process.getuid(),JSON.stringify(patch),encoded);
   db.exec('COMMIT');return read(db,ref);
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e;}finally{db.close();}
 },history(ref,{limit=50,before=Number.MAX_SAFE_INTEGER}={}){if(!validRef(ref)||!Number.isSafeInteger(limit)||limit<1||limit>100||!Number.isSafeInteger(before))throw Error('history_bounds');const db=open();try{if(!db||!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tab_memory_events'").get())return [];return db.prepare('SELECT revision,at,declared_author,source_ref,uid,patch FROM tab_memory_events WHERE ref=? AND revision<? ORDER BY revision DESC LIMIT ?').all(ref,before,limit).map(e=>({...e,patch:JSON.parse(e.patch)}));}finally{db?.close()}}};
}

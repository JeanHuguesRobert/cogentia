/** Private lightweight tab working memory. One transaction = one attributable edit.
 * No page access, provider storage or work authority. Only native tab metadata. */
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const MAX=4096, empty=()=>({revision:0,value:{},recent:[]});
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const validRef=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
// Keep legacy native-tab references readable while introducing a stable
// conversation identity for exact canonical ChatGPT conversation URLs.
export function legacyTabMemoryRef(browserId,tab){
 if(typeof browserId!=='string'||!Number.isSafeInteger(tab.id)||typeof tab.url!=='string'||!tab.url)return null;
 return createHash('sha256').update(JSON.stringify([browserId,tab.id,tab.url])).digest('hex');
}
// Known history-navigation and ChatGPT tracking parameters change the locator,
// not the conversation identity. Preserve other query strings until their semantics
// are established. The exact URL is still used for every browser operation.
export function canonicalConversationUrl(value){
 if(typeof value!=='string')return null;
 const canonical=value.replace(/\?(?:src=history_search|utm_source=chatgpt\.com)$/,'');
 return /^https:\/\/chatgpt\.com\/c\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(canonical)?canonical:null;
}
export function tabMemoryRef(browserId,tab){
 const legacy=legacyTabMemoryRef(browserId,tab);
 if(!legacy)return null;
 const canonical=canonicalConversationUrl(tab.url);
 return canonical?createHash('sha256').update(JSON.stringify(['chatgpt-conversation:v1',canonical])).digest('hex'):legacy;
}
// The native ! marker is transient attention, not part of a cached label.
export function meaningfulConversationTitle(value){
 if(typeof value!=='string')return null;
 const title=value.trim().replace(/^! /,'').trim().slice(0,240);
 return title&&!/^ChatGPT$/i.test(title)&&!title.startsWith('[COGENTIA JUDGMENT')?title:null;
}
export function displayedConversationTitle(tab,remembered){
 const url=canonicalConversationUrl(tab.url);
 if(!url||meaningfulConversationTitle(tab.title)||String(tab.title||'').startsWith('[COGENTIA JUDGMENT'))return tab.title;
 const label=meaningfulConversationTitle(remembered)||'Conversation ChatGPT · '+url.split('/').at(-1).slice(0,8);
 return (String(tab.title||'').startsWith('! ')?'! ':'')+label;
}
// Same completeness criterion for both Navigator surfaces and native titles.
export function conversationBindingNeeded(memory){
 const v=memory?.value;
 return !v||!['work_ref','summary','next'].every(k=>typeof v[k]==='string'&&v[k].trim().length>0);
}
// Work association is declared by the Handler, not inferred from mentions.
// Keep the existing primary binding; secondary refs are ordered by relevance.
export function conversationWorkRefs(value={}){
 const valid=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=500;
 const primary=valid(value?.work_ref)?value.work_ref:null;
 const seen=new Set(primary?[primary]:[]),result=primary?[{ref:primary,role:'primary'}]:[];
 for(const ref of Array.isArray(value?.related_work_refs)?value.related_work_refs:[]){
  if(!valid(ref)||seen.has(ref))continue;
  seen.add(ref);result.push({ref,role:'related'});
 }
 return result;
}
export function issueWorkLabel(ref){
 const m=typeof ref==='string'&&ref.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/([1-9][0-9]*)$/);
 return m?{label:m[2]+'#'+m[3],number:'#'+m[3]}:null;
}
export function tabMemoryRefs(browserId,tab){
 return [...new Set([tabMemoryRef(browserId,tab),legacyTabMemoryRef(browserId,tab)].filter(Boolean))];
}
/** Resolve only an already known, exact URL against native inventory metadata.
 * Do not choose a browser, duplicate tab or unavailable inventory by guess. */
export function locateTabMemory(inventories,url,store){
 if(typeof url!=='string'||!url||url.length>4096)throw Error('exact_tab_url_required');
 const matches=inventories.flatMap(b=>b.tabs.filter(t=>t.url===url).map(t=>({browser_id:b.browser_id,tab_id:t.id,ref:tabMemoryRef(b.browser_id,t)}))).filter(t=>t.ref);
 if(matches.length!==1)return {status:matches.length?'ambiguous':'not_observed',matches,complete:inventories.every(b=>b.status==='connected')};
 if(inventories.some(b=>b.status!=='connected'))return {status:'partial_inventory',matches,complete:false};
 const match=matches[0];
 const tab=inventories.find(b=>b.browser_id===match.browser_id).tabs.find(t=>t.id===match.tab_id);
 const legacy=legacyTabMemoryRef(match.browser_id,tab);
 const values=store.readMany([...new Set([match.ref,legacy])]);
 const prior=legacy!==match.ref?values.get(legacy):null;
 return {status:'exact',...match,memory:values.get(match.ref),complete:true,
  ...(prior?.revision>0?{previous_native_memory:{ref:legacy,memory:prior}}:{})};
}
export function briefTabMemories(rows){
 return rows.filter(t=>t.memory?.revision>0).map(({memory,...t})=>({...t,revision:memory.revision,value:memory.value,last_write:memory.recent[0]?{at:memory.recent[0].at,declared_author:memory.recent[0].declared_author,source_ref:memory.recent[0].source_ref}:null}))
 .sort((a,b)=>(b.last_write?.at||'').localeCompare(a.last_write?.at||''));
}
/** Join persistent contributions to current observations without assigning
 * closed cells a live tab, or merging distinct authors/conversations.
 * The stored state is a checkpoint, not a provider readiness signal. */
// A signal is a reference for the next cognitive activation, not an
// instruction to launch a model. Baselines and already reviewed responses
// do not create work. Acknowledgment can accompany the ordinary note patch.
export function metacognitiveOpportunity(value){
 const c=value?.turn_cursor;
 if(c?.state!=='completed_observed'||!validRef(c.turn_ref)||
    !validRef(c.previous_turn_ref)||c.turn_ref===c.previous_turn_ref||
    value.turn_reviewed_ref===c.turn_ref)return null;
 return {kind:'review_observed_response',turn_ref:c.turn_ref,
   previous_turn_ref:c.previous_turn_ref,observed_at:c.observed_at,
   observation:c.observation};
}
export function projectDurableBrief(saved,live=[],{inventoryComplete=false}={}){
 const byRef=new Map();
 for(const row of live)for(const ref of row.refs||[row.ref]){
  if(!ref)continue;
  const locations=byRef.get(ref)||[];
  locations.push({browser_id:row.browser_id,tab_id:row.tab_id,title:row.title,site:row.site});
  byRef.set(ref,locations);
 }
 return {...saved,inventory_complete:inventoryComplete,entries:saved.entries.map(entry=>{
  const locations=byRef.get(entry.ref)||[];
  const opportunity=entry.historical?null:metacognitiveOpportunity(entry.value);
  return {...entry,observation:locations.length?'observed':'not_observed',locations,...(opportunity?{metacognitive_opportunity:opportunity}:{})};
 })};
}
/** Exact work lookup is evidence for a routing judgment, not a readiness
 * ranking. Historical and legacy associations remain recallable without
 * becoming suggested destinations under a different primary identity.
 * No activation, page inspection or mutation occurs here. */
export function projectWorkDestinations(brief,live,{currentRef=null}={}){
 const work=brief.work_ref;
 if(typeof work!=='string'||!work)throw Error('exact_work_ref_required');
 const entries=brief.entries.filter(e=>!e.historical&&e.value?.work_ref===work);
 const candidates=[];
 for(const entry of entries){
  for(const row of live){
   if(row.ref!==entry.ref||row.site!=='chatgpt.com')continue;
   candidates.push({browser_id:row.browser_id,tab_id:row.tab_id,title:row.title,ref:entry.ref,
    revision:entry.revision,declared_state:entry.value.state??null,last_write:entry.last_write??null});
  }
 }
 const complete=brief.inventory_complete===true&&brief.offset===0&&brief.next_offset===null;
 const current=entries.some(e=>e.ref===currentRef);
 const status=current?'current_work':!complete?'partial_observation':
  candidates.length>1?'multiple_observed':candidates.length===1?'one_observed':
  entries.length?'retained_only':brief.entries.length?'historical_only':'not_found';
 return {work_ref:work,status,complete,candidates,current_ref:currentRef,
  current_cell_matches:current,retained_cells:entries.length,historical_cells:brief.entries.filter(e=>e.historical).length};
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
 // The last observed title is metadata, not an agent note or work reference.
 // Keep it in the existing private database, without incrementing note revisions.
 function titleRows(tabs){
  const rows=new Map();
  for(const t of [...tabs].sort((a,b)=>Number(a.discarded===true)-Number(b.discarded===true)||Number(!!b.active)-Number(!!a.active)||(b.lastAccessed||0)-(a.lastAccessed||0))){
   const url=canonicalConversationUrl(t.url),ref=url&&tabMemoryRef(t.browser_id,t);
   if(!ref)continue;
   const title=meaningfulConversationTitle(t.title);
   if(!rows.has(ref)||(!rows.get(ref).title&&title))rows.set(ref,{ref,title,resident:t.discarded!==true});
  }
  return rows;
 }
 function readTitles(db,refs){
  if(!db||!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='conversation_titles'").get())return new Map();
  const get=db.prepare('SELECT title FROM conversation_titles WHERE ref=?');
  return new Map(refs.map(ref=>[ref,get.get(ref)?.title??null]));
 }
 return {
 conversationTitles(tabs,{observe=false}={}){
  const rows=titleRows(tabs),refs=[...rows.keys()];
  if(!refs.length)return new Map();
  let db=open(),before;
  try{before=readTitles(db,refs);}finally{db?.close();}
  if(!observe||![...rows.values()].some(r=>r.title&&(!before.get(r.ref)||r.resident&&before.get(r.ref)!==r.title)))return before;
  db=open(true);
  try{
   db.exec('BEGIN IMMEDIATE');
   db.exec('CREATE TABLE IF NOT EXISTS conversation_titles(ref TEXT PRIMARY KEY,title TEXT NOT NULL,observed_at TEXT NOT NULL)');
   const put=db.prepare('INSERT INTO conversation_titles VALUES(?,?,?) ON CONFLICT(ref) DO UPDATE SET title=excluded.title,observed_at=excluded.observed_at WHERE conversation_titles.title<>excluded.title AND ?');
   for(const r of rows.values())if(r.title)put.run(r.ref,r.title,new Date().toISOString(),r.resident?1:0);
   const titles=readTitles(db,refs);db.exec('COMMIT');return titles;
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e;}finally{db.close();}
 },
 watchChanges(callback){
  // SQLite commits can come from independent CLI processes. Watch the
  // existing journal directory; the ordinary repair poll covers missed events.
  const watcher=fs.watch(root,{persistent:false},(_event,name)=>{
   if(name&&String(name).startsWith('tab-memory.sqlite'))callback();
  });
  watcher.on('error',()=>watcher.close());return ()=>watcher.close();
 },read(ref){const db=open();try{return read(db,ref)}finally{db?.close()}},
 // A bounded view of the existing append-only journal. Exact work lookup
 // also retains earlier checkpoints if a conversation later changes work.
 brief({work_ref=null,limit=100,offset=0}={}){
  if(work_ref!==null&&(typeof work_ref!=='string'||!work_ref.trim()||work_ref.length>500))throw Error('exact_work_ref_required');
  if(!Number.isSafeInteger(limit)||limit<1||limit>200||!Number.isSafeInteger(offset)||offset<0)throw Error('memory_brief_bounds');
  const db=open();
  try{
   if(!db||!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tab_memory_events'").get())return {work_ref,total:0,limit,offset,next_offset:null,entries:[]};
   db.exec('BEGIN');
   const where=work_ref===null?'':"WHERE json_extract(value,'$.work_ref')=?";
   const args=work_ref===null?[]:[work_ref];
   const grouped='SELECT ref,MAX(revision) AS revision FROM tab_memory_events '+where+' GROUP BY ref';
   const total=db.prepare('SELECT COUNT(*) AS n FROM ('+grouped+')').get(...args).n;
   const rows=db.prepare('SELECT e.ref,e.revision,e.at,e.declared_author,e.source_ref,e.value,(SELECT MAX(x.revision) FROM tab_memory_events x WHERE x.ref=e.ref) AS current_revision FROM tab_memory_events e JOIN ('+grouped+') g ON g.ref=e.ref AND g.revision=e.revision ORDER BY e.at DESC,e.ref LIMIT ? OFFSET ?').all(...args,limit,offset);
   const entries=rows.map(({ref,revision,current_revision,at,declared_author,source_ref,value})=>({ref,revision,current_revision,historical:revision!==current_revision,value:JSON.parse(value),last_write:{at,declared_author,source_ref}}));
   db.exec('COMMIT');
   return {work_ref,total,limit,offset,next_offset:offset+entries.length<total?offset+entries.length:null,entries};
  }finally{db?.close()}
 },readMany(refs){const db=open();try{if(db)db.exec('BEGIN');const result=new Map(refs.map(ref=>[ref,read(db,ref)]));if(db)db.exec('COMMIT');return result;}finally{db?.close()}},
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

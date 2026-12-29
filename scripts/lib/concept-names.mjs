// Names are authored lexical designations, not inferred semantic equivalences.
// Both concept resolution and book indexing consume this same grammar.
export const normalizeConceptName = value => String(value).normalize('NFC')
 .replace(/[’‘]/g,"'").replace(/[‐‑–]/g,'-').replace(/\s+/g,' ').trim().toLocaleLowerCase('fr');

export function parseConceptNames(primary, body) {
 const names = new Map(), warnings = [];
 function add(value, explicit=false) {
  const name=String(value).trim().replace(/^`([^`]+)`$/,'$1');
  if(!name||name.length>160||/[\x00-\x1f<>]/.test(name)){
   if(explicit)warnings.push('invalid concept name');
   return;
  }
  // Preserve authored spelling, including uppercase acronyms for the index.
  if(!names.has(name))names.set(name,name);
 }
 add(primary);
 const lines=String(body).split(/\r?\n/);
 let field=null, fence=null, auto=false, comment=false;
 for(const raw of lines){
  if(/^\s*(?:#{1,6}\s*)?<!--\s*BEGIN_AUTO:/.test(raw)){auto=true;field=null;continue;}
  if(/^\s*(?:#{1,6}\s*)?<!--\s*END_AUTO:/.test(raw)){auto=false;continue;}
  if(auto)continue;
  const f=raw.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(fence){if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim())fence=null;continue;}
  if(f){fence=f[1];field=null;continue;}
  if(comment){if(raw.includes('-->'))comment=false;continue;}
  if(raw.includes('<!--')){if(!raw.includes('-->'))comment=true;continue;}
  const m=raw.match(/^\s*\*\*(Names|Aliases?):\*\*\s*(.*)$/i);
  if(m){
   field=m[1].toLowerCase();
   if(m[2]){
    // Names is a list of complete names, never split punctuation within one.
    if(field==='names')add(m[2],true);
    else for(const n of m[2].split(/[,;]+/))add(n,true);
   }
   continue;
  }
  if(!field)continue;
  const item=raw.match(/^\s*[-*+]\s+(.+)$/);
  if(item){add(item[1],true);continue;}
  if(raw.trim())field=null;
 }
 // Legacy headings explicitly express the acronym pair.
 const pair=String(primary).match(/^(.+?)\s*\(([^()]+)\)$/);
 if(pair&&[pair[1],pair[2]].some(n=>/^[A-Z][A-Z0-9-]{1,}$/.test(n))){
  add(pair[1]);add(pair[2]);
 }
 return {names:[...names.values()],warnings:[...new Set(warnings)]};
}
export function matchingConceptName(query,names){
 const wanted=normalizeConceptName(query);
 return wanted?names.find(n=>normalizeConceptName(n)===wanted):undefined;
}

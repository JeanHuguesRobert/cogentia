// Shared lexical evidence grammar for Living Books and the public Corpus.
import {normalizeConceptName as norm} from './concept-names.mjs';
const reEscape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function visibleLines(doc,{excludeAuto=false}={}){
 let fence=null,comment=false,auto=false;
 return doc.body.split(/\r?\n/).flatMap((raw,i)=>{
  if(excludeAuto&&!fence&&!comment){
   if(/^\s*(?:#{1,6}\s*)?<!--\s*BEGIN_AUTO:/.test(raw)){auto=true;return [];}
   if(/^\s*(?:#{1,6}\s*)?<!--\s*END_AUTO:/.test(raw)){auto=false;return [];}
   if(auto)return [];
  }
  let s=raw;
  if(comment){const j=s.indexOf('-->');if(j<0)return [];s=s.slice(j+3);comment=false;}
  s=s.replace(/<!--.*?-->/g,'');
  if(s.includes('<!--')){s=s.split('<!--')[0];comment=true;}
  const f=s.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(fence){if(f&&f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim())fence=null;return [];}
  if(f){fence=f[1];return [];}
  if(/^ {4}|^\t/.test(s)||/^\s*\[[^\]]+\]:/.test(s))return [];
  const text=s.replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/https?:\/\/[^\s<>]+/g,'').replace(/`[^`]*`/g,'').replace(/<[^>]*>/g,'').replace(/[*_~]/g,'');
  const h=text.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
  return [{line:doc.offset+i+1,text:h?h[2]:text,heading:h?{level:h[1].length,title:h[2]}:null,bold:[...s.matchAll(/\*\*([^*\n]{3,80})\*\*/g)].map(m=>m[1]).filter(x=>text.includes(x))}];
 });
}
export function compileLexicalMatcher(forms){
  const patterns=forms.map(f=>{
   const n=norm(f),isAcronym=/^[A-Z][A-Z0-9-]{1,}$/.test(f);
   return {form:f,isAcronym,re:new RegExp('(?<![\\p{L}\\p{N}])'+reEscape(isAcronym?f:n)+'(?![\\p{L}\\p{N}])','gu')};
  });
 return text=>patterns.filter(p=>{p.re.lastIndex=0;return p.re.test(p.isAcronym?text.normalize('NFC'):norm(text));}).map(p=>p.form);
}

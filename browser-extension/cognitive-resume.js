/** Local cache of explicitly imported, attributed resume briefs. No fetch or inference. */
import {validRef} from './cognitive-switch.js';
export const RESUME_KEY='cogentia.cognitive-resume.v1';
export const RESUME_SCHEMA='cogentia.resume-brief/v1';
const MAX=100, MAX_INPUT=12000;
const fields=['schema','work_ref','as_of','source_ref','summary','next','blocker'];
const short=(v,n,allowEmpty=false)=>typeof v==='string'&&v.length<=n&&(allowEmpty||v.trim().length>0);
const sourceValid=v=>short(v,1000)&&(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues\/[1-9][0-9]*(?:#issuecomment-[1-9][0-9]*)?|commit\/[a-f0-9]{7,40})$/.test(v)||/^continuation:[A-Za-z0-9._:-]+$/.test(v)||/^hct_[a-f0-9-]{36}$/.test(v));
function validate(b){
 if(!b||Array.isArray(b)||Object.keys(b).some(k=>!fields.includes(k))||b.schema!==RESUME_SCHEMA||!validRef(b.work_ref)||!sourceValid(b.source_ref)||!short(b.as_of,30)||!Number.isFinite(Date.parse(b.as_of))||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(b.as_of)||!short(b.summary,1200)||!short(b.next,600)||!short(b.blocker,500,true))throw Error('invalid_resume_brief');
 return b;
}
export function parseBrief(raw,workRef){
 if(typeof raw!=='string'||raw.length>MAX_INPUT)throw Error('invalid_resume_input');
 const b=validate(JSON.parse(raw));if(b.work_ref!==workRef)throw Error('resume_work_mismatch');return b;
}
export function loadBriefs(storage){
 const raw=storage.getItem(RESUME_KEY);if(raw===null)return [];
 const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>MAX||new Set(rows.map(b=>b?.work_ref)).size!==rows.length)throw Error('invalid_resume_cache');
 return rows.map(validate);
}
export function saveBriefs(storage,briefs){
 if(!Array.isArray(briefs)||briefs.length>MAX||new Set(briefs.map(b=>b?.work_ref)).size!==briefs.length)throw Error('invalid_resume_cache');
 briefs.forEach(validate);storage.setItem(RESUME_KEY,JSON.stringify(briefs));return briefs;
}
export function importBrief(briefs,raw,workRef){
 const b=parseBrief(raw,workRef);const old=briefs.find(x=>x.work_ref===workRef);
 if(old&&Date.parse(old.as_of)>Date.parse(b.as_of))throw Error('resume_older_than_cached');
 if(old&&Date.parse(old.as_of)===Date.parse(b.as_of)&&fields.some(k=>k!=='as_of'&&old[k]!==b[k]))throw Error('resume_same_time_conflict');
 const next=[...briefs.filter(x=>x.work_ref!==workRef),b];if(next.length>MAX)throw Error('resume_cache_full');return next;
}
export const briefFor=(briefs,ref)=>briefs.find(b=>b.work_ref===ref)||null;
export const dropBrief=(briefs,ref)=>briefs.filter(b=>b.work_ref!==ref);
export function renderBriefText(b){return [b.summary,'Suite : '+b.next,'Blocage : '+(b.blocker||'Non indiqué'),'Source : '+b.source_ref,'Daté du : '+b.as_of].join('\n');}

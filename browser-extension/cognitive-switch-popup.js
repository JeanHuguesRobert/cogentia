import {loadBriefs,saveBriefs,importBrief,briefFor,dropBrief,renderBriefText,RESUME_SCHEMA} from './cognitive-resume.js';
import {loadHints,saveHints,associate,setState,projectHints,nextReady,validLocation,STATES} from './cognitive-switch.js';
const $=id=>document.getElementById(id);
const labels={unknown:'À préciser',waiting:'En attente',ready:'Prêt à reprendre',deferred:'Différé'};
let records=[],rows=[],active=null,busy=false,healthy=true,briefs=[],resumeHealthy=true,resumeRef=null;
const message=text=>{$('status').textContent=text;};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
function persist(value){records=saveHints(localStorage,value);}
async function refresh(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});active=tab||null;
  rows=projectHints(records,await chrome.tabs.query({}));render();
}
function render(){
  $('count').textContent=String(rows.length);
  const candidate=nextReady(rows,active?.id);
  const preview=$('resume-preview');preview.replaceChildren();
  const current=rows.find(r=>r.tab?.id===active?.id);
  const currentBrief=current&&briefFor(briefs,current.ref);
  if(currentBrief){preview.append(node('strong','Travail actif : '+current.label));preview.append(node('p',currentBrief.next));preview.append(node('p','Bref daté : '+currentBrief.as_of,'meta'));}
  if(candidate){
    const b=briefFor(briefs,candidate.ref);preview.append(node('strong','À reprendre : '+candidate.label));
    preview.append(node('p',b?b.next:'Pas encore de bref de reprise.'));
    if(b)preview.append(node('p','Bref daté : '+b.as_of,'meta'));
  }
  preview.hidden=!candidate&&!currentBrief;

  $('rows').replaceChildren();
  if(!rows.length)$('rows').append(node('p','Associez un premier onglet à un travail.'));
  for(const row of rows){
    const item=node('article',null,'entry');item.append(node('strong',row.label));
    const availability=row.availability==='available'?(row.tab.id===active?.id?' • onglet actif':''):row.availability==='ambiguous'?' • plusieurs onglets identiques':' • onglet absent';
    item.append(node('div',row.ref+availability,'meta'));
    const controls=node('div',null,'controls');const select=node('select');select.setAttribute('aria-label','État : '+row.label);
    for(const state of STATES){const option=node('option',labels[state]);option.value=state;select.append(option);}select.value=row.state;
    select.disabled=busy||!healthy;select.addEventListener('change',()=>act(async()=>{persist(setState(loadHints(localStorage),row.url,select.value));await refresh();}));
    const open=node('button','Ouvrir');open.type='button';open.disabled=busy||!healthy||row.availability!=='available';open.addEventListener('click',()=>act(()=>openRow(row)));
    const remove=node('button','Retirer');remove.type='button';remove.disabled=busy||!healthy;remove.addEventListener('click',()=>act(async()=>{persist(loadHints(localStorage).filter(r=>r.url!==row.url));await refresh();}));
    const resume=node('button','Reprise');resume.type='button';resume.disabled=busy||!resumeHealthy;resume.addEventListener('click',()=>showResume(row));
    controls.append(select,open,resume,remove);item.append(controls);$('rows').append(item);
  }
  $('next').disabled=busy||!healthy||!nextReady(rows,active?.id);
  $('save').disabled=busy||!healthy||!validLocation(active?.url)||!!active?.pendingUrl;
  $('resume-submit').disabled=busy||!resumeHealthy;
  $('resume-delete').disabled=busy||!resumeHealthy||!briefFor(briefs,resumeRef);
  if(resumeRef&&!records.some(r=>r.ref===resumeRef)){$('resume-panel').hidden=true;resumeRef=null;}
}
function showResume(row){
  resumeRef=row.ref;$('resume-panel').hidden=false;$('resume-title').textContent=row.label;
  $('resume-ref').textContent=row.ref;
  const b=briefFor(briefs,row.ref);$('resume-content').textContent=b?renderBriefText(b):'Aucun bref importé.';
  const source=$('resume-source');source.hidden=!b?.source_ref.startsWith('https://github.com/');
  if(!source.hidden)source.href=b.source_ref;else source.removeAttribute('href');
  $('resume-input').value='';$('resume-input').placeholder=JSON.stringify({schema:RESUME_SCHEMA,work_ref:row.ref,as_of:new Date().toISOString(),source_ref:'https://github.com/owner/repo/issues/1#issuecomment-1',summary:'État acquis',next:'Prochaine action',blocker:''},null,2);
  $('resume-delete').disabled=!b;$('resume-panel').scrollIntoView({block:'nearest'});
}
$('resume-close').addEventListener('click',()=>{$('resume-panel').hidden=true;resumeRef=null;});
$('resume-import').addEventListener('submit',e=>{e.preventDefault();act(async()=>{
  if(!resumeHealthy||!records.some(r=>r.ref===resumeRef))throw Error('resume_target_missing');
  briefs=saveBriefs(localStorage,importBrief(loadBriefs(localStorage),$('resume-input').value,resumeRef));
  showResume(records.find(r=>r.ref===resumeRef));message('Bref de reprise importé.');
});});
$('resume-delete').addEventListener('click',()=>act(async()=>{
  if(!resumeHealthy||!resumeRef)return;briefs=saveBriefs(localStorage,dropBrief(loadBriefs(localStorage),resumeRef));
  const row=records.find(r=>r.ref===resumeRef);if(row)showResume(row);message('Bref local retiré.');
}));
async function act(fn){if(busy||!healthy)return;busy=true;render();try{await fn();}catch(e){message(e.message==='tab_changed'?'L’onglet a changé. Actualisez le panneau.':'Action non confirmée. '+String(e.message));}finally{busy=false;render();}}
async function openRow(row){
  const reply=await chrome.runtime.sendMessage({type:'cognitive-switch.activate',url:row.url,tabId:row.tab.id,windowId:row.tab.windowId});
  if(!reply?.ok)throw Error(reply?.error||'activation_unconfirmed');
  message('Onglet activé.');await refresh();
}
$('next').addEventListener('click',()=>act(async()=>{const row=nextReady(rows,active?.id);if(row)await openRow(row);}));
$('bind').addEventListener('submit',e=>{e.preventDefault();act(async()=>{
  const tab=await chrome.tabs.get(active.id);if(tab.url!==active.url||tab.pendingUrl)throw Error('tab_changed');
  persist(associate(loadHints(localStorage),{url:tab.url,ref:$('ref').value,label:$('label').value,state:$('state').value}));
  $('association').open=false;message('Association locale enregistrée.');await refresh();
});});
try{
  records=loadHints(localStorage);
  try{briefs=loadBriefs(localStorage);}catch(e){resumeHealthy=false;message('Cache de reprise indisponible : '+String(e.message));}
  await refresh();
  const current=records.find(r=>r.url===active?.url);
  $('current').textContent=validLocation(active?.url)?(active.title||new URL(active.url).hostname):'Aucun onglet web actif.';
  if(current){$('ref').value=current.ref;$('label').value=current.label;$('state').value=current.state;}
  else if(active?.url&&/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/[1-9][0-9]*$/.test(active.url)){$('ref').value=active.url;}
  if(!records.length)$('association').open=true;
}catch(e){healthy=false;message('Repères locaux indisponibles : '+String(e.message));render();}

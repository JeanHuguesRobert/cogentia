import {loadHints,saveHints,associate,setState,projectHints,nextReady,validLocation,STATES} from './cognitive-switch.js';
const $=id=>document.getElementById(id);
const labels={unknown:'À préciser',waiting:'En attente',ready:'Prêt à reprendre',deferred:'Différé'};
let records=[],rows=[],active=null,busy=false,healthy=true;
const message=text=>{$('status').textContent=text;};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
function persist(value){records=saveHints(localStorage,value);}
async function refresh(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});active=tab||null;
  rows=projectHints(records,await chrome.tabs.query({}));render();
}
function render(){
  $('count').textContent=String(rows.length);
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
    controls.append(select,open,remove);item.append(controls);$('rows').append(item);
  }
  $('next').disabled=busy||!healthy||!nextReady(rows,active?.id);
  $('save').disabled=busy||!healthy||!validLocation(active?.url)||!!active?.pendingUrl;
}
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
  records=loadHints(localStorage);await refresh();
  const current=records.find(r=>r.url===active?.url);
  $('current').textContent=validLocation(active?.url)?(active.title||new URL(active.url).hostname):'Aucun onglet web actif.';
  if(current){$('ref').value=current.ref;$('label').value=current.label;$('state').value=current.state;}
  else if(active?.url&&/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/[1-9][0-9]*$/.test(active.url)){$('ref').value=active.url;}
  if(!records.length)$('association').open=true;
}catch(e){healthy=false;message('Repères locaux indisponibles : '+String(e.message));render();}

import {isConversationUrl,captureConversation,requestMarkdownDownload} from './conversation-markdown.js';
import {hidePanel,enablePanel,openExtendedNavigator,corePanelUrl,mountCorePanel} from './side-panel-controls.js';
import {markup} from './cognitive-switch-markup.js';
import {projectTabs,tabAction} from './cognitive-tabs.js';
import {loadBriefs,saveBriefs,importBrief,briefFor,dropBrief,renderBriefText,RESUME_SCHEMA} from './cognitive-resume.js';
import {loadHints,saveHints,associate,setState,projectHints,nextReady,validLocation,STATES} from './cognitive-switch.js';
document.body.innerHTML=markup; // Static bundled markup; user-provided data uses textContent.
const $=id=>document.getElementById(id);
const labels={unknown:'À préciser',waiting:'En attente',ready:'Prêt à reprendre',deferred:'Différé'};
const panel=document.body.dataset.surface==="panel";
let inventory=[],panelWindow=null,refreshVersion=0;
let records=[],rows=[],active=null,busy=false,healthy=true,briefs=[],resumeHealthy=true,resumeRef=null;
const message=text=>{$('status').textContent=text;};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
function persist(value){records=saveHints(localStorage,value);}
async function refresh(){
  const epoch=++refreshVersion;
  const tabs=await chrome.tabs.query({});
  const window=panelWindow??(await chrome.windows.getCurrent()).id;
  if(epoch!==refreshVersion)return;
  const old=active;panelWindow=window;inventory=tabs;active=tabs.find(t=>t.active&&t.windowId===window)||null;
  if(panel&&(old?.id!==active?.id||old?.url!==active?.url))fillAssociation();
  rows=projectHints(records,tabs);render();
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
  if(panel)renderTabList();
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
  if(panel){await tabAction(chrome,'activate',row.tab);await refresh();return;}
  const reply=await chrome.runtime.sendMessage({type:'cognitive-switch.activate',url:row.url,tabId:row.tab.id,windowId:row.tab.windowId});
  if(!reply?.ok)throw Error(reply?.error||'activation_unconfirmed');
  message('Onglet activé.');await refresh();
}
// The side panel is a local extension page, not a remote browser-control surface.
function renderTabList(){
 const list=$('tab-list');list.replaceChildren();const mode=$('tab-order').value;
 const tabs=projectTabs(inventory,records,{mode,search:$('tab-search').value});
 $('tab-count').textContent=String(inventory.length);$('new-tab').disabled=busy||!healthy||panelWindow===null;
 let group=null;
 for(const row of tabs){
  const t=row.tab;const section=mode==='alphabetical'?'Tous les onglets':mode==='cognitive'?({ready:'Prêts à reprendre',waiting:'En attente',deferred:'Différés',unknown:'À préciser',other:'Autres onglets'}[row.state]):`Fenêtre ${t.windowId}`;
  if(group!==section){list.append(node('h3',section,'tab-group'));group=section;}
  const item=node('div',null,'tab-item'+(t.id===active?.id?' selected':''));item.dataset.tabId=String(t.id);
  const select=node('button',(t.pinned?'• ':'')+row.label,'tab-title');select.type='button';select.disabled=busy||!healthy||!!t.pendingUrl;select.title=t.title||row.label;select.setAttribute('aria-label','Ouvrir : '+row.label);select.addEventListener('click',()=>act(async()=>{await tabAction(chrome,'activate',t);await refresh();}));
  if(t.id===active?.id)select.setAttribute('aria-current','true');item.append(select);
  if(row.state!=='other'){const state=node('span',null,'tab-state '+row.state);state.title=labels[row.state];state.setAttribute('aria-label',labels[row.state]);item.append(state);}
  const controls=node('div',null,'tab-buttons');
  if(isConversationUrl(t.url)){
   const download=node('button','⤓');download.type='button';download.title='Télécharger la conversation en Markdown';download.setAttribute('aria-label','Télécharger : '+row.label);
   download.disabled=busy||!healthy||!!t.pendingUrl;
   download.addEventListener('click',()=>act(async()=>{
    const result=await captureConversation(chrome,t);
    requestMarkdownDownload(result);
    message('Téléchargement demandé : '+result.filename+' — '+result.count+' messages présents, '+result.failed+' indisponibles.');
   }));
   controls.append(download);
  }

  for(const [action,label,title] of [['up','↑','Monter'],['down','↓','Descendre'],['pin',t.pinned?'◇':'◆',t.pinned?'Désépingler':'Épingler'],['close','×','Fermer']]){
   const b=node('button',label);b.type='button';b.disabled=busy||!healthy||!!t.pendingUrl;b.title=action==='up'||action==='down'?title+' dans l’ordre physique':title;b.setAttribute('aria-label',title+' : '+row.label);b.addEventListener('click',()=>{
    if(action==='close'&&!confirm('Fermer cet onglet : '+row.label+' ?'))return;
    act(async()=>{await tabAction(chrome,action,t);await refresh();});
   });controls.append(b);
  }
  item.append(controls);list.append(item);
 }
}
$('open-extended').addEventListener('click',()=>act(async()=>{
 const config=await fetch(chrome.runtime.getURL('endpoint.json')).then(r=>r.json()).catch(()=>({}));
 const result=await openExtendedNavigator(chrome,{browserId:config.browser_instance_id,windowId:panelWindow,source:active});
 message(result.created?'Vue étendue ouverte.':'Vue étendue retrouvée.');
}));
if(panel){
 document.body.classList.add('side-panel');$('native-tabs').hidden=false;$('work-details').open=false;
 const modeKey='cogentia.cognitive-tabs.order',searchKey='cogentia.cognitive-tabs.search';
 try{const saved=localStorage.getItem(modeKey);$('tab-order').value=['native','cognitive','alphabetical'].includes(saved)?saved:'native';$('tab-search').value=localStorage.getItem(searchKey)||'';}catch{}
 const redraw=()=>renderTabList();$('tab-order').addEventListener('change',()=>{try{localStorage.setItem(modeKey,$('tab-order').value);}catch{}redraw();});$('tab-search').addEventListener('input',()=>{try{localStorage.setItem(searchKey,$('tab-search').value);}catch{}redraw();});
 $('new-tab').addEventListener('click',()=>act(async()=>{await chrome.tabs.create({windowId:panelWindow});await refresh();}));
 $('close-panel').hidden=false;$('close-panel').addEventListener('click',()=>hidePanel(chrome.sidePanel,panelWindow).catch(e=>message(e.message)));
 let timer;const changed=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!busy){try{records=loadHints(localStorage);briefs=loadBriefs(localStorage);}catch{}refresh().catch(e=>message(e.message));}else changed();},100);};
 for(const event of ['onCreated','onUpdated','onRemoved','onMoved','onActivated','onAttached','onDetached','onReplaced'])chrome.tabs[event]?.addListener(changed);
 window.addEventListener('storage',changed);
}else if(chrome.sidePanel?.open){
 $('open-panel').hidden=false;$('open-panel').disabled=true;
 enablePanel(chrome.sidePanel).then(()=>{$('open-panel').disabled=false;},e=>message(e.message));
 $('open-panel').addEventListener('click',()=>{if(panelWindow!==null)chrome.sidePanel.open({windowId:panelWindow}).catch(e=>message(e.message));});
}
$('next').addEventListener('click',()=>act(async()=>{const row=nextReady(rows,active?.id);if(row)await openRow(row);}));
$('bind').addEventListener('submit',e=>{e.preventDefault();act(async()=>{
  const tab=await chrome.tabs.get(active.id);if(tab.url!==active.url||tab.pendingUrl)throw Error('tab_changed');
  persist(associate(loadHints(localStorage),{url:tab.url,ref:$('ref').value,label:$('label').value,state:$('state').value}));
  $('association').open=false;message('Association locale enregistrée.');await refresh();
});});
function fillAssociation(){
 const current=records.find(r=>r.url===active?.url);
 $('current').textContent=validLocation(active?.url)?(active.title||new URL(active.url).hostname):'Aucun onglet web actif.';
 $('ref').value=current?.ref||(/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/[1-9][0-9]*$/.test(active?.url||'')?active.url:'');
 $('label').value=current?.label||'';$('state').value=current?.state||'unknown';
}
try{
  records=loadHints(localStorage);
  try{briefs=loadBriefs(localStorage);}catch(e){resumeHealthy=false;message('Cache de reprise indisponible : '+String(e.message));}
  await refresh();
  fillAssociation();
  if(!records.length)$('association').open=true;
  if(panel){
   const config=await fetch(chrome.runtime.getURL('endpoint.json'),{cache:'no-store'}).then(r=>r.json()).catch(()=>({}));
   const url=corePanelUrl(config,inventory);
   if(url)mountCorePanel({url,onClose:()=>hidePanel(chrome.sidePanel,panelWindow),onExtended:()=>openExtendedNavigator(chrome,{browserId:config.browser_instance_id,windowId:panelWindow,source:active})});
  }

}catch(e){healthy=false;message('Repères locaux indisponibles : '+String(e.message));render();}

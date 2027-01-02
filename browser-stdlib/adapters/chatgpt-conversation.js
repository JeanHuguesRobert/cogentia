import {projectDocumentTitlePrefix} from '../title-projection.js';
/** ChatGPT DOM adapter, loaded dynamically by the Navigation Assistant.
 * The rendered boundary is evidence, not the provider's authoritative history.
 */
export function isConversationUrl(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&['chatgpt.com','chat.openai.com'].includes(url.hostname)&&/^\/c\/[^/]+\/?$/.test(url.pathname);
  }catch{return false;}
}

// Same rendered-message surface as export, but metadata only. Self-contained
// for the existing page.evaluate / scripting transport. A rendered final
// response is an observation, not an assertion about hidden model execution.
export function readRenderedTurnBoundary(expectedUrl){
  if(location.href!==expectedUrl)throw Error('tab_changed');
  const main=document.querySelector('main');
  if(!main)return {state:'unknown',reason:'conversation_not_rendered'};
  const roles=['user','assistant'];
  const modern=[...main.querySelectorAll('[data-conversation-role]')].filter(e=>roles.includes(e.getAttribute('data-conversation-role')));
  const legacy=modern.length===0;
  const nodes=legacy?[...main.querySelectorAll('[data-message-author-role]')].filter(e=>roles.includes(e.getAttribute('data-message-author-role'))):modern;
  const role=e=>e?.getAttribute(legacy?'data-message-author-role':'data-conversation-role');
  const last=nodes.at(-1),lastUser=nodes.findLast(e=>role(e)==='user');
  const composer=!!document.querySelector('#prompt-textarea,[contenteditable=true][role=textbox]');
  const generating=!!document.querySelector('button[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="Arrêter la génération"],button[aria-label="Arrêter"]');
  const parent=legacy?last:last?.parentElement;
  const container=last?.closest('[data-transcript-key],[data-turn-id]')||parent;
  const ids=(parent?.getAttribute('data-chatgpt-search-message-ids')||last?.getAttribute('data-message-id')||container?.getAttribute('data-turn-id')||'').trim().split(/\s+/).filter(Boolean);
  const responseIds=[...new Set(ids)].sort();
  const userKey=lastUser?.getAttribute('data-message-id')||lastUser?.closest('[data-transcript-key],[data-turn-id]')?.getAttribute('data-transcript-key')||lastUser?.closest('[data-turn-id]')?.getAttribute('data-turn-id')||null;
  const busy=!!container?.querySelector('[aria-busy=true]')||container?.getAttribute('aria-busy')==='true';
  const renderFailed=!!container?.querySelector('[data-dil-render-failed]');
  const final=!!parent?.hasAttribute('data-final-response')&&!!container?.hasAttribute('data-local-conversation-final-assistant');
  const state=renderFailed?'render_failed':generating||busy?'generating':
    role(last)==='user'?'user_message_observed':
    role(last)==='assistant'&&final&&composer&&responseIds.length?'completed_observed':
    role(last)==='assistant'&&composer?'idle_observed':'unknown';
  return {state,layout:legacy?'legacy':'rendered_roles',last_role:role(last)||null,
    visible_messages:nodes.length,user_key:userKey,response_ids:role(last)==='assistant'?responseIds:[],
    composer_present:composer,generating,busy,final,render_failed:renderFailed};
}

// Local, deterministic human attention (not the agent's review cursor).
// Only an observed generation followed by a new final response is a completion.
// A baseline, branch selection, error or explicit stop is not a new completion.
export function advanceConversationAttention(previous, boundary, {visible=false,stop=false}={}){
 const p=previous||{lastComplete:null,attempt:null,pending:null};
 const s={...p,attempt:p.attempt?{...p.attempt}:null};
 if(visible)s.pending=null;
 const key=boundary?.state==='completed_observed'&&boundary.response_ids?.length
   ?JSON.stringify([boundary.user_key??null,[...new Set(boundary.response_ids)].sort()]):null;
 if(boundary?.state==='generating'){
  if(!s.attempt||s.attempt.user!==boundary.user_key){
   s.attempt={user:boundary.user_key??null,baseline:s.lastComplete,stopped:false};
   // A previous response has been superseded by a new observed attempt.
   s.pending=null;
  }
  if(stop)s.attempt.stopped=true;
 }else if(stop&&s.attempt)s.attempt.stopped=true;
 if(boundary?.state==='render_failed')s.attempt=null;
 if(key){
  const a=s.attempt;
  if(a&&!a.stopped&&a.user!==null&&a.user===boundary.user_key&&a.baseline!==key&&s.lastComplete!==key&&!visible)
   s.pending=key;
  s.lastComplete=key;s.attempt=null;
 }else if(boundary?.state==='user_message_observed'&&s.attempt&&s.attempt.user!==boundary.user_key){
  s.attempt=null;s.pending=null;
 }
 return s;
}

// Install a replaceable browser-local sensor using the existing dynamic
// adapter. The generic title projector consumes one boolean DOM attribute.
// No transcript, network interception, LLM or additional persistence.
export function installConversationAttention(expectedUrl,read,advance){
 if(location.href!==expectedUrl||!document.documentElement)return {installed:false};
 const slot='__cogentiaConversationAttention',attr='data-cogentia-title-attention';
 const prior=window[slot];
 if(prior?.url===expectedUrl){prior.probe();return {installed:true,reused:true};}
 prior?.dispose();
 const root=document.documentElement;
 const stopSelector='button[data-testid="stop-button"],button[aria-label="Stop generating"],button[aria-label="Arrêter la génération"],button[aria-label="Arrêter"]';
 let state=null,timer=null,observer;
 const visible=()=>document.visibilityState==='visible'&&document.hasFocus();
 const paint=()=>{if(state?.pending){if(root.getAttribute(attr)!=='true')root.setAttribute(attr,'true');}else if(root.hasAttribute(attr))root.removeAttribute(attr);};
 function probe(stop=false){
  if(location.href!==expectedUrl){dispose();return;}
  const boundary=read(expectedUrl);
  state=advance(state,boundary,{visible:visible(),stop});paint();
 }
 function schedule(){
  if(timer!==null)return;
  timer=setTimeout(()=>{timer=null;probe();},120);
 }
 function clicked(event){
  if(event.isTrusted&&event.target?.closest?.(stopSelector))probe(true);
 }
 function dispose(){
  clearTimeout(timer);observer?.disconnect();
  document.removeEventListener('click',clicked,true);
  document.removeEventListener('visibilitychange',probeVisibility);
  window.removeEventListener('focus',probeVisibility);
  root.removeAttribute(attr);if(window[slot]?.dispose===dispose)delete window[slot];
 }
 const probeVisibility=()=>probe();
 observer=new MutationObserver(schedule);
 observer.observe(root,{childList:true,subtree:true,attributes:true,
  attributeFilter:['data-final-response','data-local-conversation-final-assistant','data-chatgpt-search-message-ids','data-message-id','data-transcript-key','data-conversation-role','data-message-author-role','data-turn-id','aria-busy','aria-label','data-testid','data-dil-render-failed']});
 document.addEventListener('click',clicked,true);
 document.addEventListener('visibilitychange',probeVisibility);
 window.addEventListener('focus',probeVisibility);
 window[slot]={url:expectedUrl,dispose,probe,status:()=>({generating:!!state?.attempt,stopped:state?.attempt?.stopped===true,pending:!!state?.pending,visible:visible()})};
 probe();return {installed:true,reused:false};
}
// One dynamic installation, one title writer. The sensor retains its state
// on binding changes, the projection replaces the old native writer in place.
export function installConversationTitle(expectedUrl,needed,install,read,advance,project){
 const sensor=install(expectedUrl,read,advance);
 if(!sensor.installed)return {applied:false,installed:false};
 return {...project(expectedUrl,'! ',needed,'[COGENTIA JUDGMENT','data-cogentia-title-attention'),installed:true};
}
export function conversationAttentionCode(url,needed){
 return '('+installConversationTitle.toString()+')('+[JSON.stringify(url),JSON.stringify(needed),installConversationAttention.toString(),readRenderedTurnBoundary.toString(),advanceConversationAttention.toString(),projectDocumentTitlePrefix.toString()].join(',')+')';
}

// A conversation identity is independent of URL search parameters or fragment.
export function conversationIdentity(value){
  if(!isConversationUrl(value))return null;
  return new URL(value).pathname.split('/')[2];
}

// Compare only observed rendered boundary metadata, never message text.
// Different boundaries imply a risk of stale continuation, not a proven server fork.
export function compareConversationBoundaries(local,peer){
  if(peer?.state==='generating'||peer?.state==='user_message_observed')return 'active';
  const idle=x=>['completed_observed','idle_observed'].includes(x?.state);
  if(!idle(local)||!idle(peer))return 'unknown';
  if(local.user_key&&peer.user_key&&local.user_key!==peer.user_key)return 'different';
  if(local.response_ids?.length&&peer.response_ids?.length){
    const same=JSON.stringify([...new Set(local.response_ids)].sort())===JSON.stringify([...new Set(peer.response_ids)].sort());
    return same?'same':'different';
  }
  return 'unknown';
}


// A replaceable page projection. It uses no privileged API, network or text
// from the conversation. Native clicks are observed by the generic bridge.
export function renderConversationConcurrency(expectedUrl,peers,ttlMs=20000){
  if(location.href!==expectedUrl)return {rendered:false};
  const marker='data-cogentia-conversation-concurrency';
  const selector='['+marker+']';
  const key='__cogentiaConcurrencyProjection';
  let prior=window[key];
  if(prior?.timer)clearTimeout(prior.timer);
  // Remove the former local-extension projection as well as a stale dynamic one.
  if(!peers.length){
    document.querySelectorAll(selector).forEach(e=>e.remove());
    delete window[key];return {rendered:true,count:0};
  }
  const signature=JSON.stringify(peers);
  if(!prior?.host?.isConnected||prior.signature!==signature||prior.url!==expectedUrl){
    document.querySelectorAll(selector).forEach(e=>e.remove());
    const host=document.createElement('div');host.setAttribute(marker,'core');
    host.setAttribute('role','status');
    Object.assign(host.style,{position:'fixed',top:'64px',right:'12px',zIndex:'2147483646',maxWidth:'min(340px,90vw)',font:'13px/1.4 system-ui,sans-serif',padding:'8px 12px',borderRadius:'8px',border:'1px solid #b7791f',background:'#fffbeb',color:'#78350f',boxShadow:'0 2px 6px #0002'});
    const label=document.createElement('div');
    label.textContent=peers.some(p=>p.relation==='different')?'Cogentia — Risque de fork : repères de messages différents.':peers.some(p=>p.relation==='active')?'Cogentia — Activité observée dans une autre instance.':'Cogentia — Cette conversation est ouverte dans plusieurs instances.';
    host.append(label);
    peers.forEach((peer,i)=>{
      const b=document.createElement('button');b.type='button';b.id=peer.buttonId;
      b.textContent=peer.sameBrowser?'Rejoindre '+(peers.length===1?'l’autre onglet':'l’onglet '+(i+1)):'Activer sur '+peer.browserLabel;
      Object.assign(b.style,{display:'inline-block',margin:'4px 4px 0 0',padding:'3px 6px',border:'1px solid #b7791f',borderRadius:'4px',background:'#fff',color:'#78350f',cursor:'pointer',font:'inherit'});
      host.append(b);
    });
    document.documentElement.append(host);
    prior={host,signature,url:expectedUrl};window[key]=prior;
  }
  prior.timer=setTimeout(()=>{prior.host.remove();if(window[key]===prior)delete window[key];},ttlMs);
  return {rendered:prior.host.isConnected,count:peers.length};
}

// Canonical dynamic export; local packaged fallback retains its qualified snapshot.
export function readRenderedConversation(expectedUrl){
  if(location.href!==expectedUrl)throw Error('tab_changed');
  const main=document.querySelector('main')||document;
  const headings=[...main.querySelectorAll('[data-conversation-role]')].filter(e=>['user','assistant'].includes(e.getAttribute('data-conversation-role')));
  const legacy=headings.length===0;
  const roots=legacy?[...main.querySelectorAll('[data-message-author-role]')].filter(e=>['user','assistant'].includes(e.getAttribute('data-message-author-role'))):headings;
  const messages=roots.map(element=>{
    const role=element.getAttribute(legacy?'data-message-author-role':'data-conversation-role');
    const container=legacy?element:element.parentElement;
    const body=legacy?(element.querySelector('.markdown, [class*="prose"]')||element):container.querySelector(role==='user'?'[data-user-message-bubble]':'[data-response-body]');
    const text=body?.innerText?.trim()||'';
    const renderFailed=!!container.querySelector('[data-dil-render-failed]');
    return {role,text,renderFailed};
  });
  return {url:location.href,title:document.title,messages};
}

export function conversationMarkdown(snapshot,asOf=new Date().toISOString()){
  if(!snapshot?.messages?.length)throw Error('Aucun message trouvé dans le DOM.');
  const failed=snapshot.messages.filter(m=>m.renderFailed||!m.text).length;
  const lines=[
    '# '+snapshot.title,
    'Source : '+snapshot.url,
    'Extraction : '+asOf,
    'Messages présents dans le DOM : '+snapshot.messages.length,
    'Réponses ou contenus indisponibles : '+failed,
    'Périmètre : contenu textuel rendu dans le DOM au moment de la capture ; exhaustivité non vérifiée.'
  ];
  snapshot.messages.forEach((m,index)=>{
    lines.push('---','## '+(index+1)+' — '+m.role);
    if(m.renderFailed)lines.push('[Rendu de la réponse en échec]');
    lines.push(m.text||'[Contenu absent du DOM]');
  });
  const title=String(snapshot.title||'Conversation').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').replace(/[. ]+$/g,'').slice(0,160)||'Conversation';
  const filename=(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(title)?'Conversation-'+title:title)+'.md';
  return {markdown:lines.join('\n\n')+'\n',filename,count:snapshot.messages.length,failed};
}

export function requestMarkdownDownload(result){
  const blob=new Blob([result.markdown],{type:'text/markdown;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=result.filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

// Compose the same pure functions in the source page. Only the download
// request receipt returns through the bridge; message text stays in that browser.
export function conversationDownloadCode(expectedUrl){
 return '('+function(expectedUrl,read,format,download){
   const snapshot=read(expectedUrl);
   const result=format(snapshot);
   download(result);
   return {requested:true,count:result.count,failed:result.failed};
 }.toString()+')('+[JSON.stringify(expectedUrl),readRenderedConversation.toString(),conversationMarkdown.toString(),requestMarkdownDownload.toString()].join(',')+')';
}

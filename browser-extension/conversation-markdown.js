/** Local, operator-triggered export of rendered conversation messages.
 * No network, bridge command, automatic capture, or persistent extension cache.
 */
export function isConversationUrl(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&['chatgpt.com','chat.openai.com'].includes(url.hostname)&&/^\/c\/[^/]+\/?$/.test(url.pathname);
  }catch{return false;}
}

// Serialized by chrome.scripting into the selected tab's isolated world.
// Keep this function self-contained; never depend on an external page API.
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

export async function inspectConversationPeers(browser,source){
  const key=conversationIdentity(source?.url);
  if(!key||!Number.isSafeInteger(source.id)||source.pendingUrl)return {peers:[]};
  const peers=(await browser.tabs.query({})).filter(t=>t.id!==source.id&&conversationIdentity(t.url)===key&&!t.pendingUrl);
  if(!peers.length)return {peers:[]};
  const read=async t=>{
    if(t.discarded||t.frozen)return null;
    let timer;
    try{
      // An unavailable or sleeping peer must not suppress the duplicate warning.
      const result=await Promise.race([
        browser.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:readRenderedTurnBoundary,args:[t.url]}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2000);})
      ]);
      const current=await browser.tabs.get(t.id);
      if(current.url===t.url&&!current.pendingUrl)return result?.[0]?.result;
    }catch{}finally{clearTimeout(timer);}
    return null;
  };
  const [local,...observed]=await Promise.all([source,...peers].map(read));
  const current=await browser.tabs.get(source.id);
  if(current.url!==source.url||current.pendingUrl)return {peers:[]};
  const live=await browser.tabs.query({});
  return {peers:peers.flatMap((t,i)=>live.some(n=>n.id===t.id&&n.url===t.url&&!n.pendingUrl)
    ?[{id:t.id,windowId:t.windowId,relation:compareConversationBoundaries(local,observed[i])}]:[])};
}

// The explicit user gesture may only activate another tab of this conversation.
export async function activateConversationPeer(browser,source,targetId){
  const key=conversationIdentity(source?.url);
  if(!key||!Number.isSafeInteger(targetId)||targetId===source.id)throw Error('invalid_peer');
  const current=await browser.tabs.get(source.id),target=await browser.tabs.get(targetId);
  if(current.url!==source.url||current.pendingUrl||target.pendingUrl||conversationIdentity(target.url)!==key)throw Error('peer_changed');
  await browser.tabs.update(target.id,{active:true});
  await browser.windows.update(target.windowId,{focused:true});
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

export async function captureConversation(browser,target){
  if(!isConversationUrl(target?.url)||!Number.isSafeInteger(target.id))throw Error('invalid_conversation_target');
  const tab=await browser.tabs.get(target.id);
  if(tab.url!==target.url||tab.pendingUrl||tab.windowId!==target.windowId)throw Error('tab_changed');
  const results=await browser.scripting.executeScript({
    target:{tabId:tab.id,frameIds:[0]},
    func:readRenderedConversation,args:[tab.url]
  });
  const snapshot=results?.[0]?.result;
  if(snapshot?.url!==tab.url)throw Error('Extraction non confirmée pour cet onglet.');
  return conversationMarkdown(snapshot);
}

/** Request a normal browser download, without choosing an absolute path. */
export function requestMarkdownDownload(result){
  const blob=new Blob([result.markdown],{type:'text/markdown;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=result.filename;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

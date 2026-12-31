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

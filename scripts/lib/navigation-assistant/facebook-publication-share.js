import {createGatewaySession} from './gateway-session.js';

const DEFAULT_FACEBOOK_CREATE='https://www.facebook.com/post/create';

export function canonicalFacebookPostUrl(value){
 if(typeof value!=='string') return null;
 try{
  const u=new URL(value);
  if(u.origin!=='https://www.facebook.com'||u.username||u.password||!/^\/[A-Za-z0-9.]+\/posts\/pfbid[A-Za-z0-9]+$/.test(u.pathname))return null;
  return u.origin+u.pathname;
 }catch{return null;}
}

// Extract a canonical permalink only from the actual embed-dialog field.
// No clipboard access, navigation or publication.
export function facebookPermalinkFromEmbed(code,authorUrl){
 if(typeof code!=='string'||code.length>16000||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl||''))return null;
 const matches=[...code.matchAll(/<iframe\s+src="([^"]+)"/g)];
 if(matches.length!==1)return null;
 try{
  const u=new URL(matches[0][1].replace(/&amp;/g,'&'));
  if(u.origin!=='https://www.facebook.com'||u.pathname!=='/plugins/post.php'||u.username||u.password||
     u.searchParams.getAll('href').length!==1)return null;
  const href=u.searchParams.get('href'),candidate=canonicalFacebookPostUrl(href);
  return candidate?.startsWith(authorUrl+'/posts/')?candidate:null;
 }catch{return null}
}

export async function inspectFacebookEmbedPermalink(session,{browserId,tabId,authorUrl}={}){
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl||''))throw Error('facebook_embed_target_invalid');
 return session.withTabLease(browserId,tabId,async peer=>{
  const reply=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:authorUrl,
   code:`(()=>{const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(e=>e.getClientRects().length&&/^(Intégrer la publication|Embed post)/i.test(e.innerText.trim()));if(dialogs.length!==1)return null;const fields=[...dialogs[0].querySelectorAll('input,textarea')].filter(e=>typeof e.value==='string'&&e.value.startsWith('<iframe '));return fields.length===1?fields[0].value:null})()`});
  if(reply?.tab?.id!==tabId||reply.tab.url!==authorUrl)return null;
  return facebookPermalinkFromEmbed(reply.value,authorUrl);
 });
}

export function buildFacebookPublicationShare({publicationUrl,title,subtitle='',commentary='',hashtags=[]}={}){
  if(typeof publicationUrl!=='string'||!/^https:\/\//i.test(publicationUrl)) throw Error('facebook_share_publication_url_invalid');
  if(typeof title!=='string'||!title.trim()) throw Error('facebook_share_title_invalid');
  const lines=[];
  if(commentary.trim()) lines.push(commentary.trim());
  if(subtitle.trim() && subtitle.trim()!==title.trim()) lines.push(subtitle.trim());
  lines.push(publicationUrl.trim());
  const normalizedHashtags=[...new Set((Array.isArray(hashtags)?hashtags:[]).map(h=>String(h).trim()).filter(Boolean).map(h=>h.startsWith('#')?h:'#'+h.replace(/\s+/g,'')))];
  if(normalizedHashtags.length) lines.push(normalizedHashtags.join(' '));
  return {kind:'publication.share.facebook/v1',destination:{site:'facebook',composerUrl:DEFAULT_FACEBOOK_CREATE},publication:{url:publicationUrl,title,subtitle},body:lines.join('\n\n'),submitted:false};
}

export async function openFacebookPublicationComposer({gateway='ws://127.0.0.1:8776/assistant',browserId='thinkpad-chrome',active=false}={}){
 const s=await createGatewaySession(gateway,{timeoutMs:10000});
 try{return await s.call('tabs.create',{browser_instance_id:browserId,url:DEFAULT_FACEBOOK_CREATE,active});}
 finally{s.close()}
}

export async function waitForFacebookPublicationComposer({gateway='ws://127.0.0.1:8776/assistant',browserId='thinkpad-chrome',tabId,timeoutMs=10000}={}){
 const deadline=Date.now()+timeoutMs;
 const s=await createGatewaySession(gateway,{timeoutMs:Math.min(timeoutMs,10000)});
 try{
  while(Date.now()<deadline){
   try{
    const r=await s.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:DEFAULT_FACEBOOK_CREATE,code:'location.href'});
    if(r?.value===DEFAULT_FACEBOOK_CREATE)return r;
   }catch{}
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error('facebook_share_composer_timeout');
 }finally{s.close()}
}

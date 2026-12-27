import {createGatewaySession} from './gateway-session.js';

const DEFAULT_FACEBOOK_CREATE='https://www.facebook.com/post/create';

export function canonicalFacebookPostUrl(value){
 if(typeof value!=='string') return null;
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.hostname!=='www.facebook.com'||!/^\/[^/]+\/posts\/pfbid[A-Za-z0-9]+$/.test(u.pathname))return null;
  return u.origin+u.pathname;
 }catch{return null;}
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

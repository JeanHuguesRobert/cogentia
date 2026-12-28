import {observePublicationFromBrowser} from './publication-navigation-observer.js';
import {validateFacebookObservationPlan,facebookCandidate,classifyFacebookObservation} from '../../../ubikia/src/publication/facebook-observer.js';
// Observe one actual permalink. Never click share/publish, never inspect an
// unrelated feed or extract tracking parameters. DOM projection is scoped to
// one matching message and its own author/audience/preview container.
export function compileFacebookObservation({url,authorUrl,preparedText}){
 if(!/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(?:pfbid[A-Za-z0-9]+|[0-9]+)$/.test(url)||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl)||
    !url.startsWith(authorUrl+'/posts/')||typeof preparedText!=='string'||!preparedText.trim()||preparedText.length>12000)
   throw Error('facebook_observation_target_invalid');
 return `(()=>{
 const input=${JSON.stringify({url,authorUrl,preparedText})};
 const wait=reason=>({status:'waiting',reason});
 const canonical=value=>{try{const u=new URL(value,location.href);return u.origin+u.pathname.replace(/\\/$/,'')}catch{return null}};
 if(canonical(location.href)!==input.url)return wait('wrong_document');
 const norm=s=>String(s).replace(/\\s+/gu,' ').trim();
 const first=norm(input.preparedText).split(' ').slice(0,3).join(' ');
 const selector='[data-ad-preview="message"],[data-ad-comet-preview="message"]';
 const found=[...document.querySelectorAll(selector)].filter(n=>n.getClientRects().length&&norm(n.innerText).startsWith(first));
 const nodes=found.filter(n=>!found.some(o=>o!==n&&n.contains(o)));
 const truncated=n=>/(?:En voir plus|See more)\\s*$/i.test(n.innerText.trim())||[...n.querySelectorAll('button,[role="button"]')].some(b=>/^(En voir plus|See more)$/i.test(b.innerText.trim()));
 // A permalink may render a truncated background card and a full dialog.
 // Prefer only a unique dialog representation; never merge distinct texts.
 const dialogs=nodes.filter(n=>n.closest('[role="dialog"]'));
 const candidates=dialogs.length===1&&nodes.every(n=>n===dialogs[0]||(!n.closest('[role="dialog"]')&&truncated(n)))?dialogs:nodes;
 if(candidates.length!==1)return wait('facebook_message_ambiguous_or_missing');
 const message=candidates[0];
 const text=message.innerText.trim();
 if(truncated(message))return wait('facebook_message_truncated');
 // The visible label may be abbreviated by Facebook. Preserve both the
 // exact displayed text and the independently observed anchor destination.
 const body_links=[...message.querySelectorAll('a[href]')].map(a=>{
  try{let u=new URL(a.href,location.href);
   if(u.hostname==='l.facebook.com'&&u.pathname==='/l.php')u=new URL(u.searchParams.get('u'));
   if(u.protocol!=='https:'||u.username||u.password||!u.hostname.endsWith('.substack.com')||
      !/^\\/p\\/[a-zA-Z0-9_-]+\\/?$/.test(u.pathname))return null;
   const label=a.innerText.trim();
   return label?{label,url:u.origin+u.pathname.replace(/\\/$/,'')}:null;
  }catch{return null}
 }).filter(Boolean);
 // Select the smallest ancestor with one message, explicit author link,
 // public audience marker, and structured preview metadata.
 for(let n=message.parentElement,i=0;n&&i<12;n=n.parentElement,i++){
  const messages=n.querySelectorAll(selector);
  if(messages.length!==1||messages[0]!==message)break;
  const author=[...n.querySelectorAll('a[href]')].some(a=>canonical(a.href)===input.authorUrl);
  const domain=[...n.querySelectorAll('[data-ad-rendering-role="meta"]')].map(e=>e.innerText.trim().toLowerCase()).filter(Boolean);
  const titles=[...n.querySelectorAll('[data-ad-rendering-role="title"]')].map(e=>e.innerText.trim()).filter(Boolean);
  const publicAudience=[...n.querySelectorAll('[aria-label],[title]')].some(e=>/^(Modifier l.audience\\. Cette publication est actuellement partagée avec Public\\.|Edit audience\\. This post is currently shared with Public\\.)$/i.test(e.getAttribute('aria-label')||e.title||''));
  if(!author||!publicAudience||((domain.length!==1||titles.length!==1)&&!body_links.length))continue;
  const preview=[...n.querySelectorAll('a[href]')].filter(a=>a.querySelector('[data-ad-rendering-role="meta"]')&&a.querySelector('[data-ad-rendering-role="title"]'));
  const destinations=preview.map(a=>{try{let u=new URL(a.href);if(u.hostname==='l.facebook.com'&&u.pathname==='/l.php')u=new URL(u.searchParams.get('u'));return u.protocol==='https:'&&u.hostname===domain[0]&&!u.username&&!u.password?u.origin+u.pathname:null}catch{return null}}).filter(Boolean);
  const date=n.innerText.split('\\n').find(s=>/^(?:Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \\d{1,2} .+ \\d{4} à \\d{1,2}:\\d{2}$/.test(s.trim()));
  return {status:'observed',url:input.url,author_url:input.authorUrl,public_audience:true,text,
   preview_domain:domain.length===1?domain[0]:null,preview_title:titles.length===1?titles[0]:null,
   preview_url:destinations.length===1?destinations[0]:null,body_links,date_display:date||null};
 }
 return wait('facebook_post_context_unconfirmed');
 })()`;
}
export async function inspectFacebookPublication({session,browserId,tabId,url,authorUrl,preparedText}){
 return session.withTabLease(browserId,tabId,async peer=>{
  const inventory=await peer.call('tabs.list',{browser_instance_id:browserId});
  const candidates=inventory.tabs.filter(t=>t.id===tabId);
  const actualUrl=candidates[0]?.url;
  if(candidates.length!==1||facebookCandidate({author_url:authorUrl},actualUrl)!==url)return {status:'waiting',reason:'facebook_tab_changed'};
  const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:actualUrl,
   code:compileFacebookObservation({url,authorUrl,preparedText})});
  if(r?.tab?.id!==tabId||r.tab.url!==actualUrl)return {status:'waiting',reason:'facebook_receipt_mismatch'};
  return r.value;
 });
}

// A fresh share is enrolled only while its explicitly selected composer
// still contains the prepared text. The ensuing post must be in that tab
// and carry an independently verified destination. No write to the editor.
export function compileFacebookShareEnrollment(plan){
 validateFacebookObservationPlan(plan);
 if(plan.draft_url!=='https://www.facebook.com/share_channel/#')throw Error('facebook_share_route_unsupported');
 return `(()=>{
 const input=${JSON.stringify({url:plan.draft_url,text:plan.prepared_text,domain:new URL(plan.preview_url).hostname,title:plan.preview_title})};
 const norm=s=>String(s).replace(/\\s+/gu,' ').trim();
 if(location.href!==input.url)return {ok:false,reason:'facebook_composer_changed'};
 const editors=[...document.querySelectorAll('[role="textbox"][contenteditable="true"]')].filter(e=>e.getClientRects().length);
 if(editors.length!==1||norm(editors[0].innerText)!==norm(input.text))return {ok:false,reason:'facebook_composer_text_unconfirmed'};
 const dialog=editors[0].closest('[role="dialog"]');
 if(!dialog)return {ok:false,reason:'facebook_composer_scope_unconfirmed'};
 const lines=dialog.innerText.split('\\n').map(s=>s.trim());
 if(!lines.some(s=>s.toLowerCase()===input.domain)||!lines.includes(input.title))return {ok:false,reason:'facebook_composer_preview_unconfirmed'};
 return {ok:true,submitted:false};
 })()`;
}
export async function observeFacebookPublicationFromBrowser({session,browserId,draftTabId,plan,waitMs=0}){
 validateFacebookObservationPlan(plan);
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(draftTabId)||draftTabId<1||
    !Number.isInteger(waitMs)||waitMs<0||waitMs>30000)throw Error('publication_observation_scope_invalid');
 const fresh=!plan.known_permalink;
 if(fresh){
  if(waitMs===0)throw Error('facebook_fresh_wait_required');
  const enrolled=await session.withTabLease(browserId,draftTabId,async peer=>{
   const inventory=await peer.call('tabs.list',{browser_instance_id:browserId});
   const t=inventory.tabs.filter(t=>t.id===draftTabId&&t.url===plan.draft_url);
   if(t.length!==1)return {ok:false,reason:'facebook_composer_changed'};
   const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId:draftTabId,expectedUrl:plan.draft_url,
     code:compileFacebookShareEnrollment(plan)});
   return r?.tab?.id===draftTabId&&r.tab.url===plan.draft_url?r.value:{ok:false,reason:'facebook_receipt_mismatch'};
  });
  if(!enrolled?.ok||enrolled.submitted!==false)return {status:'waiting',reason:enrolled?.reason||'facebook_composer_unconfirmed'};
 }
 return observePublicationFromBrowser({session,browserId,draftTabId,waitMs,
  candidateOf:(value,context)=>{
   if(fresh&&context?.tabId!==draftTabId)return null;
   const c=facebookCandidate(plan,value);
   return fresh?c:c===plan.known_permalink?c:null;
  },
  observe:async url=>{
   const inventory=await session.call('tabs.list',{browser_instance_id:browserId});
   const tabs=inventory.tabs.filter(t=>facebookCandidate(plan,t.url)===url&&(!fresh||t.id===draftTabId));
   if(tabs.length!==1)return {status:'waiting',reason:'facebook_candidate_tab_ambiguous_or_missing'};
   const observed=await inspectFacebookPublication({session,browserId,tabId:tabs[0].id,url,authorUrl:plan.author_url,preparedText:plan.prepared_text});
   return classifyFacebookObservation(plan,url,observed,{boundTransition:fresh&&tabs[0].id===draftTabId});
  }});
}

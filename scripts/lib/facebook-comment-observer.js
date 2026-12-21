import {classifyOwnCommentObservation} from '../../../ubikia/src/publication/own-comment-observer.js';

// First bounded adapter: an explicitly selected post permalink and one's
// own published top-level comment. No expansion, clicks, enumeration of
// other authors or evaluation of a supplied program.
export function compileFacebookCommentObservation(plan){
 if(plan?.platform!=='facebook'||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(?:pfbid[A-Za-z0-9]+|[0-9]+)$/.test(plan.parent_url||'')||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(plan.publisher_url||'')||
    typeof plan.publisher!=='string'||!plan.publisher.trim()||plan.publisher.length>200||
    typeof plan.final_text!=='string'||!plan.final_text.trim()||plan.final_text.length>20000)
   throw Error('facebook_comment_scope_invalid');
 return `(${readOwnFacebookComment.toString()})(${JSON.stringify({
  parent:plan.parent_url,publisher:plan.publisher_url,label:plan.publisher,text:plan.final_text,
  known:plan.known_comment_url??null})})`;
}

function readOwnFacebookComment(input){
 const wait=reason=>({status:'waiting',reason});
 if(location.href!==input.parent)return wait('facebook_comment_document_changed');
 const visible=e=>!!e?.isConnected&&!!e.getClientRects().length;
 const norm=s=>String(s||'').replace(/\s+/gu,' ').trim();
 const scopes=[...document.querySelectorAll('[role="dialog"]')].filter(visible);
 if(scopes.length!==1)return wait('facebook_comment_dialog_unconfirmed');
 const scope=scopes[0];
 const canonicalProfile=value=>{try{
  const u=new URL(value);return u.origin==='https://www.facebook.com'&&!u.username&&!u.password?u.origin+u.pathname.replace(/\/$/,''):null;
 }catch{return null}};
 const locator=value=>{try{
  const u=new URL(value),id=u.searchParams.get('comment_id');
  if(u.origin+u.pathname!==input.parent||u.username||u.password||!/^[0-9]{1,40}$/.test(id||'')||
     u.searchParams.has('reply_comment_id')||u.searchParams.getAll('comment_id').length!==1)return null;
  return {id,url:input.parent+'?comment_id='+id};
 }catch{return null}};
 const articleSelector='[role="article"]';
 const observed=[];
 // Only articles explicitly labeled as the selected publisher's comment;
 // never retain another participant's text or account data.
 const articles=[...scope.querySelectorAll(articleSelector)];
 if(articles.length>500)return wait('facebook_comment_scope_too_large');
 for(const article of articles){
  if(!visible(article)||article.closest('[role="dialog"]')!==scope||article.parentElement?.closest(articleSelector))continue;
  const label=article.getAttribute('aria-label')||'';
  if(!['Commentaire de ','Comment by '].some(prefix=>label===prefix+input.label||
    label.startsWith(prefix+input.label+' il y a ')||label.startsWith(prefix+input.label+',')||
    label.startsWith(prefix+input.label+' on ')))continue;
  const inArticle=e=>visible(e)&&e.closest(articleSelector)===article&&!e.closest('[contenteditable="true"]');
  const bodies=[...article.querySelectorAll('[dir="auto"]')].filter(e=>inArticle(e)&&norm(e.innerText)===norm(input.text));
  const leaves=bodies.filter(e=>!bodies.some(other=>other!==e&&e.contains(other)));
  if(leaves.length!==1)continue;
  const body=leaves[0];
  const links=[...article.querySelectorAll('a[href]')].filter(a=>inArticle(a)&&!body.contains(a));
  if(!links.some(a=>canonicalProfile(a.href)===input.publisher&&norm(a.innerText)===input.label))continue;
  const located=[...new Map(links.map(a=>[locator(a.href)?.url,{locator:locator(a.href),date:norm(a.innerText)||null}]).filter(([k])=>k)).values()];
  if(located.length!==1||input.known&&located[0].locator.url!==input.known)continue;
  if([...article.querySelectorAll('[role="button"],button')].some(e=>inArticle(e)&&/^(En voir plus|Voir plus|See more)$/i.test(norm(e.innerText))))continue;
  observed.push({status:'observed',parent_url:input.parent,publisher_url:input.publisher,
    published_comment:true,canonical_url:located[0].locator.url,platform_id:located[0].locator.id,
    text:body.innerText,date_display:located[0].date,public_audience:false});
 }
 return observed.length===1?observed[0]:wait('facebook_own_comment_ambiguous_or_unconfirmed');
}

export async function inspectOwnFacebookComment({session,browserId,tabId,plan}){
 const code=compileFacebookCommentObservation(plan);
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1)
   throw Error('facebook_comment_tab_invalid');
 const observed=await session.withTabLease(browserId,tabId,async peer=>{
  const inventory=await peer.call('tabs.list',{browser_instance_id:browserId});
  if(inventory.tabs?.filter(t=>t.id===tabId&&t.url===plan.parent_url).length!==1)
    return {status:'waiting',reason:'facebook_comment_tab_changed'};
  const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:plan.parent_url,code});
  if(r?.tab?.id!==tabId||r.tab.url!==plan.parent_url)
    return {status:'waiting',reason:'facebook_comment_receipt_mismatch'};
  return r.value;
 });
 return classifyOwnCommentObservation(plan,observed);
}

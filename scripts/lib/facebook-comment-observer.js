import {siteOwnCommentReader} from './browser-site-adapters.js';
import {classifyOwnCommentObservation} from '../../../ubikia/src/publication/own-comment-observer.js';

// First bounded adapter: an explicitly selected post permalink and one's
// own published top-level comment. No expansion, clicks, enumeration of
// other authors or evaluation of a supplied program.
export function compileFacebookCommentObservation(plan){
 if(plan?.platform!=='facebook'||
    !(/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+\/posts\/(?:pfbid[A-Za-z0-9]+|[0-9]+)$/.test(plan.parent_url||'')||
      /^https:\/\/www\.facebook\.com\/permalink\.php\?story_fbid=(?:pfbid[A-Za-z0-9]+|[0-9]+)&id=[0-9]+$/.test(plan.parent_url||''))||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(plan.publisher_url||'')||
    typeof plan.publisher!=='string'||!plan.publisher.trim()||plan.publisher.length>200||
    typeof plan.final_text!=='string'||!plan.final_text.trim()||plan.final_text.length>20000)
   throw Error('facebook_comment_scope_invalid');
 const reader=siteOwnCommentReader(plan.parent_url);
 if(!reader)throw Error('own_comment_reader_unsupported');
 return `(${reader.toString()})(${JSON.stringify({
  parent:plan.parent_url,publisher:plan.publisher_url,label:plan.publisher,text:plan.final_text,
  known:plan.known_comment_url??null})})`;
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
 const result=classifyOwnCommentObservation(plan,observed);
 // The parent's explicit audience is an observation, not proof that the
 // particular comment is visible to an independent viewer (e.g. moderation).
 if(result.status==='verified')return {...result,parent_audience:observed.parent_audience??'unknown',parent_audience_evidence:observed.parent_audience_evidence??null};
 return result;
}

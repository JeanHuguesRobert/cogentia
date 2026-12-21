import {armOwnCommentGesture} from '../../browser-stdlib/adapters/facebook-comment-gesture.js';
import {readOwnFacebookComment} from '../../browser-stdlib/adapters/facebook-comment.js';
import {validElementTarget} from './browser-element-target.js';
import {compileFacebookCommentObservation} from './facebook-comment-observer.js';

const ref=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(x);
export function compileOwnCommentGesture({plan,target,request_id,review_at,operation,now=Date.now()}={}){
 compileFacebookCommentObservation(plan);
 const expires=Date.parse(review_at);
 if(!validElementTarget(target)||!ref(request_id)||!Number.isFinite(expires)||expires<=now||
    expires-now>30*60*1000||!['arm','read','dispose'].includes(operation))throw Error('comment_gesture_scope_invalid');
 const input={ref:request_id,parent:plan.parent_url,publisher:plan.publisher_url,label:plan.publisher,
    uid:target.uid,epoch:target.document_epoch,expires,...(operation==='arm'?{draft:plan.final_text}:{})};
 if(operation==='arm')return '('+armOwnCommentGesture.toString()+')('+JSON.stringify(input)+',('+readOwnFacebookComment.toString()+'))';
 const q=JSON.stringify(input);
 return '(()=>{const x='+q+';if(location.href!==x.parent||window.__cogentiaNavigationAssistant?.elementIdentity?.epoch!==x.epoch)return {status:"waiting",reason:"document_changed"};const w=window.__cogentiaOwnCommentGesture;if(w?.ref!==x.ref)return {status:"waiting",reason:"gesture_unavailable"};return '+(operation==='read'?'w.read()':'(w.dispose(),{status:"disposed"})')+'})()';
}
// Existing session and tab lease, never a generic page program from a caller.
export async function callOwnCommentGesture({session,plan,target,request_id,review_at,operation,now=Date.now()}={}){
 const code=compileOwnCommentGesture({plan,target,request_id,review_at,operation,now});
 return session.withTabLease(target.browser_instance_id,target.tab_id,async peer=>{
  const inventory=await peer.call('tabs.list',{browser_instance_id:target.browser_instance_id});
  if(inventory.tabs?.filter(t=>t.id===target.tab_id&&t.url===plan.parent_url).length!==1)
    return {status:'waiting',reason:'comment_tab_changed'};
  const r=await peer.call('page.evaluate',{browser_instance_id:target.browser_instance_id,tabId:target.tab_id,expectedUrl:plan.parent_url,code});
  if(r?.tab?.id!==target.tab_id||r.tab.url!==plan.parent_url)return {status:'waiting',reason:'comment_gesture_receipt_mismatch'};
  return r.value;
 });
}
// Browser events only suggest that a previously enrolled, exact tab should be
// rechecked. They never carry the text, confer authority, or prove publication.
export function isOwnCommentRecheckCue(event,target,parent){
 const p=event?.params;
 if(p?.browser_instance_id!==target?.browser_instance_id)return false;
 if(event.method==='page.navigationCompleted')return p.tab?.id===target.tab_id&&p.tab.url===parent;
 return event.method==='page.event'&&p.tabId===target.tab_id&&p.event?.context?.url===parent&&
    ['fieldInput','click','pageShown'].includes(p.event.type);
}

// Same mechanism as publication-navigation-observer: one bounded wait on a
// dedicated gateway session, scoped notifications plus a periodic readback.
// The resident ONA may call with waitMs=0 to recover a lost event. No daemon.
export async function awaitOwnCommentGesture({session,plan,target,request_id,review_at,waitMs=0,maxChecks=8}={}){
 if(!Number.isSafeInteger(waitMs)||waitMs<0||waitMs>30000||!Number.isSafeInteger(maxChecks)||maxChecks<1||maxChecks>32)
   throw Error('comment_gesture_wait_invalid');
 const deadline=Date.now()+waitMs;
 let unsub,subscribed=false,wake,cue=false;
 try{
  if(waitMs){
   unsub=session.onEvent(e=>{if(isOwnCommentRecheckCue(e,target,plan.parent_url)){cue=true;wake?.()}});
   const r=await session.call('events.subscribe',{browser_instance_id:target.browser_instance_id,methods:['page.event','page.navigationCompleted'],tabIds:[target.tab_id]});
   if(r?.subscribed!==true)throw Error('comment_gesture_subscription_unconfirmed');
   subscribed=true;
  }
  for(let n=0;n<maxChecks;n++){
   const now=Date.now();
   if(now>=Date.parse(review_at))return {status:'waiting',reason:'comment_gesture_expired'};
   cue=false;
   const r=await callOwnCommentGesture({session,plan,target,request_id,review_at,operation:'read',now});
   if(r?.status==='candidate')return r;
   if(!waitMs||n+1===maxChecks||Date.now()>=deadline)return r;
   await new Promise(resolve=>{
    const timer=setTimeout(()=>{wake=undefined;resolve()},Math.min(1000,Math.max(0,deadline-Date.now())));
    wake=()=>{clearTimeout(timer);wake=undefined;resolve()};
    if(cue)wake();
   });
  }
 }finally{unsub?.();if(subscribed)await session.call('events.unsubscribeAll',{}).catch(()=>{})}
}

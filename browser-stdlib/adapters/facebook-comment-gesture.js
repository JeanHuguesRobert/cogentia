// One explicitly enrolled own composer. Never clicks, types, submits or
// observes keystrokes outside this editor. No raw text in browser events.
// The host re-reads the exact new published locator independently.
export function armOwnCommentGesture(input,reader){
 const wait=reason=>({status:'waiting',reason});
 const registry=window.__cogentiaNavigationAssistant?.elementIdentity;
 const editor=registry?.resolveElementUid(input.uid);
 if(location.href!==input.parent||registry?.epoch!==input.epoch||
    !editor?.matches('[role="textbox"][contenteditable="true"]')||
    !editor.getClientRects().length||
    !['Commenter en tant que ','Comment as '].some(prefix=>editor.getAttribute('aria-label')===prefix+input.label))
   return wait('comment_editor_unconfirmed');
 const key='__cogentiaOwnCommentGesture';
 const old=window[key];
 if(old){if(old.expires<=Date.now())old.dispose();else return old.ref===input.ref?{status:'armed',ref:input.ref}:wait('another_comment_enrolled');}
 const norm=s=>String(s||'').replace(/\s+/gu,' ').trim();
 if(norm(editor.innerText)!==norm(input.draft))return wait('comment_draft_changed_before_arm');
 let gesture=null,proof=null,invalid=false;
 const alive=()=>Date.now()<input.expires&&location.href===input.parent&&registry.epoch===input.epoch;
 const scoped=()=>editor.isConnected&&registry.resolveElementUid(input.uid)===editor;
 let expiryTimer,observer;
 function stopObserving(){editor.removeEventListener('keydown',capture,true);observer?.disconnect();observer=null;}
 function cleanup(){stopObserving();clearTimeout(expiryTimer);}
 function capture(e){
  if(!alive()){cleanup();return;}
  if(!scoped()||!editor.contains(e.target)||e.isTrusted!==true||e.key!=='Enter'||
     e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat)return;
  // A second candidate gesture is ambiguous; never silently replace the first.
  if(gesture){invalid=true;cleanup();return;}
  const final=editor.innerText;
  if(typeof final!=='string'||!norm(final)||final.length>20000)return;
  const before=reader({...input,inventory:true});
  if(before.status!=='inventory'){invalid=true;cleanup();return;}
  const historical=reader({...input,text:final});
  if(historical.status==='observed'){invalid=true;cleanup();return;}
  gesture={final,at:new Date().toISOString(),ids:before.ids};
  // Capture the fresh locator as soon as the enrolled dialog changes, even
  // if the resident process is disconnected until the timestamp has aged.
  const dialog=editor.closest?.('[role="dialog"]');
  if(dialog&&typeof MutationObserver==='function'){
   observer=new MutationObserver(()=>{if(alive())read();else cleanup();});
   observer.observe(dialog,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-label','href']});
  }
 }
 function read(){
  if(!alive()){cleanup();return wait('comment_gesture_expired');}
  if(invalid)return wait('comment_gesture_ambiguous');
  if(proof)return proof;
  if(!gesture)return wait('human_gesture_not_observed');
  // Same editor must have emptied; a vanished/replaced editor is not proof.
  if(!scoped()||norm(editor.innerText))return wait('comment_editor_not_cleared');
  const found=reader({...input,text:gesture.final});
  if(found.status!=='observed'||gesture.ids.includes(found.platform_id)||
     !/^(?:à l['’]instant|just now|maintenant|now)$/iu.test(norm(found.date_display)))
   return wait('new_comment_not_confirmed');
  proof={status:'candidate',ref:input.ref,final_text:gesture.final,
    known_comment_url:found.canonical_url,platform_id:found.platform_id,
    gesture_at:gesture.at,observed_at:new Date().toISOString(),method:'same-editor-trusted-enter-new-own-comment'};
  stopObserving();return proof;
 }
 editor.addEventListener('keydown',capture,true);
 expiryTimer=setTimeout(()=>{cleanup();delete window[key]},Math.max(0,input.expires-Date.now()));
 Object.defineProperty(window,key,{value:{ref:input.ref,expires:input.expires,read,dispose(){cleanup();delete window[key]}},configurable:true});
 return {status:'armed',ref:input.ref};
}

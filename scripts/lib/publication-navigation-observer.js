// A bounded, scoped observation using the existing Navigation Assistant.
// No publication or editor mutation. A navigation is only a candidate, not proof.
export async function observePublicationFromBrowser({session,browserId,draftTabId,candidateOf,observe,boundCandidate=null,waitMs=0,maxCandidates=8}={}){
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(draftTabId)||draftTabId<1||
    typeof candidateOf!=='function'||typeof observe!=='function'||
    (boundCandidate!==null&&(typeof boundCandidate!=='string'||!boundCandidate||candidateOf(boundCandidate,{source:'bound'})!==boundCandidate))||!Number.isInteger(waitMs)||waitMs<0||waitMs>30000||
    !Number.isInteger(maxCandidates)||maxCandidates<1||maxCandidates>8)throw Error('publication_observation_scope_invalid');
 const deadline=Date.now()+waitMs;
 const eventCandidates=new Set();
 let wake,unsubscribe,subscribed=false,checked=0;
 const seen=new Set();
 let lastReason='no_public_candidate';
 try{
  if(waitMs){
   unsubscribe=session.onEvent(event=>{
    if(event?.method!=='page.navigationCompleted'||event.params?.browser_instance_id!==browserId||
      event.params?.tab?.id!==draftTabId)return;
    const candidate=candidateOf(event.params.tab.url,{tabId:event.params.tab.id,source:"event"});
    if(candidate&&eventCandidates.size<maxCandidates)eventCandidates.add(candidate);
    wake?.();
   });
   const receipt=await session.call('events.subscribe',{browser_instance_id:browserId,
    methods:['page.navigationCompleted'],tabIds:[draftTabId]});
   if(receipt?.subscribed!==true)throw Error('publication_event_subscription_unconfirmed');
   subscribed=true;
  }
  do{
   const inventory=await session.call('tabs.list',{browser_instance_id:browserId});
   if(!Array.isArray(inventory.tabs))throw Error('publication_inventory_unconfirmed');
   const ordered=[...inventory.tabs].sort((a,b)=>Number(b.id===draftTabId)-Number(a.id===draftTabId));
   // Reconcile a missed navigation or a replacement tab. CandidateOf
   // limits the origin/path, observe independently binds the actual post ID.
   const candidates=[...new Set([...(boundCandidate?[boundCandidate]:[]),...eventCandidates,...ordered.map(t=>candidateOf(t.url,{tabId:t.id,source:"inventory"})).filter(Boolean)])];
   eventCandidates.clear();
   for(const url of candidates){
    if(seen.has(url)||checked>=maxCandidates)continue;
    checked++;
    const result=await observe(url);
    if(result?.status==='verified')return {...result,navigation:{browser_id:browserId,draft_tab_id:draftTabId,checked}};
    lastReason=result?.reason||'not_verified';
    // Unrelated immutable ID is not a useful candidate on the next pass.
    if(lastReason==='different_post')seen.add(url);
   }
   if(checked>=maxCandidates||Date.now()>=deadline)break;
   // Bounded wait: an event may wake early, a new tab or lost event is
   // recovered by the next inventory. No independent scheduler or daemon.
   await new Promise(resolve=>{
    const timer=setTimeout(()=>{wake=undefined;resolve()},Math.min(1000,Math.max(0,deadline-Date.now())));
    wake=()=>{clearTimeout(timer);wake=undefined;resolve()};
    if(eventCandidates.size)wake();
   });
  }while(Date.now()<deadline||eventCandidates.size);
  return {status:'waiting',reason:lastReason,checked};
 }finally{
  unsubscribe?.();
  if(subscribed)await session.call('events.unsubscribeAll',{}).catch(()=>{});
 }
}

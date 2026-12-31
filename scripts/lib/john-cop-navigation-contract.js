/** Adapter to the existing hosted navigation capability. No authority here.
 * First operation qualified for the shared bounded handler: opening a tab.
 * Opening is never retried after an uncertain result.
 */
export function validNavigationOpen(args){
 if(!args||typeof args!=='object'||Array.isArray(args)||
  Object.keys(args).some(k=>!['action','browser_instance_id','url','active','owned'].includes(k))||
  args.action!=='open'||typeof args.browser_instance_id!=='string'||
  !args.browser_instance_id.trim()||args.browser_instance_id.length>200||
  typeof args.url!=='string'||args.url.length>4096||
  (args.active!==undefined&&typeof args.active!=='boolean')||
  (args.owned!==undefined&&(typeof args.owned!=='boolean'||(args.owned&&args.active!==false))))return false;
 try{const u=new URL(args.url);return u.protocol==='https:'&&!u.username&&!u.password}
 catch{return false}
}

/** Non-authorizing description of the exact validated operation. A destination
 * is a requested origin, not proof of ownership or of every page-side effect.
 */
export function describeNavigationOpen(args){
 if(!validNavigationOpen(args))return null;
 return {capability:'browser.hosted.interact',operation:'open',
  browser_instance_id:args.browser_instance_id,requested_origins:[new URL(args.url).origin],
  effect_classes:['effect:navigate'],effect_coverage:'operation_only'};
}

export function navigationOpenContract(capability,inspect,{pause=ms=>new Promise(r=>setTimeout(r,ms)),attempts=8}={}){
 if(capability?.name!=='browser.hosted.interact'||capability.risk!=='internal_recoverable'||
  inspect?.name!=='browser.hosted.inspect'||inspect.risk!=='read_only')return null;
 const fail=()=>Object.assign(Error('Navigation result not confirmed'),{code:'BROWSER_OPEN_RESULT_UNCONFIRMED'});
 return {
  validateArguments:validNavigationOpen,
  capability:{...capability,async execute(args){
   if(!validNavigationOpen(args))throw Error('navigation_open_arguments_invalid');
   const result=await capability.execute(args);
   const id=result?.tab?.id;
   if(!Number.isSafeInteger(id)||id<1)throw fail();
   if(args.owned===true&&!/^owned-tab:[a-f0-9-]{36}$/.test(result?.ownershipRef??''))throw fail();
   let observedOther=null;
   for(let i=0;i<attempts;i++){
    observedOther=null;
    const inventory=await inspect.execute({action:'tabs',browser_instance_id:args.browser_instance_id,include_url:true});
    const tabs=inventory?.tabs?.filter(t=>t.id===id)||[];
    if(tabs.length===1&&tabs[0].url){
     let exact=false;
     try{exact=new URL(tabs[0].url).href===new URL(args.url).href}catch{}
     if(exact&&(args.owned!==true||tabs[0].active===false))return {ok:true,tab:tabs[0],
       browser_instance_id:args.browser_instance_id,tab_created:true,destination_confirmed:true,
       navigation_status:'exact_destination',
       ...(args.owned===true?{ownership_ref:result.ownershipRef,ownership_kind:'documentary'}:{})};
     // A normal open can legitimately land on another page (OAuth, redirects).
     // Correlate the provider-created tab ID, not an arbitrary matching URL.
     // Do not infer a redirect chain or confirm the requested destination.
     if(args.owned!==true){
      try{const u=new URL(tabs[0].url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)observedOther=tabs[0]}catch{}
     }
    }
    if(i+1<attempts)await pause(250);
   }
   // Only the last unambiguous observation is current. Documentary ownership
   // still requires the exact URL; no automatic replay or cleanup.
   if(observedOther)return {ok:true,tab:observedOther,browser_instance_id:args.browser_instance_id,
    tab_created:true,destination_confirmed:false,navigation_status:'observed_other_destination'};
   throw fail();
  }}
 };
}

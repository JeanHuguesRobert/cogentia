/** Existing read-only page context, with optional bounded documentary links.
 * No click, network request, field values, or arbitrary caller code.
 */
export function compileDocumentContext(maxChars,includeLinks=false){
 if(!Number.isSafeInteger(maxChars)||maxChars<1||maxChars>12000)throw Error('invalid_context_limit');
 if(!includeLinks)return '(() => ({title:document.title,url:location.href,text:(document.body?.innerText||"").slice(0,'+maxChars+')}))()';
 return `(() => {
 const links=[];let links_truncated=false,remaining=12000;
 for(const a of document.querySelectorAll('a[href]')){
   if(!a.getClientRects().length)continue;
   const label=String(a.innerText||a.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,240);
   if(!label)continue;
   let u;try{u=new URL(a.href,location.href)}catch{continue}
   if(u.protocol!=='https:'||u.username||u.password||u.href.length>4096)continue;
   if(links.length>=80||label.length+u.href.length>remaining){links_truncated=true;break;}
   remaining-=label.length+u.href.length;links.push({label,url:u.href});
 }
 return {title:document.title,url:location.href,text:(document.body?.innerText||"").slice(0,${maxChars}),links,links_truncated};
 })()`;
}
export function projectDocumentLinks(page){
 const links=[];let remaining=12000,truncated=page?.links_truncated===true;
 const candidates=Array.isArray(page?.links)?page.links:[];
 for(const a of candidates.slice(0,80)){
   if(typeof a?.label!=='string'||typeof a.url!=='string'||a.url.length>4096)continue;
   const label=a.label.trim().slice(0,240);if(!label)continue;
   let u;try{u=new URL(a.url)}catch{continue}
   if(u.protocol!=='https:'||u.username||u.password||u.href.length>4096)continue;
   if(label.length+u.href.length>remaining){truncated=true;break}
   remaining-=label.length+u.href.length;links.push({label,url:u.href});
 }
 return {links,links_truncated:truncated||candidates.length>80};
}

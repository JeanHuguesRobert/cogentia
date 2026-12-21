// Read-only, bounded observation of an explicitly identified own comment.
// This function is self-contained so the navigation runtime can compile it.
export function readOwnFacebookComment(input){
 const wait=reason=>({status:'waiting',reason});
 if(location.href!==input.parent)return wait('facebook_comment_document_changed');
 const visible=e=>!!e?.isConnected&&!!e.getClientRects().length;
 const norm=s=>String(s||'').replace(/\s+/gu,' ').trim();
 const scopes=[...document.querySelectorAll('[role="dialog"]')].filter(visible);
 if(!scopes.length||scopes.length>16)return wait('facebook_comment_dialog_unconfirmed');
 const canonicalProfile=value=>{try{
  const u=new URL(value);return u.origin==='https://www.facebook.com'&&!u.username&&!u.password?u.origin+u.pathname.replace(/\/$/,''):null;
 }catch{return null}};
 const locator=value=>{try{
  const u=new URL(value),id=u.searchParams.get('comment_id');
  const parent=new URL(input.parent);
  if(u.origin!==parent.origin||u.pathname!==parent.pathname||u.username||u.password||!/^[0-9]{1,40}$/.test(id||'')||
     u.searchParams.has('reply_comment_id')||u.searchParams.getAll('comment_id').length!==1)return null;
  // A permalink.php path alone identifies no post. Match both stable
  // parent selectors exactly, rejecting duplicate or unexpected selectors.
  for(const [key,value] of parent.searchParams){
   if(u.searchParams.getAll(key).length!==1||u.searchParams.get(key)!==value)return null;
  }
  for(const key of u.searchParams.keys()){
   if(key==='comment_id'||parent.searchParams.has(key)||/^__cft__\[\d+\]$/.test(key)||key==='__tn__'||key==='fbclid'||key==='tracking'||/^utm_/.test(key))continue;
   return null;
  }
  if(u.hash)return null;
  return {id,url:input.parent+(parent.search?'&':'?')+'comment_id='+id};
 }catch{return null}};
 const articleSelector='[role="article"]';
 // Qualify the parent independently of the comment. The exact document and
 // comment locator already bind the discussion. Require a single visible post
 // message in the same nearest dialog, and a visible audience icon outside
 // the message and comment articles, preceding the post message.
 const qualifyParent=article=>{
  const scope=article.closest('[role="dialog"]');
  const messages=[...scope.querySelectorAll('[data-ad-preview="message"],[data-ad-comet-preview="message"]')].filter(e=>visible(e)&&e.closest('[role="dialog"]')===scope&&!e.closest(articleSelector));
  if(messages.length!==1)return {parent_audience:'unknown',parent_audience_evidence:null};
  const message=messages[0];
  const markers=[...scope.querySelectorAll('svg[role="img"][title]')].filter(e=>visible(e)&&e.closest('[role="dialog"]')===scope&&!e.closest(articleSelector)&&!message.contains(e)&&(e.compareDocumentPosition(message)&4)!==0).map(e=>norm(e.getAttribute('title'))).filter(t=>/^(Partagé avec|Shared with)\s*:/i.test(t));
  if(markers.length!==1)return {parent_audience:'unknown',parent_audience_evidence:null};
  const label=markers[0];
  const audience=label.replace(/^(Partagé avec|Shared with)\s*:\s*/i,'');
  if(/^Public$/i.test(audience))return {parent_audience:'public',parent_audience_evidence:label};
  if(/^(Amis|Friends|Moi uniquement|Only me|Personnalisé|Custom|Amis sauf\b.*|Friends except\b.*|Amis spécifiques|Specific friends)$/i.test(audience))return {parent_audience:'restricted',parent_audience_evidence:label};
  return {parent_audience:'unknown',parent_audience_evidence:null};
 };
 const observed=[],ownLocators=[];
 // Only articles explicitly labeled as the selected publisher's comment;
 // never retain another participant's text or account data.
 const articles=[...new Set(scopes.flatMap(scope=>[...scope.querySelectorAll(articleSelector)]))];
 if(articles.length>500)return wait('facebook_comment_scope_too_large');
 for(const article of articles){
  if(!visible(article)||!scopes.includes(article.closest('[role="dialog"]'))||article.parentElement?.closest(articleSelector))continue;
  const label=article.getAttribute('aria-label')||'';
  if(!['Commentaire de ','Comment by '].some(prefix=>label===prefix+input.label||
    label.startsWith(prefix+input.label+' il y a ')||label.startsWith(prefix+input.label+',')||
    label.startsWith(prefix+input.label+' on ')))continue;
  const inArticle=e=>visible(e)&&e.closest(articleSelector)===article&&!e.closest('[contenteditable="true"]');
  if(input.inventory===true){
   const links=[...article.querySelectorAll('a[href]')].filter(inArticle);
   if(!links.some(a=>canonicalProfile(a.href)===input.publisher&&norm(a.innerText)===input.label))continue;
   const located=[...new Set(links.map(a=>locator(a.href)?.id).filter(Boolean))];
   if(located.length!==1)return wait('facebook_own_inventory_incomplete');
   ownLocators.push(located[0]);continue;
  }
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
    text:body.innerText,date_display:located[0].date,...qualifyParent(article),public_audience:false});
 }
 if(input.inventory===true)return {status:'inventory',ids:[...new Set(ownLocators)]};
 return observed.length===1?observed[0]:wait('facebook_own_comment_ambiguous_or_unconfirmed');
}

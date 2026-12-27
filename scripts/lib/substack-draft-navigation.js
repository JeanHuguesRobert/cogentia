// Existing browser gateway, bounded Substack article editor recipe.
// No publication, no arbitrary caller script, no creation of authority.
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
export function validateSubstackDraft(artifact,url){
 const u=new URL(url);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||
    !/^[a-z0-9-]+\.substack\.com$/.test(u.hostname)||!/^\/publish\/post\/[1-9][0-9]*$/.test(u.pathname))
  throw Error('substack_editor_url_invalid');
 if(artifact?.schema!=='ubikia.substack-draft/v1'||artifact.publication!=='not_submitted'||
  typeof artifact.title!=='string'||!artifact.title.trim()||typeof artifact.subtitle!=='string'||
  typeof artifact.html!=='string'||!artifact.html||artifact.html.length>250000||
  hash(artifact.html)!==artifact.html_sha256||
  !/^[\w.-]+\/[\w.-]+$/.test(artifact.source?.repository||'')||
  !/^[a-f0-9]{40}$/.test(artifact.source?.revision||'')||
  !/^[a-f0-9]{64}$/.test(artifact.source?.sha256||'')||
  typeof artifact.source?.path!=='string'||artifact.source.path.split('/').some(s=>!s||s==='..'||s==='.')||
  !artifact.source.path.endsWith('.md'))throw Error('substack_artifact_invalid');
}
export function compileSubstackDraftOperation({artifact,url,previous}){
 validateSubstackDraft(artifact,url);
 // The HTML is data, never interpolated as executable source. A detached
 // template is inert; the supported markup subset is checked before use.
 return `(() => {
 const input=${JSON.stringify({title:artifact.title,subtitle:artifact.subtitle,html:artifact.html,url,previous})};
 const fail=reason=>({ok:false,reason,submitted:false});
 if(location.href!==input.url)return fail('wrong_document');
 const editors=document.querySelectorAll('.ProseMirror[contenteditable="true"][aria-label="Start writing..."]');
 const e=editors.length===1?editors[0]:null,ed=e?.editor;
 const registry=window.__cogentiaNavigationAssistant?.elementIdentity;
 if(!e?.isConnected||!registry?.epoch||ed?.view?.dom!==e||typeof ed?.state?.doc?.toJSON!=='function')return fail('editor_unavailable');
 const visible=n=>!!n?.getClientRects?.().length;
 const titleInputs=[...document.querySelectorAll('input[type="text"]')].filter(visible);
 const titleNode=titleInputs.length===1?titleInputs[0]:null;
 const subtitleCandidates=[...document.querySelectorAll('textarea')].filter(visible).filter(n=>
   /^(?:Add a subtitle…|Description)$/i.test(n.getAttribute('placeholder')||'') ||
   /^Description$/i.test(n.getAttribute('aria-label')||''));
 const subtitleNode=subtitleCandidates.length===1?subtitleCandidates[0]:null;
 const title=titleNode?.value ?? '';
 const subtitle=subtitleNode?.value ?? '';
 if(!titleNode||!subtitleNode)return {...fail('title_or_subtitle_field_unavailable'),title_candidates:titleInputs.length,subtitle_candidates:subtitleCandidates.length};
 if(title!==input.title||subtitle!==input.subtitle)return {...fail('title_or_subtitle_changed'),observed_title:title,observed_subtitle:subtitle,expected_title:input.title,expected_subtitle:input.subtitle};
 const uid=registry.elementUid(e);
 const snapshot=()=>JSON.stringify({epoch:registry.epoch,uid,title,subtitle,doc:ed.state.doc.toJSON()});
 const allowed=new Set(['P','H1','H2','H3','STRONG','EM','CODE','A','BLOCKQUOTE','UL','LI','HR']);
 const template=document.createElement('template');template.innerHTML=input.html;
 for(const n of template.content.querySelectorAll('*')){
  if(!allowed.has(n.tagName))return fail('unsupported_markup');
  for(const a of n.attributes)if(n.tagName!=='A'||a.name!=='href')return fail('unsupported_attribute');
  if(n.tagName==='A'){
   const raw=n.getAttribute('href');let u;
   try{u=new URL(raw)}catch{return fail('unsupported_link')}
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return fail('unsupported_link');
  }
 }
 // Compare order, text, block types, marks and link targets, not counts alone.
 // Ignore formatting whitespace between block nodes and Tiptap's empty-tail BR.
 function project(root){
  function children(n){
   const out=[];
   for(const c of n.childNodes){
    if(c.nodeType===3){
     if(!c.nodeValue.trim()&&(n===root||n.tagName==='UL'||n.tagName==='BLOCKQUOTE'||n.tagName==='LI'))continue;
     const last=out.at(-1);
     if(last?.[0]==='#')last[1]+=c.nodeValue;else out.push(['#',c.nodeValue]);
    }else if(c.nodeType===1){
     let tag=c.tagName;
     if(tag==='B')tag='STRONG';if(tag==='I')tag='EM';
     if(tag==='BR'&&c.classList.contains('ProseMirror-trailingBreak'))continue;
     if(tag==='IMG'&&c.classList.contains('ProseMirror-separator'))continue;
     if(tag==='SPAN'&&c.attributes.length===0){out.push(...children(c));continue}
     out.push([tag,tag==='A'?c.getAttribute('href'):null,children(c)]);
    }else if(c.nodeType!==8)out.push(['unsupported',c.nodeType]);
   }
   return out;
  }
  return children(root);
 }
 const expected=JSON.stringify(project(template.content));
 const current=snapshot();
 const matches=()=>JSON.stringify(project(e))===expected;
 const summary=()=>({headings:[...e.querySelectorAll('h1,h2,h3')].map(n=>({level:Number(n.tagName[1]),text:n.textContent})),
  bold:e.querySelectorAll('strong,b').length,links:e.querySelectorAll('a[href]').length,
  quotes:e.querySelectorAll('blockquote').length,list_items:e.querySelectorAll('li').length,
  exact_structure:matches(),saved_label:/\\bSaved\\b/.test(document.body.innerText)});
 if(input.previous===undefined)return {ok:true,snapshot:current,...summary(),submitted:false};
 if(input.previous!==current||registry.resolveElementUid(uid)!==e)return fail('draft_changed');
 if(matches())return {ok:true,unchanged:true,snapshot:current,...summary(),submitted:false};
 if(typeof ed.commands?.setContent!=='function')return fail('editor_command_unavailable');
 const applied=ed.commands.setContent(input.html,true);
 return {ok:applied===true,changed:true,snapshot:snapshot(),...summary(),submitted:false};
 })()`;
}
export async function inspectOrApplySubstackDraft({session,browserId,tabId,url,artifact,expectedCurrentSha256,apply=false}){
 validateSubstackDraft(artifact,url);
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1)throw Error('browser_target_invalid');
 if(apply&&!/^[a-f0-9]{64}$/.test(expectedCurrentSha256||''))throw Error('expected_snapshot_required');
 return session.withTabLease(browserId,tabId,async peer=>{
  const call=async previous=>{
   const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:url,
     code:compileSubstackDraftOperation({artifact,url,previous})});
   if(r?.tab?.id!==tabId||r.tab.url!==url||!r.value?.ok||r.value.submitted!==false||
      typeof r.value.snapshot!=='string')throw Error('substack_observation_failed:'+String(r?.value?.reason||'unconfirmed'));
   return r.value;
  };
  const initial=await call();
  const currentSha=hash(initial.snapshot);
  let result=initial,changed=false;
  if(apply){
   if(currentSha!==expectedCurrentSha256)throw Error('draft_changed_since_inspection');
   if(!initial.exact_structure){
    const receipt=await call(initial.snapshot);changed=receipt.changed===true;
    result=await call(); // Independent readback; never blindly retry a write.
    if(!result.exact_structure)throw Error('substack_effect_unconfirmed');
   }
  }
  const {snapshot,...summary}=result;
  return {...summary,source:artifact.source,html_sha256:artifact.html_sha256,
   current_sha256:hash(snapshot),previous_sha256:currentSha,changed,publication:'not_submitted'};
 });
}

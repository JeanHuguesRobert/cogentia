import {createGatewaySession} from './gateway-session.js';
import {createHash} from 'node:crypto';
import {compileUidStructure,projectElementTarget} from '../browser-element-target.js';

const DEFAULT_FACEBOOK_CREATE='https://www.facebook.com/post/create';

export function canonicalFacebookPostUrl(value){
 if(typeof value!=='string') return null;
 try{
  const u=new URL(value);
  if(u.origin!=='https://www.facebook.com'||u.username||u.password||!/^\/[A-Za-z0-9.]+\/posts\/pfbid[A-Za-z0-9]+$/.test(u.pathname))return null;
  return u.origin+u.pathname;
 }catch{return null;}
}

// Extract a canonical permalink only from the actual embed-dialog field.
// No clipboard access, navigation or publication.
export function facebookPermalinkFromEmbed(code,authorUrl){
 if(typeof code!=='string'||code.length>16000||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl||''))return null;
 const matches=[...code.matchAll(/<iframe\s+src="([^"]+)"/g)];
 if(matches.length!==1)return null;
 try{
  const u=new URL(matches[0][1].replace(/&amp;/g,'&'));
  if(u.origin!=='https://www.facebook.com'||u.pathname!=='/plugins/post.php'||u.username||u.password||
     u.searchParams.getAll('href').length!==1)return null;
  const href=u.searchParams.get('href'),candidate=canonicalFacebookPostUrl(href);
  return candidate?.startsWith(authorUrl+'/posts/')?candidate:null;
 }catch{return null}
}

export function compileFacebookEmbedPermalinkRead(){return `(()=>{const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(e=>e.getClientRects().length&&/^(Intégrer la publication|Embed post)/i.test(e.innerText.trim()));if(dialogs.length!==1)return null;const fields=[...dialogs[0].querySelectorAll('input,textarea')].filter(e=>typeof e.value==='string'&&e.value.startsWith('<iframe '));return fields.length===1?fields[0].value:null})()`;}

export async function inspectFacebookEmbedPermalink(session,{browserId,tabId,authorUrl}={}){
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl||''))throw Error('facebook_embed_target_invalid');
 return session.withTabLease(browserId,tabId,async peer=>{
  const reply=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:authorUrl,
   code:compileFacebookEmbedPermalinkRead()});
  if(reply?.tab?.id!==tabId||reply.tab.url!==authorUrl)return null;
  return facebookPermalinkFromEmbed(reply.value,authorUrl);
 });
}

export function buildFacebookPublicationShare({publicationUrl,title,subtitle='',commentary='',hashtags=[]}={}){
  if(typeof publicationUrl!=='string'||!/^https:\/\//i.test(publicationUrl)) throw Error('facebook_share_publication_url_invalid');
  if(typeof title!=='string'||!title.trim()) throw Error('facebook_share_title_invalid');
  const lines=[];
  if(commentary.trim()) lines.push(commentary.trim());
  if(subtitle.trim() && subtitle.trim()!==title.trim()) lines.push(subtitle.trim());
  lines.push(publicationUrl.trim());
  const normalizedHashtags=[...new Set((Array.isArray(hashtags)?hashtags:[]).map(h=>String(h).trim()).filter(Boolean).map(h=>h.startsWith('#')?h:'#'+h.replace(/\s+/g,'')))];
  if(normalizedHashtags.length) lines.push(normalizedHashtags.join(' '));
  return {kind:'publication.share.facebook/v1',destination:{site:'facebook',composerUrl:DEFAULT_FACEBOOK_CREATE},publication:{url:publicationUrl,title,subtitle},body:lines.join('\n\n'),submitted:false};
}

// Compose a share and its existing observation plan from verified Ubikia
// records. No browser operation, new ledger, publishing decision or inference.
// The caller supplies the existing committed-source renderer and Facebook renderer.
export async function prepareSubstackFacebookShare({ledger,publicationId,loadArtifact,render,authorUrl,commentary,hashtags,publicationPolicy}={}){
 const hash=x=>createHash('sha256').update(x,'utf8').digest('hex');
 if(!Array.isArray(ledger?.entries)||!/^substack:[1-9][0-9]*$/.test(publicationId||'')||
    !/^https:\/\/www\.facebook\.com\/[A-Za-z0-9.]+$/.test(authorUrl||'')||
    typeof loadArtifact!=='function'||typeof render!=='function')throw Error('facebook_share_input_invalid');
 const matches=ledger.entries.filter(e=>e.id===publicationId);
 const e=matches.length===1?matches[0]:null;
 if(e?.platform!=='substack'||e.status!=='published'||e.visibility!=='public'||
    e.evidence?.remote_verification!=='confirmed'||typeof e.published_html!=='string'||
    hash(e.published_html)!==e.evidence.body_html_sha256||
    !/^https:\/\/[a-z0-9-]+\.substack\.com\/p\/[a-zA-Z0-9_-]+$/.test(e.url||'')||
    !e.source?.repository||!e.source?.path||!e.source?.commit||!e.source?.source_sha256)
   throw Error('facebook_share_verified_source_required');
 const existing=ledger.entries.filter(x=>x.platform==='facebook'&&x.status==='published'&&x.product?.linked_publication_id===publicationId&&
    typeof x.url==='string'&&x.url.startsWith(authorUrl+'/posts/'));
 if(existing.length)return {status:'already_recorded',publicationId,appearances:existing.map(x=>({id:x.id,url:x.url})),submitted:false};
 const artifact=await loadArtifact(e.source);
 if(artifact?.schema!=='ubikia.substack-draft/v1'||artifact.publication!=='not_submitted'||
    artifact.source?.repository!==e.source.repository||artifact.source?.path!==e.source.path||
    artifact.source?.revision!==e.source.commit||artifact.source?.sha256!==e.source.source_sha256||
    typeof artifact.html!=='string'||hash(artifact.html)!==artifact.html_sha256||
    !Array.isArray(artifact.tags))throw Error('facebook_share_artifact_mismatch');
 // Personal editorial markers take precedence over equivalent thematic tags.
 const personal=publicationPolicy?.socialHashtags??[];
 if(!Array.isArray(personal)||personal.some(t=>typeof t!=='string'||!/^#[\p{L}\p{M}\p{N}_]+$/u.test(t)))
  throw Error('facebook_share_personal_hashtags_invalid');
 const tags=new Map();
 for(const t of [...personal,...(hashtags??artifact.tags)]){
  const tag=String(t).trim().replace(/\s+/g,'').replace(/^#?/,'#');
  if(tag.length>1&&!tags.has(tag.toLowerCase()))tags.set(tag.toLowerCase(),tag);
 }
 const share=buildFacebookPublicationShare({publicationUrl:e.url,title:e.title,
    subtitle:e.subtitle||'',commentary:commentary??e.title,hashtags:[...tags.values()]});
 const rendered=await render(share.body,'facebook.plain');
 if(rendered?.schema!=='ubikia.facebook-plain/v1'||rendered.profile!=='facebook.plain'||
    rendered.publication!=='not_submitted'||rendered.source_sha256!==hash(share.body)||
    typeof rendered.text!=='string'||!rendered.text.trim()||rendered.text_sha256!==hash(rendered.text))
   throw Error('facebook_share_render_mismatch');
 const renderedArtifact={...rendered,size:{utf16_units:rendered.text.length,code_points:[...rendered.text].length}};
 const observationPlan={author_url:authorUrl,prepared_text:rendered.text,
   source:{repository:e.source.repository,path:e.source.path,commit:e.source.commit,source_sha256:e.source.source_sha256},
   preview_url:e.url,preview_title:e.title,linked_publication_id:publicationId};
 return {status:'prepared',share,renderedArtifact,observationPlan,submitted:false};
}

export async function openFacebookPublicationComposer({gateway='ws://127.0.0.1:8776/assistant',browserId='thinkpad-chrome',active=false}={}){
 const s=await createGatewaySession(gateway,{timeoutMs:10000});
 try{return await s.call('tabs.create',{browser_instance_id:browserId,url:DEFAULT_FACEBOOK_CREATE,active});}
 finally{s.close()}
}

// A correct URL is not sufficient: the asynchronous editor must exist and
// have an unambiguous semantic identity. Poll only observations, never writes.
export async function waitForFacebookPublicationComposer({gateway='ws://127.0.0.1:8776/assistant',browserId='thinkpad-chrome',tabId,timeoutMs=10000,session}={}){
 const deadline=Date.now()+timeoutMs;
 const s=session??await createGatewaySession(gateway,{timeoutMs:Math.min(timeoutMs,10000)});
 const code=compileUidStructure(DEFAULT_FACEBOOK_CREATE);
 let reason='editor_not_observed';
 try{
  while(Date.now()<deadline){
   try{
    const r=await s.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:DEFAULT_FACEBOOK_CREATE,code});
    const raw=r?.value;
    if(r?.tab?.id!==tabId||r?.tab?.url!==DEFAULT_FACEBOOK_CREATE||raw?.ok===false||
       !Array.isArray(raw?.fields)||!Array.isArray(raw?.element_uids)||raw.fields.length!==raw.element_uids.length)
     reason='document_not_confirmed';
    else{
     const indices=raw.fields.flatMap((f,i)=>f.semantic_role==='facebook.post-composer'?[i]:[]);
     if(indices.length===1){
      const f=raw.fields[indices[0]],target=projectElementTarget(raw,indices[0],browserId,tabId);
      if(target&&f.contenteditable===true&&!f.disabled&&!f.readonly)
       return {...r,value:DEFAULT_FACEBOOK_CREATE,element_target:target};
      reason='editor_not_ready';
     }else reason=indices.length?'editor_ambiguous':'editor_not_observed';
    }
   }catch(e){reason=e.message;}
   if(Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,Math.min(250,deadline-Date.now())));
  }
  throw Error('facebook_share_composer_timeout: '+reason);
 }finally{if(!session)s.close();}
}

import {siteEditorProjection,projectSiteEditorRole} from './browser-site-adapters.js';
import {validFormText,textEditProfile} from './browser-text-edit-contract.js';
import {validElementTarget} from './browser-element-target.js';
import {isLexicalCandidate,replaceLexicalText,lexicalStateText} from '../../browser-stdlib/lexical-editor.js';
/** Trusted client-side recipe compiled into one existing page.evaluate call.
 * No caller-provided JavaScript; non-secret ordinary text inputs only.
 * The input text is embedded in the CDP RPC: NEVER use this for secrets.
 */
export function compileNonSecretFormFill({fieldIndex,text,expectedUrl,iframeIndex,expectedFrameOrigin,fieldKind="plain",elementTarget,allowLoopbackFixture=false,originOnly=false,semanticRole,lexicalOnly=false,onlyIfEmpty=false}={}){
 const uidMode=elementTarget!==undefined;
 const fixtureUrl=allowLoopbackFixture&&typeof expectedUrl==='string'&&/^http:\/\/127\.0\.0\.1:\d+\//.test(expectedUrl);
 if((uidMode?(fieldIndex!==undefined||!validElementTarget(elementTarget,{allowFrame:true})):(!Number.isInteger(fieldIndex)||fieldIndex<0||fieldIndex>79))||
   !validFormText(text)||
   typeof expectedUrl!=='string'||(!expectedUrl.startsWith('https://')&&!fixtureUrl)||expectedUrl.length>4096)throw Error('form_script_invalid_input');
 if(!['plain','contenteditable'].includes(fieldKind))throw Error('form_script_field_kind_invalid');
 // Draft preparation is deliberately narrower than replacement: an exact
 // top-document UID and ordinary editable field, without alternate editor
 // engines, frame fallbacks or caller-supplied code.
 if(typeof onlyIfEmpty!=='boolean'||(onlyIfEmpty&&(!uidMode||!validElementTarget(elementTarget)||
    iframeIndex!==undefined||expectedFrameOrigin!==undefined||originOnly||
    semanticRole!==undefined||lexicalOnly)))throw Error('draft_preparation_target_invalid');
 const scoped=iframeIndex!==undefined||expectedFrameOrigin!==undefined;
 if(scoped && (!Number.isInteger(iframeIndex)||iframeIndex<0||iframeIndex>19||
    typeof expectedFrameOrigin!=='string'||!expectedFrameOrigin.startsWith('https://')||
    new URL(expectedFrameOrigin).origin!==expectedFrameOrigin))throw Error('form_script_frame_invalid');
 if(originOnly&&(!uidMode||elementTarget.frame_id==='top'||new URL(expectedUrl).origin!==expectedUrl))
  throw Error('form_script_origin_scope_invalid');
 if(uidMode&&scoped)throw Error('form_script_uid_frame_unsupported');
 const site=semanticRole===undefined?null:siteEditorProjection(expectedUrl);
 if(semanticRole!==undefined&&(!uidMode||!site||!projectSiteEditorRole(expectedUrl,semanticRole).semantic_role))
  throw Error('form_script_semantic_role_invalid');
 const roleCheck=site?`if(siteEditorRole(el)!==${JSON.stringify(semanticRole)})
 return {ok:false,reason:'element_role_changed'};`:'';
 const siteParagraphs=Boolean(site?.writeParagraphs)&&fieldKind==='contenteditable';
 const lexicalPolicy=fieldKind==='contenteditable'?site?.lexicalPolicy:null;
 if(lexicalOnly&&!lexicalPolicy)throw Error('lexical_probe_requires_semantic_role');
 const encoded=JSON.stringify(text);
 const urlLiteral=JSON.stringify(expectedUrl);
 const documentLocation=originOnly?"location.origin":"location.href";
 return `(() => {
 if(${documentLocation}!==${urlLiteral})return {ok:false,reason:'document_url_changed'};
 let targetDocument=document;
 ${scoped?`const frame=document.querySelectorAll('iframe')[${iframeIndex}];
 if(!frame||!frame.isConnected)return {ok:false,reason:'iframe_missing'};
 let srcOrigin='';try{srcOrigin=new URL(frame.getAttribute('src')||'',location.href).origin}catch{}
 if(srcOrigin!==${JSON.stringify(expectedFrameOrigin)})return {ok:false,reason:'iframe_origin_mismatch'};
 try{targetDocument=frame.contentDocument}catch{return {ok:false,reason:'cross_origin_frame_requires_isolated_world'};}
 if(!targetDocument||targetDocument.location.origin!==${JSON.stringify(expectedFrameOrigin)})
   return {ok:false,reason:'cross_origin_frame_requires_isolated_world'};` : ''}
 ${uidMode?`const registry=window.__cogentiaNavigationAssistant?.elementIdentity;
 if(registry?.epoch!==${JSON.stringify(elementTarget.document_epoch)})return {ok:false,reason:'document_epoch_changed'};
 const el=registry.resolveElementUid(${JSON.stringify(elementTarget.uid)});
 if(!el)return {ok:false,reason:'element_uid_stale'};`:`const el=targetDocument.querySelectorAll('input,textarea,select,button,[contenteditable="true"]')[${fieldIndex}];`}
 if(!el||!el.isConnected||el.disabled||el.readOnly||el.getAttribute?.('aria-disabled')==='true'||el.getAttribute?.('aria-readonly')==='true')
   return {ok:false,reason:'field_unavailable'};
 const kind=${JSON.stringify(fieldKind)};
 if(kind==='contenteditable' && (!el.isContentEditable || el.getAttribute('contenteditable')!=='true' || ['INPUT','TEXTAREA'].includes(el.tagName)))
   return {ok:false,reason:'rich_text_field_unavailable'};
 if(kind==='plain' && !['INPUT','TEXTAREA'].includes(el.tagName))
   return {ok:false,reason:'field_unavailable'};
 const type=String(el.type||'text').toLowerCase();
 if(kind==='plain' && el.tagName==='INPUT' && !${JSON.stringify(textEditProfile("dom-replace").inputTypes)}.includes(type))
   return {ok:false,reason:'field_type_forbidden'};
 if(/username|password|one-time-code|cc-number|cc-csc/i.test(String(el.autocomplete||el.getAttribute?.('autocomplete')||'')))
   return {ok:false,reason:'sensitive_autocomplete'};
 ${site?`const siteEditorRole=${site.matcher};`:''}
 ${roleCheck}
 const value=${encoded};
 ${onlyIfEmpty?`const emptyDraft=()=>kind==='plain'?el.value==='':
   el.textContent===''&&['','<br>','<p></p>','<p><br></p>','<div></div>','<div><br></div>'].includes(el.innerHTML);
 if(!emptyDraft())return {ok:false,reason:'existing_draft_preserved',submitted:false};`:''}
 const useLexical=${lexicalPolicy?'('+isLexicalCandidate.toString()+')(el)':'false'};
 ${lexicalPolicy?`if(!useLexical&&${Boolean(lexicalPolicy.required||lexicalOnly)})
  return {ok:false,reason:${JSON.stringify(lexicalPolicy.required?'lexical_editor_unavailable':'lexical_engine_absent')},submitted:false};`:''}
 if(${documentLocation}!==${urlLiteral})return {ok:false,reason:'document_url_changed'};
 el.focus({preventScroll:true});
 if(targetDocument.activeElement!==el)return {ok:false,reason:'focus_denied'};
 ${onlyIfEmpty?`if(!emptyDraft())return {ok:false,reason:'existing_draft_preserved',submitted:false};`:''}
 if(!useLexical&&kind==='contenteditable'){
   const selection=targetDocument.getSelection();
   if(!selection)return {ok:false,reason:'selection_unavailable'};
   const range=targetDocument.createRange();
   range.selectNodeContents(el);
   selection.removeAllRanges();
   selection.addRange(range);
 }else if(!useLexical){
   try{el.setSelectionRange(0,el.value.length);}catch{return {ok:false,reason:'selection_denied'};}
 }
 if(${documentLocation}!==${urlLiteral}||!el.isConnected||targetDocument.activeElement!==el)
   return {ok:false,reason:'document_or_focus_changed'};
 ${uidMode?`if(window.__cogentiaNavigationAssistant?.elementIdentity!==registry||
 registry.resolveElementUid(${JSON.stringify(elementTarget.uid)})!==el)
 return {ok:false,reason:'element_uid_stale'};`:''}
 ${roleCheck}
 ${onlyIfEmpty?`if(!emptyDraft())return {ok:false,reason:'existing_draft_preserved',submitted:false};
 if(el.disabled||el.readOnly||el.getAttribute?.('aria-disabled')==='true'||el.getAttribute?.('aria-readonly')==='true')
  return {ok:false,reason:'field_unavailable',submitted:false};`:''}
 let inserted,lexicalDispatched=false;
 ${lexicalPolicy?`
 if(useLexical){
  const guard=()=>${documentLocation}===${urlLiteral}&&el.isConnected&&targetDocument.activeElement===el&&
   ${uidMode?`window.__cogentiaNavigationAssistant?.elementIdentity===registry&&
   registry.resolveElementUid(${JSON.stringify(elementTarget.uid)})===el&&`:''}siteEditorRole(el)===${JSON.stringify(semanticRole)};
  const stateResult=(${replaceLexicalText.toString()})(value,el,guard,${JSON.stringify(lexicalPolicy)},(${lexicalStateText.toString()}));
  inserted=stateResult.ok===true;
  lexicalDispatched=stateResult.dispatched===true;
 }else
 `:''}{
 ${siteParagraphs?`
 // A controlled editor can ignore a Range during insertText. Require the
 // old draft to be absent before attempting the new draft.
 const guard=()=>${documentLocation}===${urlLiteral}&&el.isConnected&&targetDocument.activeElement===el&&
  ${uidMode?`window.__cogentiaNavigationAssistant?.elementIdentity===registry&&
  registry.resolveElementUid(${JSON.stringify(elementTarget.uid)})===el&&`:''}siteEditorRole(el)===${JSON.stringify(semanticRole)};
 if(String(el.innerText||el.textContent||'').trim()){
  if(!guard()||targetDocument.execCommand('delete',false,null)!==true||
    !guard()||String(el.innerText||el.textContent||'').trim())
   return {ok:false,reason:'editor_clear_unconfirmed',submitted:false};
 }
 inserted=${site.writeParagraphs}(value,targetDocument,guard).ok;
 `:`
 if(kind==='contenteditable'){
  // Rich editors have no native input value setter; preserve native editing
  // events and the editor's undo/selection semantics.
  inserted=targetDocument.execCommand('insertText',false,value);
 }else{
  // Use the native setter from the field's own document realm for controlled
  // INPUT/TEXTAREA fields, then notify their application.
  const view=targetDocument.defaultView;
  const proto=el.tagName==='TEXTAREA'?view?.HTMLTextAreaElement?.prototype:view?.HTMLInputElement?.prototype;
  const setter=proto&&Object.getOwnPropertyDescriptor(proto,'value')?.set;
  if(typeof setter!=='function'||typeof view?.Event!=='function')return {ok:false,reason:'native_value_setter_unavailable'};
  setter.call(el,'');
  setter.call(el,value);
  el.dispatchEvent(new view.Event('input',{bubbles:true}));
  el.dispatchEvent(new view.Event('change',{bubbles:true}));
  inserted=true;
 }`}
 }
 if(${documentLocation}!==${urlLiteral}||!el.isConnected)
   return {ok:false,reason:'document_or_element_changed_after_edit'};
 ${uidMode?`if(window.__cogentiaNavigationAssistant?.elementIdentity!==registry||
 registry.resolveElementUid(${JSON.stringify(elementTarget.uid)})!==el)
 return {ok:false,reason:'element_changed_after_edit'};`:''}
 ${roleCheck.replace('element_role_changed','element_role_changed_after_edit')}
 const actual=kind==='contenteditable'
   ? String(el.innerText||el.textContent||'').replace(/\\r\\n/g,'\\n')
   : el.value;
 const matches=useLexical?(actual===value || actual===value+'\\n'):${siteParagraphs&&site.id==='facebook'?"actual.replace(/\\r\\n/g,'\\n').replace(/\\n{2,}/g,'\\n\\n').replace(/\\n+$/,'')===value.replace(/\\r\\n/g,'\\n').replace(/\\n{2,}/g,'\\n\\n').replace(/\\n+$/,'')":"actual===value || (kind==='contenteditable'&&actual===value+'\\n')"};
 return {ok:inserted===true&&matches,
   ...(useLexical&&lexicalDispatched&&!(inserted===true&&matches)?{reason:'lexical_readback_pending'}:{}),
   insertedLength:inserted===true&&matches?value.length:0,
   ${scoped?`iframeIndex:${iframeIndex},`:''}
   ${uidMode?`document_epoch:registry.epoch,uid:${JSON.stringify(elementTarget.uid)},`:''}submitted:false};
})()`;
}

// A composable Core recipe, not an authority grant or a provider adapter.
// The caller uses the existing admitted UID form transport.
export function compileNonSecretDraftPreparation({elementTarget,expectedUrl,text,fieldKind='plain',allowLoopbackFixture=false}={}){
 return compileNonSecretFormFill({elementTarget,expectedUrl,text,fieldKind,allowLoopbackFixture,onlyIfEmpty:true});
}

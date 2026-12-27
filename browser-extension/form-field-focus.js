// Shared Core/extension transport contract, independent of destination limits.
export const DOCUMENT_TEXT_UNITS=131072;
export function validFormText(text){
 return typeof text==='string'&&text.length>0&&text.length<=DOCUMENT_TEXT_UNITS;
}

/** Generic, bounded field focus. No arbitrary script, submit or field-value read. */
export function safeFormFocusCode(fieldIndex){
 if(!Number.isInteger(fieldIndex)||fieldIndex<0||fieldIndex>79)throw Error('invalid_field_index');
 return `(() => {
 const el=document.querySelectorAll('input,textarea,select,button,[contenteditable="true"]')[${fieldIndex}];
 if(!el||!el.isConnected)return {ok:false,reason:'field_missing'};
 const tag=el.tagName.toLowerCase(),type=String(el.type||'').toLowerCase();
 if(el.disabled||el.readOnly||(!['input','textarea'].includes(tag)&&!el.isContentEditable)||
    ['password','hidden','file','submit','button','checkbox','radio'].includes(type)||
    /password|one-time-code|cc-number|cc-csc/.test(String(el.autocomplete||'')))
    return {ok:false,reason:'not_plain_text_field'};
 if(tag==='input'&&!['text','email','search','tel','url','number'].includes(type))return {ok:false,reason:'not_plain_text_field'};
 el.focus({preventScroll:true});
 return {ok:document.activeElement===el,kind:tag,type:type||null};
})()`;
}

/** Generic bounded focus by an identity-aware top-document target. */
export function safeFormFocusUidCode(elementTarget){
 if(!elementTarget||elementTarget.frame_id!=='top'||typeof elementTarget.document_epoch!=='string'||typeof elementTarget.uid!=='string')throw Error('invalid_element_target');
 return `(() => {
 const registry=window.__cogentiaNavigationAssistant?.elementIdentity;
 if(!registry||registry.epoch!==${JSON.stringify(elementTarget.document_epoch)})return {ok:false,reason:'document_epoch_changed'};
 const el=registry.resolveElementUid(${JSON.stringify(elementTarget.uid)});
 if(!el||!el.isConnected)return {ok:false,reason:'element_uid_stale'};
 const tag=el.tagName.toLowerCase(),type=String(el.type||'').toLowerCase();
 if(el.disabled||el.readOnly||(!['input','textarea'].includes(tag)&&!el.isContentEditable)||
    ['password','hidden','file','submit','button','checkbox','radio'].includes(type)||
    /password|one-time-code|cc-number|cc-csc/.test(String(el.autocomplete||'')))
    return {ok:false,reason:'not_plain_text_field'};
 if(tag==='input'&&!['text','email','search','tel','url','number'].includes(type))return {ok:false,reason:'not_plain_text_field'};
 el.focus({preventScroll:true});
 if(document.activeElement!==el||registry.resolveElementUid(${JSON.stringify(elementTarget.uid)})!==el)return {ok:false,reason:'focus_denied'};
 return {ok:true,kind:tag,type:type||null,document_epoch:registry.epoch,uid:${JSON.stringify(elementTarget.uid)}};
})()`;
}

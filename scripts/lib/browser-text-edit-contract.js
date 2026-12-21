/** Non-secret text editing: semantic operation distinct from transport.
 * These are the currently supported input-type subsets, not claims that
 * any browser can edit every such element. The executor rechecks the DOM.
 * 2026-11-27, #291 / #349.
 */
const insert=Object.freeze(['text','email','search','tel','url','number']);
const replace=Object.freeze(['text','search','tel','url']);
export const TEXT_EDIT_PROFILES=Object.freeze({
 'legacy-cdp-insert':Object.freeze({operation:'insert-at-selection',inputTypes:insert}),
 'dom-replace':Object.freeze({operation:'replace-all',inputTypes:replace}),
 'bidi-native-insert':Object.freeze({operation:'insert-at-selection',inputTypes:replace}),
});
export function textEditProfile(name){
 if(!Object.hasOwn(TEXT_EDIT_PROFILES,name))throw Error('unknown_text_edit_profile');
 return TEXT_EDIT_PROFILES[name];
}
export function supportsTextInput(profile,type){
 return textEditProfile(profile).inputTypes.includes(type);
}

// Transport envelope, not a platform limit. A UID-bound rich editor can
// carry a whole long-form document (including supplementary-plane Unicode).
// The legacy ordinal path still uses the installed extension's 2048-unit RPC.
export const LEGACY_FORM_TEXT_UNITS=2048;
export const DOCUMENT_TEXT_UNITS=131072;
export function formTextLimit({identified=false,rich=false}={}){
 return identified&&rich?DOCUMENT_TEXT_UNITS:LEGACY_FORM_TEXT_UNITS;
}
export function validFormText(text,context){
 return typeof text==='string'&&text.length>0&&text.length<=formTextLimit(context);
}

// The trusted compiler embeds text as a JSON string; JSON may expand a UTF-16
// unit into six characters. Keep the existing script overhead allowance.
export const COMPILED_FORM_SCRIPT_UNITS=DOCUMENT_TEXT_UNITS*6+16000;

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

// One contract for all form transports, shared with the extension.
import {DOCUMENT_TEXT_UNITS} from '../../browser-extension/form-field-focus.js';
export {DOCUMENT_TEXT_UNITS,validFormText} from '../../browser-extension/form-field-focus.js';

// The trusted compiler embeds text as a JSON string; JSON may expand a UTF-16
// unit into six characters. Keep the existing script overhead allowance.
export const COMPILED_FORM_SCRIPT_UNITS=DOCUMENT_TEXT_UNITS*6+16000;

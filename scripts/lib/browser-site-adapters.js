/** Site libraries provide observed semantic roles, not additional authority.
 * Select reviewed local code by a parsed HTTPS host, never a page-supplied
 * filename, script or URL. A new site extends this data table.
 */
import {readFileSync} from 'node:fs';
import {editorRole as facebookEditorRole,editorContext as facebookEditorContext,writeCommentParagraphs as facebookWriteParagraphs} from '../../browser-stdlib/adapters/facebook-editor.js';

import {readOwnFacebookComment} from '../../browser-stdlib/adapters/facebook-comment.js';

import {editorRole as instagramEditorRole,editorContext as instagramEditorContext} from '../../browser-stdlib/adapters/instagram-editor.js';
import {editorRole as substackEditorRole,editorContext as substackEditorContext} from '../../browser-stdlib/adapters/substack-editor.js';

import {isLexicalCandidate,replaceLexicalText,lexicalStateText} from '../../browser-stdlib/lexical-editor.js';
import {controlRoles as youtubeControlRoles,controlRole as youtubeControlRole} from '../../browser-stdlib/adapters/youtube-studio.js';
import {DOCUMENT_TEXT_UNITS} from './browser-text-edit-contract.js';

const sites=Object.freeze([
 Object.freeze({id:'facebook',domain:'facebook.com',
  nativeRichEdit:true,roles:Object.freeze(['facebook.comment-composer','facebook.post-composer']),editorRole:facebookEditorRole,editorContext:facebookEditorContext,writeParagraphs:facebookWriteParagraphs,ownCommentReader:readOwnFacebookComment,lexicalPolicy:Object.freeze({required:false,maxUnits:DOCUMENT_TEXT_UNITS,hashtags:true,autoLinks:true})}),
 Object.freeze({id:'instagram',domain:'instagram.com',nativeRichEdit:false,roles:Object.freeze(['instagram.caption-composer']),editorRole:instagramEditorRole,editorContext:instagramEditorContext,lexicalPolicy:Object.freeze({required:true,maxUnits:2200,hashtags:true})}),
 Object.freeze({id:'substack',domain:'substack.com',nativeRichEdit:true,roles:Object.freeze(['substack.article.title','substack.article.subtitle','substack.article.body']),editorRole:substackEditorRole,editorContext:substackEditorContext,lexicalPolicy:Object.freeze({required:false,maxUnits:DOCUMENT_TEXT_UNITS})}),
]);
function siteFor(url){
 try{
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||parsed.username||parsed.password)return null;
  return sites.find(site=>parsed.hostname===site.domain||parsed.hostname.endsWith('.'+site.domain))??null;
 }catch{return null}
}
export function siteEditorProjection(url){
 const site=siteFor(url);
 return site?{id:site.id,matcher:'('+site.editorRole.toString()+')',context:'('+site.editorContext.toString()+')',writeParagraphs:site.writeParagraphs?'('+site.writeParagraphs.toString()+')':null,lexicalPolicy:site.lexicalPolicy??null}:null;
}
// Select a reviewed, self-contained read adapter; no page-supplied code.
export function siteOwnCommentReader(url){
 return siteFor(url)?.ownCommentReader??null;
}
export function usesNativeRichEdit(url,role){
 const site=siteFor(url);return site?.nativeRichEdit===true&&site.roles.includes(role);
}
export function projectSiteEditorRole(url,role){
 return siteFor(url)?.roles.includes(role)?{semantic_role:role}:{};
}


// Legacy TUI uses the same matcher, packaged with the existing site library.
// A short observation or edit needs only the matcher, not the whole adapter.
export function facebookAdapterSource(){
 const source=readFileSync(new URL('../../browser-stdlib/adapters/facebook.js',import.meta.url),'utf8');
 return '(() => {const editorRole='+facebookEditorRole.toString()+';const writeCommentParagraphs='+facebookWriteParagraphs.toString()+';const isLexicalCandidate='+isLexicalCandidate.toString()+';const lexicalStateText='+lexicalStateText.toString()+';const replaceLexicalText='+replaceLexicalText.toString()+';const lexicalPolicy='+JSON.stringify(sites[0].lexicalPolicy)+';\n'+source+'\n})()';
}


// Only allow the small, typed relationship; never project nearby text.
export function projectEditorContext(url,context,epoch){
 if(!siteFor(url)||!context||typeof context!=='object'||!(/^[a-f0-9]{32}$/.test(epoch||'')))return {};
 const valid=uid=>typeof uid==='string'&&/^[a-f0-9]{32}:[1-9][0-9]{0,15}$/.test(uid)&&uid.startsWith(epoch+':');
 if(!valid(context.scope_uid)||!valid(context.cancel_uid)||context.scope_uid===context.cancel_uid||
   !Number.isInteger(context.ancestor_distance)||context.ancestor_distance<1||context.ancestor_distance>12||
   typeof context.actionable!=='boolean')return {};
 return {edit_context:{scope_uid:context.scope_uid,cancel_uid:context.cancel_uid,
  ancestor_distance:context.ancestor_distance,actionable:context.actionable}};
}

// Control adapters are distinct from editor adapters: a recognized button is not a form field.
const controlSites=Object.freeze([
 Object.freeze({host:'studio.youtube.com',roles:youtubeControlRoles,match:youtubeControlRole}),
]);
function controlSiteFor(url){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port
   ?controlSites.find(s=>s.host===u.hostname):null}catch{return null}
}
export function siteControlProjection(url){
 const site=controlSiteFor(url);
 return site?{matcher:'('+site.match.toString()+')',roles:site.roles}:null;
}
export function projectSiteControlRole(url,role){
 return controlSiteFor(url)?.roles.includes(role)?role:null;
}

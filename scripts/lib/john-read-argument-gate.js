import {validLoadedPosts} from './browser-loaded-posts.js';
import {validateVisualRead} from './browser-visual-read.js';
/** Pre-admission bounded selector gate for the convenience John read call.
 * Never upgrades scopes or forwards arbitrary values into the browser.
 */
function exactHttpsOrigin(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.origin===value&&!u.username&&!u.password;}
 catch{return false;}
}
const ACTIONS=new Set(['status','tabs','structure','frames','context','frame_tree','frame_structure']);
export function normalizeJohnReadArguments(capability,args){
 if(!['browser.hosted.inspect','browser.navigation.instances'].includes(capability))throw Error('john_read_arguments_capability_denied');
 if(args==null)args={};
 if(!args || typeof args!=='object' || Array.isArray(args))throw Error('john_read_arguments_invalid');
 if(capability==='browser.navigation.instances'){
  if(Object.keys(args).length)throw Error('john_read_arguments_invalid');
  return {};
 }
 if(args.action==='loaded_posts'){
  if(Object.keys(args).some(k=>!['action','tab_id','expected_url','browser_instance_id','max_chars'].includes(k))||
   (args.tab_id!==undefined&&(!Number.isSafeInteger(args.tab_id)||args.tab_id<1))||!validLoadedPosts(args)||
   args.browser_instance_id.length>200||args.expected_url.length>4096||
   (args.max_chars!==undefined&&(!Number.isSafeInteger(args.max_chars)||args.max_chars<1||args.max_chars>12000)))
   throw Error('john_read_arguments_invalid');
  return {...args};
 }
 if(args.action==='image'){if(!validateVisualRead(args))throw Error('john_visual_read_arguments_invalid');return {...args};}
 if(Object.keys(args).some(k=>!['action','tab_id','max_chars','include_url','include_links','expected_url','frame_id','expected_frame_origin','include_element_identity','browser_instance_id'].includes(k)) || !ACTIONS.has(args.action))
  throw Error('john_read_arguments_invalid');
 if(['structure','frames','context','frame_tree','frame_structure'].includes(args.action)){
  if(!Number.isSafeInteger(args.tab_id)||args.tab_id<1)throw Error('john_read_arguments_tab_required');
 }else if(args.tab_id!==undefined)throw Error('john_read_arguments_invalid');
 if(args.browser_instance_id!==undefined&&(args.action==='status'||typeof args.browser_instance_id!=='string'||!args.browser_instance_id||args.browser_instance_id.length>200))
  throw Error('john_read_arguments_invalid');
 if(args.include_element_identity!==undefined&&(!['structure','frame_structure'].includes(args.action)||typeof args.include_element_identity!=='boolean'))
  throw Error('john_read_arguments_invalid');
 if(args.action==='structure'&&args.include_element_identity===true){
  if(typeof args.expected_url!=='string'||!args.expected_url.startsWith('https://')||args.frame_id!==undefined||args.expected_frame_origin!==undefined)
   throw Error('john_read_arguments_invalid');
 }else if(['frame_tree','frame_structure'].includes(args.action)){
  if(typeof args.expected_url!=='string'||!args.expected_url.startsWith('https://'))throw Error('john_read_arguments_invalid');
  if(args.action==='frame_structure' && (!/^[A-Za-z0-9_-]{1,160}$/.test(args.frame_id||'')||
    !exactHttpsOrigin(args.expected_frame_origin)))throw Error('john_read_arguments_invalid');
 }else{
  const misplaced=['expected_url','frame_id','expected_frame_origin'].find(key=>args[key]!==undefined);
  if(misplaced)throw Error(`john_read_arguments_invalid: ${misplaced} is not accepted for action=${args.action}${args.action==='structure'?' without include_element_identity=true':''}`);
 }
 if(args.max_chars!==undefined && (args.action!=='context'||!Number.isSafeInteger(args.max_chars)||args.max_chars<1||args.max_chars>12000))throw Error('john_read_arguments_invalid');
 if(args.include_url!==undefined && typeof args.include_url!=='boolean')throw Error('john_read_arguments_invalid');
 if(args.include_links!==undefined&&(args.action!=='context'||typeof args.include_links!=='boolean'||(args.include_links&&!args.include_url)))throw Error('john_read_arguments_invalid: include_links requires context and include_url=true');
 // Sensitive paths are never included in the read selector; caller may ask
 // for URLs through existing explicit authorization and read exposure.
 return {...args};
}

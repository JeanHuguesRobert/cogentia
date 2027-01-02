// Generic native title projection only. Inspired by the Judgment title observer in
// browser-chatgpt-turn.js; own only the prefix we actually add.
export function projectDocumentTitlePrefix(expectedUrl,prefix,needed,protectedPrefix){
 if(location.href!==expectedUrl||!document.head)return {applied:false};
 // Preserve continuity with the first dynamic title projection during migration.
 const key='__cogentiaBindingTitle';
 const protectedTitle=()=>!!protectedPrefix&&document.title.startsWith(protectedPrefix);
 const old=window[key];
 if(old){old.observer.disconnect();old.restore();delete window[key];}
 if(protectedTitle())return {applied:true,marked:document.title.startsWith(prefix)};
 const route=location.origin+location.pathname;
 let owned=null,base=null;
 function restore(){
  if(owned!==null&&document.title===owned)document.title=base;
  owned=null;base=null;
 }
 function label(){
  if(location.origin+location.pathname!==route||protectedTitle()){
   observer.disconnect();restore();if(window[key]?.observer===observer)delete window[key];return;
  }
  if(!needed&&document.documentElement?.getAttribute('data-cogentia-title-attention')!=='true'){restore();return;}
  const current=document.title;
  if(current===owned)return;
  // A pre-existing exclamation is the author's, not ours.
  owned=null;base=null;
  if(current.startsWith(prefix))return;
  base=current;owned=prefix+current;document.title=owned;
 }
 const observer=new MutationObserver(label);
 window[key]={observer,restore};
 observer.observe(document.head,{childList:true,characterData:true,subtree:true});
 if(document.documentElement)observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-cogentia-title-attention']});
 label();
 return {applied:true,marked:document.title.startsWith(prefix)};
}

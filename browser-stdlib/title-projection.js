// Generic dynamically loaded DOM projection. The legacy native bridge uses
// the same ownership slot; migration replaces its writer rather than adding one.
export function projectDocumentTitlePrefix(expectedUrl,prefix,needed,protectedPrefix,attentionAttribute){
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
  if(!needed&&(!attentionAttribute||document.documentElement?.getAttribute(attentionAttribute)!=='true')){restore();return;}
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
 if(attentionAttribute&&document.documentElement)observer.observe(document.documentElement,{attributes:true,attributeFilter:[attentionAttribute]});
 label();
 return {applied:true,marked:document.title.startsWith(prefix)};
}

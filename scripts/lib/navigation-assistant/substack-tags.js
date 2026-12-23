// Reusable, additive Substack tag selection over the stable navigation gateway.
// The caller supplies authority, exact tab and draft URL. No tag creation,
// removal, publication or delivery action is performed by this recipe.
const sorted = values => [...values].sort();
const same = (a,b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
export function substackTagPage(input, doc=document, loc=location) {
 const fail=reason=>({ok:false,reason,submitted:false});
 if(loc.href!==input.url)return fail('wrong_document');
 const labels=[...doc.querySelectorAll('label')].filter(n=>n.innerText.trim()==='Add tags');
 if(labels.length!==1)return fail('tag_label_ambiguous');
 let scope=labels[0], fields=[];
 for(let i=0;i<5&&scope;i++,scope=scope.parentElement){
  fields=[...scope.querySelectorAll('input[role="combobox"][aria-haspopup="listbox"]')];
  if(fields.length)break;
 }
 if(fields.length!==1||!fields[0].isConnected)return fail('tag_field_ambiguous');
 const field=fields[0];
 if(field.value!=='')return fail('tag_search_active');
 if(input.action==='open'){
  if(field.getAttribute('aria-expanded')!=='true'){field.focus();field.click()}
  return {ok:true,submitted:false};
 }
 if(field.getAttribute('aria-expanded')!=='true')return fail('tag_list_closed');
 const list=doc.getElementById(field.getAttribute('aria-controls'));
 if(!list||list.getAttribute('role')!=='listbox'||list.getAttribute('aria-multiselectable')!=='true')
  return fail('tag_list_unavailable');
 const nodes=[...list.querySelectorAll('[role="option"]')];
 const options=nodes.map(n=>({label:n.innerText.trim(),selected:n.getAttribute('aria-selected')==='true'}));
 if(!options.length||options.some(o=>!o.label)||new Set(options.map(o=>o.label)).size!==options.length)
  return fail('tag_options_ambiguous');
 const selected=options.filter(o=>o.selected).map(o=>o.label);
 if(input.action==='inspect')return {ok:true,options,selected,submitted:false};
 if(input.action!=='add')return fail('unknown_tag_action');
 if(JSON.stringify([...selected].sort())!==JSON.stringify([...input.expected].sort()))
  return fail('tag_selection_changed');
 const index=options.findIndex(o=>o.label===input.tag);
 if(index<0||options[index].selected||nodes[index].getAttribute('aria-selected')!=='false')
  return fail('tag_option_not_addable');
 nodes[index].click();
 return {ok:true,clicked:input.tag,submitted:false};
}

export async function selectSubstackTags(session,{browserId,tabId,url,tags,apply=false,
 wait=ms=>new Promise(r=>setTimeout(r,ms)),polls=20}={}){
 let u;try{u=new URL(url)}catch{}
 if(typeof browserId!=='string'||!browserId||!Number.isSafeInteger(tabId)||tabId<1||
    u?.protocol!=='https:'||u.port||u.username||u.password||u.search||u.hash||
    !/^[a-z0-9-]+\.substack\.com$/.test(u.hostname)||!/^\/publish\/post\/[1-9][0-9]*$/.test(u.pathname)||
    !Array.isArray(tags)||tags.length>20||tags.some(t=>typeof t!=='string'||!t.trim()||t!==t.trim()||t.length>120)||
    new Set(tags).size!==tags.length||!Number.isInteger(polls)||polls<1||polls>40)throw Error('substack_tags_target_invalid');
 return session.withTabLease(browserId,tabId,async peer=>{
  const call=async input=>{
   const r=await peer.call('page.evaluate',{browser_instance_id:browserId,tabId,expectedUrl:url,
    code:'('+substackTagPage.toString()+')('+JSON.stringify({url,...input})+')'});
   if(r?.tab?.id!==tabId||r.tab.url!==url||r.value?.submitted!==false)throw Error('substack_tag_target_unconfirmed');
   return r.value;
  };
  const requireOk=r=>{if(!r?.ok)throw Error('substack_tags:'+r?.reason);return r};
  let state=await call({action:'inspect'});
  // Inspection may open the picker, but never changes tag selection.
  if(!state.ok&&state.reason==='tag_list_closed'){
   requireOk(await call({action:'open'}));
   for(let i=0;i<polls;i++){await wait(150);state=await call({action:'inspect'});if(state.ok)break}
  }
  requireOk(state);
  const before=state.selected, missing=tags.filter(t=>!state.options.some(o=>o.label===t));
  if(!apply||missing.length)return {ok:missing.length===0,before,selected:before,missing,added:[],submitted:false};
  const added=[];
  for(const tag of tags){
   if(state.selected.includes(tag))continue;
   const expected=state.selected, next=[...expected,tag];
   requireOk(await call({action:'add',tag,expected}));
   let observed;
   for(let i=0;i<polls;i++){
    await wait(150);observed=await call({action:'inspect'});
    if(!observed.ok)continue;
    if(same(observed.selected,next))break;
    if(!same(observed.selected,expected))throw Error('substack_tags_unexpected_selection:'+JSON.stringify({tag,observed:observed.selected,added}));
   }
   if(!observed?.ok||!same(observed.selected,next))
    throw Error('substack_tags_effect_unconfirmed:'+JSON.stringify({tag,added,observed:observed?.selected??null}));
   state=observed;added.push(tag);
  }
  const final=requireOk(await call({action:'inspect'}));
  if(!same(final.selected,state.selected))throw Error('substack_tags_final_selection_changed');
  return {ok:true,before,selected:final.selected,missing:[],added,submitted:false};
 });
}

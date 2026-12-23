// Additive selection over an observed finite vocabulary. Site-independent;
// the adapter owns the target, authority, actual action and observation.
// An uncertain effect is observed, never blindly dispatched a second time.
const sorted = values => [...values].sort();
const same = (a,b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
export async function reconcileAdditiveSelection({
 read, open, add, requested, apply=false, wait=ms=>new Promise(r=>setTimeout(r,ms)),
 polls=20, intervalMs=150, prefix='selection', closedReason='list_closed'
}={}){
 if(typeof read!=='function'||typeof add!=='function'||!Array.isArray(requested)||
    requested.some(t=>typeof t!=='string'||!t.trim())||new Set(requested).size!==requested.length||
    !Number.isInteger(polls)||polls<1||polls>40||!Number.isFinite(intervalMs)||intervalMs<0)
  throw Error(prefix+'_arguments_invalid');
 const requireOk=r=>{
  if(!r?.ok)throw Error(prefix+':'+r?.reason);
  if(!Array.isArray(r.selected)||!Array.isArray(r.options)||
     r.options.some(o=>typeof o.label!=='string'||!o.label.trim()||typeof o.selected!=='boolean')||
     new Set(r.options.map(o=>o.label)).size!==r.options.length||
     !same(r.selected,r.options.filter(o=>o.selected).map(o=>o.label)))
   throw Error(prefix+'_observation_invalid');
  return r;
 };
 let state=await read();
 if(!state?.ok&&typeof open==='function'&&state?.reason===closedReason){
  const opened=await open();
  if(!opened?.ok)throw Error(prefix+':'+opened?.reason);
  for(let i=0;i<polls;i++){await wait(intervalMs);state=await read();if(state?.ok)break}
 }
 requireOk(state);
 const before=[...state.selected], missing=requested.filter(t=>!state.options.some(o=>o.label===t));
 if(!apply||missing.length)return {ok:missing.length===0,before,selected:before,missing,added:[]};
 const added=[];
 for(const tag of requested){
  if(state.selected.includes(tag))continue;
  const expected=[...state.selected], next=[...expected,tag];
  const dispatched=await add({tag,expected});
  if(!dispatched?.ok)throw Error(prefix+':'+dispatched?.reason);
  let observed;
  for(let i=0;i<polls;i++){
   await wait(intervalMs);observed=await read();
   if(!observed?.ok)continue;
   requireOk(observed);
   if(same(observed.selected,next))break;
   if(!same(observed.selected,expected))
    throw Error(prefix+'_unexpected_selection:'+JSON.stringify({tag,observed:observed.selected,added}));
  }
  if(!observed?.ok||!same(observed.selected,next))
   throw Error(prefix+'_effect_unconfirmed:'+JSON.stringify({tag,added,observed:observed?.selected??null}));
  state=observed;added.push(tag);
 }
 const final=requireOk(await read());
 if(!same(final.selected,state.selected))throw Error(prefix+'_final_selection_changed');
 return {ok:true,before,selected:final.selected,missing:[],added};
}

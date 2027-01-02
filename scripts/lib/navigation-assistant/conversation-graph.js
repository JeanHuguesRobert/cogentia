/** Private, reconstructible ER projection of existing Navigator observations. */
import {canonicalConversationUrl,tabMemoryRef,metacognitiveOpportunity,conversationWorkRefs} from './tab-memory.js';
import {workId} from '../work-graph.js';
const ref=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const txt=x=>typeof x==='string'?x:null;
// Existing documented hosted installation, not an inference from its name.
const hosted='fracta2-hosted';
const hostSource='https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/navigation-assistant.md';
export function projectConversationGraph(graph,inventories,memories,{observedAt=new Date().toISOString(),memoryAvailable=true}={}){
 const nodes=new Map(graph.entities.map(n=>[n.id,n])),edges=[...graph.relations],extra=new Set(),keys=new Set();
 const aliases=new Map(graph.entities.filter(n=>n.kind==='packet'&&n.materialization?.id).map(n=>[n.materialization.id,n.id]));
 const add=n=>{if(!nodes.has(n.id)){nodes.set(n.id,n);extra.add(n.id);}};
 const link=(subject,predicate,object,source,epistemic_status='observed',props={})=>{
  const key=JSON.stringify([subject,predicate,object]);if(keys.has(key))return;keys.add(key);
  edges.push({subject,predicate,object,source,epistemic_status,visibility:'restricted',public_visibility:'no',...props});
 };
 for(const b of inventories){
  if(b.status!=='connected')continue;
  for(const t of b.tabs){
   const url=canonicalConversationUrl(t.url),r=tabMemoryRef(b.browser_id,t);if(!url||!r)continue;
   const m=memories.get(r),v=m?.value||{},c='conversation:'+r,tab='tab:'+b.browser_id+':'+t.id,browser='browser:'+b.browser_id;
   const source='navigator:inventory:'+b.browser_id,memSource='navigator:memory:'+r+'@'+(m?.revision||0);
   add({id:c,kind:'conversation',provider:'chatgpt',url,label:String(t.title||'Conversation').slice(0,240),summary:txt(v.summary),next:txt(v.next),declared_state:txt(v.state),memory_revision:m?.revision??null,source,observation:'observed',observed_at:observedAt,visibility:'restricted',public_visibility:'no'});
   add({id:tab,kind:'tab',label:String(t.title||('Onglet '+t.id)).slice(0,240),tab_id:t.id,window_id:t.windowId,active:!!t.active,discarded:t.discarded??null,pinned:t.pinned??null,audible:t.audible??null,lastAccessed:t.lastAccessed??null,source,observation:'observed',observed_at:observedAt,visibility:'restricted',public_visibility:'no'});
   add({id:browser,kind:'browser',label:b.browser_id,extension_version:b.extension_version,source,observation:'observed',observed_at:observedAt,visibility:'restricted',public_visibility:'no'});
   link(c,'open_in',tab,source);link(tab,'belongs_to',browser,source);
   if(b.browser_id===hosted){const node='node:fracta2';add({id:node,kind:'node',label:'Fracta2',source:hostSource,visibility:'restricted',public_visibility:'no'});link(browser,'runs_on',node,hostSource,'declared');}
   for(const [rank,{ref:workRef,role}] of conversationWorkRefs(v).entries()){
    let packet=null;try{const id=workId(workRef);packet=nodes.get(aliases.get(id)||id);}catch{}
    if(packet?.kind==='packet'&&m?.revision>0)link(packet.id,'worked_on_in',c,memSource,'declared',{role,rank:rank+1,asserted_work_ref:workRef,memory_revision:m.revision});
   }
   const cursor=v.turn_cursor;
   if(cursor?.conversation_ref===r&&ref(cursor.turn_ref)&&cursor.state==='completed_observed'){
    const turn='turn:'+cursor.turn_ref,previous=cursor.previous_turn_ref;
    const cursorEvent=m.recent?.find(e=>e.patch?.turn_cursor?.conversation_ref===r&&e.patch.turn_cursor.turn_ref===cursor.turn_ref&&e.patch.turn_cursor.observed_at===cursor.observed_at);
    const turnSource=cursorEvent?'navigator:memory:'+r+'@'+cursorEvent.revision:memSource;
    const opportunity=metacognitiveOpportunity(v);
    const reviewed=v.turn_reviewed_ref===cursor.turn_ref;
    const reviewEvent=reviewed?m.recent?.find(e=>e.patch?.turn_reviewed_ref===cursor.turn_ref):null;
    const reviewState=reviewed?'acknowledged':opportunity?'candidate':'not_requested';
    const attrs={kind:'turn',state:'completed_observed',visibility:'restricted',public_visibility:'no'};
    add({id:turn,...attrs,label:'Dernière réponse observée',observed_at:cursor.observed_at,observation_kind:cursor.observation??null,review_state:reviewState,review_source:reviewed?(reviewEvent?'navigator:memory:'+r+'@'+reviewEvent.revision:memSource):null,source:turnSource});
    link(c,'has_part',turn,turnSource);
    // The cursor records successive observations, not transcript order. A
    // branch switch can revisit an earlier response. Keep only the frontier.
    if(ref(previous)&&previous!==cursor.turn_ref){
     const prev='turn:'+previous;
     const event=m.recent?.find(e=>e.patch?.turn_cursor?.conversation_ref===r&&e.patch.turn_cursor.turn_ref===previous&&e.patch.turn_cursor.state==='completed_observed');
     const prevSource=event?'navigator:memory:'+r+'@'+event.revision:turnSource;
     add({id:prev,...attrs,label:'Réponse précédemment observée',observed_at:event?.patch.turn_cursor.observed_at??null,observation_kind:'previous_observation',source:prevSource});
     link(c,'has_part',prev,prevSource);
     link(turn,'observed_after',prev,turnSource,'observed',{observed_at:cursor.observed_at});
    }
   }
  }
 }
 const coverage={available:true,inventory_complete:inventories.length>0&&inventories.every(b=>b.status==='connected'),memory_available:memoryAvailable,observed_at:observedAt,entities:extra.size,relations:edges.length-graph.relations.length};
 return {...graph,entities:[...nodes.values()],relations:edges,summary:{...graph.summary,entities:nodes.size,relations:edges.length},conversation_coverage:coverage};
}

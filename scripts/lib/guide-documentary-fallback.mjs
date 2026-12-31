// Deterministic documentary orientation, not a substitute inference.
const PORTAL='https://corpus.fractavolta.com';
const BOOKS={
 'privai':'https://privai.acorsica.org/',
 'capable':'https://capable.baronsmariani.org/',
 'suicide-corse':'https://suicidecorse.baronsmariani.org/',
 '2038':'https://2038.baronsmariani.org/',
 'fractavolta':'https://fractavolta.com/'
};
function link(s){
 try{const u=new URL(s.url||s.github_url);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
export function documentaryFallback({question,locale='fr',profile='fractavolta',sources=[],excerpts=[],reason='guide_synthesis_unavailable',inference,service='fractavolta-guide',entryPoints,requested=false}={}){
 reason=typeof reason==='string'&&/^[a-zA-Z0-9_.-]{1,120}$/.test(reason)?reason:'guide_synthesis_unavailable';
 const fr=locale.startsWith('fr'),id=typeof profile==='string'?profile:profile?.id||'fractavolta';
 const selected=sources.slice(0,6).map(s=>({source_id:String(s.source_id||s.id||''),title:String(s.title||s.path||s.source_id||s.id||''),url:link(s),repo:String(s.repo||''),...(s.source_kind?{source_kind:s.source_kind,source_ref:s.source_ref}:{})})).filter(s=>s.source_id);
 const passages=selected.map(s=>{
  const e=excerpts.find(e=>String(e.source_id||e.id)===s.source_id);
  const text=typeof e?.text==='string'?e.text.trim().slice(0,900):'';
  return {...s,excerpt:text};
 });
 const home=BOOKS[id];
 const links=entryPoints??[...(home?[home]:[]),PORTAL+'/livres-vivants',PORTAL+'/llms.txt'];
 const prompt=[
  fr?'Aidez-moi à étudier cette question dans le contexte documentaire indiqué. Consultez les sources accessibles, citez les passages pertinents et distinguez faits, hypothèses et propositions. Signalez les points qui restent à vérifier.':'Help me investigate this question in the indicated documentary context. Read accessible sources, cite relevant passages and distinguish facts, hypotheses and proposals. Identify remaining questions.',
  'Contexte / context: '+id,
  'Question: '+question,
  (fr?'Points d’entrée documentaires :':'Documentary entry points:')+'\n'+links.join('\n'),
  ...(passages.length?[(fr?'Pistes documentaires à examiner (extraits, non conclusions) :':'Documentary leads to examine (excerpts, not conclusions):'),...passages.map(p=>p.title+'\n'+(p.url||p.source_id)+(p.source_ref?'\n'+p.source_ref:'')+(p.excerpt?'\n'+(fr?'Extrait : ':'Excerpt: ')+p.excerpt:''))]:[])
 ].join('\n\n');
 const answer=[
  requested?(fr?'Voici les pistes documentaires demandées, sans synthèse conversationnelle.':'Here are the requested documentary leads, without conversational synthesis.'):
  fr?'Le Guide ne dispose pas actuellement d’une synthèse exploitable. Vous pouvez poursuivre immédiatement avec votre propre agent conversationnel.':'The Guide does not currently have a usable synthesis. You can continue immediately with your own conversational agent.',
  ...(!passages.length?[fr?'Aucun extrait n’est disponible pour ce passage de contexte ; voici les points d’entrée du Corpus pour poursuivre la recherche.':'No excerpt is available for this handoff; use these Corpus entry points to continue.']:[]),
  (fr?'Copiez ce contexte dans votre agent :':'Copy this context into your agent:')+'\n\n'+prompt
 ].join('\n\n');
 return {status:200,body:{ok:true,service,mode:requested?'documentary_retrieval':'documentary_fallback',epistemic_status:'documentary_orientation',synthesis_available:false,question,locale,answer,sources:selected,grounding:selected.length?'documentary_leads':'no_profile_sources',fallback:{reason,prompt,entry_points:links,passages},warnings:requested?[]:['guide_chat_backend_unavailable'],...(inference?{inference}:{})}};
}

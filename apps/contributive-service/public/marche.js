// Public, non-partisan participant journey; the code owns no identity or voting data.
const ROOT='/3code';
const HERE=ROOT+'/marche-du-soleil';
const HOWTO=HERE+'/mode-emploi';
const CANDIDATE_REPORT_TO='3code@acorsica.org';
const CANDIDATE_REPORT_SUBJECT='Marche du Soleil : candidature à vérifier';
const app=document.getElementById('marche-app');
const byId=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const urlParam=k=>new URLSearchParams(location.search).get(k)||'';
const put=(id,message,bad=false)=>{const el=byId(id);if(el){el.textContent=message;el.className=bad?'output error':'output success';}};
const candidates=new Map();
let chosen=null;
let currentCopy=null;
let resolvedParent=null;
let lookupVersion=0;
let generated='';
const field=id=>byId(id)?.value?.trim()||'';
async function api(path,body,headers={}){
  const response=await fetch(ROOT+'/api'+path,body===undefined?{headers}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Service indisponible : HTTP '+response.status);
  return data;
}
// Rebuild a mailto link from the saved recipient and challenge subject.
// A page reload must not require creating another pending registration.
function showPreparedEmail(rec,restored=false){
  const to=rec?.email_to,subject=rec?.email_subject;
  if(typeof to!=='string'||!/^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(to)||
     typeof subject!=='string'||!/^3Code [0-9a-f-]{36} [0-9A-F]{40}$/.test(subject))return false;
  const node=byId('marche-email-result');
  node.innerHTML='<div class="output"><strong>'+(restored
      ?'Votre courriel est toujours prêt. Rouvrez-le si vous ne l’avez pas encore envoyé.'
      :'Le message est prêt : vous devez l’envoyer vous-même.')+'</strong>'+
    '<p><a class="button" href="'+esc('mailto:'+to+'?subject='+encodeURIComponent(subject))+'">Ouvrir mon application de messagerie</a></p>'+
    '<p>Si ce bouton ne fonctionne pas, ouvrez vous-même votre messagerie et créez un nouveau courriel avec :</p>'+
    '<label for="marche-mail-to">Destinataire</label><input id="marche-mail-to" readonly>'+
    '<button type="button" class="secondary" id="marche-copy-to">Copier l’adresse</button>'+
    '<label for="marche-mail-subject">Objet exact du courriel</label><textarea id="marche-mail-subject" readonly></textarea>'+
    '<button type="button" class="secondary" id="marche-copy-subject">Copier l’objet</button>'+
    '<p id="marche-copy-feedback" role="status" aria-live="polite"></p>'+
    '<p class="note">Le corps du message peut rester vide. Le service pourra constater la réception ; il n’envoie aucun message automatiquement.</p></div>';
  byId('marche-mail-to').value=to;
  byId('marche-mail-subject').value=subject;
  byId('marche-copy-to').onclick=()=>copyPreparedValue('marche-mail-to','Adresse');
  byId('marche-copy-subject').onclick=()=>copyPreparedValue('marche-mail-subject','Objet');
  byId('marche-status-check').hidden=false;
  byId('marche-email').disabled=true;
  return true;
}
async function copyPreparedValue(id,label,feedbackId='marche-copy-feedback'){
  const field=byId(id),feedback=byId(feedbackId);
  if(!field||!feedback)return;
  try{
    if(!navigator.clipboard?.writeText)throw Error('Presse-papiers indisponible');
    await navigator.clipboard.writeText(field.value);
    feedback.textContent=label+' copié.';
  }catch{
    field.focus?.();
    field.select?.();
    feedback.textContent='Copie automatique indisponible : sélectionnez le texte et utilisez Ctrl+C (ou Cmd+C sur Mac).';
  }
}
function optionalLink(href,label){
  if(!href)return '';
  const url=new URL(href);
  if(url.protocol!=='https:')return '';
  return '<a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
}
function candidateLinks(c){
  if(!c)return '<p>Vous choisissez librement votre candidature.</p>';
  return '<p><strong>'+esc(c.name)+'</strong> — '+esc(c.movement)+'</p>'+
    '<div class="marche-links">'+optionalLink(c.site,'Site de la candidature ou du mouvement')+
    optionalLink(c.x,c.x_label||'Compte X / Twitter')+'</div>'+
    (c.source_note?'<p class="note">'+esc(c.source_note)+'</p>':'');
}
async function catalog(){
  const data=await api('/marche');
  data.candidates.forEach(c=>candidates.set(c.id,c));
  return data;
}
const ficheUrl=id=>HERE+'?fiche='+encodeURIComponent(id)+'#marche-existant';
function showExisting(record){
  const node=byId('marche-existing-result'),doc=record.document,lineage=record.lineage||{};
  const childLabel=child=>child.relation_kind==='reuse'?'Réemploi déclaré':child.relation_kind==='copy'?'Copie déclarée':'Filiation déclarée';
  const dateLabel=value=>/^\d{4}-\d{2}-\d{2}/.test(value||'')?value.slice(0,10).split('-').reverse().join('/'):'';
  node.innerHTML='<h3>'+esc(doc.three_code)+' : '+esc(record.candidate.name)+'</h3>'+
    (lineage.parent?'<p>Issu du tract <a href="'+esc(ficheUrl(lineage.parent.id))+'">'+esc(lineage.parent.three_code)+'</a></p>':
     doc.parent_code?'<p>Code d’origine déclaré : '+esc(doc.parent_code)+'</p>':'')+
    (lineage.children?.length?'<h4>Copies et réemplois déclarés</h4><ul>'+lineage.children.map(child=>
      '<li>'+childLabel(child)+' : <a href="'+esc(ficheUrl(child.id))+'">'+esc(child.three_code)+'</a>'+
      (child.candidate?' · '+esc(child.candidate):'')+(dateLabel(child.created_at)?' · '+dateLabel(child.created_at):'')+'</li>').join('')+'</ul>'+
      (lineage.more?'<p>Les 20 dernières filiations sont affichées.</p>':''):'')+
    '<p class="note">La filiation est déclarative ; elle ne prouve pas la détention du papier.</p>'+
    '<p><button type="button" id="marche-keep-mission">Poursuivre cette mission</button></p>'+
    '<p><button type="button" class="secondary" id="marche-create-copy">Créer une copie</button> '+
    '<button type="button" class="secondary" id="marche-reuse-paper">Réemployer le support</button></p>';
  const prepare=kind=>{
    if(currentCopy){
      location.href=HERE+'?nouveau=1&fiche='+encodeURIComponent(doc.id)+'&relation='+encodeURIComponent(kind)+'#marche-existant';
      return;
    }
    resolvedParent={id:doc.id,code:doc.three_code,kind};
    byId('marche-from-existing').checked=true;
    byId('marche-parent-panel').hidden=false;
    byId('marche-parent').value=doc.three_code;
    byId('marche-reuse-instructions').hidden=kind!=='reuse';
    byId('marche-candidate').value=kind==='copy'?record.candidate.id:'';
    updateCandidate();
    put('marche-existing-status',kind==='copy'?'Copie du tract '+doc.three_code+' : vous pouvez choisir la candidature.':'Réemploi du tract '+doc.three_code+' : choisissez la nouvelle candidature.');
    byId('choix')?.scrollIntoView?.({behavior:'smooth'});
    byId('marche-candidate')?.focus?.();
  };
  byId('marche-create-copy').onclick=()=>prepare('copy');
  byId('marche-reuse-paper').onclick=()=>prepare('reuse');
  byId('marche-keep-mission').onclick=()=>{
    resolvedParent=null;
    byId('marche-from-existing').checked=false;
    byId('marche-parent-panel').hidden=true;
    byId('marche-reuse-instructions').hidden=true;
    byId('marche-candidate').value=record.candidate.id;
    updateCandidate();
    put('marche-existing-status','Vous poursuivez la mission de '+record.candidate.name+' sans changer le 3Code.');
    byId('agir')?.scrollIntoView?.({behavior:'smooth'});
  };
}
async function inspectExisting({id=null,code=null,kind=null}={}){
  const version=++lookupVersion;
  byId('marche-existing-result').textContent='';
  try{
    if(!id){
      const resolution=await api('/resolve?code='+encodeURIComponent(code));
      if(resolution.ambiguous||resolution.more_possible)throw Error('Plusieurs fiches correspondent à ce numéro. Aucun rattachement automatique.');
      const rows=resolution.results||[];
      if(rows.length!==1)throw Error('Aucun tract actif trouvé pour ce 3Code.');
      id=rows[0].id;
    }
    const record=await api('/marche/documents/'+encodeURIComponent(id));
    if(version!==lookupVersion)return;
    put('marche-existing-status','Fiche retrouvée.');
    showExisting(record);
    if(kind==='copy')byId('marche-create-copy').onclick();
    if(kind==='reuse')byId('marche-reuse-paper').onclick();
  }catch(e){if(version===lookupVersion)put('marche-existing-status',e.message,true);}
}
function startPage(data){
  const options=data.candidates.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
  app.innerHTML=[
    '<p class="eyebrow">Présidentielle 2027 · démarche ouverte et volontaire</p>',
    '<h1>La Marche du Soleil</h1>',
    '<p class="lead">Vous pouvez aider à faire connaître une candidature auprès des élus habilités à la présenter. ',
    'Vous choisissez librement votre candidat. Nous vous donnons un tract et un numéro pour reconnaître votre exemplaire.</p>',
    '<p class="note">Une présentation est décidée et transmise par un élu habilité. Elle ne signifie pas nécessairement qu’il soutient le candidat.</p>',
    '<section class="panel" id="marche-existant"><h2>Y a-t-il déjà un numéro dans le cadre « Mon 3Code » ?</h2>',
    '<p><a href="#choix">Non : choisir une candidature</a></p>',
    '<form id="marche-existing-form"><label for="marche-existing-code">Oui : indiquez le 3Code déjà inscrit</label>',
    '<input id="marche-existing-code" required maxlength="20" autocomplete="off" placeholder="3XX-XXX-XXX">',
    '<p><button type="submit">Retrouver sa mission</button></p></form>',
    '<p id="marche-existing-status" role="status" aria-live="polite"></p><div id="marche-existing-result"></div></section>',
    '<section class="panel marche-step" id="choix"><span class="marche-number">1</span><h2>Choisissez une candidature</h2>',
    '<label for="marche-candidate">Candidatures et intentions recensées, par ordre alphabétique</label>',
    '<select id="marche-candidate"><option value="">— Choisissez un nom —</option>'+options+'</select>',
    '<div id="marche-candidate-details" class="marche-details" aria-live="polite">',
    '<p>Cette liste rassemble des candidatures déclarées ou envisagées dans des sources publiques ; elle peut évoluer. Elle ne constitue pas la liste officielle des candidats qualifiés.</p></div>',
    '<details id="candidature-manquante"><summary>Un nom manque ? Signaler une candidature</summary>',
    '<p>Indiquez le nom et un lien public où la candidature ou l’intention de se présenter est annoncée. Le signalement sera examiné avant tout ajout à la liste.</p>',
    '<form id="marche-report-form">',
    '<label for="marche-report-name">Prénom et nom</label>',
    '<input id="marche-report-name" required maxlength="120">',
    '<label for="marche-report-source">Lien vers l’annonce publique</label>',
    '<input id="marche-report-source" type="url" required maxlength="1000" placeholder="https://…">',
    '<p><button type="submit">Préparer le courriel de signalement</button></p>',
    '<p id="marche-report-error" role="status"></p></form>',
    '<div id="marche-report-draft" class="output" hidden>',
    '<p>Relisez le message et envoyez-le depuis votre messagerie. Rien n’est envoyé automatiquement.</p>',
    '<p><a id="marche-report-open" class="button">Ouvrir mon application de messagerie</a></p>',
    '<p>Vous utilisez une messagerie web ? Copiez ces éléments dans un nouveau message.</p>',
    '<label for="marche-report-to">Destinataire</label><input id="marche-report-to" readonly>',
    '<button type="button" class="secondary" id="marche-report-copy-to">Copier l’adresse</button>',
    '<label for="marche-report-subject">Objet</label><input id="marche-report-subject" readonly>',
    '<button type="button" class="secondary" id="marche-report-copy-subject">Copier l’objet</button>',
    '<label for="marche-report-body">Message</label><textarea id="marche-report-body" rows="8" readonly></textarea>',
    '<button type="button" class="secondary" id="marche-report-copy-body">Copier le message</button>',
    '<p id="marche-report-feedback" role="status"></p></div></details></section>',
    '<section class="panel marche-step" id="copie"><span class="marche-number">2</span><h2>Prenez un tract, ou faites-en une copie</h2>',
    '<p>Vous pouvez imprimer notre modèle gratuit. Si vous avez déjà un tract de La Marche du Soleil, faites-en une copie. ',
    'Le nouveau document aura son propre numéro.</p>',
    '<p><a id="marche-template" class="button" href="'+HERE+'/tract">Voir et imprimer le tract par défaut</a></p>',
    '<label class="check-label"><input type="checkbox" id="marche-from-existing"> Je pars d’un exemplaire que j’ai déjà en main.</label>',
    '<div id="marche-parent-panel" hidden><label for="marche-parent">Son 3Code (numéro du document d’origine)</label>',
    '<input id="marche-parent" autocomplete="off" placeholder="3XX-XXX-XXX">',
    '<p class="note">Sur votre nouvelle copie, reportez ce numéro dans le cadre « Numéro de l’exemplaire d’origine ».</p></div></section>',
    '<section class="panel marche-step" id="code"><span class="marche-number">3</span><h2>Donnez un numéro à votre exemplaire</h2>',
    '<p>Créez un numéro personnel, puis écrivez-le dans le cadre « Mon 3Code » du tract que vous venez d’imprimer ou de recopier.</p>',
    '<button id="marche-generate">Créer un 3Code</button>',
    '<p class="marche-code" id="marche-code-result" role="status">—</p>',
    '<label class="check-label"><input type="checkbox" id="marche-copied-code"> J’ai écrit ce numéro sur mon tract.</label>',
    '<p id="marche-reuse-instructions" hidden>Sur le support réemployé, remplacez l’ancien numéro. Si l’ancienne candidature est imprimée, identifiez clairement la nouvelle sans laisser les deux missions se confondre.</p>',
    '<p class="note">Un numéro n’identifie votre document qu’après sa déclaration à l’étape suivante. Conservez votre exemplaire.</p></section>',
    '<section class="panel marche-step" id="enregistrer"><span class="marche-number">4</span><h2>Déclarez votre exemplaire et préparez son courriel</h2>',
    '<p>Cette déclaration crée une fiche publique pour le document, pas un compte à votre nom.</p>',
    '<button id="marche-declare">Créer la fiche de mon tract</button>',
    '<div id="marche-declare-result" role="status"></div>',
    '<div id="marche-email-panel" hidden>',
    '<p><a id="marche-copy-link" href="#">Retrouver la fiche de mon document</a></p>',
    '<label class="check-label"><input type="checkbox" id="marche-ack"> Je souhaite confirmer par courriel le numéro et la fiche de ce document. ',
    'La réception de ce message ne prouve ni mon identité, ni une présentation officielle.</label>',
    '<p><button id="marche-email">Préparer mon courriel d’enregistrement</button></p>',
    '<div id="marche-email-result" role="status"></div>',
    '<button id="marche-status-check" class="secondary" hidden>Vérifier la réception du courriel</button>',
    '<p id="marche-registration-status" role="status"></p></div></section>',
    '<section class="panel marche-step" id="agir"><span class="marche-number">5</span><h2>Faites connaître cette candidature à un élu</h2>',
    '<p>Vous pouvez présenter la candidature choisie à un élu habilité, lui communiquer les informations publiées par son équipe et lui demander s’il accepterait de la présenter. La décision lui appartient.</p>',
    '<p><a href="https://www.data.gouv.fr/datasets/repertoire-national-des-elus-1" target="_blank" rel="noopener noreferrer">Consulter le Répertoire national des élus</a></p>',
    '<p class="note">Le site n’envoie aucun courrier aux élus à votre place et ne déduit aucune présentation officielle du nombre de tracts diffusés.</p></section>',
    '<section class="panel"><h2>Besoin d’aide pour comprendre ou agir ?</h2>',
    '<p>Vous pouvez consulter le <a href="'+HOWTO+'">mode d’emploi</a> ou dialoguer avec votre assistant IA habituel. ',
    'Cela n’exige aucun compte Cogentia.</p>',
    '<p><a href="'+ROOT+'/guide#dialogue-a-trois">Le dialogue à trois : vous, votre IA et le service</a></p></section>',
    '<p class="note">Liste informative mise à jour le '+esc(data.updated)+'. ',
    'Des liens officiels et des comptes X sont indiqués lorsqu’ils ont pu être identifiés. ',
    'Les candidatures n’ont pas nécessairement demandé à figurer ici.</p>'
  ].join('');
  byId('marche-existing-form').onsubmit=e=>{
    e.preventDefault();
    inspectExisting({code:field('marche-existing-code')});
  };
  byId('marche-candidate').onchange=updateCandidate;
  byId('marche-report-form').onsubmit=prepareCandidateReport;
  byId('marche-report-form').oninput=()=>{byId('marche-report-draft').hidden=true;};
  for(const [part,label] of [['to','Adresse'],['subject','Objet'],['body','Message']]){
    byId('marche-report-copy-'+part).onclick=()=>copyPreparedValue('marche-report-'+part,label,'marche-report-feedback');
  }
  byId('marche-from-existing').onchange=()=>{
    const checked=byId('marche-from-existing').checked;
    byId('marche-parent-panel').hidden=!checked;
    if(!checked){
      resolvedParent=null;
      byId('marche-reuse-instructions').hidden=true;
    }
  };
  byId('marche-generate').onclick=async()=>{
    try{
      const response=await api('/generate');
      generated=response.code;
      byId('marche-code-result').textContent=generated;
      byId('marche-copied-code').checked=false;
      byId('marche-declare-result').textContent='';
    }catch(e){put('marche-declare-result',e.message,true);}
  };
  byId('marche-declare').onclick=declareCopy;
  byId('marche-email').onclick=prepareEmail;
  byId('marche-status-check').onclick=checkEmail;
  const initial=urlParam('c');
  if(candidates.has(initial)){byId('marche-candidate').value=initial;updateCandidate();}
  const parent=urlParam('origine');
  if(parent){byId('marche-from-existing').checked=true;byId('marche-parent-panel').hidden=false;byId('marche-parent').value=parent;}
  const fiche=urlParam('fiche');
  if(fiche)inspectExisting({id:fiche,kind:urlParam('relation')});
  else if(parent){
    byId('marche-existing-code').value=parent;
    inspectExisting({code:parent});
  }else if(!urlParam('nouveau'))restoreCopy().catch(()=>{});
  if(urlParam('nouveau')&&location.hash==='#code'&&chosen)byId('code')?.scrollIntoView?.();
  else if(urlParam('nouveau')&&location.hash==='#choix')byId('choix')?.scrollIntoView?.();
}
function prepareCandidateReport(event){
  event.preventDefault();
  const draft=byId('marche-report-draft');
  draft.hidden=true;
  const name=field('marche-report-name');
  const source=field('marche-report-source');
  try{
    if(!name||name.length>120||/[\r\n]/.test(name))throw Error('Indiquez le prénom et le nom de la personne.');
    let link;
    try{link=new URL(source);}catch{}
    if(!link||!['https:','http:'].includes(link.protocol)||link.username||link.password||source.length>1000){
      throw Error('Indiquez le lien public de l’annonce, commençant par https:// ou http://.');
    }
    const body=[
      'Bonjour,','','Je vous signale une candidature ou une intention de candidature à la présidentielle de 2027 qui ne figure pas dans le répertoire de la Marche du Soleil.','',
      'Prénom et nom : '+name,'Source publique : '+link.href,'',
      'Pouvez-vous vérifier cette information en vue de mettre à jour le répertoire ?','','Merci.'
    ].join('\r\n');
    byId('marche-report-to').value=CANDIDATE_REPORT_TO;
    byId('marche-report-subject').value=CANDIDATE_REPORT_SUBJECT;
    byId('marche-report-body').value=body;
    byId('marche-report-open').href='mailto:'+CANDIDATE_REPORT_TO+'?subject='+encodeURIComponent(CANDIDATE_REPORT_SUBJECT)+'&body='+encodeURIComponent(body);
    byId('marche-report-feedback').textContent='';
    byId('marche-report-error').textContent='';
    draft.hidden=false;
    byId('marche-report-open').focus();
  }catch(e){put('marche-report-error',e.message,true);}
}
function updateCandidate(){
  const id=field('marche-candidate');
  chosen=candidates.get(id)||null;
  byId('marche-candidate-details').innerHTML=candidateLinks(chosen);
  byId('marche-template').href=HERE+'/tract'+(chosen?'?c='+encodeURIComponent(chosen.id):'');
}
async function declareCopy(){
  try{
    if(currentCopy)throw Error('Vous avez déjà créé cette fiche. Préparez maintenant son courriel, ou commencez un autre document en rechargeant la page.');
    if(!chosen)throw Error('Commencez par choisir une candidature.');
    if(!generated)throw Error('Créez d’abord le numéro de votre exemplaire.');
    if(!byId('marche-copied-code').checked)throw Error('Recopiez votre numéro sur le tract avant de poursuivre.');
    let parent_code=null;
    if(byId('marche-from-existing').checked){
      parent_code=field('marche-parent');
      if(!parent_code)throw Error('Indiquez le numéro inscrit sur votre exemplaire d’origine.');
    }
    if(parent_code&&parent_code!==resolvedParent?.code)
      throw Error('Retrouvez d’abord le tract d’origine en haut de la page, puis choisissez « Créer une copie » ou « Réemployer le support ».');
    const relation=parent_code?{parent_id:resolvedParent.id,relation_kind:resolvedParent.kind}:{};
    const response=await api('/marche/documents',{candidate_id:chosen.id,three_code:generated,...relation});
    currentCopy=response;
    localStorage.setItem('copy-edit-'+response.id,response.edit_token);
    localStorage.setItem('marche-last-document',JSON.stringify({id:response.id,candidate_id:chosen.id,three_code:response.three_code}));
    byId('marche-declare-result').innerHTML='<div class="output success"><strong>Votre exemplaire est déclaré.</strong><p>Code : <strong>'+esc(response.three_code)+'</strong></p>'+
      '<p><a href="'+esc(ficheUrl(response.id))+'">Voir sa mission et sa filiation</a></p></div>';
    byId('marche-email-panel').hidden=false;
    byId('marche-copy-link').href=ROOT+'/e/'+encodeURIComponent(response.id);
    byId('marche-declare').disabled=true;
    byId('marche-email-panel').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch(e){put('marche-declare-result',e.message,true);}
}
async function restoreCopy(){
  // The visitor often returns from a mail application: restore their
  // document and private view token without creating a duplicate document.
  const raw=localStorage.getItem('marche-last-document');
  if(!raw)return;
  let record;
  try{record=JSON.parse(raw);}catch{return;}
  if(!record?.id||!record.three_code||!record.candidate_id)return;
  const key=localStorage.getItem('copy-edit-'+record.id);
  if(!key)return;
  const saved=await api('/marche/documents/'+encodeURIComponent(record.id));
  if(saved.document.three_code!==record.three_code||saved.candidate.id!==record.candidate_id)return;
  currentCopy={id:record.id,three_code:record.three_code};
  generated=record.three_code;
  chosen=saved.candidate;
  byId('marche-candidate').value=record.candidate_id;
  updateCandidate();
  byId('marche-code-result').textContent=record.three_code;
  byId('marche-copied-code').checked=true;
  if(saved.document.parent_code){
    byId('marche-from-existing').checked=true;
    byId('marche-parent-panel').hidden=false;
    byId('marche-parent').value=saved.document.parent_code;
  }
  byId('marche-declare').disabled=true;
  byId('marche-generate').disabled=true;
  byId('marche-candidate').disabled=true;
  byId('marche-email-panel').hidden=false;
  byId('marche-copy-link').href=ROOT+'/e/'+encodeURIComponent(record.id);
  byId('marche-declare-result').innerHTML='<div class="output success"><strong>Votre dernier tract a été retrouvé.</strong> '+
    '<a href="'+ROOT+'/e/'+encodeURIComponent(record.id)+'">Consulter sa fiche</a>. '+
    'Pour créer un autre exemplaire, ouvrez <a href="'+HERE+'?nouveau=1">une nouvelle page</a>.</div>';
  let existing=null;
  try{existing=JSON.parse(localStorage.getItem('marche-registration-'+record.id)||'null');}catch{}
  if(existing?.id&&existing.view){
    byId('marche-ack').checked=true;
    byId('marche-status-check').hidden=false;
    if(!showPreparedEmail(existing,true)){
      // Earlier releases retained the status token but not the mail subject:
      // a new request is necessary because the one-time challenge is hashed.
      byId('marche-email').textContent='Préparer un nouveau courriel';
      put('marche-email-result','La précédente demande est retrouvée, mais pas son objet de courriel. Vous pouvez en préparer une nouvelle.');
    }
  }
}
async function prepareEmail(){
  try{
    if(!currentCopy)throw Error('Créez d’abord votre fiche.');
    if(!byId('marche-ack').checked)throw Error('Cochez la confirmation de votre choix.');
    const key=localStorage.getItem('copy-edit-'+currentCopy.id);
    if(!key)throw Error('La clé privée de cet exemplaire est introuvable sur cet appareil.');
    const response=await api('/registrations',{
      three_code:currentCopy.three_code,copy_id:currentCopy.id,edit_token:key,pilot_acknowledged:true
    });
    const saved={id:response.id,view:response.view_token,email_to:response.email_to,email_subject:response.email_subject};
    localStorage.setItem('marche-registration-'+currentCopy.id,JSON.stringify(saved));
    if(!showPreparedEmail(saved))throw Error('Le courriel préparé contient une adresse ou un objet invalide.');
  }catch(e){put('marche-email-result',e.message,true);}
}
async function checkEmail(){
  try{
    const raw=localStorage.getItem('marche-registration-'+currentCopy.id);
    const rec=raw?JSON.parse(raw):null;
    if(!rec?.id||!rec.view)throw Error('Aucune demande à vérifier.');
    const response=await api('/registrations/'+encodeURIComponent(rec.id),undefined,{'x-registration-view':rec.view});
    put('marche-registration-status',response.status==='mail_received'?'Le courriel a bien été reçu.':response.status==='expired'?'La demande a expiré.':'Le courriel n’a pas encore été constaté dans la boîte de réception.');
  }catch(e){put('marche-registration-status',e.message,true);}
}
function howtoPage(){
  app.innerHTML=[
    '<p class="eyebrow">À ouvrir depuis le QR code d’un tract</p><h1>Comment utiliser votre tract ?</h1>',
    '<p class="lead">La Marche du Soleil vous propose d’agir librement pour faire connaître une candidature aux élus susceptibles de la présenter à la présidentielle.</p>',
    '<ol class="marche-instructions">',
    '<li><strong>Choisissez un candidat.</strong> La liste des candidatures est accessible sur <a href="'+HERE+'">La Marche du Soleil</a>.</li>',
    '<li><strong>Faites une copie</strong> du tract que vous avez en main, ou imprimez <a href="'+HERE+'/tract">notre modèle</a>.</li>',
    '<li><strong>Créez un nouveau 3Code</strong> sur le site. Écrivez-le dans le cadre « Mon 3Code » de votre nouvelle copie.</li>',
    '<li><strong>Si vous avez copié un tract existant,</strong> recopiez son numéro dans le cadre « 3Code de l’exemplaire d’origine ».</li>',
    '<li><strong>Déclarez votre exemplaire</strong> sur le site, puis ouvrez votre messagerie pour envoyer vous-même le courriel d’enregistrement.</li>',
    '<li><strong>Faites connaître la candidature à un élu habilité</strong> et demandez-lui librement s’il accepterait de la présenter. <a href="https://www.data.gouv.fr/datasets/repertoire-national-des-elus-1" target="_blank" rel="noopener noreferrer">Répertoire national des élus</a>.</li>',
    '</ol>',
    '<p><a class="button" href="'+HERE+'">Je participe à La Marche du Soleil</a></p>',
    '<section class="panel"><h2>À quoi sert le QR code imprimé sur le modèle ?</h2>',
    '<p>Il ouvre ce mode d’emploi commun. Le numéro manuscrit, lui, désigne votre exemplaire une fois déclaré. ',
    'Un QR code recopié ne crée pas automatiquement une nouvelle fiche.</p></section>',
    '<section class="panel"><h2>Ce qu’un parrainage signifie</h2>',
    '<p>Pour être admise à l’élection présidentielle, une candidature doit notamment réunir 500 présentations émanant d’élus habilités. ',
    'Une promesse ou un message citoyen ne remplace pas une présentation officielle. Un élu peut présenter un candidat sans approuver son programme.</p>',
    '<p><a href="https://qpc360.conseil-constitutionnel.fr/2022-03-24/decision-2022-184188-pdr-24-mars-2022" target="_blank" rel="noopener noreferrer">Décision du Conseil constitutionnel sur la présentation des candidats</a></p></section>',
    '<section class="panel"><h2>Vous avez besoin d’explications ?</h2>',
    '<p><a href="'+ROOT+'/guide#dialogue-a-trois">Le dialogue à trois : vous, votre assistant IA et notre service</a></p></section>'
  ].join('');
}
async function printPage(){
  const data=await catalog();
  const candidate=candidates.get(urlParam('c'))||null;
  const next=HERE+'?nouveau=1'+(candidate?'&c='+encodeURIComponent(candidate.id)+'#code':'#choix');
  app.innerHTML=[
    '<div class="marche-print-tools"><p><a href="'+HERE+'">Retour à La Marche du Soleil</a></p>',
    '<h1>Le tract à reproduire</h1><p>Imprimez-le ou enregistrez-le en PDF. ',
    'Le QR code mène toujours au mode d’emploi commun. Vous écrirez les numéros de vos exemplaires dans les cadres prévus.</p>',
    '<button id="marche-print">Imprimer ou enregistrer en PDF</button>',
    '<section class="panel" id="marche-after-print"><h2>Vous avez imprimé votre tract. Et maintenant ?</h2>',
    '<ol class="marche-instructions">',
    '<li>Créez un 3Code pour votre nouvel exemplaire.</li>',
    '<li>Écrivez ce numéro à la main dans le cadre « Mon 3Code ». Si vous partez du modèle vierge, laissez le cadre d’origine vide.</li>',
    '<li>Déclarez votre exemplaire sur le site.</li>',
    '<li>Préparez puis envoyez le courriel d’enregistrement depuis votre messagerie. Vous pourrez en vérifier la réception.</li>',
    '<li>Consultez le <a href="'+HOWTO+'">mode d’emploi</a> pour la circulation du document et la suite de la démarche.</li>',
    '</ol><p><a class="button" id="marche-after-print-next" href="'+esc(next)+'">Poursuivre avec mon tract imprimé</a></p></section></div>',
    '<article class="marche-tract" id="marche-tract">',
    '<div><div class="marche-tract-title"><span>LA MARCHE DU SOLEIL</span><span>PRÉSIDENTIELLE 2027</span></div>',
    '<div id="marche-tract-organizer">Une initiative transpartisane du <strong><a href="https://capable.acorsica.org/">Mouvement Capable</a></strong>, ouverte à toutes les candidatures.</div></div>',
    '<h1>'+esc(candidate?.tract?.title||'Et si chacun pouvait rendre une candidature possible ?')+'</h1>',
    '<p class="marche-tract-lead">Un candidat à la présidentielle doit réunir 500 présentations d’élus habilités. ',
    'Des citoyens peuvent se mobiliser pour faire connaître les candidatures, faciliter les rencontres et informer les élus.</p>',
    '<div class="marche-tract-choice"><strong>Candidature concernée :</strong>',
    '<div class="marche-tract-value">'+esc(candidate?.name||'………………………………………………………')+'</div>',
    '<div class="marche-tract-small">'+esc(candidate?.movement||'Choisie librement par le porteur de ce tract')+'</div></div>',
    '<p class="marche-tract-body">'+esc(candidate?.tract?.message||
      'Vous pouvez recopier ce document, lui donner un numéro propre et le faire circuler. Vous pourrez ensuite déclarer votre exemplaire, en gardant la maîtrise de votre participation. Chaque élu reste libre de sa décision : une présentation ne signifie pas un soutien politique.')+'</p>',
    '<div class="marche-tract-fields">',
    '<div><strong>Mon 3Code</strong><span>3 _ _ – _ _ _ – _ _ _</span></div>',
    '<div><strong>3Code de l’exemplaire d’origine</strong><span>3 _ _ – _ _ _ – _ _ _</span><small>(Laissez vide si vous partez du modèle vierge.)</small></div>',
    '</div>',
    '<div class="marche-tract-bottom"><div><strong>MODE D’EMPLOI</strong>',
    '<p>1. Choisissez une candidature.</p><p>2. Copiez ce tract et inscrivez un nouveau numéro.</p>',
    '<p>3. Déclarez-le et préparez son courriel sur le site.</p>',
    '<p class="marche-tract-url">services.acorsica.org/3code/marche-du-soleil</p></div>',
    '<div class="marche-tract-qr"><img id="marche-qr" src="'+ROOT+'/api/qr?url='+encodeURIComponent('https://services.acorsica.org'+HOWTO)+'" alt="QR code vers le mode d’emploi">',
    '<small>Scannez pour lire le mode d’emploi</small></div></div>',
    '<footer>Ce document ne constitue ni une présentation officielle ni un soutien présumé du candidat ou de son équipe.</footer>',
    '</article>'
  ].join('');
  byId('marche-print').onclick=()=>window.print();
}
const path=location.pathname;
if(path.endsWith('/mode-emploi'))howtoPage();
else if(path.endsWith('/tract'))printPage().catch(e=>app.textContent='Tract indisponible : '+e.message);
else catalog().then(startPage).catch(e=>app.innerHTML='<h1>Le service ne répond pas</h1><p>'+esc(e.message)+'</p>');

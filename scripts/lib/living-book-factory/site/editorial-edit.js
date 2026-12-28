// #375: local editorial intent capture, not a publication or CPS admission.
// A host supplies the identity of the rendered revision, not the current HEAD.
(() => {
  function install({book, edition, revision, sources}) {
    if (!book || !revision || !sources || document.getElementById('lbf-edit')) throw Error('Editorial surface identity required');
    const notes = [];
    let target = null, draftId = null, storage = null, storageProblem = false;
    const scope = 'lbf.editorial/v1/'+encodeURIComponent(book)+'/';
    const notePrefix=scope+'note/', draftKey=scope+'draft', queuePrefix=scope+'queued/', receiptPrefix=scope+'receipt/', resultPrefix=scope+'result/', progressPrefix=scope+'progress/';
    try { storage=window.localStorage;storage.getItem(draftKey); } catch { storage=null;storageProblem=true; }
    const bounded=(x,n)=>typeof x==='string'&&x.length<=n;
    const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
    function validTarget(t){
      return t&&t.book===book&&bounded(t.edition,128)&&bounded(t.revision,128)&&t.revision&&
        bounded(t.url,4096)&&bounded(t.anchor,256)&&t.anchor&&t.source&&bounded(t.source.url,4096)&&
        (t.source.path===undefined||bounded(t.source.path,1024))&&
        (t.source.sha256===undefined||/^[a-f0-9]{64}$/.test(t.source.sha256))&&
        ((t.source.repository===undefined&&t.source.revision===undefined)||
          (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(t.source.repository)&&/^[a-f0-9]{40}$/.test(t.source.revision)))&&
        (t.object===undefined||(t.object?.type==='table'&&/^table-[1-9][0-9]*$/.test(t.object.id)))&&
        t.selector?.type==='TextQuoteSelector'&&bounded(t.selector.exact,8000)&&t.selector.exact.trim()&&
        bounded(t.selector.prefix,96)&&bounded(t.selector.suffix,96)&&
        t.position?.type==='TextPositionSelector'&&Number.isSafeInteger(t.position.start)&&
        t.position.start>=0&&t.position.end===t.position.start+t.selector.exact.length;
    }
    function validNote(n){
      return n&&uuid(n.id)&&
        validTarget(n.target)&&bounded(n.intention,4000)&&n.intention.trim()&&n.state==='prepared';
    }
    function cleanNote(n){
      const t=n.target,src=t.source;
      return {id:n.id,target:{book:t.book,edition:t.edition,revision:t.revision,url:t.url,anchor:t.anchor,
        source:{url:src.url,...(src.path===undefined?{}:{path:src.path}),...(src.sha256===undefined?{}:{sha256:src.sha256}),...(src.repository===undefined?{}:{repository:src.repository,revision:src.revision})},
        selector:{type:'TextQuoteSelector',exact:t.selector.exact,prefix:t.selector.prefix,suffix:t.selector.suffix},
        position:{type:'TextPositionSelector',start:t.position.start,end:t.position.end},...(t.object?{object:{type:t.object.type,id:t.object.id}}:{})},
        intention:n.intention,state:'prepared'};
    }
    const same=(a,b)=>JSON.stringify(cleanNote(a))===JSON.stringify(cleanNote(b));
    function restoreNotes(){
      if(!storage)return;
      try{
        for(let i=0;i<storage.length;i++){
          const key=storage.key(i);if(!key?.startsWith(notePrefix))continue;
          const n=JSON.parse(storage.getItem(key));
          if(!validNote(n)||key!==notePrefix+n.id){storageProblem=true;continue;}
          const prior=notes.find(x=>x.id===n.id);
          if(!prior)notes.push(cleanNote(n));else if(!same(prior,n))storageProblem=true;
        }
      }catch{storageProblem=true;}
    }
    function save(key,value){
      if(!storage){storageProblem=true;return false;}
      try{if(value===null)storage.removeItem(key);else storage.setItem(key,JSON.stringify(value));return true;}
      catch{storageProblem=true;return false;}
    }
    restoreNotes();
    const toolbar = document.createElement('aside');
    toolbar.id = 'lbf-edit';
    toolbar.style.cssText = 'position:fixed;right:.7rem;bottom:.7rem;z-index:1000;width:min(24rem,calc(100% - 1.4rem));max-height:70vh;overflow:auto;background:white;color:#26313c;border:1px solid #8795a1;border-radius:.5rem;padding:.65rem;box-sizing:border-box;font:15px/1.4 system-ui;box-shadow:0 2px 9px #0002';
    toolbar.innerHTML = '<button type="button" data-edit>Éditer</button> <button type="button" data-send hidden>Transmettre à Cogentia</button> <button type="button" data-export hidden>Copier les demandes</button> <span data-count role="status"></span> <button type="button" data-download hidden>Exporter JSON</button> <label style="display:inline-block">Importer JSON <input type="file" accept=".json,application/json" data-import style="max-width:100%"></label><details data-journal hidden><summary>Carnet local</summary><ol data-list></ol></details><div data-panel hidden><p data-target></p><label>Que souhaitez-vous changer ?<textarea rows="3" maxlength="4000" style="box-sizing:border-box;width:100%;font:inherit"></textarea></label><button type="button" data-add>Ajouter</button> <button type="button" data-cancel>Annuler</button></div><textarea data-packet hidden readonly aria-label="Demandes à transmettre" style="box-sizing:border-box;width:100%;font:inherit" rows="5"></textarea><p data-status role="status" style="margin:.3rem 0 0"></p>';
    const el = key => toolbar.querySelector('[data-'+key+']');
    const field = el('panel').querySelector('textarea');
    const packet = el('packet');
    const style = document.createElement('style'); style.textContent = '@media print{#lbf-edit,#lbf-edit-anchors,[data-wiki-edit-table]{display:none!important}} body[data-lbf-editorial-folded] [data-wiki-edit-table]{display:none!important} ::highlight(lbf-editorial-requests){background-color:#ffe39a;color:inherit} @media print{::highlight(lbf-editorial-requests){background-color:transparent}}';
    document.head.append(style);document.body.append(toolbar);
    // A movable palette must not steal the selected passage or drift outside the viewport.
    const grip=document.createElement('button');
    grip.type='button';grip.textContent='⠿ Déplacer';grip.dataset.move='';
    grip.setAttribute('aria-label','Déplacer la palette (glisser ou utiliser les flèches)');
    grip.style.cssText='flex:1;min-width:0;cursor:grab;touch-action:none;user-select:none;text-align:left;font:inherit';
    const content=document.createElement('div');content.id='lbf-edit-content';
    content.append(...toolbar.childNodes);
    const header=document.createElement('div');header.style.cssText='display:flex;align-items:center;gap:.35rem';
    const fold=document.createElement('button');fold.type='button';fold.dataset.fold='';
    fold.setAttribute('aria-controls',content.id);fold.style.cssText='flex:none;font:inherit;cursor:pointer';
    header.append(grip,fold);toolbar.append(header,content);
    const foldKey=scope+'palette-folded';let folded=false,updateAnchors=()=>{};
    function setFolded(value,persist=true){
      folded=value;content.hidden=value;content.style.display=value?'none':'';
      toolbar.style.width=value?'max-content':'min(24rem,calc(100% - 1.4rem))';
      toolbar.style.maxWidth='calc(100% - 1.4rem)';
      header.style.marginBottom=value?'0':'.35rem';
      grip.textContent=value?'⠿ Édition':'⠿ Déplacer';
      fold.textContent=value?'＋':'−';fold.title=value?'Déplier la palette':'Replier la palette';
      fold.setAttribute('aria-label',fold.title);fold.setAttribute('aria-expanded',String(!value));
      document.body.toggleAttribute('data-lbf-editorial-folded',value);updateAnchors();
      if(persist)try{storage?.setItem(foldKey,JSON.stringify(value));}catch{}
    }
    fold.addEventListener('pointerdown',e=>{if(window.getSelection()?.toString())e.preventDefault();});
    fold.addEventListener('click',()=>setFolded(!folded));
    let initialFold=false;try{initialFold=JSON.parse(storage?.getItem(foldKey)||'false')===true;}catch{}
    setFolded(initialFold,false);
    const positionKey=scope+'palette-position';
    let drag=null, moved=false;
    function place(x,y,persist=false){
      const r=toolbar.getBoundingClientRect();
      x=Math.max(0,Math.min(x,window.innerWidth-r.width));
      y=Math.max(0,Math.min(y,window.innerHeight-r.height));
      Object.assign(toolbar.style,{left:x+'px',top:y+'px',right:'auto',bottom:'auto'});moved=true;
      if(persist)try{storage?.setItem(positionKey,JSON.stringify({x,y}));}catch{}
    }
    try{const pos=JSON.parse(storage?.getItem(positionKey)||'null');if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))place(pos.x,pos.y);}catch{}
    grip.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      e.preventDefault();const r=toolbar.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
      grip.setPointerCapture(e.pointerId);grip.style.cursor='grabbing';
    });
    grip.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y);});
    function stopDrag(e){if(drag?.id!==e.pointerId)return;drag=null;grip.style.cursor='grab';const r=toolbar.getBoundingClientRect();place(r.left,r.top,true);}
    grip.addEventListener('pointerup',stopDrag);grip.addEventListener('pointercancel',stopDrag);grip.addEventListener('lostpointercapture',stopDrag);
    grip.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];
      if(!delta)return;e.preventDefault();const r=toolbar.getBoundingClientRect();place(r.left+delta[0],r.top+delta[1],true);
    });
    function clampPalette(){if(moved&&!drag){const r=toolbar.getBoundingClientRect();place(r.left,r.top);}}
    window.addEventListener('resize',clampPalette);
    if(typeof ResizeObserver==='function')new ResizeObserver(clampPalette).observe(toolbar);
    // Keep a selection available when clicking the toolbar in desktop browsers.
    el('edit').addEventListener('pointerdown', e => { if (window.getSelection()?.toString()) e.preventDefault(); });
    function capture(objectTable=null) {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      const section = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('section[id],article[id]');
      const start = section(range.startContainer), end = section(range.endContainer);
      if (!start || start !== end || !Object.hasOwn(sources,start.id)) return null;
      const before = document.createRange(), after = document.createRange();
      before.selectNodeContents(start);before.setEnd(range.startContainer,range.startOffset);
      after.selectNodeContents(start);after.setStart(range.endContainer,range.endOffset);
      const tableOf=node=>(node.nodeType===1?node:node.parentElement)?.closest('table[data-wiki-edit-object]');
      const a=tableOf(range.startContainer),b=tableOf(range.endContainer);
      const table=objectTable||(a&&a===b?a:null);
      if(table&&!start.contains(table))return null;
      const exact = range.toString();
      if (!exact.trim() || exact.length > 8000) return null;
      const prefix = before.toString(), suffix = after.toString();
      const url = new URL(location.href);url.search='';url.hash=start.id;
      return {book,edition,revision,url:url.href,anchor:start.id,source:{...sources[start.id]},selector:{type:'TextQuoteSelector',exact,prefix:prefix.slice(-96),suffix:suffix.slice(0,96)},position:{type:'TextPositionSelector',start:prefix.length,end:prefix.length+exact.length},...(table?{object:{type:'table',id:table.dataset.wikiEditObject}}:{})};
    }
    function readLocal(key){
      try{return storage?JSON.parse(storage.getItem(key)||'null'):null;}
      catch{storageProblem=true;return null;}
    }
    function receipt(n){
      const r=readLocal(receiptPrefix+n.id);
      return r?.note_id===n.id&&r.source_revision===n.target.revision&&r.stage==='received'&&
        /^ctn_proposal_[a-f0-9]{64}$/.test(r.continuation_id)?r:null;
    }
    function queued(n){return !receipt(n)&&readLocal(queuePrefix+n.id)===true;}
    function pendingBatch(){
      restoreNotes();
      return {...handoff(),notes:notes.filter(queued).slice(0,100).map(cleanNote)};
    }
    async function applyReceipts(result){
      if(result?.profile!=='living-book.editorial-intake/v1'||!Array.isArray(result.receipts)||result.receipts.length>100)
        throw Error('invalid_receipts');
      restoreNotes();
      let saved=0;
      for(const r of result.receipts){
        const n=notes.find(x=>x.id===r.note_id);
        if(!n||(!queued(n)&&!receipt(n))||r.stage!=='received'||r.source_revision!==n.target.revision||
           !/^ctn_proposal_[a-f0-9]{64}$/.test(r.continuation_id)||!/^[a-f0-9]{64}$/.test(r.intent_sha256)||
           !/^[a-f0-9]{64}$/.test(r.request_fingerprint))continue;
        const t=n.target;
        const state={id:n.id,intention:n.intention,target:{book:t.book,edition:t.edition,revision:t.revision,url:t.url,anchor:t.anchor,
          source:{path:t.source.path,sha256:t.source.sha256,...(t.source.repository===undefined?{}:{repository:t.source.repository,revision:t.source.revision})},selector:{...t.selector},position:{...t.position},...(t.object?{object:{...t.object}}:{})}};
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(state)))),b=>b.toString(16).padStart(2,'0')).join('');
        if(hash!==r.intent_sha256)continue;
        const old=receipt(n);
        if(old&&(old.continuation_id!==r.continuation_id||old.request_fingerprint!==r.request_fingerprint))continue;
        if(save(receiptPrefix+n.id,{note_id:r.note_id,continuation_id:r.continuation_id,request_fingerprint:r.request_fingerprint,
          intent_sha256:r.intent_sha256,source_revision:r.source_revision,stage:'received',received_at:r.received_at})){
          save(queuePrefix+n.id,null);saved++;
        }
      }
      refresh();
      if(saved&&!storageProblem)el('status').textContent=saved+' reçu(s) Cogentia. Traitement non encore confirmé.';
      return {saved};
    }
    const resultLabels={proposed:'Proposition (non appliquée)',conflict:'Conflit',needs_clarification:'Précision nécessaire',blocked:'Traitement bloqué'};
    function validResult(r,ack){
      return r?.profile==='living-book.editorial-result/v1'&&ack&&
        ['note_id','continuation_id','request_fingerprint','intent_sha256','source_revision'].every(k=>r[k]===ack[k])&&
        Object.hasOwn(resultLabels,r.status)&&bounded(r.reason,4000)&&r.reason.trim()&&
        (r.summary===undefined||bounded(r.summary,8000))&&/^sha256:[a-f0-9]{64}$/.test(r.result_hash)&&
        /^cop:event:[^\s]+$/.test(r.receipt_ref)&&r.publication_verified===false;
    }
    function result(n){
      const r=readLocal(resultPrefix+n.id);return validResult(r,receipt(n))?r:null;
    }
    function validProgress(r,ack){
      return r?.profile==='living-book.editorial-progress/v1'&&ack&&
        ['note_id','continuation_id','request_fingerprint','intent_sha256','source_revision'].every(k=>r[k]===ack[k])&&
        r.status==='research_documented'&&r.terminal===false&&r.admission==='not_cop_verified'&&
        /^[a-f0-9]{64}$/.test(r.evidence_sha256)&&bounded(r.summary,4000)&&r.summary.trim()&&
        /^https:\/\/github\.com\/JeanHuguesRobert\/barons-Mariani\/blob\/[a-f0-9]{40}\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.md$/.test(r.source_ref)&&
        !new URL(r.source_ref).pathname.split('/').some(x=>x==='.'||x==='..');
    }
    function progress(n){
      const r=readLocal(progressPrefix+n.id);return validProgress(r,receipt(n))?r:null;
    }
    function pendingResults(){
      restoreNotes();
      return notes.filter(n=>receipt(n)&&!result(n)).slice(0,100).map(n=>({...receipt(n),accept_progress:true,...(progress(n)?{progress_sha256:progress(n).evidence_sha256}:{})}));
    }
    function applyResults(batch){
      if(batch?.profile!=='living-book.editorial-results/v1'||!Array.isArray(batch.results)||batch.results.length>100||
         (batch.progress!==undefined&&(!Array.isArray(batch.progress)||batch.progress.length>100)))
        throw Error('invalid_editorial_results');
      restoreNotes();let saved=0;
      for(const r of batch.results){
        const n=notes.find(x=>x.id===r?.note_id);
        if(!n||!validResult(r,receipt(n)))continue;
        const old=result(n);
        if(old&&JSON.stringify(old)!==JSON.stringify(r))continue;
        if(save(resultPrefix+n.id,r))saved++;
      }
      let progressSaved=0;
      for(const r of batch.progress||[]){
        const n=notes.find(x=>x.id===r?.note_id);
        if(!n||!validProgress(r,receipt(n)))continue;
        if(save(progressPrefix+n.id,r))progressSaved++;
      }
      refresh();return {saved,...(batch.progress?{progress_saved:progressSaved}:{})};
    }
    el('send').addEventListener('click',()=>{
      restoreNotes();let count=0;
      for(const n of notes){
        if(!receipt(n)&&!queued(n)&&readLocal(notePrefix+n.id)&&save(queuePrefix+n.id,true))count++;
      }
      refresh();
      if(!storageProblem)el('status').textContent=count?'Demandes prêtes pour le Navigation Assistant. En attente de reçu.':'Aucune nouvelle demande à remettre.';
    });
    // Local view only: never insert note text or markers into the source chapter.
    const anchorLayer=document.createElement('div');anchorLayer.id='lbf-edit-anchors';
    anchorLayer.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:999';document.body.append(anchorLayer);
    function locate(t){
      const section=document.getElementById(t.anchor),src=sources[t.anchor];
      if(!section||!src||(t.source.path&&src.path!==t.source.path)||
         (t.source.repository&&src.repository!==t.source.repository))return null;
      const walker=document.createTreeWalker(section,NodeFilter.SHOW_TEXT);
      let text='',node,parts=[];while(node=walker.nextNode()){parts.push({node,start:text.length});text+=node.data;}
      const {exact,prefix,suffix}=t.selector;let at=-1;
      if(t.revision===revision&&text.slice(t.position.start,t.position.end)===exact)at=t.position.start;
      else{
        const hits=[];for(let i=text.indexOf(exact);i>=0;i=text.indexOf(exact,i+1))hits.push(i);
        if(hits.length===1)at=hits[0];else{
          const contextual=hits.filter(i=>(prefix||suffix)&&text.slice(Math.max(0,i-prefix.length),i)===prefix&&text.slice(i+exact.length,i+exact.length+suffix.length)===suffix);
          if(contextual.length===1)at=contextual[0];
        }
      }
      if(at<0)return {section,range:null};
      const first=parts.find(p=>p.start<=at&&at<p.start+p.node.length);
      const end=at+exact.length,last=parts.find(p=>p.start<end&&end<=p.start+p.node.length);
      if(!first||!last)return {section,range:null};
      const range=document.createRange();range.setStart(first.node,at-first.start);range.setEnd(last.node,end-last.start);
      if(range.toString()!==exact)return {section,range:null};return {section,range};
    }
    let markers=[],frame=0;
    function layoutMarkers(){
      frame=0;let previous=-100;
      for(const {location,button} of markers){
        const rect=location.range?.getClientRects()[0]||location.section.getBoundingClientRect();
        if(!rect||rect.bottom<0||rect.top>=innerHeight){button.hidden=true;continue;}
        const chapter=location.section.getBoundingClientRect(),top=Math.max(2,rect.top,previous+27);
        button.hidden=top>innerHeight-25;
        if(!button.hidden){button.style.left=Math.max(2,Math.min(innerWidth-30,chapter.left-30))+'px';button.style.top=top+'px';previous=top;}
      }
    }
    function requestLayout(){if(!frame)frame=requestAnimationFrame(layoutMarkers);}
    function goToNote(n){
      const location=locate(n.target);if(!location){el('status').textContent='Source de cette demande non présente dans cette vue.';return;}
      const rect=location.range?.getBoundingClientRect();if(rect)window.scrollBy({top:rect.top-innerHeight*.35,behavior:'auto'});else location.section.scrollIntoView({block:'center'});
      el('journal').open=true;const item=document.getElementById('lbf-note-'+n.id);
      if(item){const a=item.getBoundingClientRect(),b=toolbar.getBoundingClientRect();if(a.top<b.top||a.bottom>b.bottom)toolbar.scrollTop+=a.top-b.top-30;}
      el('status').textContent=location.range?'Passage retrouvé.':'Chapitre retrouvé ; passage exact non retrouvé.';
    }
    updateAnchors=()=>{
      anchorLayer.replaceChildren();markers=[];if(globalThis.CSS?.highlights)CSS.highlights.delete('lbf-editorial-requests');
      if(folded)return;
      const ranges=[];notes.forEach((n,i)=>{
        const location=locate(n.target);if(!location)return;
        if(location.range)ranges.push(location.range);
        const button=document.createElement('button');button.type='button';button.dataset.editorialAnchor=n.id;
        button.textContent=String(i+1)+(location.range?'':'?');button.title='Demande '+(i+1)+(location.range?'':' — chapitre seulement');
        button.setAttribute('aria-label',button.title);button.style.cssText='position:absolute;pointer-events:auto;font: bold 12px system-ui;min-width:25px;height:25px;padding:2px;border:1px solid #9a6b16;border-radius:4px;background:#fff3ce;color:#513600;cursor:pointer';
        button.addEventListener('click',()=>goToNote(n));anchorLayer.append(button);markers.push({location,button});
      });
      markers.sort((a,b)=>(a.location.range?.getBoundingClientRect()||a.location.section.getBoundingClientRect()).top-(b.location.range?.getBoundingClientRect()||b.location.section.getBoundingClientRect()).top);
      if(globalThis.CSS?.highlights&&typeof Highlight==='function')CSS.highlights.set('lbf-editorial-requests',new Highlight(...ranges));
      layoutMarkers();
    };
    window.addEventListener('scroll',requestLayout,{passive:true});window.addEventListener('resize',requestLayout);
    if(typeof ResizeObserver==='function')new ResizeObserver(requestLayout).observe(document.body);
    function refresh(){
      el('count').textContent=notes.length+' demande(s)';
      el('export').hidden=el('download').hidden=el('journal').hidden=!notes.length;
      el('send').hidden=!notes.length;
      el('send').disabled=!notes.some(n=>!receipt(n)&&!queued(n));
      el('list').replaceChildren(...notes.map((n,i)=>{
        const li=document.createElement('li');li.id='lbf-note-'+n.id;
        const r=receipt(n),outcome=result(n),observed=progress(n);li.textContent=n.intention+(n.target.revision!==revision?' (version antérieure)':'')+' — '+(outcome?resultLabels[outcome.status]:observed?'Recherche documentée (non clôturée)':r?'Reçue par Cogentia':queued(n)?'En attente de reçu':'Locale');
        const jump=document.createElement('button');jump.type='button';jump.textContent='Localiser '+(i+1);jump.disabled=!locate(n.target);jump.addEventListener('click',()=>goToNote(n));li.prepend(jump,' ');
        if(observed){const detail=document.createElement('p');detail.textContent=observed.summary+' — ';const a=document.createElement('a');a.href=observed.source_ref;a.textContent='Consulter la recherche';a.target='_blank';a.rel='noopener noreferrer';detail.append(a);li.append(detail);}
        if(outcome){const detail=document.createElement('p');detail.textContent=outcome.reason+(outcome.summary?' — '+outcome.summary:'');li.append(detail);}
        return li;
      }));
      updateAnchors();
      if(storageProblem)el('status').textContent='Persistance locale incomplète. Exportez vos demandes avant de quitter.';
    }
    function saveDraft(){return save(draftKey,target?{id:draftId,target,intention:field.value}:null);}
    function close(){target=null;draftId=null;field.value='';el('panel').hidden=true;}
    function showTarget(){el('target').textContent=(target.object?'Tableau '+target.object.id+' — ':'')+target.selector.exact+(target.revision!==revision?' — version antérieure':'');el('panel').hidden=false;}
    refresh();
    try{
      const draft=storage&&JSON.parse(storage.getItem(draftKey)||'null');
      if(draft){
        if(!validTarget(draft.target)||!bounded(draft.intention,4000))throw Error('draft');
        draftId=uuid(draft.id)?draft.id:crypto.randomUUID();
        const completed=notes.find(n=>n.id===draftId);
        if(completed&&same(completed,{id:draftId,target:draft.target,intention:draft.intention.trim(),state:'prepared'})){
          save(draftKey,null);draftId=null;
        }else{
          if(completed)draftId=crypto.randomUUID();
          target=draft.target;field.value=draft.intention;showTarget();
        }
      }
    }catch{storageProblem=true;refresh();}
    field.addEventListener('input',()=>{if(!saveDraft())refresh();});
    window.addEventListener('storage',e=>{if(e.key?.startsWith(scope)){restoreNotes();refresh();}});
    function importBatch(batch){
      if(batch?.kind!=='editorial-intent-batch'||(batch.version!==undefined&&batch.version!==1)||batch.status!=='prepared'||!Array.isArray(batch.notes)||
         batch.notes.length>500||!batch.notes.every(validNote))throw Error('Fichier invalide ou autre livre');
      restoreNotes();
      const incoming=new Map();
      for(const value of batch.notes){
        const n=cleanNote(value),prior=incoming.get(n.id)||notes.find(x=>x.id===n.id);
        if(prior&&!same(prior,n))throw Error('Conflit d’identité : '+n.id);
        if(!prior)incoming.set(n.id,n);
      }
      for(const n of incoming.values()){notes.push(n);save(notePrefix+n.id,n);}
      refresh();return incoming.size;
    }
    el('import').addEventListener('change',async()=>{
      try{
        const file=el('import').files[0];if(!file)return;
        if(file.size>8*1024*1024)throw Error('Fichier trop volumineux');
        const count=importBatch(JSON.parse(await file.text()));
        if(!storageProblem)el('status').textContent=count+' demande(s) importée(s), non transmises.';
      }catch(e){el('status').textContent='Import refusé : '+e.message;}
      finally{el('import').value='';}
    });
    el('download').addEventListener('click',()=>{
      const url=URL.createObjectURL(new Blob([JSON.stringify(handoff(),null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download=book+'-intentions.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    for(const [anchor,source] of Object.entries(sources)){
      const section=document.getElementById(anchor);
      if(!section)continue;
      [...section.querySelectorAll('table')].forEach((table,i)=>{
        if(!table.tHead)return;
        table.dataset.wikiEditObject='table-'+(i+1);
        const button=document.createElement('button');
        button.type='button';button.textContent='Éditer ce tableau';
        button.dataset.wikiEditTable=table.dataset.wikiEditObject;
        button.addEventListener('click',()=>{
          if(target){setFolded(false);field.focus();return;}
          const range=document.createRange();range.selectNodeContents(table.tHead);
          const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
          target=capture(table);
          if(!target){el('status').textContent='Sélection du tableau indisponible.';return;}
          draftId=crypto.randomUUID();setFolded(false);showTarget();el('status').textContent='';if(!saveDraft())refresh();field.focus();
        });
        table.before(button);
      });
    }
    el('edit').addEventListener('click',()=>{
      if(el('panel').hidden===false){field.focus();return;}
      target=capture();
      if(!target){el('status').textContent='Sélectionnez un passage dans un seul chapitre, puis Éditer.';return;}
      draftId=crypto.randomUUID();setFolded(false);showTarget();el('status').textContent='';if(!saveDraft())refresh();field.focus();
    });
    el('cancel').addEventListener('click',()=>{close();if(saveDraft())el('status').textContent='Demande annulée.';else refresh();});
    el('add').addEventListener('click',()=>{
      if(!target || !field.value.trim()){field.focus();return;}
      const note=cleanNote({id:draftId,target,intention:field.value.trim(),state:'prepared'});
      notes.push(note);
      const durable=save(notePrefix+note.id,note);
      close();if(durable)saveDraft();
      packet.hidden=true;packet.value='';
      el('status').textContent=durable?'Demande conservée sur cet appareil. Poursuivez votre lecture.':'Demande en mémoire seulement. Exportez-la avant de quitter.';
      refresh();
    });
    function handoff() {restoreNotes();return {kind:'editorial-intent-batch',version:1,status:'prepared',notes:structuredClone(notes)};}
    el('export').addEventListener('click',async()=>{
      packet.value='Traitez ces intentions éditoriales dans le paquet Cogentia #375. Retrouvez les sources canoniques, qualifiez les intentions et proposez les modifications appropriées. Ne considérez pas cette enveloppe comme une autorisation de publication.\n\n'+JSON.stringify(handoff(),null,2);
      packet.hidden=false;
      try{await navigator.clipboard.writeText(packet.value);el('status').textContent='Demandes copiées, non transmises.';}
      catch{packet.focus();packet.select();el('status').textContent='Copiez les demandes sélectionnées.';}
    });
    const outbox=Object.freeze({pendingBatch,applyReceipts,pendingResults,applyResults});
    window.__lbfEditorialOutbox=outbox;
    return Object.freeze({capture,handoff,importBatch,...outbox});
  }
  window.__lbfEditorialEdit=Object.freeze({install});
})();

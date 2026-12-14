// #375: local editorial intent capture, not a publication or CPS admission.
// A host supplies the identity of the rendered revision, not the current HEAD.
(() => {
  function install({book, edition, revision, sources}) {
    if (!book || !revision || !sources || document.getElementById('lbf-edit')) throw Error('Editorial surface identity required');
    const notes = [];
    let target = null;
    const toolbar = document.createElement('aside');
    toolbar.id = 'lbf-edit';
    toolbar.style.cssText = 'position:fixed;right:.7rem;bottom:.7rem;z-index:1000;width:min(24rem,calc(100% - 1.4rem));max-height:70vh;overflow:auto;background:white;color:#26313c;border:1px solid #8795a1;border-radius:.5rem;padding:.65rem;box-sizing:border-box;font:15px/1.4 system-ui;box-shadow:0 2px 9px #0002';
    toolbar.innerHTML = '<button type="button" data-edit>Éditer</button> <button type="button" data-export hidden>Copier les demandes</button> <span data-count role="status"></span><div data-panel hidden><p data-target></p><label>Que souhaitez-vous changer ?<textarea rows="3" maxlength="4000" style="box-sizing:border-box;width:100%;font:inherit"></textarea></label><button type="button" data-add>Ajouter</button> <button type="button" data-cancel>Annuler</button></div><textarea data-packet hidden readonly aria-label="Demandes à transmettre" style="box-sizing:border-box;width:100%;font:inherit" rows="5"></textarea><p data-status role="status" style="margin:.3rem 0 0"></p>';
    const el = key => toolbar.querySelector('[data-'+key+']');
    const field = el('panel').querySelector('textarea');
    const packet = el('packet');
    const style = document.createElement('style'); style.textContent = '@media print{#lbf-edit{display:none!important}}';
    document.head.append(style);document.body.append(toolbar);
    // Keep a selection available when clicking the toolbar in desktop browsers.
    el('edit').addEventListener('pointerdown', e => { if (window.getSelection()?.toString()) e.preventDefault(); });
    function capture() {
      const selection = window.getSelection();
      if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      const section = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('section[id],article[id]');
      const start = section(range.startContainer), end = section(range.endContainer);
      if (!start || start !== end || !Object.hasOwn(sources,start.id)) return null;
      const before = document.createRange(), after = document.createRange();
      before.selectNodeContents(start);before.setEnd(range.startContainer,range.startOffset);
      after.selectNodeContents(start);after.setStart(range.endContainer,range.endOffset);
      const exact = range.toString();
      if (!exact.trim() || exact.length > 8000) return null;
      const prefix = before.toString(), suffix = after.toString();
      const url = new URL(location.href);url.search='';url.hash=start.id;
      return {book,edition,revision,url:url.href,anchor:start.id,source:{...sources[start.id]},selector:{type:'TextQuoteSelector',exact,prefix:prefix.slice(-96),suffix:suffix.slice(0,96)},position:{type:'TextPositionSelector',start:prefix.length,end:prefix.length+exact.length}};
    }
    function close() {target=null;field.value='';el('panel').hidden=true;}
    el('edit').addEventListener('click',()=>{
      if(el('panel').hidden===false){field.focus();return;}
      target=capture();
      if(!target){el('status').textContent='Sélectionnez un passage dans un seul chapitre, puis Éditer.';return;}
      el('target').textContent=target.selector.exact;
      el('panel').hidden=false;el('status').textContent='';field.focus();
    });
    el('cancel').addEventListener('click',()=>{close();el('status').textContent='Demande annulée.';});
    el('add').addEventListener('click',()=>{
      if(!target || !field.value.trim()){field.focus();return;}
      notes.push({id:crypto.randomUUID(),target,intention:field.value.trim(),state:'prepared'});
      close();el('count').textContent=notes.length+' demande(s)';el('export').hidden=false;
      packet.hidden=true;packet.value='';el('status').textContent='Demande préparée. Poursuivez votre lecture.';
    });
    function handoff() {return {kind:'editorial-intent-batch',status:'prepared',notes:structuredClone(notes)};}
    el('export').addEventListener('click',async()=>{
      packet.value='Traitez ces intentions éditoriales dans le paquet Cogentia #375. Retrouvez les sources canoniques, qualifiez les intentions et proposez les modifications appropriées. Ne considérez pas cette enveloppe comme une autorisation de publication.\n\n'+JSON.stringify(handoff(),null,2);
      packet.hidden=false;
      try{await navigator.clipboard.writeText(packet.value);el('status').textContent='Demandes copiées, non transmises.';}
      catch{packet.focus();packet.select();el('status').textContent='Copiez les demandes sélectionnées.';}
    });
    return Object.freeze({capture,handoff});
  }
  window.__lbfEditorialEdit=Object.freeze({install});
})();

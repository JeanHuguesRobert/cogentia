// Generic, bounded control semantics. Never read an input's value.
export function describeControl(node) {
 if(!node?.isConnected||!node.ownerDocument)return null;
 const attr=name=>node.getAttribute(name);
 const tag=node.tagName?.toLowerCase(),role=attr('role')||(tag==='button'?'button':'');
 if(!['button','menuitem'].includes(role))return null;
 const doc=node.ownerDocument;
 const labelByIds=(attr('aria-labelledby')||'').split(/\s+/).filter(Boolean)
  .map(id=>doc.getElementById(id)?.innerText||'').join(' ').trim();
 const label=String(labelByIds||attr('aria-label')||node.innerText||attr('title')||'').replace(/\s+/g,' ').trim();
 if(!label||label.length>160)return null;
 const style=doc.defaultView?.getComputedStyle(node);
 const visible=!!node.getClientRects().length&&style?.visibility!=='hidden'&&style?.visibility!=='collapse'&&
  style?.display!=='none'&&!node.closest('[hidden],[inert],[aria-hidden="true"]');
 const disabled=node.disabled===true||!!node.closest('[aria-disabled="true"],:disabled');
 return {role,label,visible,disabled};
}

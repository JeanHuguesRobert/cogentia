// Canonical Substack editor recognition. This supplies semantic roles only;
// authority remains with the generic browser.form.fill capability and COP.
export function editorRole(node) {
  const doc=node?.ownerDocument;
  const loc=doc?.location;
  if (!loc || loc.protocol !== 'https:' || !/^[a-z0-9-]+\.substack\.com$/.test(loc.hostname) ||
      !/^\/publish\/post\/[1-9][0-9]*$/.test(loc.pathname)) return null;

  if (node.matches?.('input[type="text"]')) {
    const inputs=[...doc.querySelectorAll('input[type="text"]')].filter(n=>n.getClientRects?.().length);
    if (inputs.length===1 && inputs[0]===node) return 'substack.article.title';
  }

  if (node.matches?.('textarea')) {
    const placeholder=node.getAttribute?.('placeholder') || '';
    const aria=node.getAttribute?.('aria-label') || '';
    if (/^Add a subtitle…$/i.test(placeholder) || /^Description$/i.test(aria)) return 'substack.article.subtitle';
  }

  if (node.matches?.('[role="textbox"][contenteditable="true"]')) {
    const editors=[...doc.querySelectorAll('[role="textbox"][contenteditable="true"]')]
      .filter(n=>n.getClientRects?.().length);
    if (editors.length===1 && editors[0]===node) return 'substack.article.body';
  }
  return null;
}

// No special editor-context semantics yet. The generic UID/document-epoch
// binding is already sufficient for bounded field operations.
export function editorContext() { return null; }

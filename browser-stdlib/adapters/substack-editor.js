// Canonical Substack editor recognition. This supplies semantic roles only;
// authority remains with the generic browser.form.fill capability and COP.
export function editorRole(node) {
  const doc=node?.ownerDocument;
  const loc=doc?.location;
  if (!loc || loc.protocol !== 'https:' || !/^[a-z0-9-]+\.substack\.com$/.test(loc.hostname)) return null;
  // Substack is a SPA: the browser target retains /publish/post/<id>, while
  // the live document can temporarily expose '/' in document.location.
  // Identify the editor from its observed DOM markers rather than relying on
  // the transient pathname.

  if (node.matches?.('textarea#post-title[aria-label="title"]')) {
    const titles=[...doc.querySelectorAll('textarea#post-title[aria-label="title"]')].filter(n=>n.getClientRects?.().length);
    if (titles.length===1 && titles[0]===node) return 'substack.article.title';
  }

  if (node.matches?.('textarea')) {
    const placeholder=node.getAttribute?.('placeholder') || '';
    if (/^Add a subtitle…$/i.test(placeholder)) return 'substack.article.subtitle';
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

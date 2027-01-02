// Shared Knowledge Mesh extraction; generated reverse links are never original edges.
export function extractMarkdownLinks(raw, { includeAuto = false } = {}) {
  const text = stripFencedCode(includeAuto ? raw : stripAutoSections(raw));
  const links = [];
  const re = /\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(text))) {
    let url;
    try { url = decodeURIComponent(m[1]).split("#")[0]; } catch { continue; }
    if (!url || /^mailto:/i.test(url)) continue;
    if (!/\.md$/i.test(url) && !/\.md\?/i.test(url) && !/\/blob\/[^/]+\/.+\.md$/i.test(url)) continue;
    links.push({ url });
  }
  return links;
}

export function stripAutoSections(raw) {
  return normalizeAutoMarkers(String(raw)).replace(autoSectionGlobalRegex(), "");
}

export function normalizeAutoMarkers(raw) {
  return String(raw).replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    .replace(/^#{1,6}\s*(<!--\s*(?:BEGIN|END)_AUTO:\s*[A-Za-z0-9_-]+\s*-->)\s*$/gm, "$1");
}

export function autoSectionGlobalRegex() {
  return /^\s*<!--\s*BEGIN_AUTO:\s*([A-Za-z0-9_-]+)\s*-->\s*$\r?\n?[\s\S]*?^\s*<!--\s*END_AUTO:\s*\1\s*-->\s*$/gm;
}

function stripFencedCode(raw) {
  return raw.replace(/```[\s\S]*?```/g, "");
}

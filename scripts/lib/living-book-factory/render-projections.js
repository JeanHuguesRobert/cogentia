/**
 * Living Book Factory — Projections Renderer
 * Generates the "en préparation" versions: HTML, PDF, and EPUB.
 * Enforces the invariant: Working projections are distinct from frozen editions.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as jsYaml from 'js-yaml';
import { marked, Renderer } from 'marked';
import { loadManifest } from './manifest.js';
import { editorialSource, editorialSurface } from './editorial-surface.mjs';
import { renderLivingBookPdf } from './pdf-book-renderer.js';
import { renderLivingBookEpub } from './epub-renderer.js';
import { loadWorkingSelection } from './projection-selection.js';
import { loadLivingTract, tractHtml, detachedTract } from './living-tract.js';

function repositoryContext(projectDir) {
  try {
    const root = execFileSync('git', ['-C', projectDir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    const remote = execFileSync('git', ['-C', projectDir, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
    const match = remote.match(/^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/);
    if (!match) return null;
    return { root: fs.realpathSync(root), repo: match[1] };
  } catch {
    return null;
  }
}

function resolveSourceLink(raw, chapterFile, siteDir, context, warnings) {
  if (!raw.startsWith('../') && !raw.startsWith('./')) return raw;
  const [relative, suffix = ''] = raw.split(/(?=[?#])/, 2);
  const candidate = path.resolve(path.dirname(chapterFile), relative);
  const target = fs.existsSync(candidate) ? fs.realpathSync(candidate) : candidate;
  const canonicalSiteDir = fs.existsSync(siteDir) ? fs.realpathSync(siteDir) : siteDir;
  // Existing site-local references stay local. Chapter links to non-site files
  // can only become GitHub links if the actual source exists in the same repo.
  if (target.startsWith(canonicalSiteDir + path.sep) && fs.existsSync(target)) {
    return path.relative(canonicalSiteDir, target).split(path.sep).join('/') + suffix;
  }
  if (context && target.startsWith(context.root + path.sep) && fs.existsSync(target) && fs.statSync(target).isFile()) {
    // Only repository-tracked sources have stable GitHub blob references.
    const sourceRel = path.relative(context.root, target);
    try {
      execFileSync('git', ['-C', context.root, 'ls-files', '--error-unmatch', '--', sourceRel], { stdio: 'ignore' });
    } catch {
      warnings.push({ chapter: path.basename(chapterFile), href: raw, reason: 'source_not_tracked' });
      return raw;
    }
    const rel = path.relative(context.root, target).split(path.sep).map(encodeURIComponent).join('/');
    return 'https://github.com/' + context.repo + '/blob/main/' + rel + suffix;
  }
  warnings.push({ chapter: path.basename(chapterFile), href: raw, reason: 'unresolved_source_reference' });
  return raw;
}

function markdownToSimpleHtml(md, resolveLink = href => href) {
  let html = md;

  // Escape basic XML chars first
  html = html
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Code blocks ``` ... ```
  html = html.replace(/```([a-z]*)\n([\s\S]*?)```/g, (match, lang, code) => {
    return `<pre><code class="language-${lang}">${code.trim()}</code></pre>`;
  });

  // Inline code `...`
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Headings # ...
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Blockquotes > ...
  html = html.replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>');

  // Bold & Italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Links [text](url)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => '<a href="' + resolveLink(href) + '">' + label + '</a>');

  // Unordered Lists
  html = html.replace(/^\s*[-*]\s+(.*$)/gim, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\s*)+/g, '<ul>$&</ul>');

  // Tables | ... |
  const lines = html.split('\n');
  const tableLines = [];
  let inTable = false;
  const processedLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('|') && line.endsWith('|')) {
      if (!inTable) inTable = true;
      tableLines.push(line);
    } else {
      if (inTable) {
        processedLines.push(renderTableHtml(tableLines));
        tableLines.length = 0;
        inTable = false;
      }
      processedLines.push(lines[i]);
    }
  }
  if (inTable) {
    processedLines.push(renderTableHtml(tableLines));
  }
  html = processedLines.join('\n');

  // Paragraphs
  const paragraphs = html.split(/\n\s*\n/);
  html = paragraphs.map(p => {
    const trimmed = p.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('<h') || trimmed.startsWith('<pre') || trimmed.startsWith('<ul') ||
        trimmed.startsWith('<blockquote') || trimmed.startsWith('<table') || trimmed.startsWith('<div')) {
      return trimmed;
    }
    return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
  }).filter(Boolean).join('\n');

  return html;
}

// EPUB requires well-formed XHTML, not merely browser-tolerated HTML.
// Keep raw Markdown HTML inert, and reuse the canonical source-link resolver.
function markdownToPublicXhtml(md, resolveLink) {
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const renderer = new Renderer();
  renderer.html = token => escape(token.text);
  renderer.link = function(token) {
    const label = this.parser.parseInline(token.tokens);
    const href = resolveLink(token.href);
    return /^(https?:\/\/|mailto:|#)/i.test(href) ? '<a href="' + escape(href) + '">' + label + '</a>' : label;
  };
  renderer.image = token => escape(token.text);
  renderer.br = () => '<br/>';
  renderer.hr = () => '<hr/>';
  // Marked emits void inputs for task-list checkboxes. Keep them textual in
  // the portable document instead of introducing a form control in EPUB.
  renderer.checkbox = token => token.checked ? '[x] ' : '[ ] ';
  return marked.parse(md, { renderer, async: false });
}

function renderTableHtml(lines) {
  if (lines.length < 2) return lines.join('\n');
  const header = lines[0].split('|').slice(1, -1).map(c => `<th>${c.trim()}</th>`).join('');
  const rows = [];

  for (let i = 2; i < lines.length; i++) {
    const cells = lines[i].split('|').slice(1, -1).map(c => `<td>${c.trim()}</td>`).join('');
    rows.push(`<tr>${cells}</tr>`);
  }

  return `<table class="content-table">
  <thead><tr>${header}</tr></thead>
  <tbody>${rows.join('\n')}</tbody>
</table>`;
}

/**
 * Reuse the navigation authored for the site instead of imposing generic links.
 * Accept only the first site header/nav pair; if absent, retain the Factory default.
 */
function existingSiteNavigation(siteDir) {
  const indexPath = path.join(siteDir, 'index.html');
  if (!fs.existsSync(indexPath)) return null;
  const html = fs.readFileSync(indexPath, 'utf8');
  const header = html.match(/<header\b[^>]*class=["'][^"']*\bsite\b[^"']*["'][^>]*>[\s\S]*?<\/header>/i);
  if (!header) return null;
  // Book is not the current index page. Make its active state explicit.
  return header[0].replace(/(<a\b[^>]*href=["'])([^"']+)(["'][^>]*)(>)/gi, (tag, start, href, rest, close) => {
    const isBook = href === 'book.html' || href === './book.html';
    const attributes = rest.replace(/\saria-current=["'][^"']*["']/gi, '');
    return start + href + attributes + (isBook ? ' aria-current="page"' : '') + close;
  });
}

// Explicit proof-only input. Never run a project recipe or download an asset
// implicitly during the ordinary publication build. The materialization
// receipt binds the derived cover to the versioned descriptions and hashes.
function loadProofCover(projectDir, bookId, receiptPath) {
  const root=fs.realpathSync(path.join(projectDir,'press','cover'));
  if (!root.startsWith(fs.realpathSync(projectDir)+path.sep)) throw Error('Cover sources outside project');
  const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
  const names=['iconography.json','cover.html','materialize.py'];
  const files=names.map(n=>path.join(root,n));
  for (const f of files) if (!fs.realpathSync(f).startsWith(root+path.sep)) throw Error('Cover source outside admitted directory');
  const manifest=JSON.parse(fs.readFileSync(files[0],'utf8'));
  const r=JSON.parse(fs.readFileSync(receiptPath,'utf8'));
  if(manifest.schema!=='living-book.iconography/v1'||manifest.book_id!==bookId||
      r.schema!=='living-book.cover-materialization/v1'||r.book_id!==bookId||
      r.format!=='A5'||r.state!=='working-proof'||r.output?.file!=='cover-print.jpg')
    throw Error('Invalid working cover materialization identity');
  if (Object.keys(r.inputs||{}).sort().join(',')!==names.slice().sort().join(',')||
      names.some((n,i)=>r.inputs[n]!==digest(fs.readFileSync(files[i]))))
    throw Error('Cover recipe or manifest changed since materialization');
  const assets=manifest.assets;
  if (!Array.isArray(assets)||!assets.length||assets.length>8||
      new Set(assets.map(x=>x.id)).size!==assets.length||
      Object.keys(r.assets||{}).length!==assets.length||
      assets.some(a=>a.commercial_reuse!=='permitted'||!a.credit||!a.rights||!a.source_page||!a.license_url||
        !/^[0-9a-f]{64}$/.test(a.sha256)||r.assets[a.id]!==a.sha256))
    throw Error('Cover source identity or reuse qualification missing');
  const file=path.join(path.dirname(path.resolve(receiptPath)),r.output.file);
  const bytes=fs.readFileSync(file);
  if (bytes.length!==r.output.bytes||bytes.length>25*1024*1024||digest(bytes)!==r.output.sha256||
      !Array.isArray(r.output.pixels)||r.output.pixels[0]<1700||r.output.pixels[1]<2400)
    throw Error('Cover materialization content identity or resolution mismatch');
  return {bytes,files,credits:assets.map(a=>a.credit+' — '+a.rights+' — '+a.source_page+' — '+a.license_url),
    receipt:{schema:r.schema,inputs:r.inputs,assets:r.assets,output:r.output,environment:r.environment,equivalence:r.equivalence}};
}

export function renderLivingBookProjections(projectDirInput, options = {}) {
  let projectDir = path.resolve(projectDirInput);
  if (fs.existsSync(projectDir) && fs.statSync(projectDir).isFile()) {
    projectDir = path.dirname(projectDir);
  }

  let manifestPath = path.join(projectDir, 'living-book.yml');
  if (!fs.existsSync(manifestPath)) {
    manifestPath = path.join(projectDir, 'manifest.yml');
  }
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Cannot render projections: living-book.yml or manifest.yml not found in ${projectDir}`);
  }

  const { manifest } = loadManifest(manifestPath);
  const isolated = options.out !== undefined;
  const finalCandidate = options['final-candidate'] === true;
  if (options['final-candidate'] !== undefined && !finalCandidate) throw new Error('--final-candidate is a boolean flag');
  if (finalCandidate && !isolated) throw new Error('Final candidate requires isolated --out and --date');
  const pdfFormat=options['pdf-format']??'A4';
  const proof=options['pdf-format']!==undefined||options['cover-materialization']!==undefined;
  if (!['A4','A5'].includes(pdfFormat)) throw Error('Unsupported PDF proof format');
  if (proof && (!isolated||finalCandidate)) throw Error('Print proof requires isolated, non-final render');
  if (options['cover-materialization']!==undefined &&
      (pdfFormat!=='A5'||typeof options['cover-materialization']!=='string')) throw Error('Cover materialization requires A5 proof');

  let out;
  if (isolated) {
    if (typeof options.out !== 'string' || typeof options.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(options.date) || !Number.isFinite(Date.parse(options.date)) || new Date(options.date).toISOString().slice(0, 10) !== options.date) throw new Error('Isolated render requires --out <new_dir> and --date YYYY-MM-DD');
    out = path.resolve(options.out);
    if (fs.existsSync(out) || !fs.existsSync(path.dirname(out))) throw new Error('Isolated render output must be a new directory with existing parent');
    out = path.join(fs.realpathSync(path.dirname(out)), path.basename(out));
    const source = fs.realpathSync(projectDir);
    if (out === source || out.startsWith(source + path.sep)) throw new Error('Isolated render output must be outside source');
    if(proof) {
      const corpus=repositoryContext(source)?.root || source;
      if(out===corpus||out.startsWith(corpus+path.sep))throw Error('Print proof output must be outside Git checkout');
    }
  }


  const bookMeta = {
    id: manifest.book?.id || 'living-book',
    title: manifest.book?.title || 'Living Book',
    subtitle: manifest.book?.subtitle || '',
    author: manifest.institution?.editorial_director || 'Jean Hugues Noël Robert, baron Mariani',
    publisher: `${manifest.institution?.research_unit || 'Institut Mariani'} / ${manifest.institution?.publisher || 'C.O.R.S.I.C.A.'}`,
    language: manifest.book?.language || 'fr',
    date: isolated ? options.date : new Date().toISOString().split('T')[0]
  };

  // 1. Prefer a declared editorial selection, preserving the legacy default.
  const selection = loadWorkingSelection(projectDir, manifest);
  if (isolated && !selection) throw new Error('Isolated public render requires an explicit working selection');
  if (selection?.editionIdentity) bookMeta.editionIdentity = selection.editionIdentity;
  if (finalCandidate && !/^n[1-9][0-9]*$/.test(bookMeta.editionIdentity?.edition || '')) throw new Error('Final candidate requires a registered edition identity');
  bookMeta.finalCandidate = finalCandidate;
  const editionLabel = finalCandidate ? 'Édition ' + bookMeta.editionIdentity.edition.replace(/^n/, 'n°') + ' · ' + bookMeta.date : 'Projection de travail · En préparation';
  const tractConfig = manifest.book?.canonical_host ? loadLivingTract(projectDir, manifest, bookMeta.editionIdentity) : null;
  if (tractConfig) bookMeta.tract = tractConfig.tract;
  const cover=options['cover-materialization'] ? loadProofCover(projectDir,bookMeta.id,options['cover-materialization']) : null;
  const printProof=proof ? {format:pdfFormat,state:'working-proof',...(cover?{cover:cover.receipt}:{})} : null;
  const linkWarnings = [];
  const repoContext = repositoryContext(projectDir);
  const siteRoot = path.join(projectDir, 'site');
  let inputs;
  if (selection) {
    inputs = selection.sources;
  } else {
    let manuscriptDir = path.join(projectDir, 'manuscript');
    if (!fs.existsSync(manuscriptDir)) {
      throw new Error('manuscript directory not found: ' + manuscriptDir);
    }
    let files = fs.readdirSync(manuscriptDir)
      .filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort();
    if (files.length === 0) {
      for (const sub of ['n1', 'book', 'n4', 'v1']) {
        const candidate = path.join(manuscriptDir, sub);
        if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
          const subFiles = fs.readdirSync(candidate)
            .filter(f => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort();
          if (subFiles.length > 0) {
            manuscriptDir = candidate;
            files = subFiles;
            break;
          }
        }
      }
    }
    if (files.length === 0) {
      throw new Error('No manuscript chapters found in ' + manuscriptDir);
    }
    inputs = files.map(f => ({ absolute: path.join(manuscriptDir, f), part: 'Livre', declaredPath: f }));
  }

  const chapters = [];
  for (const source of inputs) {
    const fullPath = source.absolute;
    const f = path.basename(fullPath);
    const rawContent = fs.readFileSync(fullPath, 'utf8');
    let frontmatter = {};
    let body = rawContent;
    if (rawContent.startsWith('---')) {
      const end = rawContent.indexOf('---', 3);
      if (end !== -1) {
        try {
          frontmatter = jsYaml.load(rawContent.slice(3, end)) || {};
        } catch (e) {
          throw new Error('Malformed source frontmatter in ' + source.declaredPath + ': ' + e.message);
        }
        body = rawContent.slice(end + 3).trim();
      }
    }
    const baseTitle = frontmatter.title || f.replace(/^\d+-/, '').replace(/\.md$/, '').replace(/-/g, ' ');
    const title = source.part === 'Livre' ? baseTitle : source.part + ' — ' + baseTitle;
    const subtitle = frontmatter.subtitle || '';
    if (isolated && frontmatter.visibility !== 'public') throw new Error('Selected chapter requires explicit public visibility: ' + source.declaredPath);
    // Omit an identical opening heading only in the HTML reader, which adds its own header.
    const readerBody = body.replace(/^# +([^\n]+)(?:\n|$)/, (heading, text) =>
      text.trim() === baseTitle ? '' : heading);
    const htmlBody = (isolated ? markdownToPublicXhtml : markdownToSimpleHtml)(readerBody,
      href => resolveSourceLink(href, fullPath, siteRoot, repoContext, linkWarnings));
    chapters.push({
      file: source.declaredPath,
      absolute: fullPath,
      sourceAnchor: repoContext ? 'source-' + crypto.createHash('sha256').update(path.relative(repoContext.root, fullPath).split(path.sep).join('/')).digest('hex').slice(0,12) : null,
      part: source.part,
      sourceSha256: crypto.createHash('sha256').update(rawContent).digest('hex'),
      title, subtitle, frontmatter, rawBody: body, readerBody, htmlBody
    });
  }

  // Resolve the editable source map before writing any projection.
  let editSources=null;
  if (selection?.editorialEdit && !finalCandidate) {
    if (chapters.some(ch=>ch.frontmatter.visibility!=='public'))
      throw Error('EDIT requires an explicitly public working reader');
    editSources=Object.fromEntries(chapters.map((ch,i)=>['chapitre-'+(i+1),editorialSource(ch.absolute,ch.sourceSha256)]));
  }

  const detached = bookMeta.tract ? detachedTract(bookMeta.tract) : null;

  // Ensure directories
  if (isolated) fs.mkdirSync(out);
  const projDir = path.join(isolated ? out : projectDir, 'projections');
  const siteDir = path.join(isolated ? out : projectDir, 'site');
  if (!fs.existsSync(projDir)) fs.mkdirSync(projDir, { recursive: true });
  if (!fs.existsSync(siteDir)) fs.mkdirSync(siteDir, { recursive: true });

  if (detached) {
    for (const [name,bytes] of Object.entries(detached.files)) fs.writeFileSync(path.join(projDir,name),bytes);
  }

  // 2. Generate PDF
  const { pdfBuffer, sha256: pdfSha } = renderLivingBookPdf(bookMeta, chapters,{format:pdfFormat,coverJpeg:cover?.bytes,coverCredits:cover?.credits,coverPixels:cover?.receipt.output.pixels});
  const pdfProjPath = path.join(projDir, 'preview.pdf');
  const pdfSitePath = path.join(siteDir, 'book.pdf');
  fs.writeFileSync(pdfProjPath, pdfBuffer);
  fs.writeFileSync(pdfSitePath, pdfBuffer);

  // 3. Generate EPUB
  const { epubBuffer, sha256: epubSha } = renderLivingBookEpub(bookMeta, chapters);
  const epubProjPath = path.join(projDir, 'preview.epub');
  const epubSitePath = path.join(siteDir, 'book.epub');
  fs.writeFileSync(epubProjPath, epubBuffer);
  fs.writeFileSync(epubSitePath, epubBuffer);

  // 4. Generate HTML Standalone Preview
  const tocHtml = chapters.map((ch, idx) => `      <li><a href="#chapitre-${idx + 1}">${ch.title}</a>${ch.subtitle ? ` <span class="toc-sub">— ${ch.subtitle}</span>` : ''}</li>`).join('\n');

  const chaptersHtml = chapters.map((ch, idx) => `
    <article id="chapitre-${idx + 1}" class="chapter">
      <header class="chapter-header">
        ${(bookMeta.editionIdentity || (selection && ch.frontmatter.visibility === 'public')) && ch.sourceAnchor ? `<span id="${ch.sourceAnchor}"></span>` : ''}<p class="chapter-num">${bookMeta.editionIdentity ? ch.part + ' · ' : 'Chapitre '}${idx + 1}</p>
        <h2>${ch.title}</h2>
        ${ch.subtitle ? `<p class="chapter-sub"><em>${ch.subtitle}</em></p>` : ''}
      </header>
      <div class="chapter-content">
        ${ch.htmlBody}
      </div>
    </article>
  `).join('\n<hr class="chapter-sep"/>\n');

  let fullHtml = `<!doctype html>
<html lang="${bookMeta.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${bookMeta.title} — ${editionLabel}</title>
<link rel="stylesheet" href="../site/styles.css">
<style>
  body { max-width: 900px; margin: 0 auto; padding: 2rem 1.5rem; background: #faf9f6; }
  .book-cover { text-align: center; padding: 3rem 1rem 2rem; border-bottom: 2px solid #9e2a2b; margin-bottom: 3rem; }
  .book-cover h1 { font-size: 2.8rem; margin: 0.5rem 0; }
  .book-cover .sub { font-size: 1.3rem; color: #555; font-style: italic; }
  .downloads { background: #fff; border: 1px solid #e0ded9; padding: 1.25rem; border-radius: 6px; margin: 2rem 0; text-align: center; }
  .btn-download { display: inline-block; background: #9e2a2b; color: white; padding: 0.5rem 1rem; border-radius: 4px; text-decoration: none; font-weight: bold; margin: 0 0.5rem; }
  .btn-download:hover { background: #7c2122; }
  .chapter { margin: 3rem 0; background: #fff; padding: 2rem; border: 1px solid #e0ded9; border-radius: 6px; }
  .chapter-num { font-size: 0.85rem; text-transform: uppercase; color: #9e2a2b; font-weight: bold; letter-spacing: 0.05em; }
  .chapter-sub { color: #555; margin-bottom: 1.5rem; }
  .chapter-sep { border: none; height: 1px; background: #e0ded9; margin: 3rem 0; }
  .content-table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: 0.9rem; }
  .content-table th, .content-table td { border: 1px solid #ddd; padding: 0.5rem 0.75rem; text-align: left; }
  .content-table th { background: #f4f3ef; }
  @media print {
    .downloads, header.site { display: none; }
    .chapter { page-break-before: always; border: none; padding: 0; }
  }
</style>
</head>
<body>
  <div class="book-cover">
    <p class="pill">${finalCandidate ? editionLabel : editionLabel + " · Non gelée"}</p>
    <h1>${bookMeta.title}</h1>
    ${bookMeta.subtitle ? `<p class="sub">${bookMeta.subtitle}</p>` : ''}
    <p class="byline"><strong>${bookMeta.author}</strong> · ${bookMeta.publisher}</p>
    ${bookMeta.editionIdentity ? `<p>3Code de cette édition : <strong>${bookMeta.editionIdentity.code}</strong></p>` : ''}
    <p style="font-size:0.85rem;color:#777;">${finalCandidate ? 'Date d’édition' : 'Date de projection'} : ${bookMeta.date} · Licence CC BY-SA 4.0</p>
  </div>

  <div class="downloads">
    <p style="margin-top:0;"><strong>${finalCandidate ? 'Formats de cette édition :' : 'Formats téléchargeables en préparation :'}</strong></p>
    <a class="btn-download" href="preview.pdf" download>Télécharger PDF</a>
    <a class="btn-download" href="preview.epub" download>Télécharger EPUB</a>
    <a class="btn-download" href="../site/index.html" style="background:#555;">Retour au site</a>
  </div>

  <section class="call">
    <h3>Sommaire du manuscrit</h3>
    <ol style="line-height:1.8;">
${tocHtml}
    </ol>
  </section>

  <main>
${chaptersHtml}
  </main>

  ${bookMeta.tract ? tractHtml(bookMeta.tract) : ''}
  <footer style="margin-top:4rem;text-align:center;font-size:0.85rem;color:#666;border-top:1px solid #ddd;padding-top:1.5rem;">
    <p>${bookMeta.title} · ${bookMeta.publisher} · ${editionLabel} (HTML, PDF, EPUB générés)</p>
  </footer>
</body>
</html>`;

  fullHtml = fullHtml.replace(/^[ ]+$/gm, '');
  const htmlProjPath = path.join(projDir, 'preview.html');
  fs.writeFileSync(htmlProjPath, fullHtml, 'utf8');
  const htmlSha = crypto.createHash('sha256').update(fullHtml).digest('hex');

  const sourceSiteHeader = existingSiteNavigation(siteRoot);

  // 5. Update site/book.html with embedded reading view
  const siteBookPath = path.join(siteDir, 'book.html');
  let siteBookContent = `<!doctype html>
<html lang="${bookMeta.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${bookMeta.title} — Le Livre</title>
<link rel="stylesheet" href="styles.css">
<style>
  .chapter-box { background:#fff; border:1px solid var(--border); padding:1.5rem; border-radius:6px; margin:2rem 0; }
  .btn-download { display:inline-block; background:var(--accent); color:white; padding:0.4rem 0.8rem; border-radius:4px; text-decoration:none; font-size:0.9rem; font-weight:600; margin-right:0.5rem; }
  .btn-download:hover { background:#7c2122; }
</style>
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu</a>
${sourceSiteHeader || `<header class="site">
  <p class="mark"><a href="index.html">${bookMeta.title}</a></p>
  <nav aria-label="Navigation principale">
    <a href="index.html">Accueil</a>
    <a href="book.html" aria-current="page">Livre</a>
    <a href="magazine.html">Magazine</a>
    <a href="annexes.html">Annexes</a>
    <a href="contribuer.html">Contribuer</a>
    ${manifest.editorial?.guide !== false ? '<a href="guide.html">Guide</a>' : ''}
    <a href="mentions.html">Mentions</a>
  </nav>
</header>`}
<main id="contenu">
  <p class="pill">${editionLabel}</p>
  <h1>Le Livre — Synthèse durable</h1>
  ${bookMeta.subtitle ? `<p class="lede"><strong>${bookMeta.subtitle}</strong></p>` : ''}
  <p class="byline">Direction éditoriale : ${bookMeta.author} · ${bookMeta.publisher}</p>
  ${bookMeta.editionIdentity ? `<p>3Code de cette édition : <strong>${bookMeta.editionIdentity.code}</strong></p>` : ''}

  <div class="call" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
    <div>
      <h3 style="margin-top:0;">Télécharger le livre</h3>
      <p style="margin-bottom:0;">${finalCandidate ? editionLabel : "Version de travail"}</p>
    </div>
    <div>
      <a class="btn-download" href="book.pdf" download>Format PDF</a>
      <a class="btn-download" href="book.epub" download>Format EPUB</a>
      <a class="btn-download" href="index.html" style="background:#4a5568;">Retour à l’accueil</a>
    </div>
  </div>

  <h2>Sommaire</h2>
  <div class="card">
    <ol style="line-height:1.8;margin:0;padding-left:1.5rem;">
${tocHtml}
    </ol>
  </div>

${chaptersHtml}

${bookMeta.tract ? tractHtml(bookMeta.tract) : ''}
</main>
<footer>
  <p>${bookMeta.title} · ${bookMeta.author} · ${bookMeta.publisher} · Licence CC BY-SA 4.0</p>
</footer>
</body>
</html>`;
  if (editSources) {
    const edit=editorialSurface({book:bookMeta.id,edition:bookMeta.editionIdentity?.edition_id||'working',
      sources:editSources,identity:{selection:selection.selectionSha256,reader:crypto.createHash('sha256').update(siteBookContent).digest('hex')}});
    siteBookContent=siteBookContent.replace('</body>',edit+'</body>');
  }
  siteBookContent = siteBookContent.replace(/^[ ]+$/gm, '');
  fs.writeFileSync(siteBookPath, siteBookContent, 'utf8');

  // 6. Write projection contract in projections/preview.yml
  const projectionContract = {
    schema: 'living-book.projection/v1',
    id: finalCandidate ? 'final-candidate' : 'preview-working',
    book_id: bookMeta.id,
    status: finalCandidate ? 'final-candidate' : 'working',
    frozen: false,
    ...(isolated ? { projection_date: bookMeta.date } : { generated_at: new Date().toISOString() }),
    formats: {
      html: {
        path: 'projections/preview.html',
        sha256: htmlSha,
        size: Buffer.byteLength(fullHtml, 'utf8')
      },
      pdf: {
        path: 'projections/preview.pdf',
        sha256: pdfSha,
        size: pdfBuffer.length
      },
      epub: {
        path: 'projections/preview.epub',
        sha256: epubSha,
        size: epubBuffer.length
      }
    },
    ...(printProof ? { print_proof: printProof } : {}),
    source_selection: selection ? { path: path.relative(projectDir, selection.selectionFile), sha256: selection.selectionSha256 } : null,
    sources: chapters.map(ch => ({ path: ch.file, part: ch.part, sha256: ch.sourceSha256 })),
    ...(selection?.editorialNotes.length ? { editorial_inputs: selection.editorialNotes.map(n => ({path:n.declaredPath,sha256:n.sha256})) } : {}),
    ...(detached ? { tract_model: detached.manifest } : {}),
    rule: finalCandidate ? 'Final candidate; freeze requires separately verified release and registry transition.' : 'This projection is a working preview in preparation. It does not constitute a frozen edition.'
  };

  const previewYmlPath = path.join(projDir, 'preview.yml');
  fs.writeFileSync(previewYmlPath, jsYaml.dump(projectionContract), 'utf8');

  if (isolated) {
    // Source paths are relative to the actual corpus, never local absolute paths.
    const sourceRoot = repoContext?.root || fs.realpathSync(projectDir);
    const relative = file => {
      const rel = path.relative(sourceRoot, fs.realpathSync(file)).split(path.sep).join('/');
      if (!rel || rel.startsWith('../')) throw new Error('Public input outside corpus');
      return rel;
    };
    const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
    const inputFiles = [manifestPath, selection.selectionFile, ...inputs.map(i => i.absolute), ...selection.editorialNotes.map(i=>i.absolute)];
    if (selection.editionIdentityFile) inputFiles.push(selection.editionIdentityFile);
    if(cover) inputFiles.push(...cover.files);
    if (tractConfig?.profileFile) inputFiles.push(tractConfig.profileFile);
    const biographyFile=path.join(projectDir,'projections','biography-references.json');
    if (tractConfig && fs.existsSync(biographyFile)) inputFiles.push(biographyFile);
    for (const name of ['contributive-bindings.json','contributive-observation.json']) {
      const file=path.join(projectDir,'projections',name);
      if (tractConfig && fs.existsSync(file)) inputFiles.push(file);
    }
    const index = path.join(siteRoot, 'index.html');
    if (fs.existsSync(index)) inputFiles.push(index);
    const inputsByPath = Object.fromEntries(inputFiles.map(file => [relative(file), sha(fs.readFileSync(file))]).sort(([a],[b]) => a.localeCompare(b)));
    const files = Object.fromEntries(['book.html','book.pdf','book.epub'].map(name => {
      const bytes = fs.readFileSync(path.join(siteDir, name));
      return [name, {sha256: sha(bytes), size: bytes.length}];
    }));
    fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify({
      schema: finalCandidate ? 'living-book.final-candidate/v1' : 'living-book.working-projection/v1', book_id: bookMeta.id,
      canonical_host: manifest.book.canonical_host, status: finalCandidate ? 'final-candidate-non-frozen' : 'working-non-frozen',
      projection_date: bookMeta.date, inputs: inputsByPath, files,
      ...(printProof ? { print_proof: printProof } : {}),
      ...(finalCandidate ? { frozen: false, edition_date: bookMeta.date } : {}),
      ...(selection.editorialNotes.length ? { editorial_inputs: selection.editorialNotes.map(n=>({path:relative(n.absolute),sha256:n.sha256})) } : {}),
      ...(detached ? { tract_model: detached.manifest } : {}),
      ...(bookMeta.editionIdentity ? {
        edition_identity: bookMeta.editionIdentity,
        sources: chapters.map(ch => ({ path: ch.file, part: ch.part, sha256: ch.sourceSha256 }))
      } : {})
    }, null, 2) + '\n');
  }

  return {
    bookId: bookMeta.id,
    projDir,
    linkWarnings,
    sourceCount: chapters.length,
    sourceSelection: selection ? path.relative(projectDir, selection.selectionFile) : null,
    html: { path: htmlProjPath, sha256: htmlSha, size: Buffer.byteLength(fullHtml, 'utf8') },
    pdf: { path: pdfProjPath, sha256: pdfSha, size: pdfBuffer.length },
    epub: { path: epubProjPath, sha256: epubSha, size: epubBuffer.length }
  };
}

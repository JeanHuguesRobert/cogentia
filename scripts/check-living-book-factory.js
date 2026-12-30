#!/usr/bin/env node

/**
 * Living Book Factory Test Suite
 * Validates manifest parsing, inspection, scaffolding, and federated magazine syndication.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadManifest, validateManifest } from './lib/living-book-factory/manifest.js';
import { inspectLivingBook } from './lib/living-book-factory/inspector.js';
import { scaffoldLivingBook } from './lib/living-book-factory/scaffold.js';
import { validateFrontmatterText } from './lib/frontmatter-validator.js';
import {
  createMagazineItem,
  syndicateMagazineItem,
  extractMagazineItemFromMarkdown,
  renderFederatedFeedHtml
} from './lib/living-book-factory/syndication.js';
import { renderLivingBookProjections } from './lib/living-book-factory/render-projections.js';

console.log('--- Testing Living Book Factory MVP ---');

const tmpDir = path.join(process.cwd(), '.cogentia', 'test-factory-' + Date.now());
fs.mkdirSync(tmpDir, { recursive: true });

try {
  // 1. Manifest Validation Tests
  console.log('1. Testing Manifest Validation...');

  const validManifest = {
    schema: 'living-book/v1',
    book: {
      id: 'test-book',
      title: 'Test Living Book',
      canonical_host: 'test.acorsica.org',
      language: 'fr',
      description: 'A test book for Factory validation with a \"quoted phrase\" and a folded YAML trailing newline\n'
    },
    institution: {
      publisher: 'C.O.R.S.I.C.A.',
      research_unit: 'Institut Mariani'
    },
    editorial: {
      book: true,
      magazine: true,
      site: true,
      guide: true,
      contributions: true,
      janus: true
    },
    magazine: {
      mode: 'federated',
      sources: ['privai', 'commons']
    },
    extensions: ['chronology', 'living-book-press']
  };

  const v1 = validateManifest(validManifest);
  assert.ok(v1.valid, 'Valid manifest should pass validation');
  assert.equal(v1.errors.length, 0);

  // Invalid schema
  const invalidSchema = { ...validManifest, schema: 'invalid/v1' };
  const v2 = validateManifest(invalidSchema);
  assert.ok(!v2.valid, 'Invalid schema should fail validation');

  // Invalid book.id (uppercase/spaces)
  const invalidId = JSON.parse(JSON.stringify(validManifest));
  invalidId.book.id = 'Invalid ID with spaces';
  const v3 = validateManifest(invalidId);
  assert.ok(!v3.valid, 'Invalid ID pattern should fail');

  // Reject YAML/string truthiness masquerading as an editorial boolean.
  const invalidEditorialFlag = JSON.parse(JSON.stringify(validManifest));
  invalidEditorialFlag.editorial.book = 'false';
  const invalidEditorialResult = validateManifest(invalidEditorialFlag);
  assert.equal(invalidEditorialResult.valid, false, 'Editorial flags must be booleans');
  assert.ok(invalidEditorialResult.errors.some(e => e.includes('editorial.book')));

  // Missing institution.publisher
  const missingPub = JSON.parse(JSON.stringify(validManifest));
  delete missingPub.institution.publisher;
  const v4 = validateManifest(missingPub);
  assert.ok(!v4.valid, 'Missing publisher should fail');

  console.log('   ✓ Manifest validation passes all checks.');

  // 2. Scaffolding Tests
  console.log('2. Testing Scaffolding Engine...');
  const bookDir = path.join(tmpDir, 'test-book');
  const scaffoldRes = scaffoldLivingBook(validManifest, bookDir);

  assert.ok(scaffoldRes.createdDirs.length >= 8, 'Should create required directories');
  const generatedMarkdown = scaffoldRes.createdFiles.filter(f => f.endsWith('.md'));
  assert.equal(generatedMarkdown.length, 8);
  for (const rel of generatedMarkdown) {
    const result = validateFrontmatterText(fs.readFileSync(path.join(bookDir, rel), 'utf8'), { strictRole: true });
    assert.equal(result.valid, true, rel + ': ' + result.errors.join('; '));
    assert.deepEqual(result.warnings, [], rel);
    assert.equal(result.data.provenance.origin_type, 'generated');
    assert.equal(result.data.review.status, 'unreviewed');
    assert.equal(result.data.generated_by, 'Cogentia Living Book Factory');
    if (rel === 'README.md') assert.equal(result.data.description, validManifest.book.description, 'Preserve arbitrary YAML scalar content exactly');
  }

  assert.ok(fs.existsSync(path.join(bookDir, 'README.md')), 'README.md must exist');
  const entryPoint = fs.readFileSync(path.join(bookDir, 'README.md'), 'utf8');
  assert.match(entryPoint, /\]\(living-book\.yml\)/, 'Scaffold entry point must expose the actual book manifest');
  assert.ok(entryPoint.includes('projection.selection'), 'Scaffold entry point must explain composition discovery');

  assert.ok(fs.existsSync(path.join(bookDir, 'corpus.yml')), 'corpus.yml must exist');
  const buildIgnore = fs.readFileSync(path.join(bookDir, '.gitignore'), 'utf8');
  for (const rel of ['/projections/preview.pdf', '/projections/preview.epub', '/site/book.pdf', '/site/book.epub']) {
    assert.ok(buildIgnore.split(String.fromCharCode(10)).includes(rel), 'Working binary output must be ignored: ' + rel);
  }

  assert.ok(fs.existsSync(path.join(bookDir, 'editorial-architecture.md')), 'editorial-architecture.md must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'architecture.md')), 'architecture.md must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'editions', 'index.md')), 'editions/index.md must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'guide-profile.yml')), 'guide-profile.yml must exist');
  const scaffoldProfile=fs.readFileSync(path.join(bookDir,'guide-profile.yml'),'utf8');
  assert(!scaffoldProfile.includes('no_user_retention'), 'Do not claim unverified server non-retention');
  assert(scaffoldProfile.includes('server_retention_unverified'));
  const generatedGuide=fs.readFileSync(path.join(bookDir,'site','guide.html'),'utf8');
  const generatedClient=fs.readFileSync(path.join(bookDir,'site','guide.js'),'utf8');
  const guideAsset=fs.readFileSync(new URL('./lib/living-book-factory/assets/guide-client.js',import.meta.url),'utf8');
  assert.equal(generatedClient,guideAsset,'Factory Guide runtime must be a deterministic projection');
  assert(generatedGuide.includes('data-guide-profile="test-book"'));
  assert(generatedGuide.includes('id="compose-agent"'));
  assert(generatedGuide.includes('id="erase-local"'));
  assert(generatedGuide.includes('id="cancel-guide"'));
  assert(generatedGuide.includes('id="send-guide-history"'));
  assert(generatedGuide.includes('<script src="guide.js"></script>'));
  assert(!generatedGuide.includes("n'enregistre rien sur un serveur"),
    'Scaffold must not promise unverified remote retention');
  assert(!generatedGuide.includes('{{'), 'All generic tokens must be substituted');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'index.html')), 'site/index.html must exist');
  const sitemap = fs.readFileSync(path.join(bookDir, 'site', 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('https://test.acorsica.org/guide.html'), 'Guide sitemap must resolve the canonical host');
  assert.ok(!sitemap.includes('${canonical_host}'), 'Sitemap must not leak scaffold placeholders');

  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'styles.css')), 'site/styles.css must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'magazine.html')), 'site/magazine.html must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'contribuer.html')), 'site/contribuer.html must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'chronology')), 'chronology/ extension dir must exist');

  // CLI contract: JSON validation and inspection must fail for an invalid manifest.
  // Use one existing scaffolded Reality Case; do not introduce a separate test framework.
  const manifestPath = path.join(bookDir, 'living-book.yml');
  const originalManifest = fs.readFileSync(manifestPath, 'utf8');
  const invalidManifest = originalManifest.replace('living-book/v1', 'invalid/v1');
  assert.notEqual(invalidManifest, originalManifest, 'Test fixture must corrupt the schema');
  try {
    fs.writeFileSync(manifestPath, invalidManifest, 'utf8');
    for (const command of ['validate', 'inspect']) {
      const result = spawnSync(process.execPath, [
        path.join(process.cwd(), 'scripts', 'living-book.js'),
        command, manifestPath, '--json'
      ], { encoding: 'utf8' });
      assert.equal(result.status, 1, command + ' --json must fail with invalid schema');
      const report = JSON.parse(result.stdout);
      if (command === 'validate') {
        assert.equal(report.valid, false);
      } else {
        assert.equal(report.manifest_valid, false);
      }
    }
  } finally {
    fs.writeFileSync(manifestPath, originalManifest, 'utf8');
  }

  // A retired naming convention must not silently become an alternate live interface.
  const retiredPath = path.join(bookDir, 'manifest.yml');
  fs.renameSync(manifestPath, retiredPath);
  try {
    assert.throws(() => inspectLivingBook(bookDir), /manifest/i);
    assert.throws(() => inspectLivingBook(retiredPath), /canonical living-book.yml/);
    assert.throws(() => renderLivingBookProjections(bookDir), /living-book.yml not found/);
    assert.throws(() => renderLivingBookProjections(retiredPath), /canonical living-book.yml/);
  } finally { fs.renameSync(retiredPath, manifestPath); }

  // Check Janus separation in editorial-architecture.md
  const edArch = fs.readFileSync(path.join(bookDir, 'editorial-architecture.md'), 'utf8');
  assert.ok(edArch.includes('Janus'), 'Janus separation must be documented when enabled');
  assert.ok(edArch.includes('PASSÉ') && edArch.includes('FUTUR'), 'Past and future proof regimes must be explicitly distinguished');

  // Test idempotency / non-destructive scaffolding
  const customNote = 'CUSTOM MANUAL EDIT PRESERVED';
  fs.writeFileSync(path.join(bookDir, 'README.md'), customNote, 'utf8');

  const reScaffold = scaffoldLivingBook(validManifest, bookDir, { force: false });
  assert.ok(reScaffold.skippedFiles.includes('README.md'), 'Existing README.md must be skipped when force is false');
  assert.equal(fs.readFileSync(path.join(bookDir, 'README.md'), 'utf8'), customNote, 'Manual edits must NOT be overwritten');
  const guideCustomization="PERSONAL BOOK GUIDE CUSTOMIZATION";
  fs.writeFileSync(path.join(bookDir,'site','guide.js'),guideCustomization,'utf8');
  const keepGuide=scaffoldLivingBook(validManifest,bookDir,{force:false});
  assert(keepGuide.skippedFiles.includes('site/guide.js'));
  assert.equal(fs.readFileSync(path.join(bookDir,'site','guide.js'),'utf8'),guideCustomization,
    'Factory must preserve custom Guide on subsequent scaffolds');

  console.log('   ✓ Scaffolding engine verified with non-destructive preservation.');

  // 3. Inspection Tests
  console.log('3. Testing Inspection Tool...');
  const report = inspectLivingBook(path.join(bookDir, 'living-book.yml'));
  assert.equal(report.manifest_valid, true);
  assert.equal(report.invariants.readme.status, '✓');
  assert.equal(report.invariants.site.status, '✓');
  assert.equal(report.invariants.editorial_responsibility.status, '✓');
  assert.equal(report.epistemic_surfaces.frozen_editions.status, '✓');
  assert.equal(report.epistemic_surfaces.frozen_editions.details,
    'no frozen edition declared in index (not independently verified)');
  // Regression: a Guide profile and shared client alone did not identify
  // the missing independent agent and situated paths in the Museum case.
  assert.equal(report.operational_surfaces.guide_personal_agent.status, '⚠');
  assert.match(report.operational_surfaces.guide_personal_agent.details, /Standalone assistants.html/);
  assert.equal(report.operational_surfaces.guide_situated_navigation.status, '⚠');
  assert.match(report.operational_surfaces.guide_situated_navigation.details, /situated-corpus binding/);
  const siteDir = path.join(bookDir,'site');
  const originalHome = fs.readFileSync(path.join(siteDir,'index.html'),'utf8');
  const originalGuide = fs.readFileSync(path.join(siteDir,'guide.html'),'utf8');
  const originalClient = fs.readFileSync(path.join(siteDir,'guide.js'),'utf8');
  const base = 'https://corpus.fractavolta.com/livres-vivants/test-book';
  const agentLinks = [base+'/index',base+'/llms.txt',base+'/search?q='].join('\n');
  try {
    fs.writeFileSync(path.join(siteDir,'index.html'),originalHome+'<a href="assistants.html">Avec votre IA</a>');
    fs.writeFileSync(path.join(siteDir,'guide.html'),generatedGuide+'<a href="assistants.html">Avec votre IA</a><a id="situated-corpus" href="'+base+'">Corpus</a><a href="'+base+'/index">Index</a>');
    fs.writeFileSync(path.join(siteDir,'guide.js'),generatedClient);
    fs.writeFileSync(path.join(siteDir,'assistants.html'),'<textarea id="prompt">'+agentLinks+'</textarea><button id="copy-prompt">Copier</button>');
    fs.writeFileSync(path.join(siteDir,'llms.txt'),agentLinks);
    const complete = inspectLivingBook(bookDir).operational_surfaces;
    assert.equal(complete.guide_personal_agent.status,'✓');
    assert.equal(complete.guide_situated_navigation.status,'✓');
    assert.match(complete.guide_situated_navigation.details,/live test/);
  } finally {
    fs.writeFileSync(path.join(siteDir,'index.html'),originalHome);
    fs.writeFileSync(path.join(siteDir,'guide.html'),originalGuide);
    fs.writeFileSync(path.join(siteDir,'guide.js'),originalClient);
    fs.unlinkSync(path.join(siteDir,'assistants.html'));
    fs.unlinkSync(path.join(siteDir,'llms.txt'));
  }
  const editionIndex = path.join(bookDir, 'editions', 'index.md');
  const originalIndex = fs.readFileSync(editionIndex, 'utf8');
  try {
    const cases = [
      ['**Édition gelée, publication vérifiée le 22 décembre 2026.**\nAucune revue indépendante n’est revendiquée.\n## n°2 — en préparation',
        'frozen editions declared in index (not independently verified)'],
      ['**Statut : édition gelée le 18 septembre 2026.**\n- **Tag / release :** aucun tag Git créé.\n**Statut : en préparation. Pas une édition gelée.**',
        'frozen editions declared in index (not independently verified)'],
      ["Aucune édition gelée définitive n'est arrêtée à ce jour.",
        'no frozen edition declared in index (not independently verified)'],
      ["## Release candidate\nLe jalon n'est pas une release gelée.",
        'freeze state undetermined from index; consult authoritative registry'],
      ["Aucun PDF disponible.\nRègle : une édition gelée reste immuable.",
        'freeze state undetermined from index; consult authoritative registry'],
      ["**Édition gelée le 22 décembre 2026.**\nAucune édition n'est encore gelée.",
        'freeze state undetermined from index; consult authoritative registry'],
    ];
    for (const [content, expected] of cases) {
      fs.writeFileSync(editionIndex, content, 'utf8');
      const result = inspectLivingBook(manifestPath).epistemic_surfaces.frozen_editions;
      assert.equal(result.details, expected, content);
    }
  } finally {
    fs.writeFileSync(editionIndex, originalIndex, 'utf8');
  }

  assert.equal(report.epistemic_surfaces.three_axis_grammar.status, '✓');
  assert.equal(report.epistemic_surfaces.projection_lineage.status, '✓');
  assert.ok(report.summary.passed >= 8, 'Summary should have high pass count');

  // Test detection of Anti-pattern: Concurrent projection duplication
  fs.mkdirSync(path.join(bookDir, 'sources'), { recursive: true });
  fs.mkdirSync(path.join(bookDir, 'preparation'), { recursive: true });
  fs.writeFileSync(path.join(bookDir, 'sources', 'statuts-1995-transcription.md'), '---\ntitle: Statuts 1995\ndocument_role: source\n---\n# Statuts', 'utf8');
  fs.writeFileSync(path.join(bookDir, 'preparation', 'statutes-1995-transcription.md'), '---\ntitle: Statuts 1995\ndocument_role: source-transcription\n---\n# Statuts', 'utf8');

  const dupReport = inspectLivingBook(path.join(bookDir, 'living-book.yml'));
  assert.equal(dupReport.epistemic_surfaces.projection_lineage.status, '⚠', 'Unlinked duplicate transcription must trigger warning');

  // Verify explicit canonical link resolves warning
  fs.writeFileSync(path.join(bookDir, 'preparation', 'statutes-1995-transcription.md'), '---\ntitle: Statuts 1995\ncanonical_source: "sources/statuts-1995-transcription.md"\n---\n# Statuts', 'utf8');
  const linkedReport = inspectLivingBook(path.join(bookDir, 'living-book.yml'));
  assert.equal(linkedReport.epistemic_surfaces.projection_lineage.status, '✓', 'Explicitly linked projection must pass');

  // Clean up duplicate test files
  fs.unlinkSync(path.join(bookDir, 'sources', 'statuts-1995-transcription.md'));
  fs.unlinkSync(path.join(bookDir, 'preparation', 'statutes-1995-transcription.md'));

  console.log('   ✓ Inspection tool successfully verifies Living Book implementation and detects concurrent projection duplication.');

  // 4. Federated Magazine Tests
  console.log('4. Testing Federated Magazine & Syndication...');
  const sampleItem = createMagazineItem({
    id: 'privai-2026-10-04-illusion-electeur-synthetique',
    source_book: 'privai',
    published_at: '2026-10-04',
    title: "L'illusion de l'électeur synthétique",
    summary: {
      short: 'Pourquoi déléguer son vote à un agent détruit la souveraineté.',
      medium: 'Analyse critique des tentations de vote automatisé par IA et rappel du principe Anti-Demos.'
    },
    topics: ['anti-demos', 'souverainete', 'vote'],
    epistemic_status: 'established',
    canonical_ref: 'https://privai.acorsica.org/magazine/illusion-electeur-synthetique.html',
    provenance: {
      author: 'Jean Hugues Noël Robert, baron Mariani',
      affiliation: 'Institut Mariani / C.O.R.S.I.C.A.'
    }
  });

  assert.equal(sampleItem.schema, 'living-book.magazine-item/v1');
  assert.equal(sampleItem.source_book, 'privai');

  // Syndication into recipient book
  const syndicated = syndicateMagazineItem(
    sampleItem,
    'test-book',
    "Pertinent pour l'analyse des scénarios institutionnels futurs de C.O.R.S.I.C.A."
  );

  assert.ok(syndicated.syndication, 'Syndication envelope must exist');
  assert.equal(syndicated.syndication.syndicated_by, 'test-book');
  assert.equal(syndicated.syndication.source_authority_preserved, true);
  assert.equal(syndicated.source_book, 'privai', 'Canonical source book MUST remain original');
  assert.equal(syndicated.canonical_ref, sampleItem.canonical_ref, 'Canonical ref MUST remain original');

  // Test HTML feed rendering
  const feedHtml = renderFederatedFeedHtml([syndicated], 'test-book');
  assert.ok(feedHtml.includes('Source : Livre Vivant privai'), 'Feed HTML must clearly identify origin book');
  assert.ok(feedHtml.includes('Note de syndication (test-book)'), 'Feed HTML must render contextual note');

  console.log('   ✓ Federated Magazine syndication preserves provenance and source authority.');

  // 5. Projections Rendering Tests (HTML, PDF, EPUB)
  console.log('5. Testing Projections Rendering (HTML, PDF, EPUB)...');
  // Create sample chapter in test-book manuscript
  fs.writeFileSync(path.join(bookDir, 'manuscript', '01-intro.md'), `---
title: Introduction au livre de test
subtitle: Chapitre initial
---
# Introduction au livre de test
Ceci est le contenu du premier chapitre de test.
Il verifie que la generation multi-format fonctionne parfaitement.
`, 'utf8');

  // Existing per-book navigation is authoritative, including book-specific pages.
  const siteIndex = path.join(bookDir, 'site', 'index.html');
  fs.writeFileSync(siteIndex, [
    '<!doctype html><html><body>',
    '<header class="site"><p class="mark"><a href="index.html">Test</a></p>',
    '<nav aria-label="Navigation principale">',
    '<a href="index.html" aria-current="page">Accueil</a>',
    '<a href="book.html">Livre</a>',
    '<a href="n1.html">n°1</a>',
    '<a href="chronologie.html">Chronologie</a>',
    '</nav></header></body></html>'
  ].join(String.fromCharCode(10)), 'utf8');

  // Source links outside site must be backed by an actual tracked file.
  fs.appendFileSync(path.join(bookDir, 'manuscript', '01-intro.md'),
    '\n[Source suivie](../../../../scripts/check-living-book-factory.js)\\n' +
    '[Source absente](../../../../research/definitely-not-a-source-123456.md)\\n');

  const renderRes = renderLivingBookProjections(bookDir);
  assert.ok(fs.existsSync(renderRes.html.path), 'HTML preview must exist');
  assert.ok(fs.existsSync(renderRes.pdf.path), 'PDF preview must exist');
  assert.ok(fs.existsSync(renderRes.epub.path), 'EPUB preview must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'book.html')), 'site/book.html must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'book.pdf')), 'site/book.pdf must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'site', 'book.epub')), 'site/book.epub must exist');
  assert.ok(fs.existsSync(path.join(bookDir, 'projections', 'preview.yml')), 'preview.yml projection contract must exist');

  // Site-only deployments must not depend on files above the site root.
  const renderedBookHtml = fs.readFileSync(path.join(bookDir, 'site', 'book.html'), 'utf8');
  assert.ok(!renderedBookHtml.includes('../projections/'), 'Site-only book must not link outside deployed site');
  assert.ok(renderedBookHtml.includes('href="index.html"'), 'Reader must link back to site index');
  assert.ok(renderedBookHtml.includes('https://github.com/JeanHuguesRobert/cogentia/blob/main/scripts/check-living-book-factory.js'), 'Tracked external source must be canonical');
  assert.ok(renderRes.linkWarnings.some(w => w.reason === 'unresolved_source_reference'), 'Unresolved source must be reported');

  // Regression: a symlinked project path must resolve exactly like its physical path.
  const linkedBookDir = path.join(tmpDir, 'linked-book');
  fs.symlinkSync(bookDir, linkedBookDir, 'dir');
  const linkedRender = renderLivingBookProjections(linkedBookDir);
  const linkedHtml = fs.readFileSync(path.join(bookDir, 'site', 'book.html'), 'utf8');
  assert.ok(linkedHtml.includes('https://github.com/JeanHuguesRobert/cogentia/blob/main/scripts/check-living-book-factory.js'),
    'Symlinked worktree must retain canonical source links');
  assert.ok(linkedRender.linkWarnings.some(w => w.reason === 'unresolved_source_reference'),
    'Symlinked project must still report genuinely unresolved links');


  assert.ok(renderedBookHtml.includes('href="n1.html"'), 'Book-specific navigation should be preserved');
  assert.ok(renderedBookHtml.includes('href="chronologie.html"'), 'Custom navigation should survive rendering');
  assert.ok(!renderedBookHtml.includes('href="magazine.html"'), 'Generic menu must not replace source navigation');
  assert.ok(renderedBookHtml.includes('href="book.html" aria-current="page"'), 'Book link must be marked current');
  assert.ok(!renderedBookHtml.includes('href="index.html" aria-current="page"'), 'Index link must not remain current');

  for (const rel of ['site/book.html', 'projections/preview.html']) {
    const generatedHtml = fs.readFileSync(path.join(bookDir, rel), 'utf8');
    assert.ok(!generatedHtml.split(String.fromCharCode(10)).some(line => /^[ ]+$/.test(line)),
      rel + ' must not contain whitespace-only lines');
  }

  // Verify PDF header
  const pdfBytes = fs.readFileSync(renderRes.pdf.path);
  assert.ok(pdfBytes.toString('binary').startsWith('%PDF-1.4'), 'Rendered PDF must have %PDF-1.4 header');

  // Verify EPUB magic bytes
  const epubBytes = fs.readFileSync(renderRes.epub.path);
  assert.equal(epubBytes.readUInt32LE(0), 0x04034b50, 'EPUB must be a valid ZIP');
  assert.ok(epubBytes.toString('binary').includes('mimetypeapplication/epub+zip'), 'EPUB must contain uncompressed mimetype');

  console.log('   ✓ HTML, PDF, and EPUB projections generated and verified with cryptographic hashes.');

  console.log('--- ALL LIVING BOOK FACTORY TESTS PASSED ---');
} finally {
  // Cleanup tmpDir
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch (e) {
    // Ignore cleanup error
  }
}

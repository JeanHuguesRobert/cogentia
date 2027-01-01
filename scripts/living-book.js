#!/usr/bin/env node

/**
 * Living Book Factory CLI
 * Inspects, validates, scaffolds, and federates Living Books.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import * as jsYaml from 'js-yaml';
import { loadManifest, validateManifest } from './lib/living-book-factory/manifest.js';
import { inspectLivingBook, formatInspectReport } from './lib/living-book-factory/inspector.js';
import { scaffoldLivingBook } from './lib/living-book-factory/scaffold.js';
import {
  createMagazineItem,
  syndicateMagazineItem,
  extractMagazineItemFromMarkdown,
  renderFederatedFeedHtml
} from './lib/living-book-factory/syndication.js';
import { buildResourceBatch } from './lib/living-book-factory/resource-build-batch.js';
import { renderResourceProjections } from './lib/living-book-factory/resource-projections.js';
import { renderLivingBookProjections } from './lib/living-book-factory/render-projections.js';
import { loadLivingTract, detachedTract } from './lib/living-book-factory/living-tract.js';
import { loadEditionIdentity } from './lib/living-book-factory/projection-selection.js';
import {syncEditionIdentity,CURRENT_EDITION_QUERY} from './lib/living-book-factory/edition-identity-sync.js';
import { buildBookIndex, indexMarkdown, indexKeyProducts, collectIndexKeyInbox } from './lib/living-book-factory/analytical-index.mjs';
import {buildIndexRefresh,publishIndexRefresh} from './lib/living-book-factory/index-refresh.mjs';

function printUsage() {
  console.log(`
Living Book Factory — Minimal Generative Architecture

Usage:
  node scripts/living-book.js <command> [arguments] [options]

Commands:
  validate <manifest>               Validate a living-book/v1 manifest against schema & doctrine.
  inspect <manifest_or_dir>         Inspect an existing Living Book implementation.
  scaffold <manifest> [options]     Generate minimal common shell & projections for a Living Book.
  syndicate [options]               Syndicate a Magazine delta from one Living Book to another.
  build-resources <corpus_dir> --out <existing_cache> [--plan]
                                     Build only changed declared resource projections.
  render-resources <dir> --out <new_dir> [--selection <local_yaml>]
                                     Build selected public resource pages and receipt.
  index <project_dir> --out <new_dir> --registries <comma-separated paths> [--global-policy <yaml>]
                                     Generate provisional analytical index (JSON/Markdown).
  index-refresh --out <existing_cache> [--scope <yaml>] [--repos-root <dir>] [--check]
                                     Rebuild all configured indexes and candidate inbox.
  index-inbox <output_dir>... --out <new_json>
                                     Compose candidate review queue from compatible index outputs.
  render <manifest_or_dir>          Generate working projections in preparation (HTML, PDF, EPUB).
  sync-edition-identity <project_dir> [--check] < registry-rows.json
                                     Project current registry identity; --query emits the read-only SQL.
  review <candidate_or_archive>     Independent mechanical review (optional Python review environment).
                                     --expect-code CODE --expect-text TEXT (repeatable)
                                     --expect-manifest-sha256 SHA256 (flat archive).
  prepare-freeze <candidate> (--review <receipt> | --expect-code CODE [--expect-text TEXT])
                  --source-repo <repo>
                  --source-commit <sha> --factory-commit <sha> --out <new_dir>
                                     Assemble a reviewed release package without freezing.
                                     --resume verifies and reuses an exact existing package.
  render-tract <project_dir> --out <new_dir>
                                     Generate a non-singularized contribution tract.
  render-site <project_dir>         Generate declared site surfaces (Python 3 + PyYAML).
                                     Use --check to verify without writing.

Options:
  --out <dir>                       Output directory for scaffolding or isolated working render.
  --date YYYY-MM-DD                 Required explicit projection date for isolated public render.
  --final-candidate                 Render dated edition for review; requires --out, --date and registered identity.
  --pdf-format A5                   Isolated non-final print proof (A4 remains default).
  --cover-materialization <json>    Verified A5 cover receipt from an explicit external materialization.
  --force                           Overwrite existing generated files during scaffolding.
  --json                            Emit output as JSON.
  --target <manifest_or_dir>        Target Living Book for syndication.
  --source-book <book_id>           Origin Living Book ID (e.g. privai, commons).
  --item <file_path>                Path to source magazine article (.md or .json).
  --note <text>                     Editorial contextual note explaining the syndication rationale.
`);
}

function parseArgs(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
        flags[key] = args[i + 1];
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

async function main() {
  // Preserve repeatable review flags and the independent reviewer's exit status.
  if (['review', 'prepare-freeze'].includes(process.argv[2])) {
    const tool = process.argv[2] === 'review' ? 'review-candidate.py' : 'prepare-freeze.py';
    const script = fileURLToPath(new URL('./lib/living-book-factory/' + tool, import.meta.url));
    const result = spawnSync('python3', ['-B', script, ...process.argv.slice(3)], {stdio:'inherit'});
    if (result.error) console.error(result.error.message);
    process.exitCode = result.status ?? 1;
    return;
  }
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const command = positional[0];

  if (!command || command === 'help' || flags.help) {
    printUsage();
    process.exit(0);
  }

  try {
    if (command === 'validate') {
      const manifestPath = positional[1];
      if (!manifestPath) {
        console.error('Error: missing manifest path. Usage: living-book validate <manifest>');
        process.exit(1);
      }
      const { manifest } = loadManifest(manifestPath);
      const res = validateManifest(manifest);

      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
        if (!res.valid) process.exitCode = 1;
      } else {
        if (res.valid) {
          console.log(`✓ Manifest "${manifestPath}" is valid living-book/v1.`);
          if (res.warnings.length > 0) {
            console.log('\nWarnings:');
            res.warnings.forEach(w => console.log(`  ⚠ ${w}`));
          }
        } else {
          console.error(`✗ Manifest "${manifestPath}" is invalid:`);
          res.errors.forEach(e => console.error(`  - ${e}`));
          process.exit(1);
        }
      }
    } else if (command === 'inspect') {
      const target = positional[1] || '.';
      const report = inspectLivingBook(target);

      if (flags.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(formatInspectReport(report));
      }
      if (!report.manifest_valid || report.summary.failed > 0) {
        process.exitCode = 1;
      }
    } else if (command === 'scaffold') {
      const manifestPath = positional[1];
      if (!manifestPath) {
        console.error('Error: missing manifest path. Usage: living-book scaffold <manifest> [--out <dir>]');
        process.exit(1);
      }
      const { manifest, filePath } = loadManifest(manifestPath);
      const validation = validateManifest(manifest);
      if (!validation.valid) {
        console.error('Error: Cannot scaffold from invalid manifest:');
        validation.errors.forEach(e => console.error(`  - ${e}`));
        process.exit(1);
      }

      const targetDir = flags.out || (filePath ? path.dirname(filePath) : process.cwd());
      if (!flags.json) console.log(`Scaffolding Living Book "${manifest.book.title}" in ${targetDir}...`);
      const res = scaffoldLivingBook(manifest, targetDir, { force: Boolean(flags.force) });

      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`✓ Created ${res.createdDirs.length} directories.`);
        console.log(`✓ Generated ${res.createdFiles.length} files:`);
        res.createdFiles.forEach(f => console.log(`   + ${f}`));
        if (res.skippedFiles.length > 0) {
          console.log(`ℹ Preserved ${res.skippedFiles.length} existing files (use --force to overwrite):`);
          res.skippedFiles.forEach(f => console.log(`   = ${f}`));
        }
      }
    } else if (command === 'syndicate') {
      const target = flags.target || positional[1];
      const sourceBook = flags['source-book'];
      const itemFile = flags.item;
      const note = flags.note || '';

      if (!target || !sourceBook || !itemFile) {
        console.error('Error: missing parameters for syndication. Usage: living-book syndicate --target <dir> --source-book <id> --item <file> [--note <text>]');
        process.exit(1);
      }

      let targetDir = path.resolve(target);
      if (fs.existsSync(targetDir) && fs.statSync(targetDir).isFile()) {
        targetDir = path.dirname(targetDir);
      }

      // Read target manifest to get target book ID
      let recipientBookId = 'recipient';
      const candidateManifest = path.join(targetDir, 'living-book.yml');
      if (fs.existsSync(candidateManifest)) {
        const { manifest } = loadManifest(candidateManifest);
        recipientBookId = manifest.book?.id || recipientBookId;
      }

      let originalItem = null;
      if (itemFile.endsWith('.json')) {
        originalItem = JSON.parse(fs.readFileSync(itemFile, 'utf8'));
      } else if (itemFile.endsWith('.md')) {
        originalItem = extractMagazineItemFromMarkdown(itemFile, sourceBook);
      } else {
        throw new Error(`Unsupported magazine item format: ${itemFile}`);
      }

      const syndicated = syndicateMagazineItem(originalItem, recipientBookId, note);

      // Save into target project
      const fedDir = path.join(targetDir, 'magazine', 'federated');
      if (!fs.existsSync(fedDir)) {
        fs.mkdirSync(fedDir, { recursive: true });
      }

      const outFile = path.join(fedDir, `${syndicated.id}.json`);
      fs.writeFileSync(outFile, JSON.stringify(syndicated, null, 2), 'utf8');

      // Update site/magazine.html if present
      const siteMagFile = path.join(targetDir, 'site', 'magazine.html');
      if (fs.existsSync(siteMagFile)) {
        const existingFedFiles = fs.readdirSync(fedDir).filter(f => f.endsWith('.json'));
        const allItems = existingFedFiles.map(f => JSON.parse(fs.readFileSync(path.join(fedDir, f), 'utf8')));
        const feedHtml = renderFederatedFeedHtml(allItems, recipientBookId);

        let magHtml = fs.readFileSync(siteMagFile, 'utf8');
        const beginMarker = '<!-- BEGIN_FEDERATED_FEED -->';
        const endMarker = '<!-- END_FEDERATED_FEED -->';
        const startIdx = magHtml.indexOf(beginMarker);
        const endIdx = magHtml.indexOf(endMarker);

        if (startIdx !== -1 && endIdx !== -1) {
          magHtml = magHtml.slice(0, startIdx + beginMarker.length) +
            '\n    <h2>Chroniques et syndications fédérées</h2>\n' +
            feedHtml +
            '\n    ' + magHtml.slice(endIdx);
          fs.writeFileSync(siteMagFile, magHtml, 'utf8');
        } else {
          const feedMarker = '<div id="federated-feed">';
          const sIdx = magHtml.indexOf(feedMarker);
          if (sIdx !== -1) {
            const eIdx = magHtml.indexOf('</div>', sIdx + feedMarker.length);
            if (eIdx !== -1) {
              magHtml = magHtml.slice(0, sIdx + feedMarker.length) +
                '\n    <!-- BEGIN_FEDERATED_FEED -->\n    <h2>Chroniques et syndications fédérées</h2>\n' +
                feedHtml +
                '\n    <!-- END_FEDERATED_FEED -->\n  ' + magHtml.slice(eIdx);
              fs.writeFileSync(siteMagFile, magHtml, 'utf8');
            }
          }
        }
      }

      if (flags.json) {
        console.log(JSON.stringify(syndicated, null, 2));
      } else {
        console.log(`✓ Syndicated item "${syndicated.title}" from "${sourceBook}" to "${recipientBookId}".`);
        console.log(`   Saved: ${path.relative(process.cwd(), outFile)}`);
      }
    } else if (command === 'build-resources') {
      console.log(JSON.stringify(buildResourceBatch(positional[1] || '.', {
        out: flags.out, plan: Boolean(flags.plan)
      }), null, 2));
    } else if (command === 'render-resources') {
      const res = renderResourceProjections(positional[1] || '.', {
        selection: flags.selection, out: flags.out
      });
      console.log(JSON.stringify(res, null, 2));
    } else if (command === 'render-tract') {
      if (!positional[1] || positional.length !== 2 || typeof flags.out !== 'string' || Object.keys(flags).some(k => k !== 'out'))
        throw new Error('Usage: living-book render-tract <project_dir> --out <new_dir>');
      const project=fs.realpathSync(positional[1]);
      const manifestFile=path.join(project,'living-book.yml');
      if (!fs.existsSync(manifestFile)) throw new Error('Living Book manifest missing: living-book.yml');
      const {manifest}=loadManifest(manifestFile);
      const identity=loadEditionIdentity(project,manifest,fs.existsSync(path.join(project,'projections/edition-identity.json')) ? 'projections/edition-identity.json' : undefined);
      const out=path.resolve(flags.out);
      if (fs.existsSync(out) || !fs.existsSync(path.dirname(out))) throw new Error('Tract output must be new with existing parent');
      const target=path.join(fs.realpathSync(path.dirname(out)),path.basename(out));
      if (target===project || target.startsWith(project+path.sep)) throw new Error('Tract output must be outside source');
      const result=detachedTract(loadLivingTract(project,manifest,identity.editionIdentity).tract);
      fs.mkdirSync(target);
      for(const [name,bytes] of Object.entries(result.files)) fs.writeFileSync(path.join(target,name),bytes);
      console.log(JSON.stringify({status:'TRACT_MODEL_PREPARED',out:target,...result.manifest},null,2));
    } else if (command === 'render-site') {
      const project = positional[1];
      if (!project || positional.length !== 2 || Object.keys(flags).some(key => key !== 'check')) {
        throw new Error('Usage: living-book render-site <project_dir> [--check]');
      }
      const siteRenderer = fileURLToPath(new URL('./lib/living-book-factory/site/render-site.py', import.meta.url));
      execFileSync('python3', [siteRenderer, path.resolve(project), ...(flags.check ? ['--check'] : [])], { stdio: 'inherit' });
    } else if (command === 'index') {
      if(positional.length!==2||typeof flags.out!=='string'||typeof flags.registries!=='string'||Object.keys(flags).some(k=>!['out','registries','global-policy','json'].includes(k)))
        throw Error('Usage: living-book index <project_dir> --out <new_dir> --registries <comma-separated paths> [--global-policy <yaml>]');
      const out=path.resolve(flags.out);
      if(fs.existsSync(out))throw Error('Index output must be a new directory');
      const index=buildBookIndex(positional[1],flags.registries.split(',').filter(Boolean),flags['global-policy']||null);
      fs.mkdirSync(out);
      fs.writeFileSync(path.join(out,'analytical-index.json'),JSON.stringify(index,null,2)+'\n',{flag:'wx'});
      fs.writeFileSync(path.join(out,'analytical-index.md'),indexMarkdown(index),{flag:'wx'});
      const products=indexKeyProducts(index);
      for(const [name,value] of Object.entries(products))fs.writeFileSync(path.join(out,'index-'+name+'.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
      console.log(JSON.stringify({ok:true,book:index.book,entries:index.entries.length,documents:index.inputs.documents.length,out}));
    } else if (command === 'index-refresh') {
      if(positional.length!==1||typeof flags.out!=='string'||Object.keys(flags).some(k=>!['out','scope','repos-root','check','json'].includes(k)))throw Error('Usage: living-book index-refresh --out <existing_cache> [--scope <yaml>] [--repos-root <dir>] [--check]');
      const reposRoot=flags['repos-root']||fileURLToPath(new URL('../../',import.meta.url));
      const scopeFile=flags.scope||fileURLToPath(new URL('../research/indexing-scope.yml',import.meta.url));
      const result=publishIndexRefresh(buildIndexRefresh({reposRoot,scopeFile}),{cache:flags.out,check:!!flags.check});
      console.log(JSON.stringify(result,null,2));
      if(!result.ok)process.exitCode=1;
    } else if (command === 'index-inbox') {
      if(positional.length<2||typeof flags.out!=='string'||Object.keys(flags).some(k=>k!=='out'))throw Error('Usage: living-book index-inbox <output_dir>... --out <new_json>');
      const products=positional.slice(1).map(dir=>Object.fromEntries(['global','local','locations','proposals'].map(name=>[name,JSON.parse(fs.readFileSync(path.join(dir,'index-'+name+'.json'),'utf8'))])));
      const inbox=collectIndexKeyInbox(products);
      fs.writeFileSync(flags.out,JSON.stringify(inbox,null,2)+'\n',{flag:'wx'});
      console.log(JSON.stringify({ok:true,books:inbox.books.length,candidates:inbox.candidates.length,out:flags.out}));
    } else if (command === 'sync-edition-identity') {
      if (flags.query) { console.log(CURRENT_EDITION_QUERY); return; }
      if (positional.length!==2 || Object.keys(flags).some(k=>k!=='check'))
        throw Error('Usage: living-book sync-edition-identity <project_dir> [--check] < registry-rows.json');
      const report=syncEditionIdentity(positional[1],JSON.parse(fs.readFileSync(0,'utf8')),{check:Boolean(flags.check)});
      console.log(JSON.stringify(report,null,2));
      if (!report.ok) process.exitCode=1;
    } else if (command === 'render') {
      const target = positional[1] || '.';
      if (!flags.json) console.log(`Rendering ${flags['final-candidate'] ? 'final candidate' : 'projections in preparation'} (HTML, PDF, EPUB) for ${target}...`);
      const res = renderLivingBookProjections(target, flags);

      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`✓ Generated HTML preview : ${path.relative(process.cwd(), res.html.path)} (${res.html.size} bytes)`);
        console.log(`   SHA-256: ${res.html.sha256}`);
        console.log(`✓ Generated PDF preview  : ${path.relative(process.cwd(), res.pdf.path)} (${res.pdf.size} bytes)`);
        console.log(`   SHA-256: ${res.pdf.sha256}`);
        console.log(`✓ Generated EPUB preview : ${path.relative(process.cwd(), res.epub.path)} (${res.epub.size} bytes)`);
        console.log(`   SHA-256: ${res.epub.sha256}`);
        console.log(`✓ Projection contract written to projections/preview.yml`);
      }
    } else {
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exit(1);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();

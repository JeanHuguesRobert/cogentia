/**
 * Bounded, explicit selection of Markdown content for an unfrozen projection.
 * Legacy books can still render by the previous manuscript-directory fallback.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as jsYaml from 'js-yaml';

const within = (parent, candidate) =>
  candidate === parent || candidate.startsWith(parent + path.sep);

function resolveSelectedMarkdown(projectDir, declaredPath, corpusPublic = false) {
  if (typeof declaredPath !== 'string' || !declaredPath.trim() ||
      path.isAbsolute(declaredPath) || declaredPath.includes('\\')) {
    throw new Error('Selection source must be a nonempty relative POSIX path');
  }
  const inProjects = path.basename(path.dirname(projectDir)) === 'projects';
  if (corpusPublic && declaredPath.split('/').some(p => !p || p === '.' || p === '..'))
    throw new Error('Public selection requires a normalized source path');
  const research = corpusPublic && declaredPath.startsWith('research/');
  const root = (declaredPath.startsWith('projects/') || research) && inProjects ?
    path.resolve(projectDir, '..', '..') : projectDir;
  const rootReal = fs.realpathSync(root);
  const candidate = path.resolve(root, declaredPath);
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    throw new Error('Selected source missing: ' + declaredPath);
  }
  const real = fs.realpathSync(candidate);
  if (!within(rootReal, real) || path.extname(real).toLowerCase() !== '.md') {
    throw new Error('Selected source outside admitted Markdown scope: ' + declaredPath);
  }
  if (corpusPublic) {
    const allowed = within(projectDir, real) || (inProjects && within(path.join(rootReal, 'research'), real));
    if (!allowed) throw new Error('Public selection source outside book or research: ' + declaredPath);
    const raw = fs.readFileSync(real, 'utf8');
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!match || jsYaml.load(match[1])?.visibility !== 'public')
      throw new Error('Public selection requires explicit public visibility: ' + declaredPath);
  }
  return real;
}

// Addressable resources deliberately have a stricter disclosure contract than
// the legacy manuscript selection. Sources are corpus-relative, not routes.
function loadResources(projectReal, data) {
  const values = data.resources ?? [];
  if (!Array.isArray(values)) throw new Error('Selection resources must be an array');
  const root = path.basename(path.dirname(projectReal)) === 'projects'
    ? fs.realpathSync(path.resolve(projectReal, '..', '..')) : projectReal;
  const ids = new Set(), routes = new Set(), sources = new Set();
  return values.map(entry => {
    const { id, route, source } = entry || {};
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(id))
      throw new Error('Invalid public resource identity');
    if (typeof route !== 'string' || !/^\/ressources\/[a-z0-9][a-z0-9-]*\.html$/.test(route) ||
        route === '/ressources/index.html')
      throw new Error('Invalid or reserved public resource route: ' + route);
    if (typeof source !== 'string' || !/\.md$/i.test(source) ||
        source.includes('\\') || source.includes(':') ||
        source.split('/').some(part => !part || part === '.' || part === '..'))
      throw new Error('Invalid corpus-relative resource source');
    const absolute = fs.realpathSync(path.resolve(root, source));
    if (!within(root, absolute) || !fs.statSync(absolute).isFile() ||
        path.extname(absolute).toLowerCase() !== '.md')
      throw new Error('Resource source outside admitted Markdown scope: ' + source);
    if (ids.has(id) || routes.has(route) || sources.has(absolute))
      throw new Error('Duplicate resource identity, route or source: ' + id);
    ids.add(id); routes.add(route); sources.add(absolute);
    const raw = fs.readFileSync(absolute, 'utf8');
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    const metadata = match ? jsYaml.load(match[1]) : null;
    if (metadata?.visibility !== 'public' || typeof metadata.title !== 'string' ||
        !metadata.title.trim())
      throw new Error('Resource requires explicit public visibility and title: ' + id);
    if (metadata.interactive_table !== undefined && typeof metadata.interactive_table !== 'boolean')
      throw new Error('interactive_table must be boolean: ' + id);
    const contextualHelp = metadata.contextual_help ?? [];
    const helpIds = new Set();
    if (!Array.isArray(contextualHelp) || contextualHelp.length > 8 ||
        contextualHelp.some(topic => {
          if (!topic || Object.keys(topic).sort().join(',') !== 'description,id,label' ||
              typeof topic.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(topic.id) || helpIds.has(topic.id) ||
              typeof topic.label !== 'string' || !topic.label.trim() || topic.label.length > 120 ||
              typeof topic.description !== 'string' || !topic.description.trim() ||
              topic.description.length > 1200) return true;
          helpIds.add(topic.id);
          return false;
        }))
      throw new Error('Invalid contextual_help: ' + id);
    if (entry.editorial_edit !== undefined && typeof entry.editorial_edit !== 'boolean')
      throw new Error('editorial_edit must be boolean: ' + id);
    return { id, route, source, absolute, title: metadata.title, editorialEdit: entry.editorial_edit === true, interactiveTable: metadata.interactive_table === true,
      contextualHelp,
      body: raw.slice(match[0].length),
      sha256: crypto.createHash('sha256').update(raw).digest('hex') };
  });
}

// Carry existing semantic judgments without assigning them in the renderer.
// The Delta Disposition contract is shared with other projections (#194).
function loadDispositions(data) {
  const values = data.dispositions ?? [];
  if (!Array.isArray(values)) throw new Error('Selection dispositions must be an array');
  if (!values.length) return values;
  const schema = JSON.parse(fs.readFileSync(new URL(
    '../../../schemas/delta-disposition.v0.schema.json', import.meta.url), 'utf8'));
  const ids = new Set();
  for (const value of values) {
    if (!value || typeof value !== 'object' ||
        schema.required.some(key => !Object.hasOwn(value, key)) ||
        value.schema !== schema.properties.schema.const ||
        !['id', 'summary'].every(key => typeof value[key] === 'string' && value[key].trim()) ||
        !Array.isArray(value.sources) || !value.sources.length ||
        value.sources.some(source => typeof source !== 'string' || !source.trim()) ||
        !['significance', 'projection_relevance', 'disposition'].every(key =>
          schema.properties[key].enum.includes(value[key])) || ids.has(value.id)) {
      throw new Error('Invalid or duplicate Delta Disposition in selection');
    }
    ids.add(value.id);
  }
  return values;
}

export function validateEditionIdentity(editionIdentity, manifest) {
  if (!editionIdentity || editionIdentity.schema !== 'living-book.edition-identity/v1' ||
      editionIdentity.book_id !== manifest.book.id ||
      editionIdentity.state !== 'preparing' ||
      editionIdentity.canonical_url !== 'https://' + manifest.book.canonical_host ||
      !/^n[1-9][0-9]*$/.test(editionIdentity.edition || '') ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(editionIdentity.edition_id || '') ||
      !/^3[0-9A-HJKMNP-TV-Z]{2}-[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{3}$/.test(editionIdentity.code || '') ||
      !Number.isInteger(editionIdentity.registry_revision) || editionIdentity.registry_revision < 1)
    throw new Error('Invalid preparing edition identity');
  return editionIdentity;
}

export function loadEditionIdentity(projectReal, manifest, rel) {
  if (rel === undefined) return { editionIdentity: null, editionIdentityFile: null };
  if (typeof rel !== 'string' || !/^projections\/[a-z0-9-]+\.json$/.test(rel))
    throw new Error('Invalid edition identity path');
  const editionIdentityFile = fs.realpathSync(path.join(projectReal, rel));
  if (!within(projectReal, editionIdentityFile)) throw new Error('Edition identity outside project');
  const editionIdentity = validateEditionIdentity(JSON.parse(fs.readFileSync(editionIdentityFile, 'utf8')), manifest);
  return { editionIdentity, editionIdentityFile };
}

export function loadWorkingSelection(projectDir, manifest, { resourcesOnly = false } = {}) {
  const rel = manifest.projection?.selection;
  if (!rel) return null;
  if (typeof rel !== 'string' || path.isAbsolute(rel) || rel.includes('\\')) {
    throw new Error('projection.selection must be a relative YAML path');
  }
  const projectReal = fs.realpathSync(projectDir);
  const file = path.resolve(projectReal, rel);
  if (!fs.existsSync(file) || !within(projectReal, fs.realpathSync(file))) {
    throw new Error('projection.selection must exist within the book directory');
  }
  const buffer = fs.readFileSync(file);
  const data = jsYaml.load(buffer.toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Projection selection must be a YAML mapping');
  }
  if (data.frozen === true || data.status === 'frozen') {
    throw new Error('Cannot render an immutable/frozen edition as a working selection');
  }
  if (data.source_scope !== undefined && data.source_scope !== 'corpus-public')
    throw new Error('Unsupported projection source scope');
  if (data.editorial_edit !== undefined && typeof data.editorial_edit !== 'boolean')
    throw new Error('editorial_edit must be boolean');
  const sources = [], editorialNotes = [];
  const seen = new Set();
  for (const [key, part] of [
    ['chapters', 'Livre'], ['magazine', 'Magazine'], ['cases', 'Cas du Réel'], ['annexes', 'Annexes'], ['editorial_notes', 'Notes éditoriales']
  ]) {
    const value = data[key] || [];
    const paths = typeof value === 'string' ? [value] : value;
    if (!Array.isArray(paths) || paths.some(x => typeof x !== 'string')) {
      throw new Error('Projection selection '+key+' must be a string or array of paths');
    }
    for (const declaredPath of paths) {
      const absolute = resolveSelectedMarkdown(projectReal, declaredPath, data.source_scope === 'corpus-public');
      if (seen.has(absolute)) throw new Error('Duplicate selected source: ' + declaredPath);
      seen.add(absolute);
      // A fabrication note may be public and versioned, but is not reader copy.
      if (key === 'editorial_notes') {
        editorialNotes.push({ absolute, declaredPath,
          sha256: crypto.createHash('sha256').update(fs.readFileSync(absolute)).digest('hex') });
      } else sources.push({ absolute, declaredPath, part });
    }
  }
  if (!resourcesOnly && !sources.some(x => x.part === 'Livre')) {
    throw new Error('Projection selection requires at least one chapter');
  }
  const { editionIdentity, editionIdentityFile } = loadEditionIdentity(projectReal, manifest,
    resourcesOnly ? undefined : data.edition_identity);
  return {
    editionIdentity, editionIdentityFile, editorialEdit: data.editorial_edit === true,
    selectionFile: file,
    selectionSha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    sources, editorialNotes,
    resources: loadResources(projectReal, data),
    dispositions: loadDispositions(data)
  };
}

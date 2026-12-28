/** Build addressable public pages without modifying a site or frozen edition. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { marked, Renderer } from 'marked';
import { loadManifest } from './manifest.js';
import { editorialSource, editorialSurface } from './editorial-surface.mjs';
import { loadWorkingSelection } from './projection-selection.js';

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const indexRoute = '/ressources/index.html';
const implementationSha = () => sha(Buffer.concat([
  './resource-projections.js', './projection-selection.js', './manifest.js', './editorial-surface.mjs', './site/editorial-edit.js',
  '../../../schemas/delta-disposition.v0.schema.json', '../../../pnpm-lock.yaml'
].map(relative => fs.readFileSync(new URL(relative, import.meta.url)))));

// Record a version only when Git's bytes actually match the rendered bytes.
// The last file-changing revision is stable across unrelated commits.
function verifiedSourceRevision(file, expectedDigest) {
  const git = (args, cwd) => execFileSync('git', ['-C', cwd, ...args],
    { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const cwd = path.dirname(file);
    const root = fs.realpathSync(git(['rev-parse', '--show-toplevel'], cwd).toString().trim());
    const rel = path.relative(root, file).split(path.sep).join('/');
    if (!rel || rel.startsWith('../') ||
        sha(git(['show', 'HEAD:' + rel], root)) !== expectedDigest) return null;
    return git(['log', '-1', '--format=%H', 'HEAD', '--', rel], root).toString().trim() || null;
  } catch {
    return null;
  }
}

// Opt-in progressive enhancement of ordinary semantic HTML tables. No raw
// source HTML or executable Markdown is admitted by this adapter.
const tableAssets = '<link rel="stylesheet" href="https://cdn.datatables.net/3.1.8/css/dataTables.dataTables.min.css" integrity="sha384-IkYzSBi8dm4Cg6IWFobByqhtleZ+PI1q8HYZXz9QgfRw+9LiJ3uVKcGDIWZFa+0k" crossorigin="anonymous">' +
  '<script defer src="https://cdn.datatables.net/3.1.8/js/dataTables.min.js" integrity="sha384-db9oumPM423EegB6BjeUhpz9Z4frvJn1awTYn6d+g4tWBZR2yCZJapTLThWOLHCd" crossorigin="anonymous"></script>';
const tableInit = String.raw`<script>
document.addEventListener("DOMContentLoaded",()=>{
  if(typeof DataTable!=="function")return;
  // A column consisting of years, alternatives and unknown values can be
  // ordered chronologically without discarding the visible uncertainty.
  const yearPattern=/^[0-9]{4}(?: \/ [0-9]{4})*(?: \(env\.\))?(?: \(\?\))?$/;
  const year=v=>yearPattern.test(String(v).trim())?Number(String(v).trim().slice(0,4)):null;
  const compare=(a,b,dir)=>{
    a=year(a);b=year(b);
    return a===null?(b===null?0:1):b===null?-1:dir*(a-b);
  };
  DataTable.type("wiki-year",{order:{asc:(a,b)=>compare(a,b,1),desc:(a,b)=>compare(a,b,-1)}});
  // Document-local, bounded observation: no network or typed search text.
  const identity=Object.freeze({
    resource:document.body.dataset.wikiResource,
    sourceSha256:document.body.dataset.wikiSourceSha256,
    implementationSha256:document.body.dataset.wikiImplementationSha256
  });
  const tables=[],journal=[];
  let seq=0;
  const snapshot=()=>({identity,tables:tables.map(t=>t.state()),sequence:seq});
  const record=(event,table,state)=> {
    const entry={sequence:++seq,event,table,state};
    journal.push(entry);
    if(journal.length>64)journal.shift();
    window.dispatchEvent(new CustomEvent("cogentia:wiki-observation",{detail:JSON.parse(JSON.stringify(entry))}));
  };
  Object.defineProperty(window,"__cogentiaWiki",{value:Object.freeze({
    version:1,
    capabilities:Object.freeze(["page.state","page.events","table.summary"]),
    snapshot,
    events:(after=0)=>({first:journal[0]?.sequence??seq+1,last:seq,
      truncated:after<(journal[0]?.sequence??seq+1)-1,
      events:JSON.parse(JSON.stringify(journal.filter(e=>e.sequence>after)))})
  }),writable:false,configurable:false});
  for(const table of document.querySelectorAll("main table")){
    const columns=Array.from(table.tHead.rows[0].cells).map((_,i)=>{
      const cells=Array.from(table.tBodies[0]?.rows||[],r=>r.cells[i]?.textContent.trim());
      return cells.some(v=>yearPattern.test(v))&&cells.every(v=>v==="—"||yearPattern.test(v))?i:-1;
    }).filter(i=>i>=0);
    const dt=new DataTable(table,{order:[],pageLength:50,lengthMenu:[10,25,50,100],
      columnDefs:columns.length?[{targets:columns,type:"wiki-year"}]:[],
      language:{search:"Rechercher :",lengthMenu:"Afficher _MENU_ lignes",info:"_START_ à _END_ sur _TOTAL_",infoEmpty:"Aucun résultat",infoFiltered:"(sur _MAX_ au total)",zeroRecords:"Aucun résultat",emptyTable:"Aucune donnée"}});
    const id=identity.resource+":table:"+(tables.length+1);
    const state=()=>({id,total:dt.rows().count(),matched:dt.rows({search:"applied"}).count(),
      displayed:dt.rows({page:"current"}).count(),order:Array.from(dt.order(),x=>Array.from(x))});
    tables.push({state});
    record("table.ready",id,state());
    // Search/order events may occur before redraw; only draw certifies completion.
    for(const event of ["search","order","draw"])dt.on(event,()=>record("table."+event,id,state()));
  }
});
</script>`;
// Authored topics, visible without JS. Manual BYOAI is a local handoff,
// not a conversation endpoint, and sends nothing on open or compose.
function contextualHelp(topics) {
  if (!topics.length) return '';
  return '<aside class="wiki-help" aria-label="Aide contextuelle">' + topics.map(topic => {
    const id = 'help-' + topic.id;
    return '<details id="' + id + '" data-wiki-help="' + escape(topic.id) + '">' +
      '<summary><span aria-hidden="true" class="help-icon">?</span> ' + escape(topic.label) + '</summary>' +
      '<p data-help-description>' + escape(topic.description) + '</p>' +
      '<div class="help-handoff" hidden><label for="' + id + '-question">Votre question complémentaire</label>' +
      '<textarea id="' + id + '-question" data-help-question rows="2" maxlength="1200"></textarea>' +
      '<button type="button" data-help-compose>Préparer pour votre assistant</button>' +
      '<div data-help-prepared hidden><label for="' + id + '-prompt">Texte à transmettre (modifiable)</label>' +
      '<textarea id="' + id + '-prompt" data-help-prompt rows="6"></textarea>' +
      '<button type="button" data-help-copy>Copier le texte</button></div>' +
      '<p data-help-status role="status"></p></div></details>';
  }).join('') + '</aside>';
}

const helpStyle = '<style>.wiki-help{margin:.5rem 0 1rem}.wiki-help details{margin:.3rem 0;padding:.3rem .6rem;border:1px solid #d5dce2;border-radius:.4rem}.wiki-help summary{cursor:pointer;color:#174a78;font-weight:600}.wiki-help .help-icon{display:inline-grid;place-items:center;width:1.3em;height:1.3em;border:1px solid currentColor;border-radius:50%;font-size:.85em}.wiki-help textarea{box-sizing:border-box;width:100%;font:inherit;font-size:.95rem;display:block;margin:.3rem 0}.wiki-help button{font:inherit;font-size:.9rem;padding:.35rem .65rem;cursor:pointer}.wiki-help [hidden]{display:none!important}.wiki-help [data-help-status]{font-size:.9rem}</style>';
const helpInit = String.raw`<script>
document.addEventListener("DOMContentLoaded",()=>{
  for(const help of document.querySelectorAll("[data-wiki-help]")){
    const el=name=>help.querySelector("[data-help-"+name+"]");
    const handoff=help.querySelector(".help-handoff");
    handoff.hidden=false;
    const question=el("question"),prompt=el("prompt"),status=el("status");
    el("compose").addEventListener("click",()=>{
      if(!question.value.trim()){
        status.textContent="Formulez votre question.";question.focus();return;
      }
      const url=new URL(location.href);url.search="";url.hash=help.id;
      const topic=help.querySelector("summary").textContent.trim().replace(/^\?\s*/,"");
      const data=document.body.dataset;
      prompt.value=[
        "Aidez-moi à comprendre cette ressource documentaire. Distinguez les faits sourcés, les hypothèses et les inconnues. N'effectuez aucune action externe.",
        "Ressource : "+url.href,
        "Objet : "+data.wikiResource+"/"+help.dataset.wikiHelp,
        "Révision de la source (SHA-256) : "+data.wikiSourceSha256,
        "Sujet : "+topic,
        "Aide publiée : "+el("description").textContent,
        "Question : "+question.value.trim()
      ].join("\n\n");
      el("prepared").hidden=false;
      status.textContent="Texte préparé localement. Vous pouvez le modifier avant de le copier.";
      prompt.focus();
    });
    el("copy").addEventListener("click",async()=>{
      try{
        await navigator.clipboard.writeText(prompt.value);
        status.textContent="Texte copié. Collez-le dans votre assistant habituel.";
      }catch{
        prompt.focus();prompt.select();
        status.textContent="Copiez la sélection manuellement.";
      }
    });
  }
});
</script>`;

function page(title, book, body, interactiveTable=false, identity={}, topics=[]) {
  return '<!doctype html>\n<html lang="' + escape(book.language || 'fr') +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escape(title) + ' — ' + escape(book.title) + '</title>' + (interactiveTable ? tableAssets : '') + (topics.length ? helpStyle : '') +
    '<style>body{font:1.05rem/1.65 system-ui,sans-serif;max-width:48rem;margin:auto;padding:1.5rem}' +
    'a{color:#174a78}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #ccc;padding:.4rem}' +
    'pre{overflow:auto}nav{margin-bottom:2rem}footer{margin-top:2rem}' +
    'main{overflow-wrap:anywhere}img{max-width:100%;height:auto}@media screen and (max-width:760px){table{display:block;max-width:100%;overflow-x:auto}}</style>' +
    '<body' + (interactiveTable || topics.length ? ' data-wiki-resource="' + escape(identity.id) + '" data-wiki-source-sha256="' + escape(identity.sha256) + '" data-wiki-implementation-sha256="' + escape(identity.implementationSha256) + '"' : '') + '><nav aria-label="Navigation"><a href="/">Accueil du Livre Vivant</a> · ' +
    '<a href="' + indexRoute + '">Ressources</a></nav><main>' + body +
    '</main><footer>Projection de travail du Corpus · ' + escape(book.title) + '</footer>' + (interactiveTable ? tableInit : '') + (topics.length ? helpInit : '') + '</body></html>\n';
}

export function prepareResourceProjection(projectDir, { selection } = {}) {
  const root = fs.realpathSync(projectDir);
  const manifestPath = ['living-book.yml', 'manifest.yml'].map(f => path.join(root, f))
    .find(f => fs.existsSync(f));
  if (!manifestPath) throw new Error('Book manifest not found');
  const { manifest } = loadManifest(manifestPath);
  const book = manifest.book;
  if (!book?.id || !book?.title) throw new Error('Invalid book identity');
  if (selection !== undefined) manifest.projection = { ...manifest.projection, selection };
  const selected = loadWorkingSelection(root, manifest, { resourcesOnly: true });
  if (!selected?.resources.length) throw new Error('No selected public resources');
  const inputs = {
    book: { id: book.id, title: book.title, language: book.language || 'fr' },
    implementation_sha256: implementationSha(),
    selection_sha256: selected.selectionSha256,
    selection_revision: verifiedSourceRevision(fs.realpathSync(selected.selectionFile), selected.selectionSha256),
    resources: selected.resources.map(({ id, route, source, absolute, sha256 }) =>
      ({ id, route, source, sha256, source_revision: verifiedSourceRevision(absolute, sha256) }))
  };
  return { root, book: inputs.book, selected, inputs, input_sha256: sha(JSON.stringify(inputs)) };
}

export function renderResourceProjections(projectDir, { selection, out } = {}) {
  return renderPreparedResourceProjection(prepareResourceProjection(projectDir, { selection }), out);
}

export function renderPreparedResourceProjection({ root, book, selected, inputs, input_sha256 }, out) {
  if (typeof out !== 'string' || !out) throw new Error('A new --out directory is required');
  const destination = path.resolve(out);
  if (fs.existsSync(destination)) throw new Error('Output already exists: ' + destination);
  const parent = fs.realpathSync(path.dirname(destination));
  const canonicalDestination = path.join(parent, path.basename(destination));
  const site = path.resolve(root, 'site');
  // Never write directly to a site's tree; these are build artifacts.
  const realSite = fs.existsSync(site) ? fs.realpathSync(site) : site;
  if (canonicalDestination === realSite || canonicalDestination.startsWith(realSite + path.sep))
    throw new Error('Resource build output cannot be within the existing site');
  if (canonicalDestination === root || canonicalDestination.startsWith(root + path.sep))
    throw new Error('Resource build output must be outside the book source directory');
  const bySource = new Map(selected.resources.map(r => [r.absolute, r.route]));
  const unresolved = [];
  const files = new Map();
  for (const resource of selected.resources) {
    const renderer = new Renderer();
    const omit = (href, reason) => {
      unresolved.push({ id: resource.id, href, reason });
      return null;
    };
    const resolve = href => {
      if (/^https?:\/\//i.test(href)) return href;
      // Fragments need explicit generated anchor support; report rather than
      // emitting broken links. No automatic fallback to repository URLs.
      if (href.includes('#') || href.includes('?')) return omit(href, 'unverified_fragment_or_query');
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('/') || href.includes('\\'))
        return omit(href, 'unsupported_reference');
      try {
        const target = fs.realpathSync(path.resolve(path.dirname(resource.absolute), decodeURIComponent(href)));
        return bySource.get(target) ?? omit(href, 'not_selected');
      } catch {
        return omit(href, 'not_selected');
      }
    };
    renderer.html = token => escape(token.text);
    renderer.link = function(token) {
      const label = this.parser.parseInline(token.tokens);
      const href = resolve(token.href);
      return href ? '<a href="' + escape(href) + '">' + label + '</a>' : label;
    };
    // Source reproduction is a separately selected artifact, not an implicit
    // consequence of projecting a Markdown source.
    renderer.image = token => { omit(token.href, 'image_not_projected'); return escape(token.text); };
    // Attach the experimental help to the first table, or the end of a
    // non-table resource. No change to other resources' HTML.
    const topics = resource.contextualHelp || [];
    const help = contextualHelp(topics);
    let attached = false;
    if (help) renderer.table = function(token) {
      const table = Renderer.prototype.table.call(this, token);
      if (attached) return table;
      attached = true;
      return help + table;
    };
    const body = marked.parse(resource.body, { renderer, async: false }) + (attached ? '' : help);
    let html=page(resource.title, book, resource.editorialEdit?'<article id="resource-'+resource.id+'">'+body+'</article>':body,
      resource.interactiveTable,{id:resource.id,sha256:resource.sha256,implementationSha256:inputs.implementation_sha256},topics);
    if(resource.editorialEdit){
      const edit=editorialSurface({book:book.id,sources:{['resource-'+resource.id]:editorialSource(resource.absolute,resource.sha256)},
        identity:{resource:resource.id,implementation:inputs.implementation_sha256}});
      html=html.replace('</body>',edit+'</body>');
    }
    files.set(resource.route,html);
  }
  files.set(indexRoute, page('Ressources', book, '<h1>Ressources</h1><ul>' +
    selected.resources.map(r => '<li><a href="' + r.route + '">' + escape(r.title) + '</a></li>').join('') +
    '</ul>'));
  const receipt = {
    schema: 'living-book.resource-projection/v1',
    book_id: book.id,
    input_sha256,
    implementation_sha256: inputs.implementation_sha256,
    selection_sha256: inputs.selection_sha256,
    selection_revision: inputs.selection_revision,
    resources: inputs.resources,
    // This is a declared, bounded coverage report, not a discovery pass over
    // all Corpus knowledge. The underlying judgments remain source records.
    coverage: {
      scope: 'declared-selection-only',
      selected: selected.resources.map(r => r.id),
      deferred: selected.dispositions.filter(d => d.disposition === 'DEFERRED').map(d => d.id),
      excluded: selected.dispositions.filter(d =>
        ['NO_IMPACT', 'REJECTED', 'SUPERSEDED'].includes(d.disposition)).map(d => d.id),
      unresolved_link_count: unresolved.length
    },
    delta_dispositions: selected.dispositions,
    artifacts: [...files].map(([route, bytes]) => ({ route, sha256: sha(bytes), size: Buffer.byteLength(bytes) })),
    unresolved
  };
  // Receipt is intentionally outside the public site tree. All selection and
  // rendering checks complete before any output is made visible.
  const staging = fs.mkdtempSync(path.join(parent, '.living-book-resources-'));
  try {
    for (const [route, bytes] of files) {
      const file = path.join(staging, 'site', route.slice(1));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    fs.writeFileSync(path.join(staging, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
    if (fs.existsSync(destination)) throw new Error('Output already exists: ' + destination);
    fs.renameSync(staging, destination);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
  return receipt;
}

// Public resource reader; no worktree content, remote fetch, or arbitrary refs.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as yaml from 'js-yaml';
import { loadWeeklyRegistry } from './registry-context.js';
import { repoVisibility } from './privacy-views.js';
import { publicDocumentMetadata } from './corpus-portal.js';
import { readPublishedFileAtRevision } from './corpus-sleep-cycle/published-corpus.js';

const MAX_METADATA = 4 * 1024 * 1024;
export const MAX_RESOURCE = 32 * 1024 * 1024;
const sha = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
const decoder = new TextDecoder('utf-8', { fatal: true });
function git(repo, args, input, maxBuffer = 16 * 1024 * 1024) {
  return execFileSync('git', ['-C', repo.path, ...args], {
    input, maxBuffer, timeout: 5000, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1',
      GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '', GIT_TERMINAL_PROMPT: '0' },
  });
}
function pathOK(value) {
  return typeof value === 'string' && value.split('/').every(part =>
    part && part !== '.' && part !== '..' && part.toLowerCase() !== '.git' &&
    !/[\x00-\x1f\x7f\\]/.test(part));
}
function origin(repo) {
  const raw = git(repo, ['remote', 'get-url', 'origin']).toString().trim();
  const match = raw.match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/i);
  return match?.[1] || null;
}
function currentRevision(repo) {
  const ref = git(repo, ['rev-parse', '--verify', 'refs/remotes/origin/' + repo.branch + '^{commit}']).toString().trim();
  if (!sha.test(ref)) throw Error('invalid_revision');
  return ref;
}
// Observe the executing checkout once, independently of the changing document
// refs. Only an admitted, clean, already published identity may be exposed.
// This is a startup source observation, not a loaded dependency attestation.
export function observeCorpusStartupSource(root,reader) {
  const repo={path:root,branch:'main'};
  try {
    const admitted=reader.listRepos().find(r=>r.name==='cogentia'&&r.branch===repo.branch);
    if(!admitted||origin(repo)?.toLowerCase()!==admitted.origin.toLowerCase())return null;
    const read=cmd=>git(repo,cmd).toString().trim();
    const revision=read(['rev-parse','HEAD']);
    if(!sha.test(revision)||revision!==admitted.revision||
       read(['branch','--show-current'])!==repo.branch||
       read(['status','--porcelain=v1','--untracked-files=all'])||
       read(['rev-parse','HEAD'])!==revision||currentRevision(repo)!==revision)return null;
    return Object.freeze({branch:repo.branch,revision,origin:admitted.origin});
  }catch{return null;}
}
function metadataPublic(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return true;
  for (const key of ['visibility', 'privacy_level', 'confidentiality', 'privacy']) {
    if (data[key] != null && !['public', 'false', ''].includes(String(data[key]).trim().toLowerCase())) return false;
  }
  for (const key of ['public_presence', 'publicPresence']) {
    if (data[key] != null && String(data[key]).trim().toLowerCase() !== 'full') return false;
  }
  return ![false, 'false'].includes(data.public) && ![false, 'false'].includes(data.published);
}
function metadataFile(file) { return /\.(md|markdown|ya?ml|json)$/i.test(file); }
function inspectMetadata(file, bytes) {
  try {
    const raw = decoder.decode(bytes);
    if (/\.json$/i.test(file)) return { public:metadataPublic(JSON.parse(raw)) };
    if (/\.ya?ml$/i.test(file)) return { public:metadataPublic(yaml.load(raw)) };
    if (!/^---[ \t]*\r?\n/.test(raw)) return {public:true};
    const match = raw.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!match) return {public:false};
    const data=yaml.load(match[1]);
    return {public:metadataPublic(data),metadata:publicDocumentMetadata(data)};
  } catch { return {public:false}; }
}
function tree(repo, revision) {
  const raw = git(repo, ['ls-tree', '-rlz', revision]).toString('utf8');
  return raw.split('\0').filter(Boolean).map(line => {
    const tab = line.indexOf('\t');
    const [mode, type, blob, length] = line.slice(0, tab).trim().split(/\s+/);
    return { file: line.slice(tab + 1), mode, type, blob, size: Number(length) };
  }).filter(x => x.type === 'blob' && /^100(644|755)$/.test(x.mode) &&
    sha.test(x.blob) && Number.isSafeInteger(x.size) && x.size >= 0 && pathOK(x.file));
}
function inspectBatch(repo, batch, withText=false) {
  if (!batch.length) return [];
  const out = git(repo, ['cat-file', '--batch'], batch.map(x => x.blob).join('\n') + '\n',
    batch.reduce((n, x) => n + x.size + 256, 0) + 4096);
  let offset = 0;
  const accepted = [];
  for (const entry of batch) {
    const end = out.indexOf(10, offset);
    const [blob, type, length] = out.subarray(offset, end).toString().split(' ');
    if (end < 0 || blob !== entry.blob || type !== 'blob' || Number(length) !== entry.size) throw Error('metadata_blob_missing');
    offset = end + 1;
    const bytes = out.subarray(offset, offset + entry.size);
    offset += entry.size + 1;
    if (bytes.length !== entry.size || out[offset - 1] !== 10) throw Error('metadata_blob_truncated');
    const inspected=inspectMetadata(entry.file,bytes);
    if(inspected.public)accepted.push({...entry,sha256:createHash('sha256').update(bytes).digest('hex'),metadata:inspected.metadata,...(withText?{text:decoder.decode(bytes)}:{})});
  }
  return accepted;
}
function manifest(repo, revision) {
  const accepted = [], pending = [];
  let size = 0;
  for (const entry of tree(repo, revision)) {
    if (!metadataFile(entry.file)) { accepted.push(entry); continue; }
    if (entry.size > MAX_METADATA) continue;
    if (size + entry.size > 8 * 1024 * 1024) {
      accepted.push(...inspectBatch(repo, pending.splice(0))); size = 0;
    }
    pending.push(entry); size += entry.size;
  }
  accepted.push(...inspectBatch(repo, pending));
  return new Map(accepted.map(x => [x.file, x]));
}

// Published-branch modification dates, not checkout mtimes or author metadata.
function modificationDates(repo, revision, entries) {
  const dates=new Map();
  const raw=git(repo,['log','--first-parent','--diff-merges=first-parent','--no-renames',
    '--format=%x00%ct','--name-only','-z',revision],undefined,32*1024*1024).toString('utf8');
  let date=null, firstPath=false;
  const tokens=raw.split('\0');
  for(let i=0;i<tokens.length;i++){
    let token=tokens[i];
    if(token==='' && /^\d+$/.test(tokens[i+1]||'')){
      const stamp=new Date(Number(tokens[++i])*1000);
      date=Number.isFinite(+stamp)?stamp.toISOString():null;
      firstPath=true;
      continue;
    }
    if(!token)continue;
    if(firstPath){token=token.replace(/^\n/,'');firstPath=false;}
    if(date&&entries.has(token)&&!dates.has(token))dates.set(token,date);
    if(dates.size===entries.size)break;
  }
  return dates;
}

function eligibleRepo(repo) {
  return repoVisibility(repo) === 'public' &&
    [repo.policy.visibility, repo.policy.privacy].every(v => v == null || ['public','false',''].includes(String(v).trim().toLowerCase())) &&
    (!repo.policy.public_presence || repo.policy.public_presence === 'full') &&
    pathOK(repo.name) && !repo.name.includes('/');
}

// Operator-side verification, independent of HTTP requests. A failed
// provider observation does not attest public visibility.
export function verifyPublicOrigins({ root, registryPath }) {
  const values = Object.create(null);
  for (const repo of loadWeeklyRegistry(root, registryPath).repos.filter(eligibleRepo)) {
    const actual = origin(repo);
    if (!actual || (repo.github_full_name && repo.github_full_name.toLowerCase() !== actual.toLowerCase())) throw Error('public_origin_mismatch');
    const remote = JSON.parse(execFileSync('gh', ['api', 'repos/' + actual, '--jq', '{full_name,private,visibility}'], {
      encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'],
    }));
    if (remote.private !== false || remote.visibility !== 'public') continue;
    if (String(remote.full_name).toLowerCase() !== actual.toLowerCase()) throw Error('public_origin_identity_mismatch');
    values[repo.name] = remote.full_name;
  }
  return { schema: 'cogentia.public-origins/v1', verified_at: new Date().toISOString(), origins: values };
}
export function readPublicOriginAttestation(value, { maxAgeMs = 24 * 60 * 60 * 1000, now = Date.now() } = {}) {
  const observed = Date.parse(value?.verified_at);
  if (value?.schema !== 'cogentia.public-origins/v1' || !Number.isFinite(observed) ||
      !Number.isFinite(maxAgeMs) || maxAgeMs <= 0 || observed > now || now - observed >= maxAgeMs ||
      !value.origins || typeof value.origins !== 'object' || Array.isArray(value.origins)) throw Error('public_origin_attestation_unavailable_or_stale');
  return value.origins;
}

// Explicit deployment admission binds local repository names to independently
// verified public origins. Reload registry for every request so revocation wins.
export function createPublicResourceReader({ root, registryPath, admittedOrigins }) {
  const cache = new Map();
  function admissions() {
    const values = typeof admittedOrigins === 'function' ? admittedOrigins() : admittedOrigins;
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('public_origins_required');
    return values;
  }
  function repositories() {
    const values = admissions();
    return loadWeeklyRegistry(root, registryPath).repos.filter(repo =>
      eligibleRepo(repo) && Object.hasOwn(values, repo.name)).map(repo=>({...repo, admittedOrigin:values[repo.name]}));
  }
  function locate(repo) {
    const actualOrigin = origin(repo);
    const declared = repo.admittedOrigin;
    if (!actualOrigin || typeof declared !== 'string' || actualOrigin.toLowerCase() !== declared.toLowerCase() ||
      (repo.github_full_name && repo.github_full_name.toLowerCase() !== actualOrigin.toLowerCase())) return null;
    const revision = currentRevision(repo);
    return { repo, revision, origin: actualOrigin };
  }
  function listRepos() {
    return repositories().flatMap(repo => {
      try { const found = locate(repo); return found ? [{ name: repo.name, branch: repo.branch,
        revision: found.revision, origin: found.origin }] : []; } catch { return []; }
    });
  }
  function resolve(name) {
    const repo = repositories().find(x => x.name === name);
    if (!repo) return null;
    const found = locate(repo);
    if (!found) return null;
    const key = [repo.path, found.origin, found.revision].join('\0');
    let cached = cache.get(name);
    if (cached?.key !== key) {
      cached = { key, entries: manifest(repo, found.revision) }; cache.set(name, cached);
    }
    return { ...found, entries: cached.entries, cached };
  }
  function list(name, directory = '', revision) {
    if (directory && !pathOK(directory)) return null;
    const found = resolve(name);
    if (!found || (revision && revision!==found.revision)) return null;
    if(!found.cached.dates){
      try {found.cached.dates=modificationDates(found.repo,found.revision,found.entries);}
      catch {found.cached.dates=new Map();} // unavailable dates never substitute checkout time
    }
    const dates=found.cached.dates;
    const prefix = directory ? directory + '/' : '';
    const entries = new Map();
    for (const [file, entry] of found.entries) {
      if (!file.startsWith(prefix)) continue;
      const relative = file.slice(prefix.length), i = relative.indexOf('/');
      if (i >= 0) {
        const child = relative.slice(0, i);
        const previous=entries.get(child)?.modifiedAt||null;
        const date=dates.get(file)||null;
        entries.set(child, { name: child, type: 'directory', modifiedAt:date&&(!previous||date>previous)?date:previous });
      } else entries.set(relative, { name: relative, type: 'file', size: entry.size, blob: entry.blob, modifiedAt:dates.get(file)||null });
    }
    if (directory && !entries.size) return null;
    return { name, directory, branch: found.repo.branch, revision: found.revision, origin: found.origin,
      entries: [...entries.values()].sort((a,b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1)) };
  }
  function referenceInventory(name) {
    const found=resolve(name);
    if(!found)return null;
    const directories=new Set();
    for(const file of found.entries.keys()){
      const parts=file.split('/');
      for(let i=1;i<parts.length;i++)directories.add(parts.slice(0,i).join('/'));
    }
    return {branch:found.repo.branch,revision:found.revision,origin:found.origin,
      files:found.entries,directories,maxResource:MAX_RESOURCE};
  }
  function samePublishedBlobAtRevision(name,file,revision) {
    if(!pathOK(file)||!sha.test(revision))return false;
    const found=resolve(name), current=found?.entries.get(file);
    if(!current)return false;
    if(revision===found.revision)return true;
    try {
      // The exact historic bytes must still be admitted at the current ref.
      // No exposure of deleted or modified historical content.
      if(git(found.repo,['cat-file','-t',revision]).toString().trim()!=='commit')return false;
      git(found.repo,['merge-base','--is-ancestor',revision,found.revision]);
      const row=git(found.repo,['--literal-pathspecs','ls-tree','-z',revision,'--',file]).toString('utf8');
      return row===current.mode+' blob '+current.blob+'\t'+file+'\0';
    } catch {return false;}
  }
  function read(name, file, revision) {
    if (!pathOK(file)) return null;
    const found = resolve(name);
    const entry = found?.entries.get(file);
    if (!entry) return null;
    if (entry.size > MAX_RESOURCE) return { tooLarge: true, size: entry.size };
    if (revision && revision!==found.revision && !samePublishedBlobAtRevision(name,file,revision))return null;
    const source = readPublishedFileAtRevision(found.repo, revision || found.revision, file, { maxBytes: MAX_RESOURCE });
    if(source.blob!==entry.blob)return null;
    return { name, file, branch: found.repo.branch, origin: found.origin, ...source,
      metadata:entry.metadata || {}, size: source.bytes.length, sha256: createHash('sha256').update(source.bytes).digest('hex') };
  }
  // Bounded operator-side snapshot of admitted documentary inputs, without
  // per-file Git subprocesses or a checkout. Not an HTTP bulk-download route.
  function textSnapshot(name, revision, visit) {
    const found=resolve(name);
    if(!found||found.revision!==revision)throw Error('published_snapshot_changed');
    const files=[...found.entries.values()].filter(e=>/\.md$/i.test(e.file)||e.file==='.cogentiaignore'||/^projects\/[^/]+\/corpus\.yml$/.test(e.file));
    if(files.some(e=>e.size>MAX_METADATA)||files.reduce((n,e)=>n+e.size,0)>96*1024*1024)throw Error('published_snapshot_too_large');
    const result=visit?null:new Map(),batch=[];let size=0,count=0;
    function flush(){for(const e of inspectBatch(found.repo,batch.splice(0),true)){if(visit)visit(e.file,e.text);else result.set(e.file,e.text);count++;}size=0;}
    for(const entry of files){if(size+entry.size>8*1024*1024)flush();batch.push(entry);size+=entry.size;}
    flush();
    if(count!==files.length||resolve(name)?.revision!==revision)throw Error('published_snapshot_changed');
    return result;
  }
  // Exact published-text discovery complements the worktree FTS index.
  // Read only admitted paths from the current revision; never return grep snippets.
  function literalSearch(query,{scope,status}={}) {
    if(typeof query!=='string'||query.length<(scope?2:3)||query.length>160||/[\x00-\x1f\x7f]/.test(query))return [];
    const results=[];
    const deadline=Date.now()+3500;
    const needle=query.toLocaleLowerCase('fr');
    const repos=listRepos();
    if(scope&&status&&[...scope.keys()].some(name=>!repos.some(r=>r.name===name)))status.complete=false;
    for(const repo of repos){
      if(scope&&!scope.has(repo.name))continue;
      if(Date.now()>deadline){if(status)status.complete=false;break;}
      const found=resolve(repo.name);if(!found||found.revision!==repo.revision){if(status)status.complete=false;continue;}
      const paths=[...found.entries.keys()].filter(file=>!scope||scope.get(repo.name).has(file));
      const hits=new Set(paths.filter(file=>file.toLocaleLowerCase('fr').includes(needle)&&/\.(md|markdown|json|ya?ml)$/i.test(file)));
      try{
        const targets=scope?paths.filter(p=>/\.(md|markdown)$/i.test(p)).map(p=>':(literal)'+p):['*.md','*.markdown'];
        const raw=targets.length?git(found.repo,['grep','--no-textconv','-i','-F','-l','-z','-e',query,found.revision,'--',...targets],undefined,2*1024*1024).toString('utf8'):'';
        for(const row of raw.split('\0'))if(row.startsWith(found.revision+':'))hits.add(row.slice(found.revision.length+1));
      }catch(e){if(e.status!==1){if(status)status.complete=false;continue;}}
      for(const file of hits){if(scope&&!scope.get(repo.name).has(file))continue;const entry=found.entries.get(file);if(!entry||entry.size>MAX_RESOURCE||/^(llms(?:-full)?\.txt)$/.test(file))continue;
        results.push({repo:repo.name,path:file,visibility:'public',score:(file.toLocaleLowerCase('fr').includes(needle)?4:0)+((entry.metadata?.title||'').toLocaleLowerCase('fr').includes(needle)?3:0)+(entry.metadata?.document_role==='source'?2:0)});}
    }
    if(status)status.total_matches=results.length;
    return results.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.repo.localeCompare(b.repo)).slice(0,30);
  }
  function recentDocuments(limit=40) {
    const results=[];const deadline=Date.now()+5000;
    for(const repo of listRepos()){
      if(Date.now()>deadline)break;
      const found=resolve(repo.name);if(!found||found.revision!==repo.revision)continue;
      if(!found.cached.dates){try{found.cached.dates=modificationDates(found.repo,found.revision,found.entries);}catch{continue;}}
      for(const [file,entry] of found.entries){
        const m=entry.metadata||{},date=found.cached.dates.get(file);
        if(!date||!m.title||!m.visibility||m.visibility!=='public'||!(/\.md$/i.test(file))||entry.size>MAX_RESOURCE)continue;
        if(/(^|\/)(?:archive|archives|legacy|history|generated|site|tests?|fixtures|projections)(\/|$)/i.test(file)||/(^|\/)(?:README|AGENTS|index|concepts|documents|corpus-status)\.md$/i.test(file))continue;
        if(!['source','trail','research','annex','magazine','operational'].includes(m.document_role||''))continue;
        results.push({repo:repo.name,path:file,title:m.title,description:m.description||null,modifiedAt:date,revision:found.revision,url:'/'+[repo.name,...file.split('/')].map(encodeURIComponent).join('/')});
      }
    }
    return results.sort((a,b)=>b.modifiedAt.localeCompare(a.modifiedAt)||a.url.localeCompare(b.url)).slice(0,Math.min(50,Math.max(1,limit)));
  }
  return { listRepos, list, read, referenceInventory, samePublishedBlobAtRevision, textSnapshot, literalSearch, recentDocuments };
}

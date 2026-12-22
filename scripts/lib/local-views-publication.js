import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

export const CORE_PUBLIC_VIEWS = Object.freeze({
  'corpus-state': 'corpus-state.md',
  'corpus-state-json': 'corpus-state.json',
  'current-issues-list': 'current-issues-list.md',
  'continuations-list': 'continuations-list.md',
});
export const DASHBOARD_PUBLIC_VIEWS = Object.freeze({
  'fix-bugs-first-dashboard': 'fix-bugs-first-dashboard.md',
  'fix-bugs-first-dashboard-json': 'fix-bugs-first-dashboard.json',
  'fix-bugs-first-dashboard-html': 'fix-bugs-first-dashboard.html',
});
export function renderPublicContinuationInventory(counts, generatedAt = new Date().toISOString()) {
  const {alive,hibernating,closed} = counts;
  if (![alive,hibernating,closed].every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('Invalid continuation inventory');
  return `---\ntitle: Continuation inventory (aggregate only)\nvisibility: public\ngenerated_by: cogentia.js\ngenerated_at: ${generatedAt}\ncontent_type: aggregate\n---\n\n# Continuation inventory\n\n| Liveness | Count |\n|---|---:|\n| Alive | ${alive} |\n| Hibernating | ${hibernating} |\n| Closed | ${closed} |\n| Total | ${alive+hibernating+closed} |\n\nIndividual continuations, titles, questions and references are not part of this public projection. Use the authorized CPS work and judgment surfaces for details.\n`;
}
function publicMarkdown(text) {
  const frontmatter=text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  return frontmatter && /^visibility: public\s*$/m.test(frontmatter) && !/^(?:public|published): false\s*$/m.test(frontmatter);
}
function validate(id, content) {
  if (!Object.hasOwn(CORE_PUBLIC_VIEWS,id)&&!Object.hasOwn(DASHBOARD_PUBLIC_VIEWS,id)) throw new Error(`Not admitted for public publication: ${id}`);
  if(typeof content!=='string'||!content.trim())throw new Error(`Empty public view: ${id}`);
  if(id==='corpus-state-json') {
    const r=JSON.parse(content); if(r.ok!==true||!r.generated_at||!r.local_sqlite||!r.local_embeddings) throw new Error('Invalid corpus state');
  } else if(id==='fix-bugs-first-dashboard-json') {
    const r=JSON.parse(content); if(r.schema!=='cogentia.fix-bugs-first-dashboard.v1'||r.metadata?.visibility!=='public')throw new Error('Dashboard is not public');
  } else if(id==='fix-bugs-first-dashboard-html') {
    if(!/^<!DOCTYPE html>/i.test(content.trimStart()))throw new Error('Invalid dashboard HTML');
  } else {
    if(!publicMarkdown(content))throw new Error(`No explicit public visibility: ${id}`);
    if(id==='continuations-list'&&!/^content_type: aggregate\s*$/m.test(content))throw new Error('Only aggregate continuation inventory is public');
  }
}
// Caller supplies freshly generated, admitted projections, never arbitrary corpus files.
export function publishLocalViews(entries,{directory='/srv/views',dryRun=false}={}) {
  const allowed={...CORE_PUBLIC_VIEWS,...DASHBOARD_PUBLIC_VIEWS};
  const items=Object.entries(entries).map(([id,content])=>{validate(id,content);return {id,content,file:allowed[id]};});
  if(!items.length)throw new Error('No public views selected');
  if(!dryRun) {
    const stat=fs.lstatSync(directory);
    if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('Views destination must be an existing directory');
    fs.accessSync(directory,fs.constants.W_OK);
    // Validate the entire batch before changing any file.
    for(const item of items) {
      const target=path.join(directory,item.file);
      if(fs.existsSync(target)||fs.lstatSync(target,{throwIfNoEntry:false})) {
        if(!fs.lstatSync(target).isFile())throw new Error(`Unexpected destination: ${item.file}`);
      }
    }
  }
  const results=[];
  for(const item of items) {
    const target=path.join(directory,item.file);
    if(!dryRun) {
      const temporary=path.join(directory,`.views-${randomBytes(12).toString('hex')}.tmp`);
      try {
        fs.writeFileSync(temporary,item.content,{encoding:'utf8',mode:0o644,flag:'wx'});
        fs.renameSync(temporary,target);
        if(fs.readFileSync(target,'utf8')!==item.content)throw new Error(`Verification failed: ${item.file}`);
      } finally { fs.rmSync(temporary,{force:true}); }
    }
    results.push({view:item.id,success:true,target,dry_run:dryRun});
  }
  return {ok:true,target:'local',directory,dry_run:dryRun,published:results.length,failed:0,results};
}

// Startup source observation, not an instruction to select a version.
import path from 'node:path';
import {lstatSync} from 'node:fs';
import {observeGitResourceWorktree} from '../../../operium/lib/ops/source-input-closure.js';
import {runGit} from '../ops/git-sync-clean-repos.js';

export const MCP_CANONICAL_ROOT='/srv/cogentia/repos/cogentia';
export const MCP_SOURCE_BRANCHES=Object.freeze({cogentia:'main',Inox:'master',inseme:'main',operium:'main'});
// A deliberately narrow first qualification: the owner-operated webhook
// enrollment executable and its dedicated test are independent entrypoints,
// not imports of MCP, Consent or ONA. All other paths remain conservative.
// Do not use a suffix rule: docs, tests, and scripts can be runtime inputs.
const independentEntrypoints=Object.freeze({
 inseme:Object.freeze([
  'apps/platform/scripts/enroll-jhn-github-webhooks.mjs',
  'apps/platform/scripts/test-enroll-jhn-github-webhooks.test.mjs'
 ])
});
// Positive consumer scope: the JavaScript graph workers and browser recipe
// interpreter consume these Inox resources, not the historical runtime or
// independently developed tools. Use the existing Operium resource observer
// to check their real bytes against the canonical commit. This is a declared
// MCP resource contract, not an inferred complete dynamic execution graph.
// A new consumer dependency must extend the contract at the point of change.
const mcpInoxResources=Object.freeze([
 'experiments/javascript-inox','tools/inox-image','package.json','package-lock.json'
]);
const mcpInoxParentScopes=Object.freeze(['experiments/package.json','tools/package.json']);
const overlaps=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
const independentInoxPath=file=>file.split('/').every(part=>part&&part!=='.'&&part!=='..')&&
 ![...mcpInoxResources,...mcpInoxParentScopes].some(p=>overlaps(file,p));
function verifyInoxResources(root,revision){
 const repo='Inox',base=path.dirname(root),resources=[...mcpInoxResources];
 // Intermediate package scopes affect module loading too; include any
 // present scope in the proof, and reject unexpected/uncommitted scopes.
 for(const scope of mcpInoxParentScopes){
  try{lstatSync(path.join(base,repo,scope));resources.push(scope);}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const proof=observeGitResourceWorktree(base,repo,revision,resources);
 return proof.matchesCommittedResources&&proof.headMatchesRevision;
}
export function classifyMcpWorktree(repo,status,{consumer=null,qualifiedInoxResources=false}={}){
 const entries=status.split('\0').filter(Boolean);
 const independent=independentEntrypoints[repo]||[];
 // --no-renames prevents a renamed runtime input disappearing into an
 // excluded destination. Unknown, unmerged and malformed records block.
 const relevant=entries.filter(row=>{
  if(row[2]!==' '||!/^(?:\?\?|[ MADT][ MADT])$/.test(row.slice(0,2)))return true;
  if(consumer==='mcp'&&repo==='Inox'&&qualifiedInoxResources&&
     /^(?:\?\?|[ MAD][ MAD])$/.test(row.slice(0,2))&&
     independentInoxPath(row.slice(3)))return false;
  return !independent.includes(row.slice(3));
 });
 return {dirty:entries.length>0,execution_dirty:relevant.length>0,
  independent_work_count:entries.length-relevant.length};
}
export function observeMcpSources(root=MCP_CANONICAL_ROOT,git=runGit,{publishedOnly=false,consumer=null,verifyResources=verifyInoxResources}={}){
 const sources={};
 for(const [name,branch] of Object.entries(MCP_SOURCE_BRANCHES)){
  const repo=path.join(path.dirname(root),name);
  try{
   const actual=git(repo,['branch','--show-current']);
   const revision=git(repo,['rev-parse','HEAD']);
   const status=git(repo,['status','--porcelain=v1','-z','--no-renames','--untracked-files=all'],{raw:true});
   let state=classifyMcpWorktree(name,status,{consumer});
   if(name==='Inox'&&consumer==='mcp'&&state.dirty){
    const candidate=classifyMcpWorktree(name,status,{consumer,qualifiedInoxResources:true});
    // Only the consumer's independently verified resource surface can
    // justify non-blocking WIP. Unknown or relevant changes still block.
    if(!candidate.execution_dirty&&actual===branch){
     try{if(verifyResources(root,revision)===true)state=candidate;}
     catch{} // retain the observed execution_dirty state when proof is unavailable
    }
   }
   // Health exposes only qualified inputs matching an already fetched
   // published ref, never a private branch name or an unpublished SHA.
   sources[name]=publishedOnly&&(actual!==branch||state.execution_dirty||
     git(repo,['rev-parse','refs/remotes/origin/'+branch])!==revision)
     ?null:{branch:actual,revision,...state};
  }catch{sources[name]=null;}
 }
 return sources;
}

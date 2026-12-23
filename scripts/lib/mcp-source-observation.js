// Startup source observation, not an instruction to select a version.
import path from 'node:path';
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
// MCP's JavaScript graph workers and browser recipe interpreter consume
// experiments/javascript-inox and tools/inox-image, not the historical TS
// compiler. The historical REPL runs in a distinct agent-gateway process
// using builds/inox.js. Its build inputs are not MCP incarnation inputs.
// This qualification is deliberately consumer-specific and path-exact;
// additions, removals, type changes, unknown paths and other consumers
// stay conservative. It does not qualify the generated historical build
// or authorize a fast-forward of a dirty checkout.
const mcpIndependentInoxModifications=new Set([
 'lib/inox.ts','scripts/test-area-destruction.js'
]);
export function classifyMcpWorktree(repo,status,{consumer=null}={}){
 const entries=status.split('\0').filter(Boolean);
 const independent=independentEntrypoints[repo]||[];
 // --no-renames prevents a renamed runtime input disappearing into an
 // excluded destination. Unknown, unmerged and malformed records block.
 const relevant=entries.filter(row=>{
  if(row[2]!==' '||!/^(?:\?\?|[ MADT][ MADT])$/.test(row.slice(0,2)))return true;
  if(consumer==='mcp'&&repo==='Inox'&&/^(?: M|M |MM)$/.test(row.slice(0,2))&&
     mcpIndependentInoxModifications.has(row.slice(3)))return false;
  return !independent.includes(row.slice(3));
 });
 return {dirty:entries.length>0,execution_dirty:relevant.length>0,
  independent_work_count:entries.length-relevant.length};
}
export function observeMcpSources(root=MCP_CANONICAL_ROOT,git=runGit,{publishedOnly=false,consumer=null}={}){
 const sources={};
 for(const [name,branch] of Object.entries(MCP_SOURCE_BRANCHES)){
  const repo=path.join(path.dirname(root),name);
  try{
   const actual=git(repo,['branch','--show-current']);
   const revision=git(repo,['rev-parse','HEAD']);
   const state=classifyMcpWorktree(name,git(repo,['status','--porcelain=v1','-z','--no-renames','--untracked-files=all'],{raw:true}),{consumer});
   // Health exposes only qualified inputs matching an already fetched
   // published ref, never a private branch name or an unpublished SHA.
   sources[name]=publishedOnly&&(actual!==branch||state.execution_dirty||
     git(repo,['rev-parse','refs/remotes/origin/'+branch])!==revision)
     ?null:{branch:actual,revision,...state};
  }catch{sources[name]=null;}
 }
 return sources;
}

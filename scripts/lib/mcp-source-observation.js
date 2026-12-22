// Startup source observation, not an instruction to select a version.
import path from 'node:path';
import {runGit} from '../ops/git-sync-clean-repos.js';

export const MCP_CANONICAL_ROOT='/srv/cogentia/repos/cogentia';
export const MCP_SOURCE_BRANCHES=Object.freeze({cogentia:'main',Inox:'master',inseme:'main',operium:'main'});
export function observeMcpSources(root=MCP_CANONICAL_ROOT,git=runGit,{publishedOnly=false}={}){
 const sources={};
 for(const [name,branch] of Object.entries(MCP_SOURCE_BRANCHES)){
  const repo=path.join(path.dirname(root),name);
  try{
   const actual=git(repo,['branch','--show-current']);
   const revision=git(repo,['rev-parse','HEAD']);
   const dirty=Boolean(git(repo,['status','--porcelain','--untracked-files=normal']));
   // Health exposes only a clean observation matching an already fetched
   // published ref, never a private branch name or an unpublished SHA.
   sources[name]=publishedOnly&&(actual!==branch||dirty||
     git(repo,['rev-parse','refs/remotes/origin/'+branch])!==revision)
     ?null:{branch:actual,revision,dirty};
  }catch{sources[name]=null;}
 }
 return sources;
}

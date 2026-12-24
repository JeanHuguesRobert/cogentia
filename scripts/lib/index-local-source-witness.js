/** Observe local documentary sources, not a remote snapshot. Missing
 * checkouts cannot be interpreted as empty repositories. Unrelated code
 * WIP is not a documentary dependency. No fetch, checkout or publication.
 */
import {execFileSync} from 'node:child_process';
import {readFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const revision=/^[0-9a-f]{40,64}$/;
const documentaryPaths=[':(icase,glob)**/*.md',':(icase,glob)**/*.yaml',':(icase,glob)**/*.yml',':(icase,glob)**/*.json',':(glob)**/.cogentiaignore'];
function git(repo,...args){
 return execFileSync('git',['-C',repo,...args],{encoding:'utf8',timeout:5000,maxBuffer:2*1024*1024,
  env:{...process.env,GIT_OPTIONAL_LOCKS:'0'},stdio:['ignore','pipe','pipe']}).trim();
}
export function observeLocalIndexSources(ctx){
 const fail=(reason,repo)=>({ok:false,reason,...(repo?{repo}:{})});
 try{
  const raw=readFileSync(ctx.configPath);
  if(JSON.stringify(JSON.parse(raw))!==JSON.stringify(ctx.config))return fail('registry_changed');
  if(!ctx.repos.length||new Set(ctx.repos.map(r=>r.name)).size!==ctx.repos.length)return fail('invalid_registry');
  const observed=[];let cached_drift=0,cached_unknown=0;
  for(const r of ctx.repos){
   let head,branch,dirty;
   try{
    if(realpathSync(git(r.path,'rev-parse','--show-toplevel'))!==realpathSync(r.path))return fail('checkout_root_mismatch',r.name);
    head=git(r.path,'rev-parse','--verify','HEAD');
    branch=git(r.path,'symbolic-ref','--short','HEAD');
    dirty=git(r.path,'status','--porcelain=v1','--untracked-files=all','--',...documentaryPaths);
   }catch{return fail('checkout_unavailable',r.name)}
   if(!revision.test(head)||branch!==r.branch)return fail('checkout_branch_mismatch',r.name);
   if(dirty)return fail('documentary_checkout_dirty',r.name);
   let cached='';
   try{cached=git(r.path,'rev-parse','--verify','refs/remotes/origin/'+r.branch)}catch{}
   if(!revision.test(cached))cached_unknown++;
   else if(cached!==head)cached_drift++;
   observed.push([r.name,r.branch,head]);
  }
  observed.sort((a,b)=>a[0].localeCompare(b[0]));
  // Ignored local issue packets and accepted judgments remain existing index
  // inputs; this witness is NOT a hash of all input bytes or remote freshness.
  return {ok:true,scope:'local_worktrees',source_observation_hash:hash(JSON.stringify([hash(raw),observed])),
    source_repo_count:observed.length,cached_drift,cached_unknown};
 }catch{return fail('registry_or_source_observation_failed')}
}

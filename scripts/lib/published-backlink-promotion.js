import {createHash} from 'node:crypto';

const digest=text=>createHash('sha256').update(text).digest('hex');
const blockPattern=/^<!-- BEGIN_AUTO: backlinks -->[ \t]*\r?\n[\s\S]*?^<!-- END_AUTO: backlinks -->[ \t]*(?=\r?$)/gm;
function block(text){
  const matches=[...text.matchAll(blockPattern)];
  if(matches.length!==1)return null;
  const m=matches[0];
  return {start:m.index,end:m.index+m[0].length,text:m[0],lines:m[0].split(/\r?\n/)};
}
// Strict first increment: only additions, existing row order and bytes intact.
// No copying of authored text from the worktree.
export function planBacklinkAddition(base,working,prove){
  const a=block(base),b=block(working);
  if(!a||!b)return {status:'deferred',reason:'noncanonical_or_ambiguous_block'};
  if(a.text===b.text)return {status:'unchanged'};
  const old=a.lines,newLines=b.lines;
  if(new Set(old).size!==old.length||new Set(newLines).size!==newLines.length)
    return {status:'deferred',reason:'duplicate_lines'};
  const additions=newLines.filter(l=>!old.includes(l));
  if(!additions.length||newLines.filter(l=>old.includes(l)).join('\n')!==old.join('\n'))
    return {status:'deferred',reason:'removal_or_reordering'};
  const evidence=[];
  for(const line of additions){
    const m=/^- \[([^\r\n]+)\]\(([^()\s]+)\)$/.exec(line);
    if(!m)return {status:'deferred',reason:'noncanonical_added_row'};
    const proof=prove({title:m[1],href:m[2]});
    if(!proof)return {status:'deferred',reason:'published_inverse_link_unproven'};
    evidence.push(proof);
  }
  const candidate=base.slice(0,a.start)+b.text+base.slice(a.end);
  return {status:'ready',candidate,base_sha256:digest(base),worktree_sha256:digest(working),candidate_sha256:digest(candidate),evidence,
    mixed:base.slice(0,a.start)+base.slice(a.end)!==working.slice(0,b.start)+working.slice(b.end)};
}

// The caller renders the entire block from an admitted, pinned source graph.
// Never use worktree rows as publication evidence. Refuse non-generator
// content and ambiguous boundaries; preserve every byte outside the block.
export function planBacklinkRefresh(base,working,body){
  const a=block(base);
  if(!a||base.split("<!-- BEGIN_AUTO: backlinks -->").length!==2||
    base.split("<!-- END_AUTO: backlinks -->").length!==2)
    return {status:"deferred",reason:"noncanonical_or_ambiguous_block"};
  const header=["### Backlinks","","*These documents link to this file:*"];
  const old=a.lines.slice(1,-1),fresh=body.split(/\r?\n/);
  const knownHeader=lines=>header.every((l,i)=>lines[i]===l);
  const oldRows=old.slice(3),newRows=fresh.slice(3);
  const empty="- *(No visible backlinks in this view.)*";
  const linked=l=>/^- \[[^\r\n\]]+\]\([^()\s]+\)$/.test(l);
  // Older generated blocks may contain plain titles or duplicate rows.
  if(!knownHeader(old)||!oldRows.length||oldRows.some(l=>!/^-[ \t]+[^\r\n]+$/.test(l)))
    return {status:"deferred",reason:"noncanonical_generated_rows"};
  if(!knownHeader(fresh)||!newRows.length||
     !(newRows.length===1&&newRows[0]===empty)&&!newRows.every(linked))
    return {status:"deferred",reason:"unrenderable_published_rows"};
  const nl=a.text.includes("\r\n")?"\r\n":"\n";
  const replacement=[a.lines[0],...fresh,a.lines.at(-1)].join(nl);
  const candidate=base.slice(0,a.start)+replacement+base.slice(a.end);
  if(candidate===base)return {status:"unchanged"};
  function difference(left,right){
    const counts=new Map();for(const l of right)counts.set(l,(counts.get(l)||0)+1);
    return left.filter(l=>{const n=counts.get(l)||0;if(!n)return true;counts.set(l,n-1);return false;});
  }
  const added_rows=difference(newRows,oldRows),removed_rows=difference(oldRows,newRows);
  return {status:"ready",candidate,base_sha256:digest(base),worktree_sha256:digest(working),
    candidate_sha256:digest(candidate),cleanable:working===base||working===candidate,
    additions:added_rows.length,removals:removed_rows.length,added_rows,removed_rows};
}

// Main-first optimistic application. The exact new blob is staged, never the
// dirty working file. Existing staged work is a boundary, not something to
// reset. The caller verifies the provider/source pins before this operation.
export async function commitPinnedBacklinks(repo,{revision,branch,files,message}){
  const {execFileSync}=await import('node:child_process');
  const fs=await import('node:fs');
  const path=await import('node:path');
  const git=(args,input)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',input,stdio:['pipe','pipe','pipe'],timeout:60000});
  const names=files.map(f=>f.path).sort();
  const sameNames=(raw,expected)=>JSON.stringify(raw.split('\0').filter(Boolean).sort())===JSON.stringify(expected);
  const checkHead=()=>{
    if(git(['symbolic-ref','--short','HEAD']).trim()!==branch||git(['rev-parse','HEAD']).trim()!==revision||
       git(['rev-parse','refs/remotes/origin/'+branch]).trim()!==revision)throw Error('target_ref_changed');
  };
  if(!files.length||new Set(names).size!==names.length)throw Error('invalid_target_set');
  checkHead();
  if(git(['diff','--cached','--name-only','-z']))throw Error('existing_staged_work');
  for(const f of files){
    if(typeof f.path!=='string'||f.path.split('/').some(x=>!x||x==='.'||x==='..')||/[\0\r\n\\]/.test(f.path))
      throw Error('invalid_target_path');
    const full=path.resolve(repo,f.path);
    if(!fs.lstatSync(full).isFile()||fs.realpathSync(full)!==path.resolve(fs.realpathSync(repo),f.path))
      throw Error('target_not_regular');
    if(digest(fs.readFileSync(full))!==f.worktree_sha256||digest(f.candidate)!==f.candidate_sha256)
      throw Error('target_bytes_changed');
    const row=git(['--literal-pathspecs','ls-files','--stage','-z','--',f.path]);
    if(row!=='100644 '+f.base_blob+' 0\t'+f.path+'\0')throw Error('target_index_changed');
    if(digest(git(['show',revision+':'+f.path]))!==f.base_sha256)throw Error('target_base_changed');
  }
  const staged=files.map(f=>({...f,blob:git(['hash-object','-w','--stdin'],f.candidate).trim()}));
  checkHead();
  if(git(['diff','--cached','--name-only','-z']))throw Error('staged_work_appeared');
  git(['update-index','-z','--index-info'],staged.map(f=>'100644 '+f.blob+'\t'+f.path+'\0').join(''));
  if(!sameNames(git(['diff','--cached','--name-only','-z']),names))throw Error('staged_scope_changed');
  for(const f of staged){
    if(git(['--literal-pathspecs','ls-files','--stage','-z','--',f.path])!=='100644 '+f.blob+' 0\t'+f.path+'\0')throw Error('staged_blob_changed');
  }
  checkHead();
  git(['commit','-m',message]);
  const commit=git(['rev-parse','HEAD']).trim();
  if(git(['rev-parse',commit+'^']).trim()!==revision||
     !sameNames(git(['diff-tree','--no-commit-id','--name-only','-r','-z',commit]),names))throw Error('commit_scope_mismatch_do_not_push');
  for(const f of staged){
    if(git(['rev-parse',commit+':'+f.path]).trim()!==f.blob)throw Error('commit_blob_mismatch_do_not_push');
    if(digest(fs.readFileSync(path.resolve(repo,f.path)))!==f.worktree_sha256)throw Error('worktree_changed_do_not_push');
  }
  return {commit,files:names};
}

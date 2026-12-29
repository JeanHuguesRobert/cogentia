// A bounded projection of committed source imports, not a second test registry.
import {execFileSync,spawnSync} from "node:child_process";
import {realpathSync} from "node:fs";
import path from "node:path";
import {inspectGitDelta} from "./calculette-git-delta.js";
import {downstream} from "./dependency-janus.js";

const sourcePatterns=["*.js","*.mjs","*.cjs","*.jsx","*.ts","*.tsx","*.mts","*.cts"];
const isTest=file=>/\.test\.(?:js|mjs|cjs)$/.test(file);
const importPattern=/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)["'](\.{1,2}\/[^"'\r\n]+)["']/g;
const grepPattern="(from|import|require)[[:space:](]*[\"'][.][.]?/";
function sourceEdges(git,revision){
 const files=new Set(git("ls-tree","-r","--name-only","-z",revision).split("\0").filter(Boolean));
 const result=git("grep","-n","-z","-I","-E",grepPattern,revision,"--",...sourcePatterns);
 const edges=new Map();
 let unresolved=0;
 for(const line of result.split("\n").filter(Boolean)){
  const [where,number,content]=line.split("\0");
  if(!where?.startsWith(revision+":")||!number||content===undefined)throw Error("unexpected_git_grep_record");
  const subject=where.slice(revision.length+1);
  for(const match of content.matchAll(importPattern)){
   const object=path.posix.normalize(path.posix.join(path.posix.dirname(subject),match[1]));
   if(!files.has(object)){unresolved++;continue;}
   const key=subject+"\0"+object;
   if(!edges.has(key))edges.set(key,{subject,object,predicate:"depends_on",source:revision+":"+subject+":"+number});
  }
 }
 return {files,edges:[...edges.values()],unresolved};
}
export function planAffectedTests({root,base,head="HEAD",depth=6}={}){
 const delta=inspectGitDelta({root,base,head,maxCommits:1});
 if(delta.status!=="verified_local_git")return {status:"unknown",reason:delta.reason,delta,candidates:[]};
 try{
  if(!Number.isInteger(depth)||depth<1||depth>20)throw Error("invalid_depth");
  const cwd=realpathSync(root);
  const git=(...args)=>{
   try{return execFileSync("git",args,{cwd,encoding:"utf8",timeout:15000,maxBuffer:16*1024*1024});}
   catch(e){if(args[0]==="grep"&&e.status===1)return "";throw e;}
  };
  const changed=git("diff","--name-only","--no-renames","-z",delta.base_sha,delta.head_sha).split("\0").filter(Boolean).sort();
  const after=sourceEdges(git,delta.head_sha),before=sourceEdges(git,delta.base_sha);
  const edges=new Map();
  for(const edge of [...after.edges,...before.edges]){
   const key=edge.subject+"\0"+edge.object;
   if(!edges.has(key))edges.set(key,edge);
  }
  const relations=[...edges.values()],candidates=new Map();
  const add=(file,trace)=>{
   if(!after.files.has(file)||!isTest(file))return;
   if(!candidates.has(file))candidates.set(file,{file,paths:[]});
   candidates.get(file).paths.push(trace);
  };
  for(const file of changed){
   add(file,{changed:file,path:[file],via:[]});
   for(const hit of downstream(relations,file,{depth}).entries)
    if(!hit.cycle)add(hit.id,{changed:file,path:hit.path,via:hit.via});
  }
  return {status:"planned",base_sha:delta.base_sha,head_sha:delta.head_sha,changed,
   coverage:{kind:"bounded_relative_literal_import_candidates",depth,edges:relations.length,
    unresolved_relative_matches:{base:before.unresolved,head:after.unresolved},
    limits:["same-line literal relative imports resolving to exact tracked paths only",
     "union of base/head edges; may overselect; no completeness claim",
     "computed imports, aliases, data/config dependencies and non-node-test checks not inferred"]},
   candidates:[...candidates.values()].sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0)};
 }catch(e){return {status:"unknown",reason:String(e.message||e).slice(0,200),delta,candidates:[]};}
}
// Run only the identified current committed checkout. Historical plans are
// evidence, not permission to execute historical code or silently switch trees.
export function runAffectedTests({root,plan,timeoutMs=120000}={}){
 if(plan?.status!=="planned"||!plan.candidates?.length)return {status:"not_run",reason:"no_qualified_candidates"};
 const cwd=realpathSync(root);
 const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",timeout:10000}).trim();
 if(git("rev-parse","HEAD")!==plan.head_sha||git("status","--porcelain","--untracked-files=normal"))
  return {status:"not_run",reason:"requires_clean_matching_head"};
 const files=plan.candidates.map(c=>c.file);
 if(files.some(f=>!isTest(f)||f.startsWith("-")||path.posix.isAbsolute(f)||f.split("/").includes("..")))
  return {status:"not_run",reason:"invalid_test_path"};
 const started=Date.now();
 const env={...process.env};
 // A nested invocation must be a new test runner, not an IPC worker of
 // an outer node:test process.
 delete env.NODE_TEST_CONTEXT;
 const result=spawnSync(process.execPath,["--test","--test-reporter=tap",...files],{cwd,env,encoding:"utf8",timeout:timeoutMs,maxBuffer:8*1024*1024});
 return {status:result.status===0&&!result.error?"completed":"failed",exit_code:result.status,
  error_code:result.error?.code||null,signal:result.signal||null,elapsed_ms:Date.now()-started,
  stdout:result.stdout||"",stderr:result.stderr||""};
}

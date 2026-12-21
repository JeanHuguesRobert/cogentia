import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {readPublishedFileAtRevision} from './corpus-sleep-cycle/published-corpus.js';
import {createPublicResourceReader,readPublicOriginAttestation} from './corpus-file-browser.js';
import {renderStaticProjection} from './navigation.js';

// Same semantic renderer, pinned public Git objects, no writes. The caller
// remains responsible for Git publication and reconciliation of local WIP.
export function openPublishedProjection(ctx,{attestationFile=process.env.CORPUS_PUBLIC_ORIGINS_FILE||'/var/lib/cogentia/state/public-corpus/origins.json'}={}){
  const origins=()=>readPublicOriginAttestation(JSON.parse(fs.readFileSync(attestationFile,'utf8')));
  const reader=createPublicResourceReader({root:ctx.registryRoot,registryPath:ctx.configPath,admittedOrigins:origins});
  const pins=reader.listRepos();
  if(!pins.length)throw Error('no_published_projection_sources');
  const byName=new Map(pins.map(p=>[p.name,p])),cache=new Map(),evidence=[];
  const registryRepo=ctx.repos.find(r=>path.resolve(r.path)===path.dirname(path.resolve(ctx.configPath)));
  const registryPin=registryRepo&&byName.get(registryRepo.name);
  if(!registryPin)throw Error('published_registry_not_admitted');
  const registryBytes=readPublishedFileAtRevision(registryRepo,registryPin.revision,path.basename(ctx.configPath),{maxBytes:4*1024*1024}).bytes;
  if(!registryBytes.equals(fs.readFileSync(ctx.configPath)))throw Error('published_registry_differs_from_worktree');
  function readPublished(repo,file){
    const key=repo+'\0'+file;
    if(!cache.has(key)){
      const pin=byName.get(repo);
      const entry=pin&&reader.read(repo,file,pin.revision);
      if(entry?.bytes){
        evidence.push({repo,path:file,revision:entry.revision,blob:entry.blob});
        cache.set(key,entry.bytes.toString('utf8'));
      }else cache.set(key,null);
    }
    return cache.get(key);
  }
  function verify(){
    if(JSON.stringify(reader.listRepos())!==JSON.stringify(pins)||!registryBytes.equals(fs.readFileSync(ctx.configPath)))throw Error("published_projection_inputs_changed");
  }
  return {reader,pins,evidence,readPublished,registryRevision:registryPin.revision,verify};
}

export function renderPublishedStaticProjection(ctx,options={}){
  const {reader,pins,evidence,readPublished,registryRevision,verify}=openPublishedProjection(ctx,options);
  const byName=new Map(pins.map(p=>[p.name,p]));
  const result=renderStaticProjection(ctx,{view:'public',readPublished,admittedNames:new Set(byName.keys())});
  const files=[["llms.txt",result.content],["llms-full.txt",result.fullContent]];
  const targets=pins.map(pin=>({repo:pin.name,revision:pin.revision,files:files.map(([file,text])=>{
    const current=reader.read(pin.name,file,pin.revision);
    return {path:file,up_to_date:!!current?.bytes&&current.bytes.equals(Buffer.from(text))};
  })}));
  verify();
  return {content:result.content,fullContent:result.fullContent,pins,evidence,registryRevision,targets};
}

// Inspection only: no fan-out, candidate files, or Git effects.
export function inspectPublishedStaticProjection(ctx,options={}){
  const r=renderPublishedStaticProjection(ctx,options);
  const digest=text=>createHash("sha256").update(text).digest("hex");
  return {ok:true,mode:"published_read_only",registry_revision:r.registryRevision,pins:r.pins,
    repos_listed:r.pins.length,repos_projected:0,
    repos_current:r.targets.filter(t=>t.files.every(f=>f.up_to_date)).length,
    pending:r.targets.filter(t=>t.files.some(f=>!f.up_to_date)),
    files:[{path:"llms.txt",sha256:digest(r.content)},{path:"llms-full.txt",sha256:digest(r.fullContent)}]};
}

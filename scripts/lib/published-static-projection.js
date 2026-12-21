import fs from 'node:fs';
import path from 'node:path';
import {readPublishedFileAtRevision} from './corpus-sleep-cycle/published-corpus.js';
import {createPublicResourceReader,readPublicOriginAttestation} from './corpus-file-browser.js';
import {renderStaticProjection} from './navigation.js';

// Same semantic renderer, pinned public Git objects, no writes. The caller
// remains responsible for Git publication and reconciliation of local WIP.
export function renderPublishedStaticProjection(ctx,{attestationFile=process.env.CORPUS_PUBLIC_ORIGINS_FILE||'/var/lib/cogentia/state/public-corpus/origins.json'}={}){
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
  const result=renderStaticProjection(ctx,{view:'public',readPublished,admittedNames:new Set(byName.keys())});
  return {content:result.content,fullContent:result.fullContent,pins,evidence,registryRevision:registryPin.revision};
}

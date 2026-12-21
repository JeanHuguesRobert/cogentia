/** Read a producer's declared documentary function, not its publication rights.
 * corpus.yml is the existing Living Book scaffold's architecture contract.
 * No inference of sovereignty from participation in a selection. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import * as yaml from 'js-yaml';
const roles=Object.freeze({
  project_index:{file:'README.md',role:'index',legacy:['project']},
  editions:{file:'editions/index.md',role:'index',legacy:['edition-index','editions']},
  implementation:{file:'architecture.md',role:'operational',legacy:['project-architecture']},
  inquiry:{file:'architecture.md',role:'operational',legacy:['project-architecture']},
  deploy:{file:'deploy/README.md',role:'operational',legacy:['deployment','deployment-note']},
  contribuer:{file:'contribuer.md',role:'operational',legacy:['contribution-guide']},
  editorial:{file:'README.md',role:'index',legacy:['project']},
});
const sha=raw=>createHash('sha256').update(raw).digest('hex');
export function livingBookArchitectureEvidence({root,rel,frontmatter:fm={},readPublished}={}){
  const match=typeof rel==='string'&&rel.match(/^projects\/([a-z0-9][a-z0-9-]*)\/(.+\.md)$/);
  if(!match||!root)return null;
  const [,id,file]=match;
  if(!Object.values(roles).some(x=>x.file===file))return null;
  // Existing authority, derivation and redirect declarations always win.
  if(fm.redirect_to||fm.canonical_document||fm.sovereign_status||fm.derived_from||fm.derived_by||fm.source_document||fm.source_documents||fm.source_of_truth===true)return null;
  try{
    let raw;
    if(readPublished){
      raw=readPublished('projects/'+id+'/corpus.yml');
      if(typeof raw!=='string'||Buffer.byteLength(raw)>256000)return null;
    }else{
      const base=fs.realpathSync(root),project=path.join(base,'projects',id);
      if(fs.realpathSync(project)!==project)return null;
      const manifest=path.join(project,'corpus.yml'),target=path.join(project,file);
      if(fs.realpathSync(manifest)!==manifest||fs.realpathSync(target)!==target||!fs.statSync(target).isFile())return null;
      const info=fs.statSync(manifest);if(!info.isFile()||info.size>256000)return null;
      raw=fs.readFileSync(manifest,'utf8');
    }
    const data=yaml.load(raw);
    if(data?.schema!==`${id}.corpus.v0`||data.slug!==id||data.visibility!=='public'||data.status!=='working'||!data.architecture)return null;
    const matches=Object.entries(roles).filter(([key,x])=>x.file===file&&data.architecture[key]===rel);
    if(!matches.length||new Set(matches.map(([,x])=>x.role)).size!==1)return null;
    const [key,entry]=matches[0];
    const declared=[fm.document_role,fm.corpus_role,fm.role].filter(v=>v!==undefined&&v!==null&&v!=='');
    if(declared.some(v=>typeof v!=='string'||![entry.role,...entry.legacy].includes(v)))return null;
    return {role:entry.role,confidence:'strong',source:`manifest:living-book-architecture:${key}`,manifest:`projects/${id}/corpus.yml`,manifest_sha256:sha(raw),slot:`architecture.${key}`};
  }catch{return null;}
}

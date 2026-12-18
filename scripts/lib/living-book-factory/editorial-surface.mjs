// Common Web-only projection of public source identities. No admission.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function editorialSource(file,expected){
  const git=(args,cwd)=>execFileSync('git',['-C',cwd,...args],{stdio:['ignore','pipe','ignore']});
  const cwd=path.dirname(file),root=fs.realpathSync(git(['rev-parse','--show-toplevel'],cwd).toString().trim());
  const rel=path.relative(root,fs.realpathSync(file)).split(path.sep).join('/');
  const remote=git(['remote','get-url','origin'],root).toString().trim();
  const match=remote.match(/^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/);
  if(!match||! /^(projects|research)\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.md$/.test(rel)||
     rel.split('/').some(x=>x==='.'||x==='..')||sha(git(['show','HEAD:'+rel],root))!==expected)
    throw Error('Editorial source not verified against committed public source: '+rel);
  const rev=git(['log','-1','--format=%H','HEAD','--',rel],root).toString().trim();
  if(!/^[a-f0-9]{40}$/.test(rev))throw Error('Missing source revision');
  return {url:'https://github.com/'+match[1]+'/blob/'+rev+'/'+rel,path:rel,sha256:expected,repository:match[1],revision:rev};
}
export function editorialSurface({book,edition='working',sources,identity}){
  const source=fs.readFileSync(new URL('./site/editorial-edit.js',import.meta.url),'utf8');
  const config={book,edition,revision:sha(JSON.stringify({book,edition,sources,identity,implementation:sha(source)})),sources};
  if(/<\/script/i.test(source))throw Error('Unexpected inline script boundary');
  return '<!-- BEGIN LBF WEB EDIT --><script>'+source+
    '\nif(new URLSearchParams(location.search).get("edit")==="1")window.__lbfEditorialEdit.install('+
    JSON.stringify(config).replaceAll('<','\\u003c')+');</script><!-- END LBF WEB EDIT -->';
}

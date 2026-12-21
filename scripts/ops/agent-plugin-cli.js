import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { invokeCapability } from '../lib/v3-modules.js';
import { compareAgentPlugin } from '../lib/agent-plugin-package.js';
export async function runAgentPluginCli(args){
 const [operation,name,...tail]=args;
 if(!['inspect','build','validate','diff'].includes(operation)||!name)throw Error('Usage: plugin inspect|build|validate|diff <name> [--profile openai|portable] [--out ZIP|--archive ZIP|--against snapshot.json]');
 const options={};
 for(let i=0;i<tail.length;i+=2){const k=tail[i],v=tail[i+1];if(!['--profile','--out','--archive','--against'].includes(k)||!v||Object.hasOwn(options,k)||v.startsWith('--'))throw Error('invalid plugin CLI option');options[k]=v;}
 const allowed={inspect:['--profile'],build:['--profile','--out'],validate:['--profile','--archive'],diff:['--profile','--against']}[operation];
 if(Object.keys(options).some(k=>!allowed.includes(k)))throw Error('invalid option for plugin '+operation);
 const p=await invokeCapability('agent-plugin.package',{name,profile:options['--profile']||'openai'},{moduleId:'agent-plugin.package'});
 if(operation==='build'){
  const out=options['--out'];if(!out)throw Error('explicit --out required');
  writeFileSync(out,p.archive,{flag:'wx',mode:0o644});return {...p.report,archive_path:out};
 }
 if(operation==='validate'&&options['--archive']){
  if(!p.archive.equals(readFileSync(options['--archive'])))throw Error('archive differs from canonical reproducible projection');
  return {...p.report,archive_verified:true};
 }
 if(operation==='diff'){
  const f=options['--against'];if(!f)throw Error('explicit --against snapshot required');
  return {...p.report,comparison:compareAgentPlugin(p.files,JSON.parse(readFileSync(f,'utf8')))};
 }
 return p.report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{console.log(JSON.stringify(await runAgentPluginCli(process.argv.slice(2)),null,2));}catch(e){console.error(e.message);process.exitCode=1;}
}

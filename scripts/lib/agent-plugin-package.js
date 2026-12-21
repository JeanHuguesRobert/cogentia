/** Canonical source -> Agent Plugins/OpenAI projection. No provider writes. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { ZipBuilder } from './living-book-factory/zip-builder.js';
import { getAgentSkill, resolveRepoRoot } from './cogentia-agent-skills.js';
import { registerModule } from './v3-modules.js';
const schemaRoot='https://agent-plugins.org/schemas/1.0.0/';
const slug=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sha=v=>createHash('sha256').update(v).digest('hex');
const json=v=>JSON.stringify(v,null,2)+'\n';
function requireThat(ok,why){if(!ok)throw Error('agent_plugin_invalid: '+why);}
function keys(o,allowed,label){requireThat(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k)),label+' contains unsupported fields');}
function https(v){try{const u=new URL(v);return typeof v==='string'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}}
function label(v){return typeof v==='string'&&v.trim().length>0;}
export function validatePluginSource(s){
 keys(s,['schema','name','version','description','author','interface','skills','onboardingSkill','server','qualification'],'source');
 requireThat(s.schema==='cogentia.agent-plugin-source/v1'&&slug.test(s.name)&&s.name.length<=64,'identity');
 requireThat(typeof s.version==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s.version),'release semver');
 requireThat(label(s.description),'description');
 keys(s.author,['name'],'author');requireThat(label(s.author.name),'author.name');
 keys(s.interface,['category','defaultPrompt','developerName','displayName','longDescription','shortDescription'],'interface');
 requireThat(['category','developerName','displayName','longDescription','shortDescription'].every(k=>label(s.interface[k])),'interface labels');
 requireThat(s.interface.defaultPrompt===undefined||label(s.interface.defaultPrompt),'defaultPrompt');
 requireThat(Array.isArray(s.skills)&&s.skills.length&&new Set(s.skills).size===s.skills.length&&s.skills.every(x=>typeof x==='string'&&slug.test(x)), 'skill slugs');
 requireThat(s.skills.includes(s.onboardingSkill),'onboarding skill reference');
 keys(s.server,['url','auth'],'server');requireThat(https(s.server.url),'HTTPS resource without credentials, query or fragment');
 const a=s.server.auth;keys(a,['type','authorizationUrl','tokenUrl','registrationUrl','client','baseScopes','defaultScopes'],'auth');
 requireThat(['mixed','oauth'].includes(a.type),'OAuth type');
 requireThat(https(a.authorizationUrl)&&https(a.tokenUrl),'HTTPS OAuth endpoints');
 keys(a.client,['mode'],'client');requireThat(['cimd','dcr'].includes(a.client.mode),'client mode (this builder supports CIMD/DCR only)');
 requireThat(a.client.mode==='dcr'?https(a.registrationUrl):a.registrationUrl===undefined,'registration URL');
 for(const field of ['baseScopes','defaultScopes'])requireThat(Array.isArray(a[field])&&a[field].every(x=>typeof x==='string'&&/^[A-Za-z0-9._:-]+$/.test(x))&&new Set(a[field]).size===a[field].length,field);
 requireThat(s.qualification&&typeof s.qualification.oauthClientModeVerified==='boolean'&&label(s.qualification.note),'explicit qualification status');
 keys(s.qualification,['oauthClientModeVerified','note'],'qualification');
 return s;
}
export function projectAgentPlugin({name,repoRoot=resolveRepoRoot(),profile='openai'}={}){
 requireThat(typeof name==='string'&&slug.test(name),'package name');
 requireThat(['openai','portable'].includes(profile),'profile');
 const sourcePath=`agent-plugins/${name}.json`;
 const sourceText=readFileSync(path.join(repoRoot,sourcePath),'utf8');const s=validatePluginSource(JSON.parse(sourceText));
 requireThat(s.name===name,'source identity mismatch');
 const common={name:s.name,version:s.version,description:s.description,author:s.author};
 const server={type:'streamable-http',url:s.server.url};
 const files={};
 const onboardingSkill=`./skills/${s.onboardingSkill}/SKILL.md`;
 if(profile==='openai'){
  server.extensions={'com.openai':{auth:s.server.auth}};
  files['plugin.json']=json({$schema:schemaRoot+'plugin.schema.json',...common,extensions:{'com.openai':{interface:s.interface,onboardingSkill}}});
  files['.codex-plugin/plugin.json']=json({...common,interface:{...s.interface,capabilities:[]},skills:'./skills',mcpServers:'./.mcp.json',extensions:{'com.openai':{onboardingSkill}}});
  files['.mcp.json']=json({mcpServers:{[name]:server}});
 }else files['plugin.json']=json({$schema:schemaRoot+'plugin.schema.json',...common});
 files['mcp.json']=json({$schema:schemaRoot+'mcp.schema.json',mcpServers:{[name]:server}});
 for(const slug of s.skills){
  const skill=getAgentSkill(slug,{repoRoot});
  requireThat(skill.ok&&skill.skill.name===slug&&label(skill.skill.description),'canonical skill '+slug);
  requireThat(skill.skill.governance?.may_widen_authority!==true&&skill.skill.effects==='read_only','qualification skill must be read-only');
  // Project only standard skill metadata and the canonical body. JSON-quoted
  // strings are valid YAML scalars, including Unicode and colon characters.
  files[`skills/${slug}/SKILL.md`]=`---\nname: ${slug}\ndescription: ${JSON.stringify(skill.skill.description)}\n---\n\n${skill.body_markdown.trim()}\n`;
 }
 const sorted=Object.keys(files).sort();
 const zip=new ZipBuilder({timestamp:'1980-01-01T00:00:00Z'});
 for(const name of sorted)zip.addFile(name,files[name],{compress:false});
 const archive=zip.build();
 return {archive,files,report:{ok:true,name,version:s.version,profile,source_path:sourcePath,source_sha256:sha(sourceText),archive_sha256:sha(archive),bytes:archive.length,qualification:s.qualification,files:sorted.map(name=>({path:name,sha256:sha(files[name]),bytes:Buffer.byteLength(files[name])}))}};
}
export function compareAgentPlugin(files,snapshot){
 requireThat(snapshot&&typeof snapshot==='object'&&!Array.isArray(snapshot)&&snapshot.contents&&typeof snapshot.contents==='object'&&!Array.isArray(snapshot.contents),'Plugin Creator contents snapshot required');
 const actual=snapshot.contents;const all=[...new Set([...Object.keys(files),...Object.keys(actual)])].sort();
 const changes=all.map(p=>{const a=files[p],b=Object.hasOwn(actual,p)?actual[p]:undefined;
  let status=a===undefined?'extra':b===undefined?'missing':'changed';
  if(a!==undefined&&typeof b==='string'){
   if(a===b)status='equal';
   else if(p.endsWith('.json'))try{if(isDeepStrictEqual(JSON.parse(a),JSON.parse(b)))status='equal';}catch{}
  }
  return {path:p,status,expected_sha256:a===undefined?null:sha(a),observed_sha256:typeof b==='string'?sha(b):null};
 });
 return {matches:changes.every(c=>c.status==='equal'),changes};
}
// Pure source projection registered in the existing Core seam. The CLI alone
// materializes an explicitly requested archive; no new authority surface.
registerModule({id:'agent-plugin.package',kind:'capability_provider',provides:{capabilities:['agent-plugin.package']},run:input=>projectAgentPlugin(input)});

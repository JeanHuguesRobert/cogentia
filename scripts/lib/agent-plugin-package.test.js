import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectAgentPlugin,validatePluginSource,compareAgentPlugin } from './agent-plugin-package.js';
import { runAgentPluginCli } from '../ops/agent-plugin-cli.js';
const repoRoot=fileURLToPath(new URL('../..',import.meta.url));
const name='cogentia-qualification';
const source=()=>JSON.parse(readFileSync(path.join(repoRoot,'agent-plugins',name+'.json'),'utf8'));
test('canonical source generates byte-identical ZIP and aligned OpenAI manifests',()=>{
 const p=projectAgentPlugin({name,repoRoot});const q=projectAgentPlugin({name,repoRoot});
 assert.ok(p.archive.equals(q.archive));assert.equal(p.report.archive_sha256,q.report.archive_sha256);
 assert.equal(p.archive.readUInt32LE(0),0x04034b50);assert.equal(p.archive.readUInt32LE(p.archive.length-22),0x06054b50);
 const a=JSON.parse(p.files['plugin.json']),b=JSON.parse(p.files['.codex-plugin/plugin.json']);
 assert.equal(a.name,b.name);assert.equal(a.version,b.version);assert.equal(a.extensions['com.openai'].onboardingSkill,b.extensions['com.openai'].onboardingSkill);
 assert.deepEqual(JSON.parse(p.files['mcp.json']).mcpServers,JSON.parse(p.files['.mcp.json']).mcpServers);
 assert.equal(p.report.qualification.oauthClientModeVerified,false);
 assert.deepEqual(Object.keys(p.files).sort(),['.codex-plugin/plugin.json','.mcp.json','mcp.json','plugin.json','skills/cogentia-mcp/SKILL.md','skills/qualifier-cogentia/SKILL.md']);
 assert.match(p.files['skills/cogentia-mcp/SKILL.md'],/This Skill is a method, not a mandate/);
});
test('strict portable profile has no provider MCP extensions or app bindings',()=>{
 const p=projectAgentPlugin({name,repoRoot,profile:'portable'});
 assert.deepEqual(Object.keys(JSON.parse(p.files['mcp.json']).mcpServers[name]).sort(),['type','url']);
 assert.equal(p.files['.mcp.json'],undefined);assert.equal(p.files['.app.json'],undefined);
});
test('reject credential fields, embedded URL credentials, unapproved references and unsupported client setup',()=>{
 for(const mutate of [s=>s.server.headers={Authorization:'fixture'},s=>s.server.url='https://user:fixture@example.invalid/mcp',s=>s.server.auth.client.secret='fixture',s=>s.server.auth.tokenUrl='https://example.invalid/token?secret=fixture',s=>s.skills.push('../private'),s=>s.onboardingSkill='unknown',s=>s.version='next',s=>s.server.auth.client.mode='dcr',s=>s.author.email='not-for-publication@example.invalid']){
  const s=source();mutate(s);assert.throws(()=>validatePluginSource(s),/agent_plugin_invalid/);
 }
 assert.throws(()=>projectAgentPlugin({name:'../private',repoRoot}),/agent_plugin_invalid/);
});
test('readback compares content semantically and reports missing, changed and extra files without contents',()=>{
 const p=projectAgentPlugin({name,repoRoot});const contents={...p.files,'plugin.json':JSON.stringify(JSON.parse(p.files['plugin.json']))};
 assert.equal(compareAgentPlugin(p.files,{contents}).matches,true);
 delete contents['mcp.json'];contents['skills/cogentia-mcp/SKILL.md']='changed';contents['extra']='private fixture';
 const d=compareAgentPlugin(p.files,{contents});assert.equal(d.matches,false);
 assert.equal(d.changes.find(x=>x.path==='mcp.json').status,'missing');assert.equal(d.changes.find(x=>x.path==='extra').status,'extra');assert.equal(d.changes.find(x=>x.path==='skills/cogentia-mcp/SKILL.md').status,'changed');
 assert.doesNotMatch(JSON.stringify(d),/private fixture/);
});
test('CLI build requires output and never silently overwrites; validates exact archive',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'cogentia-agent-plugin-test-'));try{
  const out=path.join(dir,'candidate.zip');await assert.rejects(runAgentPluginCli(['build',name]),/explicit --out/);
  const r=await runAgentPluginCli(['build',name,'--out',out]);assert.equal(r.archive_sha256,projectAgentPlugin({name,repoRoot}).report.archive_sha256);
  await assert.rejects(runAgentPluginCli(['build',name,'--out',out]),/EEXIST/);
  assert.equal((await runAgentPluginCli(['validate',name,'--archive',out])).archive_verified,true);
  writeFileSync(out,'not the package');await assert.rejects(runAgentPluginCli(['validate',name,'--archive',out]),/differs/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

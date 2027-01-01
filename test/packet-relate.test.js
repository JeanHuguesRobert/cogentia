import {createContinuationSqliteRepository} from '../scripts/lib/continuation-sqlite-repository.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { relatePacket } from '../scripts/lib/packet-relate.js';

function fixture(fn){const root=fs.mkdtempSync(path.join(os.tmpdir(),'packet-relate-'));const previous=process.env.COGENTIA_CONTINUATIONS_DB;process.env.COGENTIA_CONTINUATIONS_DB=path.join(root,'fixture.sqlite');try{return fn(root);}finally{if(previous===undefined)delete process.env.COGENTIA_CONTINUATIONS_DB;else process.env.COGENTIA_CONTINUATIONS_DB=previous;fs.rmSync(root,{recursive:true,force:true});}}
const repository=root=>createContinuationSqliteRepository({registryRoot:root,dbPath:path.join(root,'fixture.sqlite')});
const write=(root,name,text)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,text);};
test('suggests existing and completed packets without mutations',()=>fixture(root=>{
  const store=repository(root);store.save({id:'ctn-a',status:'completed',subject:'packet routing',description:'rattachement conversation paquet cognitif'});
  write(root,'.cogentia/issues/issues/issue-00001.md','---\ntitle: Réconciliation conversation paquet\nstatus: open\n---\nDescription du rattachement conversation et paquets');
  const before=store.snapshot('ctn-a');
  const x=relatePacket({text:'rattachement conversation paquet',roots:[root],source:'test'});
  assert.equal(x.read_only,true);assert.equal(x.packet_creation_assessed,false);
  assert.ok(x.candidates.length>=1);assert.ok(x.candidates.some(c=>c.status==='completed'));
  assert.ok(x.candidates.every(c=>c.relation==='semantic_candidate'&&c.decision==='review_required'));
  assert.deepEqual(store.snapshot('ctn-a'),before);store.close();
}));
test('excludes private dirs, explicit private visibility and symlink escape',()=>fixture(root=>{
  write(root,'research/private/hidden.md','---\ntitle: hidden secret\n---\nsecret packet routing');
  write(root,'research/restricted.md','---\ntitle: secret routing\nvisibility: private\n---\nsecret packet routing');
  write(root,'research/public.md','---\ntitle: Public packet routing\nvisibility: public\n---\nsecret packet routing');
  fs.symlinkSync(path.join(root,'research/private/hidden.md'),path.join(root,'research/link.md'));
  const x=relatePacket({text:'secret packet routing',roots:[root]});
  assert.deepEqual(x.candidates.map(c=>c.reference),[`${path.basename(root)}/research/public.md`]);
}));
test('requires meaningful input and does not confuse ranked match with authority',()=>fixture(root=>{
  assert.throws(()=>relatePacket({text:'  ',roots:[root]}));
  write(root,'research/note.md','---\ntitle: semantic packet matching\n---\nA matching sentence');
  const x=relatePacket({text:'semantic packet matching',roots:[root]});
  assert.equal(x.candidates[0].decision,'review_required');
  assert.ok(x.notices.some(n=>n.includes('No COP mandate')));
}));

import { packetRelateJudgmentRequest } from '../scripts/lib/packet-relate-judgment.js';
test('handoff preserves candidate provenance, multiple and zero allowed, dedupe stable',()=>fixture(root=>{
  write(root,'research/packet.md','---\ntitle: Packet continuation ownership\n---\npacket continuation ownership of cognitive work');
  const discovery=relatePacket({text:'packet continuation ownership',roots:[root]});
  const a=packetRelateJudgmentRequest(discovery,{input:'packet continuation ownership',source:'inline',returnTo:'packet:owner-42'});
  const b=packetRelateJudgmentRequest(discovery,{input:'packet continuation ownership',source:'inline',returnTo:'packet:owner-42'});
  assert.equal(a.dedupe_key,b.dedupe_key);
  assert.equal(a.kind,'judgment');
  assert.equal(a.result_recipient.address,'packet:owner-42');
  assert.equal(a.delegation.transfers_work_ownership,false);
  assert.deepEqual(a.required_capabilities,['semantic_judgment']);
  assert.equal(a.expected_response.protocol,'cogentia.packet_relation_judgment.v1');
  assert.equal(a.context.discovery.candidates.length,1);
  assert.match(a.question,/no relation/);
  assert.equal(fs.readdirSync(root).length,1);
}));
test('handoff refuses no candidates',()=>fixture(root=>{
  const discovery=relatePacket({text:'imagination nouvelle',roots:[root]});
  assert.throws(()=>packetRelateJudgmentRequest(discovery,{input:'imagination nouvelle',returnTo:'packet:owner-42'}),/No candidates/);
}));

import { execFileSync } from 'node:child_process';
test('CLI preview stays read-only; emit deduplicates in real continuation store',()=>fixture(root=>{
  write(root,'registry.json',JSON.stringify({repos:[]}));
  write(root,'research/relate.md','---\ntitle: Cognitive packet continuation judgment\nvisibility: public\n---\nA conversation requests packet continuation judgment with sources.');
  const base=['scripts/cogentia.js','packet','relate','--text','cognitive packet continuation judgment','--root',root,'--registry',path.join(root,'registry.json'),'--return-to','packet:issuer-42','--json'];
  const run=more=>JSON.parse(execFileSync(process.execPath,[...base,...more],{encoding:'utf8',cwd:path.resolve('') }));
  const preview=run(['--judgment-preview']);
  assert.equal(preview.read_only,true);
  assert.ok(!fs.existsSync(path.join(root,'fixture.sqlite')));
  const created=run(['--emit-continuation']);
  assert.equal(created.created,true);
  assert.match(created.continuation_id,/^ctn_[a-f0-9]+$/);
  const again=run(['--emit-continuation']);
  assert.equal(again.created,false);
  assert.equal(again.continuation_id,created.continuation_id);
  const store=repository(root);assert.equal(store.list().length,1);
  const record=store.load(created.continuation_id);store.close();
  assert.equal(record.kind,'judgment');
  assert.equal(record.result_recipient.address,'packet:issuer-42');
  assert.equal(record.delegation.transfers_work_ownership,false);
  assert.equal(record.context.protocol,'cogentia.packet_relation_judgment.v1');
}));

test('optional return recipient: default is reply slot, not transfer of ownership',()=>fixture(root=>{
  write(root,'research/a.md','---\ntitle: packet continuation claim\n---\nA packet continuation claim');
  const discovery=relatePacket({text:'packet continuation claim',roots:[root]});
  const request=packetRelateJudgmentRequest(discovery,{input:'packet continuation claim'});
  assert.equal(request.result_recipient,undefined);
  assert.equal(request.delegation.transfers_work_ownership,false);
}));

import { deriveContinuationReturn } from '../scripts/lib/continuation-return.js';
test('return path can be inferred from parent lineage, subject or continuation itself',()=>{
  const implicit=deriveContinuationReturn({id:'ctn_12345678'});
  assert.equal(implicit.result_ref,'continuation:ctn_12345678/resolution');
  assert.equal(implicit.route_source,'continuation_identity');
  assert.equal(implicit.delivery_confirmed,false);
  const parent=deriveContinuationReturn({id:'ctn_12345678',context:{parentRef:'CPKT-work-7'}});
  assert.equal(parent.lineage_ref,'CPKT-work-7');
  assert.equal(parent.route_source,'parent_lineage');
  const explicit=deriveContinuationReturn({id:'ctn_12345678',subject:{repo:'cogentia',path:'research/abc.md'},result_recipient:{address:'packet:review-owner'}});
  assert.equal(explicit.result_recipient,'packet:review-owner');
  assert.equal(explicit.route_source,'explicit');
  assert.equal(explicit.ownership_transferred,false);
});
test('generic emit and resolve leave result in return slot without false delivery',()=>fixture(root=>{
  write(root,'registry.json',JSON.stringify({repos:[]}));
  const args=['scripts/cogentia.js','--registry',path.join(root,'registry.json')];
  // command dispatch consumes --registry globally via loadContext; flags are position-independent.
  const run=(sub)=>JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js',...sub,'--registry',path.join(root,'registry.json'),'--json'],{encoding:'utf8',cwd:path.resolve('')}));
  const emitted=run(['continuation','emit','--question','Please judge bounded claim']);
  const id=emitted.continuation.id;
  const store=repository(root);const stored=store.load(id);
  assert.equal(stored.return_contract.result_ref,`continuation:${id}/resolution`);
  assert.equal(stored.return_contract.ownership_transferred,false);
  const resolved=run(['continuation','resolve',id,'--decision','no_attachment','--reason','No matching work']);
  assert.equal(resolved.continuation.status,'resolved');
  const after=store.load(id);store.close();
  assert.equal(after.resolution.return_state.result_available,true);
  assert.equal(after.resolution.return_state.delivered,false);
}));


import {cpsWorkControl} from '../scripts/lib/cps-work-control.js';
test('provider checkpoint discovers a packet absent from the stale issue cache and carries exact provenance',()=>fixture(root=>{
  const ref='https://github.com/fixture/repo/issues/400',commentRef=ref+'#issuecomment-42';
  const issue={number:400,id:400,title:'Model and harness',state:'open',html_url:ref,body:'Earlier work about architecture'};
  let body;
  cpsWorkControl({op:'handoff',ref,issue:{...issue,url:ref,comments:[]},acquired:'The Principal asks to explore Pi for Lean Mode.',next:'Qualify the real inference path.',writeComment:(_target,value)=>{body=value;return true;}});
  const snapshot={repository:'fixture/repo',observed_at:'2026-12-31T08:36:05Z',issues:[{sourceRef:'artifact:file:sha256:'+'1'.repeat(64),source:{repository:'fixture/repo',issue,comments:[{html_url:commentRef,body}]}}]};
  write(root,'.cogentia/issues/issues/issue-00001.md','---\ntitle: Stale Pi Lean Mode\n---\nPi Lean Mode.');
  write(root,'research/aaa.md','---\ntitle: unrelated\n---\ncompatible notre mode');
  const query='compatible notre Pi Lean Mode';
  const report=relatePacket({text:query,roots:[root],issueObservations:new Map([[root,snapshot]])});
  assert.equal(report.candidates[0].reference,ref);
  assert.deepEqual(report.candidates[0].named_terms,['pi','lean','mode']);
  assert.equal(report.candidates[0].evidence[0].ref,commentRef);
  assert.match(report.candidates[0].evidence[0].excerpt,/Pi for Lean Mode/);
  assert.ok(report.candidates[0].evidence[0].receipt_id);
  assert.equal(report.candidates.some(c=>c.title==='Stale Pi Lean Mode'),false);
  assert.ok(report.notices.some(n=>n.includes('last observed only')));
  const request=packetRelateJudgmentRequest(report,{input:query});
  assert.equal(request.context.discovery.candidates[0].evidence[0].ref,commentRef);
  assert.equal(request.context.discovery.candidates[0].reference,ref);
  assert.ok(!fs.existsSync(path.join(root,'fixture.sqlite')));
}));

test('issue-only routing excludes research notes and nonpublic records from candidate ranking',()=>fixture(root=>{
  write(root,'research/note.md','---\ntitle: Machine publication\n---\nMachine publication');
  write(root,'.cogentia/issues/issues/issue-00045.md','---\ntitle: Machine publication\nissue_url: https://github.com/fixture/repo/issues/45\nstatus: open\n---\nMachine publication');
  write(root,'.cogentia/issues/issues/issue-00046.md','---\ntitle: Machine publication\nissue_url: https://github.com/fixture/repo/issues/46\nvisibility: internal\n---\nMachine publication');
  const report=relatePacket({text:'Machine publication',roots:[root],issuesOnly:true});
  assert.deepEqual(report.candidates.map(c=>c.packet_id),['https://github.com/fixture/repo/issues/45']);
}));

test('all-repository issue discovery uses only public full registry members',()=>fixture(root=>{
  const publicRoot=path.join(root,'public');const privateRoot=path.join(root,'private');const hiddenRoot=path.join(root,'hidden');
  for(const [dir,n] of [[publicRoot,45],[privateRoot,46],[hiddenRoot,47]])
    write(dir,'.cogentia/issues/issues/issue.md',`---\ntitle: Machine publication\nissue_url: https://github.com/fixture/repo/issues/${n}\n---\nMachine publication`);
  write(root,'registry.json',JSON.stringify({repos:[{name:'public',path:'public'},{name:'private',path:'private',visibility:'private'},{name:'hidden',path:'hidden',public_presence:'hidden'}]}));
  const report=JSON.parse(execFileSync(process.execPath,['scripts/cogentia.js','packet','relate','--registry',path.join(root,'registry.json'),'--all','--issues-only','--text','Machine publication','--json'],{encoding:'utf8'}));
  assert.deepEqual(report.candidates.map(c=>c.packet_id),['https://github.com/fixture/repo/issues/45']);
}));

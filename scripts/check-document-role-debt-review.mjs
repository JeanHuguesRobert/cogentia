import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {auditDocumentRoleDebt,projectRoleVersions,indexRoleHint} from './lib/document-role-debt-review.mjs';
const dir=mkdtempSync(join(tmpdir(),'role-debt-'));const root=join(dir,'repo');mkdirSync(root);
const dbPath=join(dir,'continuations.sqlite'),indexPath=join(dir,'index.sqlite');
const hash=(raw,algo='sha256')=>createHash(algo).update(raw).digest('hex');
let db,index;
try{
 const raw='# Fixture\n';writeFileSync(join(root,'fixture.md'),raw);const digest=hash(raw);
 const row=(id,path,pin)=>({id,status:'active',kind:'index.document_role_judgment',subject:{repo:'fixture',path},context:pin?{source_sha256:pin}:{}});
 const group=[row('old','fixture.md'),row('changed','fixture.md','old_hash'),row('current','fixture.md',digest)];
 assert.deepEqual(projectRoleVersions(group,digest).map(x=>x.disposition),['successor_current_same_subject','successor_current_same_subject','current_pinned']);
 assert.equal(projectRoleVersions([group[0]],digest)[0].disposition,'legacy_without_current_successor');
 assert.equal(projectRoleVersions([group[1]],digest)[0].disposition,'stale_without_current_successor');
 assert.equal(indexRoleHint({content_hash:digest,role:'source'},raw),'stale_hash');
 assert.equal(indexRoleHint({content_hash:hash(raw,'sha1').slice(0,12),role:'unknown',role_confidence:'weak'},raw),'current_weak');
 db=new DatabaseSync(dbPath);db.exec('CREATE TABLE primitive_continuations(id TEXT,status TEXT,kind TEXT,body_json TEXT)');
 const put=db.prepare('INSERT INTO primitive_continuations VALUES(?,?,?,?)');for(const c of [...group,row('missing','absent.md')])put.run(c.id,c.status,c.kind,JSON.stringify({original:c}));
 index=new DatabaseSync(indexPath);index.exec('CREATE TABLE documents(repo TEXT,path TEXT,role TEXT,role_source TEXT,role_confidence TEXT,content_hash TEXT,searchable_public INTEGER,ignored INTEGER)');
 index.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?,?)').run('fixture','fixture.md','unknown','fallback','weak',hash(raw,'sha1').slice(0,12),0,0);
 const opts={ctx:{registryRoot:dir,repos:[{name:'fixture',path:root}]},dbPath,indexPath};const report=auditDocumentRoleDebt(opts);
 assert.equal(report.active,4);assert.equal(report.subjects,2);assert.equal(report.unavailable_requests,1);assert.equal(report.reconciliation.successor_current_same_subject,2);assert.equal(report.index_hash_hints.current_weak,1);assert.equal(report.classification.no_strong_prediction,1);assert.equal(report.may_execute,false);assert.equal(db.prepare('SELECT count(*) n FROM primitive_continuations').get().n,4);
 assert.equal(auditDocumentRoleDebt({...opts,maxRows:2}).status,'PARTIAL');assert.equal(auditDocumentRoleDebt({...opts,indexPath:join(dir,'absent.sqlite')}).index_hash_hints.index_unavailable,1);
 assert.ok(!JSON.stringify(report).includes('fixture.md'));assert.ok(!JSON.stringify(report).includes('old_hash'));
 console.log('PASS role debt: exact SHA256 grouping, SHA1 index hints, absent source/index, bounded read-only aggregate');
}finally{index?.close();db?.close();rmSync(dir,{recursive:true,force:true});}

import {planRoleSupersession,recheckRoleSupersession,roleSupersessionReason} from './lib/document-role-debt-review.mjs';
const work=mkdtempSync(join(tmpdir(),'role-supersession-'));let store,journal;
try{
 const raw='# Fixture\n',digest=hash(raw),oldPin=hash('old');writeFileSync(join(work,'source.md'),raw);
 const path=join(work,'continuations.sqlite'),jp=join(work,'cop.sqlite');
 store=new DatabaseSync(path);store.exec(`CREATE TABLE primitive_continuations(id TEXT,status TEXT,revision INTEGER,kind TEXT,body_json TEXT);CREATE TABLE primitive_slots(continuation_id TEXT);CREATE TABLE primitive_sources(continuation_id TEXT,source_ref TEXT);CREATE TABLE cop_claim_epochs(continuation_id TEXT);CREATE TABLE cop_terminal_receipts(continuation_id TEXT)`);
 journal=new DatabaseSync(jp);journal.exec('CREATE TABLE cop_events(envelope TEXT,topic TEXT,idem TEXT)');
 const make=(id,pin,created_at)=>({id,status:'active',kind:'index.document_role_judgment',subject:{repo:'fixture',path:'source.md'},question:'Classify role',expected_response:{required:['decision','reason']},requester:{command:'/repo/scripts/cogentia.js index update --json',registry:'/registry'},created_at,context:{boundary:'index.document_role_judgment',blocks_index:true,...(pin?{source_sha256:pin}:{})},history:[{event:'emitted'}]});
 const old=make('ctn_old_0001',oldPin,'2026-10-01'),next={...make('ctn_new_0002',digest,'2026-11-01'),resumption_target:{kind:'handler',handler_ref:'handler:public-document-index-judgment/v1'}};
 const put=store.prepare('INSERT INTO primitive_continuations VALUES(?,?,?,?,?)');for(const c of [old,next])put.run(c.id,c.status,0,c.kind,JSON.stringify(c));
 store.prepare('INSERT INTO primitive_sources VALUES(?,?)').run(old.id,`legacy-json:fixture:${old.id}.json`);
 const opts={ctx:{registryRoot:work,repos:[{name:'fixture',path:work}]},dbPath:path,journalPath:jp};
 const plan=planRoleSupersession(opts);assert.equal(plan.counts.candidate,1);const candidate=plan.candidates[0];assert.equal(recheckRoleSupersession({...opts,candidate,old,next}),true);
 assert.equal(roleSupersessionReason({...old,return_contract:{result_recipient:'other'}},next,digest),'historical_work_or_return');
 assert.equal(roleSupersessionReason({...old,question:'different'},next,digest),'producer_or_contract_mismatch');
 journal.prepare('INSERT INTO cop_events VALUES(?,?,?)').run(JSON.stringify({assignment_ref:'legacy:'+old.id}),'other','other');assert.equal(planRoleSupersession(opts).counts.protected_work,1);assert.equal(recheckRoleSupersession({...opts,candidate,old,next}),false);journal.exec('DELETE FROM cop_events');
 store.prepare('INSERT INTO primitive_slots VALUES(?)').run(old.id);assert.equal(planRoleSupersession(opts).counts.protected_work,1);store.exec('DELETE FROM primitive_slots');
 store.prepare('UPDATE primitive_continuations SET revision=1 WHERE id=?').run(next.id);assert.equal(recheckRoleSupersession({...opts,candidate,old,next}),false);
 writeFileSync(join(work,'source.md'),'changed');assert.equal(planRoleSupersession(opts).counts.candidate,undefined);
 console.log('PASS supersession: producer, contract, archive, journal, slots, source and revision guards');
}finally{store?.close();journal?.close();rmSync(work,{recursive:true,force:true});}

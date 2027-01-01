import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkGraph,projectIssue,projectWorkGraph,workId,declarationBody,normalizeWorkDeclaration} from './work-graph.js';
const p=n=>workId('Owner/Public#'+n),q=n=>workId('Owner/Private#'+n);
const admitted=new Map([['owner/public','public'],['owner/private','private']]);
const at='2026-12-31T12:00:00Z';
const make=(id,body='',state='open')=>({repository:id.split('/').slice(3,5).join('/'),issue:{html_url:id,title:id,state,body,updated_at:at,comments:0},comments:[]});
function fixture(){
 const data=new Map([[p(1),make(p(1),'See #2 and owner/private#3')],[p(2),make(p(2))],[q(3),make(q(3),'private text and owner/public#2')],[p(4),make(p(4),'','closed')]]);
 let writes=0,reads=0;
 const source={async list(repo){return [...data.values()].filter(x=>x.repository===repo&&x.issue.state==='open').map(x=>({...x.issue}));},
  async issue(id){reads++;const v=data.get(id);if(!v)throw Error('unknown_issue');return structuredClone(v);},
  async write(id,body){writes++;const v=data.get(id),c={id:writes,body,html_url:id+'#issuecomment-'+writes,created_at:at};v.comments.push(c);v.issue.comments=v.comments.length;v.issue.updated_at=new Date(Date.parse(at)+writes*1000).toISOString();return c;}};
 const empty=async()=>({rows:new Map(),coverage:new Map()});
 return {data,source,empty,counts:()=>({writes,reads}),graph:()=>createWorkGraph({source,loadArchive:empty})};
}
test('all open Issues, independent of cpkt label; lexical references are not dependencies; filter both endpoints',async()=>{
 const {graph}=fixture(),g=graph();
 const pub=await g.read(admitted,{refresh:true});
 assert.equal(pub.summary.entities,2);assert.equal(pub.summary.relations,1);
 assert(pub.entities.every(n=>n.kind==='packet'&&n.constitution==='constituted'&&n.observation==='observed'));
 assert.equal(pub.relations[0].predicate,'potential_reference');
 assert(pub.entities.every(n=>n.public_visibility==='yes'));
 assert.equal(pub.relations[0].public_visibility,'yes');
 assert(!JSON.stringify(pub).includes('owner/private'));
 const dep=await g.read(admitted,{id:p(1),direction:'upstream'});
 assert.equal(dep.entries.length,0);
 const privateView=await g.read(admitted,{scope:'private'});
 assert.equal(privateView.summary.entities,3);
 assert.equal(privateView.summary.relations,3);
 assert.equal(privateView.entities.find(n=>n.id===q(3)).public_visibility,'no');
 assert(privateView.relations.filter(e=>e.subject===q(3)||e.object===q(3)).every(e=>e.public_visibility==='no'));
 assert.equal((await g.read(admitted,{id:q(3)})).error,'not_observed');
 assert.equal((await g.read(admitted,{detail:'summary'})).entities,undefined);
});
test('write through owning Issue, reread, local entities, both directions, idempotence, restart and retraction',async()=>{
 const f=fixture(),g=f.graph();
 const local=p(1)+'::next-step';
 const d={op:'declare',subject:local,label:'Next step',state:'reserved'};
 const w=await g.write(admitted,d);assert.equal(w.persisted,true);assert.match(w.source,/#issuecomment-1$/);
 assert.equal((await g.write(admitted,d)).deduplicated,true);
 await g.write(admitted,{op:'relate',subject:p(1),predicate:'has_part',object:local});
 const edge={op:'relate',subject:local,predicate:'depends_on',object:p(2)};
 const e=await g.write(admitted,edge);assert.equal(e.persisted,true);
 assert.equal((await g.write(admitted,edge)).deduplicated,true);
 await g.read(admitted,{refresh:true});
 assert.equal((await g.read(admitted,{id:local,direction:'upstream'})).entries[0].id,p(2));
 assert.equal((await g.read(admitted,{id:p(2),direction:'downstream'})).entries[0].id,local);
 assert.equal((await g.read(admitted,{id:p(1),direction:'upstream'})).entries.length,0);
 const rebuilt=f.graph();
 await rebuilt.read(admitted,{refresh:true});
 assert.equal((await rebuilt.read(admitted,{id:local})).entity.declared_state,'reserved');
 assert.equal((await rebuilt.read(admitted,{id:local,direction:'upstream'})).entries[0].via[0].source,e.source);
 await rebuilt.write(admitted,{...edge,op:'unrelate'});
 assert.equal((await rebuilt.read(admitted,{id:local,direction:'upstream'})).entries.length,0);
 assert.equal((await f.graph().read(admitted,{refresh:true,id:local,direction:'upstream'})).entries.length,0);
 assert.equal(f.counts().writes,4);
});
test('deny public publication of private endpoint, unregistered repo, unknown work; retain explicit closed reference',async()=>{
 const f=fixture(),g=f.graph();
 for(const object of [q(3),'owner/unknown#9','owner/public#99'])
  await assert.rejects(g.write(admitted,{op:'relate',subject:p(1),predicate:'depends_on',object}));
 await assert.rejects(g.write(admitted,{op:'relate',subject:p(1)+'::missing',predicate:'depends_on',object:p(2)}),/unknown_subject/);
 assert.equal(f.counts().writes,0);
 await g.write(admitted,{op:'relate',subject:p(1),predicate:'references',object:p(4)});
 const x=await g.read(admitted,{refresh:true});
 const stub=x.entities.find(n=>n.id===p(4));
 assert.equal(stub.kind,null);assert.equal(stub.constitution,null);assert.equal(stub.observation,'not_observed');assert.equal(stub.state,null);assert.equal(stub.public_visibility,'unknown');
 assert.equal(x.relations.find(e=>e.object===p(4)).public_visibility,'unknown');
 assert(!x.entities.some(n=>n.id===q(3)));
});
test('declarations belong to their exact source and source-owned removals survive reconstruction',()=>{
 const x=make(p(1));x.comments=[{id:1,html_url:p(1)+'#issuecomment-1',body:declarationBody({op:'relate',subject:p(2),predicate:'depends_on',object:p(1)})}];
 const row=projectIssue(x,at);assert.equal(row.edges.length,0);
 assert.throws(()=>normalizeWorkDeclaration({op:'relate',subject:p(1),predicate:'depends_on',object:p(1)}),/self_relation/);
});
test('archive fallback remains labelled as such; refresh only changed issues; failed repo keeps last observation',async()=>{
 const f=fixture(),initial=new Map([[p(1),projectIssue(f.data.get(p(1)),at)]]),coverage=new Map([['owner/public',{repository:'owner/public',status:'archive',observed_at:at}]]);
 let fail=false;const g=createWorkGraph({loadArchive:async()=>({rows:initial,coverage}),source:{...f.source,list:async r=>{if(fail&&r==='owner/public')throw Error('offline');return f.source.list(r);}}});
 const a=await g.read(admitted,{autoRefresh:false});assert.equal(a.complete,false);assert.equal(a.summary.entities,1);
 await g.read(admitted,{refresh:true});assert.equal(f.counts().reads,2);
 await g.read(admitted,{refresh:true});assert.equal(f.counts().reads,2);
 fail=true;const b=await g.read(admitted,{refresh:true});assert.equal(b.complete,false);assert.equal(b.summary.entities,2);assert.equal(b.coverage[0].status,'unavailable');
});
test('materialization retains one logical work and both sources, including after parent closes',async()=>{
 const f=fixture(),g=f.graph(),local=p(1)+'::future';
 await g.write(admitted,{op:'declare',subject:local,label:'Original description',state:'reserved'});
 const before=(await g.read(admitted,{id:local})).entity;
 assert.equal(before.kind,'packet');assert.equal(before.constitution,'potential');assert.equal(before.observation,'observed');
 const incarnation=await g.write(admitted,{op:'relate',subject:p(2),predicate:'materializes',object:local});
 const prior=await g.write(admitted,{op:'relate',subject:local,predicate:'depends_on',object:p(4)});
 let result=await g.read(admitted,{refresh:true,id:p(2),direction:'upstream'});
 assert.equal(result.requested_id,p(2));assert.equal(result.entity.id,local);assert.equal(result.entity.label,'Original description');
 assert.equal(result.entity.kind,before.kind);assert.equal(result.entity.constitution,'constituted');assert.equal(result.entity.url,p(2));
 assert.equal(result.entity.materialization.source,incarnation.source);assert.equal(result.entries[0].id,p(4));assert.equal(result.entries[0].via[0].source,prior.source);
 let full=await g.read(admitted);assert(!full.entities.some(n=>n.id===p(2)));assert.equal(full.entities.filter(n=>n.id===local).length,1);
 f.data.get(p(1)).issue.state='closed';
 const rebuilt=f.graph();result=await rebuilt.read(admitted,{refresh:true,id:p(2),direction:'upstream'});
 assert.equal(result.entity.id,local);assert.equal(result.entries[0].via[0].source,prior.source);
 assert.equal((await rebuilt.read(admitted,{id:p(4),direction:'downstream'})).entries[0].id,local);
 full=await rebuilt.read(admitted);assert(!full.entities.some(n=>n.id===p(1)));
 assert.throws(()=>normalizeWorkDeclaration({op:'relate',subject:local,predicate:'materializes',object:p(2)}),/invalid_materialization/);
});
test('conflicting incarnations remain distinct; private materialization cannot change public identity',async()=>{
 const f=fixture(),g=f.graph(),local=p(1)+'::future';
 await g.write(admitted,{op:'declare',subject:local,label:'Future'});
 await g.write(admitted,{op:'relate',subject:q(3),predicate:'materializes',object:local});
 let pub=await g.read(admitted,{refresh:true});assert.equal(pub.entities.find(n=>n.id===local).constitution,'potential');assert(!JSON.stringify(pub).includes('owner/private'));
 await g.write(admitted,{op:'relate',subject:p(2),predicate:'materializes',object:local});
 pub=await g.read(admitted,{refresh:true});assert.equal(pub.entities.find(n=>n.id===local).constitution,'constituted');
 const priv=await g.read(admitted,{scope:'private'});assert.equal(priv.entities.find(n=>n.id===local).constitution,'potential');
 assert.equal(priv.relations.filter(e=>e.predicate==='materializes').length,2);
});

test('exact-node history reconstructs declarations, retraction, reassertion and source dates; Janus sees current edges only',async()=>{
 const f=fixture(),g=f.graph(),edge={op:'relate',subject:p(1),predicate:'depends_on',object:p(2)};
 await g.write(admitted,edge);
 await g.write(admitted,{...edge,op:'unrelate'});
 let result=await f.graph().read(admitted,{refresh:true,id:p(1)});
 assert.equal(result.outgoing.filter(e=>e.predicate==='depends_on').length,0);
 assert.deepEqual(result.declaration_history.map(h=>[h.op,h.effective_change]),[['relate',true],['unrelate',true]]);
 assert.equal(result.declaration_history[0].source_created_at,at);assert.equal(result.declaration_history[0].source_updated_at,null);
 assert.equal((await g.read(admitted,{id:p(1),direction:'upstream'})).entries.length,0);
 await g.write(admitted,edge);
 // An already existing duplicate declaration is evidence but not a transition.
 await f.source.write(p(1),declarationBody(edge));
 const rebuilt=f.graph();result=await rebuilt.read(admitted,{refresh:true,id:p(1)});
 assert.deepEqual(result.declaration_history.map(h=>[h.op,h.effective_change]),[['relate',true],['unrelate',true],['relate',true],['relate',false]]);
 assert.equal(result.outgoing.find(e=>e.predicate==='depends_on').source_created_at,at);
 assert.equal((await rebuilt.read(admitted,{id:p(1),direction:'upstream'})).entries.length,1);
 assert.equal((await rebuilt.read(admitted,{id:p(2)})).declaration_history.length,4);
 assert.equal((await rebuilt.read(admitted)).declaration_history,undefined);
});
test('history uses observed source dates, retains exact asserted endpoints, hides private source declarations',async()=>{
 const f=fixture(),g=f.graph(),local=p(1)+'::future';
 await g.write(admitted,{op:'declare',subject:local,label:'Future',state:'reserved'});
 await g.write(admitted,{op:'declare',subject:local,label:'Future',state:'active'});
 await g.write(admitted,{op:'relate',subject:p(2),predicate:'materializes',object:local});
 await g.write(admitted,{op:'relate',subject:q(3),predicate:'references',object:p(2)});
 const pub=await g.read(admitted,{refresh:true,id:p(2)});
 assert.equal(pub.entity.id,local);assert.equal(pub.declaration_history.length,3);
 assert.equal(pub.declaration_history[2].subject,p(2));assert.equal(pub.declaration_history[2].projected_subject,local);
 assert(!JSON.stringify(pub).includes('owner/private'));
 const priv=await g.read(admitted,{scope:'private',id:p(2)});
 assert.equal(priv.declaration_history.length,4);assert(priv.declaration_history.some(h=>h.subject===q(3)&&h.public_visibility==='no'));
});

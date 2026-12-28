import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {buildSubstackRevisionPlan,renderSubstackAddition,compileSubstackRevisionOperation,inspectOrPrepareSubstackRevision,verifySubstackRevisionBaseline} from './substack-publication-edit.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
const url='https://demo.substack.com/p/essay',draft='https://demo.substack.com/publish/post/123';
const source={repository:'owner/repo',path:'essay.md',commit:'a'.repeat(40),source_sha256:'b'.repeat(64)};
const body='<p>Original.</p>', href='https://demo.substack.com/p/new';
const baseline={id:'substack:123',platform:'substack',platform_id:'123',url,canonical_url:url,title:'Essay',subtitle:'Subtitle',published_at:'2026-12-19T20:20:33.127Z',visibility:'public',status:'published',source,published_html:body,evidence:{type:'public_substack_api_and_bound_draft_id',remote_verification:'confirmed',body_html_sha256:sha(body)}};
const addition={kind:'paragraph',prefix:'Pour aller plus loin :',label:'New article',href,suffix:'— complément.'};
const plan=buildSubstackRevisionPlan({baseline,source,addition});
const target={browser_instance_id:'fixture',tab_id:7,frame_id:'top',document_epoch:'epoch',uid:'epoch:1'};
const observe=async()=>({status:'verified',entry:baseline});
const options={plan,browserId:'fixture',tabId:7,elementTarget:target,observePublic:observe};
test('typed additions predict exact public bytes; refuse unsafe or ambiguous targets',()=>{
 const p=renderSubstackAddition(addition);
 assert.equal(p.html,'<p><strong>Pour aller plus loin :</strong> <a href="'+href+'">New article</a> — complément.</p>');
 assert.equal(plan.expected_body_html_sha256,sha(body+p.html));
 assert.equal(renderSubstackAddition({kind:'section',heading:'Suite',label:'A & B',href}).html,'<h3>Suite</h3><ul><li><p><a href="'+href+'">A &amp; B</a></p></li></ul>');
 for(const href of ['javascript:alert(1)','https://u:p@demo.substack.com/p/new','https://demo.substack.com/p/new"'])assert.throws(()=>renderSubstackAddition({...addition,href}),/addition_invalid/);
 assert.throws(()=>buildSubstackRevisionPlan({baseline,source,addition:{kind:'list_tail',label:'A',href}}),/list_missing/);
 assert.throws(()=>buildSubstackRevisionPlan({baseline:{...baseline,published_html:'changed'},source,addition}),/baseline_invalid/);
 assert.throws(()=>verifySubstackRevisionBaseline({...plan,expected_body_html_sha256:'f'.repeat(64)},{status:'verified',entry:baseline}),/plan_mismatch/);
});
function fixture(replies){
 let calls=0;
 const session={async withTabLease(b,t,fn){assert.equal(b,'fixture');assert.equal(t,7);return fn({async call(method,args){assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,draft);assert.doesNotMatch(args.code,/\.click\(|\.submit\(|setContent\(/);return {tab:{id:7,url:draft},value:replies[calls++]};}});}};
 return {session,calls:()=>calls};
}
const old={ok:true,snapshot:'old',baseline:true,expected_projection:false,links:0,saved:true,review:true,submitted:false};
const next={ok:true,snapshot:'next',baseline:false,expected_projection:true,links:1,saved:true,review:true,submitted:false};
test('inspection, stale precondition, one write, independent confirmation and idempotence',async()=>{
 let f=fixture([old]);assert.equal((await inspectOrPrepareSubstackRevision({...options,session:f.session})).state,'ready');assert.equal(f.calls(),1);
 f=fixture([old]);await assert.rejects(()=>inspectOrPrepareSubstackRevision({...options,session:f.session,apply:true,expectedCurrentSha256:sha('stale')}),/snapshot_changed/);assert.equal(f.calls(),1);
 f=fixture([old,{...next,changed:true},next]);const r=await inspectOrPrepareSubstackRevision({...options,session:f.session,apply:true,expectedCurrentSha256:sha('old')});assert.equal(r.state,'prepared');assert.equal(r.public_unchanged,true);assert.equal(f.calls(),3);
 f=fixture([old,{...next,changed:true},old]);await assert.rejects(()=>inspectOrPrepareSubstackRevision({...options,session:f.session,apply:true,expectedCurrentSha256:sha('old')}),/effect_unconfirmed/);assert.equal(f.calls(),3);
 f=fixture([next]);assert.equal((await inspectOrPrepareSubstackRevision({...options,session:f.session})).state,'complement_present');assert.equal(f.calls(),1);
 const updated=body+renderSubstackAddition(addition).html;
 f=fixture([]);assert.equal((await inspectOrPrepareSubstackRevision({...options,session:f.session,observePublic:async()=>({status:'verified',entry:{...baseline,published_html:updated,evidence:{...baseline.evidence,body_html_sha256:sha(updated)}}})})).state,'already_public');assert.equal(f.calls(),0);
});
test('native transaction preserves all original nodes, rejects a destructive transaction before dispatch',()=>{
 const patch=renderSubstackAddition(addition);
 const expectedHtml=body+patch.html;
 const original={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Original.'}]}]};
 function run({destructive=false,stale=false}={}){
  let doc=original,html=body,dispatches=0;
  const title={value:plan.title,getClientRects:()=>[{}]},subtitle={value:plan.subtitle,getClientRects:()=>[{}]};
  const projection=h=>({textContent:h.replace(/<[^>]*>/g,''),querySelectorAll:()=>h.includes(href)?[{textContent:addition.label,getAttribute:()=>href}]:[]});
  const editor={isConnected:true,getClientRects:()=>[{}],querySelectorAll:()=>html.includes(href)?[{href,textContent:addition.label,getAttribute:()=>href}]:[]};
  Object.defineProperty(editor,'textContent',{get:()=>projection(html).textContent});
  const ed={view:{dom:editor,dispatch(tr){dispatches++;doc=tr.doc.toJSON();html=expectedHtml;}},schema:{nodeFromJSON:n=>({toJSON:()=>n})}};
  const currentDoc=()=>({toJSON:()=>doc,content:{size:11}});
  Object.defineProperty(ed,'state',{get:()=>({doc:currentDoc(),tr:{insert(_pos,nodes){return {doc:{toJSON:()=>({type:'doc',content:[...(destructive?[]:doc.content),...nodes.map(n=>n.toJSON())]})}}}}})});
  editor.editor=ed;
  const document={querySelectorAll:q=>q.startsWith('textarea#')?[title]:q.startsWith('textarea[')?[subtitle]:q.startsWith('[role=')?[editor]:[{innerText:'Saved',getClientRects:()=>[{}]},{innerText:'Update',getClientRects:()=>[{}]}],createElement(){const t={};Object.defineProperty(t,'innerHTML',{set:h=>t.content=projection(h)});return t;}};
  const context={location:{href:draft},document,window:{__cogentiaNavigationAssistant:{elementIdentity:{epoch:'epoch',resolveElementUid:()=>editor}}}};
  const call=previous=>runInNewContext(compileSubstackRevisionOperation({plan,publicHTML:body,elementTarget:target,previous}),context);
  const a=call();assert.equal(a.ok,true);assert.equal(a.baseline,true);
  const b=call(stale?'stale':a.snapshot);
  if(stale||destructive){assert.equal(b.ok,false);assert.equal(dispatches,0);}
  else{assert.equal(b.ok,true);assert.equal(dispatches,1);assert.equal(call().expected_projection,true);assert.deepEqual(doc.content.slice(0,1),original.content);}
 }
 run();run({destructive:true});run({stale:true});
});

test('historical snapshot uses an independent complement source and refuses invented provenance',()=>{
 const legacy={...baseline,source:null,evidence:{type:'public_substack_api_retrospective',post_id:'123',remote_verification:'confirmed',body_html_sha256:sha(body)}};
 const p=buildSubstackRevisionPlan({baseline:legacy,source,addition});assert.equal(p.source_role,'editorial_complement');
 assert.equal(verifySubstackRevisionBaseline(p,{status:'verified',entry:legacy}).state,'baseline');
 assert.throws(()=>verifySubstackRevisionBaseline(p,{status:'verified',entry:baseline}),/baseline_unverified/);
 assert.throws(()=>buildSubstackRevisionPlan({baseline:{...legacy,evidence:{...legacy.evidence,post_id:'999'}},source,addition}),/baseline_invalid/);
});

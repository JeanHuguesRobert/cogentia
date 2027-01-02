import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {describeControl} from '../../browser-stdlib/control.js';
import {controlRole} from '../../browser-stdlib/adapters/youtube-studio.js';
import {compileUidStructure,projectControlTargets,describeControlActivation,compileControlActivation,activateIdentifiedControl} from './browser-element-target.js';

const url='https://studio.youtube.com/channel/UCfixture';
const epoch='a'.repeat(32);
function fixture(){
 const nodes=[];
 const document={title:'Studio',forms:[],getElementById:()=>null,defaultView:{getComputedStyle:()=>({visibility:'visible',display:'block'})},
  querySelectorAll:s=>s==='iframe'?[]:nodes};
 const add=(label,role='button')=>{
  const node={tagName:role==='button'?'BUTTON':'DIV',ownerDocument:document,isConnected:true,
   attrs:{role},innerText:label,clicks:0,disabled:false,visible:true,
   getAttribute(k){return this.attrs[k]??null},getClientRects(){return this.visible?[{}]:[]},
   closest(){return null},click(){this.clicks++}};
  nodes.push(node);return node;
 };
 const create=add('Créer'),other=add('Publier'),upload=add('Importer des vidéos','menuitem');
 const registry={epoch,elementUid:n=>epoch+':'+(nodes.indexOf(n)+1),resolveElementUid:uid=>nodes[Number(uid.split(':')[1])-1]};
 const env={document,location:{href:url,origin:new URL(url).origin},window:{__cogentiaNavigationAssistant:{elementIdentity:registry}}};
 return {nodes,create,other,upload,env,add};
}
const project=f=>projectControlTargets(runInNewContext(compileUidStructure(url),f.env),url,'fixture',42);
test('generic control semantics, specific YouTube roles, no publish action or arbitrary labels projected',()=>{
 const f=fixture(),p=project(f);
 assert.equal(controlRole(describeControl(f.create)),'youtube.studio.create');
 assert.equal(controlRole(describeControl(f.other)),null);
 assert.deepEqual(p.controls.map(c=>c.semantic_role),['youtube.studio.create','youtube.studio.upload-video']);
 assert.equal(p.controls[0].element_target.uid,epoch+':1');
 assert.equal(p.controls[1].element_target.uid,epoch+':3');
 assert.equal(p.controls_truncated,false);
 assert.equal(compileUidStructure(url).length<16000,true);
 assert.deepEqual(projectControlTargets({controls:[{semantic_role:'youtube.studio.create',uid:epoch+':1'}],document_epoch:epoch},'https://studio.youtube.com.evil.example','fixture',42),{});
});
test('activation binds exact URL, document, UID, role and unique visible control; never guesses or repeats',()=>{
 const f=fixture(),t=project(f).controls[0];
 const code=compileControlActivation({expectedUrl:url,elementTarget:t.element_target,semanticRole:t.semantic_role});
 assert.equal(runInNewContext(code,f.env).click_dispatched,true);
 assert.equal(f.create.clicks,1);
 f.create.visible=false;assert.equal(runInNewContext(code,f.env).reason,'control_role_changed');
 f.create.visible=true;f.add('Créer');assert.equal(runInNewContext(code,f.env).reason,'control_ambiguous');
 f.env.location.href=url+'/other';assert.equal(runInNewContext(code,f.env).reason,'document_url_changed');
 assert.equal(f.create.clicks,1);assert.equal(f.other.clicks,0);
 assert.throws(()=>compileControlActivation({expectedUrl:url,elementTarget:t.element_target,semanticRole:'youtube.studio.publish'}));
});
test('leased transport reports dispatch, never publication, refuses uncertain receipt without replay',async()=>{
 const f=fixture(),t=project(f).controls[0];let calls=0;
 const session={async withTabLease(browser,tab,op){assert.equal(browser,'fixture');assert.equal(tab,42);return op({async call(method,p){calls++;assert.equal(method,'page.evaluate');return {tab:{id:42,url},value:runInNewContext(p.code,f.env)}}})}};
 const result=await activateIdentifiedControl({session,expectedUrl:url,elementTarget:t.element_target,semanticRole:t.semantic_role});
 assert.equal(result.outcome,'unverified');assert.equal(calls,1);
 f.create.disabled=true;
 await assert.rejects(activateIdentifiedControl({session,expectedUrl:url,elementTarget:t.element_target,semanticRole:t.semantic_role}),/control_activation_unconfirmed/);
 assert.equal(calls,2);assert.equal(f.create.clicks,1);
});

test('the existing control adapter describes navigation, not publication or arbitrary click authority',()=>{
 const f=fixture(),t=project(f);
 for(const c of t.controls){
  const args={expectedUrl:url,elementTarget:c.element_target,semanticRole:c.semantic_role};
  const description=describeControlActivation(args);
  assert.deepEqual(description,{capability:'browser.hosted.interact',operation:'activate-control',
   browser_instance_id:'fixture',tab_id:42,requested_origins:['https://studio.youtube.com'],
   effect_classes:['effect:navigate'],effect_coverage:'operation_only'});
  assert.equal(describeControlActivation({...args,semanticRole:'youtube.studio.publish'}),null);
  assert.equal(describeControlActivation({...args,expectedUrl:'https://studio.youtube.com.evil.example/'}),null);
 }
 assert.equal(f.create.clicks+f.upload.clicks+f.other.clicks,0);
});

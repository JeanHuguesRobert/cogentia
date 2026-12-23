import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createTabMemoryStore,tabMemoryRef} from './tab-memory.js';
import {createNavigator} from './cognitive-navigator.js';
const tab={id:1,windowId:3,title:'Example',url:'https://example.test/work'};
const ref=tabMemoryRef('fixture',tab);
function fixture(t){const root=mkdtempSync(join(tmpdir(),'tab-memory-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,store:createTabMemoryStore(root)};}
test('private JSON cell, optimistic patch, complete attributable history and durable reread',t=>{
 const {root,store}=fixture(t);assert.equal(store.read(ref).revision,0);assert(!existsSync(join(root,'tab-memory.sqlite')));
 const a=store.patch(ref,{revision:0,patch:{summary:'A',state:'waiting'},declared_author:'Agent A',source_ref:'work:fixture'});assert.equal(a.revision,1);assert.equal(a.recent[0].uid,process.getuid());
 assert.throws(()=>store.patch(ref,{revision:0,patch:{summary:'lost'},declared_author:'Agent B'}),/conflict/);
 const b=store.patch(ref,{revision:1,patch:{summary:'B',state:null,next:{action:'test'}},declared_author:'Agent B'});assert.deepEqual(b.value,{summary:'B',next:{action:'test'}});assert.deepEqual(b.recent.map(e=>e.declared_author),['Agent B','Agent A']);assert.deepEqual(b.recent[1].patch,{summary:'A',state:'waiting'});
 assert.deepEqual(createTabMemoryStore(root).read(ref),b);assert.equal(statSync(join(root,'tab-memory.sqlite')).mode&0o777,0o600);assert.equal(store.history(ref,{before:2})[0].revision,1);
 assert.throws(()=>store.patch(ref,{revision:2,patch:JSON.parse('{"__proto__":{"bad":true}}'),declared_author:'A'}),/key_invalid/);
 assert.throws(()=>store.patch(ref,{revision:2,patch:{oversize:'x'.repeat(5000)},declared_author:'A'}),/too_large/);
 assert.equal(store.read(ref).revision,2);
});
test('scope follows exact native tab, browser and URL, not a title or naked id',()=>{
 assert.equal(tabMemoryRef('fixture',{...tab,title:'Changed'}),ref);
 assert.notEqual(tabMemoryRef('other',tab),ref);assert.notEqual(tabMemoryRef('fixture',{...tab,url:tab.url+'/new'}),ref);assert.notEqual(tabMemoryRef('fixture',{...tab,id:2}),ref);
});
test('Navigator projects latest state and edits, then avoids attaching memory to changed URL',async t=>{
 const {store}=fixture(t);store.patch(ref,{revision:0,patch:{next:'test'},declared_author:'Agent A'});let observed={...tab};
 const navigator=createNavigator({browserId:'fixture',memory:store,connect:async()=>({async call(m){if(m==='browser.instances')return {browsers:[{registered:true,browser_instance_id:'fixture',extension_version:'1.0.28'}]};return {tabs:[observed]};},close(){}})});
 const get=async()=>(await navigator.observe()).groups[0].tabs[0];assert.equal((await get()).memory.value.next,'test');store.patch(ref,{revision:1,patch:{next:'done'},declared_author:'Agent B'});assert.equal((await get()).memory.recent[0].declared_author,'Agent B');observed.url+='/changed';assert.equal((await get()).memory.revision,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {compileDocumentContext,projectDocumentLinks} from './browser-document-context.js';
import {normalizeJohnReadArguments} from './john-read-argument-gate.js';
test('documentary context exposes visible HTTPS links only on opt-in',()=>{
 const anchor=(href,label,visible=true)=>({href,innerText:label,getClientRects:()=>visible?[{}]:[],getAttribute:()=>null});
 const doc={title:'Docs',body:{innerText:'Documentation'},querySelectorAll:()=>[
  anchor('https://example.org/doc','Read document'),anchor('javascript:alert(1)','Code'),
  anchor('https://user:pass@example.org/','Credential'),anchor('https://example.org/hidden','Hidden',false),
  anchor('https://example.org/no-label',''),anchor('http://example.org/','HTTP')]};
 const run=links=>JSON.parse(JSON.stringify(vm.runInNewContext(compileDocumentContext(100,links),{document:doc,location:{href:'https://example.org/'},URL})));
 assert.deepEqual(run(false),{title:'Docs',url:'https://example.org/',text:'Documentation'});
 const found=run(true);assert.deepEqual(found.links,[{label:'Read document',url:'https://example.org/doc'}]);
 assert.deepEqual(projectDocumentLinks({...found,links:[...found.links,{label:'Injected',url:'data:text/html,x',extra:'secret'}]}),{links:found.links,links_truncated:false});
 const many=projectDocumentLinks({links:Array.from({length:100},(_,i)=>({label:'Doc '+i,url:'https://example.org/'+i}))});
 assert.equal(many.links.length,80);assert.equal(many.links_truncated,true);
});
test('existing context selector opts into links without an additional capability',()=>{
 const a={action:'context',tab_id:42,include_url:true,include_links:true};
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',a),a);
 for(const bad of [{...a,include_url:false},{...a,action:'structure'},{...a,include_links:'true'}])
  assert.throws(()=>normalizeJohnReadArguments('browser.hosted.inspect',bad));
});

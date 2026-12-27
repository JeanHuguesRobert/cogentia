import test from 'node:test';
import assert from 'node:assert/strict';
import {editorRole} from './substack-editor.js';

function fixture({inputs=1,editors=1,subtitle=false}={}) {
 const doc={location:{protocol:'https:',hostname:'jeanhugues.substack.com',pathname:'/publish/post/231107094'}};
 const make=(selector)=>({
  ownerDocument:doc,
  matches:q=>q==='input[type="text"]'?selector==='input':q==='[role="textbox"][contenteditable="true"]'?selector==='editor':false,
  getClientRects:()=>[1],
 });
 const inputNodes=Array.from({length:inputs},()=>make('input'));
 const editorNodes=Array.from({length:editors},()=>make('editor'));
 const subtitleNode=subtitle?{ownerDocument:doc,matches:q=>q==='textarea',getClientRects:()=>[1],getAttribute:k=>k==='placeholder'?'Add a subtitle…':''}:null;
 doc.querySelectorAll=q=>q==='input[type="text"]'?inputNodes:(q==='textarea'?(subtitleNode?[subtitleNode]:[]):editorNodes);
 return {inputNodes,editorNodes,subtitleNode};
}

test('recognizes the unique Substack article title field',()=>{
 const {inputNodes}=fixture();
 assert.equal(editorRole(inputNodes[0]),'substack.article.title');
});
test('recognizes the Substack article subtitle field from its editorial label',()=>{
 const {subtitleNode}=fixture({subtitle:true});
 assert.equal(editorRole(subtitleNode),'substack.article.subtitle');
});

test('recognizes the unique Substack article body editor',()=>{
 const {editorNodes}=fixture();
 assert.equal(editorRole(editorNodes[0]),'substack.article.body');
});
test('does not recognize arbitrary duplicate fields',()=>{
 const a=fixture({inputs:2});
 assert.equal(editorRole(a.inputNodes[0]),null);
 const b=fixture({editors:2});
 assert.equal(editorRole(b.editorNodes[0]),null);
});

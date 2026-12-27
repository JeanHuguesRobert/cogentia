import test from 'node:test';
import assert from 'node:assert/strict';
import {editorRole} from './substack-editor.js';

function fixture({titles=1,inputs=1,editors=1,subtitle=false}={}) {
 const doc={location:{protocol:'https:',hostname:'jeanhugues.substack.com',pathname:'/publish/post/231107094'}};
 const titleNodes=Array.from({length:titles},()=>({ownerDocument:doc,matches:q=>q==='textarea#post-title[aria-label="title"]',getClientRects:()=>[1],getAttribute:k=>k==='aria-label'?'title':''}));
 const inputNodes=Array.from({length:inputs},()=>({ownerDocument:doc,matches:q=>q==='input[type="text"]',getClientRects:()=>[1]}));
 const editorNodes=Array.from({length:editors},()=>({ownerDocument:doc,matches:q=>q==='[role="textbox"][contenteditable="true"]',getClientRects:()=>[1]}));
 const subtitleNode=subtitle?{ownerDocument:doc,matches:q=>q==='textarea',getClientRects:()=>[1],getAttribute:k=>k==='placeholder'?'Add a subtitle…':''}:null;
 doc.querySelectorAll=q=>q==='textarea#post-title[aria-label="title"]'?titleNodes:(q==='input[type="text"]'?inputNodes:(q==='textarea'?(subtitleNode?[subtitleNode]:[]):editorNodes));
 return {titleNodes,inputNodes,editorNodes,subtitleNode};
}

test('recognizes the unique Substack article title field',()=>{
 const {titleNodes}=fixture();
 assert.equal(editorRole(titleNodes[0]),'substack.article.title');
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
 const a=fixture({titles:2});
 assert.equal(editorRole(a.titleNodes[0]),null);
 const b=fixture({inputs:2});
 assert.equal(editorRole(b.inputNodes[0]),null);
 const c=fixture({editors:2});
 assert.equal(editorRole(c.editorNodes[0]),null);
});

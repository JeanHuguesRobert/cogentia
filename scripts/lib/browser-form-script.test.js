import test from 'node:test';import assert from 'node:assert/strict';
import {compileNonSecretFormFill} from './browser-form-script.js';
test('form recipe compiles fixed reviewed program, escaping arbitrary input',()=>{
 const malicious='\"); fetch("https://evil.example"); //';
 const script=compileNonSecretFormFill({fieldIndex:1,text:malicious,expectedUrl:'https://example.org/test'});
 assert.ok(script.includes(JSON.stringify(malicious)));
 assert.ok(script.includes('targetDocument.execCommand'));
 assert.ok(script.includes('native_value_setter_unavailable'));
 assert.ok(!script.includes('form.submit('));
 assert.throws(()=>compileNonSecretFormFill({fieldIndex:80,text:'abc',expectedUrl:'https://example.org/test'}));
 assert.throws(()=>compileNonSecretFormFill({fieldIndex:1,text:'',expectedUrl:'https://example.org/test'}));
});
import {runInNewContext} from 'node:vm';
function controlledField(doc,field,onWrite=()=>{}){
 class NativeField {
  set value(value){this._value=value;onWrite(value);}
 }
 class NativeEvent {constructor(type,options){this.type=type;this.bubbles=options.bubbles;}}
 const events=[];
 field.dispatchEvent=event=>events.push({type:event.type,bubbles:event.bubbles});
 const initial=field.value;
 Object.defineProperty(field,'value',{get(){return this._value},set(value){this._value=value},configurable:true});
 field._value=initial;
 doc.defaultView={HTMLInputElement:NativeField,HTMLTextAreaElement:NativeField,Event:NativeEvent};
 return events;
}
test('single page.evaluate inserts once into text field with no submission or code injection',()=>{
 let sends=0,writes=0;
 const field={tagName:'INPUT',type:'text',autocomplete:'',isConnected:true,disabled:false,
   readOnly:false,value:'OLD',focus(){doc.activeElement=this},setSelectionRange(a,b){
     assert.deepEqual([a,b],[0,3]);}};
 const doc={activeElement:null,querySelectorAll:()=>[field],execCommand(){assert.fail('plain fields must not use rich editing')}};
 const events=controlledField(doc,field,value=>{if(value)writes++});
 const suspicious='";send();/*';
 const result=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:suspicious,expectedUrl:'https://example.org/test'}),{document:doc,location:{href:'https://example.org/test'},send(){sends++}});
 assert.equal(result.ok,true);assert.equal(result.insertedLength,suspicious.length);
 assert.equal(field.value,suspicious);assert.equal(sends,0);assert.equal(writes,1);
 assert.deepEqual(events,[{type:'input',bubbles:true},{type:'change',bubbles:true}]);
 assert.equal(result.submitted,false);
});
test('client script fails closed on unsupported email and secret autocomplete',()=>{
 const field={tagName:'INPUT',type:'email',autocomplete:'',isConnected:true,disabled:false,readOnly:false};
 const doc={querySelectorAll:()=>[field]};
 assert.equal(runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'safe',expectedUrl:'https://example.org/test'}),{document:doc,location:{href:'https://example.org/test'}}).reason,'field_type_forbidden');
 field.type='text';field.autocomplete='username';
 assert.equal(runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'safe',expectedUrl:'https://example.org/test'}),{document:doc,location:{href:'https://example.org/test'}}).reason,'sensitive_autocomplete');
});
test('client recipe fails closed if page navigation changes before field evaluation',()=>{
 let calls=0;
 const field={tagName:'INPUT',type:'text',autocomplete:'',isConnected:true,disabled:false,readOnly:false,value:'OLD'};
 const doc={querySelectorAll:()=>{calls++;return[field]}};
 const result=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'safe',expectedUrl:'https://example.org/test'}),
  {document:doc,location:{href:'https://example.org/other'}});
 assert.equal(result.reason,'document_url_changed');assert.equal(calls,0);
});
test('client recipe detects a change of document or focus after selection and before inserting',()=>{
 let inserts=0;
 const loc={href:'https://example.org/test'};
 const field={tagName:'INPUT',type:'text',autocomplete:'',isConnected:true,disabled:false,readOnly:false,value:'OLD',
  focus(){doc.activeElement=this},setSelectionRange(){loc.href='https://example.org/other'}};
 const doc={activeElement:null,querySelectorAll:()=>[field],execCommand(){inserts++;return true}};
 const result=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'safe',expectedUrl:'https://example.org/test'}),{document:doc,location:loc});
 assert.equal(result.reason,'document_or_focus_changed');assert.equal(inserts,0);assert.equal(field.value,'OLD');
});
test('Core script targets a same-origin iframe without extension RPC modification',()=>{
 const childField={tagName:'INPUT',type:'text',autocomplete:'off',isConnected:true,disabled:false,readOnly:false,value:'OLD',
   focus(){childDoc.activeElement=this},setSelectionRange(){}};
 const childDoc={activeElement:null,location:{origin:'https://demo.example'},querySelectorAll:()=>[childField],execCommand(name,ignored,value){
  assert.equal(name,'insertText');childField.value=value;return true;
 }};
 const events=controlledField(childDoc,childField);
 const frame={isConnected:true,getAttribute:()=>'/inside',contentDocument:childDoc};
 const parent={querySelectorAll:(selector)=>selector==='iframe'?[frame]:[]};
 const out=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'fake-123',expectedUrl:'https://demo.example/start',iframeIndex:0,expectedFrameOrigin:'https://demo.example'}),
 {document:parent,location:{href:'https://demo.example/start'},URL});
 assert.equal(out.ok,true);assert.equal(out.iframeIndex,0);assert.equal(childField.value,'fake-123');assert.equal(events.length,2);
});
test('cross-origin iframe refuses without guessing or falling back to main document',()=>{
 const frame={isConnected:true,getAttribute:()=> 'https://auth.example/login',contentDocument:null};
 const doc={querySelectorAll:()=>[frame]};
 const out=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'fake',expectedUrl:'https://demo.example/start',iframeIndex:0,expectedFrameOrigin:'https://auth.example'}),
 {document:doc,location:{href:'https://demo.example/start'},URL});
 assert.equal(out.reason,'cross_origin_frame_requires_isolated_world');
});

test('replacement cannot confirm a detached element even when its old value matches',()=>{
 const field={tagName:'INPUT',type:'text',autocomplete:'',isConnected:true,disabled:false,readOnly:false,value:'old',
  focus(){doc.activeElement=this},setSelectionRange(){}};
 const doc={querySelectorAll:()=>[field],execCommand(name,ui,value){field.value=value;field.isConnected=false;return true}};
 controlledField(doc,field,value=>{if(value)field.isConnected=false});
 const out=runInNewContext(compileNonSecretFormFill({fieldIndex:0,text:'new',expectedUrl:'https://example.org/test'}),{document:doc,location:{href:'https://example.org/test'}});
 assert.equal(out.ok,false);assert.equal(out.reason,'document_or_element_changed_after_edit');
});

test('draft preparation writes only a verified empty field and preserves existing text and whitespace',async()=>{
 const {compileNonSecretDraftPreparation:compile}=await import('./browser-form-script.js');
 const epoch='a'.repeat(32),uid=epoch+':1',target={browser_instance_id:'fixture',tab_id:42,frame_id:'top',document_epoch:epoch,uid};
 const expectedUrl='https://example.org/draft',text='First draft';
 for(const [initial,focusText,selectionText,reason] of [
  ['','','',null],['existing','','','existing_draft_preserved'],
  [' ','','','existing_draft_preserved'],['','typed on focus','','existing_draft_preserved'],
  ['','','typed during selection','existing_draft_preserved']]){
  let writes=0,focuses=0;
  const field={tagName:'TEXTAREA',type:'textarea',isConnected:true,disabled:false,readOnly:false,value:initial,
   focus(){focuses++;doc.activeElement=this;if(focusText)this.value=focusText},
   setSelectionRange(){if(selectionText)this.value=selectionText}};
  const doc={activeElement:null,execCommand(command,ui,value){assert.equal(command,'insertText');assert.equal(ui,false);writes++;field.value=value;return true}};
  controlledField(doc,field,value=>{if(value)writes++});
  const registry={epoch,resolveElementUid:x=>x===uid?field:null};
  const result=runInNewContext(compile({elementTarget:target,expectedUrl,text}),{document:doc,location:{href:expectedUrl},window:{__cogentiaNavigationAssistant:{elementIdentity:registry}}});
  assert.equal(result.submitted,false);
  if(reason){assert.equal(result.reason,reason);assert.equal(writes,0);assert.equal(field.value,focusText||selectionText||initial);if(initial)assert.equal(focuses,0);}
  else{assert.equal(result.ok,true);assert.equal(writes,1);assert.equal(field.value,text);}
 }
 assert.throws(()=>compile({expectedUrl,text}),/form_script_invalid_input/);
 assert.throws(()=>compile({elementTarget:{...target,frame_id:'child'},expectedUrl,text}),/draft_preparation_target_invalid/);
});

test('rich-text draft preparation treats only conservative empty placeholders as empty',async()=>{
 const {compileNonSecretDraftPreparation:compile}=await import('./browser-form-script.js');
 const epoch='b'.repeat(32),uid=epoch+':1',elementTarget={browser_instance_id:'fixture',tab_id:42,frame_id:'top',document_epoch:epoch,uid};
 const expectedUrl='https://example.org/draft',text='New draft';
 for(const [html,content,blank] of [['','',true],['<p><br></p>','',true],['<p>old</p>','old',false],['<p> </p>',' ',false],['<img src="local.png">','',false],['<div contenteditable="false"></div>','',false]]){
  let writes=0;
  const field={tagName:'DIV',isConnected:true,isContentEditable:true,innerHTML:html,textContent:content,innerText:content,getAttribute:k=>k==='contenteditable'?'true':null,focus(){doc.activeElement=this}};
  const doc={activeElement:null,getSelection:()=>({removeAllRanges(){},addRange(){}}),createRange:()=>({selectNodeContents(){}}),execCommand(command,ui,value){assert.equal(command,'insertText');writes++;field.innerText=field.textContent=value;field.innerHTML=value;return true}};
  const registry={epoch,resolveElementUid:x=>x===uid?field:null};
  const result=runInNewContext(compile({elementTarget,expectedUrl,text,fieldKind:'contenteditable'}),{document:doc,location:{href:expectedUrl},window:{__cogentiaNavigationAssistant:{elementIdentity:registry}}});
  assert.equal(result.ok,blank);assert.equal(result.submitted,false);assert.equal(writes,blank?1:0);
  assert.equal(field.innerHTML,blank?text:html);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileSubstackDraftOperation,inspectOrApplySubstackDraft,validateSubstackDraft} from './substack-draft-navigation.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
const url='https://demo.substack.com/publish/post/123';
const html='<h2>Titre</h2><p><strong>Gras</strong> <a href="https://example.org/">lien</a></p>';
const artifact={schema:'ubikia.substack-draft/v1',source:{repository:'owner/repo',revision:'a'.repeat(40),path:'note.md',sha256:'b'.repeat(64)},title:'Note',subtitle:'Sous-titre',html,html_sha256:sha(html),publication:'not_submitted'};
test('rejects unsupported targets and altered artifacts before using a browser',()=>{
 for(const bad of ['https://substack.com.evil.example/publish/post/123','http://demo.substack.com/publish/post/123','https://demo.substack.com/publish/post/123?send=true','https://demo.substack.com/publish/post/0'])
  assert.throws(()=>validateSubstackDraft(artifact,bad),/url_invalid/);
 assert.throws(()=>validateSubstackDraft({...artifact,html:'changed'},url),/artifact_invalid/);
 assert.throws(()=>validateSubstackDraft({...artifact,publication:'published'},url),/artifact_invalid/);
});
function fixture(replies){
 let calls=0;
 const session={async withTabLease(browserId,tabId,fn){
  assert.equal(browserId,'fixture');assert.equal(tabId,7);
  return fn({async call(method,args){
   assert.equal(method,'page.evaluate');assert.equal(args.expectedUrl,url);assert.equal(args.tabId,7);
   const item=replies[calls++];assert(item);return {tab:{id:7,url},value:item};
  }});
 }};
 return {session,calls:()=>calls};
}
const old={ok:true,snapshot:'old draft',exact_structure:false,submitted:false};
const next={ok:true,snapshot:'new draft',exact_structure:true,submitted:false};
const options={artifact,url,browserId:'fixture',tabId:7};
test('inspection is read-only and redacts snapshot body',async()=>{
 const f=fixture([old]);const r=await inspectOrApplySubstackDraft({...options,session:f.session});
 assert.equal(f.calls(),1);assert.equal(r.current_sha256,sha(old.snapshot));assert.equal(r.changed,false);assert.equal(r.snapshot,undefined);
});
test('stale snapshot is refused; changed effect independently read back',async()=>{
 const f=fixture([old]);await assert.rejects(()=>inspectOrApplySubstackDraft({...options,session:f.session,apply:true,expectedCurrentSha256:sha('stale')}),/draft_changed_since_inspection/);assert.equal(f.calls(),1);
 const g=fixture([old,{...next,changed:true},next]);const r=await inspectOrApplySubstackDraft({...options,session:g.session,apply:true,expectedCurrentSha256:sha(old.snapshot)});
 assert.equal(g.calls(),3);assert.equal(r.changed,true);assert.equal(r.exact_structure,true);assert.equal(r.publication,'not_submitted');
 const h=fixture([old,{...next,changed:true},old]);await assert.rejects(()=>inspectOrApplySubstackDraft({...options,session:h.session,apply:true,expectedCurrentSha256:sha(old.snapshot)}),/effect_unconfirmed/);assert.equal(h.calls(),3);
});
test('matching draft requires no write',async()=>{
 const f=fixture([next]);const r=await inspectOrApplySubstackDraft({...options,session:f.session,apply:true,expectedCurrentSha256:sha(next.snapshot)});
 assert.equal(f.calls(),1);assert.equal(r.changed,false);
});
test('compiled recipe uses detached HTML validation, exact editor identity and snapshot, not submit or click',()=>{
 const code=compileSubstackDraftOperation({artifact,url,previous:'old draft'});
 assert.match(code,/createElement\('template'\)/);assert.match(code,/input.previous!==current/);assert.match(code,/registry.resolveElementUid\(uid\)!==e/);
 assert.match(code,/ed.commands.setContent\(input.html,true\)/);assert.doesNotMatch(code,/\.click\(|\.submit\(|fetch\(/);
});

test('disposable Chromium DOM fixture: structure, stale revision, one mutation',
 {skip:!process.env.COGENTIA_CHROMIUM_REALITY},async()=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {spawnSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'substack-dom-fixture-'));
 try{
 const fixtureHtml=html+'<blockquote><p>citation</p></blockquote><ul><li><p>un</p></li></ul>';
 const a={...artifact,html:fixtureHtml,html_sha256:sha(fixtureHtml)};
 const old=JSON.stringify({epoch:'epoch',uid:'editor',title:'Note',subtitle:'Sous-titre',doc:{html:'<p>Ancien</p>'}});
 const inspect=compileSubstackDraftOperation({artifact:a,url});
 const apply=compileSubstackDraftOperation({artifact:a,url,previous:old});
 const invalid='<img src=x onerror=alert(1)>';
 const bad=compileSubstackDraftOperation({artifact:{...a,html:invalid,html_sha256:sha(invalid)},url});
 const script=`
 const e=document.querySelector('.ProseMirror');let mutations=0;
 e.editor={view:{dom:e},state:{doc:{toJSON:()=>({html:e.innerHTML})}},commands:{setContent(html){mutations++;e.innerHTML=html;return true}}};
 window.__cogentiaNavigationAssistant={elementIdentity:{epoch:'epoch',elementUid:()=> 'editor',resolveElementUid:()=>e}};
 const execute=code=>new Function('location','document','window','return '+code)({href:${JSON.stringify(url)}},document,window);
 const observe=execute(${JSON.stringify(inspect)}),rejected=execute(${JSON.stringify(bad)}),
 applied=execute(${JSON.stringify(apply)}),verified=execute(${JSON.stringify(inspect)}),stale=execute(${JSON.stringify(apply)});
 document.querySelector('#receipt').textContent=JSON.stringify({observe:observe.ok&&!observe.exact_structure,rejected:rejected.reason,
 applied:applied.ok&&applied.exact_structure,verified:verified.ok&&verified.exact_structure,stale:stale.reason,mutations,
 headings:verified.headings.length,bold:verified.bold,links:verified.links,quotes:verified.quotes,items:verified.list_items});`;
 const path=join(dir,'probe.html');
 writeFileSync(path,'<!doctype html><meta charset="utf-8"><textarea id="post-title" aria-label="title">Note</textarea><textarea placeholder="Add a subtitle…">Sous-titre</textarea><div aria-label="Start writing..." class="ProseMirror" contenteditable="true"><p>Ancien</p></div><p>Saved</p><pre id="receipt"></pre><script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>');
 const r=spawnSync(process.env.CHROMIUM_BIN||'/usr/bin/chromium',['--headless=new','--user-data-dir='+join(dir,'profile'),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--dump-dom','file://'+path],{encoding:'utf8',timeout:20000});
 assert.equal(r.status,0,r.error?.message||r.stderr?.slice(-1000));
 const result=JSON.parse(r.stdout.match(/<pre id="receipt">([^<]+)<\/pre>/)[1]);
 assert.deepEqual(result,{observe:true,rejected:'unsupported_markup',applied:true,verified:true,stale:'draft_changed',mutations:1,headings:1,bold:1,links:1,quotes:1,items:1});
 }finally{rmSync(dir,{recursive:true,force:true})}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';

const js=readFileSync(new URL('../public/marche.js',import.meta.url),'utf8');

async function visit(clipboard=true){
  const nodes=new Map();
  const byId=id=>{
    if(!nodes.has(id))nodes.set(id,{value:'',innerHTML:'',hidden:true,
      focus(){this.focused=true;},select(){this.selected=true;}});
    return nodes.get(id);
  };
  const requests=[],copied=[];
  runInNewContext(js,{
    document:{getElementById:byId},
    localStorage:{getItem:()=>null,setItem:()=>assert.fail('report should not persist data')},
    navigator:clipboard?{clipboard:{writeText:async text=>copied.push(text)}}:{},
    fetch:async(...args)=>{
      requests.push(args);
      assert.equal(args[0],'/3code/api/marche');
      return {ok:true,json:async()=>({candidates:[],updated:'2026-12-12'})};
    },
    URL,URLSearchParams,encodeURIComponent,
    location:{pathname:'/3code/marche-du-soleil',search:''}
  },{filename:'marche.js'});
  await setImmediate();
  assert.match(byId('marche-app').innerHTML,/Un nom manque \? Signaler une candidature/);
  const submit=(name,link)=>{
    byId('marche-report-name').value=name;
    byId('marche-report-source').value=link;
    let prevented=false;
    byId('marche-report-form').onsubmit({preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
  };
  return {byId,submit,requests,copied};
}

test('the public chooser prepares a sourced report without sending or storing it',async()=>{
  const {byId,submit,requests,copied}=await visit();
  submit('Camille Démonstration','https://example.org/annonce?a=1&b=2');
  const draft=byId('marche-report-draft'), open=byId('marche-report-open');
  assert.equal(draft.hidden,false);
  assert.equal(open.focused,true);
  const mailto=new URL(open.href);
  assert.equal(mailto.protocol,'mailto:');
  assert.equal(mailto.pathname,'3code@acorsica.org');
  assert.match(mailto.searchParams.get('subject'),/candidature à vérifier/);
  const body=mailto.searchParams.get('body');
  assert.match(body,/Camille Démonstration/);
  assert.match(body,/https:\/\/example\.org\/annonce\?a=1&b=2/);
  assert.equal(body,byId('marche-report-body').value);
  for(const part of ['to','subject','body'])await byId('marche-report-copy-'+part).onclick();
  assert.deepEqual(copied,['3code@acorsica.org',mailto.searchParams.get('subject'),body]);
  assert.equal(requests.length,1);
  byId('marche-report-form').oninput();
  assert.equal(draft.hidden,true);
});

test('missing name or unusable public link leaves no sendable draft',async()=>{
  const {byId,submit,requests}=await visit();
  for(const [name,url] of [[' ','https://example.org/'],['Camille','mailto:x@example.org'],['Camille',''],['Camille','https://me:password@example.org/']]){
    submit(name,url);
    assert.equal(byId('marche-report-draft').hidden,true);
    assert.ok(byId('marche-report-error').textContent);
  }
  assert.equal(requests.length,1);
});

test('copy fallback selects the message for manual copy',async()=>{
  const {byId,submit}=await visit(false);
  submit('Camille Démonstration','https://example.org/annonce');
  await byId('marche-report-copy-body').onclick();
  assert.equal(byId('marche-report-body').selected,true);
  assert.match(byId('marche-report-feedback').textContent,/Ctrl\+C/);
});

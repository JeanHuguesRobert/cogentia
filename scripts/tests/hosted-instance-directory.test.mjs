import test from 'node:test';
import assert from 'node:assert/strict';
import {readHostedInstanceDirectory} from '../lib/hosted-instance-directory.js';
const root='00000000-0000-0000-0000-000000000001';
const owner='11111111-1111-4111-8111-111111111111';
const outsider='22222222-2222-4222-8222-222222222222';
const rootRow={id:root,principal_id:owner,subject_root_ref:'twin:jhn',status:'autonomous'};
const env={SUPABASE_URL:'https://ndiysuhzmztatpxbkezn.supabase.co',
 SUPABASE_SERVICE_ROLE_KEY:'synthetic'};
test('generic hosted directory returns instance identity and nonsecret configured resources',async()=>{
 const calls=[];
 const fake=async(url,opt)=>{
   const u=new URL(url);const table=u.pathname.split('/').at(-1);
   calls.push({table,query:u.searchParams,headers:opt.headers});
   if(table==='instances'&&u.searchParams.get('id')==='eq.'+root)return new Response(JSON.stringify([rootRow]));
   if(table==='instances')return new Response(JSON.stringify([{
      id:'instance1',canonical_slug:'alice-demo',display_name:'Alice',
      bot_name:'Ophélia',subject_ref:'subject:alice-demo',
      subject_root_ref:'twin:alice-demo',subject_kind:'living_person',
      host_instance_id:'00000000-0000-0000-0000-000000000001',
      status:'provisional',is_claimable:true,principal_id:null,documentary_visibility:'open'
   }]),{status:200});
   return new Response(JSON.stringify([{
     instance_id:'instance1',key:'personal_twin_services',
     value_json:{services:[{kind:'gmail',address:'a@example.invalid',
       status:'declared',access:'not_delegated'}]}
   }]),{status:200});
 };
 const result=await readHostedInstanceDirectory({env,fetchFn:fake,slug:'alice-demo'});
 assert.equal(result.ok,true);assert.equal(result.total,1);
 assert.equal(result.instances[0].principal_bound,false);
 assert.equal(result.instances[0].services[0].access,'not_delegated');
 assert.equal(calls[1].query.get('or'),'(and(host_instance_id.eq.'+root+',documentary_visibility.eq.open),documentary_owner_id.eq.'+owner+')');
 assert.equal(calls[2].query.get('is_secret'),'eq.false');
 assert.ok(!JSON.stringify(result).includes('synthetic'));
});
test('fails closed without a private service credential',async()=>{
 const r=await readHostedInstanceDirectory({env:{},fetchFn:async()=>{throw Error('unexpected');}});
 assert.equal(r.error,'jhn_supabase_not_configured');
});
test('rejects arbitrary slug and subject-kind query injection',async()=>{
 assert.equal((await readHostedInstanceDirectory({env,slug:'x);DELETE'})).ok,false);
 assert.equal((await readHostedInstanceDirectory({env,subject_kind:'anything'})).ok,false);
});

test('privileged read binds actual owner and never returns another owner restricted references',async()=>{
 const make=(id,slug,visibility,who)=>({id,canonical_slug:slug,display_name:slug,subject_kind:'living_person',host_instance_id:root,
  documentary_only:'true',observer_ref:'twin:fixture',documentary_visibility:visibility,documentary_owner_id:who});
 const rows=[make('owned','owned-demo','restricted',owner),make('foreign','foreign-demo','restricted',outsider),make('open','open-demo','open',outsider)];
 const fetchFn=async url=>{
  const u=new URL(url),table=u.pathname.split('/').at(-1);
  if(table==='instances')return new Response(JSON.stringify(u.searchParams.has('id')?[rootRow]:rows));
  if(table==='documentary_references'){
   const id=u.searchParams.get('instance_id').slice(3);
   return new Response(JSON.stringify([
    {instance_id:id,kind:'identity',source_ref:'open-source',visibility:'open'},
    {instance_id:id,kind:'own_interaction',source_ref:'restricted-source',visibility:'restricted'},
    {instance_id:'another',kind:'identity',source_ref:'wrong-source',visibility:'open'}]));
  }
  throw Error('unexpected operational config lookup');
 };
 const list=await readHostedInstanceDirectory({env,fetchFn});
 assert.equal(list.ok,true);assert.equal(list.total,2);
 assert.ok(!JSON.stringify(list).includes('foreign-demo'));
 assert.ok(!JSON.stringify(list).includes('restricted-source'));
 const own=await readHostedInstanceDirectory({env,fetchFn,slug:'owned-demo'});
 assert.equal(own.instances[0].documentary_references.length,2);
 const open=await readHostedInstanceDirectory({env,fetchFn,slug:'open-demo'});
 assert.equal(open.instances[0].documentary_references.length,1);
 assert.ok(!JSON.stringify(open).includes('restricted-source'));
 const foreign=await readHostedInstanceDirectory({env,fetchFn,slug:'foreign-demo'});
 assert.equal(foreign.total,0);
 assert.ok(!JSON.stringify(own).includes(owner));
});

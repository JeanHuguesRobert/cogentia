import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {commissionedWakeIdentity,createCommissionedWorkCalendarRuntime} from './commissioned-work-calendar-runtime.js';
import {resolveCallerAuth,isResolvedCallerAuth} from './cogentia-mcp-auth.js';

test('explicit owner-only reference selects just the existing JHN auth fields',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ona-identity-'));
 try{
   const file=join(dir,'identity.env');
   const text='COGENTIA_MCP_JHN_MUTATE=1\nCOGENTIA_MCP_JHN_TOKEN=fixture-token\nUNRELATED_SECRET=not-imported\n';
   writeFileSync(file,text,{mode:0o600});
   const env={COGENTIA_COMMISSIONED_WAKE_IDENTITY_FILE:file};
   const identity=commissionedWakeIdentity(env);
   assert.deepEqual(identity,{COGENTIA_MCP_JHN_MUTATE:'1',COGENTIA_MCP_JHN_TOKEN:'fixture-token'});
   assert.deepEqual(env,{COGENTIA_COMMISSIONED_WAKE_IDENTITY_FILE:file});
   assert.equal(process.env.COGENTIA_MCP_JHN_TOKEN==='fixture-token',false);
   const auth=resolveCallerAuth(identity,{headers:{authorization:'Bearer fixture-token'},meta:{'cogentia.actor':'agent:jhn'}});
   assert.equal(isResolvedCallerAuth(auth)&&auth.allowMutate,true);
   chmodSync(file,0o644);assert.throws(()=>commissionedWakeIdentity(env),/identity_reference_invalid/);
   chmodSync(file,0o600);
   const link=join(dir,'link');symlinkSync(file,link);
   assert.throws(()=>commissionedWakeIdentity({...env,COGENTIA_COMMISSIONED_WAKE_IDENTITY_FILE:link}),/identity_reference_invalid/);
   writeFileSync(file,text+'COGENTIA_MCP_JHN_TOKEN=other\n');
   assert.throws(()=>commissionedWakeIdentity(env),/identity_reference_invalid/);
   assert.equal(createCommissionedWorkCalendarRuntime({env}).enabled,false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

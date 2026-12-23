import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileAdditiveSelection} from './additive-selection.js';
const fixture=({delay=0,stuck=false,interference=false,invalid=false}={})=>{
 let selected=['France'],pending=null,remaining=0;const clicks=[];
 const available=['France','Italie','Espagne'];
 const read=async()=>{if(pending&&!stuck&&remaining--<=0){selected.push(pending);if(interference)selected.push('Espagne');pending=null}
  return {ok:true,selected:[...selected],options:available.map(label=>({label,selected:invalid?false:selected.includes(label)}))}};
 const add=async({tag,expected})=>{assert.deepEqual(expected,selected);clicks.push(tag);pending=tag;remaining=delay;return {ok:true}};
 return {read,add,clicks};
};
const run=(f,opts={})=>reconcileAdditiveSelection({...f,requested:['Italie'],apply:true,wait:async()=>{},polls:4,...opts});
test('generic selection is additive, asynchronous and idempotent',async()=>{
 const f=fixture({delay:2});const r=await run(f);assert.deepEqual(r.selected,['France','Italie']);assert.deepEqual(r.added,['Italie']);
 assert.deepEqual((await run(f)).added,[]);assert.deepEqual(f.clicks,['Italie']);
});
test('unknown vocabulary stops before any selection',async()=>{
 const f=fixture();assert.deepEqual((await run(f,{requested:['Italie','Allemagne']})).missing,['Allemagne']);assert.deepEqual(f.clicks,[]);
});
test('inconsistent observation, interference and timeout never replay',async()=>{
 for(const [opts,pattern] of [[{invalid:true},/observation_invalid/],[{interference:true},/unexpected_selection/],[{stuck:true},/effect_unconfirmed/]]){
  const f=fixture(opts);await assert.rejects(run(f),pattern);assert.ok(f.clicks.length<=1);
 }
});

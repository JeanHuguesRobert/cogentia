import test from 'node:test';
import assert from 'node:assert/strict';
import {createSleepCycleMeter,sleepServiceCpuReader} from './resource-meter.mjs';
test('CPU accounting separates process, service descendants and wall intervals',()=>{
 let wall=0,user=0,system=0,service=1000;
 const m=createSleepCycleMeter({now:()=>wall,cpu:()=>({user,system}),serviceCpu:()=>service});
 wall=100;user=20000;system=10000;service+=75000;
 assert.deepEqual(m.interval(),{wall_ms:100,node_user_cpu_ms:20,node_system_cpu_ms:10,node_cpu_ms:30,service_cpu_ms:75,service_mean_one_core_pct:75,service_scope:'sleep_cycle_service_cgroup'});
 wall=150;user+=10000;service+=100000;
 assert.equal(m.interval().service_mean_one_core_pct,200);
 assert.equal(m.total().service_cpu_ms,175);
 service=null;assert.equal(m.total().service_cpu_ms,null);
});
test('service reader never attributes unrelated cgroup usage',()=>{
 const r=sleepServiceCpuReader(p=>p==='/proc/self/cgroup'?'0::/system.slice/cogentia-sleep-cycle.service\n':'usage_usec 12345\nuser_usec 10\n');
 assert.equal(r(),12345);
 assert.equal(sleepServiceCpuReader(()=> '0::/user.slice/session.scope\n')(),null);
 assert.equal(sleepServiceCpuReader(()=>{throw Error('missing')})(),null);
});

// Measure the runner and, when it owns the named systemd service cgroup,
// its child processes. Never attribute a shared shell/host cgroup to this run.
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const ms=n=>Math.round(n)/1000;
const rounded=n=>Math.round(n*1000)/1000;
export function sleepServiceCpuReader(read=p=>readFileSync(p,'utf8')){
 try{
  const path=read('/proc/self/cgroup').split('\n').find(x=>x.startsWith('0::'))?.slice(3);
  if(!path||!/^\/[A-Za-z0-9_.@/-]+\/cogentia-sleep-cycle\.service$/.test(path)||
     path.split('/').includes('..'))return ()=>null;
  return ()=>{
   try{
    const match=read('/sys/fs/cgroup'+path+'/cpu.stat').match(/^usage_usec (\d+)$/m);
    const n=match?Number(match[1]):NaN;
    return Number.isSafeInteger(n)&&n>=0?n:null;
   }catch{return null;}
  };
 }catch{return ()=>null;}
}
export function createSleepCycleMeter({now=()=>performance.now(),cpu=()=>process.cpuUsage(),serviceCpu=sleepServiceCpuReader()}={}){
 const sample=()=>({wall:now(),cpu:cpu(),service:serviceCpu()});
 const start=sample();let previous=start;
 const delta=(a,b)=>{
  const wall=Math.max(0,b.wall-a.wall),user=b.cpu.user-a.cpu.user,system=b.cpu.system-a.cpu.system;
  const service=a.service!==null&&b.service!==null&&b.service>=a.service?b.service-a.service:null;
  return {wall_ms:rounded(wall),node_user_cpu_ms:ms(user),node_system_cpu_ms:ms(system),node_cpu_ms:ms(user+system),
   service_cpu_ms:service===null?null:ms(service),
   service_mean_one_core_pct:service===null||wall<=0?null:rounded(service/(wall*1000)*100),
   service_scope:service===null?'unavailable':'sleep_cycle_service_cgroup'};
 };
 return {interval(){const end=sample(),d=delta(previous,end);previous=end;return d;},total(){return delta(start,sample());}};
}

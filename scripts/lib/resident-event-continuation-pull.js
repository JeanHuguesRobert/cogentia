// Composition adapter for the existing resident ONA cycle. An event is a
// readiness condition, not authorization. No alternative queue or timer.
import {pullReadyContinuations} from './continuation-pull.js';
import {projectEventWait} from './continuation-event-wait.js';
import {createResidentInoxContinuationPull,isInoxGraphRoot} from './resident-inox-continuation-pull.mjs';
export function createResidentEventContinuationPull({store,repository,node,worker}={}){
  if(typeof store?.transaction!=='function'||typeof repository?.list!=='function'||
     typeof node!=='string'||!node||typeof worker?.handlers!=='function'||
     typeof worker?.admit!=='function'||typeof worker?.handlerResolver!=='function')
    throw Error('event_pull_runtime_not_configured');
  const graphPull=worker.inoxGraph?createResidentInoxContinuationPull({store,worker:worker.inoxGraph}):null;
  return async function pull({max_steps=3,now=new Date().toISOString(),dryRun=false}={}){
    if(dryRun)return {ok:true,status:'dry_run',work_executed:0};
    if(!Number.isSafeInteger(max_steps)||max_steps<1||max_steps>20)return {ok:false,status:"invalid_work_pull",work_executed:0};
    // The source-owned observer runs only inside this existing resident cycle.
    // Its result is evidence/readiness, never an admission or dispatch.
    const sourceObservation=typeof worker.observePending==='function'
      ?await worker.observePending({max_steps,now}):null;
    const snapshot=await repository.list();
    if(!Array.isArray(snapshot))throw Error('continuation_snapshot_invalid');
    // Existing specialized CPS/browser workers retain their own continuations;
    // This adapter owns registered event waits and the explicitly bound
    // pure Inox graph capability; the two paths never share a handler.
    const roots=snapshot.filter(isInoxGraphRoot);
    const graph=roots.length?(graphPull?await graphPull({roots,max_steps,now}):{ok:false,status:'inox_graph_runtime_not_configured',dispatch_attempts:0,findings:[]}):null;
    const remaining=max_steps-(graph?.dispatch_attempts??0);
    const continuations=snapshot.filter(c=>!isInoxGraphRoot(c)&&c?.status==='active'&&
      (c.id||c.continuation_id)&&projectEventWait(store,c,now).status!=='unregistered');
    const handlers=await worker.handlers();
    if(!Array.isArray(handlers))throw Error('event_pull_handler_catalog_invalid');
    // Even when all slice attempts were used, retain parent notification.
    // An empty generic candidate list cannot launch a generic handler.
    const result=await pullReadyContinuations({store,continuations:remaining?continuations:[],handlers,node,now,max_steps:Math.max(1,remaining),
      admit:worker.admit.bind(worker),handlerResolver:worker.handlerResolver.bind(worker),
      parentJoinExecutor:typeof worker.parentJoinExecutor==='function'
        ?worker.parentJoinExecutor.bind(worker):null});
    const projected=sourceObservation?{...result,source_observation:sourceObservation}:result;
    return graph?{...projected,ok:projected.ok&&graph.ok,inox_graph:graph}:projected;
  };
}

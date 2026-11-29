// Composition adapter for the existing resident ONA cycle. An event is a
// readiness condition, not authorization. No alternative queue or timer.
import {pullReadyContinuations} from './continuation-pull.js';
import {projectEventWait} from './continuation-event-wait.js';
export function createResidentEventContinuationPull({store,repository,node,worker}={}){
  if(typeof store?.transaction!=='function'||typeof repository?.list!=='function'||
     typeof node!=='string'||!node||typeof worker?.handlers!=='function'||
     typeof worker?.admit!=='function'||typeof worker?.handlerResolver!=='function')
    throw Error('event_pull_runtime_not_configured');
  return async function pull({max_steps=3,now=new Date().toISOString(),dryRun=false}={}){
    if(dryRun)return {ok:true,status:'dry_run',work_executed:0};
    const snapshot=await repository.list();
    if(!Array.isArray(snapshot))throw Error('continuation_snapshot_invalid');
    // Existing specialized CPS/browser workers retain their own continuations;
    // this adapter owns only explicitly registered event waits.
    const continuations=snapshot.filter(c=>c?.status==='active'&&
      (c.id||c.continuation_id)&&projectEventWait(store,c,now).status!=='unregistered');
    const handlers=await worker.handlers();
    if(!Array.isArray(handlers))throw Error('event_pull_handler_catalog_invalid');
    return pullReadyContinuations({store,continuations,handlers,node,now,max_steps,
      admit:worker.admit.bind(worker),handlerResolver:worker.handlerResolver.bind(worker),
      parentJoinExecutor:typeof worker.parentJoinExecutor==='function'
        ?worker.parentJoinExecutor.bind(worker):null});
  };
}

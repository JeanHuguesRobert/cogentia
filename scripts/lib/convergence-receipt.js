import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';

// Owner-local operational evidence; no document bodies, credentials or index snippets.
export function beginConvergenceReceipt(dataRoot,{scope,view,maxIterations}){
  const dir=path.join(dataRoot,'.cogentia','convergence');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const started=new Date().toISOString();
  const id=started.replace(/[:.]/g,'-')+'-'+randomUUID();
  const file=path.join(dir,id+'.json');
  const state={schema:'cogentia.convergence-receipt/v1',id,node:os.hostname(),started_at:started,
    scope,view,max_iterations:maxIterations,status:'running',applied:[]};
  function save(){
    const tmp=file+'.tmp';
    try{fs.writeFileSync(tmp,JSON.stringify(state,null,2)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(tmp,file);}
    finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  }
  save();
  return {file,
    applied(write,iteration){state.applied.push({repo:write.repo,path:write.path,type:write.type,iteration});save();},
    finish(summary){Object.assign(state,{status:summary.ok?'completed':'index_failed',finished_at:new Date().toISOString(),
      iterations:summary.iterations,fixed_point_reached:summary.fixed_point_reached,termination_reason:summary.termination_reason,
      blocked_count:summary.blocked_count,index:{ok:summary.index.ok,documents:summary.index.documents,chunks:summary.index.chunks,edges:summary.index.edges}});save();},
    fail(){state.status='failed';state.finished_at=new Date().toISOString();save();}
  };
}

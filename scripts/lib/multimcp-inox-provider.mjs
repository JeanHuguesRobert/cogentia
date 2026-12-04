/** Bounded graph computation adapter over the existing commissioned Unix route.
 * It describes tools and prepares exact acts, never executes or grants them. */
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {planGraph,putArtifact} from '../../../Inox/experiments/javascript-inox/graph-cache.js';
const worker=fileURLToPath(new URL('../../../Inox/experiments/javascript-inox/graph-handler-worker.mjs',import.meta.url));
const policy=Object.freeze({maxSteps:100,maxSlice:100});
const object=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const hash=s=>createHash('sha256').update(s).digest('hex');
const bounded=x=>{if(Buffer.byteLength(JSON.stringify(x))>24000)throw Error('inox_request_too_large');};
const check=(condition,error)=>{if(!condition)throw Error(error);};
const quote=s=>"'"+s.replaceAll("'","'\"'\"'")+"'";
const snapshotSchema={type:'object',required:['manifest','digest','state','stateDigest'],additionalProperties:false,properties:Object.fromEntries(['manifest','digest','state','stateDigest'].map(k=>[k,{type:'string'}]))};
const artifactsSchema={type:'array',maxItems:256,items:{type:'array',minItems:2,maxItems:2,items:{type:'string'}}};
const initialSchema={type:'object',additionalProperties:false,required:['snapshot','artifacts'],properties:{snapshot:snapshotSchema,artifacts:artifactsSchema}};
export const INOX_PROGRAM_TOOLS=Object.freeze([
 {name:'compute',description:'Prepare and execute one bounded experimental Inox graph slice through existing commissioned Unix compute.',inputSchema:initialSchema,annotations:{readOnlyHint:false,openWorldHint:false}},
 {name:'resume_integer',description:'Resume a waiting experimental Inox graph from its first receipt with a bounded integer event. Requires commissioned Unix compute.',inputSchema:{type:'object',additionalProperties:false,required:['initial','previous','answer'],properties:{initial:initialSchema,previous:{type:'string',maxLength:24000},answer:{type:'string',pattern:'^(0|[1-9][0-9]{0,2})$'}}},annotations:{readOnlyHint:false,openWorldHint:false}},
]);
function cacheFor(artifacts){
 check(Array.isArray(artifacts)&&artifacts.length<=256,'invalid_inox_artifacts');const cache=new Map();
 for(const a of artifacts){check(Array.isArray(a)&&a.length===2&&!cache.has(a[0]),'invalid_inox_artifact');putArtifact(cache,...a);}return cache;
}
function stateFor(snapshot){
 check(object(snapshot,['manifest','digest','state','stateDigest'])&&Object.values(snapshot).every(v=>typeof v==='string'),'invalid_inox_snapshot');
 check(hash(snapshot.state)===snapshot.stateDigest,'invalid_inox_state_digest');
 const s=JSON.parse(snapshot.state);check(s.graphDigest===snapshot.digest&&s.profile==='javascript-inox.experimental.v0'&&Number.isSafeInteger(s.steps)&&s.steps>=0&&Number.isSafeInteger(s.maxSteps)&&s.maxSteps>=s.steps&&s.maxSteps<=policy.maxSteps,'invalid_inox_state');
 return s;
}
function initialRequest(input){
 check(object(input,['snapshot','artifacts']),'invalid_inox_initial');const s=stateFor(input.snapshot);
 check(s.format==='inox.experimental.continuation.v0'&&!Object.hasOwn(s,'wait'),'initial_graph_must_be_runnable');
 const cache=cacheFor(input.artifacts),needed=planGraph(input.snapshot.manifest,input.snapshot.digest,new Map());
 check(needed.length===cache.size&&needed.every(d=>cache.has(d)),'invalid_inox_initial_artifacts');return input;
}
export function prepareInoxProgramAct(name,args){
 bounded(args);let request;
 if(name==='compute')request=initialRequest(args);
 else if(name==='resume_integer'){
  check(object(args,['initial','previous','answer'])&&typeof args.previous==='string'&&typeof args.answer==='string'&&/^(?:0|[1-9][0-9]{0,2})$/.test(args.answer),'invalid_inox_integer_return');
  const initial=initialRequest(args.initial),first=JSON.parse(args.previous);
  check(first?.status==='waiting'&&first.inputDigest===initial.snapshot.stateDigest,'invalid_inox_previous_receipt');
  const s=stateFor(first.output);check(s.format==='inox.experimental.continuation.v1'&&object(s.wait,['id'])&&typeof s.wait.id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,255}$/.test(s.wait.id)&&object(first.wait,['id'])&&first.wait.id===s.wait.id,'invalid_inox_wait');
  const cache=cacheFor(initial.artifacts);for(const [d,b] of cacheFor(first.artifacts))putArtifact(cache,d,b);
  const needed=planGraph(first.output.manifest,first.output.digest,new Map());check(needed.every(d=>cache.has(d)),'missing_inox_code');
  request={snapshot:first.output,artifacts:needed.map(d=>[d,cache.get(d)]),event:{id:s.wait.id,inputDigest:first.output.stateDigest,failed:false,kind:'literal',value:Number(args.answer)}};
 }else throw Error('unknown_inox_compute');
 const command=`printf '%s' ${quote(JSON.stringify({request,policy}))} | ${quote(process.execPath)} ${quote(worker)}`;
 check(command.length<=32768,'inox_command_too_large');
 return {target:'node:fracta2',provider:'unix-process',execution_mode:'normal',timeout_ms:10000,command};
}
export function createInoxProgramProvider(){return {async handleJsonRpc(req){
 if(req.method==='tools/list')return {result:{tools:INOX_PROGRAM_TOOLS}};
 throw Error('inox_requires_commissioned_dispatch');
}};}

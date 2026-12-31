/** Shared host-local client for the resident work graph. No graph store. */
import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {normalizeWorkDeclaration} from './work-graph.js';

// Reuse the existing host-local JHN service binding; no new credential.
export function workGraphJhnBinding(){
  if(process.env.COGENTIA_MCP_JHN_MUTATE!==undefined||process.env.COGENTIA_MCP_JHN_TOKEN!==undefined)
    return {COGENTIA_MCP_JHN_MUTATE:process.env.COGENTIA_MCP_JHN_MUTATE,COGENTIA_MCP_JHN_TOKEN:process.env.COGENTIA_MCP_JHN_TOKEN};
  try{
    const file="/srv/cogentia/secrets/jhn-mcp.env",st=fs.lstatSync(file);
    if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)return {};
    const existing=parseEnv(fs.readFileSync(file,"utf8"));
    return {COGENTIA_MCP_JHN_MUTATE:existing.COGENTIA_MCP_JHN_MUTATE,COGENTIA_MCP_JHN_TOKEN:existing.COGENTIA_MCP_JHN_TOKEN};
  }catch{return {};}
}
export function workGraphClientHeaders(url){
  if(process.env.COGENTIA_ADMIN_TOKEN)return {Authorization:"Bearer "+process.env.COGENTIA_ADMIN_TOKEN};
  if(!["127.0.0.1","localhost","[::1]"].includes(url.hostname))return {};
  const b=workGraphJhnBinding();
  return /^(1|true|yes)$/i.test(b.COGENTIA_MCP_JHN_MUTATE||"")&&b.COGENTIA_MCP_JHN_TOKEN
    ?{Authorization:"Bearer "+b.COGENTIA_MCP_JHN_TOKEN,"X-Cogentia-Actor":"agent:jhn","X-Cogentia-Entry":"public"}:{};
}

// The authenticated Navigator is a local surface, never a credential proxy
// to an address chosen by the browser. All writes still use the daemon.
export function createWorkGraphClient({fetchImpl=fetch,headersFor=workGraphClientHeaders}={}){
 const base='http://127.0.0.1:8790';
 async function request(path,method,body){
  const url=new URL(path,base);
  const headers=headersFor(url);
  if(!headers.Authorization)throw Error('work_graph_admission_unavailable');
  const response=await fetchImpl(url,{method,headers:{...headers,...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(method==='POST'?120000:60000)});
  const result=await response.json();
  if(!response.ok||result.ok!==true)throw Error(result.error||'work_graph_unavailable');
  return result;
 }
 return {
  read:()=>request('/api/work/graph?scope=private&detail=full&view=full','GET'),
  write:raw=>request('/api/ops/work/graph?view=full','POST',normalizeWorkDeclaration(raw))
 };
}

/** Pure location helpers; neither open nor initialize a continuation store. */
import {homedir} from 'node:os';
import {dirname,resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function continuationDatabasePath(registryRoot){
  if(typeof registryRoot!=='string'||!registryRoot.trim())throw Error('registry_root_required');
  if(process.env.COGENTIA_CONTINUATIONS_DB){
    if(!resolve(process.env.COGENTIA_CONTINUATIONS_DB))throw Error('invalid_continuations_db');
    return resolve(process.env.COGENTIA_CONTINUATIONS_DB);
  }
  const root=resolve(registryRoot);
  return join(homedir(),'.local','state','cogentia','continuations',
    sha(root.toLowerCase()).slice(0,20)+'.sqlite');
}
// Same registry locality used by the existing production frontier; a host
// may supply its configured registry root. No client path in HTTP or MCP.
export function judgmentRegistryRoot(env=process.env){
 return env.COGENTIA_WORK_FRONTIER_REGISTRY_ROOT||
   (env.COGENTIA_REGISTRY?dirname(env.COGENTIA_REGISTRY):'/srv/cogentia/repos/JeanHuguesRobert');
}
export function judgmentStorePath(env=process.env){
 return env.COGENTIA_CONTINUATIONS_DB||continuationDatabasePath(judgmentRegistryRoot(env));
}

import {resolveDerivedReview} from '../lib/corpus-sleep-cycle/derived-review-resolution.mjs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const args=process.argv.slice(2),keys={'--signal':'signalId','--expected-ubikia-revision':'expectedSourceRevision','--outcome':'outcome','--reason':'reason','--reviewer':'reviewer'};
const options={root:resolve(fileURLToPath(new URL('../..',import.meta.url))),registryPath:process.env.COGENTIA_REGISTRY,queueRoot:process.env.COGENTIA_SLEEP_STATE_ROOT};
for(let i=0;i<args.length;i+=2){
 const key=keys[args[i]];
 if(!key||!args[i+1]||args[i+1].startsWith('--')||Object.hasOwn(options,key)){console.error('Invalid resolution arguments');process.exit(1);}
 options[key]=args[i+1];
}
const result=resolveDerivedReview(options);
console.log(JSON.stringify(result,null,2));
process.exitCode=result.status==='completed'?0:1;

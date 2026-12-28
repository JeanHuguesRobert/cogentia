// Selected explicitly by the existing Magistral launcher after ratification.
// Exactly one reference pilot/router. No new service, no generic broker.
import {boot} from '../../../inseme/packages/magistral/pilots/reference-js/src/main.js';
import {createConfiguredGuideResident} from '../lib/guide-synthesis-runtime.mjs';
import {observeMcpSources} from '../lib/mcp-source-observation.js';
try{
 const observed=observeMcpSources(undefined,undefined,{publishedOnly:true});
 // Publish only the source inputs of this composition, observed at startup.
 const sourceAtStartup={cogentia:observed.cogentia,inseme:observed.inseme,operium:observed.operium};
 if(Object.values(sourceAtStartup).some(v=>!v?.revision))throw Error('guide_resident_source_unqualified');
 const runtime=createConfiguredGuideResident();
 addEventListener('unload',()=>runtime.close());
 await boot({resolveNativeOperation:runtime.resolveNativeOperation,sourceAtStartup});
}catch{
 console.error('Magistral Guide native composition unavailable');
 Deno.exit(1);
}

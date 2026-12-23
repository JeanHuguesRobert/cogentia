/** Shared addressed-Judgment answer, on the existing local CPS result slot.
 * No inferred authority, new queue, provider invocation or arbitrary command.
 * The adapter supplies the verified identity, never the client payload. */
import {registerModule,invokeCapability} from './v3-modules.js';
export {judgmentOptions,judgmentResponseInput} from './judgment-addressing.js';

registerModule({id:'judgment.respond',kind:'capability_provider',provides:{capabilities:['judgment.respond']},
 governance:{requires:[{locker:'private',mode:'write'}]},
 load:async()=> (await import('./judgment-response-implementation.js')).answer});
export function respondJudgment(input,auth){return invokeCapability('judgment.respond',input,{auth,moduleId:'judgment.respond'})}

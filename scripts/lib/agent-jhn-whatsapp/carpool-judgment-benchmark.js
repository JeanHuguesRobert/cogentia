/** Public synthetic benchmark #373: no private data, no provider credentials.
 * A trusted, independently admitted caller supplies a Judgment port for each
 * attempt. A refusal stops the batch; no retry or fallback is performed.
 */
import {createCarpoolJudgmentRequest,validateCarpoolJudgment} from './carpool-judgment.js';
import {extractCarpool} from './carpool-shadow.js';
const civilDate='2026-12-12';
const places=['Corte','Bastia','Ajaccio','Calvi','Île-Rousse'];
const context={civilDate,places};
const complete=(kind,from,to,start,end,seats,date='2026-12-13')=>({kind,from,to,date,start,end,seats});
export const CASES=Object.freeze([
 {id:'formal',text:'Je propose Corte → Bastia demain à 8h, 2 places.',expected:complete('offer','corte','bastia',480,480,2)},
 {id:'colloquial',text:"Demain je monte sur Bastia, départ de Corte à 8h, deux sièges libres.",expected:complete('offer','corte','bastia',480,480,2)},
 {id:'abbreviation',text:"Cherche une place Corte -> Bastia demain 8h30.",expected:complete('request','corte','bastia',510,510,1)},
 {id:'flexible',text:"Je cherche de Corte à Bastia demain entre 7h30 et 8h30.",expected:complete('request','corte','bastia',450,510,1)},
 {id:'missing-origin',text:"Je monte à Bastia demain à 8h, deux places libres.",expected:{kind:'review'}},
 {id:'vague',text:"Je propose Corte vers Calvi demain matin, deux places.",expected:{kind:'review'}},
 {id:'cancel',text:"Finalement je ne pars plus, désolé.",expected:{kind:'change'}},
 {id:'offtopic',text:"Merci pour le café, bonne soirée à tous.",expected:{kind:'irrelevant'}},
].map(c=>Object.freeze({...c,expected:Object.freeze(c.expected)})));
function correct(candidate,expected){return Object.entries(expected).every(([key,value])=>candidate[key]===value);}
export function baselineCarpoolBenchmark(){
 return CASES.map(c=>{const r=extractCarpool(c.text,civilDate+'T10:00:00Z',places);return {id:c.id,kind:r.kind,correct:correct(r,c.expected)};});
}
export async function runCarpoolJudgmentBenchmark({invoke,now=()=>performance.now()}={}){
 if(typeof invoke!=='function')throw TypeError('admitted_judgment_port_required');
 const rows=[];
 for(const c of CASES){
  const request=createCarpoolJudgmentRequest({...context,text:c.text});
  const started=now();
  const result=await invoke({caseId:c.id,request});
  if(result?.ok!==true){
    rows.push({id:c.id,outcome:result?.outcome??'unavailable',latency_ms:now()-started});
    break;
  }
  const candidate=validateCarpoolJudgment(result,context);
  // A malformed or unaccounted response is not a successful inference.
  if(!candidate.receipt_ref){rows.push({id:c.id,outcome:'unverified_result',latency_ms:now()-started});break;}
  rows.push({id:c.id,outcome:'candidate',correct:correct(candidate,c.expected),kind:candidate.kind,
    latency_ms:now()-started,neurons:result.usage.neurons,receipt_ref:candidate.receipt_ref});
 }
 return {cases:CASES.length,baseline:baselineCarpoolBenchmark(),rows,completed:rows.filter(r=>r.outcome==='candidate').length,
   correct:rows.filter(r=>r.correct===true).length,observed_neurons:rows.reduce((s,r)=>s+(r.neurons??0),0)};
}

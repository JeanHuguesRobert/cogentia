/** Addressed questions on existing CPS continuations, not a second queue.
 * Addressing is a relation, not authority to answer, execute or settle. */
const ref=x=>typeof x==='string'&&x.length<=200&&/^(?:principal|agent|logical-agent):[A-Za-z0-9][A-Za-z0-9_.:/-]*$/.test(x);
export const ADDRESSED_JUDGMENT_KINDS=Object.freeze(['judgment','clarification','judgment_boundary','index.document_role_judgment']);
export function judgmentAddress(request){
 if(!Object.hasOwn(request,'addressed_to')&&!Object.hasOwn(request,'requested_by_ref'))return null;
 const {principal_ref,requested_by_ref,addressed_to,visibility,kind='judgment',question}=request;
 if(!ADDRESSED_JUDGMENT_KINDS.includes(kind)||!ref(principal_ref)||!principal_ref.startsWith('principal:')||
    !ref(requested_by_ref)||!ref(addressed_to)||requested_by_ref===addressed_to||
    [requested_by_ref,addressed_to].some(x=>x.startsWith('principal:')&&x!==principal_ref)||
    !['restricted','public'].includes(visibility)||
    typeof question!=='string'||!question.trim()||Buffer.byteLength(question,'utf8')>800)
   throw Object.assign(Error('invalid_judgment_address'),{error_class:'invalid_input'});
 return {principal_ref,requested_by_ref,addressed_to,visibility};
}

const id=x=>typeof x==='string'&&/^ctn_[A-Za-z0-9_-]{4,150}$/.test(x);
export function judgmentOptions(c){
 const xs=c?.expected_response?.allowed_decisions;
 return Array.isArray(xs)&&xs.length>0&&xs.length<=12&&xs.every(x=>typeof x==='string'&&x.trim()&&Buffer.byteLength(x)<=120)&&new Set(xs).size===xs.length
   ?xs: null;
}
export function judgmentResponseInput(x){
 if(!x||Object.keys(x).some(k=>!['continuation_id','revision','decision','reason'].includes(k))||
    !id(x.continuation_id)||!Number.isSafeInteger(x.revision)||x.revision<0||
    typeof x.decision!=='string'||!x.decision.trim()||Buffer.byteLength(x.decision)>400||
    typeof x.reason!=='string'||!x.reason.trim()||Buffer.byteLength(x.reason)>800)
   return null;
 return {continuation_id:x.continuation_id,revision:x.revision,decision:x.decision.trim(),reason:x.reason.trim()};
}

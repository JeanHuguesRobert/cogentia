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

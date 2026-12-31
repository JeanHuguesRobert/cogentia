/** Public visibility of a representation, not an authority grant. */
export const publicVisibility=value=>value==='public'||value==='yes'?'yes': ['private','restricted','no'].includes(value)?'no':'unknown';
export function combinePublicVisibility(...values){
 return values.some(v=>v==='no')?'no':values.length&&values.every(v=>v==='yes')?'yes':'unknown';
}

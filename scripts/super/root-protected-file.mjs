import fs from 'node:fs';

export function isProtectedFile(pathname,{mode='public'}={}) {
  try {
    const st=fs.lstatSync(pathname);
    if(st.isSymbolicLink()||!st.isFile()||st.uid!==0)return false;
    if((st.mode&0o022)!==0)return false;
    if(mode==='private'&&(st.mode&0o077)!==0)return false;
    return true;
  } catch {
    return false;
  }
}

/** Local host composition, not an MCP tool. The operator must explicitly
 * provision and protect this John-only key. Unix ownership is not isolation
 * from other processes of the same UID. Never read a Principal private key.
 */
import {openSync,closeSync,fstatSync,readFileSync,constants} from 'node:fs';
import {isAbsolute} from 'node:path';
import {createPrivateKey,createPublicKey,sign} from 'node:crypto';
import {createJohnChildIssuer,inspectJohnIssuerBinding} from './john-child-mandate.js';

export function createLocalJohnChildIssuer({keyFile,...options}={}){
 if(typeof keyFile!=='string'||!isAbsolute(keyFile))throw Error('john_signer_not_configured');
 const binding=structuredClone(options.binding),bindingProof=structuredClone(options.bindingProof);
 // No key access until the actual canonical binding and Principal proof pass.
 const now=options.now??(()=>new Date());
 const inspected=inspectJohnIssuerBinding({...options,binding,bindingProof,now:now()});
 if(!inspected.ok)throw Error(inspected.error);
 const signChild=async bytes=>{
  let fd,raw;
  try{
   fd=openSync(keyFile,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   const st=fstatSync(fd);
   if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>8192)throw Error('john_signer_file_invalid');
   raw=readFileSync(fd);
   const key=createPrivateKey(raw);
   if(key.asymmetricKeyType!=='ed25519'||createPublicKey(key).export({type:'spki',format:'pem'})!==binding.public_key_pem)
     throw Error('john_signer_key_mismatch');
   return sign(null,bytes,key);
  }finally{if(raw)raw.fill(0);if(fd!==undefined)closeSync(fd)}
 };
 return createJohnChildIssuer({...options,binding,bindingProof,now,signChild});
}

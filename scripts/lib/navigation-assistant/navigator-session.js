/** Owner-local session configuration, independent of the supervised process. */
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
export const DEFAULT_SESSION_ROOT='/srv/cogentia/state';
const name='navigator-session.json';
function check(s,dir){if((dir?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('navigator_session_not_private');}
function filename(root){if(!path.isAbsolute(root))throw Error('absolute_session_root_required');check(fs.lstatSync(root),true);return path.join(root,name);}
function validate(c){if(c?.schema!=='cogentia.navigator-session/v1'||!Number.isInteger(c.port)||c.port<1024||c.port>65535||!(/^[a-f0-9]{64}$/).test(c.token))throw Error('invalid_navigator_session');return c;}
export function readNavigatorSession(root=DEFAULT_SESSION_ROOT){
 const fd=fs.openSync(filename(root),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);check(s,false);if(s.size>1024)throw Error('invalid_navigator_session');return validate(JSON.parse(fs.readFileSync(fd,'utf8')));}finally{fs.closeSync(fd);}
}
export function initNavigatorSession(port,root=DEFAULT_SESSION_ROOT){
 const config=validate({schema:'cogentia.navigator-session/v1',port,token:randomBytes(32).toString('hex')});
 const file=filename(root);
 let fd;try{fd=fs.openSync(file,'wx',0o600);}catch(e){if(e.code!=='EEXIST')throw e;const existing=readNavigatorSession(root);if(existing.port!==port)throw Error('navigator_port_conflict');return existing;}
 try{fs.writeFileSync(fd,JSON.stringify(config)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const dir=fs.openSync(root,'r');try{fs.fsyncSync(dir);}finally{fs.closeSync(dir);}return config;
}

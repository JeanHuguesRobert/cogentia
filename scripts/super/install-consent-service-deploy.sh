#!/bin/bash
# Owner-only installation from verified root-private staging. Forward only.
set -euo pipefail
umask 077
trap 'echo "INSTALLATION_FAILED line=$LINENO; inspect actual state and repair forward" >&2' ERR
export PATH=/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
[[ $(id -u) == 0 && $# == 2 && $1 == --enable-local-ubuntu-role && $2 =~ ^[a-f0-9]{64}$ ]]
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
for d in "$src" "$(dirname "$src")"; do [[ $(stat -c '%u:%a' "$d") == 0:700 ]]; done
for f in service-deploy.mjs install-consent-service-deploy.sh; do [[ -f "$src/$f" && ! -L "$src/$f" && $(stat -c %u "$src/$f") == 0 ]]; done
state=/var/lib/cogentia-super
module=/usr/local/libexec/cogentia-super/service-deploy.mjs
policy=$state/service-deploy-consent-policy.json
unit=cogentia-jhn-consent.service
[[ $(hostname -s) == fracta2 && $(stat -c '%u:%a' "$state") == 0:700 ]]
current=$(sha256sum "$module" | cut -d' ' -f1)
expected=$(sha256sum "$src/service-deploy.mjs" | cut -d' ' -f1)
[[ "$current" == "$2" || "$current" == "$expected" ]]
[[ ! -L "$policy" && ! -e "$state/service-deploy-receipts/active.lock" ]]
[[ $(systemctl show "$unit" -p User --value) == ubuntu ]]
systemctl is-active --quiet "$unit"
/usr/local/bin/node --check "$src/service-deploy.mjs"
gid=$(getent group ubuntu | cut -d: -f3)
[[ "$gid" =~ ^[0-9]+$ && "$gid" != 0 ]]
before=$(sha256sum "$state/service-deploy-policy.json" "$state/service-deploy-ona-policy.json")
if [[ -e "$policy" ]]; then
 [[ "$current" == "$expected" && $(stat -c '%u:%a' "$policy") == 0:600 ]]
 /usr/local/bin/node --input-type=module - "$policy" "$gid" "$module" <<'JS'
import fs from 'node:fs';
const [p,gid,m]=process.argv.slice(2);
const {validateOwnerPolicy}=await import(m);
if(!validateOwnerPolicy(JSON.parse(fs.readFileSync(p,'utf8')),Number(gid),'cogentia-jhn-consent.service'))throw Error('policy mismatch');
JS
 echo CONSENT_SERVICE_DEPLOY_ALREADY_ENABLED
 exit 0
fi
if [[ "$current" != "$expected" ]]; then
 stage=$(mktemp /usr/local/libexec/cogentia-super/.service-deploy.XXXXXX)
 install -o root -g root -m 0644 "$src/service-deploy.mjs" "$stage"
 mv -T "$stage" "$module"
 systemctl restart cogentia-super.service
fi
if ! systemctl is-active --quiet cogentia-super.service; then
 systemctl start cogentia-super.service
fi
/usr/local/bin/node --input-type=module - "$gid" <<'JS'
import net from 'node:net';
import fs from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
const probe=()=>new Promise((resolve,reject)=>{
 const st=fs.lstatSync('/run/cogentia-super/broker.sock');
 if(!st.isSocket()||st.uid!==0||st.gid!==Number(process.argv[2])||(st.mode&0o777)!==0o660)throw Error('broker socket ownership or mode mismatch');
 const c=net.createConnection('/run/cogentia-super/broker.sock');let b='';
 c.setTimeout(5000,()=>{c.destroy();reject(Error('timeout'));});
 c.on('connect',()=>c.write(JSON.stringify({op:'service.deploy',service:'cogentia-jhn-consent.service',revision:'a'.repeat(40),request_id:'consent-bootstrap-check'})+'\n'));
 c.on('data',d=>{b+=d;if(b.includes('\n')){c.destroy();try{resolve(JSON.parse(b));}catch(e){reject(e);}}});c.on('error',reject);c.on('end',()=>reject(Error('broker closed before reply')));
});
let reply;
for(let i=0;i<20;i++){try{reply=await probe();break;}catch(e){if(i===19)throw e;await delay(500);}}
if(reply?.error!=='owner_delegation_required'||reply.executed!==false)throw Error('delegation not disabled');
JS
[[ $(sha256sum "$state/service-deploy-policy.json" "$state/service-deploy-ona-policy.json") == "$before" ]]
[[ ! -e "$policy" && ! -L "$policy" ]]
( set -o noclobber; printf '{"schema":"cogentia.service-deploy.owner-policy/v1","enabled":true,"service":"cogentia-jhn-consent.service","target":"node:fracta2","authority":"node-owner-local-role","socket_gid":%s}\n' "$gid" > "$policy" )
echo CONSENT_SERVICE_DEPLOY_ENABLED_NO_CONSENT_RESTART

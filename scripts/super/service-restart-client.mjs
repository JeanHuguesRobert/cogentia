#!/usr/bin/env node
import {sendIssuerRequest} from './principal-issuer-client.mjs';
import {randomUUID} from 'node:crypto';
import {validateRestartRequest} from './service-deploy.mjs';
const [service,request_id=randomUUID(),...extra]=process.argv.slice(2);
const request={op:'service.restart',service,request_id};
if(extra.length||!validateRestartRequest(request)){console.error('usage: node service-restart-client.mjs SERVICE [REQUEST_ID]');process.exitCode=2;}
else{console.error('RESTART_REQUEST_ID='+request_id);const result=await sendIssuerRequest(request,{timeout_ms:145000});console.log(JSON.stringify({request_id,...result},null,2));if(!result.ok)process.exitCode=1;}

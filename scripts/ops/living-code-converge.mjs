#!/usr/bin/env node
/**
 * Living Code convergence façade.
 *
 * Expresses the semantic operation "converge this fixed service to the
 * canonical Living Code consumer" without exposing shell, systemd paths,
 * sudo or root authority to the caller. The protected broker remains the
 * authority and the standard service-restart receipt remains the evidence.
 */
import {randomUUID} from 'node:crypto';
import {sendIssuerRequest} from '../super/principal-issuer-client.mjs';
import {validateRestartRequest,serviceDescriptor} from '../super/service-deploy.mjs';

const DEFAULT_SERVICE='mcp-cogentia.service';
const [service=DEFAULT_SERVICE,requestId=randomUUID(),...extra]=process.argv.slice(2);
const request={op:'service.restart',service,request_id:requestId};

if(extra.length || !validateRestartRequest(request) || !serviceDescriptor(service)) {
  console.error('usage: node living-code-converge.mjs [mcp-cogentia.service] [REQUEST_ID]');
  process.exitCode=2;
} else {
  const result=await sendIssuerRequest(request,{timeout_ms:145000});
  process.stdout.write(JSON.stringify({
    intent:'living_code.converge',
    service,
    request_id:requestId,
    ...result,
  },null,2)+'\n');
  if(!result.ok)process.exitCode=1;
}

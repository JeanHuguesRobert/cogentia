// Application-owned preflight, invoked by the ordinary Operium release worker.
// No live service, credentials, mandate or production SQLite writes.
import {execFileSync} from 'node:child_process';
import {hasOAuthResultAuthorityGuard} from '../lib/cogentia-mcp-oauth-result-host.js';
import '../lib/host-capability-router.js';
import '../lib/cogentia-mcp-standing-mission-runtime.js';
import '../lib/cogentia-mcp-judgment-result-runtime.js';
if(!hasOAuthResultAuthorityGuard())throw Error('native_oauth_guard_missing');
execFileSync(process.execPath,['--check','scripts/cogentia-mcp-http.js'],{stdio:'inherit'});
execFileSync(process.execPath,['--test',
 'scripts/lib/john-child-mandate.test.js','scripts/lib/mcp-oauth-context.test.js',
 'scripts/lib/john-subwork-commissioning.test.js','scripts/lib/cogentia-mcp-judgment-result-runtime.test.js',
 'scripts/lib/cogentia-mcp-judgment-result-host.test.js',
 'scripts/lib/jhn-canonical-consent-workflow.test.js','scripts/lib/jhn-consent-http-handler.test.js'],{stdio:'inherit',timeout:90000});
console.log('MCP release preflight PASS');

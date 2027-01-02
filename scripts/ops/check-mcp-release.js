// Application-owned startup check and continuous qualification.
// No live service, credentials, mandate or production SQLite writes.
import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const args=process.argv.slice(2);
if(args.length>1||(args.length===1&&!['--startup-only','--qualification-only'].includes(args[0])))
  throw Error('usage: check-mcp-release.js [--startup-only|--qualification-only]');
const mode=args[0]??'full';
// Keep the default complete contract for existing callers and legacy releases.
if(mode!=='--qualification-only'){
// Git archives omit the generated cop-core dist. Build it only in a newly
// archived candidate, with the compiler pinned by the release runtime lock.
// Never write into a previous release reused via a sibling symlink.
const inseme=fileURLToPath(new URL('../../../inseme',import.meta.url));
const core=path.join(inseme,'packages/cop-core');
if(existsSync(path.join(inseme,'REVISION'))&&!existsSync(path.join(core,'dist/index.js'))){
  if(lstatSync(inseme).isSymbolicLink()||lstatSync(core).isSymbolicLink())
    throw Error('reused_inseme_build_missing');
  const runtime=path.join(inseme,'.runtime-deps/node_modules/typescript');
  const expected=JSON.parse(readFileSync(new URL('../../deploy/mcp-inseme-runtime/package.json',import.meta.url),'utf8')).dependencies.typescript;
  if(JSON.parse(readFileSync(path.join(runtime,'package.json'),'utf8')).version!==expected)
    throw Error('inseme_compiler_version_mismatch');
  execFileSync(process.execPath,[path.join(runtime,'bin/tsc'),'-p',path.join(core,'tsconfig.build.json')],{cwd:core,stdio:'inherit',timeout:60000});
}
if(!existsSync(path.join(core,'dist/index.js')))throw Error('inseme_cop_core_build_missing');
// Dynamic imports are intentional: static ESM dependencies are linked
// before any top-level code runs, including the compiler above.
const {hasOAuthResultAuthorityGuard}=await import('../lib/cogentia-mcp-oauth-result-host.js');
await import('../lib/host-capability-router.js');
await import('../lib/cogentia-mcp-standing-mission-runtime.js');
await import('../lib/cogentia-mcp-judgment-result-runtime.js');
if(!hasOAuthResultAuthorityGuard())throw Error('native_oauth_guard_missing');

// #330: check the actual installed Events SDK in both an archived candidate
// and the canonical checkout (Living Code). Dependency preparation belongs
// to the worker/package manager, not to this import check. A missing
// installation is an actionable failure, not a reason to skip verification.
const eventsRoot=fileURLToPath(new URL('../../deploy/mcp-events-runtime',import.meta.url));
if(lstatSync(eventsRoot).isSymbolicLink())throw Error('events_runtime_root_symlink');
if(!existsSync(path.join(eventsRoot,'node_modules')))throw Error('events_runtime_not_prepared');
const {loadMcpEventsSdk}=await import('../lib/mcp-events-runtime.mjs');
loadMcpEventsSdk(eventsRoot);
console.log('MCP Events production imports PASS (not enabled)');

// A healthy MCP listener alone does not qualify the sibling consent service.
await import('./jhn-consent-local-server.js');

execFileSync(process.execPath,['--check','scripts/cogentia-mcp-http.js'],{stdio:'inherit'});
console.log('MCP startup checks PASS');
}
if(mode!=='--startup-only'){
execFileSync(process.execPath,['--test',
 'scripts/lib/v3-modules.test.js','scripts/lib/work-observation.test.js','scripts/lib/judgment-loading.test.js','scripts/lib/cps-context-loading.test.js','scripts/lib/host-router-loading.test.js',
 'scripts/lib/corpus-browser-host.test.mjs','scripts/lib/corpus-file-browser.test.js','scripts/lib/http-representation.test.mjs',
 'scripts/lib/john-public-corpus-search-mcp.test.js','scripts/lib/corpus-orient-domain-signals.test.js','test/john-required-orientation.test.js',
 'scripts/lib/john-cop-bounded-execution.test.js','scripts/lib/john-cop-navigation-contract.test.js',
 'scripts/lib/john-navigation-purpose.test.mjs','scripts/lib/browser-document-context.test.js','scripts/lib/john-bounded-once-form.test.js',
 'scripts/lib/john-child-mandate.test.js','scripts/lib/mcp-oauth-context.test.js','scripts/lib/mcp-oauth-better-auth.test.js',
 'scripts/lib/mcp-events-runtime.test.mjs',
 'scripts/lib/mcp-events-http-discovery.test.mjs',
 'scripts/lib/http-restart-recovery.test.mjs',
 'scripts/lib/continuation-restart-families.test.mjs',
 'scripts/lib/mandate-completion-projection.test.js',
 'scripts/ops/ona-chatgpt-cps-reconcile.test.js',
 'scripts/lib/mcp-source-observation.test.js',
 'scripts/lib/john-handoff-transport.test.js',
 'scripts/lib/connected-host-process-contract.test.js','scripts/lib/john-standing-mission-authority.test.js',
 'scripts/lib/commissioned-mission-evidence.test.js',
 'scripts/lib/multimcp-service-runtime.test.mjs',
 'scripts/lib/agent-mail-http.test.mjs','scripts/lib/jhn-agent-mail-consent-autocommit.test.js',
 'scripts/lib/john-subwork-commissioning.test.js','scripts/lib/principal-agent-mail-viewer.test.js',
 'scripts/tests/agent-composite-mcp.test.mjs','scripts/lib/cps-member-work-loop.test.js','scripts/lib/manual-work-mediator.test.mjs','scripts/lib/cogentia-mcp-judgment-result-runtime.test.js',
 'scripts/lib/cogentia-mcp-judgment-result-host.test.js',
 'scripts/lib/john-step-budget-extension.test.mjs','scripts/lib/john-native-resource-policy.test.mjs',
 'scripts/lib/jhn-canonical-consent-workflow.test.js','scripts/lib/jhn-consent-http-handler.test.js','test/work-notebooks.test.js','test/judgment-notebook.test.js','test/judgment-response.test.js','scripts/lib/continuation-emitter.test.mjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['--test','--test-name-pattern=commissioned Unix turn survives real process death|one semantic packet alternates real Unix|real HTTP owner commissioning then authenticated MCP agent executes|commissioned Unix work continues across authenticated Step ceiling increases|commissioned work does not continue through a changed scope|Step ceiling work preflight|expired owner commission retires|ordinary commissioned work continues after an additive|additive comparison rejects','scripts/lib/john-commission-existing-work.test.js'],{stdio:'inherit',timeout:40000});
execFileSync(process.execPath,['--test','--test-name-pattern=signed COP fixture: process death','scripts/lib/public-index-cop-resident-reentry.test.mjs'],{stdio:'inherit',timeout:60000});
console.log('MCP regression qualification PASS');
}
if(mode==='full')console.log('MCP release preflight PASS');

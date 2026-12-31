#!/usr/bin/env node
/** FBF: GitHub transport is not the suite result. Emit a typed receipt always. */
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
const commands=[
 ['node','--test','scripts/ci/check-fbf-receipt.test.js'],
 ['node','--test','scripts/lib/agent-plugin-package.test.js'],
 ['node','scripts/validate-agent-skills.js'],
 ['pnpm','test'],
 ['node','--test','scripts/lib/living-book-factory/projection-selection.test.js','scripts/lib/living-book-factory/living-tract.test.js','scripts/lib/living-book-factory/book-biography.test.js','scripts/lib/living-book-factory/biography-contributive-adapter.test.js'],
 ['pnpm','--filter','@cogentia/personal','build'],
 ['bash','scripts/check-kys-personal-preview.sh'],
 ['node','scripts/check-mcp-apps-demo.js'],
 ['node','scripts/check-mcp-registries.js'],
 ['node','scripts/check-capability-inventory.js'],
 ['node','--test','scripts/lib/mcp-apps/fractatest-ui-protocol.test.mjs'],
 ['node','--test','scripts/lib/proportionate-risk.test.js'],
 // Form editing must retain both ordinary controlled fields and rich editors.
 ['node','--test','scripts/lib/browser-contenteditable.test.js','scripts/lib/browser-form-script.test.js','scripts/lib/browser-form-fill-gateway.test.js','scripts/lib/browser-frame-fill-gateway.test.js','scripts/lib/browser-safe-form-focus.test.js','scripts/lib/browser-registered-inspect.test.js','scripts/lib/browser-rendered-composition.test.js','scripts/lib/browser-element-target.test.js','scripts/lib/browser-frame-bidi-evaluate.test.js','scripts/lib/browser-bidi-native.test.js','scripts/lib/browser-file-upload.test.js','scripts/lib/john-cop-upload-execution.test.js','scripts/lib/navigation-assistant/bidi-provider.test.js','scripts/lib/john-cop-form-execution.test.js','scripts/lib/john-read-argument-gate.test.js'],
 ['node','--test','browser-extension/owned-chatgpt-tabs.test.js','browser-extension/conversation-markdown.test.js','scripts/test-navigation-owned-close.mjs'],
 ['node','--test','scripts/lib/navigation-assistant/tab-memory.test.js','scripts/lib/navigation-assistant/cognitive-navigator.test.js','scripts/lib/navigation-assistant/conversation-concurrency.test.js','browser-stdlib/adapters/chatgpt-conversation.test.js'],
 ['node','--test','scripts/lib/chatgpt-mcp-lifecycle.test.mjs','scripts/lib/chatgpt-cps-assignment.test.js','scripts/lib/browser-chatgpt-turn.test.js','scripts/lib/chatgpt-cps-john-dispatch.test.js','scripts/lib/john-cop-chatgpt-turn-execution.test.js'],
 ['node','--test','scripts/test-chatgpt-mcp-fifo.mjs','scripts/test-primitive-continuations.mjs','scripts/test-chatgpt-openai-provider.mjs','scripts/test-chatgpt-provider-bootstrap.mjs','scripts/test-conversation-adapters.mjs','scripts/lib/navigation-assistant/tab-close.test.js'],
 ['node','scripts/check-resolver-registry.js'],
 ['node','scripts/check-continuation-acp-capability.js'],
 ['node','scripts/check-continuation-daemon-routing.js'],
 ['node','scripts/check-continuation-terminal-settlement.js'],
 ['node','scripts/check-continuation-cop-governed.js'],
 ['node','scripts/check-continuation-cop-reconcile.js'],
 ['node','--test','scripts/lib/continuation-pull.test.js','scripts/lib/cogentia-mcp-continuation-result.test.js'],
 ['node','--test','scripts/lib/jhn-continuation-mandate-plan.test.js'],
 ['node','--test','scripts/ops/jhn-continuation-consent-cli.test.js'],
 ['node','scripts/check-mcp-risk-assess.js'],
 ['node','--test','scripts/super/principal-effect-issuer.test.mjs','scripts/lib/principal-super-effect-admission.test.js'],
 ['node','--test','scripts/lib/principal-super-effect-claim.test.js','scripts/lib/john-standing-super-admission.test.js','scripts/lib/john-standing-host-policy.test.js','scripts/lib/john-standing-step-accounting.test.js','scripts/lib/john-authority-locality.test.js'],
 ['node','--test','scripts/lib/john-protected-standing-issuer.test.js','scripts/super/root-standing-authority-reader.test.mjs','scripts/ops/jhn-standing-authority-report.test.mjs','scripts/lib/fracta-execution-route.test.js'],
 ['node','--test','scripts/lib/john-child-mandate.test.js','scripts/lib/john-subwork-commissioning.test.js','scripts/lib/mcp-oauth-context.test.js','scripts/lib/cogentia-mcp-judgment-result-runtime.test.js'],
 ['node','--test','scripts/super/root-principal-effect-issue.test.mjs','scripts/super/root-maintenance-mandate.test.mjs','scripts/super/root-super-prepare.test.mjs'],
 ['node','--test','scripts/super/root-effect-reconcile.test.mjs'],
 ['node','--test','scripts/super/principal-issuer-client.test.mjs'],
 ['python3','scripts/super/principal-issuer-bundle.test.py'],
 ['node','scripts/check-continuation-frontier-f2a.js'],
 ['node','scripts/check-calculette-cold-orientation.js'],
 ['node','scripts/check-calculette-git-delta.js'],
 ['node','--test','scripts/lib/calculette-test-impact.test.js'],
 ['python3','scripts/check-calculette-janus-receipts.py'],
 ['python3','scripts/check-calculette-decision-quality.py'],
 ['python3','scripts/check-calculette-orientation-cost.py'],
];
const entries=[];
for(const [program,...args] of commands){
 const command=[program,...args].join(' ');
 const r=spawnSync(program,args,{stdio:'inherit',timeout:120000,env:process.env});
 const ok=r.status===0&&!r.error;
 entries.push({command,status:ok?'completed':'failed',exit_code:r.status,error_code:r.error?.code||null});
 console.log(`[FBF] ${ok?'PASS':'FAIL'} ${command} (${r.status??r.error?.code})`);
}
const failed=entries.filter(e=>e.status==='failed');
const receipt={schema:'cogentia.ci-suite-result.v1',status:failed.length?'failed':'completed',phase:'test-suite',errors:failed.map(({command,exit_code,error_code})=>({code:error_code||'TEST_COMMAND_FAILED',command,exit_code})),entries};
mkdirSync('ci-receipts',{recursive:true});
writeFileSync(join('ci-receipts','test-suite.json'),JSON.stringify(receipt,null,2)+'\n');
const summary=`### FBF test-suite: **${receipt.status.toUpperCase()}**\n\n${entries.map(e=>`- ${e.status==='completed'?'PASS':'FAIL'}: \`${e.command}\``).join('\n')}\n\nMachine-readable receipt: \`ci-receipts/test-suite.json\`. GitHub qualification checks this receipt after artifact upload.\n`;
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
if(failed.length) console.log(`::warning title=FBF test result FAILED::${failed.length} command(s) failed; see test-suite.json artifact and job summary`);
// Intentionally return 0: expected task failure is a durable result, not CI transport failure.

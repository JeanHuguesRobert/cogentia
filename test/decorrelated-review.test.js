import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { prepareDecorrelatedReview, runDecorrelatedReview } from '../scripts/run-decorrelated-reviews.js';

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'review-plan-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: ['ignore','pipe','pipe'] }).toString().trim();
  git('init','-q');
  git('remote','add','origin','git@github.com:example/research.git');
  writeFileSync(path.join(root,'paper.md'), 'original\n');
  writeFileSync(path.join(root,'code.js'), 'export const x = 1;\n');
  git('add','.');
  git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
  const revision = git('rev-parse','HEAD');
  return { root, repository:'https://github.com/example/research', revision,
    workRef:'https://github.com/example/research/issues/72', files:['paper.md','code.js'] };
}
test('exact revision, independent requests, no fake review or integration', async t => {
  const opts = fixture(t);
  writeFileSync(path.join(opts.root,'paper.md'), 'dirty worktree\n');
  const before = readdirSync(opts.root);
  const result = await runDecorrelatedReview(opts);
  assert.equal(result.status, 'prepared_not_dispatched');
  assert.equal(result.execution, false);
  assert.equal(result.targets.find(x=>x.path==='paper.md').sha256,
    createHash('sha256').update('original\n').digest('hex'));
  assert.deepEqual(result.reviews.map(x=>x.reviewer_candidate),['claude','mistral']);
  assert.equal(result.reviews[0].question,result.reviews[1].question);
  assert.notEqual(result.reviews[0].task_ref,result.reviews[1].task_ref);
  assert.ok(result.reviews.every(x=>x.status==='awaiting_assignment'));
  assert.deepEqual(result.integration.findings,[]);
  assert.deepEqual(readdirSync(opts.root),before);
  assert.deepEqual(prepareDecorrelatedReview({...opts,files:[...opts.files].reverse()}),result);
});
test('reject mutable revisions, duplicates, unknown paths and wrong origin', t=>{
  const opts = fixture(t);
  for (const change of [{revision:'HEAD'}, {files:['../paper.md']},
    {files:['paper.md','paper.md']},{files:['missing.md']},
    {reviewers:['claude','claude']},{repository:'https://github.com/example/other'},
    {workRef:'not-a-work'}]) {
    assert.throws(()=>prepareDecorrelatedReview({...opts,...change}));
  }
});
test('legacy invocation cannot fabricate a review from a missing provider', async ()=>{
  await assert.rejects(runDecorrelatedReview({}), /explicit_github_repository_required/);
});

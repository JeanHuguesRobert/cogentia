import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routes } from './fs.js';

test('internal fs routes confine real paths and render inert Markdown', async t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cogentia-fs-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, 'repo');
  const sibling = root + '-other';
  fs.mkdirSync(root); fs.mkdirSync(sibling);
  fs.writeFileSync(path.join(sibling, 'secret.txt'), 'fixture-not-public');
  fs.writeFileSync(path.join(root, 'readme.md'), '# Hello\n\n[ok](next.md) [bad](javascript:alert(1))');
  fs.writeFileSync(path.join(root, '<script>.md'), '# Title');
  fs.symlinkSync(sibling, path.join(root, 'escape'), 'dir');
  fs.symlinkSync(path.join(sibling, 'secret.txt'), path.join(root, 'escape.txt'));
  fs.symlinkSync(path.join(root, 'readme.md'), path.join(root, 'inside.md'));
  async function get(route, params) {
    const result = {};
    const res = { writeHead(status, headers) { Object.assign(result, {status, headers}); }, end(body) {result.body = body;} };
    await routes.find(r => r.path === '/api/fs/' + route).handler({}, res, {registryRoot:root}, new URL('http://localhost/?' + new URLSearchParams(params)));
    return result;
  }
  for (const request of [
    ['file', {path:'../repo-other/secret.txt'}],
    ['file', {path:'escape/secret.txt'}],
    ['file', {path:'escape.txt'}],
    ['list', {dir:'../repo-other'}],
    ['list', {dir:'escape'}],
    ['file', {path:path.join(sibling,'secret.txt')}],
  ]) assert.equal((await get(...request)).status,403,JSON.stringify(request));
  assert.equal((await get('list',{dir:'readme.md'})).status,404);
  assert.equal((await get('file',{path:'missing'})).status,404);
  assert.equal((await get('file',{path:'inside.md'})).status,200);
  assert.equal((await get('list',{})).status,200);
  const html = await get('file',{path:'readme.md',render:'html'});
  assert.equal(html.status,200);
  assert.match(html.body, /href="next\.md"/);
  assert.doesNotMatch(html.body, /href="javascript:/i);
  assert.match(html.headers['Content-Security-Policy'], /default-src 'none'/);
  const title = await get('file',{path:'<script>.md',render:'html'});
  assert.match(title.body, /<title>&lt;script&gt;\.md<\/title>/);
});

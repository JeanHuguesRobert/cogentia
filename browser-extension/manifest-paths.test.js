import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
test('manifest UI paths are literal packaged files, not URL routes',()=>{
 const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
 for(const value of [m.action.default_popup,m.side_panel.default_path,m.background.service_worker,...m.content_scripts.flatMap(s=>s.js||[])]){
  assert.match(value,/^[A-Za-z0-9._/-]+$/);
  assert(!path.isAbsolute(value));assert(!value.split('/').includes('..'));
  assert(fs.statSync(path.join(root,value)).isFile());
 }
 assert.notEqual(m.action.default_popup,m.side_panel.default_path);
 assert.match(fs.readFileSync(path.join(root,m.action.default_popup),'utf8'),/data-surface="popup"/);
 assert.match(fs.readFileSync(path.join(root,m.side_panel.default_path),'utf8'),/data-surface="panel"/);
});

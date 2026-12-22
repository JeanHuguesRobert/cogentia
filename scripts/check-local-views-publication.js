import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {publishLocalViews,renderPublicContinuationInventory} from './lib/local-views-publication.js';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'views-publish-test-'));
try {
 const inventory=renderPublicContinuationInventory({alive:8,hibernating:1,closed:842,title:'PRIVATE_SENTINEL'});
 assert(!inventory.includes('PRIVATE_SENTINEL'));
 assert(inventory.includes('| Total | 851 |'));
 assert.throws(()=>renderPublicContinuationInventory({alive:-1,hibernating:1,closed:1}));
 const issue='---\nvisibility: public\ngenerated_at: 2026-12-22T00:00:00Z\ntotal_issues: 0\n---\n';
 const entries={'continuations-list':inventory,'current-issues-list':issue};
 assert.equal(publishLocalViews(entries,{directory:dir,dryRun:true}).published,2);
 assert.equal(fs.readdirSync(dir).length,0);
 assert.throws(()=>publishLocalViews({...entries,continuations:'private'},{directory:dir}));
 assert.throws(()=>publishLocalViews({...entries,'current-issues-list':issue.replace('public','private')},{directory:dir}));
 assert.throws(()=>publishLocalViews({'continuations-list':issue},{directory:dir}));
 assert.equal(fs.readdirSync(dir).length,0);
 assert.equal(publishLocalViews(entries,{directory:dir}).published,2);
 assert.equal(fs.readFileSync(path.join(dir,'continuations-list.md'),'utf8'),inventory);
 fs.unlinkSync(path.join(dir,'current-issues-list.md'));
 fs.symlinkSync(path.join(dir,'continuations-list.md'),path.join(dir,'current-issues-list.md'));
 assert.throws(()=>publishLocalViews(entries,{directory:dir}));
 assert.equal(fs.readFileSync(path.join(dir,'continuations-list.md'),'utf8'),inventory);
 console.log('PASS: public inventory, explicit visibility, batch preflight, dry run, atomic replace, symlink rejection');
} finally {fs.rmSync(dir,{recursive:true,force:true});}

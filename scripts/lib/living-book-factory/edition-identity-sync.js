/** Project the authenticated registry observation; no network or registry writes. */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as yaml from 'js-yaml';
import {loadManifest, validateManifest} from './manifest.js';
import {validateEditionIdentity, loadEditionIdentity} from './projection-selection.js';

export const IDENTITY_PATH = 'projections/edition-identity.json';

// The connector transports this result directly. Do not copy identity values by hand.
export const CURRENT_EDITION_QUERY = `select e.book_id,e.edition_id,e.state,e.revision as registry_revision,
 e.packet->>'edition' as edition,e.packet->>'canonical_url' as canonical_url,c.code
 from living_book_registry.editions e join living_book_registry.codes c
 on c.object_id=e.edition_id and c.object_kind='edition'
 where e.state='preparing' order by e.book_id`;

export function syncEditionIdentity(project, rows, {check=false}={}) {
  const root=fs.realpathSync(project);
  const manifestPath=path.join(root,'living-book.yml');
  const manifestRaw=fs.readFileSync(manifestPath,'utf8');
  const {manifest}=loadManifest(manifestPath);
  if (!validateManifest(manifest).valid) throw Error('Invalid Living Book manifest');
  if (!Array.isArray(rows)) throw Error('Expected array of current registry rows');
  const matches=rows.filter(r=>r?.book_id===manifest.book.id);
  if (matches.length!==1) throw Error('Expected exactly one current registry edition for '+manifest.book.id);
  const row=matches[0];
  const identity=validateEditionIdentity({schema:'living-book.edition-identity/v1',
    book_id:row.book_id,edition:row.edition,edition_id:row.edition_id,code:row.code,
    state:row.state,registry_revision:row.registry_revision,canonical_url:row.canonical_url},manifest);
  const rel=manifest.projection?.selection;
  if (!rel) throw Error('No active reader selection');
  const selection=path.join(root,rel);
  if (fs.realpathSync(selection)!==selection) throw Error('Reader selection must be a regular local path');
  const raw=fs.readFileSync(selection,'utf8'), data=yaml.load(raw);
  if (!data || typeof data!=='object' || Array.isArray(data) || data.frozen===true || data.status==='frozen')
    throw Error('Expected unfrozen reader selection');
  if (data.edition && data.edition!==identity.edition) throw Error('Registry and reader selection designate different editions');
  if (data.edition_identity!==undefined && data.edition_identity!==IDENTITY_PATH)
    throw Error('Active reader selection uses a nonstandard identity path; preserve edition-specific snapshots');
  const target=path.join(root,IDENTITY_PATH);
  if (fs.realpathSync(path.dirname(target))!==path.dirname(target)) throw Error('Identity directory must be local');
  let existing=null;
  if (fs.existsSync(target)) {
    if (fs.realpathSync(target)!==target) throw Error('Identity projection must be a regular local path');
    try {existing=JSON.parse(fs.readFileSync(target,'utf8'));} catch { /* regenerate malformed projection */ }
  }
  if (existing?.edition && existing.edition!==identity.edition)
    throw Error('Edition rollover belongs to freeze reconciliation; preserve prior identity');
  if (existing?.edition_id===identity.edition_id && existing.registry_revision>identity.registry_revision)
    throw Error('Registry observation is older than local revision');
  const identityMatches=isDeepStrictEqual(existing,identity);
  const referenceMatches=data.edition_identity===IDENTITY_PATH;
  const changes=[];
  if (!identityMatches) changes.push(IDENTITY_PATH);
  if (!referenceMatches) changes.push(rel);
  const misplaced=Object.hasOwn(manifest.projection??{},'edition_identity');
  if (misplaced) changes.push('living-book.yml');
  if (!check) {
    // Normalize the obsolete declaration without changing the manifest's meaning.
    let nextManifest;
    if (misplaced) {
      const expected=structuredClone(manifest);
      delete expected.projection.edition_identity;
      let json=false;try {JSON.parse(manifestRaw);json=true;} catch {}
      nextManifest=json?JSON.stringify(expected,null,2)+'\n':
        manifestRaw.replace(/^[ \t]+edition_identity:[^\r\n]*\r?\n/m,'');
      if (!isDeepStrictEqual(yaml.load(nextManifest),expected))
        throw Error('Cannot remove misplaced reference without altering manifest');
    }
    // Write only generated identity and the missing reference; preserve authored content.
    let nextSelection;
    if (!referenceMatches) {
      let json=false;try {JSON.parse(raw);json=true;} catch {}
      nextSelection=json?JSON.stringify({...data,edition_identity:IDENTITY_PATH},null,2)+'\n':
        raw.trimEnd()+'\n'+ 'edition_identity: '+IDENTITY_PATH+'\n';
      if (!isDeepStrictEqual(yaml.load(nextSelection),{...data,edition_identity:IDENTITY_PATH}))
        throw Error('Cannot add identity reference without altering reader selection');
    }
    if (!identityMatches) fs.writeFileSync(target,JSON.stringify(identity,null,2)+'\n');
    if (!referenceMatches) fs.writeFileSync(selection,nextSelection);
    if (misplaced) fs.writeFileSync(manifestPath,nextManifest);
    if (!isDeepStrictEqual(loadEditionIdentity(root,manifest,IDENTITY_PATH).editionIdentity,identity) ||
        yaml.load(fs.readFileSync(selection,'utf8')).edition_identity!==IDENTITY_PATH)
      throw Error('Identity projection verification failed');
  }
  return {ok:check?changes.length===0: true,book_id:identity.book_id,edition:identity.edition,code:identity.code,
    registry_revision:identity.registry_revision,identity_matches:identityMatches,reference_matches:referenceMatches,
    misplaced_manifest_reference:misplaced,changes,mode:check?'check':'sync'};
}

// Build/check the local runtime projection from a committed Operium source.
// Usage: node scripts/ops/project-peer-health.js [--check] [operium-checkout]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const check = args[0] === '--check';
if (check) args.shift();
if (args.length > 1) throw Error('Expected at most one Operium checkout');
const checkout = args[0] ?? fileURLToPath(new URL('../../../operium/', import.meta.url));
const sourcePath = 'profiles/peer-health.json';
const git = (...args) => execFileSync('git', ['-C', checkout, ...args]);
const revision = git('log', '-1', '--format=%H', 'HEAD', '--', sourcePath).toString().trim();
if (!/^[0-9a-f]{40}$/.test(revision)) throw Error('Missing committed peer health source');
const bytes = git('show', revision + ':' + sourcePath);
const contract = JSON.parse(bytes);
if (contract.schema !== 'operium.peer-health/v1') throw Error('Unsupported peer health schema');
const projection = {
  provenance: {
    repository: 'JeanHuguesRobert/operium',
    path: sourcePath,
    revision,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  },
  contract,
};
const output = new URL('../lib/fractanet-peer-health.contract.json', import.meta.url);
const expected = JSON.stringify(projection, null, 2) + '\n';
if (check) {
  if (readFileSync(output, 'utf8') !== expected) throw Error('Peer health projection drift: regenerate from Operium');
} else {
  writeFileSync(output, expected);
}
console.log((check ? 'Verified ' : 'Generated ') + projection.provenance.sha256 + ' from ' + revision);

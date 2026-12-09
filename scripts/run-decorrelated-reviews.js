// #72: prepare independent, revision-pinned review requests.
// This is not a dispatcher, receipt writer or COP authority issuer.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = value => createHash('sha256').update(value).digest('hex');
const git = (root, args) => execFileSync('git', ['-C', root, ...args],
  { maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const safePath = p => typeof p === 'string' && p.length <= 512 &&
  /^[a-zA-Z0-9_./-]+$/.test(p) && !p.startsWith('/') &&
  p.split('/').every(part => part && part !== '.' && part !== '..');
const providerId = p => typeof p === 'string' && /^[a-z][a-z0-9-]{0,40}$/.test(p);

/** Prepare only. A label denotes a requested reviewer, never an actual
 * provider identity or proof of a review. All dispatch, claims, authority,
 * receipt validation and resume belong to the existing CPS/COP path. */
export function prepareDecorrelatedReview({ root = process.cwd(), repository,
  revision, files, workRef, reviewers = ['claude', 'mistral'] } = {}) {
  if (typeof repository !== 'string' || !/^https:\/\/github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository))
    throw Error('explicit_github_repository_required');
  if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision))
    throw Error('full_git_revision_required');
  if (!Array.isArray(files) || !files.length || files.length > 12 ||
      !files.every(safePath) || new Set(files).size !== files.length)
    throw Error('bounded_unique_git_paths_required');
  if (typeof workRef !== 'string' || !/^https:\/\/github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+\/issues\/[1-9][0-9]*$/.test(workRef))
    throw Error('explicit_work_issue_required');
  if (!Array.isArray(reviewers) || reviewers.length < 2 || reviewers.length > 8 ||
      !reviewers.every(providerId) || new Set(reviewers).size !== reviewers.length)
    throw Error('distinct_reviewer_candidates_required');
  const resolved = git(root, ['rev-parse', '--verify', revision + '^{commit}']).toString().trim();
  if (resolved !== revision) throw Error('revision_not_exact');
  // Ensure the declared repo matches the local Git origin. Never send its
  // raw URL or any embedded credentials to a provider.
  const origin = git(root, ['remote', 'get-url', 'origin']).toString().trim();
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?$/.exec(origin);
  if (!match || ('https://github.com/' + match[1]).toLowerCase() !== repository.toLowerCase())
    throw Error('repository_origin_mismatch');
  const targets = [...files].sort().map(file => {
    const tree = git(root, ['ls-tree', revision, '--', file]).toString().trim();
    if (!/^100(?:644|755) blob [a-f0-9]{40}\t/.test(tree))
      throw Error('regular_committed_file_required:' + file);
    const bytes = git(root, ['show', revision + ':' + file]);
    return { path: file, sha256: sha(bytes), bytes: bytes.length };
  });
  const scope = { repository, revision, work_ref: workRef, targets };
  const scopeHash = sha(JSON.stringify(scope));
  const question = [
    'Effectuer une revue critique indépendante et non décisionnelle.',
    'Travail : ' + workRef,
    'Révision Git exacte : ' + repository + '/commit/' + revision,
    ...targets.map(t => t.path + ' sha256:' + t.sha256),
    'Lire les fichiers à cette révision uniquement par les capacités autorisées.',
    'Appliquer le contrat prompts/reviewer.md : erreurs vérifiables, omissions, risques, preuves, actions proposées. Aucun quota de remarques.',
    'Ne pas modifier les sources. Ne pas consulter les conclusions des autres auditeurs avant le dépôt de votre propre revue.',
    'Signaler les sources indisponibles et les points non vérifiés. Un résultat sans objection est valable.',
    'Rendre le rapport par le canal de résultat de la continuation réellement attribuée ; ne pas inventer de reçu.'
  ].join('\n');
  if (question.length > 4500) throw Error('review_question_too_long');
  return {
    ok: true, status: 'prepared_not_dispatched', execution: false,
    ...scope, scope_sha256: scopeHash, mutual_exposure: 'none_requested',
    reviews: reviewers.map(reviewer => ({
      reviewer_candidate: reviewer,
      task_ref: 'review:' + scopeHash.slice(0, 40) + ':' + reviewer,
      status: 'awaiting_assignment', question
    })),
    integration: { status: 'awaiting_independent_results', findings: [] }
  };
}

// Preserve the historical entry point, but do not claim a successful audit
// before an actual provider result. The old hardcoded offline reviews and
// auto-fallback transports were not evidence of provider execution.
export async function runDecorrelatedReview(options = {}) {
  return prepareDecorrelatedReview(options);
}

function cliArgs(argv) {
  const options = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i], value = argv[++i];
    if (!value || value.startsWith('--')) throw Error('missing_option_value:' + key);
    if (key === '--repo') options.root = path.resolve(value);
    else if (key === '--repository') options.repository = value;
    else if (key === '--revision') options.revision = value;
    else if (key === '--work-ref') options.workRef = value;
    else if (key === '--file') options.files.push(value);
    else throw Error('unsupported_option:' + key);
  }
  return options;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    console.log(JSON.stringify(prepareDecorrelatedReview(cliArgs(process.argv.slice(2))), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

---
title: GitHub-first WIP handoff — ThinkPad / Fracta2
author: unknown
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: 2026-11-13
last_modified_at: 2026-12-22
status: working-paper
license: CC BY-SA 4.0
language: en
document_role: operational
document_kind: runbook
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/cross-host-github-handoff.md
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "f47684815286854e74904015f400c7be53291645"
  origin_date: 2026-11-13
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# GitHub-first WIP handoff — ThinkPad / Fracta2

**Status:** operational convention, 2026-11-13. This extends [Optimistic Mainline Governance](../research/optimistic_mainline_governance.md); it does not grant publication, disclosure or deployment authority.

## Problem and default

Two independent Git working directories have no shared uncommitted state. A clean git pull cannot retrieve unstaged files, ignored data or unpushed commits from the other machine. GitHub is the common durable transfer point for **publishable** work. Main is the default; avoid routine stashes, worktrees, branches and copies.

A deliberate **WIP checkpoint is a recoverable state, not a completion claim**. Use a narrowly staged commit carrying a task/issue reference, for example: wip(document-package): checkpoint local-only compiler (#43). Do not assert green CI, human review, deployment, acceptance or source correctness merely because the commit was pushed. Preserve source and contract provenance and a concise unfinished-work note in the existing issue, not in a new tracking register.

## Freshness before and during work

**Start (before reading/editing a repository):** run the preflight with --repo PATH --phase start (optionally --issue OWNER/REPO#N). It fetches and diagnoses the branch, working tree and remote drift. A clean checkout only behind can safely fast-forward before editing, subject to live-service revision controls. An unreachable remote means freshness unverified.

**Checkpoint (at a meaningful milestone, before commit/push, or after resuming a pause):** rerun with --phase checkpoint. It refreshes remote refs without touching the worktree, reports up to 25 changed remote paths, five incoming commit headings and local-file overlaps. A no-overlap report is not proof of semantic independence; reconcile any relevant incoming work before publishing. Never pull automatically into a dirty checkout.

Avoid high-frequency polling; check after meaningful increments, tests or long pauses. Periodic safe fast-forward is for idle clean worktrees; explicit checkpoint is for active editing.

## Leaving a machine

1. Run the portable, read-only diagnostic from Cogentia: node scripts/ops/git-handoff-preflight.js --repo PATH --fetch (optionally --json). Optional fetch updates remote-tracking metadata, not worktree files. Distinguish local WIP, unpushed commits, behind and divergence.
2. **Identify the owning cognitive packet before publishing WIP.** Search issues in the relevant repository (GitHub or gh issue list), including linked parents and children. Reuse or update an existing active issue rather than create duplicates. If no issue covers the objective, create a bounded issue describing the partial state, missing steps, risks, privacy and acceptance criteria. Verify with the --issue OWNER/REPO#NUMBER option of git-handoff-preflight. A GitHub Issue is traceability, not authority.
3. Inspect **only task-owned paths**, staging and the relevant diff. Separate source files from generated projections, caches, temporary secrets, signed receipts and personal data. The diagnostic's filename heuristic is not a privacy/security audit.
4. If the material is **authorized for public visibility** and main does not trigger an unsafe deployment effect, validate what can actually be tested, stage explicit paths, verify the staged diff and commit a scoped WIP checkpoint linked to the existing issue. Disclose failed or missing tests. Fetch, reconcile optimistic-lock divergence and push to GitHub, verifying the resulting remote SHA. Never force-push.
5. If the repository is private, use a GitHub destination with actually verified access scope. If publication, legal commitment, auto-deployment on main or incompatible concurrent work make this unsafe, **do not push to public main**. Reuse an authorized private repository on its canonical mainline if appropriate. Under Super Agile (31 December 2026), no new noncanonical GitHub branch is permitted; an exceptional Fracta2-local branch is not a GitHub handoff destination. Prefer Feature Flags for publishable incomplete work and integrate after relevant tests. Escalate substantive destination or visibility choices rather than publish first and ask later.
6. Attach each checkpoint to its pre-existing issue or cognitive packet. Do not blindly stage all files, copy secret environment files or export entire working directories. No ritual backup is necessary after GitHub accepts the exact commit.

## Resuming on the other machine

1. Run the same preflight with --fetch. If clean and behind, git pull --ff-only. If dirty, inspect before any write. If ahead or diverged, reconcile the histories; never reset, overwrite or automatically stash unrelated work.
2. Read the linked issue and recent WIP commits; verify the exact SHA exists. Build, tests and deployment state are separate from successful Git transfer.
3. Continue on main with optimistic conflict handling. At stabilization, commit a tested increment normally; do not rewrite shared WIP history to hide that it was provisional.
4. On a live service, check deployed revision and CI/CD triggers before any push. A GitHub push is not authorization to modify production.

## Observed baseline

On 2026-11-13 the unique, non-sending Ubikia document-package WIP was checkpointed on public main as [3484aad](https://github.com/JeanHuguesRobert/ubikia/commit/3484aad2497ddd5c5d2b38cac4bdeeadac3a9029), under [Ubikia #43](https://github.com/JeanHuguesRobert/ubikia/issues/43), with two local-only tests. It was then fast-forwarded to the ThinkPad together with other clean repositories. This checkpoint is not an operational release.

## Automatic update policy and schedules

Fracta2 already runs cogentia-sleep-cycle.timer every two hours and its repo_sync phase invokes the established cogentia.js repos sync. Read its phase receipts instead of installing a second timer. A fetched_dirty_skip_pull status is a protective skip, not a successful synchronization.

For Windows ThinkPad use node scripts/ops/git-sync-clean-repos.js --root C:/tweesic --apply (without --apply it is observational). This scans existing immediate Git repositories only. Each fast-forward requires the canonical main/master branch, a clean tracked/untracked working tree, zero locally unpushed commits and no divergence. It fetches before deciding and checks HEAD and local edits again. No cloning, branch switching, stash, commit, push, hard reset or force option. Errors and dirtiness remain explicit skips. A Windows scheduled task may invoke the same script while the workstation is online and the authenticated user can fetch; this never removes the need for a cognitive packet and reviewed WIP checkpoint.

### Incremental Cognitive Backup (2026-12-22)

Root-wide sync now fetches advertised branches and tags of existing checkouts before inspecting WIP or branch status. The existing safe fast-forward remains separately qualified; it requires a fresh named-branch fetch. To replicate without changing any worktree, use the same tool on Linux, Windows or Termux:

```sh
node scripts/ops/git-sync-clean-repos.js --root PATH --fetch-only --apply --receipt PRIVATE_RECEIPT_PATH
```

Without `--apply`, no network write occurs. Fetch is atomic per repository, with no pruning, tag pruning, automatic maintenance or submodule recursion. The tool does not clone missing repositories, capture LFS payloads or GitHub issues, or guarantee an immutable history of every upstream revision. A rejected non-fast-forward fetch pins the previously observed tracking tips in local refs/cognitive-backup/retained/<object-id> before retrying only the remote branch updates; local tags are never forcibly replaced. A historical backup and a restore test remain separate. Existing credentials and access boundaries apply; receipts remain local to the authorized node. The receipt adds per-repository replication status and successful fetch time for the current pass, distinct from worktree convergence health.

## Operational health receipts for blocked synchronization

The Windows CogentiaGitCleanSync task writes an **atomic latest-state receipt** to %LOCALAPPDATA%/Cogentia/git-clean-sync-latest.json. The receipt contains the UTC checked_at timestamp, number of repositories inspected, state counts, and *only* blocked repository names and codes (SKIP_DIRTY, SKIP_DIVERGED, ERROR, etc.) with available ahead/behind counts. It deliberately excludes filenames, Git stdout/stderr, remote URLs and credentials. No extra scheduler, GitHub issue or public publication is created for each skip.

A Windows LastTaskResult of 0 means that the scan ran, **not** that every repository synchronized. Use health.status (ok or attention_required) and health.blocked[] to detect persistent exclusions; timestamps distinguish fresh results from an obsolete or absent receipt. Preserve local WIP and attach its next reconciliation to the existing issue rather than automatically stashing or pushing.

Fracta2's existing cogentia-sleep-cycle.timer records the declared-repository sync phase with an additional evidence.health summary. A fetched_dirty_skip_pull remains a protective skip but produces completed_with_blocks rather than a clean success. This phase can have a different set of declared repositories from the local git-sync-clean-repos.js --root /srv/cogentia/repos scan; never treat one as proof of complete coverage by the other. The operator may also obtain the same local receipt by running node scripts/ops/git-sync-clean-repos.js --root PATH --apply --receipt PATH_TO_PRIVATE_JSON.

The periodic safe fast-forward does not publish WIP: that requires an identified cognitive packet, privacy-aware destination and scoped commit. A public issue or commit can notify third parties or trigger CI; automatic WIP publishing is not authorized by the sync timer.

### WIP signals on the existing cadence (2026-12-24, #312)

`node scripts/wip.js sweep --root PATH` (also `cogentia.js wip sweep`) is a
bounded, read-only local signal. It counts noncanonical local branches,
secondary registered worktrees, stashes, dirty or noncanonical root checkouts,
and canonical tips differing from cached origin. It does not count retained
backup refs or cached deleted remote branches as living local branches.
Missing observations are explicit; no signal authorizes pruning. Use full
`wip inventory`, fresh remote observation, owner packets and semantic
qualification before any disposition. Secondary worktree content and ignored
files are not inspected by the compact sweep.

The existing clean-sync receipt adds a `wip` aggregate. Published-corpus
refresh adds the same observation on successfully fetched, declared real
checkouts only, not audit caches; `repo-sync-cadence.json` retains its original
observation time and whitelisted counts when the refresh is deferred. Scope,
cache exclusions and unobserved repositories are explicit. Neither path adds
a scheduler, GitHub mutation, file-content publication or automatic cleanup.
A clean checkout is not proof of deployed revision; use Operium convergence
receipts separately. Windows task activation and live receipt must be verified
on the actual workstation.

## Événements Git et contrôle basse fréquence — CPKT #344 (23 novembre 2026)

La réconciliation est **événementielle en premier** : l'auteur d'un travail
conserve les chemins propres à son paquet, vérifie la version distante à son
début, avant le commit, puis avant le push. Le suivi régulier subsiste pour
détecter les modifications produites hors de cette voie (API GitHub,
automatisations, autres hôtes, publications sans hooks).

Utilisation depuis le checkout Cogentia, sous mandat du paquet :

    node scripts/ops/git-incremental-reconcile.js --repo PATH --phase start --apply --json
    node scripts/ops/git-incremental-reconcile.js --repo PATH --phase commit --json
    node scripts/ops/git-incremental-reconcile.js --repo PATH --phase push --json

La phase start --apply n'effectue qu'une **avance rapide sûre** de la branche :
pas de commit local unique, pas de fichier distant touchant des modifications
locales ; un échec de Git laisse le WIP sous la garde de Git. La phase
commit inspecte uniquement les fichiers préparés à ce commit. Une
modification locale d'un autre paquet n'interdit pas un commit indépendant.
Pour des modifications concurrentes du même fichier, Git merge-file -p
évalue une réconciliation à trois voies **sans modifier le fichier** :
AUTO_RECONCILABLE invite à intégrer puis tester cette fusion ; un
ARBITRATION_REQUIRED doit être adressé d'abord au détenteur du paquet
responsable avant d'impliquer le Principal. La phase push est plus
stricte : aucune histoire locale obsolète n'est publiée sans réconciliation.
Une mise à jour distante survenue après le fetch reste arrêtée par le refus
natif non-fast-forward de Git, ou par le compare-and-swap expected_sha
des opérations GitHub API.

Les hooks standards pre-commit et pre-push peuvent activer les deux
contrôles automatiquement, mais doivent être installés **localement et
explicitement**, car Git ne transporte pas le dossier .git/hooks :

    node scripts/ops/git-install-reconcile-hooks.js --repo PATH
    node scripts/ops/git-install-reconcile-hooks.js --repo PATH --apply
    node scripts/ops/git-install-reconcile-hooks.js --root /srv/cogentia/repos --apply

Le mode --root inspecte les checkouts existants, déduplique les symlinks
et ne clone aucun dépôt. Un chemin hooksPath personnalisé est laissé intact.
L'installateur refuse de remplacer un hook préexistant. Il ne masque ni
l'origine du changement ni le référentiel GitHub, et ne confère **aucune
autorisation de commit ou de push**. Les appels GitHub API ne déclenchent
pas les hooks : leurs rédacteurs doivent continuer à utiliser
expected_sha et une réconciliation optimiste ciblée.

**Balayage résiduel :** le timer du Sleep Cycle conserve son passage toutes
les deux heures pour ses autres fonctions, mais sa phase repo_sync est
contrôlée par scripts/lib/repo-sync-cadence.js :
**24 heures** entre deux tentatives normales, **2 heures** si la dernière
a échoué techniquement, avec conservation privée du dernier statut et de la
liste réduite des dépôts bloqués. Le fichier d'état est
$XDG_STATE_HOME/cogentia/repo-sync-cadence.json ou
~/.local/state/cogentia/repo-sync-cadence.json.
Un balayage fraîchement bloqué donne un code de sortie non nul à systemd.
Une exécution intermédiaire ne transforme pas un blocage historique en
nouvel échec systemd. Le bilan COP continue de signaler attention_required en cas de
blocage constaté au dernier balayage, même lorsqu'une exécution intermédiaire
ne fait que relire son reçu. L'option --repo-sync-force du Sleep Cycle
force un nouveau balayage ; --repo-sync-interval-hours N ajuste sa cadence.

**Garanties / limites :** aucune réécriture automatique de commits divergents,
aucun stash, aucun reset et aucune incorporation silencieuse de fichiers
indépendants. Une fusion Git sans marqueurs de conflit nécessite encore les
tests sémantiques du paquet. Le contrôle incrémental réduit les conflits ;
il ne remplace pas le dernier verrou atomique à la publication ni le balayage
quotidien des effets produits par d'autres moyens.

Paquet responsable : [Cogentia #344](https://github.com/JeanHuguesRobert/cogentia/issues/344).

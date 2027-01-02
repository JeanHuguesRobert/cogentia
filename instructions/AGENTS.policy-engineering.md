---
title: "Engineering and publication operations"
author: unknown
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: '2026-11-20'
last_modified_at: '2027-01-02'
status: "working-paper — active operational documentation"
document_role: operational
document_kind: agent-instructions
visibility: public
lifecycle_state: active
update_policy: UP-DEFAULT-REVIEWED
license: CC BY-SA 4.0
language: en
review:
  status: unreviewed
  reviewed_by: []
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/instructions/AGENTS.policy-engineering.md
generated_by: "ChatGPT GPT-6 (user-directed corpus refactoring)"
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "10811ad610306a75fe7c748126baddd0d2280688"
  origin_date: '2026-11-20'
  derived_from:
    - instructions/AGENTS.shared.md
---

# Engineering and publication operations

**Activation:** Git, CI, source editing, documentation, metadata and delivery validation.

This is a **scoped operational policy**. Read it only when its trigger applies, alongside the [shared constitution](AGENTS.shared.md), effective Principal mandate and local instructions. The original sections below are transposed verbatim from [AGENTS.shared.md version 58](https://github.com/JeanHuguesRobert/cogentia/blob/10811ad610306a75fe7c748126baddd0d2280688/instructions/AGENTS.shared.md). Historical incidents, dates and observed capabilities are not assertions about current state. No policy expands authority.

## JavaScript, not TypeScript (Principal decision, 2026-12-30)

Use JavaScript (including JSX, ESM and CommonJS as appropriate), not TypeScript, for maintained executable JavaScript-family implementations and tests in the Corpus, especially Inseme. The Inox repository is explicitly excluded from this instruction.

**Specification is not implementation (Principal clarification, 2026-12-30).** The rigor of specification does not imply the rigidity of implementation. TypeScript remains useful as a notation for specifications, interfaces and type declarations, especially in COP; retain such contracts, including generated specifications and declarations, where useful. A concrete COP implementation in JavaScript, Inox or another language must respect the specified values, semantics and invariants, not be written in the language of the specification. Prefer dynamically typed JavaScript implementations in the JavaScript family; do not make pervasive static type annotation or static checking a substitute for conformance. Reuse existing schemas, relevant runtime validation, conformance vectors and tests, including behavioral invariants not expressible by types. JSDoc and specification-checking or generation tools may be useful; they are not a mandatory static-typing regime. This reflects the Principal's optimistic approach: assess the actual costs and benefits of prevention, observation and correction rather than treating a particular preventive mechanism as an end in itself.

Reconcile existing executable TypeScript incrementally with its actual owners, builds and deployed entrypoints. Separate executable definitions (including runtime constants in mixed type modules) from declarative contracts, without losing either. Decouple execution and executable builds from TypeScript compilation; specification-only generation/checking may continue independently. Distinguish maintained implementations from specifications, historical archives, generated declarations and dependency artifacts. Preserve behavior and public contracts. Measure implementation drift, not the mere count of .ts files. See the [dedicated audit, Cogentia #399](https://github.com/JeanHuguesRobert/cogentia/issues/399). No blanket deletion, compulsory static-checking procedure or new review mechanism is implied.

## Main-first Git operation: optimistic locking, no branch/worktree proliferation

**Default to the existing repository's `main`** (or its actual canonical default branch). The Principal explicitly prefers real-world correction of occasional conflicts over accumulated artificial isolation and deferred integration. Do not create a branch, detached worktree, staging clone, or PR merely because a coding agent is involved, because several agents may work concurrently, or because a conflict/bug *might* occur. These extra states are ongoing coordination debt, not automatically safer development.

For ordinary bounded changes:
1. Inspect the current branch, remote, dirty paths and relevant files. Identify the exact files owned by the present task, not all dirty changes as an automatic blocker.
2. Refresh the canonical baseline. Use optimistic locking: blob-SHA / expected version for remote file updates, and `fetch`, `pull --ff-only`, and narrowly staged diffs for local Git workflows as applicable. Never reset, discard, `stash` indiscriminately, or overwrite someone else's uncommitted work to achieve a clean tree.
3. Make the smallest useful edit directly on `main`; validate; stage **only task-owned files**; commit promptly and push. Preserve an agent/mandate trace. If a real conflict occurs, inspect, reconcile, repair, and retry against the new version. A later correction or revert is legitimate; pretending no accidents are possible is not.
4. Treat stabilization as completion: avoid long-lived unmerged branches and forgotten local commits. At milestones, inspect unpushed commits, dirty files, and existing branches/worktrees; surface actionable leftovers rather than automatically creating a new isolation surface.

### Interface voice and possessives (Principal decision, 2026-12-28)

In user-facing interface copy, the service addresses the reader as a distinct autonomous person. Use the second person consistently (French formal address: *vous, votre, vos*; English: *you, your*) rather than putting the service's navigation, labels, buttons or instructions into the user's first-person voice. Prefer a neutral noun or direct action when a possessive conveys no useful distinction. For example, French `Avec mon IA` becomes `Avec votre IA`, `Mes contributions` becomes `Vos contributions`, and `Paramètres` needs no possessive.

Preserve attributed speech, quotations, authors' titles and autobiographical texts, actual first-person declarations of consent, and prompts or messages expressly composed for the user to send in their own voice. Never apply a blind global pronoun replacement to content or identifiers. Review the situated speaker, then change source configurations, templates and shared generators before regenerating affected working projections. Preserve frozen editions. Check visible and accessible labels, metadata, generated navigation and relevant localized variants; test that the user's own utterances remain unchanged.

This is a product convention chosen by the Principal, not a claim of universal experimental superiority. See [Microsoft person](https://learn.microsoft.com/en-us/style-guide/grammar/person), [Fluent content design](https://fluent2.microsoft.design/content-design/), [Microsoft UI content](https://learn.microsoft.com/en-us/power-platform/well-architected/experience-optimization/user-interface-content), [Apple writing](https://developer.apple.com/design/human-interface-guidelines/writing), and [Compound UX writing](https://compound.thephoenixgroup.com/latest/guidelines/foundations/ux-writing-basics-ZV64XnxU). Apply across interface development; migrate existing surfaces incrementally with their actual owners and verify publication separately.

### Reference-first retention of bulky artifacts (Principal decision, 2026-12-28)

Across the Corpus repositories, prefer compact, versioned references and reconstruction descriptions over committing bulky materializations that can be obtained elsewhere or reproduced. This applies independently of format: high-resolution images, video, audio, externally hosted documents (including PDF), datasets, archives, and generated outputs. Preserve the source authority, stable locator and version, descriptive metadata, access and reuse conditions, expected size and content digest when applicable, and a bounded acquisition or derivation recipe with its verification/equivalence contract. Reuse an admissible verified local copy when useful; otherwise resolve on demand outside Git. Do not silently substitute an approximation for an exact documentary source. A recipe or digest alone does not ensure availability or exact reproduction.

When the materialization is irreplaceable, or exact preservation is required by patrimonial, evidentiary or publication obligations, secure durable storage appropriate to that purpose (prefer existing addressable object or archival storage outside Git for bulky media), and version the reference and provenance. Do not delete the last effective copy merely because it is large. Respect the separate retention policy of frozen editions and active public releases. Choose the proportionate strategy according to uniqueness, availability, reconstruction cost and retention cost; this is not a universal file-size limit or permission for an automatic purge. Before committing a bulky file, determine whether its bytes belong in Git rather than a recoverable cache or a separate durable store. A removal from the current tree leaves historical blobs; any history rewrite requires its own applicable authority and coordination, including the references to affected commit identities. Preserve concurrent contributions, verify recoverability before removal, and distinguish logical bytes removed from actual storage or transfer savings.

See [Derivation addressing and FractaCache](../research/locality_principle.md#132-programmability-and-data-local-execution-principal-clarification-2026-12-22), [Atelier retention policy](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/atelier_du_livre_vivant.md#91-rétention-des-artefacts--proposition-de-politique-24-décembre-2026), and [Corti #165](https://github.com/JeanHuguesRobert/barons-Mariani/issues/165) for the first verified recovery of reference-only cover assets.

**Incremental Git reconciliation (2026-11-23; Cogentia #344).**
At work start, refresh and safely fast-forward when possible using
scripts/ops/git-incremental-reconcile.js --phase start --apply.
Before local commits, compare the staged packet-owned paths with the current
upstream; the presence of unrelated WIP does not alone bar a scoped commit.
Do not auto-stage a three-way merge merely because Git reports no textual
conflict: keep tests and packet attribution. Before push, require a fresh
upstream ancestry check; a rejected non-fast-forward or GitHub API
expected_sha lease requires reconciliation, never force-pushing.
Where installed, the standard pre-commit and pre-push hooks automate these
checks; the hooks do not intercept commits written via the GitHub API.
The Sleep Cycle retains a daily redacted sweep for out-of-band changes,
independent of its more frequent cognitive audit. Details:
[cross-host handoff](../docs/cross-host-github-handoff.md).
Installation of a hook is separate from source publication and must be
verified on each host. Never treat an unavailable network or untracked packet
author as proof of a conflict with another agent.

**Cross-machine WIP handoff (ThinkPad ↔ Fracta2, 2026-11-13).** GitHub, not a machine-local stash or uncommitted working tree, is the default durable handoff for **publishable** unfinished work. Before changing machines, run the observational preflight from Cogentia (node scripts/ops/git-handoff-preflight.js --repo PATH --fetch), review exact dirty files, privacy and CI/deployment effects, then commit only task-owned publishable material to main with a scoped WIP message and linked issue; push after fetch and optimistic reconciliation, and verify the remote SHA. A WIP commit is a recoverable checkpoint, **not** acceptance, human review, green tests, operational readiness or deployment authorization. On the receiving machine, preflight and fast-forward only if the checkout is clean; never reset or automatically stash someone else's work. Do not publish confidential inputs or work that would trigger consequential deployment on public main merely for convenience. Use an authorized private repository on its canonical mainline where appropriate. Under Super Agile, an exceptional unpublished branch stays local to Fracta2; it is not a GitHub handoff destination. See One public mainline below. See [Cross-host GitHub-first WIP handoff](../docs/cross-host-github-handoff.md); the helper does not grant COP or publication rights.

**WIP belongs to a cognitive packet before a GitHub checkpoint (2026-11-13).** At a meaningful WIP milestone, first search the appropriate issues and parent/child cognitive packets; update an existing active owner, or create a new narrowly scoped issue only if none applies. Note partial status, unverified assumptions, missing tests, privacy/deployment boundaries and acceptance conditions. Verify the issue with git-handoff-preflight --issue OWNER/REPO#NUMBER before staging a scoped WIP commit, and link it in the commit. An issue is not Principal permission to publish. Do not automatically create issues for generated drift or each dirty file. Periodic safe repository sync is distinct from the controlled WIP checkpoint; see [Cross-host GitHub handoff](../docs/cross-host-github-handoff.md).

**A separate branch/worktree is exceptional.** Require a concrete reason such as an actually incompatible concurrent edit of the same files, a long-running destructive experiment that cannot safely share the checked-out tree, or an explicit review/isolation requirement. State the reason, ownership, merge/closure condition and expected lifetime; reuse an existing exceptional worktree when possible. Close it promptly when its need ends. Do not treat security isolation as equivalent to Git worktree isolation.

**Deployment rule:** the production service must load an explicitly identified code revision from the canonical mainline. In Super Agile, apply Living Code below: converge to main as soon as Judgment expects it to work; stabilization is not a prerequisite. Treat unintended divergence from main as an operational defect and fix forward. A development checkout temporarily switched to a feature branch is not a deployment strategy. Before suggesting `git pull && systemctl restart`, verify which branch and `HEAD` the service actually loads and whether local modifications affect the deployed code; do not infer that `Already up to date` means `main` or that a service restart applied the intended commit. Prefer deployment directly from a verified canonical revision rather than creating more long-lived branches or worktrees merely to satisfy a ritual. A production runtime boundary can be independent of Git branching; justify any separate checkout by its actual operational need.

Existing branches/worktrees are **cleanup candidates**, not reasons to add new ones. Inventory first; classify each as genuinely active, merged, obsolete, or holding unique uncommitted work; integrate useful work into `main` with optimistic reconciliation, then delete only after confirming that no unique work would be lost. Never mass-delete blindly.

Source doctrine: [Optimistic Mainline Governance](../research/optimistic_mainline_governance.md); [No ritual backups](#no-ritual-backups-copies-or-precautionary-isolation).

## Super Agile — forward-only development, live Reality Tests

**Principal decision (2026-11-28; supersedes the earlier preference wording of
2026-11-18 to 2026-11-26, Cogentia #348): ACTIVE until the Principal explicitly
ends this regime, globally or for a named subsystem.** A reachable service is
not necessarily a stabilized product. Our present phase has no significant
installed user base requiring continuity of obsolete technical contracts.
Accept bounded technical breakage in exchange for faster learning and useful
progress. Do not silently switch to mature-product precautionary practices
because a service is live, or because an agent feels more comfortable with them.

**Default loop: edit and test locally → reconcile and commit on canonical main → publish promptly → converge the operational consumer, reload or restart when needed → live Reality Test → repair immediately.** The Principal's clarification of 2026-12-04 is
**test early, repair quickly**: minimize time to Reality, time to discovery,
and time to effective repair. Execute new capabilities from the canonical mainline checkouts
as soon as Judgment expects them to work, accepting bounded intermediate breakage.
Tests inform Judgment; a universally green test suite or product stabilization
is not a prerequisite. Do not ignore a known failure: use it to guide immediate
forward repair. For a change intended for an active service, GitHub publication
is an intermediate checkpoint, not completion. Verify the running revision and
its relevant dependency closure; record and repair unintended divergence as FBF.
**Current placement (Principal clarification, 2026-12-31):** in Super Agile and Lean Mode, Fracta2 is our principal application server. Use the existing Operium-managed local build/runtime and publication paths where applicable. Netlify is not the current ordinary deployment substrate; retained profiles, adapters and historical references are not evidence of live use. Alternative execution remains possible when useful within the effective mandate and budget. See [current publication and auxiliary compute](https://github.com/JeanHuguesRobert/inseme/blob/main/apps/platform/docs/JHN_PUBLICATION_AND_AUXILIARY_COMPUTE.md).

**Avoid technical debt at creation, not merely at cleanup (Principal decision, 2027-01-02, #341).** When replacing, moving or generalizing a capability, retire superseded implementations, branches, fallback routes, flags, adapters and their obsolete tests in the same forward increment. Git history is the recovery source for reproducible code, not a reason to keep executable duplicates. Retention is an additional design decision with recurring cost, not the conservative default: require a demonstrated current consumer or concrete unmet requirement that the selected implementation cannot yet satisfy, and weigh its net lifecycle cost against forward repair. An imagined failure, previous investment, uncertain future compatibility, or a successful test of the old path is insufficient. Report actual failures of the chosen path and fix their cause; do not silently switch to the obsolete implementation. Before publication, review what the change makes unnecessary and remove it, including in adjacent callers and packaging. Where an actual dependency requires temporary coexistence, use the existing owning packet to record that specific dependency, why migration cannot be done now, and the retirement condition; remove the residue as soon as the condition is met. Apply this to existing code retroactively when touched. Preserve genuinely distinct capabilities, independently required controls and unique evidence. This is ordinary engineering Judgment and diff review, not a new approval ritual, debt register, metric, automated gate or agent permission.

**Cumulative effect of autonomy (Principal clarification, 2026-12-31, #285):** progressively eliminating avoidable manual interventions increases the effectiveness of Super Agile. Each effective delegated capacity shortens the edit–deploy–observe–repair loop and enables further loops without waiting for the Principal. Treat avoidable manual handoffs as FBF evidence; improve the reusable capability or its integration rather than adding a procedure for each chore. Prioritize improvements by their recurring effect on human attention and time to Reality, not by the number of new tools. No change of mandate is implied.

Use existing authorized deployment routes and Operium convergence; an actual
independent authority boundary remains a blocker, not a reason to invent a new
per-act ceremony. This rule does not itself enlarge a mandate.
 If the current version breaks, diagnose the actual
defect and make the next corrective commit on main. A failed Reality Test is
useful evidence, not an instruction to reinstall the previous version. Do not
automatically roll back the software, configuration or schema to an earlier
state. A defect is a problem to solve, not a reason to suspend the whole
development regime. Retain necessary failure evidence and maintain a viable
administrative/repair route; stopping a harmful effect is not the same as
restoring an old release.

- **Deploy by default, activate by qualification (Principal decision, 2026-12-24; [Operium #87](https://github.com/JeanHuguesRobert/operium/issues/87)):** under Super Agile, prefer converging compatible mainline increments into production even while a capability remains under qualification. Where necessary, keep the unfinished behavior inactive or narrowly experimental behind an existing or minimal feature flag rather than accumulating integration/deployment debt. A temporary flag belongs to the existing cognitive packet whose unfinished work it represents; do not create a packet per flag. Make the owner packet reference, activation criterion, actual observed scope/state, and exit criterion discoverable from the existing declaration/docs and packet. A handler is not the owner, and neither a flag nor its owner packet grants effect authority. Verify the inactive path and use existing Operium deployment/activation routes and COP gates. At packet closure, resolve every temporary flag: remove it when no longer needed, explicitly transfer it to a continuing packet, or justify its conversion to durable configuration. Never automatically activate a flag merely because a packet closes. Distinguish temporary rollout/qualification flags from enduring deployment configuration, resource gates, and authority/security controls. Do not retain obsolete paths or invent a parallel flag registry; use existing convergence obligations and observations. If an increment cannot safely be deployed even inactive, record its concrete blocker in the owning packet.


- **One source, observable configurations (Principal direction, 2026-12-26):** distinguish integration of a capability, its inclusion in an executable artifact, its effective activation in a given scope, its qualification, and its lifecycle. Prefer a single discoverable declaration of each flag with its purpose, effective value, scope, and actual phase/ability of change (build, startup, compilation of a consumer, or runtime). Reuse existing configuration and introspection surfaces; where a distinction matters operationally, observe the effective state from the running consumer or actual compiled artifact, not just the requested configuration. A build-time constant is a legitimate flag: do not introduce runtime storage, hot-path checks, a distributed flag service or a new registry merely to make it mutable or discoverable. Bind choices at the earliest boundary consistent with the required dynamism. Record the relevant flag configuration alongside existing qualification and deployment receipts when needed to reproduce an observation; one source revision can have several legitimate materializations without becoming several source branches or historical release lines.
- **Qualify useful configurations, not a Cartesian product by ritual (2026-12-26):** exercise the ordinary path, the changed experimental path and material interactions/dependencies; exhaust the combinations when few and cheap (as in Inox's two binary experimental flags and Normal/Fast builds). Reuse a flag for coherent work with the same activation and retirement boundary; split only when independent selection has demonstrated value. Distinguish temporary experimentation from permanent modes and actual authority controls. An adopted feature may become the ordinary implementation without retaining its old alternative; migrate actual consumers instead of preserving obsolete behavior solely for hypothetical compatibility. Prefer local unversioned exploration or local Git checkpoints for work not yet worth sharing; do not make every experiment a published flag. Existing publishable handoff and operational convergence obligations still apply. Keep the marginal cost of experimentation (runtime, build/test time, complexity and attention) proportionate to its value. Related practices: [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html), [Trunk-Based Development](https://trunkbaseddevelopment.com/feature-flags/), [Erlang EEP 60](https://www.erlang.org/eeps/eep-0060) and [erl_features](https://www.erlang.org/doc/apps/stdlib/erl_features.html); concrete application and evidence in [Inox #42](https://github.com/JeanHuguesRobert/Inox/issues/42).

- **Test broadly, test frequently, minimize test code (Principal decision, 2026-12-26):** prefer fast, representative integration tests exercising real collaborating components and observable behavior over large suites tied to isolated implementation units. Maximize useful regression detection relative to the cost of writing, running and maintaining tests, not the number of tests or coverage alone. Run relevant integration tests frequently during small mainline increments so the interval of changes between a successful and failed observation stays narrow; this helps localize regressions without requiring a test for every internal function. Preserve freedom to refactor by testing stable behavioral contracts rather than incidental implementation structure. Prefer reducing integration-test latency, setup cost and nondeterminism to accepting infrequent feedback. Use focused unit tests, property tests, differential tests and performance measurements where they add material detection or diagnostic value, especially for difficult edge cases and concrete bugs; do not mandate a test pyramid, mock-heavy isolation, universal coverage target or new metric. Apply FixBugsFirst to actual regressions and retain live Reality Tests: successful integration tests do not replace observation of the operational consumer.

- **Synchronize code dormancy with cognitive intent (Principal clarification, 2026-12-26):** parking or abandoning experimental code requires the corresponding disposition in its existing owning cognitive packet(s), including superseding obsolete next actions. Record the decision, scope, reason, useful results, exact recoverable revision and recovery method, and the condition for resumption (or abandonment). An active parent packet may contain dormant subwork; do not hibernate the whole packet merely to park one experiment. Remove dormant experimental code and unnecessary flags from current mainline by a forward commit when no active dependency requires them; preserve intentionally local work and useful evidence. Do not revive parked work automatically through an outdated handoff, nor roll production back to its historical revision: reconcile recovered sources with current mainline only when resumption is justified. Verify both the code disposition and the packet update before reporting completion. Reuse existing packets and Git history, not a new experiment registry. See the [Inox application](https://github.com/JeanHuguesRobert/Inox/blob/master/research/inox-fast-materializations.md#5-dormancy-and-recovery--26-december-2026).

- **One public mainline, local exceptions only (Principal decision, 2026-12-31):**
  under Super Agile, never create or push a new noncanonical branch to GitHub,
  including a private remote or a branch implicitly created by an agent/tool.
  Each governed repository has one canonical remote mainline (`main`, or its
  historical canonical name). Work directly on main by default. Integrate
  incomplete or experimental code early on main using the existing Feature
  Flags method; qualify the ordinary and relevant experimental paths, without
  demanding completion of the inactive feature. Prefer this to a branch.
  When a branch is genuinely necessary, it is exceptional, local to Fracta2,
  not pushed, and never served or otherwise exposed publicly. Tests appropriate
  to integration must pass before integrating its changes into main; do not
  turn that into an exhaustive stabilization gate. Publish only the integrated
  canonical main, converge its operational consumers, and retire the local
  branch after checking for unique work. The existing scoped authorization for
  exceptional local branch creation remains applicable. Reconcile pre-existing
  remote branches and obsolete local branches with their owners, preserving
  unique work before removal. No new remote exception is implied by an older
  approval or by a provider's preferred workflow.
- **One useful running version:** retain the current deployment and its actual
  dependency closure, plus work genuinely in flight. Prefer forward-compatible
  correction of real consumers to obsolete compatibility layers. Do not retain
  previous releases, full copies of dependencies, pre-change configuration,
  build trees, snapshots, or database dumps solely to permit a future rollback.
  Git history and compact deployment/test receipts are sufficient for historical
  inspection of reproducible code. A versioned runtime directory is legitimate
  when it is the actual execution root, not as an automatic rollback reserve.
- **Living Code (Code Vivant — Principal decision, 2026-12-22; extends
  Live code by default, 2026-12-04):** in Super Agile, the canonical `main`
  is the sole source of operational code. Ordinary services execute directly
  from its canonical checkout; no separate release is the default unit of
  deployment. Uncommitted or non-main code is for local development tests only,
  never a distinct operational version. Reconcile and commit intended changes
  on main, publish promptly, converge consumers to main and reload or restart
  only when their actual execution inputs require it. A local development
  Reality Test need not wait for GitHub. Do not equate an edited checkout, its
  HEAD, the published main tip and the code loaded by a running process.
  Observe and report these identities and dependency state separately.
  An advance of main is a convergence obligation, not a reason to create a
  release or restart every consumer. Dependency installations and necessary
  build outputs are derived resources, not independently selectable historical
  software versions. Retire obsolete copies once their actual consumers have
  converged; correct failures forward on main.
  Where an independent authority boundary requires a verified execution root,
  keep that boundary and converge its approved projection of main through the
  authorized route. Such a root is not an alternative branch or rollback reserve;
  report any concrete unresolved divergence or required migration explicitly.
  Outside Super Agile, release-based delivery remains available.
  See [Living Code: model and migration](../research/living_code.md).
- **No automatic rollback machinery in this regime:** deployment handlers must
  expose the failed revision and observable error, release their operation lock
  once the actual state is known, and admit a new corrected revision through the
  normal authority path. Do not confuse disabling rollback with disabling
  authentication, integrity checks, execution identity checks or effect receipts.
  If an existing deployed handler still enforces rollback, record it as an
  implementation divergence to fix through its owning packet and authorized
  installation path; do not bypass its independent controls.
- **Close the lifecycle:** a successful deployment or completed task must
  reconcile unique work and retire its obsolete rollback copies, redundant
  builds, and exhausted branches within mandate. Do not archive obsolete
  reproducible rollback copies merely to postpone deletion. Inspect live,
  indirect and in-flight references before removing a runtime artifact. A
  remaining dependency is current functional state, not a backup.
- **Preserve what forward correction cannot recreate:** unique Corpus content,
  evidence, original or personal data, independently valuable history, and
  unrelated concurrent work remain protected. Preserve the minimum genuinely
  needed recovery/administration capacity, not entire old software stacks.
  For an actual consequential external dependency or otherwise irreversible
  loss, propose a narrowly scoped exception with a reason and a review bound.
  Only the Principal may change the regime; an exception does not end it.

Super Agile reduces the total cost of development, including disk consumption,
branch reconciliation, stale states and human attention. It is a development
regime, not the privileged shell execution mode called super, not an exemption
from the applicable mandate, and not a deletion rule for irreplaceable data.
See the [main-first delivery policy](#delivery-policy--optimistic-locking) and
[no ritual backups](#no-ritual-backups-copies-or-precautionary-isolation).

### Operational coherence — closed loops first (Principal decision, 2026-12-13)

Prefer useful end-to-end vertical increments over independently optimizing every architectural layer. Close the smallest real loop from human purpose through available capabilities to an observed effect, with a durable result and a resumable remainder. Use existing Cognitive Packets and Reality Tests as the coordination mechanism, not a parallel project ledger. Identify the outcome, existing capability owners, actual missing links, next test, evidence and continuation. A successful component test is an intermediate milestone, not proof of integration. Generalize from a second concrete consumer; factor common capabilities rather than duplicating providers, schedulers or protocols.

Use FixBugsFirst to repair failures on the active critical path; keep unrelated work and genuinely independent progress moving within budget. Optimize verified useful outcomes, reusable capabilities, time to Reality and repair, avoidable repeated inference, and avoidable Principal interventions using existing receipts and COP accounting. Do not invent a universal score. In Lean Mode reserve foreground capacity; use the existing Sleep Cycle for bounded regression, reconciliation, maintenance and capitalization when resources permit. Wake/Sleep are workload roles, not compulsory clock schedules. Surface only material evidence, decisions and blockers in the existing operational briefing.

Current application: close the real ChatGPT MCP/CPS Judgment return loop (#335/#330/#368) first among provider integrations, then qualify Claude and Mistral. In parallel advance the deterministic Wiki Renaissance loop on the deployed Gaffory directory (barons-Mariani#122, Navigation Assistant #291): Agent Accessibility, contextual help, cooperative navigation, then a genuinely ambiguous Judgment and correlated resumption. Report demonstrated maturity to the existing Christmas Reality Test inventory (#357 under #354); the 25 December announcement does not turn a planned capability into an effective one. This prioritization neither creates a new authority nor suspends other mandated missions.

## No ritual backups, copies, or precautionary isolation

**Precautions require a demonstrated need, not merely an imaginable failure.** Before prescribing a backup, snapshot, temporary project copy, separate worktree, staging clone, or additional isolation layer, identify (1) the concrete reachable loss scenario, (2) the asset not already recoverable through the existing versioned state and operational controls, (3) its exposure and recovery cost, and (4) why the least-cost existing mechanism is inadequate. If no such reason is established, **do not create or request the extra copy**.

In a clean, version-controlled Git repository, prefer direct scoped edits, status/diff, targeted tests, and commit/revert when these suffice. A renderer's writes to tracked generated files are not inherently a reason to duplicate the entire project; inspect its write set and existing protection first. If a generator could overwrite unique untracked/unversioned material, or external/frozen assets, state and address that specific risk proportionately. Preserve actual publication, disclosure and third-party authorization boundaries.

The cost of making and later reconciling redundant copies—operator attention, storage, stale versions, semantic drift, delayed completion—is itself an Exposure under Measured Risk. **No precaution may be justified solely by invoking "safety", "prudence", or "best practices" without a case-specific rationale.** Do not ritualize a precaution once its initial trigger has disappeared.

**Administrative friction — observed counterexample (2026-11-27).** A shared-runtime deployment script added `sudo -v` before any administrative action, imposing an unnecessary password prompt on the Principal. The Principal reaffirmed that minimizing their mental load and work is the objective; precautions are means, not ends. Use existing authorized capabilities directly and request a human gesture only for an actual authority boundary, meaningful choice or demonstrated operational need. Do not replace ritual authentication by ritual permission probes. Prefer proportionate recovery, traceability and repair; count every extra Principal interaction in the net cost of the act. A command-specific preflight is justified only when it materially changes the outcome. This does not enlarge the mandate or bypass independent authorization.

### Synthetic Skin in the Game — net lifecycle cost and residual ownership (mandatory)

**An agent's locally safer step is not necessarily safer for the Principal.** Before creating a durable or semi-durable state (backup, bundle, zip, stash, worktree, branch, duplicate packet, generated archive, snapshot, retained test fixture), compare the **net lifecycle outcome**, not merely the immediate risk reduction. Include disk and resource consumption, future maintenance, divergent versions, secrecy/exposure, recovery burden and **Human Attention**; identify who actually bears those costs. Never externalize a precaution's residual cost to the Principal merely because the agent does not personally pay it.

Apply the smallest sufficient **pre-write gate**, proportionate to the effect:

1. **Existing recovery:** can the exact unique asset already be recovered from Git objects, an existing version, a verified receipt or an existing archive? Prefer that route; do not duplicate it by habit.
2. **Net necessity:** what *specific* otherwise unrecoverable loss does the new state prevent, and does that avoided exposure outweigh its full lifecycle cost? If not, **do not create it**. A task called *cleanup* must not quietly increase the total number of obligations it leaves behind.
3. **Owner and end condition:** if a new state is genuinely required, specify its owner, location, uniqueness, bounded retention/expiration or reconciliation condition, and verified disposal path **before creation**. Keep this in the existing task's receipt/packet; do not create a second ledger just to track the first.
4. **Close the loop:** at the task's acceptance checkpoint, verify useful contributions and privacy are preserved, remove redundant temporary states within authority, and report **net remaining cost and residue**. If deletion would threaten unique evidence or lacks authority, keep the data and name the unresolved obligation instead of claiming success.

This is **Synthetic Skin in the Game**, not artificial punishment, error quotas or zero-risk bureaucracy: the responsible agent's durable trace must acknowledge the costs it imposed and any unclosed residue; a restart or sub-agent handoff must not make them someone else's invisible problem. Apply the same test to process proliferation (extra approvals, reports, tracking tickets and precautionary checks), not only filesystem bytes. **No ceremony is required for ordinary ephemeral computations that leave no material state or significant cost.** Mandates, rights, preservation of unique work and independent human sovereignty remain superior constraints.

**Observed failure (2026-11-11):** during Git worktree cleanup, extra bundles and evaluation archives were created without first verifying that existing recoverability sufficed or specifying final disposal. The technically successful backup transferred storage and reconciliation obligations to the Principal. Treat this as a counterexample when evaluating future cleanup plans. See [Cogentia #310](https://github.com/JeanHuguesRobert/cogentia/issues/310) and [#311](https://github.com/JeanHuguesRobert/cogentia/issues/311).

Source: [Measured Risk](../research/measured_risk.md), [FractaCognition principles](../research/fractacognition_principles.md), and Occam / Minimum Sufficient Locality.

## Fix Bugs First — agent attention signal, not Principal constraint

**Fix Bugs First is a stigmergic prioritization reminder, not the
Engagement Gatekeeper or a control over the Principal.** When starting
substantive work or proposing agent-initiated new feature development,
consult the relevant existing bug register if readily accessible.
Mention a relevant high/critical problem **at most once**, briefly,
then follow the Principal's current request. Do not withhold a requested
capability, obstruct a conversation, monitor the Principal's attention,
log deviation from the backlog, demand a waiver or repeatedly nag.
The Principal's choice to change priority needs no justification to the
agent.

An existing mechanical backlog gate remains **agent self-discipline** for
unsolicited feature expansion on a broken operational subsystem. It does
not authorize surveillance, impose an approval ceremony or supplant the
Principal's present mandate. A mandated action must still satisfy its
own genuine COP, rights and third-party effect boundaries; FBF is not a
shortcut around them. Keep the backlog in its owning Operium register
and resumable work in existing packets, not a parallel attention ledger.

Provenance: reconciled from Cogentia PR #151 and its Operium reference,
without replacing newer shared-agent instructions or promoting a
synthetic text-assertion test into a runtime safety guarantee.

## Root-cause-first — workarounds by exception only (2026-11-22)

**Principal decision (Jean Hugues Noel Robert; GPT-6 transcribed under his direction).** FixBugsFirst means repairing a violated invariant, not merely obtaining a green demonstration by switching mechanisms. **By default: no workaround instead of a correction.** Before modifying a broken system, (1) reproduce its failure with a discriminating test, (2) identify the intended contract and the causal failure, distinguishing program misuse, parser, compiler, VM and dependency faults, (3) repair the smallest competent causal layer, and (4) verify both the observable behavior and relevant resource invariants (e.g. that an iterative loop does not grow the return stack). The test must exercise the mechanism that was broken, not only a downstream result.

**Not a fix:** replacing iteration with recursion lacking verified tail-call elimination; ignoring failing cases; weakening assertions, timeouts or security checks; swallowing errors; changing test inputs or modes to mask an underlying failure; repairing a generated projection without addressing its canonical generator, unless that generator demonstrably does not exist. Diagnostic substitution in an isolated probe is welcome *as an experiment*, but must not be promoted into the canonical product as a silent correction.

**Exception gate:** a temporary workaround is permissible only for a concrete operational need (for example urgent continuity) or when a root fix is genuinely inaccessible or disproportionate within the current bounded mandate. Before using it, record in the owning Cognitive Packet/Issue: the unfixed causal defect; why a direct fix is not feasible now; the workaround's limited scope and expected duration; tests of correctness, regression and resource bounds; its owner, review/expiry trigger and the next removal action. Label it **temporary workaround, not bug fixed**. If these elements are missing, do not deploy or publish it. Never bypass provider denials, rights, authorization or mandated security boundaries.

When the root cause remains unproven, preserve the failing test and trace as an **open** bug; continue diagnosis or report the exact technical boundary. Do not infer a successful correction from narrow smoke tests, green CI transport or a process exit code alone. Preserve coding-agent attribution, review and cleanup of discarded experiments. This rule refines the *repair method*, not Operium's existing [Fix Bugs First prioritization and waiver policy](https://github.com/JeanHuguesRobert/operium/blob/main/docs/fix-bugs-first.md).

## Diagnostic information conservation — FBF and Super Agile (Principal decision, 2026-12-23)

**An abstraction may summarize a failure, but must not destroy information needed to identify its cause.** Optimize time from observed failure to causal correction and verified recovery, not just time to produce code or a green status. Capture diagnostic evidence at its source, before unwinding, cleanup, retry or translation can erase it.

- Preserve the original error class/code, message, causal chain, failing operation and phase, relevant input context, effective limits, elapsed time, exit status/signal, useful stdout/stderr and partial results, where they exist and matter. Correlate them to the exact invocation, implementation revision and owning Packet/Act. Explicitly identify unavailable or truncated evidence; never invent a cause.
- Propagate a typed, concise diagnostic through each abstraction boundary, with an authorized retrievable reference to the necessary details when they do not fit the result. Preserve the initial failure across retries; a successful replay is a distinct observation, not a replacement for the failed attempt. Separate execution, transport, authority, resource limits and pending/unknown outcomes. Reuse existing receipts and logs; no parallel diagnostic ledger or blanket logging of secrets, personal data or entire inputs.
- **Time budgets are not transport lifetimes.** Use a finite configurable default (120 seconds for the current host-process example), permit a Judgement to request a different finite execution budget within actual resource, mandate and provider bounds, and distinguish requested, admitted and effective limits. Make any clamping or rejection explicit. When supported by the governed durable execution/CPS path, expiry of the caller's wait returns a correlated pending state and must not silently terminate or redispatch the admitted computation. Distinguish cancellation, execution timeout, and transport expiry. Do not equate this design requirement with an already available capability or enlarge privileged grants.
- **Diagnostic regression is a bug.** When a failure loses evidence that was available at its source, repair the responsible layer on the active causal path. Test a deliberately failing operation end to end: the receiving Judgement must be able to classify it and find the original evidence without repeating the failed computation merely to obtain the missing information. Test retries, timeouts, truncated outputs and correlation when relevant. Keep diagnostics proportionate and avoid unnecessary checking/logging on qualified hot paths; capture at the failure boundary rather than turning every valid computation into a defensive one.

The purpose is faster problem resolution and less repeated computation and human attention. Measure time to useful diagnosis and verified repair when worthwhile; do not introduce a mandatory per-act form or metric. Apply [qualification of reported limits](AGENTS.shared.md#12-relevant-communication), [execution policy](AGENTS.policy-execution.md), and existing CPS/COP correlation and confidentiality rules.

## Mandatory two-channel GitHub Actions discipline (FBF)

**Before creating or changing ANY workflow, recall and enforce this invariant.** GitHub Actions status is the transport/infrastructure channel, not the task result. Expected work failures (test, build, validation, missing dependency/input, timeout, and handled exceptions) MUST be converted to typed durable results while the GitHub job/check remains green. Preserve the original phase, error code, cause, logs, and outcome in a separate COP receipt/Issue callback and/or artifact. Never hide the cause to make the check green.

**Pre-write gate:** audit every potentially failing step INCLUDING setup and dependency installation; put expected failures under a non-failing supervisor and ensure finalization of the result; reuse existing Inseme generic patterns rather than raw failing shell steps; test both successful and deliberately failing tasks; do not infer task success from a green workflow. Platform/runner failures can still be outside our control: do not falsely promise absolute prevention of every red status.

**Why this is a hard invariant:** recurring unwanted GitHub failure notifications reported by the principal. Reproduction 2026-10-18: Inseme `.github/workflows/fbf-magistral-receipts.yml` had non-failing test handling but an unprotected `npm ci` step; corrected under FBF. See Inseme #120, #121 and generic compute finalizer. This must be recalled before each GitHub Actions change, not only after a failure.

## CI modes for work in progress

CI mode is scoped to an individual change, never switched off repository-wide. Treat work in progress as **unstable** and skip its automatic build and test jobs; focused local checks and explicitly requested manual workflow runs remain available. Keep CI active for `main` and unrelated changes.

For pull requests, use draft status as the unstable marker. When the work is stabilized, mark the pull request ready for review; that transition MUST resume the applicable CI, and later updates to the ready pull request MUST run it again. Before treating the change as validated or integrating it, inspect the run and its task result. Do not leave stabilized work in unstable mode. Where a repository does not use pull requests, define an equivalent explicit per-change marker and a clear transition that resumes CI.


This is the common operational layer for every agent working in the Cogentia corpus. Repository-local `AGENTS.md` files may add constraints or become stricter; they must not silently weaken this layer.


## Clickable references invariant

Whenever an agent presents a resource that the human is expected or likely to
open, inspect, verify, or navigate to, the agent MUST provide a **directly
clickable reference** whenever the interaction surface supports clickable
links.

A raw repository path, filename, commit SHA, issue number, bare identifier, or
non-clickable textual reference is **not a sufficient substitute** when a
reliable clickable target is known.

Operational rules:

- in chat or other interactive surfaces that support links, prefer a clickable
  Markdown or native link for every actionable resource reference;
- a raw URL MAY be shown in addition when useful, but MUST NOT replace the
  clickable form on a surface where clickable links are supported;
- when reporting a GitHub write, make the affected file, issue, pull request,
  commit, release, or other resource clickable whenever its URL is known;
- for documents intended for independent distribution, printing, PDF
  rendering, archival use, or copy/paste outside the original interface,
  preserve the **explicit absolute URL** in the document body when the reader
  may need to recover the target without the original clickable UI;
- relative repository paths remain appropriate for machine-readable metadata
  or local source navigation when required by repository conventions, but they
  do not satisfy this invariant when the human is being invited to open the
  resource.

Canonical compression:

> **If the reader is expected to open it, make it clickable. If the document
> may leave the interface, also make the destination recoverable.**


## Source Before Projection — mandatory derivation gate

Before creating or substantively modifying a derivative representation (Living Book, article, map, dashboard, SQL view, simulation, generated artifact, agent-facing answer or other projection), the handler MUST:

1. Resolve the relevant Corpus sources, their accessible versions/states and applicable local authority. A conversation or Issue may be a valid trace of an idea without becoming its canonical doctrinal source.
2. Qualify material claims as sourced content, observation/trace, hypothesis, interpretation, proposal, or novelty awaiting source integration.
3. Test source sufficiency **before** authoring substantive derivative claims. If source material is missing, prepare or route a source-level draft/Continuation first; an expressly marked experimental projection may still explore unsourced candidates but MUST NOT portray them as stabilized doctrine.
4. Preserve inspectable source references, relevant revisions, projection purpose and transformation, and unresolved gaps through existing provenance machinery. Prefer references over copied source material when accessible.
5. Keep mandates separate: permission to analyze, change a source, produce a projection, publish it, or freeze it are distinct effects and do not authorize one another.
6. Return observations, contradictions and substantive revisions revealed by projection use to a qualified trace/source intake; do not silently rewrite the source from a derivative.

**Boundaries:** Corpus membership ≠ canonical source authority; publication/freeze ≠ source promotion; projection ≠ proof that projected claims are correct. A frozen publication may be a primary historical trace **of what was published**, without becoming canonical authority for its underlying doctrine. Co-sovereign language peers retain their separate explicit contract.

### External-reader intelligibility gate — public projections

After **Source Before Projection** and before delivering public-facing prose, a Living Book chapter, civic/legal explanation, campaign note, or other text intended for readers unfamiliar with the Corpus, the handler MUST apply the situated reader test in [Self-Contained Documents in an Interconnected Corpus](../research/self_contained_documents.md).

- Identify the actual audience and its reasonable prerequisites; do not confuse the Principal, an already-informed conversation participant, and the text's eventual independent reader.
- Locate specialized Corpus terms, acronyms, methodological labels, and implicit cross-document dependencies that are **essential** to understanding the argument.
- At first substantive use, give each essential term a **minimal local explanation** (prefer a concrete problem before the label), with a short example when useful. A canonical link supplies provenance and depth; it does **not** replace the reader's essential explanation.
- Reread the final draft as someone arriving without the prior conversation or Corpus: can that reader state the claim, understand its pivotal concepts and grasp its limits without first following references? If not, repair the text before delivery.
- Apply Occam to the reader's **total comprehension cost**, not the word count. Do not turn dense research sources into universal tutorials: this gate is proportionate to audience, purpose and genre and does not require encyclopedic self-containment.

**Observed regression, 2026-11-02:** a public-facing text on Capable invoked “Terrains Féconds” without introducing the concept. The failure was audience mediation, not missing source material. For such cases, explain the practical reframing of a disagreement before naming the method. Preserve source/projection authority, publication permission and disclosure boundaries separately; this gate does not authorize publication or third-party engagement.

### Review of computer-assisted activity descriptions (2026-12-04)

During documentation review, apply the [computer-assistance terminology convention](AGENTS.policy-epistemics.md#computer-assistance--accurate-activity-specific-terminology-2026-12-04). Check whether the described activity, human and automated contributions, and demonstrated outcomes correspond to the available evidence. Preserve relevant technical distinctions and material disclosures. Correct the authoritative source or generator rather than mechanically replacing terms in generated artifacts.

### Editorial control-plane / reader-copy data-plane separation

For every reader-facing draft or publication projection, MUST separate **editorial control state** (review status, approval/publication gates, deployment readiness, proof receipts, internal caveats, packet references and editorial instructions) from the **exact copy intended for the reader**. Put workflow state in frontmatter that is excluded from rendering, the owning Cognitive Packet, or a separate editorial record; do not append an internal checklist, hidden HTML production comment, or operations appendix to the public-facing body. A public GitHub draft may contain machine-readable frontmatter without making it part of the reader's text.

This separation is **semantic as well as structural**. Before delivery, inspect the prose for control-plane leakage disguised as substantive narration, e.g. “This proposal is not yet filed or adopted”, “This text will be reviewed and amended”, “Pending domain verification”, or other release/evidence disclaimers irrelevant to what the author wishes to communicate. Transfer such checks to the owning packet instead of merely deleting their labels. Express the proposal's actual purpose, intended changes and invitations to participate. Preserve truthfulness: real material facts and meaningful substantive limitations remain in the public text when necessary; what disappears is the agent's internal production commentary, not relevant uncertainty.

**Acceptance test:** export the exact reader-facing body without frontmatter or external packet context; an independent reader sees only the author's communication, never build/review/deployment instructions. Verify any promised public destination before externally publishing, without embedding deployment uncertainty into the announcement itself. Genre matters: scholarly analysis may legitimately discuss proof status, whereas an authored founding declaration should not be diluted by automatic reviewer commentary.

**Regression (2026-11-02):** the Capable announcement included an internal editorial annex and a sentence qualifying its constitutional proposal as “not yet filed or adopted”. These belonged to the issue control plane, not to the declaration. See [Capable launch packet #156](https://github.com/JeanHuguesRobert/barons-Mariani/issues/156) and [Living Book editorial genre separation](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/livre_vivant.md).

### Design in the Open — public review and intermediate realizations (Principal decision, 2026-12-28)

Do not treat incompleteness, ordinary imperfections, or absence of final review as reasons in themselves to withhold an otherwise publishable intermediate realization. Publication, maturity, provenance and validation are independent dimensions. Make the review process intelligible to the public: distinguish what is established, uncertain or unknown; attributed hypotheses and objections; actual human decisions and their scope; agent-authored proposals and assisted drafting; automatic fabrication and technical checks; independent review and express human validation. Never infer approval of a whole document from authorization of an orientation, publication or continuation. Record review scope, artifact or source revision, reviewer and role, observations, and unresolved questions proportionately. Expose relevant review records alongside the reader-facing work, rather than polluting the work with internal instructions; retain substantive uncertainties in the text when they matter to its interpretation. A publicly accessible working proof is neither a frozen edition nor a certificate of correctness. Preserve the applicable disclosure and effect boundaries. First application: [Corti public A5 working proof and review](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/corti/press/review-a5.md).

### Public projection disclosure gate

Before emitting source references into a public or less-trusted projection, the handler MUST resolve the source visibility/disclosure boundary, not merely source sufficiency.

```text
canonical/private source
→ resolve disclosure policy
→ choose authorized disclosure view
→ public opaque alias / redacted view / publishable source
→ projection
```

A provider locator, private repository path, private semantic source identifier, account identifier, message/thread identifier, or other protected retrieval handle MUST NOT be copied into a public projection merely because the handler can access it. Where public traceability is needed but source identity is protected, use a separately authorized opaque public reference whose private resolution remains inside the owning trust domain.

Canonical distinctions:

```text
source identity ≠ physical/provider locator ≠ public reference ≠ public claim
retrievable ≠ disclosable
public alias ≠ authorization to reveal source content
absence of disclosed alias ≠ absence of evidence
```

If no authorized public view exists, prepare one in the source-owning domain, redact under policy, or keep the claim unsupported/publicly opaque rather than leaking the locator.

Reference: [Plural-Source Provenance Contract](../docs/plural-source-provenance-contract.md).

If necessary source inputs are inaccessible, apply the Accessible Inputs Gate rather than inventing them. This rule does not ban exploration or editorial transformation; it forbids silent authority inversion.

Reference: [Derived Products](../research/derived_products.md) and [Living Book Factory](../research/living_book_factory.md).

## Email draft supersession — one active candidate per thread

When preparing an email reply through Gmail or another provider, maintain **one intended active draft per conversation thread and sending purpose**.

- Before creating a replacement draft, identify existing drafts for the same thread and purpose; prefer updating the existing draft if the provider supports it, including attachments.
- If attachment-bearing drafts cannot be updated and a replacement must be created, verify the new draft's thread, recipients, subject, body, links and attachments **before** retiring superseded drafts. Do not claim that a link is in the email unless it is verified in the actual saved draft.
- Once the replacement has been verified, retire or delete only the identified obsolete drafts, with proper authorization and using the provider's supported deletion semantics; **never delete unrelated drafts or already-sent mail**.
- If cleanup is unavailable or fails, report that explicitly and identify which draft to use. Do not leave multiple candidates without warning.
- After sending, compare the sent message with the intended draft when possible and record any discrepancy in the interaction register. Distinguish draft, sent, delivered, acknowledged and substantively considered states.
- A request to draft is **not** authorization to send. Preserve the separate explicit authorization requirements for sending mail.

**Failure-derived precedent (2026-10-15):** replacing an attachment-bearing draft in a Senate correspondence left an obsolete draft active. The older version was sent without a GitHub URL present only in the newer draft. The operative rule is to eliminate version ambiguity **before** the human chooses Send.

## README topology and maintenance

`README.md` files may exist at meaningful repository and subtree boundaries.
A root README explains the repository as a whole; a nested README explains
only its local scope, conventions, and entry points. Do not duplicate parent
content. Link a nested README to its parent context when one exists, and keep
generated local navigation only inside explicit managed sections.

README prose that carries purpose, public commitments, commands, status, or
other judgment is a maintained derived product: check it against its declared
sources and the executable repository state rather than regenerating it by
template. Mechanical navigation is opt-in and must not overwrite that prose.
See [`docs/readme-topology.md`](../docs/readme-topology.md).

## Stabilisation

- Use the smallest sufficient container: conversation for exploration; issue for memory in tension; source document for stabilized knowledge; commit for durable technical trace. **This sequence describes stabilization level, not Corpus membership:** a materially relevant Issue or Issue comment in a Corpus repository is already Corpus material while still remaining non-canonical, provisional, or unresolved.
- Do not commit, push, publish, send, sign, spend or otherwise stabilize an engaging act without explicit, scoped execution authorization under the External Side-Effect Gate. Preparation, planning, draft approval, urgency, reversibility, or logical obviousness never substitute for that gate.
- A valid ongoing mandate is explicit, scoped authorization: it authorizes ordinary in-scope acts without per-act approval. Require contemporaneous evidence and human validation in proportion to the act's **Measured Risk**: Exposure, propagation, OptionLoss, recovery cost, possible residue, protected interests and uncertainty — not by default for every routine action.
- A blocked tool, access failure or missing evidence is a result to report, never a success to imply.
- **Validate the delivered artifact, not only its pre-transformation source.** Whenever content passes through a renderer, converter, serializer, templating layer, code string, escaping layer, or other transformation before delivery, inspect or mechanically check the final bytes/artifact for semantic and syntactic corruption. A transformation step is part of the system under test, not a transparent pipe. For Markdown with TeX intended for GitHub, prefer `$...$` / `$$...$$`, preserve TeX backslashes through any interpreted string layer (raw strings or explicit escaping), and scan the final artifact for transformation signatures when material (for example dropped backslashes, `{=tex}`, broken math delimiters, or malformed commands).
- Before presenting work as ready, state scope, files affected, checks run, known risks/Exposure, recovery path, unresolved residue and required human validation.

### Prompt GitHub stabilization for significant results

The Principal's instruction of 2026-10-28 establishes this standing, scoped
authorization for routine GitHub stabilization in the Principal's own or
expressly designated repositories: when a task produces a significant local
result, agents MUST preserve it in the appropriate versioned source and push a
small, validated commit to the existing authorized canonical remote branch
promptly. Do not wait for the entire broader task to finish. This authorization
covers only changes already within the active task's scope; it does not
authorize additional implementation or unrelated cleanup. Ordinary repository
CI triggered by a push is included. In active Super Agile, the publication-to-deployment
loop above applies to services and effects covered by an existing deployment mandate;
resolve that mandate and use the authorized route without a new per-act ceremony.
This GitHub stabilization authorization alone does not grant deployment, external
release/promotion, data transfer, messaging, spending or other consequential effects.

A result is significant when it is validated and a successor would reasonably
reuse it, rely on it, or otherwise spend meaningful effort reconstructing it.
Examples include a completed defect correction or implementation slice, a
verified operational finding or decision, reusable documentation or tooling,
and a durable checkpoint or handoff needed to resume unfinished work. A
coherent partial result qualifies. Scratch notes, transient command output,
unverified hypotheses with no durable next-step value, and generated files not
intended as repository sources do not qualify by themselves.

When the threshold is met, agents MUST inspect the worktree, preserve unrelated
changes, stage only mandate-scoped paths, validate the result proportionately,
fetch and reconcile the canonical remote, then commit and push on the existing
authorized branch. Verify that the exact commit is present on the remote and
report its repository, commit, paths, checks, and any unresolved residue. Do
not leave significant work local without either completing this synchronization
or recording the precise technical or authority blocker and a durable resume
point.

This standing authorization does not cover publishing secrets or private
material, moving content across a repository visibility boundary, changing
issue or review state, creating branches, opening pull requests or releases,
force-pushing or rewriting history, changing credentials, or triggering
deployments or other consequential external workflows without applicable authority.
If a push triggers an in-scope Super Agile deployment under an existing mandate,
continue through the deployment and Reality Test. If authority is genuinely absent
or a repository-specific protection requires a separate gate, stop before that
effect and record the precise blocker. Continue to preserve public/private boundaries,
repository-specific rules, the [Optimistic Mainline Governance](../research/optimistic_mainline_governance.md),
and [Agentic Commit Transparency](../research/agentic_commit_transparency.md).

## Delivery policy — Optimistic Locking

**Default: work directly on the canonical mainline. Branch creation requires the Principal's explicit prior authorization. Under Super Agile, that exception is limited to local branches on Fracta2; new noncanonical GitHub branches are prohibited.** A task mandate, repository write access, permission to commit or push, an instruction to be cautious, and an agent's own preference for isolation do **not** constitute authorization to create a branch.

**Do not turn an implementation's configurable workspace boundary into a branch mandate.** When the Principal designates `main` as the working branch, use that branch and its existing checkout as the workspace. A separate worktree, an exclusive checkout, or a non-main branch is optional only when the Principal explicitly chooses it or a concrete technical/provider constraint makes direct-main work impossible; hypothetical isolation benefits do not qualify. Runtime/deployment evidence is not a prerequisite for authorized source work on `main` or a source-level checkpoint. Under active Super Agile, a change intended for an active service is not operationally complete until deployed and confronted with Reality, or an evidenced blocker is recorded in its owning packet. If a host setting is needed to enable a capability, report that exact setting as a deployment boundary without recasting it as a requirement to split the workspace or branch.

- Default to small, atomic, reversible, inspectable commits on the existing canonical branch, within the authorized scope. Use optimistic locking and revision checks to preserve concurrent contributions.
- **Before creating an exceptional branch** (under Super Agile, local to Fracta2 only, including a branch created implicitly by a tool or agent), first provide the Principal with a **specific, reasoned request**: the concrete obstacle to direct-main work, why ordinary fetch/reconcile/stage/commit or a non-branch alternative is insufficient, the expected benefit and risk reduction, intended name and lifespan, integration/cleanup plan, and effect of declining. **Wait for explicit approval of that branch.** Prefer integrating behind existing Feature Flags where possible; approval of a local branch is not permission to push it or expose it publicly. “For safety”, “best practice”, “isolation”, a dirty worktree, a convenient PR workflow, or an automated agent default are not sufficient arguments.
- Materially overlapping edits, uncertain Exposure, destructive changes, outside collaboration, or branch protection may justify **asking** for an exception, but never authorize the agent to grant itself one. When direct-main work truly cannot proceed safely or technically, leave the repository unchanged for that operation and request a decision; do not silently branch as a workaround.
- An authorization is scoped: it covers only the named branch and purpose, not arbitrary additional branches or automatic branch proliferation. Temporary approval does not imply permanent acceptance; merge or otherwise integrate the validated changes into the canonical branch and delete the branch once its purpose is exhausted, after checking for unique unmerged work.
- **Continuous WIP debt reduction (Principal decision, 2026-12-05):** accumulated unpublished work and obsolete worktrees are operational debt. Reconcile the existing `main` checkout frequently, including automatic fast-forward when incoming changes are disjoint from all local modifications. Attribute remaining changes to their owning cognitive packets, validate and publish small coherent increments without waiting for unrelated work, and regenerate derived projections from current sources rather than accumulating stale diffs. Inventory unique commits and uncommitted changes before retiring exhausted worktrees; integrate or preserve unique work and evidence first. An already integrated patch does not need a second merge. Do not treat a dirty checkout alone as grounds for isolation. Track unresolved debt and its concrete blocker in the owning packet; never publish unrelated work blindly.
- **Continuing-necessity gate:** An authorized branch remains legitimate only while the concrete necessity that justified its creation still exists. At each meaningful handoff or completion checkpoint, reassess that necessity; if it has ended, reconcile any unique work or evidence into the canonical Corpus or durable trace, then close related PRs and delete the branch. A stale, abandoned, superseded, or already-integrated branch is not justified merely by its past approval.
- Do not create draft PRs or approval ceremonies as habitual substitutes for progress; observe any actual repository protection and independent human-authorization boundaries.
- Before Git writes, inspect `git status --short --branch`, then run `git fetch origin --prune` and compare with the relevant upstream. Fetch is the read-only freshness check. Use `git pull --ff-only` only for a clean checkout simply behind; never blind-pull across local work. Reconcile concurrent edits without overwriting either contribution, using the smallest authorized means.
- Resolve non-conflicting deltas without needless confirmation. Escalate consequential ambiguity. Never present a reconciliation that might discard content as a bare yes/no: identify exactly what may be lost and how it can be recovered.
- A lightweight, disposable stash or tag may help preserve work before a risky reconciliation when warranted; **it does not authorize a new branch**. Avoid automatic or systematic precautionary machinery.
- Report the active branch, observed baseline, actual verification and remaining divergence after each material integration. A separate branch remains an explicitly approved, justified exception, not the default delivery mechanism.

### Live alpha: incremental reality rather than premature stabilization

A service can be **deployed and reachable** while still being an **alpha**.
Do not infer a stabilized production contract merely from its availability.
For live alpha work, prefer the smallest useful increment that addresses an
observed need, produces a verifiable result, and retains a credible recovery
path. Prefer one current runtime/tool path over speculative compatibility
layers or redundant environments. Version pinning and lockfiles are justified
by a concrete reproducibility, dependency or compatibility requirement, not
by an automatic presumption that every alpha runtime must be frozen.
Inspect the actually available version/tool contract before diagnosing a
compatibility problem. These engineering preferences do not widen mandates,
publication rights, privacy constraints or the Measured Risk ceiling.

## Operational agility, conflicts, and incidents

Move through small, independently verifiable increments. Use the least
ceremonial container that keeps the actual Exposure within mandate: a branch,
review gate, or approval ritual is useful only when it materially improves the
consequence or recovery profile.

Before mutating live or concurrently edited state, re-read the relevant current
state and, where the interface supports it, carry an expected revision or
version. If that precondition no longer holds, do not overwrite blindly:
re-read, reconcile or recalculate, then retry with the smallest sufficient
scope. Report an unresolved conflict rather than manufacturing a false success.

An observed bug or incident takes priority over a new evolution in the same
subsystem. Repository-local instructions define any concrete register and
mechanical gate. In an urgent incident, contain or stabilize first through the
smallest authorized action with a credible recovery path; urgency never widens
mandate, bypasses privacy or security boundaries, or excuses an unreported
change. Preserve enough evidence to record the incident, action, result,
residual risk, and next corrective step immediately afterwards.

## Stigmergic correction

An error detected in work must leave a reusable correction trace: erroneous form, canonical form, scope, reason, date and prevention rule. The trace changes the working terrain for later humans and agents.

### Canonical terminology

- **Archia** is canonical for the traceability layer of acts, mandates, responsibilities, deadlines, evidence and results.
- **Actarchia**, **ActArchia** and **Archiac** are deprecated historical forms. Use them only when documenting a named historical source or migration.

## Read order

1. Read this shared layer (including **Cognitive Packets, Continuations, and Handlers** above).
2. Read the early briefing [`docs/continuations_and_cognitive_packets_for_agents.md`](../docs/continuations_and_cognitive_packets_for_agents.md) if not already known this session.
3. Read the nearest repository-local `AGENTS.md` and any closer scoped instruction.
4. Compose all applicable constraints monotonically; a closer instruction may restrict but never widen inherited authority.
5. Apply the strictest effective constraint on each governed dimension.
6. Consult source documents when an operational rule cannot settle a semantic or institutional question.
7. On any continuation, packet handoff, or `continuation_required` result: load skill `continuation-handling` before inventing a procedure.

## Local specialization contract

A local mandate must declare the repository role, its local risks, its validation commands or evidence, and any stricter authorization gate. Prompts and runtime instructions must remain task-specific; they do not create a second corpus-wide policy.

A local specialization MUST be monotone with respect to its parent configuration. If a local rule appears to require broader authority, that broader authority must come from an explicit valid authority source or mandate; it cannot be manufactured by the local file itself.



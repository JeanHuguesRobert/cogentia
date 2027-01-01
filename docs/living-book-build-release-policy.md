---
title: "Living Book Factory — Build artifacts and frozen releases"
date: "2026-10-27"
status: "working-paper — active operational contract"
author: unknown
affiliation: unknown
last_modified_at: "2026-12-23"
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: 7a99a6a6b79bd158f7eec88e2e64226c5d432e70
  origin_date: "2026-10-27"
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
document_role: "operational"
document_kind: "build-and-release-policy"
language: "en"
license: "CC BY-SA 4.0"
---

# Build artifacts versus frozen editions

**Sources are versioned; working builds expire; frozen editions are releases.**

This is the conventional software delivery model applied without introducing a second storage infrastructure.

## Working builds

- Source of truth: Markdown manuscript, institutional/editorial metadata, assets that are sources, renderers and build configuration in Git.
- Build outputs: `projections/preview.html`, `preview.pdf`, `preview.epub`, `site/book.html`, `book.pdf`, `book.epub`; the current renderer also writes `projections/preview.yml` with hashes, generation time and `frozen: false`.
- Binary working outputs (`projections/preview.pdf`, `preview.epub`, `site/book.pdf`, `book.epub`) MUST NOT enter Git history. The project scaffold provides a local `.gitignore`; a repository containing preexisting projects must apply equivalent scoped patterns at the repository root. Already tracked output files require a **one-time `git rm --cached`**, which preserves the local file.
- A public site may serve current working binaries as deployment products. This does not turn them into frozen editions.
- CI build artifacts may use bounded retention; expiry is a normal lifecycle event. Do not interpret CI upload success as proof of build success: inspect the typed compute receipt and validate the artifacts.
- Never discard original documentary PDFs that belong to the Corpus: this policy addresses precisely the Factory's standard *generated output paths*, not all `*.pdf`.

## Frozen editions

A freeze is a separately authorized editorial act, not a side effect of `render` or an ordinary source push.

1. Resolve a precise immutable source commit and renderer/tool version; inspect the actual edition to freeze.
2. Produce final edition assets (PDF/EPUB/HTML as applicable); validate them; record SHA-256, byte size, provenance and publication state in a small textual freeze manifest.
3. Create a namespaced release tag for the book, e.g. `living-book/capable/2026-11-01-v1`, and a GitHub Release with the binary edition assets. A tag is not enough to retain built assets.
4. Verify attached assets against manifest hashes. Mark and distinguish prerelease from final edition; only record `frozen: true` after accepted freeze. Avoid silently replacing published/frozen assets: publish errata or an explicitly new edition.
5. No routine working build and no `git push` may automatically create a final release. Creating a public release is an external publication boundary requiring the applicable explicit authority.

Versioned sources, tags, small manifests and release asset SHA-256 records enable a later migration off GitHub without new storage now.

### Reader-facing completion (Mémoires n1, 2026-12-25)

The Principal clarified that freezing entails effective public publication. Distinguish the immutable archive, the authoritative registry transition, and reader-facing availability. All three are required before declaring the publishing objective complete. Do not reinterpret a successful registry transaction as proof that the canonical public site has converged.

Reuse this ordered handoff rather than reconstructing it for each issue:

1. Inspect the active selection and identity; review the actual candidate, including the Magazine and Guide/resource coverage. `inspect` reports missing resource-index entries as editorial warnings, not automatic publication. Resolve or explicitly account for omissions; intentional differences may remain. Text markers test visible text, not link destinations: test HTML/EPUB hrefs and the printed PDF URL separately when a link is decisive.
2. Prepare the exact package; retain it across the distinct editorial acceptance boundary. Obtain acceptance for the named candidate. A changed candidate needs its own review. Use the existing `review --expect-manifest-sha256` on the flat package before attaching it to a draft release.
3. Download and compare the draft attachments, publish the release under the precise source tag, then independently read the public release and all assets without authentication. Compare the bytes with the accepted manifest/receipt, including the manifest's own digest. Reconcile existing effects before retrying a failed step.
4. Use the existing registry transition and verify the single successor, then reconcile the live selection and identity, edition index and public navigation. Preserve the frozen tag and assets. Do not render a new candidate just to finish a previously accepted publication. Keep the archived preparation receipt unchanged; the registry records the actual freeze.
5. Follow the ordinary deployment path. Verify the canonical homepage actually links to the frozen archive; follow that link anonymously, check the frozen files and the distinct working edition identity, and test the public surfaces affected by the last editorial change. Record outstanding convergence if the site has not yet caught up. Once verified, retire only redundant temporary staging. A subsequent announcement on a social network is a distinct act; prepare it and record its actual permalink if the Principal publishes it.

Reality Test: [Mémoires n1 — freeze receipt](https://github.com/JeanHuguesRobert/barons-Mariani/issues/185#issuecomment-8064843979), [reader access verification](https://github.com/JeanHuguesRobert/barons-Mariani/issues/185#issuecomment-8067692638). No new release or registry service is required.


### Independent mechanical candidate review (2026-12-23)

The Factory provides a read-only `review` command for isolated `render --final-candidate` output, or a flat frozen release archive. The optional independent review environment is separate from the renderer and production runtime. QR decoding uses a grayscale PDFium bitmap directly in ZXing (with explicit row stride); Pillow is not required. Install the pinned review requirements in a dedicated Python virtual environment (do not change system Python or the Factory's Node dependency closure):

```bash
python3 -m venv "$HOME/.local/venvs/living-book-review"
. "$HOME/.local/venvs/living-book-review/bin/activate"
python -m pip install --only-binary=:all: -r scripts/lib/living-book-factory/review-requirements.txt
node scripts/living-book.js review /path/to/candidate --expect-code 3D9-8AJ-AYZ --expect-text 'a decisive content marker'
python -B scripts/lib/living-book-factory/test-review-candidate.py -v
```

For a flat archive also supply `--expect-manifest-sha256` from independent registry evidence. The command emits a JSON receipt and a nonzero exit on failure. It checks hashes/sizes, dated edition identity, chapter inventory across the three formats, EPUB ZIP/spine, PDF glyph geometry and nonempty text pages, selected repeatable content markers, tract model and both QR codes decoded from rendered PDFs. It does not assert exhaustive semantic parity, complete visual review, archive provenance when no external hash is supplied, editorial acceptance or authority to freeze. It does not mutate the inputs, registry, release or public site. Review the actual pages and the source selection separately. The [PrivAI n1 Reality Test](https://github.com/JeanHuguesRobert/cogentia/issues/274#issuecomment-7989549078) motivated this capability.

### Preparing the freeze package (2026-12-23)

The `prepare-freeze` command consumes an isolated final candidate and its successful independent review receipt. It prepares a new flat directory, without contacting GitHub or the edition registry:

```bash
node scripts/living-book.js review /path/to/candidate --expect-code 3D9-8AJ-AYZ > review.json
node scripts/living-book.js prepare-freeze /path/to/candidate \
  --review review.json --source-repo /path/to/corpus \
  --source-commit "$SOURCE_COMMIT" --factory-commit "$FACTORY_COMMIT" \
  --out /path/to/new-release-package
```

The source commit is checked against every declared input digest. The Factory commit must exist locally; its declaration is not execution attestation. The review receipt must identify the exact render receipt and the reviewed artifact bytes. The assembler captures and verifies those bytes without rerendering, includes the two receipts, and derives the release tag from the existing edition identity and date. By default it exclusively creates the destination and checks the written bytes. With explicit `--resume`, it may reuse an existing directory only when its entire filename inventory and every byte, including the manifest, match the package derived from the supplied candidate, review evidence and Git commits. The receipt reports `reused: true` without rewriting files; a mismatch is a refusal, not an instruction to replace the package. A missing destination is prepared normally. The new manifest has `status: candidate-reviewed`, `frozen: false` and `grants_authority: false`. No publication or registry transition occurs. Mechanical PASS does not substitute for visual or editorial judgment. The review receipt is trusted local evidence, not a signed attestation.

For the routine path, omit `--review` and supply the expected edition code and the exact editorial markers instead. This composes the independent review and preparation without an intermediate manual receipt file:

```bash
node scripts/living-book.js prepare-freeze /path/to/candidate \
  --expect-code 3D9-8AJ-AYZ --expect-text 'a decisive content marker' \
  --source-repo /path/to/corpus --source-commit "$SOURCE_COMMIT" \
  --factory-commit "$FACTORY_COMMIT" --out /path/to/new-release-package --resume
```

A fresh preparation runs mechanical review and embeds its evidence. On `--resume` with an existing package, the embedded receipt is reused only for the exact expected code and ordered list of requested markers, and all candidate and package bytes and source inputs must still match. A changed request fails explicitly rather than weakening checks or silently replacing the package. Explicit `--review` remains supported separately. This composition stops at `PREPARED_NOT_FROZEN`, not editorial acceptance or publication. The local review receipt remains evidence, not a signed attestation.

Qualification ([#274](https://github.com/JeanHuguesRobert/cogentia/issues/274), 2026-12-23): the historical PrivAI candidate yielded ten files and 24 verified source inputs. Independent review of the prepared package and the original frozen archive passed against their respective expected manifest digests without modifying either. A Git-backed synthetic candidate verifies byte-identical repeated preparations, independent flat-package review, refusal of an existing destination without changing it, and refusal without output for failed or incomplete review evidence, changed artifact bytes, or a divergent source commit. The tests run with `python -B scripts/lib/living-book-factory/test-review-candidate.py -v`. This qualifies preparation, not release or publication.

## Edition identity across preparation and freeze (2026-12-04)

Apply the [canonical Living Book decision](https://github.com/JeanHuguesRobert/barons-Mariani/blob/95725d36bac595c47e9359f10902d227924ce0a4/research/livre_vivant.md): assign edition_id and 3Code at creation in preparation, never at render or freeze. Build manifests carry the stable edition reference plus distinct revision/source and artifact hashes. On accepted freeze, verify immutable release evidence, preserve the existing edition_id and 3Code, then atomically record the frozen state, create exactly one successor in preparation with a fresh identity and 3Code, and advance the current-preparation pointer in John's Supabase registry. Use an idempotency key tied to the edition and freeze evidence; reconcile partial external release effects before retry. The PostgreSQL transaction does not imply atomicity across GitHub releases and storage; verify external effects separately. Failed or unauthorized freezes do not advance the pointer. Old links still resolve the frozen edition; a contribution link may separately resolve the current preparation. Existing historical editions must not be reidentified or rewritten. Implementation: #353/#323, first case barons-Mariani#164.

### Synchronize the identity projection (2027-01-01)

The JHN registry is authoritative; `projections/edition-identity.json` is a generated, versioned snapshot, not an independently maintained registry. Before preparing an edition, read the current registry through the existing authenticated connector, then pass the returned JSON rows directly to the Factory (no manual transcription):

```bash
node scripts/living-book.js sync-edition-identity --query
# Execute the emitted read-only query on JHN through the authenticated connector.
# Feed its actual JSON array of rows to the following command:
node scripts/living-book.js sync-edition-identity <project_dir> --check < registry-rows.json
node scripts/living-book.js sync-edition-identity <project_dir> < registry-rows.json
```

The check reports the difference without writing; sync generates the deterministic snapshot and attaches it to the active reader selection, normalizing a misplaced manifest reference without changing the selection's content. No-op reconciliation preserves the original bytes. An inconsistent book or canonical host, ambiguous or missing row, stale revision, or conflicting edition number is not silently reconciled. Edition rollover remains part of the existing freeze reconciliation, not identity creation by the renderer. The current connector is the authority for the observation: the local command does not authenticate a caller-provided JSON file or prove it is fresh. Fracta2 CLI has no direct registry connection configured; an agent can compose the existing authenticated connector read and this local command without a human copying values or a new credential. Historical renders continue to use their pinned snapshot, not a mutable live registry. Recheck the current identity against the registry before publication; sync never creates an edition, changes registry state, or publishes a release.

## Operational rollout / legacy

- For tracked binaries previously committed: stop tracking the known working output paths with `git rm --cached` (no deletion from working tree). This intentionally creates staged deletions and should be committed with the ignore-rule change.
- Existing historical blobs remain in Git. Do not rewrite Git history solely to reclaim speculative space; assess actual measured repository size first.
- A tracked `projections/preview.yml` remains text metadata and may continue to be versioned under current practice; its frequent timestamp-only changes can be revisited with evidence.
- Textual site projections are a separate decision, since the existing site may depend on them being versioned. Do not expand the binary policy into a general deletion or deployment migration.
- Retention and release uploads can reuse the current GitHub Actions infrastructure; add only an explicit, tested release workflow if an edition is about to be frozen.

## Addressable working resources (RT-LBF-003, 2026-11-26)

The working-resource selection is versioned source configuration. HTML
projections and CI caches are disposable build products; retain the exact
source revision, artifact digests and the small release receipt, not a second
editorial archive. The current Barons CI retains its transfer artifacts for
seven days and reuses verified book fingerprints. A complete site manifest
includes inherited files and shared assets. A byte-identical desired tree
returns CURRENT_VERIFIED without copying or switching the site.

On Fracta2, verified active release receipts currently reside outside the
document root in
`/var/lib/cogentia/state/living-book-resource-receipts/<release>/receipt.json`.
The operational record belongs to Operium; the build and release evidence
is traced by [#348](https://github.com/JeanHuguesRobert/cogentia/issues/348).
The Super Agile regime favors forward correction, not routine rollback
rituals; it does not erase frozen editions or unique source evidence.
The existing explicit activation boundary remains until the administrative
mandate is effectively admitted.

# Living Book Factory — site surfaces

Single source for shared homepage, navigation and participation renderers.
A consumer project keeps its manifest, public source documents, editorial
configuration and generated static pages in its own repository.

`node scripts/living-book.js render-site <project_dir> [--check]` invokes
the dependency-light Python renderer. Python 3 and PyYAML are required for
participation. Direct invocation of `render-site.py` is also supported for
consumers using the site layer without the Node rendering dependencies.

- `site/homepage.json`, schema `living-book-homepage/v2`: declared name,
  origin, navigation, footer, optional orientation and detail pages.
  `navigation_only: true` preserves an existing authored homepage; only
  the explicitly declared principal menus are projected. An independently declared `assistant` page and its stylesheet may also be generated without replacing the authored home. The compact declaration `"assistant": {"source_manifest": "living-book.yml"}` derives the prompt from the existing book identity and situated navigation contract; use it for an enrolled situated book, verify the routes before publication. Explicit editorial assistant content remains supported. An explicit `"guide_client": "factory"` projects the common offline-buildable client snapshot into `guide.js`; custom clients remain untouched by default. `render-site --check` detects drift.
- `site/participation.json`, schema `living-book.participation/v1`:
  references the manifest, optional institutional information, optional
  contribution categories/targets and additional reader-facing sections.
  Identity, publisher, editorial director and licence are read from
  `living-book.yml`. The
  contribution form prepares a local draft, with no automatic submission.
  The common cooperation section exposes discovery, contribution, encounters,
  cooperation and transmission. Optional `contact_email` is an explicitly
  declared editorial address; it enables an ordinary email or locally composed
  mailto draft with manual copy fallback, without a GitHub account. Without
  this field, no address or email transport is invented. A meeting request
  is optional and does not authorize onward sharing of contact details.
- `render-site.py` runs participation before navigation; `--check`
  verifies committed projections without writing them.
- No deployment, freezing or modification of historical book files is
  performed by these components.

Cogentia and Capable are the first consumers. Cogentia retains its distinct
launch homepage and the future experimenter path; Capable retains its
declared political/editorial extensions. External consumers should use an
explicit immutable Factory revision, not a local copy of these modules.


## Audience (optional)

A homepage may declare `"audience": {"source_manifest": "living-book.yml"}`
(or `living-book.yml`). The manifest owns `book.id`, `book.canonical_host`
and `book.target_audience` (string or list). The Factory projects a neutral
readership description, an observation section and ordinary copy/native-share
controls for the canonical book URL. It never sends a share automatically,
counts a share initiation as reception, or inserts a tracking identifier.

The independently refreshed same-origin `/.well-known/living-book-audience.json`
uses `living-book.audience/v1`: `book_id`, `canonical_url`, `state` (`observed`
or `partial`), `generated_at`, `observed_from`, `observed_until`, and `counts`
with nonnegative integer `pages`, `pdf`, `epub`. The counts are HTTP requests
rather than unique readers or completed downloads. Unknown, mismatched,
unavailable or stale data is not displayed as zero. The observation file does
not belong in an immutable book release or in the editorial manifest.

## Editorial navigation

`render-editorial-index.py` projects an ordered, already admitted editorial
selection into a named HTML region. Consumers supply titles and site-relative
routes, together with the actual rendered target pages. The same primitive
supports chapters, magazines, cases, annexes and independently addressable
resources, at the site root or in nested pages. The stable source anchor is
derived from the corpus-relative Markdown path, not its title or position.
An absent or duplicate target is a build error; authored text and historical
archives outside the managed region are preserved. The function is pure:
editorial selection and release assembly remain the responsibility of the
consumer. No extra source list, network lookup, deployment or freeze.


`project_declared_indexes` accepts `living-book.editorial-indexes/v1` with
an ordered `indexes` array. Each entry declares `page`, `section`
(chapters, magazine, cases or annexes), `target` (reader or resource),
`region`, `heading`, and `list_id`. Reader targets also declare the
site-relative `reader`; resource targets use the verified source-to-route
map. Optional `exclude_prefixes` selects out an explicitly separate archive.
The adapter passes normalized sources from the existing selection, not a
second article list. Missing targets fail before publication. Authored detail
pages can reserve regions via `editorial_index_regions` in homepage.json;
the release adapter fills them after the reader/resources are rendered.

For integrated `book.html` readers, `render-site.py` invokes
`render-reader-indexes.py` after the reader has been rendered. The adapter
uses the manifest's existing unfrozen selection and public source titles;
it checks the actual reader anchors, independent of chapter positions or
edition registration. For staged composition, pass `--site-dir` to the
adapter to update the staging tree, not the source site. The common reader
emits stable source anchors for explicitly selected public documents, even
before an edition receives its registered identity. Legacy candidate readers
and autonomous resource indexes remain composed by their release adapters.

## Campaign bindings (optional)

`projections/campaign-bindings.json` (`living-book.campaign-bindings/v1`)
associates the book with an ordered set of public campaign UUIDs in a single
explicit corpus-relative `living-book.campaign-catalog/v1` snapshot. Several
books may select the same campaign without copying its description or missions.
Groups and navigation are book-local; the service remains authoritative for
campaigns, missions, incarnations and contributions. The catalog is editorial
material, not a registrar or live count. The renderer validates identities,
refuses unknown/duplicate relations, escapes catalog text, and fills the single
`<!-- living-book:campaigns -->` marker in the project's authored
`projections/campaigns.template.html`, producing only `site/campaigns.html` or
`web/campaigns.html`. No HTTP request or write to the contributive service is
performed. A mission link selects its exact service UUID; opening it does not
issue a copy. Campaign association does not establish copy-level provenance or
editorial integration; the existing contributive biography bindings remain
separate. `render-site --check` detects stale derived pages.

Optional `presentations` in the binding is keyed by selected campaign UUID;
entries allow `title`, `intro`, and `missions` (mission UUID → optional
`title` and `intro`). This is situated editorial judgment, not a change to
service identity, canonical goal or instructions. The canonical description
remains visible, as does the common title when a local title differs. A
variant cannot target an unrelated campaign or mission. Ordinary first
drafts may be delegated under the book editor's existing authority; record
actual human review separately from agent drafting and retain versioned
corrections. The renderer confers no editorial authority.

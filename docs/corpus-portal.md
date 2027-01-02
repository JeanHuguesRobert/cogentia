---
title: Corpus Portal — shared human and machine discovery
description: Operational contract for the dynamic public Corpus portal, document metadata and search-engine discovery.
language: en
author: unknown
affiliation: unknown
license: unknown
status: working-paper
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
document_role: operational
document_kind: configuration-contract
visibility: public
lifecycle_state: working
date: 2026-12-21
last_modified_at: 2026-12-26
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/corpus-portal.md
---

# Corpus Portal

The portal is a projection of the public, locally published Living Corpus, not a second corpus or a separate website for agents. See [Knowledge Mesh](knowledge_mesh.md), [Corpus definition](../research/cogentia_commons_living_corpus.md) and [the public orientation map](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md).

## Scope and architectural boundary

This is the public, anonymous HTTP realization of the [Corpus Navigator Contract](cogentia-corpus-navigator-contract.md), not a public shell, Git server, private MCP gateway or general-purpose web host. Cogentia owns admission, representations, references and semantic navigation. Operium owns the node deployment, origin attestation timer, public edge and monitoring: [deployment runbook](https://github.com/JeanHuguesRobert/operium/blob/main/docs/corpus-file-browser-deployment.md).

The logical identity of a resource is repository + path, optionally qualified by a commit. Its documentary authority is Git; its retrieval location is the FractaNode. The public browser reads regular Git blobs directly from the locally available published branch. No build of a duplicate site, inference call or per-request GitHub HTTP call is needed. The search backend is the existing local public Context Gateway. The HTTP surface does not yet expose GitHub issues, pull requests, arbitrary commit history or external documents.

## Admission and revocation

1. Load the canonical registry and select public repositories with compatible repository visibility/privacy policy and full public presence. The checkout must match its declared and independently attested GitHub origin.
2. Require fresh operator-side provider evidence: schema `cogentia.public-origins/v1`, verified timestamp and repository-to-origin map. Actual GitHub repository visibility must be public and private=false. Default maximum age is 24 hours; future/invalid/stale evidence is rejected. Operium refreshes it hourly, outside HTTP requests.
3. Read the configured branch at `refs/remotes/origin/<branch>`. Local unpushed commits, worktree files, unregistered repositories, Git internals, symlinks and submodules are not served. Registry and admission are checked again on requests, so local policy revocation takes effect without a restart; provider changes depend on fresh attestation.
4. Apply the public manifest's top-level metadata checks to Markdown frontmatter, YAML and JSON: nonpublic visibility/privacy/confidentiality, restricted public presence, explicit public:false or published:false exclude a file. Malformed candidate metadata and metadata-bearing files above 4 MiB are excluded. Files without such metadata in an admitted public Git tree may be served; this is not a content-classification or secret-scanning service.
5. Serve admitted files up to 32 MiB; cache manifests by published revision. Directory dates reflect currently admitted descendants only.

### Existence, content admission and future authenticated views

The Principal clarified on 2026-12-21 that a private repository's name may be disclosed without disclosing its contents. The existing registry expresses this distinction through visibility and public_presence: a private stub may be named in structural public projections, whereas hidden entries are omitted. Stub rows do not expose document counts, branch/path details, private concepts or document links. This is not a content grant. A document's metadata may narrow its repository's visibility but cannot widen it. Public generated files always use a public projection even when an operator requests a private read view.

The anonymous File Browser continues to admit only independently attested public repositories. A future authenticated surface must derive an effective principal, authorized repository/resource scope and permitted representations server-side from an explicit grant; never from an HTTP format/view parameter or the existence of a repository stub. Authentication is not itself authorization. Reapply admission to the resolved blob, directory, search result, concept, link and every derived projection. Bind caches and provenance to the effective access scope; do not share authenticated responses through public caches, robots, sitemap, public LLM fan-out or aggregate public projections. Distinguish authenticated denial and anonymous non-disclosure in the future contract without exposing hidden names. Re-evaluate the registry presence policy if private existence itself becomes sensitive. No authenticated browser endpoint is introduced by this increment.

Private, unadmitted and nonexistent paths use the same generic 404. Missing/stale evidence may make service unavailable (503). This boundary is distinct from SEO and internal RAG selection. The old internal filesystem plugin is not the public reader.

## HTTP contract

Only GET and HEAD are accepted; HEAD omits the body. Public base: [corpus.fractavolta.com](https://corpus.fractavolta.com/). Percent-encode path segments individually, use a trailing slash for directories and exact case for local repository/path names.

| Route | Representations and contract |
| --- | --- |
| `/` | HTML portal; format=markdown or llm for text; format=json for model and repository inventory |
| `/graph` | Live resident ER projection, HTML, Markdown/LLM and JSON; only public entities and relations in the node’s admitted Corpus. |
| `/concepts` | HTML, Markdown/LLM, JSON: selected canonical concepts, aliases and repository indexes |
| `/livres-vivants` | HTML, Markdown/LLM, JSON: public book catalogue, sources and available guides/contribution links |
| `/contribuer` | HTML, Markdown/LLM, JSON: existing channels, not a submission API |
| `/search?q=...` | HTML, Markdown/LLM, JSON: bounded public keyword results; omitted q shows search entry |
| `/<repo>/[directory/]` | HTML listing or JSON inventory, including sizes and modifiedAt; current implementation also falls back to HTML for other accepted format values |
| `/<repo>/<file>` | HTML reading view, exact raw bytes, JSON metadata, Markdown/LLM adapted text |
| `/<repo>/<file.md>?view=backlinks` | HTML, Markdown/LLM, JSON: reverse links from admitted published Markdown at the current repository revisions; no RAW |
| `/llms.txt` and `/llms-full.txt` | Adapted plain text by default (including format=html); format=markdown for text/markdown; format=raw for original projection; format=json for metadata |
| `/robots.txt` | Plain text crawler policy and configured sitemap URL |
| `/sitemap.xml` | XML of selected indexable current public pages; requires public base |
| `/health` | JSON service, node, admitted repository count and ok; 503 if unavailable/no admitted repositories |

Supported format values: html (default), markdown (text/markdown), llm (adapted text/plain), json, raw. The format parameter, not Accept negotiation, selects representations today. Special routes keep their fixed media types. Per-repository llms.txt and llms-full.txt default to adapted text. Binary files are served as bytes outside JSON; unsafe HTML/SVG are not executed as active pages. JSON for files is metadata, including source identity, revision, blob, byte size, SHA-256, canonical source and representation links, not a duplicate of the document body. RAW is not defined for derived portal/catalogue/search pages (400).

HTTP status: 200 success; 304 matching representation ETag (If-None-Match); 308 directory/trailing-slash normalization; 400 unsupported format, invalid search query or unavailable derived RAW; 404 malformed/denied/absent path or unsupported file revision; 405 other methods (Allow: GET, HEAD); 413 admitted resource beyond serving bound; 503 temporary unavailability, missing public base for sitemap, stale origin evidence or unavailable search. Errors are safe plain text, not the full Navigator structured-error API. No range, cursor, Accept or user-agent-dependent negotiation is implemented. Repository directory inventories are not paginated.

Responses use no-cache, nosniff, no-referrer and a sandbox CSP, with same-origin form submission only for the portal/search. Git provenance is exposed through Link rel=via and metadata canonical; the local SEO canonical is separate. ETag identifies a representation, not a Git blob; X-Corpus-Revision, X-Corpus-Blob and metadata sha256 convey source identity where available. Non-selected and technical representations carry noindex, follow, not an access prohibition.

## Local reference resolution and historical precision

The shared resolver in scripts/lib/corpus-reference-resolver.js recognizes repository roots, blob/tree/raw URLs on github.com and raw.githubusercontent.com. It resolves only a target admitted and present in the node's published manifest, using the configured branch or a proven commit. HTML links display the local path and the original GitHub reference; adapted text appends a local-to-canonical provenance map. The original source is unchanged in RAW. Fragments are preserved literally (GitHub line anchors are not necessarily local heading anchors). Unsupported branches, non-file references, missing paths, external resources and unresolved URLs remain explicit original references; never substitute unrelated or latest content.

For a file, rev=<full lowercase Git commit SHA> allows the current commit or a proven ancestor only when its path/mode/blob exactly matches the currently admitted file. Older directories are not browsable; no arbitrary historical content is disclosed. Extra ancestry probes during one render are bounded at 32 distinct pins. The canonical source may thus identify a historical commit whose bytes remain current. For stable citations of a changed historical file, use GitHub; the browser is not a full Git history mirror.

The root LLM projections reuse one existing global published fan-out (prefer Cogentia, then another admitted generated projection), not twenty copies. The guide adds a current local inventory and navigation links; the raw projection preserves the selected original. If absent, the root guide can fall back to a minimal inventory while full text is unavailable. The registry's public_corpus_portal declaration is consumed by the ordinary static projection generator; published fan-out convergence is distinct from the dynamic guide.

### WikiRennaissance: BackLinks (CPS #389)

The current Markdown reading page exposes a BackLinks link; a frontmatter title also links to that view, as in WardWiki. JSON metadata exposes the same navigation URL. The derived view inverts explicit inline Markdown document links using the existing Knowledge Mesh extractor and public reference resolver; generated navigation documents, managed auto-blocks, self-links, duplicate edges and non-admitted endpoints are excluded. It neither edits the source nor changes RAW. No new database, LLM or JavaScript is needed. This first graph concerns current admitted `.md` files, not historical revision queries, lexical mentions, tags or inferred semantic relations.

The disposable reverse index retains only extracted source rows and incoming edges in memory. Repository revisions key the extraction cache, so a change reuses unchanged source rows but resolves the links against the current admitted manifests. A concurrent snapshot change is retried once; inconsistent pins never produce a successful result. JSON includes the exact observed repository pins, source revisions, graph counts and links. The view is a non-indexable navigation projection, not a separate documentary source.

### Situated documentary graphs (CPS #389 / #274)

The existing situated Living Book page and analytical index link to `/livres-vivants/<id>/graph` (HTML, Markdown/LLM, JSON). This is a projection of the very same reverse index, not a separately extracted graph or an edition artifact. Its members are the admitted `.md` files of the book's existing declared selection and associated sources; other admitted Markdown endpoints are included only as boundary nodes. Relations distinguish internal, incoming and outgoing links. A file in a different repository may be a member if the selection explicitly associates it. JSON preserves membership, role, direction and the observed source revisions; the selection scope revision and member revisions must agree with the shared graph. Reading links pin the observed version, with a separate current BackLinks navigation link. The projection is not a lexical or semantic index and does not change frozen editions.

### Cross-book lexical navigation (CPS #389)

The Concepts catalogue exposes global lexical keys from the existing verified analytical-index generation (`index-global.json`). A key URL `/concepts?key=<key-id>` links its declared forms and registry declarations to exact line locations in the enrolled Living Books. Registered and shared keys are linked from each book's analytical index; local keys remain local. The projection uses one generation, verifies current scope and input digests, and distinguishes a missing occurrence from an excluded key or an unavailable/stale book index. Counts deduplicate identical document/line pairs across books. No candidates or inferred synonyms are exposed. A separate link widens the search to the general Corpus; the cross-book view itself does not claim exhaustive Corpus coverage. No new index or edition is generated.

The explicit expansion `&scope=corpus` examines the admitted current Markdown files of the public Corpus for one retained global key. It uses the same visible-line and lexical matching primitives as the analytical indexes, excludes managed auto-blocks and generated navigation catalogues, and preserves original line numbers. It streams the existing published snapshots, counts all matching lines, and returns document-level backlinks with up to three exact line witnesses per document. A single disposable result keyed by the verified generation and repository pins serves pagination (100 documents per page); changed pins invalidate it. Coverage, including any repository exceeding existing snapshot bounds, is explicit. No bulk text cache or new persistent index is created. The situated index remains the default navigation surface.

### Tags and Boolean selectors (CPS #389)

`/tags` is the first consumer of `@inseme/labels` (Inseme, `packages/labels`). It projects explicit frontmatter `tags` lists from the existing admitted published metadata inventory, without creating an assignment store or a tag registry. `/tags?book=<id>` restricts the universe to the existing declared sources of a Living Book. The selector language accepts implicit/explicit AND, OR, NOT, parentheses and quoted multiword IDs. The text, canonical structural tree and compiled predicate come from the same package. A document with absent or invalid assignment metadata is outside this pilot's known-assignment universe; the counts distinguish these states, including for NOT. A declared empty array is a known empty set. Case/NFC normalization is shared; no slug-based synonym inference.

The native GET interface has a scope selector, editable text, a visual nested-group projection and facet links that compose the current tree with a tag (select, AND, OR, NOT). Document tags lead back to the filter; book pages link the situated variant. Facet counts are current matches / total for the known scope, with the first 30 facets and 100 documents per page. Markdown and JSON share the same result and pins. No browser script or second evaluator is needed. A fully editable recursive graphical group builder is a possible subsequent shared UI component, not implemented in this increment.

## First breadth increment (CPS #386–390)

- Directory inventories expose file sizes and UTC last-modification dates from the first-parent published Git history. Directory dates are the latest known date among currently visible descendant files, not private or deleted entries. Dates are cached in memory by published revision and absent if history is unavailable.
- Root HTML, Markdown and JSON share a portal model. Six editorial paths link to existing admitted sources, not newly duplicated summaries. The full public repository inventory remains available.
- The public manifest extracts a bounded set of existing frontmatter fields once per Git revision. Document HTML uses title, description, language, status, licence, source and modification date when present; JSON exposes these same fields. Raw bytes remain unchanged.
- The public base URL comes from CORPUS_PUBLIC_BASE_URL (HTTPS origin only); the first Fracta2 CLI instance has its established corpus.fractavolta.com default. No request Host header determines canonical links. Other nodes may explicitly configure their own origin.
- The document's exact Git revision/source is preserved in the Link via relation and JSON canonical field; seoCanonical is the local preferred reading URL, not a replacement of documentary provenance. HTML exposes alternate Markdown and JSON links. Markdown is also available as format=markdown, retaining format=llm for compatibility. No request uses an LLM.
- A single public indexability predicate serves both HTML and the dynamic XML sitemap. Public Markdown requires explicit public visibility, title, description and source/index/trail role. Active documents and working sources of substantive documentary kind (research-paper, research, doctrine, proposal or a qualified -proposal kind) are eligible. Selected portal pivots may also be working or adapted orientation documents. Explicit noindex or seo_index:false wins. Exclude archive/build/test/generated/site paths, external/other-document canonical declarations and technical representations from SEO; projects/ alone is not an exclusion. This is a selective public discovery policy, separate from the internal Cogentia retrieval index and from permission to read. A working document remains labelled as such; publication maturity is not a discovery gate for substantive public sources. The sitemap uses only admitted current Git objects and actual document modification dates when available.
- Noindex, follow on raw, JSON, Markdown, non-selected files, directory inventories and historical revisions; robots.txt continues to allow crawling and announces the sitemap. No user-agent discrimination. Search Console declaration has been reported by the Principal; actual indexing remains unverified.

## Knowledge navigation (CPS #389)

- /concepts: published seed-doctrine/alias projection from llms.txt and links to existing public concept indexes. No new taxonomy. Only references resolvable by the public Git reader are included.
- /livres-vivants: join the published Living Book publication profiles and Operium's public-web published_books; use existing book manifests, guides or README metadata. Display both public publication and locally browsable project source. No network request per catalogue page.
- /search?q=...: existing local Context Gateway public keyword search, not an LLM call or a new search index. The endpoint accepts at most 160 characters and 4 concurrent backend requests, uses a fixed loopback origin (CORPUS_PUBLIC_SEARCH_URL, default 127.0.0.1:8790), 5-second timeout and public entry only. Reject nonpublic backend responses. Re-admit each hit against the current published manifest; deduplicate documents, return at most 15. Titles, descriptions and canonical links are taken from the current public inventory, not stale index snippets. Ranking is relative to the existing index's freshness.
- All three navigation surfaces offer HTML, Markdown and JSON; search queries are noindex. The two catalogues have stable canonical URLs and appear in the dynamic sitemap. The search form is a normal GET form, with same-origin form submission enabled only on the portal and search pages; all repository content remains inert.

## Contribution paths

/contribuer projects the existing public contact section and the contribution pages of published Living Books. A book link is included only when its published Git source includes site/contribuer.html. The same links are exposed in the book catalogue, Markdown and JSON. No new intake, submission or account system. The first 13 book channels were verified with ordinary public HTTPS GET (all 200) on 2026-12-21.

## Search engine enrolment and reality evidence

The root robots.txt already announces the sitemap. For a Google Search Console property, prefer the existing verified fractavolta.com domain property if available; otherwise add corpus.fractavolta.com as a domain property or https://corpus.fractavolta.com/ as a URL-prefix property. Complete the provider's ownership verification with its actual token, then submit https://corpus.fractavolta.com/sitemap.xml under Sitemaps and inspect the home URL. Never create an invented verification token or report indexation solely from HTTP availability. The domain and subdomain had no visible google-site-verification TXT records at observation on 2026-12-21; this does not establish whether an account owns a property by another method. The Principal confirmed on 2026-12-21 that the declaration was completed. No account access or submission was performed by the documenting agent; property scope, sitemap processing and indexation remain to be inspected.

Live navigation increment independently verified from ThinkPad on 2026-12-21: 18 concepts, eight indexes, 15 books, ten keyword-search results for Potentics, all via ordinary anonymous HTTPS. Chromium browser on Fracta2 completed the home search form and opened What is Potentics? with no logged browser errors. The contribution increment was verified on a temporary Fracta2 instance: 13 channels and 51 sitemap URLs (all HTTP 200, indexable, self-canonical); subsequent public checks confirmed 51 URLs and the live contribution route. ChatGPT's Web retrieval still reports the domain inaccessible; do not infer a general outage from this one client. Search engine indexing and unassisted human usability remain unobserved.

## Discoverability observatory (CPS #391)

The browser accumulates completed HTTP requests by UTC day and fixed categories: method, response status family, representation, route class, self-declared crawler family and coarse referral class. Health requests are excluded. There are no raw IP addresses, cookies, user-agent strings, search terms, arbitrary request paths, referrer URLs or individual visit records in this state. These counts describe requests, not unique visitors or authenticated crawler identity. Synthetic test user agents are classified separately; an ordinary probe without an explicit synthetic identifier may remain unclassified.

Document-level increment (2026-12-26): successful GETs of admitted public Git
resources also contribute to an optional per-day `documents` aggregate in the
same v1 file. It counts canonical path keys, not raw request URLs or queries;
128 distinct keys per UTC day (maximum 180 characters each), with overflow
counted separately. Earlier days without this field have unknown document-level
evidence. Counts for tracked keys are exact, but if overflow is nonzero they
are not an exhaustive popularity ranking. No individual request histories.
The existing weekly reader continues to use the original fixed categories.

Production default: discovery-counts.json alongside the existing origin attestation (port 8799). Override with CORPUS_DISCOVERY_STATE. Temporary test instances using an ephemeral port do not share production counters. The file is owner-only (0600), atomically replaced every minute when dirty and on graceful shutdown, with a rolling 30 UTC day window in the report and on write. Abrupt termination can lose the latest unflushed counts. Observation errors do not stop document service. No public analytics endpoint.

Read-only local report:

    node scripts/corpus-file-browser.js --discovery-report

Optional explicit file path as the next argument. The report requires an existing aggregate file; it does not invent a zero-traffic baseline. The weekly consolidator now consumes this state through the same bounded reader in scripts/lib/corpus-discovery-weekly.js. Its previous complete UTC-week aggregate and latest known public-web snapshot are added to both digests. The v1 counters establish observed dates, not uninterrupted coverage; missing days and unverified external evidence remain unknown. No forced regeneration of an already completed week or new timer. First production consumption is still to be verified. See the [weekly review contract](sunday-consolidation-master-plan.md#discoverability-review--planned-integration). Search Console remains the independent source of indexation evidence; the Principal reports having completed the declaration on 2026-12-21 (account and sitemap status not independently inspected).

## Embedded host experiment — 2026-12-26

The public Corpus surface can run in the existing MCP Node process, on a
separate loopback listener, when `COGENTIA_CORPUS_EMBEDDED_PORT` is explicitly
configured. Default: disabled. The listener starts a lightweight worker thread;
its document reader, navigation and renderer load on the first request. The
worker has a separate event loop for synchronous Git work, bounded connections
and a bounded V8 heap, not a separate Unix security identity. It receives only
explicit Corpus configuration and selected ordinary environment variables.
Requests cannot fall through to MCP or choose a worker entrypoint. A bind or
initialization failure must not stop MCP. Both standalone and embedded modes
use the same HTTP implementation and public origin attestation.

Use a different loopback port and no production discovery-counter writer while
qualifying the candidate alongside the standalone instance. Transfer ownership
of the aggregate file once, after flushing the previous writer. Keep the
public origin and URL contract unchanged. Operium owns the authorized activation,
edge cutover, verification and retirement of the standalone unit. Worker
threads retain separate JS heaps; measure resource costs rather than assuming
a full standalone RSS saving. See Operium #87 and Cogentia #388. This experiment
is not an assertion that the production MCP process has loaded the feature.

## Observed deployment state — 2026-12-21

Fracta2 HTTPS is active, with 20 admitted repositories and 51 sitemap URLs at the documentation audit. The production process restarted at 06:32 UTC; the first durable aggregate at 06:33 UTC contained 119 completed requests, including 100 with a self-declared GPTBot user agent (not verified identity), 12 other claimed crawler requests and 7 unclassified. No 5xx in that snapshot. Counts include operational probes and are not unique people. This is a dated observation, not a standing service guarantee.

All 15 Living Book project/working-home sources now link to the portal; their publication convergence was not yet observed in the last live checks. The LLM generator and registry declaration are published, but the inspected raw fan-out projections have not converged. The Operium source monitoring profile is ahead of the installed ONA release; its last persisted scheduled report does not yet include Corpus checks. Use CPS and the deployment runbook for reconciliation, not a second inventory.

## Remaining work

Expand the existing concept and alias projections as needed, and add richer reading trails and verified contribution channels without duplicating their editorial sources. The public profile contact section is linked from the portal. Validate independent human and machine discovery, share previews and search-engine crawl/index evidence. Check the existing ONA runtime's supervision convergence separately from source publication.

Implementation: scripts/lib/corpus-file-browser.js, corpus-file-browser-http.js, corpus-reference-resolver.js, corpus-portal.js, corpus-portal-navigation.js and corpus-discovery-observer.js; CLI scripts/corpus-file-browser.js. [Master CPS #382](https://github.com/JeanHuguesRobert/cogentia/issues/382); #383 (reader), #385 (references), #386 (portal), #387 (metadata), #388 (SEO), #389 (navigation), #390 (Reality Tests), #391 (observation), #392 (documentation). See [visitor guide](corpus-portal-quickstart.md) and [weekly consolidation](sunday-consolidation-master-plan.md#discoverability-review--planned-integration).


### Published-source LLM fan-out (2026-12-21)

The shared navigation renderer now supports a read-only published mode: node scripts/cogentia.js emit-static --published --json. It requires the public origin attestation, a registry byte-identical to its published Git object, and reads only admitted blobs at pinned branch revisions. The plan reports source pins and output hashes; no worktree writes. The existing renderer remains shared with the legacy local projection command. Publishing and reconciling the exact two generated files is a separate scoped Git operation. The weekly consolidation now uses a read-only published projection check: it records the expected output hashes and the repository pairs still awaiting publication. It does not write public LLM copies. Its public digest observes published commit refs, not local HEAD. The private projection retains workspace inputs. A missing/stale attestation or unpublished registry is not a reason to fall back to WIP-derived public content.


### Published structural projections (2026-12-21)

Use the existing CLI `corpus commit-generated --published-structure --json` to plan public `research/corpus-status.md` and the registry's `research/documents.md`. It shares the inventory and structural renderers with local convergence, but reads admitted regular Git blobs through a bounded batched snapshot, uses pinned Git history and published producer manifests, and includes only the existence of a private stub. No public document content is sourced from a worktree. The plan includes all source revision pins, candidate hashes and cleanability. After reviewing it, `--apply --plan-sha256 <hash>` commits exact scoped blobs without pushing. The same pinned Git checks as backlink promotion apply. The plan will not create missing status surfaces. Existing authored text outside the six generated status blocks and generated date fields must match exactly; historical templates may omit the concept graph. A dirty catalogue is not automatically disposable merely because it has generator headers. Verify remote publication and served RAW bytes before reconciling local generated files. On registry profiles declaring `public_corpus_portal`, normal Working Corpus convergence skips these two public structural outputs; `--working-structure` explicitly opts into the legacy local preview. The private status remains a local convergence target.

### Published backlink convergence (2026-12-22)

On an enrolled public portal profile, ordinary Working Corpus convergence no longer rewrites public backlink blocks. The explicit local preview flag is --working-backlinks; --create-backlinks remains an explicit local generation request.

Use the existing command:

    node scripts/cogentia.js corpus commit-generated --published-backlinks --json

Without a receipt it computes existing backlink blocks from the admitted pinned public Git graph, including corrected titles, duplicate removal and absent edges, never from worktree source text. It does not create new blocks. Exact authored bytes outside the canonical block remain unchanged. Ambiguous block grammar or unrenderable rows defer the target. An explicit --repo limits target scope; evidence remains cross-repository. The former --receipt mode remains available for recovering historical generated additions. Reviewed --apply --plan-sha256 commits exact blobs without pushing, through the same optimistic publication path as structural projections. Only reconcile clean or already equivalent working copies after verifying the published and served bytes; preserve mixed worktree edits.

### Actualité documentaire et recherche littérale publique (2026-12-27)

La recherche par mots-clés conserve le Context Gateway, complété par des correspondances littérales dans les Markdown publiés et les noms de ressources documentaires admises. La sélection est bornée en temps et en nombre ; chaque résultat est réadmis sur la révision publique courante, sans recopier de fragments du moteur. Le complément ne reconstruit pas l'index de travail ni ses embeddings ; une actualisation de cet index refusée pour checkout documentaire sale reste un problème distinct.

`/nouveautes` (HTML, Markdown, JSON) présente jusqu'à 40 documents publics récemment modifiés, selon les dates Git et une sélection de rôles documentaires, sans assimiler une modification à une validation. Les fichiers d'index, projections techniques, archives et tests sont écartés. Le parcours de découverte ne crée pas de deuxième registre d'actualités.

Le catalogue des Livres Vivants reconnaît les deux noms de manifeste existants et les surfaces `web` de DIASPORA. Les liens de contribution demeurent issus des fichiers effectivement admis et du profil public.

### Carnets du baron Mariani — fonds documentaire et parcours (2026-12-28)

Le portail projette le premier maillage des articles conservés par Ubikia, sans seconde base ni requête vers Substack. Le guide éditorial `ubikia/research/trails/carnets.md` relève du mécanisme existant des Trails du Knowledge Mesh. Le registre de navigation et le registre des apparitions d'Ubikia restent les sources des observations et des snapshots. Les deux articles isolés dans le premier graphe restent accessibles dans le catalogue et le guide ; ils ne sont pas reliés mécaniquement.

La route `/carnets` reprend le modèle HTML/Markdown/JSON des catalogues existants. `/carnets?format=json` expose les identifiants, permaliens, dates d'observation, empreintes et arcs effectivement constatés, ainsi que la provenance Git du graphe ; aucune projection des préparations, brouillons, propositions non réalisées ou candidats de provenance. `/carnets?article=substack%3A231162851&format=json` retourne le dernier snapshot public conservé de cet article, en HTML **comme donnée JSON**, son empreinte, sa preuve, la provenance du registre et ses relations. Aucun HTML Substack n'est exécuté par le portail. Le graphe et le snapshot sélectionné doivent correspondre à la même révision publique admise d'Ubikia et à la même empreinte du texte. La date de publication initiale et l'identité restent distinctes de la date de capture et des révisions. Les versions antérieures restent dans le registre souverain, sans nouvelle route historique générale. Les dates attestent les observations enregistrées, pas une vérification en temps réel des services externes.

Les liens du portail, de llms.txt et du sitemap sont conditionnés à l'admission des trois ressources Git. Les mêmes représentations sont accessibles aux humains et agents, sans authentification ni discrimination par user-agent. Les limites de taille des registres, de nombre d'articles et de relations sont explicites ; aucun nouveau moteur de recherche. L'édition demeure dans Ubikia / Navigation Assistant, hors du portail en lecture seule. CPS #389 et Ubikia #45.

## Live ER graph (#402)

`public_visibility` is a three-valued attribute of entities and relations:
`yes`, `no`, `unknown`. A public source is sufficient evidence of publicity;
no new approval procedure is imposed. A private source is `no`, unresolved
visibility is `unknown`. The latter is not a permanent privacy classification.
The epistemic status of a relation (declared, observed, candidate) remains
independent: a public hypothesis can be public. The visibility of a composed
relation cannot exceed its source and endpoints. The Navigator's local
conversation and tab-memory representations are not public.

`/graph?format=json` reads the existing anonymous resident work-graph endpoint
on the node's existing loopback daemon, and intersects the result with the
Portal's current admitted repository origins. No second database, inference,
publication review, or per-request GitHub call is added. A local Corpus
instance naturally exposes its own situated view. The public view contains
only `yes` entities and relations between included entities, with its own
counts and observation coverage; the private graph retains all three values.
The graph is live as a projection of the current resident snapshot, not an
instantaneous observation of every external source.

---
title: Corpus Portal — shared human and machine discovery
description: Operational contract for the dynamic public Corpus portal, document metadata and search-engine discovery.
language: en
document_role: operational
document_kind: configuration-contract
visibility: public
lifecycle_state: working
date: 2026-12-21
---

# Corpus Portal

The portal is a projection of the public, locally published Living Corpus, not a second corpus or a separate website for agents. See [Knowledge Mesh](knowledge_mesh.md), [Corpus definition](../research/cogentia_commons_living_corpus.md) and [the public orientation map](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/research/corpus-map.md).

## First breadth increment (CPS #386–390)

- Directory inventories expose file sizes and UTC last-modification dates from the first-parent published Git history. Directory dates are the latest known date among currently visible descendant files, not private or deleted entries. Dates are cached in memory by published revision and absent if history is unavailable.
- Root HTML, Markdown and JSON share a portal model. Six editorial paths link to existing admitted sources, not newly duplicated summaries. The full public repository inventory remains available.
- The public manifest extracts a bounded set of existing frontmatter fields once per Git revision. Document HTML uses title, description, language, status, licence, source and modification date when present; JSON exposes these same fields. Raw bytes remain unchanged.
- The public base URL comes from CORPUS_PUBLIC_BASE_URL (HTTPS origin only); the first Fracta2 CLI instance has its established corpus.fractavolta.com default. No request Host header determines canonical links. Other nodes may explicitly configure their own origin.
- The document's exact Git revision/source is preserved in the Link via relation and JSON canonical field; seoCanonical is the local preferred reading URL, not a replacement of documentary provenance. HTML exposes alternate Markdown and JSON links. Markdown is also available as format=markdown, retaining format=llm for compatibility. No request uses an LLM.
- A single public indexability predicate serves both HTML and the dynamic XML sitemap. First selection: public Markdown with explicit public visibility, title, description, active lifecycle and source/index/trail role. Portal pivots may be working sources or adapted orientation documents. Explicit noindex or seo_index:false wins. Exclude archive/build/test/project site paths, external/other-document canonical declarations and technical representations from SEO. This is a conservative public discovery policy, separate from the internal Cogentia retrieval index and from permission to read. A working document remains labelled as such; selected pivots need not be frozen to merit discovery. The sitemap uses only admitted current Git objects and actual document modification dates when available.
- Noindex, follow on raw, JSON, Markdown, non-selected files, directory inventories and historical revisions; robots.txt continues to allow crawling and announces the sitemap. No user-agent discrimination. No submission to Search Console or claim of actual search-engine indexing yet.

## Knowledge navigation (CPS #389)

- /concepts: published seed-doctrine/alias projection from llms.txt and links to existing public concept indexes. No new taxonomy. Only references resolvable by the public Git reader are included.
- /livres-vivants: join the published Living Book publication profiles and Operium's public-web published_books; use existing book manifests, guides or README metadata. Display both public publication and locally browsable project source. No network request per catalogue page.
- /search?q=...: existing local Context Gateway public keyword search, not an LLM call or a new search index. The endpoint accepts at most 160 characters and 4 concurrent backend requests, uses a fixed loopback origin (CORPUS_PUBLIC_SEARCH_URL, default 127.0.0.1:8790), 5-second timeout and public entry only. Reject nonpublic backend responses. Re-admit each hit against the current published manifest; deduplicate documents, return at most 15. Titles, descriptions and canonical links are taken from the current public inventory, not stale index snippets. Ranking is relative to the existing index's freshness.
- All three navigation surfaces offer HTML, Markdown and JSON; search queries are noindex. The two catalogues have stable canonical URLs and appear in the dynamic sitemap. The search form is a normal GET form, with same-origin form submission enabled only on the portal and search pages; all repository content remains inert.

## Contribution paths

/contribuer projects the existing public contact section and the contribution pages of published Living Books. A book link is included only when its published Git source includes site/contribuer.html. The same links are exposed in the book catalogue, Markdown and JSON. No new intake, submission or account system. The first 13 book channels were verified with ordinary public HTTPS GET (all 200) on 2026-12-21.

## Search engine enrolment and reality evidence

The root robots.txt already announces the sitemap. For a Google Search Console property, prefer the existing verified fractavolta.com domain property if available; otherwise add corpus.fractavolta.com as a domain property or https://corpus.fractavolta.com/ as a URL-prefix property. Complete the provider's ownership verification with its actual token, then submit https://corpus.fractavolta.com/sitemap.xml under Sitemaps and inspect the home URL. Never create an invented verification token or report indexation solely from HTTP availability. The domain and subdomain had no visible google-site-verification TXT records at observation on 2026-12-21; this does not establish whether an account owns a property by another method. No Search Console change or submission performed.

Live navigation increment independently verified from ThinkPad on 2026-12-21: 18 concepts, eight indexes, 15 books, ten keyword-search results for Potentics, all via ordinary anonymous HTTPS. Chromium browser on Fracta2 completed the home search form and opened What is Potentics? with no logged browser errors. The next contribution increment was verified on a temporary Fracta2 instance: 13 channels and 51 sitemap URLs (all HTTP 200, indexable, self-canonical). ChatGPT's Web retrieval still reports the domain inaccessible; do not infer a general outage from this one client. Search engine indexing and unassisted human usability remain unobserved.

## Discoverability observatory (CPS #391)

The production browser accumulates completed HTTP requests by UTC day and fixed categories: method, response status family, representation, route class, self-declared crawler family and coarse referral class. Health requests are excluded. There are no raw IP addresses, cookies, user-agent strings, search terms, arbitrary resource paths, referrer URLs or individual visit records in this state. These counts describe requests, not unique visitors or authenticated crawler identity. Synthetic test user agents are classified separately; an ordinary probe without an explicit synthetic identifier may remain unclassified.

Production default: discovery-counts.json alongside the existing origin attestation (port 8799). Override with CORPUS_DISCOVERY_STATE. Temporary test instances using an ephemeral port do not share production counters. The file is owner-only (0600), atomically replaced every minute when dirty and on graceful shutdown, with a rolling 30 UTC day window in the report and on write. Abrupt termination can lose the latest unflushed counts. Observation errors do not stop document service. No public analytics endpoint.

Read-only local report:

    node scripts/corpus-file-browser.js --discovery-report

Optional explicit file path as the next argument. The report requires an existing aggregate file; it does not invent a zero-traffic baseline. A future Operium synthesis can consume this state without another tracking subsystem. Search Console remains the independent source of indexation evidence; the Principal reports having completed the declaration on 2026-12-21 (account and sitemap status not independently inspected).

## Remaining work

Expand the existing concept and alias projections as needed, and add richer reading trails and verified contribution channels without duplicating their editorial sources. The public profile contact section is linked from the portal. Validate independent human and machine discovery, share previews and search-engine crawl/index evidence. Check the existing ONA runtime's supervision convergence separately from source publication.

Implementation: scripts/lib/corpus-portal.js and the existing file-browser reader/HTTP adapter. CPS #386 (portal), #387 (metadata), #388 (SEO), #389 (navigation), #390 (Reality Tests), all under #382.

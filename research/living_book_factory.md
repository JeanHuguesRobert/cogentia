---
title: "Living Book Factory"
subtitle: "Minimal generative architecture for instantiating, validating, federating, and learning from Living Books"
description: "Operational specification derived from existing Living Book Reality Cases. Separates doctrine, invariants, parameters, extensions, local accidents, build-time generation, runtime commons, federation, and FractaCognitive feedback."
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: "2026-10-04"
last_modified_at: "2026-12-30"
version: "0.8"
status: "working-paper"
license: "CC BY-SA 4.0"
language: "en"
document_role: "source"
document_kind: "architecture-note"
document_function: "operational specification"
visibility: "public"
lifecycle_state: "working"
update_policy: "UP-DEFAULT-REVIEWED"
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/research/living_book_factory.md"
tags:
  - living-books
  - factory
  - generative-architecture
  - pattern-mining
  - fractacognition
  - metacognition
  - federation
  - publishing
  - cognitive-packets
related_documents:
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/livre_vivant.md"
  - "research/living_book_press_architecture.md"
  - "research/fractacognition_principles.md"
  - "patterns/pattern-mining/PATTERN.md"
  - "patterns/packet-backed-projection/PATTERN.md"
  - "research/locality_principle.md"
  - "docs/plural-source-provenance-contract.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/suicide-corse/editorial-architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/rise-and-fall/editorial-architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/diaspora/architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/diaspora/editorial-architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/autonomia/osint_acteurs/index.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/privai/editorial-architecture.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/commons/editorial-architecture.md"
review:
  status: "unreviewed"
  reviewed_by: []
provenance:
  origin_type: "repository"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "unknown"
  origin_date: "2026-10-04"
  derived_from:
    - "existing Living Book implementations in JeanHuguesRobert/barons-Mariani"
    - "research/living_book_press_architecture.md"
    - "research/fractacognition_principles.md"
    - "patterns/pattern-mining/PATTERN.md"
---

# Living Book Factory

## 0. Status and authority boundary

This document is an operational specification for producing Living Books. It does not redefine the doctrine of the Living Book.

The canonical doctrinal source remains JeanHuguesRobert/barons-Mariani/research/livre_vivant.md.

~~~text
Living Book doctrine
→ defines what a Living Book is

Living Book Factory
→ operationalizes repeated implementation knowledge

Living Book instance
→ applies both locally
~~~

Canonical governance rule:

> **Consolidate relationships, not authority.**

A Factory change MUST NOT silently become a doctrinal change. Repeated implementation experience MAY reveal a doctrinal question, but that question must be propagated explicitly to the doctrinal source.

## 1. Why a Factory now

The first Living Books were intentionally built through local experimentation: Suicide Corse, Rise & Fall, DIASPORA, Capable, PrivAI, Commons, and related work around the Musée Mariani des Possibles and #1755.

Across these instances, handlers repeatedly recreated similar structures:

~~~text
README / project entry point
corpus manifest
architecture
editorial architecture
manuscript
magazine
annexes / sources / chronology / cases
working projections
edition registry
static public site
Guide profile
contribution surface
legal / editorial responsibility surface
sitemap / robots / llms.txt
~~~

The Commons bootstrap already made the latent architecture explicit by classifying work as GENERIC, PARAMETRIC, PROJECT-SPECIFIC, MISSING, and DO NOT REBUILD.

The Factory turns this repeated experience into a reusable operational layer while preserving local sovereignty.

> **Make the project-specific intellectual and editorial work dominate the cost of creating a new Living Book.**

### 1.1 Existing website as an adopted face (2026-12-29)

The Site face is a constitutive function, not a requirement to generate
a replacement website. An existing site may be adopted, retaining its
own navigation, languages, applications, publication pipeline and
governed capabilities. The Book, Magazine, Annexes, Guide and contribution
surfaces may then be connected by explicit projections and links.

Reality Case: [FractaVolta](https://github.com/JeanHuguesRobert/FractaVolta/tree/main/projects/fractavolta),
source site `docs/`, public host https://fractavolta.com/.
The initial working manuscript is in the sovereign FractaVolta repository;
it has not yet been published on that site. The common scaffold was reused
for source structures without copying the generated replacement site.
Do not enroll an existing site in a whole-root replacement deployment
by virtue of its new Living Book identity.

The Factory must learn this adoption case before generalizing a manifest
or deployment adapter. The catalogue and local Corpus views must resolve
the actual source repository and public manifestations, not assume a
central manuscript repository or a common static site implementation.
See [situated Corpus navigation](situated_corpus_navigation.md), #274,
#348 and #389. The Guide's permanent BYOAI continuation complements its
best available answer (#337, #330).

First adopted-site realization: the FractaVolta working reader is now
available at https://fractavolta.com/book.html (GitHub Pages build
5838f742, actual content verified on 2026-12-29). The local adapter
`tools/render-living-book-site.mjs` consumes the existing Factory's
working selection, preserves the existing Jekyll site and writes a
single generated page with source hashes. The local `llms.txt` and
the existing Guide link the public Corpus. This is a verified first
case, not yet a generic automatic publication adapter or a recurring
reconciliation job.

### Registre vivant des clés d’indexation — 29 décembre

Le texte des Livres est aussi un attracteur documentaire. Les clés
d’indexation globales et locales, leur file de candidats et les
localisations calculées constituent des produits distincts. Voir
[le registre vivant](indexing-key-registry.md) et le pilote sur
FractaVolta, PrivAI et Capable. Les `concepts.md` restent les sources
de déclarations conceptuelles ; les décisions complémentaires
d’indexation sont conservées dans les `indexing-keys.yml`.
La vue située pourra exploiter ces produits avec leur provenance,
sans convertir une occurrence ou un rapprochement lexical en
équivalence sémantique.

## 2. Four-way classification

Every candidate Factory feature MUST first be classified as one of four kinds.

### 2.1 Invariant

A property required by canonical Living Book doctrine, or required to preserve a constitutive distinction.

Examples: identifiable living Corpus distinct from projections; Book / Magazine / Site / Guide / engaging contribution surfaces; provenance; editorial responsibility; living projection versus frozen edition; visible correction path; source versus derived distinction where material; contribution preparation versus engaging Act.

### 2.2 Parameter

A common function whose value changes by Living Book.

Examples: title, book_id, canonical host, language, editorial carrier, visual identity, cadence, Guide corpus scope, Janus mode, public contribution channels.

### 2.3 Extension

A capability useful to some Living Books but not constitutive of all.

Examples: capability directory, genealogy, maps, campaign observatory, people registry, accounting views, Reality Case registry, federated Magazine, Living Book Press, singular-copy issuance, specialized simulators.

### 2.4 Local accident

A project-specific implementation choice that must not be generalized merely because it exists.

Examples: one particular hand-written HTML layout; a filename convention not required elsewhere; one project's domain ontology; a temporary deployment workaround; an implementation produced only because a previous handler lacked another capability.

Canonical test:

~~~text
required by doctrine
→ CORE invariant

independently needed by >= 2 Reality Cases
→ candidate reusable Pattern

needed by one project only
→ keep local

repeated but harmful / high-friction
→ candidate Anti-pattern, not Factory feature
~~~

The two-Reality-Case threshold is a heuristic, not an axiom.

### Progressive factorization — Principal clarification, 2026-12-28

The objective is a generic solution with local adaptation capabilities for each Living Book, progressively factorized as new Reality Cases appear. Start with the shared production and publication chain. Represent the book's actual differences as local data, selections, editorial composition, presentation or bounded extensions, using the existing contracts first. Generalize a mechanism when concrete cases justify its reuse, not merely to eliminate visible differences between books.

A local extension is not a second production chain: it must compose with the common verification, provenance, immutable release and activation contracts. Conversely, a generic mechanism must not silently erase a meaningful local characteristic in order to claim convergence. Compare actual reader outputs, retain the established routes where useful, and distinguish a legitimate local difference from a recurrent gap in the common mechanism. Keep experimental local adaptations reversible; promote their shared part when subsequent cases supply evidence. This is the Super Agile pattern of progressive factorization, not advance construction of a universal renderer.

Reality Case: Rise & Fall, [Barons-Mariani #148](https://github.com/JeanHuguesRobert/barons-Mariani/issues/148#issuecomment-8157687457). The missing working reader and publication convergence were discovered during Casabianca research. [Commit d3ec4a4d](https://github.com/JeanHuguesRobert/barons-Mariani/commit/d3ec4a4d) selects the ten existing chapters explicitly and enrolls the common working projection, adopting the old reader trio only by verified historical ownership. The local homepage declares its own routes for the common navigation reuse mechanism; the common renderer does not need a Rise & Fall branch. The first isolated render verified ten chapters, all three formats and zero reported source-link warnings. This is evidence for reuse, not yet evidence of automatic HTTPS convergence. Future genuine cover, layout or delivery needs should be classified and factorized from concrete examples, without reopening the complete Factory design for this repair.


## 3. Minimal system decomposition

~~~text
Living Book Factory
│
├── 1. Doctrine references
│      no duplicated sovereignty
├── 2. Canonical schemas
│      manifest + reusable event/item shapes
├── 3. Profiles
│      parameter sets for one Living Book
├── 4. Extensions
│      optional local capabilities
├── 5. Build / validation pipeline
│      inspect, validate, render, freeze
└── 6. Runtime commons
       Guide, collection, registry, Press, federation
~~~

The Factory SHOULD remain useful without a central application server.

## 4. Candidate living-book/v1 manifest

The first implementation SHOULD test a small declarative manifest before introducing a richer ontology.

~~~yaml
schema: living-book/v1

book:
  id: institut
  title: Institut Mariani
  canonical_host: institut.acorsica.org
  language: fr

institution:
  publisher: C.O.R.S.I.C.A.
  research_unit: Institut Mariani

editorial:
  book: true
  magazine: true
  site: true
  guide: true
  contributions: true
  janus: true

magazine:
  mode: federated
  sources:
    - privai
    - commons
    - capable
    - diaspora

extensions:
  - chronology
  - people-registry
  - accounting
  - living-book-press
~~~

The manifest is not the Corpus and is not the full project model. It is a minimum self-description sufficient for generation, validation, and introspection.

### 4.1. Manifest and selection: executable contract (2026-12-28)

The entry point to a Living Book is its **single** `living-book/v1` manifest. The canonical filename is `living-book.yml`, as generated by the Factory. The former `manifest.yml` convention is technical debt, not a second live interface. Migrate equivalent duplicates and current consumers forward; preserve old Git revisions and frozen editions as historical evidence. Do not retain aliases or a lookup precedence as a permanent feature. The [JSON schema](../schemas/living-book.v1.schema.json) describes the format; the [runtime validator](../scripts/lib/living-book-factory/manifest.js) implements a bounded set of checks, not a complete JSON Schema evaluation.

A book manifest describes identity and editorial intent, not the current contents or effective deployment. Its optional `projection.selection` identifies the ordered working composition relative to the book directory. Prefer explicit selection for new public working projections over legacy directory discovery.

The following minimal example uses the existing contract, not a new schema:

~~~yaml
# living-book.yml (excerpt)
projection:
  selection: projections/n1-working.yml
~~~

~~~yaml
# projections/n1-working.yml (example)
schema: living-book.selection/v0
status: working
frozen: false
updated: '2026-12-28'
source_scope: corpus-public
chapters:
  - manuscript/01-introduction.md
magazine:
  - magazine/01-chronicle.md
annexes:
  - annexes/01-evidence.md
~~~

The [selection loader](../scripts/lib/living-book-factory/projection-selection.js) defines the executable semantics:

- For recurring delivery, declare `schema: living-book.selection/v0`, `status: working`, `frozen: false` and an ISO calendar date `updated` in the selection. The existing operational verifier resolves the date and source digests from committed Git, not the clock; the example date is the editorial revision date, not a freeze date. A working selection remains editable. The local renderer accepts less complete legacy selections, but this is not the common delivery contract.
- Reader parts, in order: `chapters`, `magazine`, `cases`, `annexes`; each list preserves its declared order. At least one chapter is required for an integrated working reader. `editorial_notes` records fabrication inputs without making them reader copy.
- Paths are resolved to existing Markdown files, with duplicate resolved sources rejected. Book-local paths are the ordinary form. With `source_scope: corpus-public`, normalized paths may also address public documents in the repository's `research/` directory, not arbitrary sibling projects; explicit frontmatter `visibility: public` is required. The scope restricts admissible sources; it does not select all admissible documents.
- `resources` may select individually addressable pages with explicit `id`, `source` (repository-relative Markdown path) and `route` (under `/ressources/`). The resource contract independently requires public visibility and a title. These pages are not automatically inserted in the integrated reader. Resource-only projections need not select a chapter.
- `edition_identity`, when present, references the existing registered preparing edition identity (JSON under `projections/`). It is not created by rendering. `editorial_edit` and per-resource `editorial_edit` opt into their respective editorial proposal interfaces, not an unrestricted write grant. `dispositions` records existing judgments under the Delta Disposition contract.
- Frozen selections are refused by the working renderer. The selection, source digests and generated artifact digests are recorded in the working projection receipt. Publication and freezing remain distinct operations.

### 4.2. Descriptor ownership and discovery

Starting from the manifest address, the book directory is the local discovery root. The following table describes existing contracts and conventions; optional surfaces may be absent and must not be invented merely to complete the table.

| Descriptor or convention | Responsibility / source of truth |
|---|---|
| `living-book.yml` | Stable book identity, institution, editorial capabilities, selection pointer. |
| Selection named by `projection.selection` | Exact working composition, order and admitted sources; not a second identity registry. |
| `README.md`, `architecture.md`, `editorial-architecture.md` | Human and agent navigation, local adaptations and rationale. |
| `corpus.yml` | Corpus map, source references and contextual observations; does not supersede book identity or live evidence. |
| `guide-profile.yml` | Guide grounding and service profile, if enabled. |
| `site/homepage.json`, `site/participation.json` | Navigation and contribution presentation. |
| `site/editorial-indexes.json` | Generated index regions and targets; derive entries from the admitted selection instead of maintaining another list. |
| `editions/index.md`, registered edition identity and immutable release | Edition history and evidence; see [build and release policy](../docs/living-book-build-release-policy.md). |
| Generated `projections/preview.yml` | Working build receipt, not source selection or publication proof. |
| Operational publication profile and live receipt | Deployment topology, local ownership, authority, effective bytes; see [Operium](https://github.com/JeanHuguesRobert/operium/blob/main/docs/living-books-deployment.md). |

A manifest locator can identify its repository and project directory without copying them into its contents. Current Factory paths and the Barons publication profiles still have repository-specific conventions; remote manifest discovery and recurring cross-repository publication are not yet a qualified universal capability. The local owner broker must continue independently to admit actual deployment effects. Do not copy deployment grants into an editorial manifest.

For a concrete instance, see [Cogentia's entry point](../projects/cogentia/README.md), [manifest](../projects/cogentia/living-book.yml) and [working selection](../projects/cogentia/projections/n1-working.yml). Run `node scripts/living-book.js validate <manifest>`, `inspect <manifest>` and an isolated `render <book-directory> --out <new-directory> --date YYYY-MM-DD` to distinguish declaration, local inspection and fabricated output. Consult the live receipt separately to establish publication.

## 5. Self-description as executable metacognitive instrumentation

A Living Book SHOULD be able to declare what it claims to implement. The Factory can then compare declared state with observed implementation.

Candidate command:

~~~text
living-book inspect <book-id>
~~~

Candidate output:

~~~text
Doctrine / invariant coverage
✓ Book
✓ Magazine
✓ Site
✓ provenance
✓ contribution boundary

Declared extensions
✓ Janus
⚠ Federated Magazine partially implemented
✗ Press profile missing

Epistemic surfaces
✓ source / projection distinction
✓ correction path
⚠ no frozen edition

Operational surfaces
✓ site source
✓ Guide profile
✗ deployment not evidenced
~~~

This is not merely linting. It is a FractaCognitive property:

~~~text
system describes itself
→ observes implementation
→ detects divergence
→ prepares bounded correction
~~~

> **Self-description is evidence about intended structure, not proof that the structure exists.**

### Source Before Projection — generation gate

Before substantively generating or revising a manuscript, magazine item, site narrative, Guide material or other derived surface, the Factory MUST establish source sufficiency. Each generated unit SHOULD retain inspectable source URI(s) with revision or documented state, its projection purpose/transformation, unresolved source gaps and the source-authority boundary. Claim qualification MUST distinguish direct source claims, editorial interpretation and new provisional proposals.

A missing source MUST block any assertion that a new substantive claim is source-backed. A clearly flagged exploratory preview MAY proceed under its own mandate; it does not silently establish canonical doctrine. Source modification, derived generation, publication, freeze and deployment require distinct effect authorizations.

Generated artifacts remain governed projections. Edit their authoritative source or generator rather than patching outputs directly, unless a surface is explicitly designated editable and its synchronization process is defined. Neither a release nor a frozen edition grants source authority.

See [Derived Products](derived_products.md) and [shared agent gate](../instructions/AGENTS.shared.md).

#### Editorial terminology for computer-assisted activities (2026-12-04)

Apply the [Derived Products terminology convention](derived_products.md#human-activity-and-computer-assistance--terminology-2026-12-04) during generation and editorial review. Where relevant, describe the actual assisted activity in ordinary language and distinguish human contributions, automated contributions and demonstrated outcomes. Preserve material technical information, including the use of AI where relevant. Apply this review to new and in-preparation editions; preserve frozen editions as historical artifacts. Do not mechanically replace technical terms.

#### Public source-reference rendering gate

A Living Book may derive from private or mixed-trust-domain sources. The Factory MUST therefore treat source **resolution** and source **rendering** as separate operations.

```text
resolve canonical source
→ inspect trust domain + disclosure policy
→ render only authorized public view
```

For a public projection, a private provider locator (mail/message id, private path, cloud object id, vault key, private semantic identifier, etc.) MUST NOT be emitted directly. If provenance must remain visible, the source-owning domain SHOULD expose an opaque public alias or redacted disclosure view.

A minimal validation SHOULD be able to report:

```text
public source refs
→ authorized opaque/publishable views: PASS
→ private locators leaked: FAIL
→ unresolved disclosure: BLOCK / Continuation
```

This validation is provider-neutral: it checks disclosure class and rendering policy rather than banning one provider-specific prefix.

The first Reality Case is *Suicide Corse*, where private Marie-Louise source identities remain in `registre-Mariani` while public projections use opaque `ML-PUB-*` references.


## 6. Generic generation targets

A minimal Factory SHOULD generate or validate the common shell without owning project-specific content.

Candidate surfaces:

~~~text
README.md
corpus.yml or equivalent manifest projection
architecture.md skeleton
editorial-architecture.md skeleton
manuscript/
magazine/
annexes/
cases/
chronology/
sources/
projections/
editions/
guide-profile.yml
site/
  index
  book / edition access
  magazine
  annexes / sources
  guide
  contribute
  legal / editorial responsibility
  sitemap.xml
  robots.txt
  llms.txt
journals/
~~~

Not every directory must physically exist when unused. Apply Occam and Minimum Sufficient Locality.

Generated files are projections. When a generator becomes authoritative for a generated surface, handlers MUST change the source/generator rather than silently patching generated output.

## 7. Profiles versus extensions

Profiles package recurring parameter choices without creating new doctrine.

~~~text
profile: static-publication
profile: janus-historical-prospective
profile: investigation
profile: institutional
profile: campaign
~~~

Extensions add optional capability.

~~~text
extension: directory
extension: map
extension: genealogy
extension: people-registry
extension: accounting
extension: federated-magazine
extension: living-book-press
~~~

A profile MAY activate extensions, but activation MUST remain inspectable. An extension MUST NOT widen editorial or external-action authority.

### 7.1 Local registry → directory projection

Two independent Reality Cases now expose the same small pattern:

- **DIASPORA** maintains local, sourced directory data and projects it as an annuaire, map, search and matching surface;
- **Autonomia** maintains sourced OSINT actor records and a human-readable actor index.

This is sufficient to generalize the relationship, not the local ontology.

> **A registry SHOULD emerge locally when repeated entities require stable identity, provenance, temporal state or sourced relations. A directory, graph or map is a projection of that registry, not a new source of authority.**

Minimum common shape:

~~~text
canonical local records
→ stable local identity + provenance + temporal / verification state
→ local registry when needed
→ directory / graph / map / search projections
~~~

Apply **Occam** and **Minimum Sufficient Locality**:

~~~text
existing records + human index are sufficient
→ keep them

repeated friction appears
  (duplication, generation, search, graphing, deduplication, federation)
→ introduce the smallest structured local representation that removes it
~~~

The Factory MUST NOT require DIASPORA to refactor its working `seed.json`, nor require Autonomia to create a `registry.yml` or `registry.json` before demonstrated friction. Local implementations remain sovereign Reality Cases.

Canonical governance consequence:

> **Generalize the relation; do not centralize the records.**

This is a direct application of Occam, Minimum Sufficient Locality, the two-Reality-Case heuristic, and **Consolidate relationships, not authority**.

## 8. The Janus profile

The Janus Principle should be represented explicitly when a Living Book treats both reconstruction and possible futures.

~~~text
PAST
→ sources
→ provenance
→ chronology
→ causal reconstruction

PRESENT
→ current state
→ deltas
→ Reality Tests

FUTURE
→ scenarios
→ possible capacities
→ experiments
→ falsification / revision conditions
~~~

> **Past reconstruction and future projection may coexist, but their proof regimes must never be silently merged.**

institut.acorsica.org is the first intended Factory Reality Case using Janus as an explicit profile.


## 8 bis. Three-axis state grammar: knowledge, institution, effect

RT-LBF-001 exposes a recurring ambiguity that the Factory SHOULD make explicit when institutional or procedural objects are represented.

A single field named \`status\` is often insufficient because three independent questions coexist:

~~~text
EPISTEMIC STATE
What do we know about this object?

INSTITUTIONAL STATE
Where is this object in a human / organizational decision process?

EFFECT STATE
Is the object actually producing the effects attributed to it?
~~~

Canonical candidate invariant:

> **Epistemic state ≠ institutional state ≠ effective state.**

This is a cross-cutting grammar candidate, not yet a mandatory frontmatter vocabulary.

### Epistemic state candidate values

~~~text
ESTABLISHED
REPORTED
RECONSTRUCTED
INFERRED
HYPOTHESIS
SCENARIO
UNKNOWN
~~~

The values describe support, not institutional authority.

### Institutional state candidate values

~~~text
DRAFT
PREPARATORY
PROPOSED
SUBMITTED
ADOPTED
REJECTED
WITHDRAWN
SUPERSEDED
EXPIRED
UNKNOWN
N/A
~~~

The values describe a decision lifecycle. They do not prove legal effectiveness.

### Effect state candidate values

~~~text
NOT_EFFECTIVE
PARTIALLY_EFFECTIVE
EFFECTIVE
SUSPENDED
CEASED
UNKNOWN
N/A
~~~

The values describe observed or legally/operationally established effect, not merely adoption.

Example:

~~~yaml
object:
  id: corsica-statutes-2026-draft
  type: institutional-document

epistemic_status:
  value: ESTABLISHED
  basis:
    - document_exists

institutional_status:
  value: PREPARATORY
  authority: C.O.R.S.I.C.A.

effect_status:
  value: NOT_EFFECTIVE
~~~

A draft can therefore be a perfectly established document while remaining institutionally preparatory and without present effect.

### Event-sourced preference

When state changes matter, handlers SHOULD preserve the transition as an event rather than silently overwrite history:

~~~text
PREPARATORY
→ submission event
→ SUBMITTED
→ decision event
→ ADOPTED
→ effect / formalization event
→ EFFECTIVE
~~~

The current status is then a projection of durable events.

This aligns with Packet-Backed Projection and COP-style event accounting without requiring every Living Book to adopt a database or event runtime.

### Minimum Sufficient Locality

Not every object needs all three axes.

~~~text
historical photograph
→ epistemic status useful
→ institutional status N/A
→ effect status N/A

draft statutes
→ all three axes useful

future scenario
→ epistemic SCENARIO
→ institutional DRAFT or N/A
→ effect NOT_EFFECTIVE
~~~

Do not add empty metadata merely for uniformity.

### Frontmatter relation

The canonical frontmatter schema remains authoritative for document metadata. These three axes are domain-state fields, not replacements for document-level \`status\`, \`review.status\`, or \`lifecycle_state\`.

Under the Living Frontmatter optimistic rule, they MAY appear as local fields when materially useful, because their semantics are explicit, reversible and linked to this active Factory Reality Test. Promotion into shared frontmatter vocabulary requires further recurrence and review.


## 9. Magazine items as federatable objects

The Magazine is not only a page. A reusable Factory needs a minimal addressable delta object.

~~~yaml
schema: living-book.magazine-item/v1
id: ...
source_book: privai
published_at: ...
event_at: ...
title: ...
summary:
  short: ...
  medium: ...
topics: [...]
epistemic_status: ...
canonical_ref: ...
provenance: ...
~~~

A federation consumer MAY subscribe, select, summarize, and cite a canonical item. It MUST NOT silently clone source authority.

~~~text
origin_item
→ canonical source in Book A

syndicated_item
→ contextual projection in Book B
~~~

> **Syndication preserves editorial perspective and provenance.**

## 10. Living Book federation

Living Books form a confederation, not a super-book.

Candidate relations:

~~~text
DERIVES_FROM
SYNDICATES
CITES
CONTRADICTS
SHARES_METHOD
REUSES_EXTENSION
REALITY_CASE_OF
~~~

A future graph MAY expose these relations, but the first Factory MUST NOT require a graph database.

## 10 bis. Edition identity and freeze transition (Principal decision, 2026-12-04)

The [canonical Living Book doctrine](https://github.com/JeanHuguesRobert/barons-Mariani/blob/95725d36bac595c47e9359f10902d227924ce0a4/research/livre_vivant.md) establishes a stable edition identity and 3Code from creation in preparation, through revisions and freeze. A working build is a revision/projection, not a new edition. An accepted freeze retains the edition identity and creates exactly one successor in preparation with a fresh 3Code. Persist the transition atomically and idempotently in the operational Supabase registry of Agent John; keep Git source revisions and immutable release assets distinct from registry identity. The public current-preparation pointer advances to the successor; historical edition URLs and codes continue resolving to the original edition. Contribution links may target the current preparation dynamically, but must not silently reinterpret historical edition identifiers. Reuse Press and registrar (#353, #323), with Capable (barons-Mariani#164) as initial Reality Case. Test concurrent/replayed freeze, revision stability, old link continuity and successor uniqueness. This is a specification, not a deployed-state claim.

## 11. Living Book Press boundary

The Factory and Living Book Press are complementary.

~~~text
Factory
→ create / validate / render editorial system

Press
→ frozen edition
→ copy allocation
→ registry-before-render
→ singular materialization
~~~

Identity hierarchy:

~~~text
book_id
→ edition_id
→ copy_id
~~~

The Factory MAY generate Press configuration when enabled. It MUST NOT duplicate Press issuance semantics.

## 12. FractaCognition: two feedback loops

### 12.1 Editorial feedback

~~~text
Reality
→ trace
→ Corpus
→ Living Book projection
→ correction / new edition
~~~

This loop learns about the object domain.

### 12.2 Factory feedback

~~~text
Factory
→ Living Book instance
→ friction / repetition / workaround / success
→ Pattern Mining
→ invariant / parameter / extension / anti-pattern
→ Factory vNext
~~~

This loop learns about how the instruments are built.

> **Editorial feedback ≠ Factory feedback.**

A historical correction in Rise & Fall does not imply a Factory change. A recurrent implementation problem in several Living Books may.

## 13. Metacognitive promotion rule

Factory evolution SHOULD apply existing FractaCognition principles.

- **Talleyrand:** make recurring material assumptions explicit and inspectable.
- **Occam:** do not build a universal ontology when a local extension is sufficient.
- **Minimum Sufficient Locality:** keep specialized state local until repeated Reality Cases justify crossing the boundary.
- **Metacognitive Initiative:** notice reusable process lessons during object-level work and propose the smallest useful trace or Reality Test.
- **Pattern Mining:** promote repeated experience only when reuse reduces future friction or improves rigor.

### 13.1 Reality Case — retrofit of the Museum Guide, 30 December 2026

Agent-authored FractaCognition review, requested by the Principal; observations and candidate improvements, not a new doctrine or an authorization. The requested outcome was to add a Guide to the existing public Museum Living Book (`baronsmariani.org` redirects to `museum.baronsmariani.org`). The first integration delivered a working Guide and reused its canonical browser client, but missed the independently accessible BYOAI entry and the situated Corpus contract already decided on 28–29 December. The Principal had to notice the gap; the second integration repaired it. This was primarily a failure of **mobilization of existing knowledge and composition of capabilities**, not an unavailable tool. The current [situated navigation design](situated_corpus_navigation.md) was already discoverable: a subsequent read-only `packet relate --text` replay of the exact terse original request ranked it fourth; adding explicit BYOAI and situated-index terms ranked it first. Retrieval opportunity is demonstrated, independent handler assimilation is not.

Evidence: [first site change](https://github.com/JeanHuguesRobert/barons-Mariani/commit/3c1b8c2953a8d20375d3743ae8b46d2cff6e1d98), [first service change](https://github.com/JeanHuguesRobert/cogentia/commit/7c710199392aa905118dfc6bbd5a60f14dc7fae1), [corrected site](https://github.com/JeanHuguesRobert/barons-Mariani/commit/0f8b41f7204fb9af89e9ea55abe1d737d3d10668), [index enrollment](https://github.com/JeanHuguesRobert/cogentia/commit/6f65f97eef748402775965da66651b4a28dc59ed). The two verified full local builds of 16 books took 63.891s and 67.235s (build-worker wall time, not total work or human attention). Both releases were activated. After repair, actual HTTPS 200 on the Guide, standalone assistants page, llms.txt, situated Corpus, analytical index, situated llms.txt and search; Chromium with mocked SSE and an interrupted request proved local prompt preparation without contacting the Guide. No independent cold-handler test yet. A fully self-contained source-excerpt package for an assistant without Web access was not demonstrated; do not conflate reachable references with offline evidence.

Small reusable improvement implemented in the existing `living-book inspect <project> --json`: advisory `guide_personal_agent` and `guide_situated_navigation` findings check the shared composer, controls, independent entry links, agent context, situated anchor and existing index enrollment for ordinary static sites. The regression fixture exercises missing and present paths. The actual Museum is a positive control; source presence is not runtime qualification. An adopted site with another adapter may require its own evidence. No new mandatory gate, registry, permission, daemon, or book-specific tool.

Candidate capability increments, owned by existing packets (not yet implemented):

| Priority / conversion factor | Reuse and acceptance |
| --- | --- |
| P0 — retrieve the feature contract before editing | Existing `packet relate` / context retrieval plus current CPS checkpoints. Resolve the real host, book id and repo, then expose the relevant source contract and latest decisions. Replay the exact original request with a cold handler (#261, #274); measure first-pass completeness and human interventions, not just retrieval hits. |
| P1 — composable existing-book retrofit | Extend the existing Factory inspection/scaffold/sync paths, rather than a second generator. Read the actual book manifest, current public selection, guide-profile and publication profiles; plan the missing Guide/BYOAI links, browser assets, exact admitted documentary scope and index enrollment. Project repeated data where its source authority already exists; preserve special profiles, site ownership and frozen editions. Compare the hard-coded server profile registration, CORS origins, JS target list and managed site files; derive only what is safe and actually redundant, do not collapse distinct authorities. Test plan/no-op idempotence, disabled Guide, partial retrofit, customized site and a second real book; reuse #274/#337/#389. |
| P1 — small end-to-end Reality Probe batch | Compose existing HTTP, Chromium, profile/manifest inspection and content/hash checks; show missing, stale, reachable and verified separately. Check home → Guide or independent agent, current question, success/degraded/unavailable, exact situated prompt, source links, served JS and independent assistant with Web disabled. No added inference for draft preparation. Reuse existing browser tests, public-web probes and receipts. |
| P2 — close the source/build/publication chain | Reuse Operium ONA, existing owner publication broker, public index refresh and CPS. Determine readiness of dependencies once, distinguish resource deferral from absence and receipt from deployment, then reconcile only the requested target where the existing build contract supports it. Quantify avoidable whole-catalogue rebuilds before changing build granularity; use existing compute evidence and dependency closure, no rival scheduler. Operium #87. |
| P2 — make compound shell results directly usable | Existing shell returned the failing command envelope as a connector error after earlier successful mutations (symlink-relative path mistake and stale fixture assertion). Recover by actual state inspection; prefer resolved repository paths, preflight inputs, scoped patches and structured per-step outcomes, not a transactional claim or compensating blanket rollback. Evaluate through existing host.process.run/MultiMCP composition (#292), no one-tool-per-task. |

Acceptance of learning is a later Reality Test on an independent handler/book: one coherent retrofit and deployment where feasible, no Principal reminder for a known contract, no scope widening or redundant generator, and live evidence for both paths. Record elapsed build/verification time, duplicate work and Human Attention interventions when actually observed. Do not claim a general behavioral gain from the new inspection alone.

## 14. Generalization must itself face Reality

A reusable abstraction is a hypothesis.

~~~text
candidate generalization
→ implement minimally
→ use on next independent Living Book
→ measure friction and exceptions
→ keep | revise | de-generalize
~~~

Candidate effectiveness dimensions:

~~~text
time_to_instantiate
manual_boilerplate
copied_generic_files
cross-book_divergence
handler_clarifications
manual_fixes
project_specific_effort_ratio
validation_failures
reversibility
~~~

The goal is increased effective capacity with preserved rigor, not abstraction for its own sake.

## 15. Anti-patterns

The Factory MUST resist:

1. Clone-as-template.
2. Framework-first design.
3. Universalizing a local ontology.
4. Silent edits to generated projections.
5. Authority capture by infrastructure.
6. Perspective erasure in syndication.
7. Deployment conflation.
8. Conversation-to-contribution collapse.
9. Metacognitive recursion for its own sake.
10. Concurrent projection duplication (independent handlers creating competing unlinked transcriptions or projections across `sources/` and `preparation/`; the hierarchy must remain PRIMARY TRACE → CANONICAL SOURCE TRANSCRIPTION → WORKING PROJECTIONS).

## 16. RT-LBF-001 — Institut Mariani

The first controlled Factory Reality Test is the intended Living Book:

~~~text
book_id: institut
target: institut.acorsica.org
theme:
  operation and history of C.O.R.S.I.C.A.
  Institut Mariani R&D activity
  future institutional scenarios
  federation of Magazine deltas from Living Books using Institut technology
~~~

The Reality Test asks:

> **Can a new complete Living Book be instantiated mainly from declaration and project-specific content, without reconstructing common infrastructure by hand?**

Initial acceptance direction:

~~~text
manual generic boilerplate         → near zero
generic files copied by hand       → zero
project-specific intellectual work → dominant effort
site navigation                    → generated or validated
Guide profile                      → generated or validated
Magazine feed                      → generated or validated
Janus separation                   → explicit and validated
federated provenance               → preserved
human editorial judgment           → retained
deployment                         → separate authorized act
~~~

Failure is informative. If the Factory needs many one-off exceptions for institut, revise the abstraction rather than forcing the project to fit it.

## 16 bis. RT-LBF-002 — Orta : la Factory à l'épreuve d'un nouveau territoire (16 November 2026)

The first version of the Orta Living Book is a controlled follow-up Reality Test of the existing Factory, distinct from RT-LBF-001 (Institut Mariani). Its canonical subject is the Orta valley in Corte, while the Factory remains generic and independent of this subject.

**Operational observations on Fracta2, in isolated Git worktrees:**

- A `living-book/v1` manifest instantiated `projects/orta/` with `book.id: orta` and a target hostname of `orta.acorsica.org`. That host is a **target**, not a verified public deployment.
- The working composition is explicit: `projection.selection: projections/n1-working.yml`, selecting manuscript chapters, dated Magazine items, and evidence Annexes. Source paths and SHA-256 digests are recorded in the generated working projection receipt.
- The **same renderer** successfully composed the Orta working issue and the already-existing Musée Mariani `n1-working.yml` without changing either book's local source authority or rewriting frozen editions.
- The previous executable Factory tests and the new `scripts/check-living-book-selection.js` Reality Test passed. Tests covered duplicate/missing/out-of-scope source rejection, prevention of partial output mutation on selection failures, byte-for-byte repeated HTML/PDF/EPUB builds with unchanged sources and projection date, JSON CLI stdout, and source fingerprint invalidation.
- The ZIP/EPUB build no longer injects wall-clock timestamps inconsistent with an unchanged dated projection. Unimplemented `maps` surfaces are reported as warnings rather than deemed complete. A disabled Guide no longer creates a misleading guide page at scaffold time.
- Binary working previews remain replaceable local/deployment artifacts, not new canonical sources or immutable editions.

**FractaCognitive feedback:** the original source-folder heuristics were useful for prototyping but could not express a complete Book/Magazine/Annexes composition or a stable ordered source set. The new selection adapter is an **optional extension to the existing Factory**: legacy books can retain their previous behavior until a local editorial selection provides more value. We generalized the observed relation (selection → reproducible projection → receipt), not the Orta-specific geography.

**Explicit residual limits:** the map extension is declared but not implemented; no rights of passage have been validated; the legacy Python previews pipeline is not migrated by this change; the direct publication/deployment of the site remains a separate authorized operation. The existence of a compiled PDF/EPUB is not proof of satisfactory typography or print readiness. Inspect reports distinguish verified surfaces from incomplete ones.

See the [Orta working source](https://github.com/JeanHuguesRobert/barons-Mariani/tree/main/projects/orta), the [Musée selection](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/musee/projections/n1-working.yml), and the executable test contract above.

## 17. Minimal implementation sequence

~~~text
Phase 0
→ audit existing instances and fixtures
→ record observed common shapes

Phase 1
→ define living-book/v1 manifest candidate
→ implement inspect / validate

Phase 2
→ generate smallest common static shell
→ no production deployment

Phase 3
→ implement federated Magazine item schema / feed adapter

Phase 4
→ instantiate Institut as RT-LBF-001
→ record friction and exceptions

Phase 5
→ Pattern Mining review
→ keep / revise / de-generalize
~~~

No database, service mesh, authentication system, or central runtime should be introduced merely to satisfy the Factory abstraction.

## 18. Cognitive Packet / agent handoff contract

Implementation should be resumable by a cold coding agent. A handler must be able to recover from durable references: objective, current Factory specification, source doctrine, relevant existing instances, explicit no-go boundaries, first actionable step, acceptance criteria, and return contract.

The handler SHOULD use existing tools and Patterns before introducing new primitives.

> **Dogfood first. Runtime later, if Reality justifies it.**

## 19. Expected generative effect

The Factory succeeds when adding a Living Book increasingly means:

~~~text
declare identity and editorial profile
→ connect sovereign Corpus
→ provide project-specific content
→ select justified extensions
→ inspect / validate
→ build projection
→ confront Reality
~~~

rather than:

~~~text
copy another project
→ rename files
→ rediscover invariants
→ manually repair divergence
→ repeat
~~~

The Factory is therefore not only a publication tool. It is a reusable **capacity multiplier** whose own abstractions remain corrigible by the Living Books it helps create.


## 20. Persistence boundaries and effect claims

Factory operations may cross several distinct boundaries:

~~~text
computed / generated
→ exists in a handler workspace

persisted
→ exists in the intended durable repository or registry

published
→ exposed through the intended public projection

deployed
→ active in the intended operational environment
~~~

These states MUST NOT be collapsed.

A handler claiming an external effect SHOULD provide the durable evidence appropriate to that effect, typically a target repository commit, registry event, publication identifier or deployment observation.

> **An internal success is not an external effect until it crosses and survives the relevant persistence boundary.**

This extends the three-axis state grammar without requiring a fourth universal status axis: persistence is evidence used to determine `effect_status`.

## 21. Addressable public knowledge projections — RT-LBF-003

The reader uses the Living Book's canonical host; Git remains the source
repository, not a prerequisite for reading the book. A public source can
participate in several books without duplicating its canonical text.

The implemented working-resource extension uses an explicit
`projects/<book>/projections/resources-working.yml` selection:
stable resource ID, public route and Corpus-relative source. Reject missing,
unclassified, private or duplicate inputs. A bounded selection is not a
claim of exhaustive Corpus coverage. Record unresolved references and editorial
Delta Dispositions; deepen coverage by informed selection, not recursive
automatic disclosure.

The Factory's `build-resources` command fingerprints each book's selected
sources, revisions, metadata, selection and implementation. A verified cache
hit is reuse, not reconstruction. The CI transfer carries source revisions,
digests and artifact manifests; the existing static release assembler
compares the complete desired site inventory with the live tree. Identical
bytes mean CURRENT_VERIFIED, with no new release or activation. Changed
working pages may relocalize exact selected source links; frozen editions
and unrelated bytes are preserved. A missing sitemap may be initialized
from observed canonical pages.

Reality evidence: [#348](https://github.com/JeanHuguesRobert/cogentia/issues/348#issuecomment-7202807961)
and [Barons #112](https://github.com/JeanHuguesRobert/barons-Mariani/issues/112)
record seven LIVE_VERIFIED books and 48 document projections on 2026-11-26.
[Operium](https://github.com/JeanHuguesRobert/operium/blob/main/docs/living-books-deployment.md)
owns the operational topology and activation evidence. This is not proof of
autonomous deployment: the owner still activates the bounded releases while
the standing administrative admission bridge (#285) is unfinished.

### Publication profile: parameters, not parallel factories (2026-11-27)

All 13 declared Barons Living Books now use the same explicit resource
selection and CI artifact contract (64 selected document projections,
plus indexes). The [Barons assembler](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/scripts/ops/prepare-living-book-ci-releases.py)
keeps deployment choices local to that Corpus:

- Default: existing immutable site root, index.html, nav, canonical root URL.
- Entry page and route: DIASPORA serves its whole release root and redirects
  to web/index.html; preserve the seed and interactive application bytes.
- Navigation container: Suicide Corse uses header; preserve every dated
  edition and limit link rewriting to explicitly selected working pages.
- Initial site: Orta assembles from the committed site tree, with
  BOOTSTRAP_PREPARED distinct from a provisioned origin or live publication.
- External deployment owner: Capable uses its existing working deployer;
  BUILD_VERIFIED_EXTERNAL_OWNER means the resource artifact was verified,
  not installed. Integrate the overlay under that single owner and lock,
  with complete byte identity; do not introduce a competing current switch.

These parameters belong to the deployment/assembly layer rather than the
editorial source or renderer. Keep defaults implicit and factor additional
options only as concrete independent uses warrant them. The observed run
[45934231737](https://github.com/JeanHuguesRobert/barons-Mariani/actions/runs/45934231737)
verified all 13 builds; 7 books were still live at that observation, 6
existing-site candidates (including 2 updates) and one bootstrap prepared.
The external-owner integration and bootstrap infrastructure are outstanding.

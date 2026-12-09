---
title: "Living Book Press — Architecture and Unique-Copy Issuance"
subtitle: "Generic web architecture, registry-before-render protocol, and singular copy materialization for Living Books"
description: "Architecture specification for the Living Book Press, separating edition source, copy allocation, registry, PDF rendering, public verification, and copy biography, with the Exemplaire Singulier modality."
author: "Jean Hugues Noël Robert, baron Mariani"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: "2026-10-04"
last_modified_at: "2026-12-04"
version: "0.2"
status: "working-paper"
license: "CC BY-SA 4.0"
language: "en"
document_role: "source"
document_kind: "architecture-note"
document_function: "specification"
visibility: "public"
lifecycle_state: "working"
update_policy: "UP-DEFAULT-REVIEWED"
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/research/living_book_press_architecture.md"
tags:
  - living-books
  - living-book-press
  - cognitive-packets
  - copy-issuance
  - singular-copy
  - registry
  - pdf-rendering
  - anti-capture
related_documents:
  - "research/cognitive_packets.md"
  - "research/cognitive_packet_switching.md"
  - "research/locality_principle.md"
  - "research/fractacognition_principles.md"
  - "docs/continuations_and_cognitive_packets_for_agents.md"
  - "patterns/packet-backed-projection/PATTERN.md"
  - "https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/suicide-corse/editorial-architecture.md"
provenance:
  origin_type: "conversation"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_ref: "JeanHuguesRobert/cogentia#227"
  origin_date: "2026-10-04"
  derived_from:
    - "JeanHuguesRobert/cogentia#227"
    - "JeanHuguesRobert/cogentia#213"
    - "JeanHuguesRobert/barons-Mariani:projects/suicide-corse/editorial-architecture.md"
review:
  status: "unreviewed"
  reviewed_by: []
---

# Living Book Press — Architecture and Unique-Copy Issuance

## 1. Purpose

The **Living Book Press** provides generic, provider-neutral infrastructure allowing any reader to materialize an individually addressable, genuinely unique physical copy of any participating Living Book (such as *Suicide Corse*, *Capable*, *Diaspora*, *PrivAI*, or *Commons*).

Core invariant:

~~~text
book ≠ edition ≠ copy

book_id
  → edition_id
      → copy_id
~~~

> **Every materialized copy is an addressable unique incarnation, not merely another reprint of an undifferentiated PDF.**

---

## 2. Core Distinctions and Incarnation Doctrine

Building directly on Cognitive Packet doctrine (`#213`):

~~~text
content
≠ edition
≠ packet identity
≠ incarnation
≠ mission
≠ trajectory
≠ route
≠ handler
≠ holder
≠ effect
~~~

And between nominal and biographical uniqueness:

- **Nominal uniqueness:** an allocated, collision-safe, registered `copy_id`.
- **Biographical uniqueness:** the accumulated trajectory, missions, annotations, handoffs, and physical provenance acquired by that specific physical object over time.

---

## 3. Editorial Modalities — The "Exemplaire Singulier"

Living Books introduce a clear separation between **material profile** and **singularization mode**:

~~~text
Material profile:
  - Accessible: optimizes cost, ease of home printing, wide distribution, lightweight paper.
  - Luxe: optimizes physical binding, paper weight, professional finishing, durability.

Singularization mode:
  - Standard: general reading copy without assigned identity.
  - Singulier: uniquely identified, registered incarnation with visible copy_id and QR verification point.
~~~

These dimensions combine freely:

~~~text
accessible + singulier  (e.g., unique home-printed numbered copy)
luxe + singulier        (e.g., numbered master copy from a professional binder)
accessible + standard   (e.g., disposable leaflet / reading print)
luxe + standard         (e.g., standard bookstore volume)
~~~

Candidate definition:

> **An Exemplaire Singulier is an identified materialization of an edition, endowed with its own identity and capable of acquiring a distinct biography.**

---

## 4. System Decomposition

The Living Book Press separates six distinct concerns:

```text
┌────────────────────────────────────────────────────────┐
│ 1. Edition Source (Git commit, Quarto manifest, text) │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ 2. Copy Allocation (atomic, collision-safe copy_id)   │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ 3. Durable Registry (packet-backed state projection)   │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ 4. PDF Rendering (colophon, QR, fingerprint, pages)   │
└──────────────────────────┬─────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────┐
│ 5. Public Verification (/copies/<copy_id> URL)        │
└──────────────────────────┬─────────────────────────────┘
                           │ (optional / opt-in)
┌──────────────────────────▼─────────────────────────────┐
│ 6. Biography & Trajectory (missions, handoffs, notes)  │
└────────────────────────────────────────────────────────┘
```

### 4.1. Edition Source
An immutable, frozen edition snapshot identified by:
- `book_id` (e.g. `suicide-corse`);
- `edition_id` (e.g. `2026-09-17-anniversaire`, `2026-09-20-n2`);
- `commit_sha` (the exact source commit in the host repository);
- `manifest_ref` (hash or URL of the frozen edition manifest).

The Press never mutates the frozen edition.

### 4.2. Copy Allocation & Registry-Before-Render
To ensure genuine uniqueness, identity is never minted offline and hoped to be unique:

~~~text
User requests copy
  → Authoritative allocation of copy_id
  → Record status: RESERVED
  → Render copy-specific PDF (colophon + QR + fingerprint)
  → Hash rendered artifact (SHA-256)
  → Record status: GENERATED (with render fingerprint)
  → Deliver PDF
  → User confirms physical print → status: MATERIALIZED
~~~

### 4.3. Durable Registry
Stores copy state using the **Packet-Backed Projection** pattern (`patterns/packet-backed-projection/PATTERN.md`). The relational or JSON store is a reconstructible projection of immutable issuance events.

Minimum record:
- `copy_id`: globally unique composite identifier (e.g., `SC-20260917-C0042`);
- `book_id`: identifier of the book;
- `edition_id`: identifier of the frozen edition;
- `edition_source`: commit SHA and manifest fingerprint;
- `singularization`: `singulier` | `standard`;
- `material_profile`: `accessible` | `luxe` | `custom`;
- `issued_at`: ISO timestamp;
- `render`: `{ format: "A4"|"A5", sha256: "...", byte_length: N, generated_at: "..." }`;
- `status`: `RESERVED` | `GENERATED` | `MATERIALIZED` | `VOID`;
- `verification_url`: public verification endpoint;
- `optional`: dedication, initial mission, parent copy ID (for forks).

### 4.4. PDF Rendering Engine
Generates a portable, printer-neutral PDF that can be printed on an ordinary home duplex printer or handed to a local print shop.
The PDF visibly includes an **Identity & Colophon Page**:
- Book title & subtitle;
- Frozen edition name and source commit;
- Unique `copy_id`;
- Issuance timestamp;
- Render SHA-256 fingerprint;
- Verification URL and QR code.

### 4.5. Public Verification Surface
Stable endpoint: `/copies/<copy_id>`
Public response exposes only non-sensitive verification facts:
- Book & edition title;
- Copy identifier & issuance date;
- Edition source reference;
- Render hash/fingerprint;
- Current registration status.

### 4.6. Copy Biography & Trajectory (Optional)
An addressable copy can later acquire an independent mission:
> *« À faire parvenir à un lecteur de la diaspora à Montréal. »*

The physical copy may record handoff events, witness scans, or annotations. These events accumulate in the copy's trajectory without changing the shared frozen edition.

---

### 4.7. Edition identity and living tracts (2026-12-04)

The frozen-source requirement above remains applicable to certified frozen-copy issuance; it is not a requirement for assigning an edition identity. Under the [canonical decision](https://github.com/JeanHuguesRobert/barons-Mariani/blob/95725d36bac595c47e9359f10902d227924ce0a4/research/livre_vivant.md), an edition receives a permanent identity and 3Code at birth in preparation, retains both on freeze, and freeze creates exactly one successor with a fresh code. Working tract copies may reference a specific versioned source revision of an edition in preparation; never present them as certified frozen copies. Keep edition identity, revision and copy identity distinct. The operational registry is Agent John's Supabase/PostgreSQL; the existing SQLite implementation is a local adapter, not a competing operational authority. Coordinate atomic/idempotent freeze and successor allocation with Factory and registrar (#353/#323). Historical QR/3Code references remain addressable; dynamic contribution targets are separate. No migration or deployment is attested here.

**Initial tract issuance regime (2026-12-05).** John alone allocates new 3Codes; user-held generic and purpose-bound allocations share a renewable outstanding quota of 20, with manual exceptions. Reuse the [3Code allocation contract](3code.md#régime-opérationnel-initial--attribution-et-crédit-renouvelable-5-décembre-2026), not a Press-specific counter. A first registration or definitive return releases one credit exactly once. Produce detached back-cover tracts, A4 replacement cartouche sheets and handwritten-code lists; no front/back duplex tract product. Registration by email, fabrication, circulation and transfer remain distinct. Test parallel issuance, replay, quota saturation, registration, return and reuse rejection (#323/#353).

**Registration channels (2026-12-05).** A reserved code can be registered by email or via a simplified Web path using the reservation's existing owner email and a reservation-bound proof of authority, without a new account. John may send a notification with a contestation path. A registration request by email without a reserved code allocates and registers atomically, including when the outstanding quota is full. A request for ready-to-print tracts may use this direct path; code reserves for later use retain the quota. Record digital registration separately from fabrication and circulation. Reuse registrar #323 for replay-safe requests; never infer authority from a public 3Code alone. Reproduction requests prepared by the Web interface use the generic [Email Composer](../patterns/human-copy-paste-transport/PATTERN.md#email-composer--specialization-principal-decision-2026-12-05): `mailto:` and independent recipient, subject and body copy controls, with no automatic sending (#364).

### 4.8. Vivification of existing objects (2026-12-05)

Living Tracts generalize beyond Press and paper: a physical support becomes living through its initial mission, not through its identifier alone. Vivification attaches a John-issued 3Code (optionally QR) and an initial mission to an existing object, preserving the original content, provenance and any existing identity. A replacement or addition cartouche can be attached to a previously printed document; textile and other supports may use a simple inscription. Distinguish original author, vivification actor and mission author. A generic identified object may still have no mission; a Living Tract must have one at birth. Record `vivified` independently of manufacture, reservation, registration, materialization and circulation; never infer physical attachment from allocation alone. Maintain an append-only object biography and reference the corresponding mission biography, which can span several objects. Subsequent missions and corrections preserve history. Declared possession or transfer does not imply mission acceptance. Reuse John's registrar and persistence, not a Press-specific authority. Test the existing-support path separately from manufacture, duplication and model fork (#353/#323). See the [Living Book doctrine](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/livre_vivant.md).

### 4.9. Default contribution mission (Principal decision, 2026-12-09)

Every Living Book deserves a Living Tract. Its default mission is to contribute
to the Living Book: enrich, correct or extend the knowledge it conveys.
The generic back cover and detached A4 tract carry this invitation, without
requiring participation in any particular campaign. Specialized missions
can be attached to derived models, while preserving their lineage.

The Factory derives the default contribution URL from the book's canonical
host (optional explicit same-origin profile). It uses the manifest's title
and description, with an optional editorial back-cover profile. The generic
cartouche is a non-singularized model: both code fields remain blank, the
QR points to contribution, and an existing edition code is displayed outside
the cartouche. Rendering never allocates a 3Code or records acceptance,
vivification, printing or circulation. A book without a registered edition
can already have a non-singularized model. The same back cover is integrated
in working HTML/PDF/EPUB and can be generated separately as an A4 PDF,
HTML, QR SVG and model receipt via `living-book render-tract`. This does
not substitute for the registrar or establish the availability of the
contribution endpoint. The magazine-cover composition, singularized issuance,
label sheets and public detached-tract distribution remain separate
deliveries under #353/#323.

## 5. Duplicate-Print Semantics (RC4 Resolution)

What happens if a user downloads an issued PDF and prints it twice?

1. **Physical Rematerialization:** If the second print is made because the first was damaged or lost, it is an authorized re-materialization of the *same* physical incarnation.
2. **Incarnation Fork:** If both physical copies circulate concurrently as separate objects, the second physical copy constitutes an *incarnation fork* (`fork(incarnation)`). To preserve documentary integrity and biographical traceability, concurrent objects should each carry their own `copy_id`.

The registry records issuance of the digital artifact; the physical holder remains responsible for not circulating duplicate objects under one nominal identity unless documented as an intentional twin or backup.

---

## 6. Privacy & Anti-Capture Invariants

- **No Person Tracking by Default:** `copy identity ≠ holder identity ≠ owner identity`. A copy is fully verified without demanding the reader's real name, email, or credentials.
- **No Blockchain / NFTs:** Unique identity and provenance rely on cryptographic hashing, durable registries, and signed verification URLs—not tokens, gas fees, or artificial scarcity.
- **No Vendor Lock-in:** The PDF is standard PDF/A or PDF-1.4, compatible with any printer worldwide.

---

## 7. Reality Cases

- **RC1 — Home Print:** Reader selects edition, requests unique copy, downloads copy-specific PDF, prints locally on A4/A5. Verified against registry.
- **RC2 — Professional Printer:** User hands the exact same generated PDF to an arbitrary print shop.
- **RC3 — Concurrent Issuance:** Near-simultaneous issuance requests for the same edition receive strictly sequential, collision-free identifiers.
- **RC4 — Duplicate Print:** Explicit distinction between rematerialization and incarnation fork.
- **RC5 — Biographical Event:** Attaching an optional mission to an existing copy without mutating the edition.

---

## 8. Doctrine cross-reference — effective continuity (working proposal, 2026-10-17)

The general candidate principle of **attestable effective continuity of incarnations** is documented in [Cognitive Packet Incarnations and Missions](cognitive_packet_incarnations_and_missions.md#10-principe-candidat--continuité-effective-attestable-des-incarnations-17-octobre-2026). This Press architecture remains an *application*, not the source of that doctrine. Its SQLite transaction, copy-id authority and recovery tests are provisional implementation choices whose scope is a qualified local filesystem (see [FBF #238](https://github.com/JeanHuguesRobert/cogentia/issues/238) and [PR #239](https://github.com/JeanHuguesRobert/cogentia/pull/239)).

Distinguish durable reservation from generated PDF, printed incarnation, observed handoff and mission effect. No inferential shortcut between those stages, and no silent migration of existing issuance authorities.

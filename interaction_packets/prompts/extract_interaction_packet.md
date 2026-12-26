---
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
title: Extract Interaction Packet
date: '2026-05-27'
status: draft — auto-filled (frontmatter cleanup)
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/interaction_packets/prompts/extract_interaction_packet.md
last_stamped_at: 2026-06-01T00:00:00.000Z
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
update_policy: UP-DEFAULT-REVIEWED
language: en
document_role: source
document_kind: documentation
visibility: public
lifecycle_state: working
---
# Extract Interaction Packet

Analyse the raw interaction below as a traceability event.

The interaction may be:
- an email;
- a meeting note;
- a call note;
- a public post;
- a commitment;
- a decision;
- an absence of reply.

Extract:
- date;
- channel;
- sender or initiator;
- recipients or counterparties;
- the capacity in which each actor acts (personal, professional, institutional, associative, political or other), represented entity/mandate when established, and factual basis or unknown;
- interaction classification under the effective Principal's policy (institutional, personal, mixed or unknown), distinct from the disclosure level of its artifacts;
- cc or observers if any;
- subject or title;
- thread or continuity context;
- follow-up number if detectable;
- elapsed days since previous event if detectable;
- expected continuation;
- observed continuation;
- probable status;
- suggested disclosure level and concrete justification for any material restriction, including separable private/protected elements;
- minimal public summary.

Produce:
1. a YAML packet;
2. a Markdown registry line;
3. if useful, a sober follow-up draft.

Constraints:
- distinguish facts from interpretations;
- avoid psychological speculation;
- avoid automatic accusations;
- apply the [Interaction Packets disclosure method](../PACKAGE.md#classify-the-interaction-before-selecting-disclosure) and the effective Principal's policy; do not infer privacy merely from a named recipient, channel, mailbox type or draft status;
- distinguish classification, permitted disclosure and authority to send/publish; preserve genuinely private or protected elements according to the selected disclosure level;
- apply [proportionate evidentiary retention](../PACKAGE.md#conservation-et-proportionnalité-probatoire--orientation-du-principal-26-décembre-2026): propose the minimum useful retention regime independently of disclosure. For ordinary external publications, prefer the existing permalink and a concise descriptor when useful. Preserve exact content or stronger evidence only for a material need or applicable obligation; distinguish testimony, observation and reconstruction; do not duplicate already available source artifacts.
- mark unknown fields explicitly as `unknown` rather than inventing them.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Jean Hugues Robert — Tableau de bord Interaction Packets](../dashboard.md)
<!-- END_AUTO: backlinks -->

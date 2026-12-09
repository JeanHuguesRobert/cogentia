---
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
title: Follow-up Generation
date: '2026-05-27'
status: draft — auto-filled (frontmatter cleanup)
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/interaction_packets/prompts/followup_generation.md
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
---
# Follow-up Generation

Generate a sober follow-up message from the interaction packet below.

Constraints:
- concise;
- non-aggressive;
- no psychological interpretation;
- explicit request;
- explicit continuation state;
- traceability-compatible;
- allow the recipient to answer, decline, redirect, or postpone.

The follow-up should:
- recall the date of the previous message;
- restate the subject in one sentence;
- formulate one clear question or expected action;
- mention the selected disclosure level only when relevant;
- avoid pressure beyond factual traceability.


## Continuation and escalation — 2026-12-10

Apply the diplomatic Talleyrand register and the doctrine of Reality responding: a legitimate, answerable request opens cooperation; observations update the next action, not an attribution of motive. A response, including a refusal or a referral, is evidence to integrate. Do not equate an automatic acknowledgement with a substantive answer. Apply the same diligence to requests owed by the Principal as to those owed to the Principal.

Before proposing a follow-up, reconcile the source thread and other relevant channels, record the last verified observation, and check whether the objective still matters, who owes the next action, and whether a reply, commitment, or new fact changes the plan. A referral is not necessarily a failure or a conflict.

Use these optional escalation labels for the proposed next action (not for rating a person): E0 initial request; E1 ordinary reminder; E2 formal targeted request; E3 functional or hierarchical referral; E4 mediation or administrative remedy; E5 judicial remedy. Levels are not mandatory successive stages. A statutory deadline or imminent harm can justify bypassing stages. Public disclosure is orthogonal and separately governed.

Preserve a structured continuation in the existing interaction packet where useful:
- objective / expected_effect
- next_actor (principal, correspondent, third_party, or unknown)
- status (awaiting_response, action_due, draft_ready, resolved, suspended, abandoned)
- next_review_at and next_action
- escalation_level (proposed, not executed)
- earliest_followup_at (announced/requested waiting period, if applicable)
- legal_deadline (only when verified, with legal basis and triggering event; otherwise null plus the question to resolve)
- last_checked_at and observed evidence
- draft reference, if created, and send_requires_approval

Check deadlines independently: a voluntary reminder does not necessarily suspend a statutory time limit. Do not treat a planning date as a legal deadline. Preserve distinct dates for acknowledgement, human reply, substantive answer, resolution and subsequent acts. Recompute the queue after new evidence; close only on an effective result or an explicit reason for suspension/abandonment. Track incoming requests as well as outgoing requests.

The follow-up generator prepares drafts, not dispatches. Respect the current Principal's correspondence identity and archive-copy policy, disclosure boundaries and actual mandate. Avoid repeated or duplicate drafts. Periodic consolidation should expose a prioritized decision queue and its evidence, including drafts ready for review, questions requiring human judgment and deadlines, rather than automatically sending reminders.

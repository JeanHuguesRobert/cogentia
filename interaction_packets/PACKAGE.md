---
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
license: CC BY-SA 4.0
title: Interaction Packets — public-use package
date: '2026-05-27'
status: draft — auto-filled (frontmatter cleanup)
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/interaction_packets/PACKAGE.md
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
# Interaction Packets — public-use package

## Purpose

Interaction Packets is a lightweight method for anyone who wants to make public-interest démarches traceable.

It can be used by:

- citizens;
- associations;
- informal collectives;
- researchers;
- journalists;
- local initiatives;
- open-source projects;
- public-interest campaigns.

The method requires only ordinary tools:

- an email account;
- a GitHub repository or equivalent public archive;
- an AI assistant;
- Markdown;
- optional YAML.

No dedicated software is required for version 0.

## What it does

The method turns interactions into structured packets.

An interaction may be:

- an email sent to an institution;
- a reply received;
- an absence of reply;
- a follow-up;
- a refusal;
- a meeting note;
- a public commitment;
- a correction.

Each packet records observable facts:

- date;
- channel;
- sender;
- recipient or counterparty;
- subject;
- expected continuation;
- observed continuation;
- status;
- disclosure level;
- public summary.

## What it is not

It is not:

- a denunciation wall;
- a reputation score;
- a surveillance system;
- a moral tribunal;
- an automatic accusation tool.

It should not infer contempt, bad faith or hidden intentions.

It should record facts, continuations and corrections.

## Core doctrine

Transparency by default.
Exceptions must be explicit.

Legitimate exceptions include:

- medical information;
- vulnerable persons;
- physical security;
- legal confidentiality;
- explicit confidentiality obligations;
- disproportionate risk to third parties.

## Disclosure levels

- D0: strictly private;
- D1: internal traceability;
- D2: public minimal trace;
- D3: public documented trace;
- D4: full publication.

### Classify the interaction before selecting disclosure

Determine the subject and the capacity in which **each** participant acts (personal, professional, institutional, associative, political, or another represented role/mandate), using evidence rather than the communication channel or address type. A named recipient, email, personal mailbox or draft does not by itself imply a private interaction. An institutional mailbox does not make personal correspondence institutional.

Apply the effective Principal's disclosure policy. For example, [JHR's radical-transparency policy](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/interaction_packets/archive_policy.md#qualification-de-linteraction-par-la-qualit%C3%A9-des-acteurs--d%C3%A9cision-du-28-novembre-2026) treats publicity as the default for institutional activities and requires concrete grounds for confidentiality. Other Principals may choose different policies.

Distinguish interaction classification, disclosure level for each artifact or element, and authorization to publish or transmit. For mixed interactions separate public institutional material from genuinely private/protected elements; retain traceability without exposing the latter. Record the factual basis of the role assessment and any material reason for restricted disclosure; do not infer or invent role or mandate.

The user decides the disclosure policy and level, including through an applicable standing mandate. The assistant applies that policy and proposes a level for unresolved cases; a proposal does not itself authorize disclosure.

## Conservation et proportionnalité probatoire — orientation du Principal, 26 décembre 2026

La mémoire des interactions sert d'abord à retrouver les échanges, poursuivre
le travail et rendre compte des actes. Elle n'est pas un dossier judiciaire
permanent. Appliquer le Judgement et la Localité Minimale Suffisante à la
rétention : retenir le niveau le moins coûteux qui préserve les capacités
utiles et les obligations réelles, compte tenu des conséquences d'une perte.

Les régimes suivants sont une formalisation opérationnelle candidate de cette
orientation, non une hiérarchie juridique de recevabilité ni un nouveau
schéma obligatoire :

| Régime | Conservation minimale | Finalité habituelle |
|---|---|---|
| P0 — non-rétention | pas de trace durable supplémentaire | absence d'intérêt durable ou trace déjà suffisante |
| P1 — référence | identité de l'interaction, date, canal, locateur et état de l'observation | continuité ordinaire |
| P2 — descriptif | P1, objet/apport, références utiles, méthode d'accès ou dérivation | reprise cognitive sans lecture intégrale |
| P3 — conservation exacte | P2, copie fidèle unique ou référence vers une copie durable vérifiable, provenance | importance historique, engagement, risque de perte dommageable |
| P4 — preuve renforcée | P3, éléments de constatation indépendants ou autres garanties appropriées au besoin | enjeu probatoire substantiel |

Pour une contribution ordinaire sur un support externe, un permalien
effectivement obtenu est déjà une conservation utile : P1 ou P2 par défaut
pour JHN quand la rétention est autorisée. Un lien peut devenir indisponible ;
ce risque est acceptable lorsque la perte du texte exact n'aurait pas de
conséquence matérielle. Un descriptif et les sources permettent de retrouver
le sens, non de fabriquer une preuve du texte passé. Conserver un identifiant
stable et le locateur parent lorsqu'ils sont disponibles et utiles.
Distinguer ce que le Principal déclare avoir fait de ce qui a été observé,
ainsi que l'état publié du brouillon. Une URL ne prouve pas seule le contenu,
une empreinte ne prouve pas seule la publication, une reconstruction ne
constitue pas une observation historique. Un digest du texte observé est
utile s'il répond à un besoin réel ; il n'est pas une obligation de P1.

Choisir selon la valeur future de l'interaction, l'unicité de l'information,
la probabilité et la conséquence d'une perte ou contestation, l'existence
d'une autre copie, les obligations de conservation, la confidentialité,
les coûts de capture, stockage, recherche, interprétation et attention.
Élever le régime lorsqu'un engagement significatif, un délai, une obligation,
un litige, une contestation concrète ou un risque matériel justifie une
meilleure garantie ; le faire au moment où la preuve est accessible.
Un sujet controversé ou une plateforme modérable ne déclenche pas à lui
seul P3/P4. Une demande explicite de preuve ou une obligation applicable prime
sur ce défaut. Ne pas traiter une preuve faible comme forte ; consigner
l'insuffisance matérielle si le niveau nécessaire ne peut être atteint.
Ne pas effacer de traces déjà retenues sans autorité distincte.

Le niveau de rétention, les niveaux de divulgation D0–D4, l'autorisation
de conservation, l'état de vérification et les niveaux d'accès à la mémoire
sont des dimensions indépendantes. Une interaction publique n'impose pas
une archive publique ni une copie intégrale ; une interaction privée peut
requérir une conservation exacte. La politique de divulgation et les
autorisations effectives restent inchangées.

Réutiliser les Interaction Packets, les références existantes et les sources
canoniques, sans deuxième registre. Ne pas copier un corps de texte dans
l'annuaire lorsque son locateur suffit. Lors de la consultation, commencer
par le pointeur ou le descriptif ; ne résoudre et ne matérialiser le contenu
que si utile. Une indisponibilité n'est ni une suppression attribuée ni une
preuve de désaccord. Voir [COP Memory Profile](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_memory_profile.md#112-practical-access-levels)
et [Principe de Localité, redirection générative](../research/locality_principle.md#132-programmability-and-data-local-execution-principal-clarification-2026-12-22).

La qualification du niveau et son motif peuvent figurer dans le paquet
existant en termes simples. Le chemin de rattachement documentaire
[Inseme #204](https://github.com/JeanHuguesRobert/inseme/issues/204) accepte
désormais les paquets P1/P2 sans corps de texte, sous les contrôles
existants. Contrat opératoire minimal pour ce chemin : état `sent`,
direction `outbound`, date, canal, sujet et représentation résolus,
visibilité et registre concordants ; sous `interaction`,
`publication_actor`, `contribution_url` HTTPS,
`observation_status: verified`, `observed_at`,
`retention_level: P1` ou `P2` et `retention_authority`.
Une conservation ouverte exige aussi `interaction.archive_visibility: public`.
P2 ajoute `memory_descriptor.summary` ; locateur parent, référence
d'apparition, empreinte SHA-256 observée et sources de reconstruction
sont facultatifs selon la finalité. La déclaration d'observation doit
correspondre à un constat effectif ; elle ne se déduit pas de l'URL.
Une interaction déclarée mais non observée peut rester dans le registre
au niveau approprié sans être présentée comme vérifiée par ce chemin.

Le planificateur compare l'identité de l'événement et le digest enregistré
s'il existe, sans assimiler absence de digest à égalité des textes.
Une révision purement descriptive ne crée pas une nouvelle interaction ;
la référence épinglée originale reste inchangée. Le chemin historique
avec snapshot reste disponible. P3/P4 peuvent aussi réutiliser une copie
exacte existante sans la reproduire dans le paquet. Le premier profil
opératoire qualifié ajoute, sous `interaction`, `exact_copy_ref`
(lien Git épinglé vers un segment du journal d'apparitions Ubikia),
`appearance_ref`, `publisher`, `text_snapshot_sha256` et
`integrity_sha256` ; conserver le descriptif P2. Le lecteur vérifie
l'identité de l'apparition, les empreintes, le locateur et la garde.
P4 ajoute des références `evidence_refs` (kind, source_ref épinglé,
sha256 des octets) vers des pièces complémentaires déjà conservées
dans `interaction_packets/evidence/YYYY/`. Leur pertinence et leur
force probatoire relèvent du Judgement, pas du contrôle des empreintes.
Réutiliser les formats et gardes existants ; les autres supports de
stockage seront qualifiés au besoin. Voir le
[contrat opérateur Inseme](https://github.com/JeanHuguesRobert/inseme/blob/ef580d5425fcb012d557b8416cca74045990a3ba/docs/provisional-twins-multi-instance.md).
L'absence de la copie ou une divergence ne justifie pas un déclassement
silencieux. Une pièce privée ne peut être mobilisée par un paquet ouvert.
La qualification synthétique des quatre régimes est acquise, ainsi que
la lecture P3 d'une archive réelle avec un paquet de test non persisté.
Le premier rattachement P1/P2 réel reste à constater. Une limite d'import ne justifie pas de relever
artificiellement la rétention. Aucun changement de schéma SQL ni
d'autorité d'émission ne découle de cette évolution.

## Minimal repository structure

```text
interaction_packets/
  README.md
  overview.md
  PACKAGE.md
  mail_trace.md
  mail_trace_pipeline.md
  prompts/
    extract_interaction_packet.md
    followup_generation.md
    update_registry.md
  packets/
    YYYY/
      YYYY-MM-DD-short_subject.yaml
```

## Minimal workflow

```text
1. Send or receive an interaction.
2. Ask the AI assistant to extract an interaction packet.
3. Review the proposed YAML and Markdown line.
4. Apply the Principal's disclosure policy; request a decision only for unresolved material cases.
5. Commit the packet to Git.
6. Optionally publish or share a readable summary.
```

## Prompt to use

```text
Analyse this interaction as an Interaction Packet.

Extract observable facts only.

Produce:
1. a YAML packet;
2. a Markdown registry line;
3. if useful, a sober follow-up draft.

Do not psychologize.
Do not accuse.
Distinguish facts, interpretations and unknowns.
Identify the capacity in which each participant acts.
Apply the effective Principal's disclosure policy; flag unresolved material cases.
Distinguish classification from permission to publish or transmit.
```

## Standard statuses

Recommended statuses:

- `sent`
- `reply_received`
- `reply_received_negative`
- `reply_received_positive`
- `no_response_detected`
- `followup_sent`
- `redirected`
- `closed`
- `corrected`
- `superseded`

Important distinction:

`no_response_detected` is not the same as `no_response`.

The first means only that no reply has been found at the time of inspection.

`superseded` means that a packet is intentionally kept as a historical state, but another consolidated packet is now the reference for the current state of the same case.

## Follow-up events and secondary continuations

An Interaction Packet may contain a `follow_up` section when the original interaction produces secondary but connected events.

Use `follow_up` when:

- the same case continues after a reply;
- a document is forwarded to related stakeholders;
- an internal archive correction is made;
- a public notification documents a previous institutional step;
- a new event updates the status but does not create a new autonomous case.

Create a new packet only when:

- a new counterparty becomes the main actor of a distinct interaction;
- the expected continuation is different;
- the case now has its own timeline, status and outcome.

Example:

```yaml
follow_up:
  - date: "YYYY-MM-DD"
    time: "HH:MM"
    direction: "outbound"
    channel: "email"
    event: "Stakeholders informed"
    summary: >
      Related actors were informed of the already documented primary interaction.
    status: "sent"
```

## Consolidated packets and superseded packets

A case may evolve after its first documentation. For example:

```text
initial request → procedural refusal or redirection → written contribution accepted → related stakeholders informed
```

When this happens, avoid two opposite errors:

- deleting the initial packet too quickly, which erases the history of the case;
- leaving several packets active for the same case, which creates ambiguity.

Recommended rule:

- keep the initial packet if it has historical value;
- mark it as `superseded`;
- point it to the consolidated packet;
- make the register and dashboard point to the consolidated packet.

Example:

```yaml
status: "superseded"
superseded_by: "interaction_packets/packets/YYYY/YYYY-MM-DD-consolidated-case.yaml"
superseded_reason: >
  This packet documented the initial state of the case. The case later evolved
  after a new documented event. The consolidated packet now tracks the current
  state of the case.
```

The distinction to preserve is:

```text
new fact in the same case → follow_up
new counterparty with autonomous stakes → new packet
older state replaced by consolidated state → superseded_by
traceability omission corrected later → archive correction / follow_up
```

## Public register example

```md
| ID | Date | Subject | Counterparty | Follow-up | Days elapsed | Status | Disclosure |
|---|---:|---|---|---:|---:|---|---|
| 2026-05-04-001 | 2026-05-04 | Session MareNostrum | Université de Corse | 0 | 1 | Reply received: negative | D2 |
```

## YAML packet example

```yaml
id: 2026-05-04-001
channel: email
date: 2026-05-04
subject: "Session MareNostrum"
from: "Sender name"
to:
  - "institution@example.org"
thread_detected: true
reply_detected: true
reply_date: 2026-05-05
status: "reply_received_negative"
disclosure: "D2"
public_summary: "Request sent. Negative reply received the next day."
notes:
  - "Initial assumption corrected after thread inspection."
```

## Extended YAML packet example

```yaml
id: 2026-05-25-001
type: "interaction_packet"
status: "active"
created: "YYYY-MM-DD"
last_updated: "YYYY-MM-DD"
disclosure: "D2"
subject: "Public-interest contribution"

current_status:
  label: "Contribution transmitted; stakeholders informed; awaiting report"
  details:
    - "Contribution transmitted through the relevant institutional channel."
    - "Related stakeholders informed."
    - "Specific acknowledgment not yet detected."

follow_up:
  - date: "YYYY-MM-DD"
    time: "HH:MM"
    direction: "outbound"
    channel: "email"
    event: "Stakeholders informed"
    summary: >
      Related actors were informed of the documented primary interaction.
    status: "sent"
```

## Minimal public page

A public readable page should explain:

- what was requested;
- when it was requested;
- what answer was received, if any;
- what correction was made, if any;
- what remains open.

It should avoid:

- emotional escalation;
- personal attacks;
- speculative motives;
- unnecessary private details.

## Why this matters

Many public-interest démarches disappear into private inboxes.

Interaction Packets make them:

- dateable;
- reviewable;
- correctable;
- shareable;
- reusable;
- auditable.

The method helps transform isolated correspondence into civic memory.

## Version 0 rule

Do not automate too early.

First stabilize the protocol manually with:

- copy/paste;
- AI extraction;
- human validation;
- Git commits.

Automation should come only after repeated use shows what is stable.
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Extract Interaction Packet](prompts/extract_interaction_packet.md)
- [Jean Hugues Robert — Tableau de bord Interaction Packets](dashboard.md)
- [Interaction Packets — Tableau de bord (JHR)](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/interaction_packets/dashboard.md)
<!-- END_AUTO: backlinks -->

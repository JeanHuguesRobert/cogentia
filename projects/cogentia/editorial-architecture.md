---
title: Cogentia — Architecture éditoriale
subtitle: Publication continue, éditions immuables, asymétrie fond/forme et triptyque éditorial
author: Jean Hugues Noël Robert
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-12-04'
version: '0.1'
status: working-paper
language: fr
license: CC BY-SA 4.0
document_role: operational
document_kind: working-note
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: generated
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: 926db54b56be9fc082439e2a6f0886fa98ae3225
  origin_date: '2026-12-04'
  derived_from:
    - scripts/lib/living-book-factory/scaffold.js
    - projects/cogentia/living-book.yml
review:
  status: unreviewed
  reviewed_by: []
---

# Cogentia — Architecture éditoriale

## 1. Modèle général

```text
Traces primaires / archives / contributions du Réel
  │
  ▼
Qualification critique et intégration au Corpus vivant
  │
  ▼
Intention éditoriale et sélection
  │
  ▼
Projection candidate (Livre / Magazine / Annexes)
  │
  ▼
Contrôles de couverture et revue
  │
  ▼
FREEZE (déclaration datée, commit source scellé, empreintes SHA-256)
  │
  ▼
Édition immuable (HTML, PDF, EPUB, tirage papier singulier)
  │
  ▼
Réponses du Réel / traces ultérieures
  │
  ▼
Retour au Corpus vivant sans réécriture de l'édition gelée
```

Règle absolue :
> **Freeze the edition, never the next projection.**

## 2. Asymétrie éditoriale

> **Le contenu nouveau est contraint par l'histoire du contenu ; la forme nouvelle n'est pas contrainte par l'histoire des formes.**

- **Continuité épistémique du fond** : les corrections sont du contenu de premier ordre. Une erreur découverte n'est jamais effacée furtivement.
- **Liberté esthétique de la forme** : chaque projection peut réinventer sa mise en page, sa typographie et son découpage.

## 3. Triptyque fonctionnel

> **Le corps principal raconte. Le magazine actualise. Les annexes démontrent.**

- **Livre** : récit et synthèse durable.
- **Magazine** : deltas, chroniques et flux fédéré.
- **Annexes** : corpus de preuves, méthodologies, sources.

## 4. Double temporality Janus (Passé / Futur)

Ce Livre Vivant adopte une architecture explicitement janusienne :

```text
PASSÉ
→ Reconstitution historique, archives documentées, causalités prouvées

JANUS (Frontière étanche des régimes de preuve)

FUTUR
→ Scénarios possibilistes, hypothèses, Reality Tests et capacités à ouvrir
```

> **Le passé se prouve par traces et documents ; le futur s'explore par hypothèses falsifiables et épreuves du Réel. Leurs régimes de preuve ne doivent jamais être fusionnés silencieusement.**


## 5. Frontière de contribution et non-substitution

Le lecteur ou contributeur peut proposer des corrections, objections ou traces via les surfaces dédiées (`site/contribuer.html`).
Ces propositions ne deviennent des modifications du Corpus qu'après qualification et Acte éditorial humain explicite.

## Présentation permanente et éditions datées

[Introducing Cogentia](manuscript/01-introducing-cogentia.md) constitue la matrice permanente, distincte du magazine inaugural « Noël 2026 — L’atelier ouvre ses portes ». Les états de maturité, coûts, preuves et conditions d’accès relèvent des éditions datées. Décision du Principal du 4 décembre 2026, #354 et #355.

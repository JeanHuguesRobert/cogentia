---
title: Cogentia — Déploiement
language: fr
author: Jean Hugues Noël Robert
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-04'
license: CC BY-SA 4.0
status: working-paper
document_role: index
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

# Architecture de déploiement — Cogentia

- **Hôte cible :** `cogentia.acorsica.org`
- **Statut observé le 28 décembre 2026 :** [première publication vérifiée le 19 décembre](https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-7873850430), HTTP 200 confirmé aujourd’hui. La composition de travail la plus récente n’est pas encore servie ; le profil récurrent inter-dépôt et l’admission opérationnelle restent à établir dans [#274](https://github.com/JeanHuguesRobert/cogentia/issues/274).
- **Autorité opérationnelle :** Operium possède la responsabilité exclusive des déploiements et modifications DNS.

## Raccordement à la publication commune (28 décembre 2026)

Le [profil opérationnel](publication-profiles.json) utilise le contrat existant `living-book.publication-profiles/v1`. Il identifie l'origine, la projection de travail et les surfaces statiques gérées. Il ne contient aucune autorité de déploiement.

Le candidat interdépôts préparé par le noyau commun a passé le contrôle Operium (24 fichiers). La demande au broker a retourné `owner_publication_delegation_required` avant tout effet. Le [planificateur d'enrôlement existant](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/scripts/ops/plan-living-book-owner-enrollment.py) accepte maintenant le profil explicite et les releases initiales dont le reçu est vérifiable. Le programme propriétaire `scripts/super/install-living-book-publication.py` conserve le verrou, la preuve SHA-256, l'inventaire exact et l'autorité du propriétaire ; seule l'identité de la release initiale est désormais admise au même titre qu'une release récurrente.

Préparation en lecture seule depuis le dépôt Barons-Mariani (chemins locaux Fracta2) :

```sh
python3 -B scripts/ops/plan-living-book-owner-enrollment.py \
  --profiles ../cogentia/projects/cogentia/deploy/publication-profiles.json \
  --book cogentia --migrate-owner
```

L'installation protégée du propriétaire et l'inscription au calendrier ONA ne sont pas attestées par ce plan. Aucune migration d'origine ni activation n'est réalisée par le planificateur.

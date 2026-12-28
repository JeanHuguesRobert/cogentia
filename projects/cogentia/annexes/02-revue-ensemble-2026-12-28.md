---
title: "Revue d'ensemble de la composition à dix-huit chapitres"
author: "ChatGPT — relecture interne, sous la direction éditoriale de Jean Hugues Noël Robert"
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-28'
version: '0.1'
status: working-paper
license: CC BY-SA 4.0
language: fr
document_role: derived
document_kind: review
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: conversation
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: https://github.com/JeanHuguesRobert/cogentia/issues/356
  origin_date: '2026-12-28'
  derived_from:
    - https://github.com/JeanHuguesRobert/cogentia/tree/80d1e968ac046a7d17063f80895f56dd61a6407f/projects/cogentia
    - projects/cogentia/annexes/01-revue-interne-2026-12-28.md
    - https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8164898928
review:
  status: unreviewed
  reviewed_by: []
---

# Revue d'ensemble du 28 décembre 2026

## Périmètre

La première composition à dix-huit chapitres est enregistrée dans le commit 80d1e968ac046a7d17063f80895f56dd61a6407f. Elle comprend également deux textes du Magazine et une annexe de revue. Les dix-huit chapitres sont publiés à 21:31:35 UTC (22:31:35 en France), selon le reçu de publication ONA de la release 0fb00edb29e59c2e846f11d99cc94f5956575f55549177357a5ff1ebf8cd9ea9 ; les 24 fichiers sont vérifiés en HTTPS. SHA-256 du reçu : ada9c5e272f636e46ccc695e1c4b7f0184452c4dd0f78041e8642de512e4272b.

Cette seconde revue est interne et corrélée : le rédacteur ChatGPT est aussi le relecteur. Elle complète la première revue de onze chapitres, qu'elle ne remplace pas. Elle examine la structure complète, les renvois, les passages significatifs et les affirmations dont la qualification demande une attention particulière ; elle ne prétend pas avoir soumis chaque assertion à un contrôle scientifique indépendant.

## Contrôles déterministes et documentaires

| Objet du contrôle | Résultat sur la composition examinée |
|---|---|
| Manuscrit | 18 chapitres, 29 241 mots hors frontmatter |
| Composition complète | 21 textes, 31 242 mots, comptage par séparation d'espaces |
| Références GitHub à des objets | 159 adresses distinctes, ancres retirées : 154 objets vérifiés localement, 5 via API |
| Issues et commentaires | 35 adresses distinctes, toutes vérifiées via API |
| Dépôts GitHub cités sans chemin | 5 dépôts publics vérifiés via API |
| Liens Markdown relatifs | Aucun fichier cible manquant dans les liens examinés |
| Sites de nos projets | 8 adresses distinctes, HTTP 200 après éventuelle redirection |
| HTML du lecteur public | 44 identifiants distincts ; 22 liens internes, aucune cible manquante |
| Autres références externes | 12 adresses du chapitre 17 : textes ou notices consultables, DOI de Grassé confirmé par notice bibliographique ; WikiWikiWeb accessible mais contenu dépendant de JavaScript |

L'existence d'une source ne suffit pas à valider son interprétation. L'accès au texte intégral de Grassé n'a pas été établi via le DOI ; sa référence est confirmée par les notices de [Bologne](https://apice.unibo.it/bin/view/Publication/StigmergyGrasse59?language=en) et [CiNii](https://cir.nii.ac.jp/crid/1362544420889208704?lang=en). Les liens vers main ou master constituent des entrées vivantes, non des preuves immuables. Les contrôles d'existence des objets GitHub ne couvrent pas exhaustivement leurs ancres.

## Objections et corrections

| Constat | Disposition |
|---|---|
| L'introduction propose encore les parcours de l'ouvrage à onze chapitres. | Cinq parcours de lecture couvrant l'ensemble ; définition locale de Judgment, COP, CPS, MCP, ONA et Factory. |
| Le chapitre 7 décrit une photographie de l'infrastructure antérieure à l'automatisation de publication ; le chapitre 8 décrit le travail de rédaction avant son aboutissement. | Renvois aux chapitres 12–14 et 16 ; distinction entre rédaction assistée et publication autonome. Conservation des observations datées. |
| Le chapitre 11 peut être lu comme une assertion d'état actuel du Sleep Cycle. | Précision temporelle ; l'exemple conserve sa valeur épistémologique. |
| Le chapitre 12 renvoie au chapitre 8 pour l'échec du Sleep Cycle alors que l'observation figure au chapitre 7. | Correction du numéro, et renvoi explicite au chapitre 13. |
| Le README du manuscrit présente une structure Janus générique en deux parties qui ne correspond pas au sommaire réellement sélectionné. | Cinq ensembles de lecture et renvoi à la sélection canonique ; Janus reste une articulation du passé et du futur. |
| Le site d'accueil et le texte de participation parlent de l'échéance de Noël au futur. | Actualisation au 28 décembre ; aucune affirmation de qualification du pilote externe. |
| La mention du directeur éditorial ne suffit pas à rendre visible l'ampleur de la rédaction assistée. | Attribution explicite dans l'introduction et les mentions générées, sans changement de responsabilité institutionnelle. |

La récurrence des mêmes exemples (échec du Judgment, Sleep Cycle, reprise F3, automatisation du Livre) a une fonction pédagogique : les chapitres les examinent sous des angles distincts. Les mesures et leurs limites doivent cependant rester cohérentes. Les doublons strictement inutiles pourront être réduits lors d'une nouvelle lecture ; il ne s'agit pas de supprimer les points d'entrée utiles à des lecteurs suivant des parcours différents.

## Questions encore ouvertes

- Une revue décorrélée doit notamment examiner les affirmations historiques, les filiations informatiques, les contrats techniques et les interprétations scientifiques.
- Des lecteurs étrangers au projet doivent éprouver la compréhension de l'introduction, des notions et des exemples. Un parcours annoncé n'est pas encore un parcours éprouvé.
- Les jalons du chapitre 18 constituent des questions expérimentales, pas des résultats acquis : notamment la livraison reproductible à un autre Principal, les deux Odyssées et la coopération humaine effective.
- Le livre gagnera à accueillir des schémas explicatifs, des études de cas complètes, des objections externes et des contributions de ses Amis conceptuels. Les schémas de responsabilité existants ne sont pas des cartes exhaustives des processus déployés.
- La relecture ne certifie ni la maturité de Cogentia ni la vérité de l'ensemble de la doctrine. Elle n'est ni une ratification nouvelle ni un gel.

La composition demeure publique, révisable et ouverte aux contributions. La revue est une étape de sa propre ontogenèse.

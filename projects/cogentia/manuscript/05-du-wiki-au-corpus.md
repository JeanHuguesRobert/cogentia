---
title: "Du Wiki au Corpus Vivant"
subtitle: "Hypertexte, mémoire partagée et programmabilité"
author: "Cogentia — rédaction assistée par ChatGPT"
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-28'
version: '0.1'
status: working-paper
license: CC BY-SA 4.0
language: fr
document_role: derived
document_kind: manuscript
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: conversation
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: https://github.com/JeanHuguesRobert/cogentia/issues/356
  origin_date: '2026-12-28'
  derived_from:
    - research/d2lab_wikis_are_here_to_stay.md
    - https://github.com/JeanHuguesRobert/simpli/blob/50e88a49a475b42e46d25b13dab20931139d5cea/README.md
    - https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularHello
    - https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularApiExample1
    - https://github.com/JeanHuguesRobert/Inox/blob/309f050836034535aab28a332ee9612f973a01ca/README.md
    - https://github.com/JeanHuguesRobert/pertitellu/blob/378c613421519dfb4e11e9d7b94f25f9225b1c9e/wiki/Accueil.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/1da7ae9f5058043ff919e7b3fcfb83cd647efb93
    - https://github.com/JeanHuguesRobert/cogentia/commit/6fdbbed914b3634cbfa463019fb715bc145317ed
    - https://github.com/JeanHuguesRobert/cogentia/commit/3d60637aa5932687fcef49076ce1b5b1f46d6eab
    - https://github.com/JeanHuguesRobert/cogentia/commit/e5e90072967e53a6bfc6900bbaef2c8ca1394d98
    - https://github.com/JeanHuguesRobert/cogentia/commit/14c30e44c050addb9a9301f1aed5231a87e9cde8
    - https://github.com/JeanHuguesRobert/cogentia/commit/d35598e76dc030563d21680e8b1a2ec9e0f53ca9
    - research/cogentia_commons_living_corpus.md
review:
  status: unreviewed
  reviewed_by: []
---

# Du Wiki au Corpus Vivant

Un Wiki change le statut du lecteur : il peut devenir contributeur, compléter une page, créer un lien, rendre visible une objection. Cette transformation importe autant à Cogentia que les techniques d'inférence. Un agent qui ne conserve que des conversations éphémères ne dispose pas encore d'un atelier de connaissances commun avec ses interlocuteurs.

## 2006–2016 — Des wikis qui durent et qui s'exécutent

L'ambition de D2Lab, « Wikis are here to stay », associait la pérennité des connaissances à celle de leur infrastructure. L'[enquête historique sur D2Lab](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/d2lab_wikis_are_here_to_stay.md) distingue les services effectivement exploités et le projet de stockage mutualisé entre proches. Elle retrouve la continuation du volet Wiki dans SimpliWiki et SimpliJs.

Une page conservée de SimpliWiki porte une date du 13 septembre 2010. Le [README de SimpliJs](https://github.com/JeanHuguesRobert/simpli/blob/50e88a49a475b42e46d25b13dab20931139d5cea/README.md) mentionne, dans sa feuille de route d'avril 2016, l'intégration de Kudocracy et la simplification de l'héritage des pages. Le Wiki était ainsi envisagé comme environnement de coopération et pas uniquement comme encyclopédie.

Plus surprenant : la [page AngularHello](https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularHello), datée du 29 janvier 2011, contient un champ HTML et une expression liée à sa valeur :

```html
Your name: <input type="text" name="yourname" value="World"/>
<hr/>
Hello {{yourname}}!
```

Elle invite explicitement à exécuter la page par la commande « run ». Le lecteur peut donc interagir avec ce qui est décrit. La [page AngularApiExample1](https://github.com/virteal/SimpliWiki/blob/ce67cde60a81baca560be81ad3367745833a41ca/wiki/AngularApiExample1) va plus loin : son code utilise sw_api(), getPage et putPage pour lire et écrire des pages. Ces exemples attestent la conception programmable ; ils ne prouvent pas que l'ancien runtime soit encore disponible.

Le passage d'une page éditable à une page exécutable modifie l'espace des contributions. Il devient possible de partager une représentation, un calcul, une interface et la procédure qui modifie une connaissance. Il faut alors distinguer la lecture, l'exécution et le droit d'effectuer un changement.

## 2023 — Une vision informatique explicite

Le [README d'Inox du 25 janvier 2023](https://github.com/JeanHuguesRobert/Inox/blob/309f050836034535aab28a332ee9612f973a01ca/README.md) annonce le projet d'un système distribué piloté par IA, conçu comme un organisme informatique évolutif. Le texte décrit une machine génératrice, des dialectes extensibles, des programmes produits à partir de spécifications de haut niveau et l'ambition d'orchestrer des acteurs. Il précise également que cette orchestration n'est pas disponible à l'époque.

Ce document établit une intention architecturale antérieure à Cogentia. Il fournit un pont entre la programmabilité des pages de SimpliWiki, l'exécution d'Inox et les travaux ultérieurs d'orchestration.

## 2025 — Le Wiki devient la mémoire d'un agent

Le [4 novembre 2025](https://github.com/JeanHuguesRobert/pertitellu/blob/378c613421519dfb4e11e9d7b94f25f9225b1c9e/wiki/Accueil.md), le Wiki du Pertitellu annonce qu'Ophélia tient compte de ses pages pour répondre aux citoyens. Le lendemain, l'historique de Survey documente l'actualisation d'un résumé du Wiki destiné au prompt système.

Le Wiki cesse alors d'être uniquement un lieu dans lequel les humains lisent et écrivent. Il devient une ressource cognitive pour l'assistante. Une page corrigée peut modifier ce que l'agent sera en mesure de répondre ultérieurement, sans réentraîner le modèle. Ce mécanisme de résumé doit être distingué des futures techniques de recherche documentaire et de récupération de contexte.

## Mai–juin 2026 — Un Wiki distribué entre dépôts

Le [15 mai 2026](https://github.com/JeanHuguesRobert/cogentia/blob/1da7ae9f5058043ff919e7b3fcfb83cd647efb93/README.md), Cogentia se présente déjà comme l'outillage cognitif d'un Corpus de cinq dépôts : MareNostrum, FractaVolta, Cogentia, Inseme et Barons-Mariani. Une interface CLI gère un registre, des adresses canoniques, la vérification des liens et des continuations.

La structure ressemble à un hypertexte dont les pages appartiennent à plusieurs projets. Mais un lien n'est plus seulement un chemin de navigation : il peut identifier une source, une dérivation ou un travail en attente. Un commit donne accès à un état historique déterminé ; une issue permet de conserver un problème ouvert.

Le [22 mai](https://github.com/JeanHuguesRobert/cogentia/commit/6fdbbed914b3634cbfa463019fb715bc145317ed), une correction rend la production des backlinks idempotente en triant les références par dépôt source et chemin. Le commit rapporte deux exécutions consécutives : la première normalise 79 blocs de backlinks, la seconde ne modifie aucun fichier. C'est un exemple précis de maintenance réactive sans bruit : un recalcul sur des entrées inchangées ne doit pas produire un nouveau changement significatif.

Le [29 mai](https://github.com/JeanHuguesRobert/cogentia/commit/3d60637aa5932687fcef49076ce1b5b1f46d6eab), l'outillage des produits dérivés délègue aussi certaines mises à jour à des agents via des continuations. La différence est essentielle : un backlink peut être calculé de manière déterministe, tandis que réviser un tutoriel après un changement de fond peut demander un jugement.

Le [9 juin](https://github.com/JeanHuguesRobert/cogentia/commit/e5e90072967e53a6bfc6900bbaef2c8ca1394d98), un document de stabilisation du Living Corpus rassemble les principes d'une mémoire navigable, versionnée et reprenable.

## Décembre 2026 — Notre Corpus et la Renaissance du Wiki

Le [12 décembre](https://github.com/JeanHuguesRobert/cogentia/commit/14c30e44c050addb9a9301f1aed5231a87e9cde8), la définition de Notre Corpus affirme son indépendance vis-à-vis du support technique. Il comprend non seulement des textes, mais aussi des expériences, logiciels, intentions, décisions, preuves, méthodes, capacités formalisées et leurs relations.

Git et GitHub sont des supports actuels. Le Corpus ne s'y réduit pas. Une ressource extérieure peut en faire partie par une référence gouvernée, et une vue générée ne devient pas pour autant l'autorité de sa source.

Le [13 décembre](https://github.com/JeanHuguesRobert/cogentia/commit/d35598e76dc030563d21680e8b1a2ec9e0f53ca9), le Principal relie explicitement ces travaux à la Renaissance du Wiki : Confederated AI-Assisted Programmable Wiki. Chaque Wiki personnel ou collectif conserve sa propre autorité. Les participants peuvent échanger des références, des programmes, des capacités, des paquets et des preuves sans fusionner leurs mémoires privées ni dépendre d'un opérateur commun unique.

Une page programmable peut présenter un texte, des données ou un programme ; son adresse demeure un point d'entrée stable. La même connaissance peut être projetée sous forme statique, exécutée côté serveur ou rendue interactive. Inox propose un vocabulaire extensible de verbes et de dialectes ; Fractanet et COP explorent l'exécution distribuée et gouvernée ; Cogentia apporte la continuité cognitive et l'assistance à la programmation.

La coopération peut également être située dans l'interface : un lecteur demande de l'aide sur un objet précis ; une règle déterministe répond immédiatement si elle suffit ; une question nécessitant un jugement devient une continuation adressable. L'agent du lecteur, le Guide du site et le lecteur lui-même peuvent ainsi coopérer sans que chaque page doive incorporer son propre fournisseur de modèle.

Cette architecture est une direction de recherche, non une description d'un Wiki confédéré entièrement opérationnel. Les cas d'application et leur qualification sont documentés dans [The Cogentia Commons Living Corpus](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cogentia_commons_living_corpus.md). Les Livres Vivants en constituent déjà une famille de projections éditoriales et interactives.

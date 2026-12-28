---
title: "Genèse de Cogentia — de la transmission cognitive à l'assistance par ordinateur"
author: "Cogentia — rédaction assistée par ChatGPT"
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-28'
version: '0.3'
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
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/e47f98cfdb5d37c6101b00049a46392beb896ebd/research/backup_blogpost.md
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/41f37747a947605b1315980a50af0848b96a4b4f/research/opheline_ophelia_pertitellu_genesis.md
    - https://github.com/JeanHuguesRobert/survey/commit/34e34424da304991fde02250edc50f35629a8877
    - https://github.com/JeanHuguesRobert/survey/commit/cc9dab5017e1a2db8a865f422841c827aa64b530
    - https://github.com/JeanHuguesRobert/survey/commit/bb577a4d177f13e73c5b364d58d361b2dcc51015
    - https://github.com/JeanHuguesRobert/survey/commit/83dbc4e0ea7a7e6d7bdc98a40eed5759393e40ba
    - https://github.com/JeanHuguesRobert/pertitellu/blob/378c613421519dfb4e11e9d7b94f25f9225b1c9e/wiki/Accueil.md
    - https://github.com/JeanHuguesRobert/survey/commit/3e4f441105b4caf194f5c53d2a2ccb5e531938bd
    - https://github.com/JeanHuguesRobert/survey/commit/005945771db16cc0a3852410a362db9c7ceff052
    - https://github.com/JeanHuguesRobert/inseme/commit/1cdac1ccecfec8b8e5b82802d3084eaf012af20c
    - https://github.com/JeanHuguesRobert/cogentia/commit/86784822
    - https://github.com/JeanHuguesRobert/cogentia/blob/f82c5213/README.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/01606ce7c78dcedf707d1a3c3b6f47e2f3f26505/congentia-project.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/0946336085c77dd635a68115cf3933c08d972978/cogentia-digital-twin.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/0c6d272e63b2e0fac15de9a6e7949f4aa6f62aa5/README.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/4441e645d3fe725d6749d3fa073d5f142df84194
    - https://github.com/JeanHuguesRobert/cogentia/commit/81774affd6f3498237e27c35c3257f40c5dcb2f5
    - https://github.com/JeanHuguesRobert/cogentia/commit/2c67cf297d17ae88c43e4f88b9cc19992e491c11
    - https://github.com/JeanHuguesRobert/cogentia/commit/b0dd452a0db2b5b49e25103d6c942265bb094652
review:
  status: unreviewed
  reviewed_by: []
---

# Genèse de Cogentia

Cogentia se raconte aujourd'hui avec les instruments qu'il a contribué à construire. Ce chapitre est une première reconstitution historique produite par ses agents, sous la responsabilité éditoriale de Jean Hugues Noël Robert. Les archives permettent de retrouver les formulations successives du projet, et de comprendre comment des préoccupations initialement distinctes ont convergé.

## Octobre 2025 : de la consultation citoyenne à Ophélia

L'une des racines de Cogentia est une expérience civique à Corte. Le [20 octobre 2025](https://github.com/JeanHuguesRobert/survey/commit/34e34424da304991fde02250edc50f35629a8877) commence l'histoire Git de Survey, une plateforme de consultation citoyenne. Le wiki collaboratif, les propositions citoyennes et la consultation s'y associent progressivement. Le [28 octobre](https://github.com/JeanHuguesRobert/survey/commit/cc9dab5017e1a2db8a865f422841c827aa64b530), un commit documente la synchronisation du wiki avec le dépôt GitHub du Pertitellu.

Ce même jour, une expérience de terrain illustre la différence entre information publiée et information effectivement accessible : les participants qui souhaitent assister au conseil municipal ne parviennent pas à rejoindre la séance à temps. L'épisode et la bifurcation vers une assistance civique artificielle sont documentés dans [D'Ophéline à Ophélia](https://github.com/JeanHuguesRobert/barons-Mariani/blob/41f37747a947605b1315980a50af0848b96a4b4f/research/opheline_ophelia_pertitellu_genesis.md), note historique du 27 août 2026.

Le [30 octobre 2025](https://github.com/JeanHuguesRobert/survey/commit/bb577a4d177f13e73c5b364d58d361b2dcc51015), un commit intitulé « Agent conversationnel AI, WIP » ajoute la page Bob. Le [2 novembre](https://github.com/JeanHuguesRobert/survey/commit/83dbc4e0ea7a7e6d7bdc98a40eed5759393e40ba), la configuration devient adaptable à d'autres communes et le message du commit nomme « IA Ophélie à Corte ».

Le [4 novembre, à 17 h 52 UTC](https://github.com/JeanHuguesRobert/pertitellu/blob/378c613421519dfb4e11e9d7b94f25f9225b1c9e/wiki/Accueil.md), le wiki du Pertitellu enregistre cette annonce :

> Nouveau (4/11/2025) : Ophélia, l'assistante civique IA, tient compte du wiki pour répondre, c'est sa "mémoire".

Le lendemain, le [code de synchronisation du wiki](https://github.com/JeanHuguesRobert/survey/commit/3e4f441105b4caf194f5c53d2a2ccb5e531938bd) met en place l'actualisation d'un résumé destiné au prompt système de Bob. Une première forme de mémoire documentaire explicite se trouve ainsi reliée à l'agent.

Ophélia ne représente pas une personne numérisée : elle incarne une fonction d'assistance civique. La continuité de cette fonction, le recours à une mémoire externe et l'adaptation à plusieurs contextes locaux constituent des antécédents fonctionnels de Cogentia et de ses jumeaux numériques. Cela ne suppose pas une continuité intégrale de code entre les systèmes.

## Avant Cogentia : transmettre une vie de pensée

Le 30 octobre 2025 est la date de publication consignée dans l'archive de [Backup](https://github.com/JeanHuguesRobert/barons-Mariani/blob/e47f98cfdb5d37c6101b00049a46392beb896ebd/research/backup_blogpost.md), un récit prospectif de Jean Hugues Noël Robert où un jumeau numérique prend la parole après la mort biologique de son sujet. Le texte a été réintégré au Corpus le 24 juillet 2026 à partir d'une transcription fournie par l'auteur ; l'URL de publication originale était alors indisponible. Il ne s'agit pas du compte rendu d'une expérience accomplie, mais d'une fiction qui expose une intention : éviter que la disparition d'une personne entraîne celle de l'organisation singulière de ses connaissances et de son expérience.

Une archive conserve les écrits d'une personne. Le projet esquissé dans Backup ambitionne davantage : conserver des relations entre ces écrits, des méthodes de raisonnement, des dispositions et des façons d'agir, pour rendre ce patrimoine cognitif mobilisable.

Cette publication constitue un antécédent documenté. Elle ne suffit pas à dater la première conception de Cogentia ; la recherche de ses racines antérieures reste ouverte.

## Décembre 2025 : coordonner les agents

Le rapprochement des deux lignées, personnelle et collective, mérite d'être étudié : le premier commit de l'agent Bob et la date de publication consignée dans l'archive de Backup coïncident au 30 octobre 2025. Le lien causal précis reste à documenter.

Dès le 21 novembre, l'historique de Survey témoigne de travaux sur une API, un serveur MCP et un widget Ophélia. Le [7 décembre](https://github.com/JeanHuguesRobert/survey/commit/005945771db16cc0a3852410a362db9c7ceff052), le dépôt accueille un paquet logiciel nommé cop-core : Cognitive Orchestration Protocol. Le commit présente un projet de coordination distribuée et fiable des agents, avec des interfaces d'agent, de bus, de stockage, un ordonnanceur et un test. Il s'agit d'une implémentation en cours, non d'une preuve de service opérationnel achevé.

Le [24 décembre](https://github.com/JeanHuguesRobert/inseme/commit/1cdac1ccecfec8b8e5b82802d3084eaf012af20c), Survey est intégré à Inseme. Ainsi, bien avant la création du dépôt Cogentia en mars 2026, sont déjà documentées plusieurs préoccupations qui deviendront centrales : la mémoire explicite, la pluralité des agents et de leurs incarnations, et l'orchestration de leurs travaux.

## Mars 2026 : se connaître soi-même

Le dépôt Git de Cogentia commence le [2 mars 2026](https://github.com/JeanHuguesRobert/cogentia/commit/86784822). Son [premier document de présentation](https://github.com/JeanHuguesRobert/cogentia/blob/f82c5213/README.md) porte un titre significatif : « Cogentia (KYS) – Know YourSelf (MVP) ».

L'expérience proposée consiste à demander à son propre assistant d'IA d'inférer des caractéristiques cognitives et comportementales à partir des interactions qu'il connaît. Le résultat souhaité prend la forme de mesures approximatives, exprimées relativement à une population de référence et accompagnées d'indications d'incertitude. Le document propose également un partage anonyme des profils, et envisage un encadrement institutionnel par PrivAI.

Dès le 6 mars, la [spécification française du projet](https://github.com/JeanHuguesRobert/cogentia/blob/01606ce7c78dcedf707d1a3c3b6f47e2f3f26505/congentia-project.md) développe un cadre plus large :

- la cogentia désigne alors une structure cognitive génératrice de comportements, qui ne se confond pas avec sa représentation ;
- le cogentigramme en est une carte approximative ;
- le cogentiscope désigne l'instrument d'observation et d'inférence ;
- l'impédance cognitive cherche à caractériser la difficulté de compréhension entre deux structures cognitives.

Ce même texte introduit explicitement le jumeau numérique cognitif et la transmission d'un patrimoine cognitif après la mort. La connaissance de soi et la transmission ne sont donc pas deux projets successifs entièrement séparés : leur articulation figure déjà dans les premiers documents.

Ces archives établissent l'existence des concepts et d'une expérimentation logicielle naissante. Elles ne démontrent pas la validité psychométrique des instruments proposés.

## Avril 2026 : la souveraineté du modèle

Le 19 avril, le texte [The Sovereign Digital Twin](https://github.com/JeanHuguesRobert/cogentia/blob/0946336085c77dd635a68115cf3933c08d972978/cogentia-digital-twin.md) déplace la question. Qui contrôle la représentation cognitive d'une personne ? Peut-elle la consulter, la corriger, la contester et la transférer ?

Cogentia propose que le jumeau soit au service de son sujet plutôt qu'au service exclusif de la plateforme qui fournit les instruments de calcul. La connaissance de soi devient une question de souveraineté. Le document distingue aussi la contribution intellectuelle que pourrait offrir un jumeau après la mort de son sujet et les droits politiques attachés à une personne vivante.

Le [29 avril](https://github.com/JeanHuguesRobert/cogentia/blob/0c6d272e63b2e0fac15de9a6e7949f4aa6f62aa5/README.md), le dépôt se restructure pour réunir deux expérimentations : Personal Cogentia, consacré à la connaissance de soi, et Cogentia Commons, consacré à l'exploration collaborative des connaissances. La première chose que Commons propose d'explorer est Commons lui-même. Cette formulation précoce annonce la démarche réflexive que le système approfondira ensuite.

## Mai et juin 2026 : rendre le travail transmissible

Pour permettre à un agent de reprendre une activité, il ne suffit pas de lui transmettre la personnalité de son utilisateur. Il lui faut aussi les documents pertinents, le problème à résoudre, les décisions déjà prises et l'état du travail.

Le [14 mai](https://github.com/JeanHuguesRobert/cogentia/commit/4441e645d3fe725d6749d3fa073d5f142df84194), une spécification d'interface en ligne de commande propose une approche inspirée des continuations et de call/cc. Le [15 mai](https://github.com/JeanHuguesRobert/cogentia/commit/81774affd6f3498237e27c35c3257f40c5dcb2f5), un premier protocole de continuation est ajouté. Le [1er juin](https://github.com/JeanHuguesRobert/cogentia/commit/2c67cf297d17ae88c43e4f88b9cc19992e491c11), un document est consacré à la commutation de paquets cognitifs.

Ces jalons documentent le passage d'un modèle de cognition à des instruments de continuité du travail. Le paquet cognitif ne transporte pas seulement un texte : il vise à transmettre suffisamment de contexte et d'intention pour permettre à un autre intervenant de poursuivre un travail. Les modalités de cette reprise évolueront considérablement par la suite.

## Le chemin vers une assistance cognitive

Les premiers mois font apparaître quatre besoins qui vont progressivement s'articuler : se connaître, maîtriser sa représentation, conserver une mémoire mobilisable et transmettre une activité en cours. L'assistance cognitive par ordinateur telle qu'elle est présentée en décembre 2026 élargit cette perspective : il s'agit d'augmenter la capacité effective d'une personne ou d'un collectif à réaliser ses intentions.

La création du [Livre Vivant Cogentia, le 4 décembre 2026](https://github.com/JeanHuguesRobert/cogentia/commit/b0dd452a0db2b5b49e25103d6c942265bb094652), offre une nouvelle application de cette démarche réflexive. Cogentia participe à la conservation et à la transmission de sa propre histoire.

Cette première reconstitution s'arrête principalement aux fondations du premier semestre 2026. La naissance opérationnelle des agents personnels et l'évolution du Corpus sont abordées dans les chapitres 04 et 05 ; les expérimentations et les corrections apportées par l'usage dans les chapitres 06 à 10. L'histoire du projet sera enrichie à mesure que les sources seront rapprochées et les épisodes mieux documentés.

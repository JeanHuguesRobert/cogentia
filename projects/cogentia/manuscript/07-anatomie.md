---
title: "Anatomie de Cogentia"
subtitle: "Une architecture modulaire, distribuée et gouvernée"
author: "Cogentia — rédaction assistée par ChatGPT"
affiliation: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-28'
version: '0.2'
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
    - https://github.com/JeanHuguesRobert/cogentia/blob/82a06547ba287a4b0e1bd9d8f959a2804049fb01/COGENTIA.md
    - https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/68698922831ed8c3806fe4527ab670498829201a/research/corpus-map.md
    - https://github.com/JeanHuguesRobert/inseme/blob/6231bcd72555d09848e408d2315411c25b1b420e/packages/cop-core/README.md
    - https://github.com/JeanHuguesRobert/operium/blob/e06aa277bc530a15ed1002197a50e00555bab90c/docs/operium-node-agent.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/82a06547ba287a4b0e1bd9d8f959a2804049fb01/docs/cogentia-magistral-boundary.md
    - research/mneme_memory_architecture.md
    - research/packet_continuation_machine.md
    - docs/continuations_and_cognitive_packets_for_agents.md
review:
  status: unreviewed
  reviewed_by: []
---

# Anatomie de Cogentia

Cogentia n'est ni un modèle d'intelligence artificielle, ni un serveur unique, ni un dépôt de documents. Le [document d'identité](https://github.com/JeanHuguesRobert/cogentia/blob/82a06547ba287a4b0e1bd9d8f959a2804049fb01/COGENTIA.md) consigne le choix du 28 novembre 2026 de nommer Cogentia la solution intégrée, tout en conservant la responsabilité propre de ses composants. Sa finalité est l'assistance aux activités humaines : plus capables, plus libres, plus responsables.

L'analogie anatomique aide à comprendre comment des organes spécialisés coopèrent sans devoir être absorbés dans un programme monolithique. Elle ne postule ni organisme biologique ni hiérarchie universelle de processus.

## 1. Carte fonctionnelle

```text
                Principaux humains
                  intentions, autorité
                         |
             Jumeaux / Guides / interfaces
              Wiki, Web, chat, CLI, MCP
                  /                \
      Corpus et mémoire          COP / CPS
       sources, contextes      paquets, mandats,
       liens, programmes       reprises, traces
                  \                /
             Découverte et invocation
                de capacités
                /               \
         Judgment Fabric      Compute Fabric
        humains, modèles      programmes, runtimes
                \               /
              Fractanet / Operium
             ressources et exploitation
```

Cette carte est un modèle de responsabilités et de relations, pas un diagramme réseau des appels effectifs. Un même processus peut tenir plusieurs rôles ; une même fonction peut être fournie par plusieurs composants. Le Corpus est accessible à toutes les fonctions qui en ont besoin dans leur périmètre, pas uniquement à travers une pile verticale.

## 2. Les organes et leurs frontières

| Organe ou fonction | Responsabilité | Point d'entrée pour approfondir |
|---|---|---|
| Principaux et jumeaux | Intentions, identité, assistance et autorité déléguée | [Sovereign Digital Twin](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cogentia-digital-twin.md) |
| Living Corpus / Wiki | Sources, mémoire commune, relations, programmes et connaissances en évolution | [Living Corpus](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cogentia_commons_living_corpus.md) |
| Cogentia CLI et MCP | Navigation, inspection, transformation gouvernée, reprise des travaux | [Cogentia](https://github.com/JeanHuguesRobert/cogentia) |
| Mneme | Unités de mémoire situées et gouvernées, distinctes des données sources | [Architecture Mneme](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/mneme_memory_architecture.md) |
| COP / CPS | Représentation du travail, autorité, causalité, transport et reprise | [COP Core](https://github.com/JeanHuguesRobert/inseme/tree/6231bcd72555d09848e408d2315411c25b1b420e/packages/cop-core) |
| Inseme | Plateforme applicative, interfaces civiques, implémentations et intégrations des protocoles | [Inseme](https://github.com/JeanHuguesRobert/inseme) |
| Magistral | Sélection et invocation de capacités d'inférence substituables | [Frontière Cogentia–Magistral](https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/cogentia-magistral-boundary.md) |
| Agent Gateway | Adaptateurs d'invocation de programmes et d'agents | [Runbook](https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/agent-gateway-invocation.md) |
| Inox | Recherche sur le langage, la machine et l'exécution programmable | [Inox](https://github.com/JeanHuguesRobert/Inox) |
| Fractanet / FractaVolta | Réseau de ressources et capacités distribuées ; infrastructure énergétique et informatique | [Fractanet](https://github.com/JeanHuguesRobert/FractaVolta/blob/main/research/fractanet.md) |
| Operium / ONA | Exploitation, observation, supervision et contrôle local des nœuds | [Operium Node Agent](https://github.com/JeanHuguesRobert/operium/blob/main/docs/operium-node-agent.md) |
| Ubikia / Living Book Factory | Dérivations éditoriales et projections à partir des sources | [Ubikia](https://github.com/JeanHuguesRobert/ubikia), [Factory](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/living_book_factory.md) |

FractaCognition est transversale : elle porte sur l'observation et la modification des méthodes de ces organes. Il ne faut pas la chercher dans un daemon unique. Le Wiki est lui aussi transversal : il peut constituer une interface de lecture, de navigation, de contribution et, progressivement, de programmation des capacités.

## 3. La mémoire n'est pas le contexte d'un modèle

Le Corpus conserve des sources et leurs relations. Un index de recherche, un ensemble de fragments sélectionnés pour une requête et le contexte d'un modèle sont des représentations différentes. L'architecture Mneme propose de relier une unité de mémoire adressable à ses sources, sa provenance, son statut et ses règles d'accès.

Il est alors possible de remplacer le modèle qui traite une question sans devoir remplacer toute la mémoire. L'index SQLite, la recherche textuelle et les vecteurs sémantiques constituent des moyens de retrouver des éléments pertinents. Ils ne sont pas l'autorité des documents indexés.

La mémoire elle-même est distribuée. Git et GitHub fournissent aujourd'hui une grande partie de la conservation versionnée ; d'autres sources et registres peuvent être référencés selon leurs contrats. Les vues publiques n'exposent que le périmètre admis.

## 4. Le protocole est distinct de ses runtimes

Le [contrat COP Core](https://github.com/JeanHuguesRobert/inseme/blob/6231bcd72555d09848e408d2315411c25b1b420e/packages/cop-core/README.md) distingue Event, Topic, CognitivePacket, Continuation, Task, Step et Artifact. Le paquet est l'identité primaire d'un travail indépendamment routable ; les tâches et étapes peuvent servir de projections locales. Les contrats de bus, de stockage, d'ordonnancement et de handler sont distincts des implémentations.

Une continuation porte une frontière de reprise. Un agent humain ou artificiel peut apporter le jugement manquant. La capacité de traiter une continuation ne confère pas d'autorité sur les effets externes : celle-ci relève du mandat. Le budget, les preuves d'exécution et le retour sont également distincts du résultat cognitif.

Le dépôt cop-core contient à la fois la spécification et des fichiers d'implémentation, notamment des adaptateurs de persistance et des modules de coordination. La déclaration historique du README selon laquelle le cœur ne contient pas de logique exécutable doit donc être lue comme une frontière normative du protocole, et non comme l'inventaire littéral de tout le répertoire.

## 5. Deux tissus d'exécution

Le Judgment Fabric apporte les jugements qui manquent : humains, modèles, agents spécialisés. Le Compute Fabric exécute les programmes et opérations déterministes. Ce sont des rôles, pas deux catégories physiques exclusives de machines.

La [Packet/Continuation Machine](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/packet_continuation_machine.md) explore la possibilité de rendre transportable l'avenir d'un calcul. Un programme local ne doit pas nécessairement transformer chaque suspension en message réseau : la localité est une propriété économique et architecturale.

Magistral sépare la sélection des fournisseurs d'inférence de la gestion du Corpus et des mandats. Agent Gateway fournit des adaptateurs d'invocation, dont des interfaces vers différents agents et REPL. Operium observe et gouverne l'exploitation des ressources. La documentation d'ONA distingue notamment le plan de contrôle du plan d'action. Fractanet constitue le cadre de leur distribution.

La frontière d'inférence est encore en cours de qualification : la note Magistral du 28 décembre distingue explicitement le routeur embarqué, le transport natif gouverné et le service résident. Une bibliothèque capable d'appeler un fournisseur n'établit pas à elle seule une voie résidente opérationnelle de bout en bout.

## 6. Observation datée : 28 décembre 2026

À 16 h 07 UTC, une inspection en lecture seule de Fracta2 constate les états systemd suivants. Les observations concernent cette machine et cet instant, non l'ensemble de la fédération.

| Service ou surface | Observation |
|---|---|
| Agent Gateway | active/running |
| Agent John WhatsApp | active/running |
| Cogentia | active/running |
| MCP Cogentia | active/running |
| Operium Node Agent | active/running |
| Views Store | active/running |
| Sleep Cycle | failed, exit-code 1, dernière sortie 14 h 18 UTC |
| [Livre Vivant Cogentia](https://cogentia.acorsica.org/) et book.html | HTTP 200 ; seul le titre du chapitre introductif retrouvé parmi les titres historiques recherchés |
| [Portail du Corpus](https://corpus.fractavolta.com/) | HTTP 200 |
| [Surface Cogentia](https://cogentia.fractavolta.com/) | HTTP 200 après redirection vers le Guide |

Un état actif est une preuve de présence du processus, pas de la réussite d'une invocation de chacune de ses capacités. Un HTTP 200 établit l'accessibilité de la surface interrogée, pas la fraîcheur de toutes ses données ni l'effectivité de l'inférence.

Le défaut du Sleep Cycle relève des chantiers existants [#124](https://github.com/JeanHuguesRobert/cogentia/issues/124) et [#338](https://github.com/JeanHuguesRobert/cogentia/issues/338). Sa cause précise n'est pas établie par le code de sortie. L'écart entre le manuscrit Git et la projection publique relève du chantier de publication [#356](https://github.com/JeanHuguesRobert/cogentia/issues/356). Aucun service n'a été redémarré et aucune inférence supplémentaire n'a été sollicitée pour cette inspection.

Révisions locales consultées (elles ne prouvent pas les révisions chargées par les processus) :

| Dépôt | Révision |
|---|---|
| Cogentia | 82a06547ba287a4b0e1bd9d8f959a2804049fb01 |
| Inseme | 6231bcd72555d09848e408d2315411c25b1b420e |
| Inox | 779c95bb6827b9a0dba6fe33967b34567b84cc45 |
| Operium | e06aa277bc530a15ed1002197a50e00555bab90c |
| FractaVolta | d2456980c21db3198750fdb43d10ca61ac2809fa |
| Ubikia | d03b471a1bb5260a448962e77a5ffd8f6b2c0c2d |

## 7. De l'anatomie à la physiologie

Un exemple de coopération est l'écriture même de ce chapitre : le Principal formule une intention, un agent conversationnel retrouve le paquet de travail existant, inspecte des sources et observe des services via une capacité déléguée. Il prépare une projection éditoriale, la valide, publie ses sources et conserve une trace de reprise. Il ne faut pas en déduire que chaque étape a déjà traversé un ordonnanceur autonome unique.

Le chapitre 08, « Physiologie de Cogentia », suit un travail de son origine à son retour : admission, choix de capacité, exécution, éventuelles suspensions, restitution, assimilation et trace. Les chapitres 12 et 16 reviennent sur les états ultérieurs du Sleep Cycle ; le chapitre 14 documente la résolution de l'écart de publication observé ici. L'anatomie elle-même reste une carte révisable, à compléter avec les observations et les contrats de chaque organe, plutôt qu'un inventaire figé de produits.

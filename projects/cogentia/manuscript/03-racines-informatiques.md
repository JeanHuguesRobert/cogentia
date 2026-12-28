---
title: "Les racines informatiques de Cogentia"
subtitle: "Des machines d'exécution aux continuations cognitives"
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
    - https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/e91107ea4de7cddfa2bfdbc419351d738276d72f/TIMELINE.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/688c3e8702098a3b21c7c4b7a06263eb7f66ecbd/research/d2lab_wikis_are_here_to_stay.md
    - https://github.com/JeanHuguesRobert/l8/commit/a34a4df40a826efe9c2e2a67d7ff515f5af834cc
    - https://github.com/JeanHuguesRobert/inseme/commit/b1b6f72
    - https://github.com/JeanHuguesRobert/serra/commit/2f66f5198aafd9e5927eeca7db8959036a004e25
    - https://github.com/JeanHuguesRobert/Inox/commit/65908bffbceaedd29f412def6ab95348b9226fc4
    - https://github.com/JeanHuguesRobert/survey/commit/8526a918fee0362ac3cfd64638c0996c05657a35
    - https://github.com/JeanHuguesRobert/survey/commit/005945771db16cc0a3852410a362db9c7ceff052
    - https://github.com/JeanHuguesRobert/cogentia/commit/4441e645d3fe725d6749d3fa073d5f142df84194
    - https://github.com/JeanHuguesRobert/cogentia/commit/81774affd6f3498237e27c35c3257f40c5dcb2f5
    - https://github.com/JeanHuguesRobert/cogentia/commit/2c67cf297d17ae88c43e4f88b9cc19992e491c11
    - research/learning_computer_genese_et_architecture.md
    - research/cognitive_packet_switching.md
review:
  status: unreviewed
  reviewed_by: []
---

# Les racines informatiques de Cogentia

On peut étudier Cogentia sans commencer par l'intelligence artificielle. Comment représenter une activité en cours ? Comment la suspendre, la transmettre, la reprendre sur une autre machine ? Comment distinguer une intention d'un effet effectivement produit ? Ces problèmes relèvent de l'informatique, et les agents conversationnels leur donnent une nouvelle ampleur.

## 1995–2008 — Des compétences autonomes aux mémoires distribuées

La [chronologie générale des projets](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/e91107ea4de7cddfa2bfdbc419351d738276d72f/TIMELINE.md), rédigée rétrospectivement par leur initiateur, situe dès 1995 la création de C.O.R.S.I.C.A. à Corte : réunir sur Internet des compétences autonomes. Elle décrit ensuite l'expérience d'Odisei (1998–2001) autour de la téléphonie IP, de la découverte et de la coordination distribuées.

Avec D2Lab, au milieu des années 2000, un autre problème devient central : rendre pérennes des connaissances partagées. L'[enquête historique D2Lab](https://github.com/JeanHuguesRobert/cogentia/blob/688c3e8702098a3b21c7c4b7a06263eb7f66ecbd/research/d2lab_wikis_are_here_to_stay.md) établit notamment, à partir de documents contemporains, l'existence d'un service Circle2 déployé en 2006–2007 et d'un projet d'archivage multimédia de proche en proche (Friend-to-Friend). La mise en service d'un réseau complet de stockage distribué n'est pas établie. La lignée Wiki se retrouve dans SimpliWiki et SimpliJs.

Il est utile de distinguer quatre problèmes : la durabilité des octets, leur lisibilité, la continuité d'un service et la continuité d'un travail cognitif. Un stockage fiable ne suffit pas à restituer les moyens de calcul ou les connaissances nécessaires à une reprise. La continuité d'intention entre ces projets est un axe de recherche historique ; elle n'établit pas à elle seule une réutilisation de leur code.

## 2012 — L8 : des tâches coopératives

La [spécification L8 du 23 octobre 2012](https://github.com/JeanHuguesRobert/l8/blob/a34a4df40a826efe9c2e2a67d7ff515f5af834cc/README.md) décrit des tâches JavaScript composées d'étapes, susceptibles d'être imbriquées. L8 les présente comme des threads coopératifs non préemptifs au niveau utilisateur, réalisés par des closures plutôt que par des threads natifs ou une transformation en continuation-passing style (CPS, au sens des langages de programmation ; à distinguer du Cognitive Packet Switching de Cogentia).

L'API distingue notamment step (mettre une étape en file), walk (exécuter une étape), suspend et resume (mettre en attente et reprendre), spawn (créer une sous-tâche), wait (attendre un verrou) et cancel (annuler une tâche et ses sous-tâches). L'état de la tâche est explicite.

Cette approche permet de raisonner sur la suspension à des frontières définies par le programme. Une attente ne monopolise pas un thread natif. Elle ne garantit pas en revanche que les closures puissent être sérialisées ou transférées sur une autre machine. Le problème de Cogentia est plus large : retrouver non seulement une frontière d'exécution, mais l'intention et le contexte d'un travail lorsqu'un autre exécutant le reprend.

## 2016 — Inseme : la coopération comme application

L'[historique Git d'Inseme](https://github.com/JeanHuguesRobert/inseme/commit/b1b6f72) commence le 9 avril 2016. Les premiers commits documentent un chat Firebase, puis l'intégration de documents collaboratifs, de questions et de votes. Le système aborde déjà l'organisation technique d'une délibération entre plusieurs participants. Cet antécédent fonctionnel précède l'intégration de Survey en décembre 2025.

## 2021 — Inox : mémoire, activations et tâches

Le [4 juin 2021](https://github.com/JeanHuguesRobert/Inox/commit/65908bffbceaedd29f412def6ab95348b9226fc4), un commit du langage Inox introduit les types Cell, Act et Task. Son message décrit les cellules comme la matière de la mémoire, les Acts comme des enregistrements d'activation ou des closures, et les Tasks comme des unités d'exécution coopérative.

Il ne s'agit pas encore d'une architecture d'agents cognitifs. Mais mémoire, contexte d'exécution et coopération constituent déjà des objets de conception. Cette trace fournit un point de départ pour rechercher les continuités et ruptures entre l'histoire de la machine Inox et celle de Cogentia. Les représentations actuelles d'Inox ne doivent pas être projetées sur celles de 2021.

## Février 2025 — Serra : des continuations asynchrones

Le [28 février 2025](https://github.com/JeanHuguesRobert/serra/commit/2f66f5198aafd9e5927eeca7db8959036a004e25), Serra ajoute une classe Continuation dans core/src/utils/Continuation.js pour la gestion de flux asynchrones et la conservation du contexte, avec des formes callback et JSON. Serra explore également un moteur de formules inspiré des tableurs.

Il s'agit d'une trace intermédiaire importante entre les tâches coopératives de L8 et les continuations cognitives de 2026. La comparaison des représentations, des mécanismes de restauration et de leur domaine de validité constitue un chantier à part entière. On ne doit pas assimiler une continuation décrite en JSON à une capture intégrale d'une pile d'exécution, ni présumer que le code de Serra est réutilisé tel quel dans Cogentia.

## Décembre 2025 — COP : acteurs, événements et persistance

Le [7 décembre 2025](https://github.com/JeanHuguesRobert/survey/commit/8526a918fee0362ac3cfd64638c0996c05657a35), le document Idempotency & Actor Model Patterns, dans Survey, décrit une orchestration inspirée d'Erlang. Il préconise des acteurs qui reconstruisent leur état depuis un stockage persistant, des écritures d'intention avant les effets, des identifiants de déduplication et des checkpoints permettant la reprise.

Le même jour, une [première implémentation TypeScript de cop-core](https://github.com/JeanHuguesRobert/survey/tree/005945771db16cc0a3852410a362db9c7ceff052/packages/cop-core) distingue cinq types d'objets :

- COPEvent : identité, type, topic, date et payload ;
- Topic : état et version du sujet ;
- Job : travail associé à un sujet, avec état d'exécution ;
- Step : étape d'un travail, références d'entrée et de sortie ;
- Artifact : résultat typé, rattachable au travail et à l'étape qui l'ont produit.

Le scheduler de cette version reçoit des agents, un bus et un store. Il appelle les méthodes onTick des agents à intervalle régulier via Promise.allSettled. Ce choix sépare l'ordonnancement de la logique propre à l'agent. Le timer ne garantit cependant pas l'absence de chevauchement de deux ticks ; et Promise.allSettled ne constitue pas, à lui seul, un mécanisme de reprise durable. Le code et les intentions documentées doivent être étudiés séparément.

Une difficulté centrale apparaît : une étape peut produire un effet externe puis échouer avant d'enregistrer son résultat. Rejouer aveuglément la demande risque alors de reproduire l'effet. L'idempotence, les identifiants et les traces persistantes permettent de traiter certains cas ; une garantie complète exige un contrat avec le système destinataire ou un mécanisme de réconciliation. Cette difficulté n'est pas propre à l'IA.

## Mai 2026 — Suspendre le jugement plutôt que le processus

Le [14 mai](https://github.com/JeanHuguesRobert/cogentia/commit/4441e645d3fe725d6749d3fa073d5f142df84194), Agent-Resumable CLI décrit une approche de type continuation-passing style et call/cc. Le lendemain, le [premier protocole de continuation](https://github.com/JeanHuguesRobert/cogentia/commit/81774affd6f3498237e27c35c3257f40c5dcb2f5) est implémenté dans cogentia.js.

L'objet minimal comprend id, task, context et expected_result_schema. Une famille de commandes (emit, inspect, resume, fail, abort, queue, schema) manipule des continuations persistées sous .cogentia/continuations/. L'agent par défaut est un joker : la continuation devrait être reprenable par un autre agent compétent.

En termes de programmation, il ne s'agit pas de sérialiser arbitrairement la pile native, les registres et tout le tas d'un processus. La continuation cognitive externalise une frontière de reprise sémantique : ce qui doit être jugé ou réalisé, avec le contexte et le contrat du résultat. Un humain, un programme classique ou un modèle d'inférence peut intervenir à cette frontière.

Cette distinction permet de comprendre pourquoi le travail peut survivre à la session qui l'a initié, sans imposer une représentation unique de l'état interne de tous les exécutants.

## Juin 2026 — Le travail comme paquet routable

Le [Cognitive Packet Switching](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/cognitive_packet_switching.md), dont le premier document apparaît le 1er juin, généralise cette perspective : l'identité persistante du travail doit être dissociée de celle du handler. L'analogie avec les réseaux à commutation de paquets conduit à examiner l'adressage, le routage, la reprise, la localité des ressources et le contrôle de congestion à l'échelle des activités cognitives.

La suite de cette histoire devra notamment expliquer la relation entre les réseaux généralisés de Fractanet, les modèles d'exécution d'Inox, le Learning Computer et les mécanismes opérationnels de Cogentia. Le document [Genèse et architecture du Learning Computer](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/learning_computer_genese_et_architecture.md) propose déjà une articulation théorique entre traces, confrontations au Réel, Cognitive Packet Switching et call/cc. Cette articulation n'implique pas que tous les composants aient été intégrés dans une machine unique.

Pour le lecteur informaticien, l'enjeu sera de suivre les contrats concrets, leurs révisions et leurs tests. Pour tout lecteur, il s'agit de comprendre comment des activités peuvent acquérir une continuité qui ne dépend plus de la disponibilité permanente d'un exécutant particulier.

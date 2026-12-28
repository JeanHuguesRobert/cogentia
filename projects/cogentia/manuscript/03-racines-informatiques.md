---
title: "Les racines informatiques de Cogentia"
subtitle: "Des machines d'exécution aux continuations cognitives"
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

## 2021 — Inox : mémoire, activations et tâches

Le [4 juin 2021](https://github.com/JeanHuguesRobert/Inox/commit/65908bffbceaedd29f412def6ab95348b9226fc4), un commit du langage Inox introduit les types Cell, Act et Task. Son message décrit les cellules comme la matière de la mémoire, les Acts comme des enregistrements d'activation ou des closures, et les Tasks comme des unités d'exécution coopérative.

Il ne s'agit pas encore d'une architecture d'agents cognitifs. Mais mémoire, contexte d'exécution et coopération constituent déjà des objets de conception. Cette trace fournit un point de départ pour rechercher les continuités et ruptures entre l'histoire de la machine Inox et celle de Cogentia. Les représentations actuelles d'Inox ne doivent pas être projetées sur celles de 2021.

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

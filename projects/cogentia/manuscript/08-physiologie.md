---
title: "Physiologie de Cogentia"
subtitle: "Circulation, suspension, retour et assimilation du travail"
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
    - https://github.com/JeanHuguesRobert/cogentia/blob/e3006f607b23af422249db03a3e42df26f1a6420/research/cognitive_packets.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/1eb80212b87e53474d8763575fb6fcc1ffc55eaa/research/continuation_closure_f3_reality_test.md
    - research/continuation_convergence_f4_reality_test.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/cbcca3bdca4b851f8096764d416b99f7b6b3ad8f
    - https://github.com/JeanHuguesRobert/cogentia/issues/108#issuecomment-8025116401
    - https://github.com/JeanHuguesRobert/cogentia/commit/6a42847078b1f421c560fcdbfe183c7c23178878
    - https://github.com/JeanHuguesRobert/cogentia/issues/336#issuecomment-8029484778
    - https://github.com/JeanHuguesRobert/cogentia/issues/336#issuecomment-8136553014
    - https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8144307663
    - https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8156356874
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/54978db4acec2b59d1c24143b68a8bef9f6d52db/research/the_network_is_the_learning_computer.md
    - research/epistemic_assimilation_and_salience.md
review:
  status: unreviewed
  reviewed_by: []
---

# Physiologie de Cogentia

L'anatomie décrit les organes. La physiologie décrit les transformations qui les relient : une intention devient un travail, le travail mobilise des capacités, les résultats reviennent à leur lieu d'origine, et certains modifient les connaissances ou les méthodes disponibles pour le travail suivant.

## 1. Une odyssée cognitive

Une personne demande à un agent de rechercher l'origine d'une idée. L'agent retrouve les documents, identifie une lacune, interroge un autre instrument, prépare une synthèse et la restitue. Si sa session disparaît, le travail ne devrait pas disparaître avec elle.

Dans Cogentia, le paquet cognitif est l'unité de travail transportable. Son Ithaca est son lieu de retour sémantique : le sujet, le Principal ou le paquet parent auquel le résultat doit contribuer. Son Odyssey est le parcours des traitements et des observations. Ce vocabulaire ne suppose pas que tous les parcours empruntent un réseau physique ni qu'ils comportent tous plusieurs agents.

```text
Intention et contexte
    -> identification du travail / paquet
    -> admission et choix de capacité
    -> exécution et observations
       | suspension : continuation -> reprise
       | bifurcation : branches -> convergence
    -> résultat (solved)
    -> retour à Ithaca (returned)
    -> assimilation éventuelle
    -> nouvelle situation de départ
```

Il s'agit d'une carte sémantique, pas d'une machine d'états universelle imposée à chaque runtime. Les contrats opérationnels déterminent quels événements sont exigibles à une frontière donnée.

Le mandat borne l'autorité ; le budget borne l'utilisation des ressources ; le paquet identifie le travail. Ces trois objets ont des cycles de vie distincts. Un mandat durable ne se termine pas nécessairement avec un paquet et une continuation résolue ne clôt pas automatiquement le travail dont elle est issue.

## 2. Suspendre sans perdre : une expérience du 31 août 2026

Le [rapport F3](https://github.com/JeanHuguesRobert/cogentia/blob/1eb80212b87e53474d8763575fb6fcc1ffc55eaa/research/continuation_closure_f3_reality_test.md) décrit un essai contrôlé avec deux processus Node.js. Le premier accomplit une étape, conserve ses observations et reçus, puis écrit une capsule adressée par son contenu avant de s'arrêter. Un second processus lit cette capsule et reprend à la frontière enregistrée, sans refaire l'orientation initiale.

La clôture relationnelle d'un paquet p pour un handler h dans un environnement E est évaluée, et pas simplement déclarée :

Closed(p,h,E) = Integrity(p) AND ProtocolCompatible(p,E) AND HandlerSatisfied(p,h) AND EnvironmentSatisfied(p,E) AND BudgetViable(p).

L'intégrité cryptographique ne garantit pas la disponibilité d'un fichier, l'aptitude du handler ni l'existence d'un budget restant. L'essai vérifie également le refus d'un handler inadmissible. Il rapporte un coût cumulé d'une unité dans sa comptabilité expérimentale, sans prétendre mesurer un coût monétaire d'inférence.

Le [rapport F4](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/continuation_convergence_f4_reality_test.md) examine une autre propriété : un reçu immuable peut être référencé par plusieurs branches, sans duplication de l'observation. Trois branches, dont deux réussissent et une s'épuise, convergent sous un quorum de deux. Le rejeu des faits reconstruit la même projection. Ces essais ne constituent pas une preuve de consensus distribué général ou de migration arbitraire de processus entre machines.

## 3. Une circulation effective : les retours du 24 décembre

Le 24 décembre 2026, le chantier [#108](https://github.com/JeanHuguesRobert/cogentia/issues/108) qualifie la récupération de résultats ChatGPT déjà enregistrés mais dont le traitement local n'est pas achevé. Le [commit cbcca3bd](https://github.com/JeanHuguesRobert/cogentia/commit/cbcca3bdca4b851f8096764d416b99f7b6b3ad8f) partage la progression entre le récepteur MCP et le cycle résident ONA : reconnaissance du reçu, règlement de la consommation, réveil de la continuation.

Dans un essai contrôlé, trois interruptions réelles de processus à des frontières distinctes vérifient que le résultat durable peut être traité sans retransmission du demandeur. Le résultat navigateur est synthétique dans ce test. Les observations, la transaction locale, le règlement et la reprise sont réellement exercés dans le dispositif de test.

Après convergence du service, une [observation en production](https://github.com/JeanHuguesRobert/cogentia/issues/108#issuecomment-8025116401) rapporte à 07:26:14.398 UTC :

| Compteur | Valeur |
|---|---:|
| Observations traitées | 2 |
| Retours effectués | 2 |
| Non retournées | 0 |
| Réconciliation requise | 0 |
| En attente | 0 |

Au cycle suivant, à 07:27:23.189 UTC, les cinq compteurs valent zéro. Il s'agit d'une preuve de progression résidente observée sans fabrication de tour externe pour les besoins de l'essai. Les compteurs agrégés ne permettent pas de reconstituer individuellement ces deux odyssées ni de prouver l'assimilation finale de leurs résultats. Ne pas inventer les identités de paquets ou les coûts absents de cette observation.

## 4. Un résultat incertain ne doit pas immobiliser le système

Un [autre essai du 24 décembre, dans #336](https://github.com/JeanHuguesRobert/cogentia/issues/336#issuecomment-8029484778), soumet trois tâches au même processus HTTP utilisant un journal SQLite jetable.

| Tâche | État au moment de l'interruption | Comportement après redémarrage |
|---|---|---|
| A | Terminée durablement | Historique inchangé |
| B | Handler revenu, résultat non enregistré | Claim conservé ; réconciliation requise |
| C | Admission enregistrée, avant ordonnancement et accusé | Termine sans resoumission du demandeur |

Le rapport indique exactement trois invocations de handlers ; les relectures tardives ne redistribuent pas les travaux. La disponibilité du processus redémarré est mesurée à 457 et 434 ms ; la reprise de C à 463 et 472 ms, selon les deux exécutions rapportées. Ces valeurs caractérisent le dispositif essayé, pas un engagement de latence en production.

Cette expérience distingue trois situations trop souvent confondues : travail terminé, résultat incertain et travail reprenable. Une incertitude sur un effet ne justifie pas un rejeu automatique. Elle ne doit pas non plus empêcher un travail indépendant de progresser.

Le [point de transmission du 28 décembre dans #336](https://github.com/JeanHuguesRobert/cogentia/issues/336#issuecomment-8136553014), relu par la CLI packet resume, conserve précisément ces acquis, les révisions qui les établissent et les frontières encore ouvertes. Il illustre un autre niveau de continuité : celui du chantier de recherche lui-même, au-delà d'une session de conversation. La migration réelle entre FractaNodes et certaines familles de reprise restent à qualifier.

## 5. Deux sortes de résultats

Le Semantic Yield désigne ce que le travail a permis de connaître ou de produire. L'Operational Yield désigne ce que son parcours révèle sur ses moyens : durée, consommation, défauts de capacité, pertinence du handler et conditions d'exécution.

Un appel d'inférence peut coûter des ressources sans apporter un jugement assimilable. Le [reçu du 28 décembre dans #124](https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8144307663) documente un appel GLM-4.7-Flash : 641 tokens entrants, 512 sortants, 22,1623 Neurons et 10,179 s. Le transport réussit (HTTP 200), mais le candidat est déclaré invalide. Ce coût mesuré ne doit pas être confondu avec le coût des retours de #108, ni extrapolé en prix constant par token. Il montre pourquoi une comptabilité du calcul ne suffit pas à mesurer le gain cognitif.

Le programme du Learning Computer propose une épreuve plus exigeante : deux odyssées comparables. L'expérience de la première doit être retournée et assimilée, puis modifier de manière observable le parcours de la seconde, sans exception codée uniquement pour réussir l'essai. Voir [The Network is the Learning Computer, section 26](https://github.com/JeanHuguesRobert/barons-Mariani/blob/54978db4acec2b59d1c24143b68a8bef9f6d52db/research/the_network_is_the_learning_computer.md#26-the-decisive-reality-test-two-odysseys). Cette épreuve est un objectif expérimental ; les preuves de reprise et de retour précédentes ne suffisent pas à déclarer sa réussite.

## 6. Le Livre Vivant comme travail réel

Notre propre chantier fournit un parcours complémentaire observable. Le [paquet #356](https://github.com/JeanHuguesRobert/cogentia/issues/356) conserve l'intention éditoriale ; les interventions successives du Principal orientent l'exploration historique et technique. Un agent conversationnel consulte les archives, mobilise une capacité d'exécution distante, transforme des découvertes en chapitres, contrôle les métadonnées et génère des projections.

Les commits et commentaires du paquet identifient les résultats rendus durables. Le [checkpoint du chapitre 07](https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8156356874) consigne notamment la carte, les tests de génération et un écart entre la projection publique et les sources. Un défaut observé dans le Sleep Cycle est transmis à son chantier existant #124, plutôt que d'être absorbé dans le travail éditorial.

Le parcours de rédaction décrit ici illustre une coopération effective entre le Principal, l'agent, le Corpus et les instruments informatiques. Il ne prouve pas une exécution autonome de toute la rédaction par un ordonnanceur unique, ni un changement de handler au sein de cette conversation. La fabrication et la publication des compositions ultérieures sont en revanche devenues autonomes au cours de cette même journée, comme le documentent les chapitres 13 et 14. La consommation totale d'inférence de la conversation n'est pas observée ici. La réception des chapitres dans le Corpus Git est attestée par les commits ; leur lecture, leur adoption et leur effet sur les travaux futurs restent des événements distincts.

La physiologie de Cogentia est ainsi celle d'un système qui doit pouvoir rendre ses transformations intelligibles : non seulement ce qu'il a fait, mais ce qui est arrivé, ce qui a été reçu, ce qui a effectivement changé et ce qui reste à faire.

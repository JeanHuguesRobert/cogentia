---
title: "L'ontogenèse permanente"
subtitle: "Développement organique, Code Vivant et apprentissage collectif"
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
    - https://github.com/JeanHuguesRobert/FractaVolta/blob/ea8cccf82799a0575d700f3f7ca24dc412160d31/research/fractanet.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/50d3e79725a27577bd48db24fca380857c394cb6
    - https://github.com/JeanHuguesRobert/cogentia/commit/33076c8750608a3962be4672d098b345d06493bc
    - https://github.com/JeanHuguesRobert/cogentia/commit/28715c0b17f7c56963a4aad775da7aa777ceee14
    - https://github.com/JeanHuguesRobert/cogentia/commit/a3f5f318703432632560d6a04b5b0e2cc1674a43
    - https://github.com/JeanHuguesRobert/operium/issues/87#issuecomment-8150230945
    - https://github.com/JeanHuguesRobert/operium/issues/87#issuecomment-8153832403
    - https://github.com/JeanHuguesRobert/cogentia/blob/3e191fb5a8dd91e0baa7d1079afda84e7a0b185b/research/evolutionary_learning_computer_research_program.md
    - research/fractacognition_principles.md
    - research/cogentia_commons_living_corpus.md
review:
  status: unreviewed
  reviewed_by: []
---

# L'ontogenèse permanente

Cogentia se transforme au cours de son utilisation. Des humains et des agents y découvrent des besoins, produisent des instruments, éprouvent leurs effets, modifient leurs méthodes et transmettent les acquis. L'ontogenèse désigne ici cette construction continue du système lui-même. Elle est distincte de son fonctionnement ordinaire, mais les deux activités se nourrissent mutuellement.

## 1. Développement organique : une économie des corrections

Dans son [témoignage du 13 décembre 2026](https://github.com/JeanHuguesRobert/FractaVolta/blob/ea8cccf82799a0575d700f3f7ca24dc412160d31/research/fractanet.md#222-organic-development-and-the-changing-economics-of-programming--principal-testimony-and-direction-2026-12-13), Jean Hugues Noël Robert rattache le développement organique à sa pratique professionnelle des années 1990. Lorsque la correction tardive d'un défaut est chère, investir dans la spécification préalable peut être rationnel. Réduire la durée des cycles permet au contraire de découvrir des erreurs pendant que leur contexte est encore accessible et que les changements restent peu nombreux.

L'assistance par IA change à son tour les coûts relatifs de la programmation. Un comportement spécifique peut devenir moins coûteux à programmer qu'une infrastructure de configuration universelle à concevoir et entretenir. Il ne s'agit pas de bannir les configurations ou la conception préalable, mais de réexaminer les contraintes qui justifiaient leur coût.

La direction Programmable Fractanet formule ce déplacement : déclarer les fins, programmer les moyens, vérifier les effets. Une intention, son programme et ses preuves restent des objets distincts, reliés entre eux. La Renaissance du Wiki donne à cette démarche une interface : un lecteur pourrait faire évoluer un instrument associé à une page, avec l'aide d'un agent, et conserver les verbes utiles dans un vocabulaire partagé.

## 2. Le Mode Super Agile : réduire le temps jusqu'au Réel

Le [28 novembre 2026](https://github.com/JeanHuguesRobert/cogentia/commit/50d3e79725a27577bd48db24fca380857c394cb6), le régime Super Agile devient explicitement orienté vers la correction en avant. Il repose sur un contexte précis : une architecture encore expérimentale, sans les mêmes obligations de compatibilité qu'un produit mature doté d'un vaste parc installé.

Le cycle recherché est court :

```text
intention → modification → test → intégration sur main
    → convergence du consommateur → observation réelle
    → correction du défaut ou nouvel incrément
```

Le 4 décembre, le Principal précise que la stabilisation préalable n'est pas une condition générale pour confronter un changement au Réel. Le 24 décembre, la distinction entre déploiement et activation permet de faire converger le code compatible tout en gardant inactive une capacité encore insuffisamment qualifiée. Une configuration expérimentale n'est ni une branche concurrente ni un mandat.

Fix Bugs First complète ce cycle. Une anomalie attire l'attention des agents et permet de localiser une correction ; elle n'autorise pas un agent à empêcher le Principal de poursuivre une autre activité. Le [23 décembre](https://github.com/JeanHuguesRobert/cogentia/commit/a3f5f318703432632560d6a04b5b0e2cc1674a43), la conservation des diagnostics causaux devient un principe explicite : résumer un échec ne doit pas faire disparaître l'information nécessaire à sa réparation.

Le [26 décembre](https://github.com/JeanHuguesRobert/cogentia/commit/28715c0b17f7c56963a4aad775da7aa777ceee14), la préférence pour des tests d'intégration larges, fréquents et économiques précise cette méthode. Tester les contrats observables préserve la liberté de refactorisation ; des tests ciblés restent utiles lorsqu'ils permettent de distinguer les causes d'un défaut. Le nombre de tests est un moyen, non une mesure suffisante de la capacité à détecter une régression.

## 3. Code Vivant : une source qui évolue, des exécutions observables

Le [22 décembre](https://github.com/JeanHuguesRobert/cogentia/commit/33076c8750608a3962be4672d098b345d06493bc), la décision Living Code généralise le principe d'une ligne canonique d'évolution. Dans ce régime, la source désirée est main ; les consommateurs doivent converger vers elle par les voies autorisées. Les anciennes révisions restent consultables dans Git, sans devoir conserver une accumulation de copies exécutables pour les réinstaller systématiquement.

Pour un informaticien, quatre identités doivent cependant rester distinctes : source désirée, checkout local, fermeture des entrées effectivement consommées, révision chargée par le processus. Un changement de document sans effet sur les entrées d'un service ne justifie pas automatiquement son redémarrage. Un changement de politique ou de prompt peut au contraire être une modification opérationnelle même sans toucher à un fichier de code.

Cette distinction permet de raisonner sur le coût de la convergence. Une même révision peut également avoir plusieurs matérialisations légitimes : moteur rapide ou instrumenté, comportement expérimental activé ou désactivé. L'observation doit identifier la configuration effective quand elle importe au résultat.

Le Code Vivant ne signifie pas que les données et travaux en cours soient jetables. Une révision historique reproductible et un état cognitif unique ne posent pas le même problème de conservation. Les preuves nécessaires à la reprise doivent survivre aux processus qui les utilisent.

## 4. Deux corrections observées le 28 décembre

Le [reçu Operium de 12 h 26 UTC](https://github.com/JeanHuguesRobert/operium/issues/87#issuecomment-8150230945) documente un cas de convergence du serveur MCP. Un préflight détecte un chargement CPS prématuré ; une correction en avant est intégrée dans c2cd4d84. Le reçu rapporte ensuite la concordance de la source désirée, installée et active, ainsi que des vérifications fonctionnelles. Il identifie également les dépendances observées.

Un [autre reçu du même chantier](https://github.com/JeanHuguesRobert/operium/issues/87#issuecomment-8153832403) décrit une difficulté différente : un changement des scripts de construction d'une application statique indépendante entraînait un blocage de convergence pour d'autres consommateurs. La correction distingue les entrées réellement pertinentes pour chaque service et conserve les contrôles de préparation. Le rapport annonce 47 tests réussis, puis une observation de convergence du MCP et du service Consent.

Ces résultats ne démontrent pas que tout le réseau converge automatiquement. Ils montrent néanmoins un mécanisme concret de développement organique : un problème observé dans l'exploitation donne lieu à une correction du mécanisme qui organise cette même exploitation.

## 5. De l'évolution d'un système à l'évolution des méthodes

La FractaCognition étend ce mouvement au-delà du code. Un défaut de comportement peut provenir d'une représentation, d'une instruction, d'une méthode de travail ou d'un manque de capacité. Une correction utile peut devenir une connaissance transmissible. Sa propagation doit être proportionnée aux situations où elle s'applique.

Le [programme de recherche sur l'Evolutionary Learning Computer](https://github.com/JeanHuguesRobert/cogentia/blob/3e191fb5a8dd91e0baa7d1079afda84e7a0b185b/research/evolutionary_learning_computer_research_program.md) explore la variation, la sélection, la rétention et la transmission de méthodes. Il propose de comparer des lignées de travail, à budgets comparables, sur des tâches indépendantes, notamment après changement de handler. Il examine les apports de l'épistémologie évolutionniste, de l'évolution culturelle, des méthodes de diversité et des systèmes de programmation évolutive.

L'analogie avec l'évolution biologique a ses limites : ici les variations peuvent être intentionnelles, les méthodes sont transmissibles horizontalement et l'évaluation reste gouvernée. La fréquence de réutilisation d'une méthode n'est pas une preuve de sa vérité. L'objectif expérimental est de démontrer que l'expérience assimilée améliore des travaux ultérieurs, et pas seulement de conserver une histoire des changements.

## 6. Un livre qui participe à cette ontogenèse

Le Livre Vivant Cogentia est l'une des manifestations de cette construction. Il rend les choix compréhensibles aux lecteurs, retrouve des antécédents oubliés et expose des difficultés que la pratique quotidienne pourrait laisser dispersées.

Sa propre forme doit rester évolutive : des chapitres accessibles et d'autres techniques, des ressources programmables, des contributions, des révisions et des éditions successives. Le livre peut éclairer le code ; le code peut transformer les moyens de fabriquer et de consulter le livre.

La présente composition n'est donc pas une clôture. C'est un état intermédiaire de connaissance de soi, destiné à être relu, contesté, complété et confronté aux usages. On ne cherche pas à faire de Cogentia une entité qui s'attribue sa propre autorité, mais un ensemble d'instruments que ses utilisateurs peuvent comprendre, corriger, transformer et transmettre.

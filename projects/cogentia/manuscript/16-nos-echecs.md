---
title: "Nos échecs"
subtitle: "Faire de l'erreur observable un matériau de recherche et de transformation"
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
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/f5eec039ed66dd8ae3d82401778e16ee02432b19/research/second_method.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/CPKT-2026-006_fix_bugs_first_dashboard_handoff.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/3f1ffd66c6c7a3925b27379ef791661d8f58b63c/docs/bootstrap-mcp-recovery-channel.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/1eb80212b87e53474d8763575fb6fcc1ffc55eaa/research/continuation_closure_f3_reality_test.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/d5d2b2440893abbe19143c5261d799f1d406d8e1/research/evaluations/prior-art-navigation-recovery.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/3e191fb5a8dd91e0baa7d1079afda84e7a0b185b/research/evolutionary_learning_computer_research_program.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/4e297a187189d1e7e6a0f3468f36b32ab1236d56
    - https://github.com/JeanHuguesRobert/cogentia/commit/733e0bed1dddb247700e26d5e81b6c2ff36495c8
    - https://github.com/JeanHuguesRobert/cogentia/commit/315cf7bf7df4e2d981df1f23d7137074365ac1b7
    - https://github.com/JeanHuguesRobert/barons-Mariani/commit/cb5097cc64ddbd2940b973d608ffb0853422a688
    - https://github.com/JeanHuguesRobert/cogentia/commit/6156348cb1132efaa52d91d3dd333bb3dc79069d
    - https://github.com/JeanHuguesRobert/cogentia/issues/338#issuecomment-8141580639
    - https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8144307663
    - https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8162424914
    - https://github.com/JeanHuguesRobert/cogentia/issues/274#issuecomment-8163139327
    - https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8157205491
review:
  status: unreviewed
  reviewed_by: []
---

# Nos échecs

Une histoire de Cogentia qui ne raconterait que les réalisations réussies serait plus facile à écrire, mais moins utile à lire. Nous comprendrions mal pourquoi certaines distinctions ont acquis autant d'importance dans l'architecture : entre observation et acte, entre capacité et autorité, entre résultat produit et résultat assimilé, entre preuve historique et état actuel.

Ces distinctions ne sont pas toutes nées d'un raisonnement abstrait. Plusieurs ont été imposées par des erreurs, des interruptions ou des difficultés rencontrées lors de l'usage des instruments que nous construisons.

Il serait cependant trop facile de transformer rétrospectivement chaque échec en succès. Certains ont permis une correction ; d'autres ont seulement permis de mieux observer le problème ; d'autres encore n'ont pas trouvé de solution. La qualité scientifique du récit dépend de la distinction entre ces situations.

## 1. Fix Bugs First : organiser l'attention

La doctrine Fix Bugs First apparaît notamment dans le [paquet de travail d'août 2026](https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/CPKT-2026-006_fix_bugs_first_dashboard_handoff.md). Elle privilégie la confrontation aux défauts effectivement rencontrés, avant que l'ajout de nouvelles fonctions ne les multiplie ou ne les rende plus difficiles à diagnostiquer.

Elle ne constitue pas une interdiction absolue de faire de la recherche tant qu'un défaut subsiste. Le document distingue la nature du travail, sa gravité, son urgence et son importance. Un défaut grave dans un sous-système rarement utilisé et un petit défaut qui interrompt constamment le travail du Principal peuvent requérir des traitements différents.

Dans le Mode Super Agile, la correction peut aussi consister à supprimer une complexité devenue inutile. Un mécanisme de compatibilité historique dont nous maîtrisons tous les consommateurs n'est pas nécessairement un patrimoine à préserver : il peut constituer une dette.

Fix Bugs First ne signifie donc ni corriger tout avant de faire quoi que ce soit, ni réparer à l'aveugle le dernier incident signalé. C'est une stratégie d'allocation de l'attention, dont l'efficacité se juge aux capacités effectivement restaurées et aux répétitions évitées.

## 2. Observer n'est pas agir : l'incident WhatsApp

Le 7 septembre 2026, une anomalie d'Agent John révèle une confusion entre un événement observé sur un compte de messagerie partagé et un tour de conversation effectivement adressé à l'agent.

Le [commit de correction](https://github.com/JeanHuguesRobert/cogentia/commit/4e297a187189d1e7e6a0f3468f36b32ab1236d56) identifie le problème : la propriété technique `fromMe` était assimilée à un message de type « Message Yourself ». Un message du titulaire du compte destiné à un autre interlocuteur pouvait ainsi modifier la référence du destinataire de la conversation personnelle de John. L'envoi suivant risquait d'arriver dans la mauvaise conversation.

Il ne suffisait pas d'améliorer le prompt de l'agent. Le défaut appartenait à la frontière entre réception, interprétation et émission.

La correction distingue l'observation d'un message, le réveil explicite de l'agent, le destinataire de son propre travail et la porte d'émission. Elle exige également une signature visible de l'agent au dernier stade de l'envoi. Le commit rapporte 39 tests réussis.

La leçon dépasse WhatsApp : **recevoir une information n'autorise ni à produire une réponse, ni à choisir un nouveau destinataire**. La disponibilité d'un canal et la possibilité technique d'y écrire ne déterminent pas le mandat.

La réussite des tests atteste la correction dans les cas couverts, non l'impossibilité de toute future anomalie de messagerie. Une capacité d'émission est particulièrement exigeante parce qu'un message effectivement reçu par un tiers ne disparaît pas lorsqu'on corrige le logiciel qui l'a envoyé.

## 3. Une voie de secours qui ne permet pas de secourir

L'ancienne machine Oracle nommée fracta a fourni une autre expérience. Son accès SSH était devenu inutilisable. La console série atteignait bien une invite de connexion Linux, mais aucune authentification administrative locale utilisable n'avait été vérifiée. Le canal existait ; la capacité de réparer la machine n'était pas établie.

Le [document Bootstrap MCP](https://github.com/JeanHuguesRobert/cogentia/blob/3f1ffd66c6c7a3925b27379ef791661d8f58b63c/docs/bootstrap-mcp-recovery-channel.md) rapporte cette expérience et la décision du Principal de retirer l'ancien nœud au profit de fracta2.

L'architecture distingue désormais trois couches de récupération :

| Couche | Dépendance principale | Défaillance qu'elle peut traiter |
|---|---|---|
| Administration ordinaire par SSH ou réseau privé | Système et accès réseau opérationnels | Réparation courante |
| Canal administratif sortant Bootstrap MCP | Système démarré et sortie réseau disponible | Notamment la perte de l'accès SSH |
| Console ou secours du fournisseur d'infrastructure | Capacité de récupération indépendante | Certaines pannes de démarrage ou de réseau |

Les trois couches ne sont pas équivalentes. Un tunnel sortant ne peut pas réparer une machine qui ne démarre plus suffisamment pour établir ce tunnel.

La conséquence est une exigence de provisionnement : éprouver les chemins de récupération, et non simplement constater leur configuration. Le document rapporte, le 13 novembre, un tunnel actif sur fracta2, mais ne revendique pas encore un test réussi de réparation en l'absence de SSH ni une connexion administrative série effectivement utilisable.

Il reste donc une différence entre le progrès architectural et la preuve opérationnelle de résilience.

## 4. Mettre la connaissance à l'épreuve de sa récupération

Un Corpus peut contenir la réponse cherchée et néanmoins ne pas permettre à l'agent de la retrouver. Le [rapport du 17 novembre 2026](https://github.com/JeanHuguesRobert/cogentia/blob/d5d2b2440893abbe19143c5261d799f1d406d8e1/research/evaluations/prior-art-navigation-recovery.md) documente ce défaut dans la navigation documentaire.

Des questions techniques en français conduisaient vers des concepts périphériques. Des éléments de prose pouvaient être interprétés comme des chemins de fichiers. Certaines classifications orientaient l'agent vers une preuve d'implémentation alors que le document constituait une source à lire.

Le correctif réutilise le moteur d'orientation existant et introduit des signaux bilingues pour huit familles techniques. Les candidats doivent appartenir à l'inventaire documentaire autorisé. La pertinence sémantique présumée ne se substitue pas à l'existence vérifiée d'une source.

| Mesure | Avant | Après |
|---|---:|---:|
| Source de référence retrouvée dans les huit premières lectures, jeu initial | 0/8 | 7/8 |
| Source de référence retrouvée en première lecture, jeu initial | Non consigné | 6/8 |
| Source de référence retrouvée dans les huit premières lectures, jeu paraphrasé | Non mesuré | 7/8 |

Vingt appels réels au CLI ont été exécutés sans nouvelle inférence. Le second jeu reprend les mêmes huit thèmes avec des formulations différentes et a été observé pendant le développement. Il constitue un test de régression de formulation, pas une validation indépendante de la généralisation.

Le huitième cas demeurait non résolu : sa source était exclue de l'index public par la politique documentaire du dépôt. Le traitement ne consistait pas à supprimer silencieusement cette exclusion.

Cette expérience corrige un défaut de découverte et fournit une mesure reproductible. Elle ne démontre ni que les réponses finales sont correctes, ni que la navigation sait découvrir un domaine jusque-là inconnu.

## 5. Perdre le diagnostic est un deuxième échec

Le matin du 28 décembre 2026, une invocation du Sleep Cycle rencontre un échec lié à la production d'embeddings publics. Le [reçu de reprise](https://github.com/JeanHuguesRobert/cogentia/issues/338#issuecomment-8141580639) rapporte que l'ancien résultat a pu être reconstitué et confirmé par son empreinte COP, mais que le diagnostic interne original avait été perdu. Aucun événement natif Cloudflare n'avait été observé pendant les 5,077 secondes de l'invocation concernée.

Le premier problème était l'échec du travail. Le second était l'insuffisance des traces permettant d'expliquer cet échec.

Le [correctif 733e0bed](https://github.com/JeanHuguesRobert/cogentia/commit/733e0bed1dddb247700e26d5e81b6c2ff36495c8) préserve désormais le diagnostic typé, les lots déjà accomplis et la qualification des résultats incertains. Un échec correctement représenté ne doit plus être classé comme un reçu invalide par le consommateur.

Quarante-sept tests sont rapportés, puis deux lots réels de huit embeddings chacun sont produits et conservés dans l'index public. Cette réussite montre que la voie fonctionne dans les conditions de ces essais. Elle ne reproduit pas la cause interne de l'échec initial.

Il faut donc conserver deux résultats distincts : l'observabilité a été corrigée ; la cause de l'exception historique demeure inconnue. La prochaine occurrence pourra fournir une information que la précédente n'avait pas conservée.

Cette distinction est une application directe de la Seconde Méthode. Le progrès de la capacité à interroger le Réel est lui-même un résultat, même lorsqu'il ne s'accompagne pas encore de l'explication recherchée.

## 6. Une inférence réussie qui échoue à produire un Judgment

Le même jour, une [invocation de GLM-4.7-Flash](https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8144307663) obtient une réponse HTTP 200 après 10,179 secondes, pour 1 153 tokens et 22,1623 Neurons mesurés.

Le résultat est pourtant classé `invalid_candidate`. Il ne peut pas être assimilé comme Judgment pour la tâche demandée.

La réussite du fournisseur à transporter une réponse n'est donc pas celle de la mission. La dépense d'inférence doit être comptabilisée indépendamment de la validité formelle et de la valeur cognitive du résultat. Réessayer indéfiniment la même recette, dans l'espoir qu'un autre échantillonnage réussira, peut consommer les ressources sans améliorer les capacités du Principal.

Une meilleure réaction consiste à déterminer ce qui manque : un format de résultat effectivement contrôlable, une compréhension suffisante du problème, un meilleur instrument ou un autre juge. Lorsque la cause reste incertaine, le paquet doit conserver ce qui est connu et la condition de reprise.

Ce cas complète le chapitre sur l'économie cognitive : un résultat négatif correctement qualifié permet au moins de ne pas confondre dépenses constatées et gains établis.

## 7. Le présent livre comme terrain d'épreuve

Le travail éditorial du 28 décembre a révélé plusieurs défauts ordinaires de conception.

La Factory admettait deux noms concurrents pour le manifeste d'un Livre Vivant. Certains livres possédaient les deux fichiers. Cette compatibilité entretenait une divergence inutile entre consommateurs. Les commits [Cogentia 315cf7bf](https://github.com/JeanHuguesRobert/cogentia/commit/315cf7bf7df4e2d981df1f23d7137074365ac1b7) et [Barons-Mariani cb5097cc](https://github.com/JeanHuguesRobert/barons-Mariani/commit/cb5097cc64ddbd2940b973d608ffb0853422a688) réalisent une migration vers un nom canonique commun, `living-book.yml`. Conserver l'histoire Git n'oblige pas à maintenir deux conventions actives.

Un autre défaut était visible dans le sitemap du livre : l'adresse du Guide contenait une variable non substituée. Le [correctif 6156348c](https://github.com/JeanHuguesRobert/cogentia/commit/6156348cb1132efaa52d91d3dd333bb3dc79069d) corrige le générateur, le document et son test.

Enfin, l'assemblage et le contrôle de release fonctionnaient, mais le [premier appel au broker](https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8162424914) refusait l'activation faute d'enrôlement propriétaire. Ce refus ne constituait pas une défaillance du contrôle d'autorité ; il révélait une capacité de publication encore incomplète. Le Principal a rendu la délégation effective par le mécanisme prévu. La chaîne a ensuite publié spontanément le livre, comme l'atteste le [Reality Test du soir](https://github.com/JeanHuguesRobert/cogentia/issues/274#issuecomment-8163139327).

Ces trois situations appellent trois corrections différentes : simplifier une convention, réparer un défaut de code, rendre effective une délégation. Les rassembler dans un vague statut « en erreur » serait perdre l'information la plus utile pour agir.

## 8. Les échecs que nous produisons en racontant les autres

Le présent ouvrage lui-même n'échappe pas à la nécessité de critique.

La [revue interne du 28 décembre](https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8157205491) examine les onze premiers chapitres. Elle contrôle l'existence de 98 références GitHub à des objets et de 16 références à des issues ou commentaires. Elle identifie des défauts de qualification historique, d'explication pour le lecteur non spécialiste et d'ambiguïté terminologique.

Quatre chapitres sont corrigés. Par exemple, la source conservée de Backup est une transcription archivée ultérieurement, non le billet original retrouvé. Le sigle CPS désigne deux concepts différents dans l'histoire racontée. Ces distinctions comptent, même si elles n'altèrent pas nécessairement la thèse générale du livre.

La revue a été faite par le même assistant qui avait participé à la rédaction, faute de crédits d'inférence pour des Reviewers supplémentaires. Elle est corrélée. Cinq angles de lecture ne constituent pas cinq évaluateurs indépendants. L'existence vérifiée d'un objet Git ne suffit pas non plus à établir la vérité de toutes les propositions qui le citent.

L'annexe de revue demeure dans la composition. Elle permet à un lecteur de distinguer les améliorations apportées et les contrôles qui restent à faire. Ce n'est pas une faiblesse à masquer derrière un label de qualité : c'est une invitation à la contradiction.

## 9. Éprouver la reprise plutôt que l'espérer

L'expérience [F3 du 31 août 2026](https://github.com/JeanHuguesRobert/cogentia/blob/1eb80212b87e53474d8763575fb6fcc1ffc55eaa/research/continuation_closure_f3_reality_test.md) illustre la manière dont on peut transformer une éventualité d'échec en expérience.

Un premier processus accomplit une tranche de travail, sérialise sa continuation sur disque et se termine. Un deuxième processus, sans mémoire partagée avec le premier, récupère la capsule et poursuit le travail. Des environnements ou handlers incompatibles sont également soumis au test, afin de vérifier qu'ils sont refusés avant exécution.

Cinq tests sont rapportés avec succès. L'expérience utilise des unités de coût synthétiques ; elle ne mesure pas une dépense monétaire réelle. Elle démontre une reprise contrôlée entre processus dans les conditions de l'essai, non la reprise universelle de n'importe quel travail à travers n'importe quelle infrastructure.

On voit ici la différence entre le défaut subi et le défaut provoqué expérimentalement. Le premier révèle une faiblesse ; le second permet de mieux comprendre les conditions dans lesquelles la correction fonctionne ou échoue.

La perte d'un processus, d'une connexion ou d'un fournisseur est une situation normale à envisager pour un système destiné à durer. La continuité ne peut dépendre de leur immortalité.

## 10. Quand un échec devient-il un apprentissage ?

Le [programme de recherche sur l'ordinateur apprenant](https://github.com/JeanHuguesRobert/cogentia/blob/3e191fb5a8dd91e0baa7d1079afda84e7a0b185b/research/evolutionary_learning_computer_research_program.md) invite à distinguer la persistance d'une trace de la transmission effective d'une capacité nouvelle.

Nous pouvons proposer une grille commune aux expériences précédentes :

| Stade | Question discriminante |
|---|---|
| Observation | Peut-on établir ce qui s'est passé ? |
| Qualification | Sait-on distinguer défaut, refus légitime, indisponibilité et résultat incertain ? |
| Correction | A-t-on modifié la cause ou seulement ses manifestations ? |
| Vérification | Le défaut est-il évité dans des conditions reproductibles ? |
| Assimilation | Le prochain acteur peut-il bénéficier de la correction sans refaire le même travail ? |
| Généralisation | Le gain se retrouve-t-il dans une situation suffisamment différente ? |

Cette grille est un instrument d'analyse proposé dans ce chapitre, non un nouveau schéma COP. Elle sert à ne pas attribuer prématurément à une réalisation les propriétés du stade suivant.

L'un des objectifs expérimentaux encore ouverts est celui des deux Odyssées : établir qu'une première exploration, suivie d'une assimilation, modifie utilement le déroulement d'une seconde exploration, dans des conditions de comparaison suffisantes. La conservation de nos incidents et la réussite des tests de régression sont des éléments préparatoires ; elles ne suffisent pas à établir cette thèse dans toute sa portée.

Le [Discours de la Seconde Méthode](https://github.com/JeanHuguesRobert/barons-Mariani/blob/f5eec039ed66dd8ae3d82401778e16ee02432b19/research/second_method.md) donne un sens à la publication de ces expériences : rendre le cheminement accessible, préserver les objections et permettre à d'autres acteurs de participer à la correction.

Il ne faut pas chercher à multiplier les erreurs pour se donner davantage d'occasions d'apprendre. Il faut faire en sorte que les erreurs rencontrées ne soient pas perdues, que les corrections ne soient pas capturées par leur auteur, et que les hypothèses que nous aimons puissent être mises en défaut.

Nous ne sommes heureusement pas seuls à chercher ces solutions. Le chapitre suivant examinera les travaux et les idées d'autres chercheurs et praticiens qui peuvent nous aider à comprendre, réutiliser et transformer ce que nous construisons.

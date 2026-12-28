---
title: "La naissance d'Agent John"
subtitle: "Du jumeau documentaire à l'agent opérationnel, juillet–septembre 2026"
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
    - https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/publications/2026-07-04_construire_mon_jumeau_numerique_avant_le_27_septembre.md
    - https://github.com/JeanHuguesRobert/cogentia/commit/545b9637754c1a61e8e15a514c1c878fec80c995
    - https://github.com/JeanHuguesRobert/cogentia/commit/43c796f0f506d97b5fa9f6d82b767c9af5eaadd7
    - https://github.com/JeanHuguesRobert/cogentia/commit/6b4f5fd1f812dbe9c4fb54a1571c9cb93289a7dd
    - https://github.com/JeanHuguesRobert/cogentia/commit/3bb6ecaa4a49febaa5c5f031e891b6bbf5dcc8ea
    - https://github.com/JeanHuguesRobert/cogentia/commit/71952daf99a39d0a00365970e5148e68c31f1a58
    - https://github.com/JeanHuguesRobert/cogentia/commit/7612d349803fa03dfeb3bb210f25da48fda3010b
    - https://github.com/JeanHuguesRobert/cogentia/commit/de4841d4229ec03357a9946820ae2f9b8e137491
    - https://github.com/JeanHuguesRobert/cogentia/commit/4e297a187189d1e7e6a0f3468f36b32ab1236d56
review:
  status: unreviewed
  reviewed_by: []
---

# La naissance d'Agent John

## Juillet 2026 — transformer la mémoire en capacité

Le 4 juillet, Jean Hugues Noël Robert formule un objectif dans [Construire mon jumeau numérique avant le 27 septembre](https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/publications/2026-07-04_construire_mon_jumeau_numerique_avant_le_27_septembre.md). Il décrit une transformation de GitHub : d'hébergeur de code, il devient une mémoire, un atelier, un registre d'actes et une infrastructure de délégation. Il souhaite pouvoir mobiliser ses connaissances et poursuivre ses travaux avec un agent sous mandat.

Cette intention permet de distinguer trois objets : le sujet humain, sa mémoire organisée et l'agent qui mobilise cette mémoire. Le passage de l'un à l'autre n'est pas automatique. Il nécessite des instruments de recherche, des capacités d'exécution et une définition de l'autorité dont dispose l'agent.

## 29–31 juillet — une architecture à plusieurs incarnations

Le [29 juillet](https://github.com/JeanHuguesRobert/cogentia/commit/545b9637754c1a61e8e15a514c1c878fec80c995), un adaptateur WhatsApp expérimental apparaît pour Agent JHN, avec un périmètre initial de conversation avec soi-même. Le [31 juillet](https://github.com/JeanHuguesRobert/cogentia/commit/43c796f0f506d97b5fa9f6d82b767c9af5eaadd7), un moteur générique de jumeaux numériques dissocie le code de chargement des incarnations et les manifestes propres à chacune.

Les deux instances initiales sont jhn-personal, individuelle, et pertitellu-corte, collective et civique, dont l'agent se nomme Ophélia. Le manifeste désigne notamment le dépôt de référence du Principal, le noyau d'identité, le périmètre documentaire, la politique de conversation et une marque de divulgation. Une projection opérationnelle dans Supabase peut fournir des surcharges de configuration.

Cette distinction permet de réutiliser des capacités sans confondre les identités, les connaissances ou les mandats. La première implémentation est toutefois un chargeur expérimental, non une démonstration d'isolation complète entre tous les agents : le traitement des identifiants inconnus et la qualification des surcharges constituent notamment des contrats à examiner dans l'histoire ultérieure.

Le même jour, un [commit consacré à la gouvernance](https://github.com/JeanHuguesRobert/cogentia/commit/6b4f5fd1f812dbe9c4fb54a1571c9cb93289a7dd) introduit la gestion versionnée des mandats et de la persona.

## Août — naissance et mise à l'épreuve

Le [9 août](https://github.com/JeanHuguesRobert/cogentia/commit/3bb6ecaa4a49febaa5c5f031e891b6bbf5dcc8ea), l'historique désigne explicitement la consolidation du Corpus comme associée à la naissance d'Agent John. D'autres commits du même jour concernent les réponses WhatsApp, le raccordement au moteur de recherche cognitive, la reconnexion et les dispositifs de limitation de débit.

Le [13 août](https://github.com/JeanHuguesRobert/cogentia/commit/71952daf99a39d0a00365970e5148e68c31f1a58), les consommations du Guide et de WhatsApp sont reliées aux paquets cognitifs. Ce travail montre que l'assistance ne porte pas uniquement sur les réponses produites : elle doit également rendre compte des ressources mobilisées.

Les commits constituent ici des preuves d'évolution du logiciel. Ils ne suffisent pas à dater chaque première interaction effective ni à qualifier la disponibilité réelle du service. Les traces d'exploitation permettront de compléter cette histoire.

## 20–21 août — John en dehors de la conversation

Le [20 août](https://github.com/JeanHuguesRobert/cogentia/blob/7612d349803fa03dfeb3bb210f25da48fda3010b/docs/john-cli.md), John acquiert une interface en ligne de commande. Le contrat expérimental reçoit une requête JSON, la relie à un paquet cognitif et produit des événements NDJSON. Une commande peut être consommée par un humain ou par un programme.

Le contrat distingue trois états : dispatched, solved et returned. Avoir trouvé un résultat n'est pas l'avoir remis à son destinataire. La distinction se retrouve dans les deux sortes de résultats : semantic_yield, le contenu produit, et operational_yield, les observations sur l'exécution et ses coûts. Chaque exécution déclare un budget et doit produire exactement un événement terminal.

Le premier exemple documenté utilise un handler simulé (mock.echo). Le raccordement des handlers réels est explicitement présenté comme une étape suivante.

Le [21 août](https://github.com/JeanHuguesRobert/cogentia/blob/de4841d4229ec03357a9946820ae2f9b8e137491/docs/john-cli.md), trois commandes, handoff pack, unpack et run, introduisent un contrat de transfert entre machines. Un paquet combine des valeurs et des références Git vérifiables ; un résultat de retour porte la trace des étapes parcourues. L'intérêt architectural est de dissocier la portabilité du travail du partage de la mémoire vive ou d'une base locale.

## Septembre — apprendre de l'incident

Un agent qui observe un message n'a pas nécessairement été sollicité. Cette différence devient concrète dans l'incident WhatsApp du 7 septembre. Le [commit correctif](https://github.com/JeanHuguesRobert/cogentia/commit/4e297a187189d1e7e6a0f3468f36b32ab1236d56) identifie une confusion entre un message émis depuis un compte partagé et une conversation explicitement adressée à l'agent. Le correctif distingue l'observation d'un message, le déclenchement d'un tour de conversation et l'autorisation d'une réponse ; il impose aussi une signature visible de l'agent.

La leçon dépasse WhatsApp : la capacité de recevoir un événement et celle de produire un effet sont distinctes de l'autorité de le faire. Un transport n'est pas un mandat. L'histoire de John est aussi celle des contrats que ses interactions avec le monde obligent à préciser.

Cette première tranche s'arrête aux événements documentés de septembre 2026. L'évolution des mandats, des capacités d'exécution, des surfaces publiques et des continuations fera l'objet de développements ultérieurs dans ce Livre Vivant.

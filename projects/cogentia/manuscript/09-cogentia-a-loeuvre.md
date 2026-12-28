---
title: "Cogentia à l'œuvre"
subtitle: "Des capacités informatiques à l'utilité humaine observable"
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
    - https://github.com/JeanHuguesRobert/cogentia/blob/eaccbaa5a5c8915a27c549f1f4e50e375b05b6fa/research/living_book_factory.md
    - https://github.com/JeanHuguesRobert/cogentia/issues/274#issuecomment-8148662293
    - https://github.com/JeanHuguesRobert/cogentia/blob/0670ab8f993ca7093829417afca2d70e2be60e03/docs/navigation-assistant.md
    - https://github.com/JeanHuguesRobert/Inox/issues/42#issuecomment-8099189042
    - https://github.com/JeanHuguesRobert/Inox/commit/568643497f1a7b76b8bfe4d9f43f49bb208cb326
    - https://github.com/JeanHuguesRobert/barons-Mariani/blob/5a42d34b31ac4e5dd1fbfa68a94b21419f5f9123/projects/une-vie-parmi-les-possibles/manuscript/n1/03-genese-d-un-jumeau.md
    - https://github.com/JeanHuguesRobert/cogentia/issues/319#issuecomment-7569563834
    - https://github.com/JeanHuguesRobert/cogentia/issues/319#issuecomment-8136593419
    - research/digital_twin_burden_absorption.md
review:
  status: unreviewed
  reviewed_by: []
---

# Cogentia à l'œuvre

Une architecture n'acquiert sa valeur qu'en permettant de faire quelque chose. Pour comprendre Cogentia, suivons plusieurs activités humaines effectivement assistées : écrire et publier, enquêter, programmer, naviguer et conserver la continuité d'un travail. Les exemples ci-dessous n'ont pas tous le même degré de maturité. C'est précisément ce qui rend leur comparaison utile.

## 1. Produire des Livres Vivants

Un Livre Vivant organise des recherches qui continuent. Le livre raconte et synthétise ; le magazine actualise ; les annexes donnent accès aux preuves. La même connaissance peut servir plusieurs livres sans que leurs éditions anciennes soient réécrites.

Les premières expériences ont révélé un coût évitable : reproduire à la main l'infrastructure commune de chaque livre. La Living Book Factory transforme cette répétition en capacités réutilisables, tandis que le choix des sources, l'intention éditoriale et les particularités du sujet restent locaux.

| Date | Expérience | Résultat consigné |
|---|---|---|
| 5 octobre 2026 | Institut Mariani, RT-LBF-001 | Première implémentation de la Factory |
| 16 novembre | Orta et Musée Mariani, RT-LBF-002 | Composition déclarative commune et rendus reproductibles |
| 26 novembre | RT-LBF-003 | Sept livres vérifiés en ligne et 48 projections documentaires |
| 27 novembre | Publication par profils | Treize livres construits et 64 projections sélectionnées |
| 28 décembre | Convergence des interfaces | Seize livres construits et tests passés selon le rapport du chantier |

Sources : [architecture et expériences de la Factory](https://github.com/JeanHuguesRobert/cogentia/blob/eaccbaa5a5c8915a27c549f1f4e50e375b05b6fa/research/living_book_factory.md), [#274, observation du 28 décembre](https://github.com/JeanHuguesRobert/cogentia/issues/274#issuecomment-8148662293).

La progression de ces comptes ne mesure pas directement le nombre de lecteurs ni la qualité des textes. Les périmètres et les témoins diffèrent selon les expériences. Le nombre de livres construits ne doit notamment pas être assimilé au nombre de sites actualisés.

Le 28 décembre, une consultation HTTP en lecture seule confirme que les pages d'accueil de [Rise & Fall](https://riseandfall.baronsmariani.org/), [Suicide Corse](https://suicidecorse.baronsmariani.org/), [1755](https://1755.acorsica.org/) et [PrivAI](https://privai.acorsica.org/) répondent en HTTP 200. C'est une preuve d'accessibilité, non de l'exactitude de chaque page ou de l'utilisation du Guide.

### La Factory vue par l'informaticien

Un manifeste living-book/v1 décrit le projet. Un fichier de sélection ordonne les chapitres, les articles et les annexes. Le moteur génère des manifestations HTML, PDF et EPUB, avec des empreintes de sources. Les ressources publiques sélectionnées peuvent être projetées sous des adresses stables.

L'expérience Orta a notamment révélé que les heuristiques de parcours des répertoires ne suffisaient pas à exprimer une composition éditoriale précise. Une sélection déclarative a permis de séparer la composition du rendu. Les tests comparent notamment les octets de deux rendus de mêmes sources et même date, et vérifient le refus des sources manquantes, hors périmètre ou dupliquées. Les spécificités de déploiement restent des paramètres locaux ; elles ne justifient pas de multiplier les moteurs de rendu.

Cette démarche illustre l'Organic Development : généraliser à partir des besoins observés, puis éprouver la généralisation sur un autre livre. Elle rejoint la culture du Wiki programmable, dans laquelle les outils de production font eux-mêmes partie de l'environnement documentaire.

## 2. Enquêter et transmettre : Rise & Fall et Mémoires

Le livre [Rise & Fall](https://riseandfall.baronsmariani.org/) associe recherche historique, sources, registres structurés et récits. Le dépôt public contient notamment un annuaire Gaffory et des fiches de personnes, ainsi qu'un annuaire Casabianca en cours de constitution. Ces ressources peuvent être relues et enrichies indépendamment de la rédaction narrative.

Le travail de recherche ne consiste pas seulement à demander à un modèle de raconter une histoire plausible. Il faut relier les assertions à des documents, distinguer deux personnes homonymes, qualifier une date et conserver les divergences qui résistent à une synthèse. Le chapitre historique peut ensuite mobiliser ces connaissances sans devenir le seul lieu où elles existent.

Dans [Mémoires, Genèse d'un Jumeau](https://github.com/JeanHuguesRobert/barons-Mariani/blob/5a42d34b31ac4e5dd1fbfa68a94b21419f5f9123/projects/une-vie-parmi-les-possibles/manuscript/n1/03-genese-d-un-jumeau.md), le sujet est la vie et l'évolution du Principal. Dans le présent livre, le sujet est Cogentia lui-même. L'assistance rédactionnelle artificielle est une contribution qu'il importe de rendre visible ; l'orientation et la responsabilité éditoriales ne se confondent pas avec la production matérielle du texte.

La mise en relation de sources publiques et la fabrication de ces projections sont des résultats observables. L'exhaustivité historique ou la transmission effective à de nouveaux lecteurs sont d'autres questions, qui demandent leurs propres observations.

## 3. Programmer : une expérience dans Inox

Cogentia peut également servir un travail informatique spécialisé. Le [chantier Inox #42](https://github.com/JeanHuguesRobert/Inox/issues/42) conserve une recherche sur la localité du calcul, les piles, les contextes d'exécution et le coût de leurs opérations.

Le 26 décembre, le [commit 5686434](https://github.com/JeanHuguesRobert/Inox/commit/568643497f1a7b76b8bfe4d9f43f49bb208cb326) ajoute des primitives de construction de boucles et une branche comptée. La primitive branch.next décrémente en place un compteur entier positif et saute lorsque celui-ci reste non nul ; le chemin zéro doit être traité explicitement.

Le [rapport expérimental](https://github.com/JeanHuguesRobert/Inox/issues/42#issuecomment-8099189042) consigne les médianes de six séries randomisées sur le même moteur natif Fast, ARM64, GCC -O2, quatre millions d'itérations par condition :

| Variante de boucle comptée utile | ns par itération complète |
|---|---:|
| Blocs | 64,875 |
| Boucle aplatie | 61,75 |
| Branche comptée fusionnée | 35,125 |

Les sommes calculées sont vérifiées ; le rapport annonce 60 tests ciblés réussis. La matrice complète n'a pas été réexécutée. La mesure porte sur cette boucle, dans cette configuration, et non sur la vitesse générale d'Inox. Aucun déploiement expérimental n'est revendiqué.

L'intérêt de ce cas pour Cogentia tient autant à la continuité de la démarche qu'au résultat de performance : formulation de l'intention, recherche de travaux voisins, expérience reproductible, correction du code, conservation des données et limites de qualification dans un même paquet. Un autre agent peut reprendre l'enquête sans prendre une conversation privée pour spécification.

## 4. Naviguer et assister : l'interface comme lieu de coopération

La navigation assistée explore une autre forme d'activité : agir sur une application existante ou sur une page programmable sans demander à chaque utilisateur de connaître les détails de son fonctionnement.

Le [rapport du 27 novembre](https://github.com/JeanHuguesRobert/cogentia/blob/0670ab8f993ca7093829417afca2d70e2be60e03/docs/navigation-assistant.md#2026-11-27--document-local-element-identity-and-multi-engine-reality-tests) décrit une identité d'élément locale au document, associée à l'instance du navigateur, à l'onglet, à la frame et à une époque du document. Si la page est remplacée ou rechargée, une cible ancienne ne doit pas être réinterprétée comme un autre champ simplement parce qu'il occupe le même index.

Des essais sur Firefox réel, via un transport de fixture, vérifient notamment le refus de cibles périmées, la reconnexion et l'invalidation après rechargement. Le backend permet aussi des essais dans des frames d'origine différente ; le contrat public reste plus étroit à cette date. Le lancement Chromium était alors bloqué par un problème de sandbox. Ce sont des résultats historiques de qualification, pas un état courant de tous les navigateurs.

Ce cas montre l'intérêt de l'Agent Accessibility : une application peut rendre ses objets et transitions intelligibles aux agents, tout en conservant la distinction entre observation et acte. Le Wiki programmable offre la possibilité d'intégrer cette intelligibilité dès la conception des pages.

## 5. Réduire la charge cognitive quotidienne

Le jumeau numérique prend son sens dans les activités ordinaires de son Principal. L'objectif de la [Burden Absorption](https://github.com/JeanHuguesRobert/cogentia/blob/main/research/digital_twin_burden_absorption.md) est de mobiliser les faits et documents déjà disponibles, réaliser les transformations déterministes et ne solliciter l'attention humaine que là où son jugement apporte une valeur réelle.

Notre chantier éditorial constitue un cas directement observable : la conversation a commencé avec un manuscrit d'un chapitre ; huit chapitres étaient sélectionnés après le précédent incrément, et le présent chapitre en constitue le neuvième. Les sources historiques ont été retrouvées et reliées, les projections générées, les travaux rendus reprenables. Les commits et les reçus du [paquet #356](https://github.com/JeanHuguesRobert/cogentia/issues/356) attestent cette progression. Le nombre de chapitres n'est pas une mesure de temps humain épargné ; aucune comparaison chronométrée du travail avec et sans Cogentia n'a été effectuée dans cette expérience.

L'objectif ne consiste pas à remplacer l'activité humaine, mais à rendre réalisables des activités qui seraient autrement trop coûteuses en attention, en coordination ou en temps.

## 6. L'utilité collective reste une épreuve décisive

Le [chantier #319](https://github.com/JeanHuguesRobert/cogentia/issues/319#issuecomment-7569563834) distingue la mise à disposition de surfaces contributives et la rencontre effective de personnes. Il propose que deux lecteurs indépendants puissent contribuer, manifester un intérêt, consentir à une mise en relation et engager un travail autonome. Des formulaires et des voies de contribution ont été construits ; cette preuve ne suffit pas à établir qu'une rencontre ou un travail commun a effectivement eu lieu.

Une architecture d'assistance collective doit donc être évaluée non seulement par ses opérations techniques, mais par les capacités que les humains acquièrent effectivement : comprendre, réaliser, transmettre et coopérer. C'est ce passage qui justifie la construction de Cogentia. Les cas futurs pourront enrichir ce chapitre à mesure que des effets observables sont documentés.

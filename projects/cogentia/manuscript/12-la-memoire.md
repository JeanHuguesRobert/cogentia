---
title: "La mémoire de Cogentia"
subtitle: "Du mnème à la consolidation : conserver, retrouver, apprendre et oublier"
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
    - https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/mneme_memory_architecture.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/agent_local_memory_anti_capture.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/e0054790ab26ba7130ad4ef68cc69f6c3ce1b986/research/memory_and_corpus_sleep_cycle.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/fcc0d5385acd6f65a979066170e6bca5db4d4c5c/research/epistemic_assimilation_and_salience.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/a70d6c6f9a7af48976b7f0eeda9c99f6c95cafce/docs/memsync-personal.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/7839e4c1743f8493a90eeaa0b79345a71ee3fddb/docs/memory-capture.md
    - https://github.com/JeanHuguesRobert/cogentia/blob/8967938bc987ea8419889b3dba49afb01b7a532a/docs/corpus-sleep-cycle-monte-carlo.md
    - research/locality_principle.md
    - https://github.com/JeanHuguesRobert/cogentia/issues/338#issuecomment-8136534595
    - https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8142128987
    - https://github.com/JeanHuguesRobert/cogentia/issues/266#issuecomment-8142125194
review:
  status: unreviewed
  reviewed_by: []
---

# La mémoire de Cogentia

Un assistant peut connaître votre histoire et pourtant vous contraindre à la lui raconter de nouveau. Il peut retrouver une ancienne décision et ignorer celle qui l'a remplacée. Il peut aussi enregistrer fidèlement toutes vos paroles sans apprendre à mieux vous assister. Le problème de la mémoire n'est donc pas seulement celui du stockage.

Pour Cogentia, la mémoire est un instrument d'autonomie : les acquis doivent survivre à la disparition d'une conversation, à la substitution d'un agent, au changement de fournisseur et, dans la mesure du possible, à la disparition d'une machine. Cette exigence ne suppose pas de rendre toutes les traces publiques ou permanentes. Elle suppose de pouvoir choisir lesquelles conserver, les retrouver et les mobiliser légitimement.

## 1. Du Wiki au mnème

L'expérience d'Ophélia, en novembre 2025, montre déjà l'intérêt d'une mémoire documentaire extérieure au modèle. Une page de Wiki peut être relue et modifiée par les humains comme par leurs assistants. Elle offre une mémoire commune, là où le contexte conversationnel est essentiellement transitoire.

Le 3 juillet 2026 apparaît dans Git le [premier document consacré à la mémoire et au Corpus Sleep Cycle](https://github.com/JeanHuguesRobert/cogentia/commit/58b2e6a3). Le 31 juillet, le [modèle Mneme](https://github.com/JeanHuguesRobert/cogentia/commit/276f399e) propose une unité adressable de mémoire externe : le **mnème**.

Un mnème n'est pas nécessairement un fichier, une ligne SQL, un vecteur ou une cellule physique. C'est un contenu situé, associé à une identité, une provenance, des relations, une qualification épistémique et des conditions d'usage. La structure logique de la mémoire est distinguée de ses représentations physiques.

| Objet | Fonction |
|---|---|
| Source | Trace originale : document, message, enregistrement, mesure. |
| Localisateur | Adresse précise d'un élément de cette source. |
| Mnème | Unité de mémoire qualifiée, éventuellement révisable. |
| Vue mémorielle | Sélection adaptée à une tâche et à son mandat. |
| Contexte de travail | Éléments effectivement mobilisés par un agent. |

Un témoignage de première main peut constituer une assertion attribuée ; le reçu d'un acte peut étayer une observation ; une interprétation peut relier plusieurs traces. Ces catégories ne sont pas interchangeables. Un message contenant une intention ne suffit pas à prouver qu'elle a été exécutée.

## 2. Une mémoire adressable et gouvernée

Le document [Mneme Memory Architecture](https://github.com/JeanHuguesRobert/cogentia/blob/408c3746efeccdc451ea97c784599c9d2ff0b5be/research/mneme_memory_architecture.md) propose notamment les facettes suivantes. Exemple fictif et abrégé, destiné à illustrer le modèle, non un reçu réel :

```yaml
id: mneme:exemple
kind: observation
provenance:
  origin: computed
  sources: [source:exemple]
epistemic_status:
  confidence: captured
governance:
  owner: principal
  visibility: private
  capabilities: [discover, read]
  retention: review
relations:
  derived_from: [source:exemple]
  supersedes: []
integrity:
  revision: 1
```

Le modèle complet prévoit également la temporalité, les relations de contradiction et de soutien, et une empreinte d'intégrité. L'origine, la confiance et l'autorité sont indépendantes : une assertion peut être exactement conservée, historiquement attribuable et néanmoins fausse, périmée ou inutilisable pour l'acte envisagé.

Cette représentation fournit un langage de conception. Au 28 décembre, il ne faut pas la confondre avec un format Mneme universel déjà déployé. Les instruments existants matérialisent plusieurs de ses propriétés à travers Git, les reçus de COP, les continuations, les métadonnées documentaires et les registres. Le schéma commun et la reconstruction intégrale entre fournisseurs restent des objectifs.

Le Cogentigram est autre chose : il représente des hypothèses sur les structures et dispositions cognitives d'un sujet. Le Cogentiscope désigne l'instrument qui produit cette représentation. Un Cogentigram n'a pas à emporter avec lui toute la biographie utilisée pour l'établir. Cela permet notamment de dissocier la transmission de structures de pensée de celle de souvenirs personnels.

## 3. La mémoire sans capture

Le 9 août 2026, une [correction de la doctrine Anti-Capture](https://github.com/JeanHuguesRobert/cogentia/commit/25837639) est motivée par un incident très concret : un assistant de développement avait retenu des enseignements utiles dans son propre espace de mémoire persistante, au lieu de les transmettre au Corpus.

Ce comportement pouvait améliorer le service de cet assistant tout en diminuant l'autonomie du Principal. Le prochain agent, ou un humain reprenant le projet, risquait de devoir refaire le travail. La doctrine avait été comprise abstraitement, mais n'avait pas été appliquée au comportement mémoriel de l'agent lui-même.

Le test de substitution est simple : un successeur aurait-il besoin de cette information pour éviter de refaire une recherche, de répéter une faute ou de remettre en cause une décision déjà prise ? Si oui, il faut lui donner une destination durable, appropriée et accessible sous mandat. Si non, un contexte local temporaire peut suffire.

Le Corpus du Principal ne se réduit pas au Corpus public. La confidentialité, les droits de découverte, de lecture, de citation et de transmission doivent rester distincts. La portabilité n'est pas l'ouverture indiscriminée.

### MEMSYNC : recueillir avant de consolider

MEMSYNC s'intéresse aux connaissances acquises par différents assistants. Les protocoles KYS (Know Yourself) et AMI invitent à produire des observations structurées. Le second s'appuie sur le [protocole Agent Acquired Context](https://github.com/JeanHuguesRobert/cogentia/blob/main/prompts/agent-acquired-context.md).

La [mise en œuvre de memory.capture](https://github.com/JeanHuguesRobert/cogentia/blob/7839e4c1743f8493a90eeaa0b79345a71ee3fddb/docs/memory-capture.md) distingue le texte original, son empreinte, une projection normalisée, les extensions et les diagnostics. Elle n'écrit pas à elle seule une mémoire durable et ne promeut pas les assertions en faits. Les autorisations sont fournies par la surface appelante de confiance, non par le texte capturé.

Le [miroir personnel](https://github.com/JeanHuguesRobert/cogentia/blob/a70d6c6f9a7af48976b7f0eeda9c99f6c95cafce/docs/memsync-personal.md) conserve les déclarations originales séparément des annotations et distingue deux formats dont les métadonnées ne sont pas équivalentes. Les contrôles de parsing, de stockage local et d'export sont documentés ; l'acceptation complète par de vrais utilisateurs dans un navigateur restait à vérifier à la date de cette documentation. Il ne s'agit pas d'une extraction exhaustive de la mémoire interne des fournisseurs.

## 4. Température, oubli et réactivation

La mémoire individuelle et la mémoire collective disposent chacune d'une composante de travail et d'une composante de long terme. Une issue de projet peut jouer le rôle d'une mémoire collective de travail ; une décision stabilisée, un rôle de mémoire durable. Une conversation n'a pas à conserver éternellement le statut d'une obligation actuelle.

Le modèle de température distingue les éléments chauds, tièdes, froids et, dans l'extension FractaCache, glaciaires. Il décrit l'effort nécessaire pour accéder à la mémoire et l'intérêt de la maintenir immédiatement disponible. Le caractère gelé d'une trace désigne quant à lui une restriction de modification, non un niveau de température. Un document historique précieux peut être froid ; une édition intangible peut être très fréquemment lue.

Refroidir une mémoire, évincer un cache, conserver une archive et effacer une source sont quatre actes différents. Le principe d'évaporation stigmergique propose de diminuer la saillance des traces non réactivées, sans nécessairement les détruire. C'est une orientation de recherche, pas une preuve d'existence d'un moteur général d'évaporation déjà opérationnel.

Réchauffer une mémoire exige parfois plus que de retrouver les octets : une décision ancienne peut avoir été remplacée, une capacité retirée, une hypothèse réfutée. Il faut préserver la vérité historique de la trace tout en vérifiant son actualité. Les index lexicaux, graphes et embeddings sont des instruments de découverte reconstructibles ; ils ne sont pas les propriétaires de la mémoire.

## 5. Retrouver n'est pas encore comprendre

Un incident décrit dans [Epistemic Assimilation and Salience](https://github.com/JeanHuguesRobert/cogentia/blob/fcc0d5385acd6f65a979066170e6bca5db4d4c5c/research/epistemic_assimilation_and_salience.md) l'illustre : lors d'une exploration du Possible, l'agent a proposé successivement des notions proches du concept recherché, la joie, sans le trouver. Une fois la réponse donnée, il a immédiatement su expliquer sa pertinence.

La difficulté n'était donc pas réductible au volume de ses connaissances. Les concepts familiers dominaient l'exploration. Une base vectorielle plus grande ne suffit pas nécessairement à résoudre ce problème.

On peut représenter pédagogiquement la difficulté par une projection d'une observation x sur un cadre B : x = P_B(x) + r. Le résidu r désigne ce que le cadre ne parvient pas à rendre compte. L'erreur consiste à l'éliminer silencieusement parce qu'il est difficile à interpréter. Cette formule n'est pas une mesure expérimentale de l'esprit.

Le mot assimilation a ici deux usages : une assimilation épistémique prématurée réduit une nouveauté aux catégories existantes ; une assimilation cognitive réussie transforme durablement le Corpus et les capacités qu'il rend mobilisables. Préserver les écarts, les objections et les cas résistants contribue à la seconde.

## 6. Le Corpus Sleep Cycle

Le Sleep Cycle est un travail actif de consolidation opportuniste, distinct de la dormance d'un Jumeau Numérique privé de ressources de calcul. Il ne prétend pas simuler le sommeil biologique. Le premier moteur Monte Carlo préemptible et ses unités systemd sont enregistrés le [31 août 2026](https://github.com/JeanHuguesRobert/cogentia/commit/bfa80043).

Un corpus de N documents offre N(N−1)/2 paires possibles. À titre d'ordre de grandeur, 3 000 documents produisent 4 498 500 paires. L'examen exhaustif permanent est peu judicieux. Le moteur échantillonne les paires en privilégiant notamment les documents peu examinés, les rapprochements sémantiques, la fraîcheur, les liens interdépôts et les indices de tension.

Le [code du sampler](https://github.com/JeanHuguesRobert/cogentia/blob/e53d1d575c87776dab358b9e4901ad535fea2e3f/scripts/lib/corpus-sleep-cycle/pair-sampler.js) utilise un générateur pseudo-aléatoire initialisable et récupérable ; le [moteur](https://github.com/JeanHuguesRobert/cogentia/blob/e53d1d575c87776dab358b9e4901ad535fea2e3f/scripts/lib/corpus-sleep-cycle/sleep-cycle-engine.js) borne le temps et le nombre de paires, conserve des checkpoints et sait interrompre un travail sous contrainte de capacité. La reproductibilité exige aussi les mêmes sources, options et état de reprise, pas seulement la même graine.

```text
Sources publiées + vue autorisée
    -> sélection de paires
    -> heuristiques de cohérence
    -> signaux consultatifs
    -> Judgment dans le chantier compétent
    -> éventuel changement du Corpus
    -> vérification / assimilation
```

Six familles de signaux sont recherchées : contradiction possible, duplication, dérive sémantique, hypothèse insuffisamment étayée, lien manquant et généralisation excessive. La file de revue préserve les observations ; elle ne confère pas d'autorité de modification. Le moteur ne réécrit pas spontanément les documents sources à partir de ces heuristiques.

## 7. Apprendre d'une erreur réelle

Le [document d'implémentation](https://github.com/JeanHuguesRobert/cogentia/blob/8967938bc987ea8419889b3dba49afb01b7a532a/docs/corpus-sleep-cycle-monte-carlo.md) décrit un faux positif : le détecteur de généralisation excessive avait rapproché une affirmation d'une condition sans rapport sur la base du mot anglais « three ».

Le rejeu des documents historiques a reproduit le défaut. La correction exige deux mots substantiels distincts dans une contre-condition bornée. Le signal historique demeure conservé ; un test de régression et un contrôle positif accompagnent la correction. Ce filtre lexical réduit une classe d'erreurs, mais risque encore de manquer une paraphrase pertinente. Il ne tranche pas à lui seul la vérité d'une généralisation.

L'expérience est intéressante précisément parce qu'elle distingue cinq étapes : observation, jugement, proposition de changement, validation et assimilation. Un signal accepté n'est pas encore une capacité nouvelle ; une modification de comportement n'est pas nécessairement une amélioration.

Le test plus exigeant consiste à confier la tâche à un agent qui n'a pas participé à l'incident. Si le nouveau comportement se retrouve dans les mêmes conditions grâce aux acquis transmissibles, l'apprentissage appartient moins à la session et davantage au Corpus. La réexécution d'un test logiciel à froid est une première preuve, non une démonstration de transfert cognitif entre modèles.

## 8. Ce qui fonctionne réellement le 28 décembre

Le Sleep Cycle ne se limite plus à échantillonner des documents. Il intervient aussi dans des missions bornées d'indexation et de maintenance des dérivés vivants. Les preuves doivent cependant rester attachées à chaque effet.

| Observation datée | Résultat et qualification |
|---|---|
| [Réveil événementiel des embeddings, 02:15 UTC](https://github.com/JeanHuguesRobert/cogentia/issues/338#issuecomment-8136534595) | Index public : 20 dépôts, 3 015 documents, 35 547 fragments. Couverture Gemma accrue de 35 209 à 35 377 (+168). Réveil effectif mais cycle partiel ; reçu d'embedding invalide, cause non établie alors. |
| [Réveil ordinaire de 06:19 UTC](https://github.com/JeanHuguesRobert/cogentia/issues/124#issuecomment-8142128987) | 11,706 s écoulées, 5,611 secondes CPU selon systemd, soit environ 48 % d'un vCPU pendant cette invocation. Ce n'est pas le coût quotidien. |
| [Maintenance des Carnets Ubikia](https://github.com/JeanHuguesRobert/cogentia/issues/266#issuecomment-8142125194) | Rejeu isolé de graphes historiques, contrôle de 24 articles en production sans changement nécessaire. Pas de nouveau jugement de maintenance autonome effectivement restitué en production. |

La conservation des résultats partiels et des diagnostics est elle-même un enjeu de mémoire opérationnelle. Le [correctif suivant l'échec des embeddings](https://github.com/JeanHuguesRobert/cogentia/issues/338#issuecomment-8141580639) améliore la restitution des erreurs et des lots accomplis ; il ne prétend pas avoir reproduit leur cause initiale.

Un contrôle en lecture seule effectué lors de la rédaction relève à 20:16:27 UTC un dernier retour systemd de code zéro et un timer actif. Cela actualise le constat d'échec du chapitre 7 sans établir le détail des missions réalisées pendant ce dernier réveil.

Ces mesures éclairent le chapitre 13, consacré à l'économie cognitive : le coût d'une opération mémorielle ne se confond ni avec son temps écoulé ni avec le gain cognitif obtenu. L'objectif est de mesurer ce que la consolidation rend effectivement possible, rapporté aux ressources consommées.

## 9. Une mémoire qui permet de poursuivre

Ce livre est lui-même une expérience de mémoire. À chaque fin de tranche, un reçu de continuation consigne les acquis, leurs preuves et la suite du travail dans un paquet cognitif. Un successeur peut reprendre à partir du Corpus plutôt que de dépendre d'un résumé opaque de conversation. Le [reçu du 28 décembre](https://github.com/JeanHuguesRobert/cogentia/issues/356#issuecomment-8163140819) donne un exemple de transmission durable d'une réalisation : la publication autonome du livre, avec ses événements, sa release et sa preuve HTTPS.

Les traces d'apprentissage et les capacités opératoires ne doivent toutefois pas être confondues. Un réseau de machines qui conserve des traces et exécute des recettes n'est pas encore, de ce seul fait, un ordinateur qui apprend. La preuve recherchée reste la transformation durable de ses possibilités d'action, transférable à un nouveau contexte, sans répéter la même intervention humaine.

La mémoire souveraine ne vise donc ni l'accumulation totale ni l'oubli systématique. Elle vise une continuité choisie : conserver ce qui mérite de l'être, maintenir les sources et les objections, transmettre les acquis, retrouver les éléments utiles au bon moment et rester capable de changer d'avis.

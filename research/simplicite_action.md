---
title: Simplicité d'action
subtitle: KISS, Small is beautiful, Worse is better — éthique de l'action contre la sur-ingénierie et l'analysis paralysis
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-06-01'
status: working-paper — note méthodologique v0.10 (Occam Procédural / sobriété sémantique / Boot cognitif / Janus / intention partagée)
language: fr
version: '0.10'
last_modified_at: '2026-12-26'
license: CC BY-SA 4.0
ai_assisted_by:
  - Claude — articulation, 2026-05-30 ; absorption insight anti-capture (2026-06-01)
  - GPT-6.2 — Occam Procédural, 2026-12-18, décision du Principal
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/simplicite_action.md
last_stamped_at: 2026-06-01T00:00:00.000Z
document_role: source
document_kind: working-note
visibility: public
lifecycle_state: working
classification_source: cogentia.js
classification_version: '1'
classification_rule: working-note
classification_confidence: medium
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
update_policy: UP-DEFAULT-REVIEWED
---

# Simplicité d'action

## KISS, Small is beautiful, Worse is better — une éthique de l'action contre la sur-ingénierie

## Objet

Le corpus Cogentia est traversé par une exigence rarement énoncée mais constamment exercée : faire **le geste juste, au bon moment, à la bonne échelle**. Cette note rassemble brièvement quelques formules anglo-saxonnes utiles pour la nommer, et la rattache à un principe pratique : *les pieds restent sur le sol*.

---

## 1. Quatre formules à garder en tête

Cette note est la projection spécialisée du **principe d'Occam** dans l'éthique de l'action et du contenant. Son articulation métacognitive avec Hanlon et Talleyrand est consolidée, sans centraliser leurs domaines propres, dans [`fractacognition_principles.md`](fractacognition_principles.md).


### Le rasoir d'Occam — *entia non sunt multiplicanda praeter necessitatem*

Guillaume d'Ockham, XIVᵉ siècle. *Les entités ne doivent pas être multipliées au-delà du nécessaire.* Principe explicatif d'abord (théories), méthodologique ensuite : entre deux artefacts de pouvoir explicatif équivalent, préférer le moins encombré. C'est l'ancêtre philosophique des trois formules suivantes — KISS, Small is beautiful, Worse is better en sont des reformulations situées (ingénierie, échelle, livraison).

### KISS — *Keep It Simple, Stupid*

Lockheed (Kelly Johnson), années 1960. Pas un appel à la stupidité : un système simple est plus testable, plus réparable, plus transmissible. Avant d'ajouter, demander : *est-ce que cela mérite d'exister ?*

### Small is beautiful

E. F. Schumacher, 1973. Critique de l'échelle pour elle-même. Un petit dispositif qui fonctionne, qui peut être compris, modifié, dupliqué par ses utilisateurs, est souvent supérieur à un grand qui n'est compris que par ses constructeurs. Lien direct avec la doctrine **Autonomie de Capacité** : ce qu'on peut maîtriser à petite échelle conditionne ce qu'on peut faire à grande.

### Worse is better

Richard Gabriel, 1991. Provocation utile : un système simple, déployé tôt, avec des angles morts assumés, gagne contre un système élégant qui n'est jamais livré. Le critère n'est pas la perfection de l'objet, mais la **valeur effectivement délivrée** dans un délai utile. Cousin opérationnel de KISS, version *shipping* de *Small is beautiful*.

---

## 2. Anti-patterns que ces formules nomment

- **Sur-ingénierie** : tuyaux et abstractions construits pour un futur qui n'arrivera pas. Voir [`persistence_backends.md`](persistence_backends.md) : on documente le seam, on ne le code pas.
- **Over-analysis / analysis paralysis** : tourner autour du choix au lieu de produire un artefact réfutable. À chaque tour de table sans geste, le coût est l'information qu'on aurait obtenue *en agissant*.
- **Les pieds qui décollent du sol** : élégance auto-satisfaite, métaphores filées trop loin, modèles qui n'ont plus de prise sur le réel. *Pipeline.md* §8 le formule en clin d'œil — *« A pipeline document explaining its own pipeline may become an elegant donkey staring at its reflection. »*
- **Prématuration de la décision** : décider avant que la situation ait livré assez d'information ; *à chaque jour suffit sa peine* (Mark Twain).

---

## 3. Cohérence avec le reste du corpus

Cette note ne contredit pas la rigueur formelle qu'exige le reste du corpus (traçabilité, niveaux de preuve, frontmatter Level-2, audit, continuations) : elle en est le **complément**.

> **Rigueur sur la trace, simplicité sur le geste.**

La rigueur de la trace est ce qui *réduit l'angoisse de l'irrévocable* — donc ce qui *autorise* la simplicité du geste. Un acte tracé est un acte révocable ; un acte révocable n'a pas besoin d'être parfait avant d'être posé.

```text
trace rigoureuse  →  réversibilité possible  →  geste simple  →  expérimentation tôt
                                              ↘  artefact réfutable
                                              ↘  apprentissage rapide
                                              ↘  pieds au sol
```

---

## 4. Quelques règles opératoires

Pour le code, le corpus, et les démarches publiques :

1. **Livrer un artefact tournant avant d'avoir tout résolu.** *Worse is better* en pratique.
2. **Coder le besoin réel, marquer le besoin futur en doc.** Identifier les seams, ne pas les implémenter prématurément. Cf [`persistence_backends.md`](persistence_backends.md).
3. **Bornir le temps de réflexion.** Au-delà, produire un geste réfutable et apprendre par son retour.
4. **Préférer la petite échelle qui marche à la grande échelle qui ne marche pas.** Schumacher.
5. **Une formule simple sur le bureau vaut mieux qu'une théorie élégante dans un classeur.** Brevet 1873 contre traité non-publié.
6. **Tracer pour pouvoir défaire**, plutôt que sur-spécifier pour ne pas avoir à défaire.

---

## 5. Articulation avec la discipline du contenant

Le présent note relève d'une **éthique de l'action** : *ne pas trop préparer, livrer tôt, garder les pieds au sol*. Une note sœur, écrite indépendamment dans le même corpus — [`ideas_to_explore_as_issues.md`](ideas_to_explore_as_issues.md) — articule la doctrine complémentaire, **éthique du contenant** : *ne pas sur-tracer, choisir le plus petit conteneur suffisant, vérifier au checkpoint avant de changer d'étage*. Sa hiérarchie de référence :

```text
conversation → note locale → issue → commentaire d'issue
              → document source → commit → doctrine
```

Les deux gestes — *agir* et *tracer* — ont la même hygiène : ne pas faire le pas suivant tant que le présent suffit. *Worse is better* (ship petit, vite, traçable) et *Occam-on-containers* (n'élève pas le contenant tant que le contenant courant suffit) sont la même règle, vue depuis deux extrémités.

**Insight clé absorbé** de `ideas_to_explore_as_issues.md` §15 :

> *Un corpus peut être capturé non seulement par le secret ou l'autorité centrale, mais aussi par l'excès de structure, l'excès de traces, et la stabilisation prématurée.*

Cela inscrit Occam dans la doctrine anti-capture globale du corpus (cf [Democratic AI Safety](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/democratic_ai_safety.md), [pathologie du secret](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/pathologie_du_secret.md)) : la simplicité d'action et l'économie de contenant ne sont pas du confort méthodologique, ce sont des **conditions d'autonomie**. Un dispositif sur-instrumenté capture ses propres utilisateurs aussi sûrement qu'un dispositif opaque.

> *Rigueur sur la trace, simplicité sur le geste — et économie sur le contenant.*

---

## 6. Occam Procédural — décision du Principal, 18 décembre 2026

> **Avant d'optimiser une opération, examiner la nécessité de son existence. Préférer la suppression d'une dépendance artificielle à l'automatisation de ses conséquences. Différer jusqu'au besoin effectif ce qui peut l'être ; ne complexifier que pour une nécessité réelle ou un gain de capacité suffisamment démontré.**

La simplicité ne concerne pas seulement les entités, les moyens et les contenants, mais aussi les causalités qui engendrent le travail. Une procédure supplémentaire constitue une dette potentielle : son coût comprend sa conception, son intelligibilité, son exécution, sa vérification, son entretien et l'attention qu'elle réclame. Les LLM peuvent favoriser une complexification prématurée en proposant des abstractions, des contrôles ou des obligations avant que leur nécessité ne soit établie.

L'Occam Procédural prolonge le [principe d'Occam](fractacognition_principles.md#2-the-occam-principle) et l'heuristique du bûcheron : avant de choisir ou de perfectionner l'outil, réexaminer le besoin de l'acte. Si le besoin demeure, considérer sa temporalité, réutiliser les capacités disponibles et traiter directement le cas lorsque cela suffit. Construire une capacité générique lorsque son bénéfice net le justifie. La réactivité à la demande (Water) conserve les conditions de réactualisation sans imposer leur calcul prématuré.

Ce principe s'applique récursivement aux procédures, y compris à la gouvernance, à la métacognition et à l'Occam Procédural lui-même. Il ne prescrit ni checklist, ni preuve administrative systématique, ni nouveau contrôle. Il ne supprime pas une obligation réelle, un engagement ou une protection nécessaire à l'effectivité du but. Un Stabilisateur Procédural doit rester révisable pour ne pas devenir une Machine à Empêcher.

**Application :** [Lean Mode](../instructions/AGENTS.policy-execution.md#lean-mode--constrained-resource-allocation-principal-decision-2026-12-12) ; [Reality Test de la Calculette](calculette_of_the_mind.md#312-procedural-occam-and-demand-driven-judgment).

> Rigueur sur la trace, simplicité sur le geste, économie sur le contenant et discernement sur la nécessité d'agir.

## 7. La maxime de `style.h` — compression sémantique et Mode Lean

**Provenance — témoignage direct du Principal, 21 décembre 2026.** Lors de son activité chez Perform, à Aix, Jean Hugues faisait évoluer un document nommé `style.h`, dont il a perdu toutes les copies. Il en restitue cette maxime (orthographe normalisée) :

> Moins un système manipule d’informations, plus il les manipule énergétiquement.

Le Principal précise que cette formule est **descriptive, et non prescriptive**, et identifie la **compression sémantique** comme mécanisme explicatif. Il demande de la croiser avec le Mode Lean. La date de rédaction originelle n'est pas établie ; ce passage conserve le témoignage, non une copie du document disparu.

**Articulation proposée.** À ressources comparables, une représentation sémantiquement plus compacte permet de concentrer la puissance de traitement sur les informations pertinentes et de manipuler des ensembles de significations par des opérations moins nombreuses. Cette compression ne se confond ni avec la suppression de connaissances ni avec la simple réduction du nombre de caractères ou de tokens : elle repose notamment sur des abstractions et des références dont le sens peut être réactualisé au besoin. Elle peut aussi déplacer un coût vers la construction ou l'interprétation de la représentation ; son intérêt se juge au gain effectif de capacité.

Le [Mode Lean](../instructions/AGENTS.policy-execution.md#lean-mode--constrained-resource-allocation-principal-decision-2026-12-12) constitue une application possible de cette observation : distinguer la richesse de la mémoire conservée de la quantité d'informations simultanément mobilisées, réduire les traitements redondants et concentrer les moyens sur le travail utile. Occam Procédural agit sur la nécessité des opérations ; la compression sémantique agit sur la représentation de ce qu'elles manipulent. Ce rapprochement ne crée aucune nouvelle règle opérationnelle.

**Application au petit graphe ER — 31 décembre 2026 (#402).** Le Principal
rapproche explicitement la maxime de `style.h` de la projection Entité–Relation
du Travail Cognitif. Une représentation résidente et compacte, constituée
d'identités, de relations et de références sourcées, permet de parcourir et
réactualiser à la demande un Corpus bien plus vaste (Paquets, Conversations,
résultats, localisations) sans charger tous ses contenus. Le pouvoir de
mobilisation importe davantage que la quantité d'informations matérialisées
simultanément. C'est une application de la compression sémantique, non une
justification pour supprimer les connaissances sources. Voir le
[Reality Test du graphe](../docs/continuations_and_cognitive_packets_for_agents.md#navigator-conversation-graph--2026-12-31-402--341).

### 7.1 Sobriété sémantique — abstraire le général à partir du particulier

**Orientation du Principal, 21 décembre 2026.** Plus un système est capable d'abstraction, plus il devient possible d'exprimer de grands principes de façon concise, sans devoir entrer dans les détails. La recherche de **sobriété sémantique** consiste notamment à partir de cas particuliers pour en abstraire un cas général.

**Articulation proposée.** La compression est ici obtenue par l'abstraction : identifier les invariants communs à plusieurs situations, formuler un principe général et permettre au système qui le comprend de retrouver ses conséquences dans une situation particulière. La démarche combine induction (des cas au principe) et déduction située (du principe et des faits du nouveau cas vers ses conséquences). Les détails qui ne se déduisent pas du principe restent des connaissances situées, des conditions d'application ou des exceptions ; ils ne sont pas effacés de la mémoire. L'abstraction doit rester corrigible au contact de nouveaux cas et de contre-exemples.

La sobriété sémantique n'est donc pas la brièveté du texte pour elle-même : elle vise une forte densité de sens et de capacité générative, relativement aux capacités d'abstraction et d'interprétation du destinataire. Appliquée récursivement à notre Corpus, elle invite à rechercher les principes communs derrière les cas, instructions et procédures, plutôt qu'à accumuler des règles particulières qui en sont déjà des conséquences. Conserver les cas sources et les frontières du principe permet de vérifier et corriger la généralisation. Ce travail relève de la FractaCognition et soutient le Mode Lean sans modifier ses règles ni les mandats existants.

> Abstraire à partir des cas ; retrouver les conséquences du principe dans les cas nouveaux.

### 7.2 Réduction par absorption — abstraction de niveau supérieur

**Précision du Principal, 21 décembre 2026.** Il faut tendre vers une réduction des règles, sans ignorer celles qu'il est nécessaire d'ajouter : au contraire, les prendre pleinement en compte dans un cadre abstrait de niveau supérieur.

La réduction recherchée porte sur le nombre de règles explicitement formulées, non sur la couverture de leurs exigences. Une nouvelle règle nécessaire est un apport sémantique : on cherche à l'intégrer, avec les règles existantes, dans une abstraction plus générale qui permette d'en retrouver toutes les conséquences pertinentes. Cette démarche peut aussi étendre la couverture à des cas encore inconnus. La réduction est une tendance, non une contrainte de cardinalité imposée à chaque évolution.

**Articulation proposée :** conserver les cas et les exigences sources, examiner les invariants communs, puis confronter le principe candidat aux cas déjà couverts ainsi qu'au cas qui motive l'évolution. Si une exigence ne peut être retrouvée, elle reste explicite jusqu'à ce qu'une meilleure abstraction soit disponible. La sobriété sémantique n'autorise ni la suppression d'une obligation nécessaire, ni l'affaiblissement d'une contrainte, ni l'élargissement d'un mandat. Pour les instructions aux agents, tenir compte de la capacité effective du destinataire à retrouver les conséquences du principe.

> Réduire par absorption, non par suppression : moins de règles explicites, au moins autant de sens utile.

Ce travail de FractaCognition approfondit la règle de minimalité des instructions de la [constitution commune](../instructions/AGENTS.shared.md#instruction-minimality), sans ajouter de nouvelle obligation opérationnelle ni modifier les règles actuellement applicables.

### 7.3 Maturation cognitive — corollaire de `style.h`

**Corollaire proposé par l'agent et reconnu comme logique par le Principal, 21 décembre 2026 :**

> Un système mûrit cognitivement lorsque l'accroissement de ses connaissances s'accompagne d'une diminution de la complexité nécessaire à leur mobilisation.

La différenciation enrichit les connaissances et révèle de nouveaux cas ; l'intégration abstrait les invariants et accroît le pouvoir génératif des principes. Leur alternance permet au système de croître en connaissance sans croître proportionnellement en complexité de mobilisation. Cette proposition descriptive constitue un critère qualitatif de réussite de la FractaCognition, et non une exigence de réduction permanente ni une mesure exhaustive de la maturité. L'histoire Git du Corpus peut fournir des cas observables de cette maturation, à apprécier par la couverture des exigences et les capacités effectivement préservées ou acquises, plutôt que par le seul nombre de mots ou de règles.

**Boot cognitif — orientation du Principal, 22 décembre 2026.** Le Boot informatique part d'un substrat élémentaire pour construire des niveaux d'abstraction successifs. Le Boot cognitif suit, du point de vue des instructions explicites, le mouvement inverse : au début, il faut expliquer les conduites en détail, comme à un enfant ; à mesure que le destinataire acquiert une capacité d'abstraction et de raisonnement suffisante, de grands principes peuvent suffire à déduire ce qu'il convient de faire. Cette progression ne diminue pas nécessairement les connaissances conservées : elle réduit la complexité des prescriptions nécessaires à leur mobilisation.

L'abstraction acquise lors de l'apprentissage (des cas vers les principes) permet ensuite une reconstruction située (des principes et des faits vers l'action). La capacité effective de retrouver les conséquences pertinentes est le critère de cette maturation ; les obligations non déductibles, les faits contingents et les frontières de jugement restent explicites. Le rapprochement avec le Boot informatique éclaire la FractaCognition et la sobriété sémantique : construire des niveaux d'abstraction pour ne plus devoir expliciter ou matérialiser en permanence leurs conséquences. Il n'ajoute aucune règle ni autorité opérationnelle.

**Correspondance Janus — orientation du Principal, 22 décembre 2026.** Le double cheminement du simple vers le complexe et du particulier vers le général est structurellement isomorphe à la double orientation du Principe Janus : vers le passé, les réalisations et leurs traces permettent de reconstruire les invariants et d'en abstraire des principes ; vers l'avenir, ces principes et les capacités élémentaires permettent de construire des réalisations nouvelles. Le présent articule ces deux mouvements. Les réalisations nouvelles, confrontées au Réel, deviennent à leur tour des cas susceptibles d'enrichir ou de corriger les principes. Cette correspondance est une analogie structurelle, non une identité formelle ni une confusion des régimes de preuve : voir le [profil Janus des Livres Vivants](living_book_factory.md#8-the-janus-profile) et la [note fondatrice du Musée Janus](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/musee-mariani/musee_janus_note_fondatrice.md). Le [pattern COP Janus](janus_cognitive_gatekeeper.md) propose une instrumentation expérimentale du retour des preuves futures vers les assertions prospectives.

**Application :** [mandat de sobriété sémantique](../instructions/AGENTS.policy-epistemics.md#metacognitive-initiative--reason-about-the-reasoning), adopté le même jour.

### 7.4 Intention partagée — Optimistic Locking cognitif

**Orientation du Principal, 26 décembre 2026.** À mesure que les capacités des modèles augmentent, il devient possible de privilégier l'expression de l'intention plutôt que la prescription détaillée des moyens. La méthode proposée est volontairement simple : **formuler l'intention, corriger les incompréhensions**. Le Principal délègue le Judgment et le choix des moyens dans le mandat effectif ; il peut observer, intervenir et corriger. Il applique explicitement cette méthode à la propagation de cette orientation dans le Corpus.

> Prescrire l'intention, non le raisonnement. Corriger l'incompréhension, non la liberté de choisir les moyens.

La compréhension partagée se construit par la coopération : exprimer la finalité et les contraintes réellement pertinentes, laisser l'agent mobiliser ses connaissances et ses capacités, confronter le résultat à l'intention et au Réel, puis capitaliser les corrections durables au niveau d'abstraction utile. Il ne s'agit pas d'une procédure à dérouler mécaniquement à chaque interaction. Une correction locale n'exige pas nécessairement une nouvelle règle ; distinguer incompréhension de l'intention, erreur d'exécution ou de connaissance, et changement de l'intention elle-même. Ne pas généraliser une préférence située au-delà de son domaine sans fondement.

L'Optimistic Locking porte ici sur la compréhension et le Judgment, pas sur l'élargissement de l'autorité. Une intention concise peut être riche de sens grâce au contexte partagé et au Corpus ; les finalités, contraintes, exigences non déductibles et frontières du mandat restent préservées. L'agent demande une clarification lorsque l'ambiguïté change matériellement le résultat ou l'autorité, non simplement parce que le Principal n'a pas prescrit un moyen. L'explicitation d'une procédure reste utile lorsque sa valeur est démontrée : capacité insuffisante, reproductibilité, interdépendances, contrôle nécessaire, ou erreur effectivement constatée.

**Hypothèse de maturation à éprouver.** À intention, contexte, contraintes et qualité de résultat comparables, l'accroissement de la capacité cognitive devrait permettre de réduire la complexité des prescriptions nécessaires à l'action. Lors d'un changement de modèle ou d'une refactorisation de Skill, comparer une formulation centrée sur la finalité à la procédure détaillée existante sur les mêmes cas et critères : qualité, couverture des invariants, corrections nécessaires, attention humaine, coût et latence. Conserver les prescriptions dont l'absence entraîne une régression significative. L'hypothèse n'est pas une loi empirique déjà qualifiée ni une obligation de raccourcir tout prompt.

**Cas source :** le [Bullshit Test de premier niveau](grille_quatre_discours.md#bullshit-test-de-premier-niveau--optimistic-locking-appliqué-au-judgment), rapporté par le Principal, délègue le choix des critères de Judgment ; la G4D explicite l'analyse quand utile et Redactor/Reviewer organise sa confrontation et sa correction. Ces moyens sont complémentaires. Voir aussi la [Calculette de l'esprit](calculette_of_the_mind.md#31-offload-the-deterministic-first), la [délégation optimiste du Judgment](../instructions/AGENTS.policy-execution.md#principal-attention-presumed-authority-and-continuation-cogentia-285) et la [projection opérationnelle du mandat de sobriété sémantique](../instructions/AGENTS.policy-epistemics.md#metacognitive-initiative--reason-about-the-reasoning).

---

## Continuation

```yaml
continuation:
  status: "working-note posée comme rappel méthodologique"
  etat_consolide_2026_06_09:
    - "La note reste active comme garde-fou contre la sur-ingénierie du corpus et du CLI."
    - "Elle est désormais cohérente avec la consolidation v2 : garder les continuations génériques et ne réintroduire des surfaces spécialisées que lorsqu'elles deviennent réellement portantes."
    - "Aucune nouvelle structure n'est nécessaire pour cette note ; elle doit surtout être relue quand une abstraction, un conteneur ou un workflow supplémentaire semble séduisant mais non exigé."
  references_internes:
    - "cogentia/research/ideas_to_explore_as_issues.md (note sœur — éthique du contenant ; §15 anti-capture par excès de structure)"
    - "cogentia/research/persistence_backends.md (différer ce qui n'est pas exigé maintenant)"
    - "cogentia/research/pipeline.md §8 Objection 3 (anti-self-admiration)"
    - "cogentia/research/derived_products.md §6.7 (mécanique vs jugement)"
    - "barons-Mariani/research/methode_terrains_feconds.md (dépolariser avant d'agir)"
    - "barons-Mariani/research/democratic_ai_safety.md (anti-capture comme finalité)"
    - "barons-Mariani/research/pathologie_du_secret.md (anti-capture par opacité — symétrique de l'anti-capture par excès)"
  done_v0_2:
    - "§5 ajouté : articulation avec ideas_to_explore_as_issues (éthique action ↔ éthique contenant)."
    - "Insight §15 absorbé : Occam comme condition d'autonomie anti-capture, pas confort méthodologique."
    - "Formule étendue : 'Rigueur sur la trace, simplicité sur le geste — et économie sur le contenant.'"
  triggers_a_relire:
    - "ajout d'une couche d'abstraction non immédiatement nécessaire"
    - "blocage sur un choix de design sans artefact tournant"
    - "réunion qui dépasse l'enveloppe-réflexion sans produire de geste"
    - "création d'un commit, doc, ou label quand l'étage du dessous (issue, comment, conversation) suffisait encore"
  formules_courtes:
    - "Rigueur sur la trace, simplicité sur le geste — et économie sur le contenant."
    - "Worse is better — qui ship gagne."
    - "Les pieds au sol."
    - "Occam-on-containers : n'élève pas le contenant tant que l'actuel suffit."
```
<!-- BEGIN_AUTO: backlinks -->
### Backlinks

*These documents link to this file:*
- [Autonomous execution and capabilities](../instructions/AGENTS.policy-execution.md)
- [Calculette of the Mind — A Fractal Instrument for Cognitive Economy](calculette_of_the_mind.md)
- [Cogentia Context Gateway](../docs/cogentia-context-gateway.md)
- [Conceptual Gravity — Governed Conceptual Routing for a Self-Orienting Reactive Corpus](conceptual_gravity.md)
- [Evidence, research and communication](../instructions/AGENTS.policy-epistemics.md)
- [FractaCognition — Prudence, Humility, Occam, Hanlon, Talleyrand, Bounded Assertion, Friends Before Competitors, and Locality](fractacognition_principles.md)
- [Packet/Continuation Machine — distributed branching computation model](packet_continuation_machine.md)
- [Research Index — Cogentia](index.md)
- [SOLENT — recherche du document historique style.h (Perform / Sage)](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/interaction_packets/readable/2026/2026-12-21-solent-style-h.md)
<!-- END_AUTO: backlinks -->

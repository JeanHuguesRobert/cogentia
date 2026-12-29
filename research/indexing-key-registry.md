---
title: "Registre vivant des clés d’indexation"
date: 2026-12-29
language: fr
visibility: public
document_role: source
document_kind: design
status: working-paper
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
---

# Registre vivant des clés d’indexation

Décision du Principal le 29 décembre 2026 : distinguer ce que l’on
cherche et les localisations trouvées ; mutualiser les clés globales
et spécialiser les clés locales ; faire vivre le registre à partir
de candidats découverts par plusieurs méthodes déterministes.
La convention d’écriture du Principal (Majuscules de Plusieurs Mots,
sigles, CamelCase) est un signal utile, non une définition automatique.

## Relations avec les concepts.md

Les `research/concepts.md` sont des registres sémantiques distribués :
définitions, types, statut, relations parent/enfant et références.
Ils demeurent sources souveraines de ces déclarations.

L’index des clés globales en dérive les intitulés, variantes explicitement
déclarées et acronymes parenthétiques. La normalisation lexicale peut
rapprocher des intitulés identiques mais conserve toutes leurs
déclarations et provenances : elle ne conclut pas à l’identité de leurs
définitions. Les alias larges de recherche du résolveur existant
ne sont pas tous des synonymes. CPS / Cognitive Packet Switching est
une association explicitement déclarée par le Principal et déjà
présente dans le résolveur.

Une clé d’indexation peut désigner un concept, un nom propre, une
expression technique, un événement ou une autre entrée utile à un
lecteur. Il n’est donc pas nécessaire de fabriquer une définition
conceptuelle pour chaque clé. Inversement, une déclaration dans un
concepts.md peut ne produire aucune occurrence dans un Livre donné.
Les `indexing-keys.yml` complètent les concepts.md, ne les remplacent pas.

## Trois niveaux, une seule mémoire des décisions

- `research/indexing-keys.yml` dans Cogentia : clés communes supplémentaires
  et rejets motivés communs. Les entrées communes restantes sont Intelligence
  artificielle et Jumeau numérique. CPS est désormais dérivé de la déclaration
  Cognitive Packet Switching dans concepts.md, champ Names.
- `projects/<livre>/indexing-keys.yml` dans le dépôt souverain du Livre :
  ajouts, exclusions de clés héritées et rejets motivés de candidats.
  Les clés globales sont héritées par référence ; pas de copie des définitions.
- Les projections calculées `index-global.json`, `index-local.json`,
  `index-locations.json` et `index-proposals.json` séparent les clés,
  leur sélection effective, les occurrences et les découvertes. Les
  propositions conservent leurs signaux et associations explicites
  repérées dans le texte ; les localisations pointent vers des sources
  publiées épinglées. L'index Markdown est une présentation pour lecteurs.

Le pilote utilise trois registres concepts.md admis, pas encore tous
les dépôts du Corpus. Les clés locales initiales sont volontairement
peu nombreuses. Les regroupements et désambiguïsations sémantiques
plus riches restent à qualifier.

## Faire vivre le registre

1. Recalculer les découvertes à partir des sélections éditoriales et
   registres publiés. Les méthodes actuelles reconnaissent les labels
   déclarés, expressions en gras répétées, expressions récurrentes,
   suites de mots à majuscules, sigles et CamelCase ; les parenthèses
   acronymiques explicites sont conservées comme propositions sourcées.
2. Composer avec `living-book index-inbox` une file de candidats
   à partir des produits compatibles, triée par nombre de Livres
   concernés. Les égalités de chaînes sont des pistes de revue.
3. Examiner un lot borné : admettre une clé globale, admettre une clé
   locale, déclarer une variante dans la source appropriée, enrichir
   un concepts.md si une véritable déclaration conceptuelle est utile,
   ou mémoriser un rejet motivé. Reporter les autres sans les promouvoir.
4. Recalculer. Une décision persistante n'est pas perdue lors d'une
   nouvelle génération. Les clés et les occurrences restent séparées.

La file est une projection, pas une deuxième autorité. La première
file observée est conservée comme preuve dans
[index-key-inbox-2026-12-29.json](evaluations/index-key-inbox-2026-12-29.json).
La régénération périodique est désormais raccordée au Sleep Cycle.
La file demeure une projection des découvertes actuelles ; la mémoire
des décisions reste dans les sources, et les Judgments dans COP.


## Mise à jour en une opération

Le périmètre pilote est déclaré dans [indexing-scope.yml](indexing-scope.yml).
Modifier les sources souveraines (Names dans concepts.md, clés globales ou
locales dans indexing-keys.yml), puis publier leurs commits ; la régénération
relit ces sources, les sélections et les manuscrits, sans les réécrire.

Sur Fracta2, depuis cogentia :

```sh
mkdir -p "$HOME/.local/state/cogentia/book-indexes"
node scripts/living-book.js index-refresh --out "$HOME/.local/state/cogentia/book-indexes"
node scripts/living-book.js index-refresh --out "$HOME/.local/state/cogentia/book-indexes" --check
```

La commande index-refresh reconstruit les produits de tous les Livres
déclarés et leur inbox commun. Une génération est identifiée par les
empreintes de son manifeste et de ses fichiers. Le pointeur current.json
désigne une génération vérifiée ; une génération identique est réutilisée.
L'option --check recalcule sans écrire et retourne un échec si le cache
est périmé ou corrompu. Le cache est extérieur aux dépôts, y compris
aux checkouts désignés par les liens symboliques du workspace.
Aucun produit de travail ne devient une nouvelle source d'indexation.

Pour ajouter un Livre ou un registre au pilote, modifier le périmètre
explicite dans indexing-scope.yml. Les sources documentaires doivent être
publiques et correspondre à leurs versions Git publiées.
### Entretien automatique par le Sleep Cycle

La phase `book_index_refresh` du Sleep Cycle ordinaire intervient après
le rafraîchissement des références Git publiées et avant les autres
revues. Le minuteur existant suffit ; aucune tâche planifiée supplémentaire.
La phase lit les objets Git épinglés des seuls dépôts publics admis,
matérialise temporairement les dépendances explicites de la sélection
et réutilise le même générateur que la commande manuelle. Le checkout
peut être en retard ou modifié sans que ces modifications deviennent
des sources de l'index. Les références et les empreintes des fichiers
restent précises ; une évolution des références pendant le traitement
empêche le remplacement du pointeur courant.

Le traitement utilise au plus 20 secondes de la fenêtre disponible,
avec qualification de capacité aux frontières de lecture et de publication.
Si une dépendance n'a pas été rafraîchie, si une source n'est pas
admissible, ou si le budget est épuisé, la dernière génération valide
reste accessible. La régénération elle-même ne consomme aucune inférence et ne promeut aucun candidat.
Les reçus du cycle (journal systemd et preuve COP à son terme) portent
la phase, le statut, la durée, la génération, les nombres de Livres,
documents, clés et candidats, et les révisions publiques épinglées.
Les modes spécialisés (embeddings, interactions, revue de continuations)
ne déclenchent pas cette maintenance.

Pour recalculer immédiatement depuis les références publiées déjà
disponibles, sans lancer les autres missions du Sleep Cycle :

```sh
node scripts/run-corpus-sleep-cycle.js --book-index-refresh-only --json
node scripts/run-corpus-sleep-cycle.js --book-index-refresh-only --book-index-check --json
```

Le second mode est une vérification sans écriture ; son reçu indique
`current` ou `stale`. Un écart entre le checkout et les objets publiés
ne nécessite aucun pull automatique.

Le résolveur documentaire guide-resolve utilise désormais les Names
déclarés dans les registres admis pour une demande exacte. Il conserve
la définition et le document de référence effectivement présent dans
l'inventaire, ou signale les homonymes. Les anciens
SEED_CONCEPT_ALIASES restent des indications de routage pour les
questions libres et les consommateurs historiques. Leur présence ne
déclare pas une synonymie : DGF n'est pas un autre nom de l'Autonomie
de Capacité. Ne migrer vers Names que les noms réellement attestés.
La résolution conceptuelle n'exige plus de modifier du JavaScript
pour ajouter un nouveau nom déclaré.

## Maturation régulière : premier lot et Judgment supervisé

Premier lot de décisions éditoriales du 29 décembre 2026, pris par
l'assistant à partir de la file réelle et des documents de référence :

- Livre Vivant / Living Book et leurs pluriels : déclaration dans
  Barons-Mariani/research/concepts.md, source souveraine livre_vivant.md.
- Agent Mandaté / Mandated Agent et leurs pluriels : déclaration dans
  le même registre, source souverainete_delegation_agents_mandates.md §10.
- IA et AI : formes acronymiques de la clé commune Intelligence
  artificielle. Le générateur accepte désormais les acronymes de deux
  lettres, sans rechercher leur forme minuscule comme mot ordinaire.
- KYS et Know Your Self : noms explicites de la déclaration existante
  dans Cogentia. Le Principal a tranché le 29 décembre 2026 : KYS signifie
  exclusivement Know Your Self. Les autres développements rencontrés
  dans le Corpus sont erronés et doivent être corrigés.
- A Conceptual Framework : rejet local dans Capable, motif conservé
  dans son indexing-keys.yml.

Le Sleep Cycle ordinaire, après une génération d'index vérifiée,
exécute au maximum un lot de trois candidats par jour UTC, en
privilégiant la présence dans plusieurs Livres puis les conventions
typographiques. Le modèle reçoit des extraits bornés relus dans
les révisions Git publiques citées. Le Judgment utilise le membre
supervisé existant agent:jhn.subagent:worker, son routage habituel et
le mandat/budget COP effectif. Aucun nouveau fournisseur, budget,
mandat, calendrier ou stockage des décisions. Le lot tient dans
une invocation, à l'intérieur de 60 secondes du budget résiduel ;
le fournisseur peut être indisponible. La mission quotidienne et
les empreintes des candidats permettent de ne pas réexaminer les
mêmes preuves déjà examinées.

Le retour structuré distingue clé globale, clé locale, nom attesté,
concept à sourcer, rejet et report. Il reste consultatif : le texte
du modèle n'est pas une modification de source. L'assimilation
consiste à vérifier les propositions avec leurs sources puis
enrichir les concepts.md ou indexing-keys.yml, comme pour le premier
lot. Le journal COP conserve les propositions et leurs preuves ;
seuls les registres éditoriaux portent les décisions effectives.

Consultation des derniers Judgments, sans inférence :

```sh
node scripts/run-corpus-sleep-cycle.js --index-key-judgment-only --index-key-judgment-report --json
```

Déclenchement à la demande du même lot journalier, sur génération
courante vérifiée et dans l'environnement du service mandaté :
`--index-key-judgment-only --json`. Aucune invocation dans les modes
spécialisés d'embedding, d'interaction ou de vérification d'index.

### Judgment opportuniste du Principal — décision du 29 décembre 2026

Ne pas faire de l'automatisation intégrale de l'assimilation un préalable
à la maturation du registre. La fréquence des interactions du Principal
avec ses agents constitue une ressource cognitive disponible. Le Compute
reste automatique ; les décisions éditoriales ordinaires et suffisamment
étayées peuvent être assimilées par John sous son mandat existant.
Lorsque le Judgment du Principal est utile, John lui soumet à l'occasion
d'une interaction ordinaire une question précise, avec les sources,
les interprétations concurrentes et l'effet concret de la décision.
Le Principal peut transmettre cette question à son assistant
conversationnel pour approfondissement et lui retourner le résultat.
L'agent conserve les décisions dans les sources souveraines et vérifie
la régénération, sans imposer de ratification par acte.

Utiliser les travaux, points de reprise CPS et briefings existants comme
occasions de présenter un petit lot pertinent ; ne pas créer un canal
obligatoire, une nouvelle file de décisions, une cadence d'interruption
ou une demande systématique de confirmation. Un report n'empêche pas
les autres travaux. Distinguer une proposition du modèle non encore
assimilée, un véritable arbitrage humain et une décision déjà acquise.
Consulter le journal COP existant et la génération courante avant de
solliciter à nouveau un Judgment.

### Premier retour supervisé et assimilation

Qualification du 29 décembre : le premier appel journalier a échoué
HTTP 401 (absence de configuration du routeur dans le service Sleep).
Trace COP 0e4bacd2-9522-434c-8726-97a8962490a6, comptabilisation
conservatrice d'un Step. Le correctif ed93aade réutilise la configuration
Magistral locale existante et vérifie l'authentification sans inférence
avant tout nouvel appel. Aucun secret copié dans le Corpus, aucun
changement de mandat ou de quota.

Un essai explicite unique, distinct du lot journalier, a réussi avec
le même dossier de preuves. Packet
`packet:cogentia:issue:389:index-key-review`, mission
`index-review:qualification:2026-12-29`, Act
153195c0-e7c5-4947-92c3-c28065268014, Trace
267bca03-05a0-4878-99fd-fb5097a9023b. Audit du topic réussi.
Décisions éditoriales d'assimilation de l'assistant :

- Capacité : report conforme au Judgment, emplois hétérogènes ; ne
  pas l'assimiler à Autonomie de Capacité. Pas de rejet durable.
- JSON : clé commune, occurrences pertinentes vérifiées dans les
  deux Livres (format des registres, effectivité de la portabilité).
- FractaVolta : correction de la proposition de rattachement à une
  clé supposée existante. L'inventaire vérifié n'en contenait pas.
  Création d'une clé commune de nom propre, pas d'une définition.

L'essai a consommé un Step supplémentaire dans le budget existant.
Le lot journalier n'est pas réémis après échec ; son reçu reste
consultable. Les décisions d'assimilation sont publiées dans
indexing-keys.yml, pas dans le journal seul. L'assimilation des futurs
retours n'est pas encore automatisée.

## Réalisation

Commits Cogentia 34fa456e, c31276f5, 7ea1494c ;
FractaVolta 64ad727 ; Barons-Mariani 6d3dbb14 et 274f2d62.
72 clés globales (69 labels issus de 75 déclarations et 3 ajouts),
9 clés locales, 263 candidats distincts lexicalement, dont 19
dans plusieurs Livres. Rejet local de « son propre » dans PrivAI,
avec motif ; sa non-réapparition a été vérifiée. Le premier choix
éditorial a été effectué par l'agent dans le cadre du pilote.

14 tests réussis, sorties globales identiques pour les trois Livres,
file identique après permutation de l'ordre des Livres. Zéro appel
d'inférence pour ces traitements. Les index ne sont pas encore
publiés dans les manifestations des Livres ni utilisés par la
recherche située. Aucun concepts.md n'a été modifié.

Les prochaines tranches doivent éprouver le rapprochement des
variantes et des clés par Judgment, les décisions révisables, la
propagation du registre aux autres Livres et les renvois dans les
manifestations HTML, PDF et EPUB. Réutiliser les mécanismes de
produits dérivés et le Sleep Cycle existants.

---
title: "Premier index analytique déterministe des Livres Vivants"
date: 2026-12-29
language: fr
visibility: public
document_role: derived
document_kind: evaluation
status: working-paper
lifecycle_state: working
update_policy: UP-GENERATED-REBUILD
seo_index: false
---

# Premier index analytique déterministe

Expérience demandée par le Principal : exploiter le texte des Livres
pour construire des vues documentaires situées (#389) et un index
analytique partagé (#274). Réutilisation des sélections de travail
effectives, y compris les faces Magazine, Cas du Réel et Annexes
explicitement sélectionnées. Sources et registres publics, bytes
identiques aux versions Git publiées, locateurs épinglés par fichier.
Pas d'inférence, pas de modification des éditions.

| Livre | Documents | Concepts enregistrés | Candidats lexicaux | Titres | Lignes indexées |
|---|---:|---:|---:|---:|---:|
| fractavolta | 1 | 1 | 14 | 6 | 45 |
| privai | 22 | 9 | 29 | 121 | 742 |
| capable | 56 | 12 | 52 | 421 | 1988 |

Les totaux additionnent les entrées par Livre, pas les identités
conceptuelles distinctes. Les lignes sont des correspondances
entrée–ligne, non des occurrences mot à mot ni des pages.

Le générateur sépare registre et candidats lexicaux : variantes
explicites, acronymes, groupes de mots récurrents et expressions
soulignées par le gras, avec liste bornée. Les titres sont aussi des
repères structurels. Les candidats ne constituent pas une ontologie.
L'égalité lexicale entre plusieurs registres ou Livres ne prouve
pas l'identité sémantique. Les alias de recherche larges de
SEED_CONCEPT_ALIASES ne sont pas assimilés automatiquement à des synonymes.

La première passe reconnaissait seulement Cogentia dans FractaVolta.
Les candidats apportent Courant continu, Énergie, Seconde Vie.
Les paquets d'énergie apparaissent comme titre ; stockage manque
encore parmi les entrées. Des mots généraux (organisation, présentation)
demeurent ; Capable peut désigner le concept ou un adjectif ordinaire.
Il faut permettre les décisions éditoriales d'inclusion, d'exclusion,
de regroupement et de désambiguïsation, conservées séparément des résultats.
Aucune qualité d'indexation sémantique exhaustive n'est revendiquée.

## Reproduction

Depuis cogentia, avec les dépôts canoniques voisins :

```sh
node scripts/living-book.js index ../FractaVolta/projects/fractavolta --out /tmp/fv-index --registries research/concepts.md,../barons-Mariani/research/concepts.md,../FractaVolta/research/concepts.md
node scripts/living-book.js index ../barons-Mariani/projects/privai --out /tmp/privai-index --registries research/concepts.md,../barons-Mariani/research/concepts.md
node scripts/living-book.js index ../barons-Mariani/projects/capable --out /tmp/capable-index --registries research/concepts.md,../barons-Mariani/research/concepts.md
```

Dossiers de sortie nouveaux uniquement. La sortie JSON contient
toutes les correspondances et les empreintes des entrées. Markdown
regroupe par document et contient un premier renvoi par document.
FractaVolta a été généré deux fois : comparaisons binaires identiques
pour les deux fichiers. Dix tests passent (2 index et 8 sélection/
projection existants). Les deux sorties de test Git « not a git
repository » proviennent des fixtures de projection et n'ont pas
fait échouer la suite. Les trois exécutions CLI sont réelles.

## Exemple complet : FractaVolta

# Index analytique — fractavolta

Projection de travail ; références aux premières lignes par document, pas aux pages. Le JSON conserve toutes les lignes. Les termes candidats ne sont pas des concepts validés.

## Concepts enregistrés

- **Cogentia** (1 lignes, 1 documents) — [Du soleil au calcul](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L52) — Livre

## Termes candidats

- **architecture** (2 lignes, 1 documents) — [Du soleil au calcul](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L52) — Livre
- **capacité** (4 lignes, 1 documents) — [De l’énergie à la capacité](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L30) — Livre
- **capacité locale** (2 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre
- **courant continu** (2 lignes, 1 documents) — [Les paquets d’énergie](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L46) — Livre
- **électricité** (4 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre
- **énergétiques** (2 lignes, 1 documents) — [Du soleil au calcul](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L50) — Livre
- **énergie** (7 lignes, 1 documents) — [De l’énergie à la capacité](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L30) — Livre
- **FractaVolta** (5 lignes, 1 documents) — [De l’énergie à la capacité](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L32) — Livre
- **organisation** (3 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre
- **présentation** (2 lignes, 1 documents) — [De l’énergie à la capacité](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L32) — Livre
- **production** (3 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre
- **réseau** (3 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre
- **Seconde Vie** (2 lignes, 1 documents) — [Commencer par ce qui existe](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L56) — Livre
- **usages** (3 lignes, 1 documents) — [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L36) — Livre

## Repères structurels

- [De l’énergie à la capacité](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L30)
- [Une autre manière de regarder le solaire](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L34)
- [Les paquets d’énergie](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L42)
- [Du soleil au calcul](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L48)
- [Commencer par ce qui existe](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L54)
- [Pour approfondir](https://github.com/JeanHuguesRobert/FractaVolta/blob/534a4ff8366cec0bfaa551a276c21eb8de08c81c/projects/fractavolta/manuscript/01-de-lenergie-a-la-capacite.md#L60)

## Échantillon transversal (observé)

- PrivAI : Autonomie de capacité (9 lignes), jumeau numérique souverain
  (7), liberté cognitive (9), personne morale (26).
- Capable : Autonomie de capacité (36 lignes), Campagne du Réel (14),
  Capable Test (26), effectivité (109), Machine à Rendre Capable (9).
- Le rapprochement inverse lexical « Autonomie de capacité » conduit
  donc à deux Livres et 45 correspondances. La concordance ne suffit
  pas à affirmer une même définition.

## Suite

Un produit d'indexation propre à chaque édition devra utiliser les
ancres de lecture effectivement rendues et les pages de la pagination
finale ; aucune page n'est inventée dans ce prototype. Préserver le
projet de graphe inverse entre Livres et concepts, à partir de
provenances vérifiables. Puis tester les décisions éditoriales
explicites, les alias réellement synonymes, les formes fléchies,
les termes à faible fréquence mais essentiels et les citations
inter-documents. Employer la sélection du Livre comme attracteur
documentaire sans changer les règles d'admission du Corpus.

Aucun index intégré aux sites publics, PDF ou EPUB ni au moteur de
recherche dans cet incrément. Les sorties de travail sont produites
dans un répertoire temporaire, non ajoutées aux sources à réindexer.

---
title: Notre Corpus vivant — guide de découverte
description: Une première visite du Corpus pour lecteurs humains et agents artificiels, avec sources et chemins de coopération.
language: fr
document_role: trail
document_kind: guide
visibility: public
lifecycle_state: working
date: 2026-12-21
last_modified_at: 2026-12-21
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/corpus-portal-quickstart.md
---

# Notre Corpus vivant — guide de découverte

Le [Living Corpus](https://corpus.fractavolta.com/) est une bibliothèque ouverte de connaissances, de recherches, de méthodes et d'expérimentations. Il vise la découverte, la transmission et la coopération. On peut le consulter sans compte GitHub, sans cloner de dépôt et sans agent conversationnel.

## Première visite

1. [Comprendre la démarche](https://corpus.fractavolta.com/JeanHuguesRobert/research/corpus-map.md) : finalités, carte du Corpus et chemins de lecture.
2. [Explorer les concepts et leurs alias](https://corpus.fractavolta.com/concepts), ou [rechercher un mot-clé](https://corpus.fractavolta.com/search).
3. [Découvrir les Livres Vivants](https://corpus.fractavolta.com/livres-vivants) : publications, projets, sources et guides.
4. Découvrir aussi les [Carnets du baron Mariani](https://corpus.fractavolta.com/carnets) et leur [guide thématique](https://github.com/JeanHuguesRobert/ubikia/blob/main/research/trails/carnets.md) : les articles datés et leurs prolongements dans le Corpus.
5. Dans un document, suivre les liens vers les sources ; distinguer la date, le statut de travail et la révision Git. La provenance reste accessible, même lorsque la lecture utilise un lien local.
6. [Contribuer](https://corpus.fractavolta.com/contribuer) : proposer une correction, une objection, une source ou une coopération motivée.

## Pour un agent artificiel

Commencer par [llms.txt](https://corpus.fractavolta.com/llms.txt), puis suivre les liens locaux utiles à la question. [llms-full.txt](https://corpus.fractavolta.com/llms-full.txt) fournit une projection textuelle globale, et non la totalité de chaque dépôt. [Inventaire JSON](https://corpus.fractavolta.com/?format=json) et [concepts structurés](https://corpus.fractavolta.com/concepts?format=json) permettent une exploration déterministe.

Pour les Carnets, le [graphe JSON](https://corpus.fractavolta.com/carnets?format=json) donne les relations observées et un lien de récupération individuelle par identifiant. Le snapshot est le texte public conservé avec sa preuve, non une nouvelle consultation en temps réel de Substack.

Sur un document, format=markdown fournit une représentation textuelle avec références adaptées ; format=raw restitue les octets Git originaux ; format=json fournit les métadonnées et la provenance, non nécessairement le texte. Les références GitHub non résolues restent externes. Ne pas confondre une projection de navigation avec la source d'une affirmation, ni un document en cours d'élaboration avec une conclusion stabilisée. Citer la source et sa révision lorsque cela est possible.

Le [contrat technique](corpus-portal.md) précise les limites de consultation. Le [Knowledge Mesh](knowledge_mesh.md) expose le principe de navigation commune aux deux lectorats.

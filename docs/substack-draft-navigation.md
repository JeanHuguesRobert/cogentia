---
title: "Assistant de Navigation — rendu Markdown d'un brouillon Substack"
author: unknown
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: '2026-12-19'
last_modified_at: '2026-12-19'
status: working-paper
language: fr
license: CC BY-SA 4.0
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/substack-draft-navigation.md"
document_role: operational
document_kind: runbook
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
provenance:
  origin_type: conversation
  origin_repository: unknown
  origin_ref: unknown
  origin_date: '2026-12-19'
  derived_from:
    - https://github.com/JeanHuguesRobert/ubikia/issues/45
    - https://github.com/JeanHuguesRobert/ubikia/blob/main/docs/substack_draft_runbook.md
review:
  status: unreviewed
  reviewed_by: []
---

# Assistant de Navigation — rendu Markdown d'un brouillon Substack

Ubikia structure l'apparition ; Cogentia réalise et vérifie l'effet sur la surface d'interaction. Le Renderer produit un paquet `ubikia.substack-draft/v1` depuis une révision Git identifiée. L'Assistant emploie la passerelle existante, un bail d'onglet, l'URL exacte du brouillon, l'identité UID/epoch de l'éditeur et la commande native Tiptap `setContent`. Aucun nouveau service, registre, mandat ou capacité MCP.

## Inspection par défaut

Après avoir préparé le paquet suivant le [runbook Ubikia](https://github.com/JeanHuguesRobert/ubikia/blob/main/docs/substack_draft_runbook.md), cibler l'onglet exact déjà ouvert :

```sh
node scripts/ops/substack-draft-navigation.mjs \
  --artifact /tmp/substack-draft.json --browser fracta2-hosted \
  --tab ID_OBSERVE --url URL_EXACTE_DU_BROUILLON
```

Le contrôle exige le titre et le sous-titre attendus ; il rend les différences de structure détectables et retourne l'empreinte `current_sha256` du snapshot (document ProseMirror, identité du document et de l'éditeur). Il ne divulgue pas le snapshot complet dans le reçu.

Pour un remplacement explicitement mandaté, ajouter `--apply --expected-current-sha256 EMPREINTE_OBSERVEE`. Le programme vérifie à nouveau le snapshot sous bail, refuse une cible modifiée et ne réécrit pas un document déjà conforme. Le HTML est traité comme donnée : template détaché et liste fermée de balises/attributs, liens HTTP(S). Après l'appel natif, une nouvelle lecture compare l'ordre des blocs, le texte, les marques et les liens ; pas de réessai automatique après effet incertain. Le libellé Saved est une observation d'interface, pas une preuve indépendante de persistance distante. Le geste de publication reste séparé. Ce CLI local ne confère pas d'autorité ; l'appelant doit disposer du mandat d'édition adéquat.

## Reality Tests du 19 décembre 2026

Le brouillon L'Opacité Inexcusable a d'abord été corrigé manuellement via la commande native : 4 H2, 6 passages gras, 9 liens, 1 citation et 4 éléments de liste vérifiés. Un collage synthétique précédent avait inséré au lieu de remplacer ; cette voie est abandonnée et la duplication a été corrigée.

Avec le raccordement pérennisé, l'inspection réelle de ce même brouillon a détecté des retouches de l'auteur depuis la révision Git initiale et conservé le brouillon sans écriture (`exact_structure=false`, `changed=false`). Ne pas traiter une divergence comme une erreur à écraser.

Tests automatisés : intégrité du paquet, origine et cible, refus des snapshots périmés, absence d'écriture sur correspondance, lecture indépendante après écriture et refus d'une confirmation contradictoire. Le test Chromium jetable (DOM réel, interface d'éditeur simulée) vérifie également le remplacement, les marques, liens, citations, listes et le refus d'une seconde écriture sur snapshot périmé. Il ne prétend pas simuler l'intégralité de Substack ; l'éditeur réel a été éprouvé précédemment, et le nouveau raccordement a été observé en lecture seule sur le brouillon retouché.

```sh
node --test scripts/lib/substack-draft-navigation.test.js
COGENTIA_CHROMIUM_REALITY=1 node --test scripts/lib/substack-draft-navigation.test.js
```

## Observation après le geste de publication

Étape P1/P2 du [paquet Machine à Publier](https://github.com/JeanHuguesRobert/ubikia/issues/45). Depuis le checkout Cogentia, avec Ubikia voisin et le paquet produit par son CLI de rendu :

```sh
node scripts/ops/observe-substack-publication.mjs \
  --artifact /tmp/substack-draft.json \
  --draft https://PUBLICATION.substack.com/publish/post/ID \
  --browser fracta2-hosted --tab ID_ONGLET
```

Le programme ne demande pas le permalien final. Une session dédiée interroge l'inventaire du navigateur choisi et vérifie au plus huit candidats publics de la même publication Substack via l'observateur Ubikia. Avec `--wait-ms 5000`, elle s'abonne en plus à `page.navigationCompleted` pour l'onglet déclaré, puis se désabonne ; une lecture d'inventaire bornée permet la reprise après événement perdu ou ouverture d'un nouvel onglet. Le délai règle la fenêtre d'attente, non le délai total des requêtes HTTP bornées. Aucun parcours des contenus d'onglets étrangers. Une navigation seule ne produit jamais un reçu de publication.

Une apparition publique confirmée par l'identifiant numérique du brouillon peut être réconciliée avec `--reconcile`. Pour un essai isolé, ajouter `--ledger /chemin/registre-de-test.json`. Le résultat contient identité, permalien, empreinte, source, preuve de réconciliation et `submitted:false`. Aucun clic de publication, envoi d'email ou nouvelle autorité. Les corrections de contenu sont signalées comme conflits au lieu d'écraser une apparition antérieure. Le CLI est un composant local, pas un service résident ni une admission COP ; les futurs travaux doivent réutiliser les continuations événementielles et l'adaptateur de trace Ubikia existants.

### Reality Test du 20 décembre 2026

À partir du paquet reconstruit au commit Barons-Mariani `29e38d240c34a7bdec474b5d426d2c26991f0346`, le vrai navigateur Fracta2, sans onglet Substack initial, a accueilli un onglet inactif temporaire vers l'apparition déjà connue pour rejouer la perte de l'onglet d'édition. Le nouvel observateur a identifié la page dans l'inventaire et vérifié le post 230073045 via l'API publique, sans permalien passé à sa fonction d'observation. Réconciliation sur copie des treize entrées : identique octet pour octet. Première insertion sur registre vide : une entrée, 5493 octets de HTML, puis réexécution sans écriture. Onglet temporaire 94462239 fermé avec reçu ; fichiers temporaires supprimés. Le registre de production est inchangé. Le scénario de navigation événementielle lui-même est éprouvé par fixture, pas encore lors d'une nouvelle publication réelle.

```sh
node --test scripts/lib/publication-navigation-observer.test.js
```

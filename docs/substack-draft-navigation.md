---
title: "Assistant de Navigation — rendu Markdown d'un brouillon Substack"
author: unknown
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: '2026-12-19'
last_modified_at: '2026-12-30'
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

## Vocabulaire Substack capitalisé — 27 décembre 2026

La bibliothèque de sites reconnaît désormais trois rôles sémantiques stables sur l'éditeur d'article : `substack.article.title`, `substack.article.subtitle` et `substack.article.body`. Le titre éditorial est identifié sur l'unique `textarea#post-title[aria-label="title"]` visible ; le sous-titre sur le champ éditorial `Add a subtitle…` ; le corps sur l'unique éditeur visible `[role="textbox"][contenteditable="true"]`. Ne pas confondre ces champs avec les métadonnées du panneau File Settings. Sur le brouillon réel 231162851, la recette a encore échoué avec l'ancien sélecteur de corps `.ProseMirror[aria-label="Start writing..."]`. Son alignement sur le rôle du corps, avec conservation du contrôle natif de l'éditeur et du snapshot, a confirmé en lecture seule la structure exacte, les neuf liens et le statut Saved ; aucun remplacement ni geste de publication.

## Inspection par défaut

Après avoir préparé le paquet suivant le [runbook Ubikia](https://github.com/JeanHuguesRobert/ubikia/blob/main/docs/substack_draft_runbook.md), cibler l'onglet exact déjà ouvert :

```sh
node scripts/ops/substack-draft-navigation.mjs \
  --artifact /tmp/substack-draft.json --browser fracta2-hosted \
  --tab ID_OBSERVE --url URL_EXACTE_DU_BROUILLON
```

Le contrôle exige le titre et le sous-titre attendus ; il rend les différences de structure détectables et retourne l'empreinte `current_sha256` du snapshot (document ProseMirror, identité du document et de l'éditeur). Il ne divulgue pas le snapshot complet dans le reçu.

Pour un remplacement explicitement mandaté, ajouter `--apply --expected-current-sha256 EMPREINTE_OBSERVEE`. Le programme vérifie à nouveau le snapshot sous bail, refuse une cible modifiée et ne réécrit pas un document déjà conforme. Le HTML est traité comme donnée : template détaché et liste fermée de balises/attributs, liens HTTP(S). Après l'appel natif, une nouvelle lecture compare l'ordre des blocs, le texte, les marques et les liens ; pas de réessai automatique après effet incertain. Le libellé Saved est une observation d'interface, pas une preuve indépendante de persistance distante. Le geste de publication reste séparé. Ce CLI local ne confère pas d'autorité ; l'appelant doit disposer du mandat d'édition adéquat.

## Sélection additive des tags — 23 décembre 2026

La bibliothèque Core `scripts/lib/navigation-assistant/substack-tags.js` expose `selectSubstackTags(session, {browserId, tabId, url, tags, apply})`. Le Principal doit avoir ouvert le panneau de préparation de publication. Les tags sont des données éditoriales Ubikia, non des capacités ni des fonctions de l’extension. Le code cible le libellé `Add tags`, le combobox et la listbox multisélection associée par `aria-controls`, sous bail de l’onglet et URL exacte du brouillon.

```js
import {selectSubstackTags} from './scripts/lib/navigation-assistant/substack-tags.js';
const result = await selectSubstackTags(session, {
  browserId: 'fracta2-hosted', tabId, url, tags: ['philosophie', 'possibilisme'],
  apply: true
});
```

Par défaut, inspection (peut ouvrir la liste, sans modifier les tags). Avec `apply: true`, ajoute uniquement les tags existants manquants, sans retirer les précédents ni créer de nouvelles entrées dans le vocabulaire. Une absence dans la liste arrête le traitement avant tout ajout. L’état `aria-selected` est relu jusqu’à confirmation de chaque effet ; pas de second clic en cas d’incertitude. Une modification concurrente de la sélection arrête la recette. Aucun changement de contenu, d’audience, de commentaire, de calendrier, de livraison ou de publication n’est demandé. Le résultat confirme la sélection dans le panneau, pas la persistance distante après fermeture ni une publication.

Reality Test sur un brouillon réel : deux premières sélections effectuées lors de l’exploration ; le placeholder disparaît après le premier choix et le rendu de la seconde sélection a dépassé le premier délai de lecture. Les deux effets ont été réconciliés par observation, sans replay. La recette a ensuite ajouté cinq tags, relu les sept et a été rejouée sans nouvel ajout (`added: []`, `submitted: false`). Les cinq tests ciblés couvrent notamment latence, idempotence, vocabulaire manquant, interruption et absence de replay. Aucun changement de l’extension Chromium, nouveau service ou outil MCP.

```sh
node --test scripts/lib/navigation-assistant/substack-tags.test.js
```

### Factorisation de la sélection additive

Le moteur générique `reconcileAdditiveSelection` (`scripts/lib/navigation-assistant/additive-selection.js`) sépare la mécanique de sélection de l’adaptateur Substack. Il reçoit des fonctions de lecture, d’ouverture éventuelle et d’ajout, une liste demandée et une borne d’observation. Il vérifie la cohérence du vocabulaire et de la sélection, préserve les choix existants, ne déclenche chaque ajout qu’une fois et attend sa confirmation. Un état inattendu ou incohérent interrompt le traitement ; une observation incertaine ne justifie pas un replay. L’adaptateur Substack conserve le bail, l’URL, la reconnaissance du champ et le clic local. Aucun nouveau RPC, mandat ou service.

La généralisation est vérifiée aussi sur un jeu de sélection de pays indépendant de Substack. La publication humaine du brouillon réel a été confirmée le 23 décembre 2026 par l’API publique Substack : [Ce que je crois](https://jeanhugues.substack.com/p/ce-que-je-crois), identifiant 230671783, `is_published: true`, `audience: everyone`, 21:52:27 UTC. Les sept tags préparés sont tous présents dans la réponse publique. La publication n’a pas été déclenchée par l’agent. La version factorisée est testée sur fixtures ; elle n’a pas été rejouée en écriture sur l’article désormais publié.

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

## Relais Facebook et continuation COP (20 décembre 2026)

Le paquet [Machine à Publier #45](https://github.com/JeanHuguesRobert/ubikia/issues/45) dispose aussi de `scripts/ops/observe-facebook-publication.mjs`, qui réutilise le même observateur de navigation. Un plan JSON porte les champs suivants :

- `author_url` : profil Facebook attendu, par exemple `https://www.facebook.com/example`.
- `prepared_text` : texte effectivement préparé dans le compositeur, sans Markdown décoratif.
- `source` : repository, path, commit complet et source_sha256 de la source.
- `preview_url`, `preview_title`, `linked_publication_id` : apparition Substack à relayer.
- `known_permalink` : facultatif, uniquement pour une apparition dont le lien est déjà établi par l'auteur ou le registre. Sinon `draft_url` doit être `https://www.facebook.com/share_channel/#`, et le compositeur est identifié avant le geste humain.

```sh
node scripts/ops/observe-facebook-publication.mjs \
  --plan /tmp/facebook-plan.json --browser fracta2-hosted \
  --tab ID_ONGLET --wait-ms 30000
```

Inspection seule par défaut ; `--reconcile` utilise le writer Ubikia existant. Une observation nouvelle exige la transition du compositeur préalablement identifié (texte et aperçu confirmés) vers un post dans le même onglet et la destination exacte du lien. L'observateur relit le bloc du message, le profil auteur et l'audience publique dans son contexte propre, sans examiner les contenus d'autres publications. Les espaces de présentation et les hashtags finaux ajoutés par l'auteur sont acceptés ; le texte réellement observé est conservé. Si la destination reste opaque, le texte est tronqué, le compositeur est ambigu ou le texte a changé davantage, retour waiting avec motif, sans écriture. Un permalien historiquement établi peut être rejoué même si le lien de l'aperçu n'est pas directement observable ; cette différence de preuve est explicite.

Le raccordement `scripts/lib/publication-observation-cop.js` réemploie `createObservedAppearance`, `registerObservedAppearanceInCop` et les primitives COP `TraceObservation`. Après observation vérifiée et rapprochement avec le registre, il produit un événement corrélé à l'intention et à la source, avec empreinte et référence externe, sans recopier le texte dans COP. Une observation rejouée retourne le même événement ; une divergence de contenu/filiation ou de contexte est refusée. Le journal, la corrélation et les références d'autorité sont fournis par l'appelant admis. Cette primitive ne constitue pas un nouveau service résident ni une autorisation implicite.

### Reality Test Facebook

Le post public L'Opacité Inexcusable, déjà enregistré dans Ubikia, a été ouvert dans l'onglet temporaire 94462277 du navigateur Fracta2. Le bloc de texte, l'auteur, les hashtags et l'audience Public ont été relus. La destination de l'aperçu était initialement un href interne opaque ; un clic ciblé sur cet aperçu n'a pas ouvert de nouvel onglet observable. Une lecture ultérieure a constaté l'URL Substack exacte. L'heure affichée par Facebook était 12:30 au lieu de 20:30 lors de l'observation précédente : le fuseau n'est pas établi, aucune correction de date n'a été appliquée.

Empreinte du texte observé : `7df720b9b3947b46eda9f0b0d630112060b9aa34c37b7caa1c59f584c782c660`, identique à la preuve historique. Réconciliation sur copie des treize entrées : identique octet pour octet. Le reçu réel, injecté dans un journal SQLite COP isolé sous identités de test, a produit un événement TraceObservation et réveillé exactement une fois une continuation de test via l'ordonnanceur existant ; la seconde injection a été dédupliquée et l'audit est valide. Onglet temporaire fermé avec reçu, fichiers temporaires supprimés. Registre réel et COP de production inchangés.

Le scénario d'une nouvelle publication (enrôlement du compositeur, transition, destination exacte) est testé par fixture ; l'épreuve sur une prochaine publication humaine et le raccordement résident COP/CPS restent à effectuer.

```sh
node --test scripts/lib/facebook-publication-observer.test.js scripts/lib/publication-observation-cop.test.js scripts/lib/publication-navigation-observer.test.js scripts/lib/continuation-event-wait.test.js
```

### Composition déterministe d'un relais Substack (30 décembre 2026)

Le Reality Test Memento (Ubikia #45) montre que le registre vérifié contient déjà le permalien, le titre, le sous-titre, le commit source et le snapshot public. `prepareSubstackFacebookShare` compose ces données avec le Renderer Substack commité (notamment ses tags), le constructeur de partage existant et le Renderer Facebook Plain d'Ubikia. Il retourne le paquet de partage, le rendu et le plan de rapprochement attendu par l'observateur. Il signale les apparitions du même auteur déjà liées dans le registre ; l'absence de reçu ne prouve toujours pas l'absence d'une publication distante.

Depuis Cogentia sur Fracta2 :

```sh
node scripts/ops/prepare-facebook-share.mjs \
  --publication substack:231646052 \
  --author https://www.facebook.com/jeanhuguesrobert
```

Le texte par défaut est une projection déterministe du titre, du sous-titre, du lien et des tags. Pour un relais éditorial personnalisé, fournir `--commentary fichier.md` avec le texte d'accompagnement, incluant la contribution IA lorsqu'elle est substantielle ; ne pas recopier le lien ou les tags qui sont déjà dérivés. Le CLI n'effectue aucune interaction navigateur ni soumission. Le rendu peut être transmis directement à `prepareRenderedFacebookComposition` (en conservant `share.body` comme Markdown source), puis au chemin COP de formulaire existant ; après le geste de publication, transmettre `observationPlan` à l'observateur existant. Ne pas créer un second registre ou transport. L'orchestration unique de ces effets et la reprise par Continuation restent à qualifier. Les tests de composition et le rendu sur l'apparition réelle Memento sont vérifiés ; ils ne prouvent pas un remplissage ou une publication effective dans Facebook.

#### Marqueurs éditoriaux personnels — correction du 30 décembre 2026

Les tags de l'article Substack ne constituent pas la signature éditoriale de son auteur. Le profil Ubikia public du Principal porte désormais `publicationPolicy.socialHashtags`. Le CLI résout le profil avec le résolveur de configuration existant (par défaut le dépôt de profil du propriétaire de la source ; pour un autre auteur, fournir `--profile PATH`). La préparation ajoute les marqueurs personnels avec leur casse exacte avant les tags thématiques et déduplique sans tenir compte de la casse. Le Skill de contribution aux discussions renvoie au même profil : pas de deuxième liste de valeurs. Le test Memento vérifie `#Capable #Suvranu` suivis des neuf hashtags thématiques. Une omission dans un produit déjà publié ne déclenche pas automatiquement de modification publique.

#### Reality Test Memento : disponibilité effective du compositeur (30 décembre 2026)

Le premier essai avait préparé le paquet sans insérer de texte. Les RPC de lecture de l'ancien onglet ThinkPad expiraient ; après activation, l'URL de création répondait mais aucun éditeur n'était visible. Cause des timeouts non établie. La reprise sur un nouvel onglet actif, après constat de disparition de l'ancien et témoignage du Principal d'absence de publication, a reconnu un unique `facebook.post-composer` vide. La recette Inox de planification et le handler COP `browser.form.fill` existants ont inséré 1 015 unités UTF-16 en 283 ms de traitement John (hors préparation et transport), reçu `cop:event:124b681c-ae6b-4900-96db-d2f47b1b49ed`, un effet interne, zéro externe. Relecture indépendante exacte (SHA-256 `c384308e4e1dbd255ac8482f84708894ff55843f0c86965416d53f699f65af0b`), audience Public et bouton Publier actif. Le texte comporte l'attribution de l'assistance IA et les tags dérivés. Aucune soumission par l'agent.

Correction : `waitForFacebookPublicationComposer` ne confond plus URL atteinte et éditeur utilisable. Elle compose `compileUidStructure` et `projectElementTarget`, attend l'unique rôle éditable et retourne son identité, en conservant la valeur URL du contrat antérieur. Les observations sont rejouables, pas les écritures incertaines. En cas d'expiration, restituer la dernière cause observée ; ne pas créer mécaniquement un autre brouillon. Pas de modification d'extension, de transport ou de mandat.

#### Reprise du partage après confirmation du Principal — Memento

Le 30 décembre, le Principal confirme explicitement avoir publié le partage Memento : cet énoncé constitue le signal de reprise, sans inférence d'une émission à partir du seul remplissage. Le même onglet quitte `/post/create` pour `https://www.facebook.com/` et le post apparaît en tête du fil. Le permalien n'était pas exposé dans les liens de la carte. Identification par auteur, audience et incipit, menu Actions → Intégrer à un site → extraction du permalien, puis observation indépendante sur Fracta2 après timeout ThinkPad. Les deux marqueurs personnels sont présents et le texte est confirmé après expansion du lien abrégé. Le registre est réconcilié ([Ubikia f87e585](https://github.com/JeanHuguesRobert/ubikia/commit/f87e58538f1c2b6d3205d796c05d6f3199d402b7)).

`recoverConfirmedFacebookSharePermalink` capitalise cette branche : sans confirmation, retourne `awaiting_confirmation` sans interaction navigateur ; à la reprise, conserve un permalien déjà connu, sinon découvre la carte du partage dans le même onglet (fil ou profil), récupère son lien direct ou utilise le dialogue d'intégration existant. Le candidat doit ensuite passer l'observateur exact et le writer Ubikia existants. La confirmation ne déclenche jamais une nouvelle publication. La suspension/reprise est utilisable par le caller ou une Continuation existante ; le raccord automatique des énoncés conversationnels au journal COP résident reste à faire. Les tests de la nouvelle composition sont sur fixture, le chemin manuel composé de primitives est celui effectivement qualifié sur Memento.

## Own-comment continuation bridge (Ubikia #45, 2026-12-21)

The source adapter `scripts/lib/own-comment-continuation.js` binds a confirmed
non-submitting `browser.form.fill` receipt for a Facebook comment composer to
the existing versioned COP event wait, atomically in the same journal.
`registerOwnCommentWait` takes the existing continuation identity, exact
composition request/receipt, publisher and parent scope, review boundary, and
an opaque private reference to the original evidence. The journal stores the
binding digest, not the comment, profile URL or permalink.

A trusted host can call `observeOwnCommentWait` for one bounded recheck of the
same browser/tab/parent, including without a navigation event. A navigation or
other scoped browser notification is a cue to recheck, never publication proof.
The host's private evidence resolver must independently establish the final
author binding (same composition request, final text, exact observed locator
and confirmation time). In particular, identical historical text is not
proof of a new publication, and a human correction is not guessed from a
draft. The existing own-comment observer independently checks the actual
published comment. Only then is a restricted `OwnCommentObserved` event
appended; its replay is idempotent. No content or locator crosses into COP.

The admitted consumer can use `verifyOwnCommentForReconciliation` to recheck
the precise event and its evidence before invoking Ubikia's existing custody
writer. Readiness is not effect admission. The tests use a real temporary
SQLite journal, the existing COP scheduler, and Ubikia's real reconciliation
function with a fixture custody; denied admission, restart, duplicate replay,
changed evidence and wrong locator are covered. This is a source-level
integration: the production private evidence resolver, creation of the
existing CPS continuation, scoped browser-event/tick hook, and admitted
custody handler must still be wired and tested. No new scheduler or automatic
publication authority is introduced.

    node --test scripts/lib/own-comment-continuation.test.js

### Same-page human gesture and resident continuation (Ubikia #45)

The bounded adapter `facebook-comment-gesture.js` enrolls one confirmed
composer UID in its existing document epoch. A fresh enrollment also checks
the actual original draft. It listens only inside that editor, for a trusted
unmodified Enter, and stops on ambiguity or expiration (at most 30 minutes).
It does not synthesize gestures. A candidate requires the same editor to
empty, the final text to match the newly visible own comment, a fresh date
label and a locator absent from the pre-gesture own-comment inventory.
The locator is extracted automatically. An unrelated input, historical
match, replaced editor or synthetic DOM event does not establish a receipt.
This first cohort covers Enter submission, not the as-yet unqualified
Facebook submit-button affordance. It observes no third-party comment text.

`scripts/lib/own-comment-runtime.js` composes the existing COP private
artifact store, SQLite continuation repository, gateway session and Ubikia
custody writer. It persists only opaque private evidence references and
commitments in COP. The actual verified appearance is retained in the
private artifact store, with content-integrity readback; the admitted
consumer no longer needs the original browser tab after observation.
The existing resident event-pull cycle invokes the bounded source
observer before evaluating readiness. Scoped notifications are merely cues
to recheck; an ONA tick can recover a lost notification. No second queue,
timer service or authority issuer is introduced.

The source-level integration has been exercised with the real SQLite
repositories, COP scheduler, existing artifact store, actual Ubikia engine
and fixture custody; the DOM gesture was separately exercised in Chromium
on a local page with a trusted CDP key event. The runtime still needs the
production composition hook and the trusted host admission/custody binding.
No unattended production write or new Facebook publication is implied.
A lost browser document before the independent observation still requires
reconciliation; a lost receipt after an attempted custody write is fenced by
the existing COP dispatch-intent mechanism, not blindly retried.

    COGENTIA_CHROMIUM_REALITY=1 node --test scripts/lib/facebook-comment-gesture.test.js scripts/lib/own-comment-runtime.test.js

## Réviser un article déjà publié — 28 décembre 2026 (Ubikia #45, Navigation #291)

La capacité d'édition d'une apparition existante ne se réduit pas à refaire un brouillon. `scripts/lib/navigation-assistant/substack-publication-edit.js` expose `buildSubstackRevisionPlan`, `inspectOrPrepareSubstackRevision` et le rendu des compléments typés : paragraphe, dernier item d'une liste, nouvelle section H3 avec liste de lecture. Le plan `ubikia.substack-revision/v1` est construit depuis un snapshot public vérifié et la source Git exacte du complément. Les empreintes du HTML avant et après sont calculées indépendamment de l'éditeur. L'édition ne traite pas du HTML arbitraire : titre, libellé et commentaire sont des données, liens HTTP(S) validés. Les autres formes de révision restent à qualifier séparément.

L'inspection relit l'identité de l'apparition publique, puis l'éditeur exact (instance, onglet, URL, epoch et UID du corps). La comparaison du texte et des ancres avec la base publique empêche d'écraser une modification éditoriale concurrente. Le snapshot stable de la structure native inclut les attributs et marques des nœuds. Pour appliquer, l'appelant doit fournir son empreinte observée ; la transaction ProseMirror native n'insère que les nœuds attendus, préserve tous les nœuds précédents, puis est relue indépendamment. Aucun `setContent`, aucun clic sur Update, aucun envoi. Un effet non confirmé ne déclenche pas de rejeu. Une révision déjà publique se constate sans ouvrir d'éditeur ; un complément déjà préparé se signale sans seconde insertion. Le geste final appartient à l'auteur.

Le CLI `scripts/ops/substack-publication-edit.mjs` reçoit `--plan PLAN.json --browser fracta2-hosted --tab ID --target UID.json`. Inspection par défaut ; `--apply --expected-current-sha256 HASH` prépare la modification. `--observe` vérifie uniquement l'apparition publique attendue ; `--observe --reconcile` rapproche le registre Ubikia existant après validation humaine. Pas de nouvelle capacité MCP ni de nouveau mandat. Le plan se construit avec `buildSubstackRevisionPlan({baseline,source,addition})`, où `baseline` est l'entrée observée (ou `latestPublicationSnapshot` pour une révision ultérieure) et `addition` vaut `{kind:"paragraph"|"list_tail"|"section",href,label,prefix?,suffix?,heading?}`. Seule la section accepte `heading` et seul le paragraphe accepte `prefix`.

Reality Test : les trois transactions additives initiales ont été réalisées sur les éditeurs 230264359, 230737206 et 231107094, puis validées par l'auteur. Les corps publics obtenus correspondent octet pour octet aux trois plans reconstruits, aucune suppression, identité et date de publication conservées. La bibliothèque extraite a confirmé les trois révisions déjà publiques sans écriture navigateur. Ses tests de transactions natives sont des fixtures, non une nouvelle édition réelle. Les anciennes apparitions et les propositions sont conservées dans Ubikia ; une observation de nouvelle révision ne prouve pas une nouvelle distribution email.

### Révisions des articles récupérés rétrospectivement

Le plan utilise explicitement `source_role: editorial_complement` lorsque le snapshot de base est une observation rétrospective (`public_substack_api_retrospective`) ou une révision déjà observée de cet article (`public_substack_api_existing_post_revision`). L'identité repose sur le post public, sa date et son empreinte ; le champ `draft_url` désigne uniquement l'éditeur existant. La source Git épinglée est celle du complément contemporain, pas celle du texte historique. L'observateur Ubikia conserve cette distinction et les preuves antérieures. Le contrôle de concurrence et la frontière Update humain restent inchangés.

## Observation YouTube après le geste humain — 2 janvier 2027

Le même observateur borné `observePublicationFromBrowser` accepte désormais
un candidat déjà lié au brouillon. Une SPA peut publier sans navigation :
l'identifiant vidéo connu est vérifié même si l'URL de Studio reste inchangée,
ou si l'onglet a disparu. Le budget de candidats et la fenêtre d'attente
restent ceux du mécanisme commun.

```sh
node scripts/ops/observe-youtube-publication.mjs \
  --plan /chemin/prive/bound-video.json --browser fracta2-hosted \
  --tab ID_ONGLET --wait-ms 30000
```

Le plan doit provenir du véritable ID Studio associé au média lors de sa
préparation. La relecture historique d'un ID déjà enregistré ne prouve
pas cette liaison pour une nouvelle vidéo. Le CLI ne crée aucune
publication. Avec `--reconcile --artifact DIR --handoff HANDOFF.json`,
il réutilise le writer Ubikia existant après relecture publique et contrôle
des empreintes et de la provenance du paquet. Une source Facebook est
conservée comme telle, non transformée en commit fictif. Pour les essais,
utiliser un registre isolé avec `--ledger FICHIER`.

Le pont COP commun accepte maintenant la preuve YouTube réconciliée :
l'empreinte de l'apparition porte sur ses métadonnées publiques, et
l'empreinte du MP4 local est une liaison distincte (aucune prétention
d'avoir vérifié les octets transcodés à distance).
Le même événement TraceObservation corrélé peut rendre une continuation
éligible, avec déduplication et admission existantes.

Qualification : observation publique historique réelle de zWxGO7Vh1s4
via le navigateur hébergé et les deux sources publiques, même sans
navigation ; fixtures du changement d'URL absent, de la réconciliation
et du réveil unique dans un journal COP isolé. Aucun registre de
production modifié. Le raccordement résident de la liaison de brouillon
et de la consommation du reçu reste à qualifier ; ce CLI n'est ni
un nouveau daemon ni une autorité de publication.

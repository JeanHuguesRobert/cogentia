---
title: "MCP Tasks 2026-07-28 — façade de continuations COP"
subtitle: "Négociation standard, suivi durable et interopérabilité avec les agents"
author: unknown
affiliation: unknown
date: null
license: unknown
status: working-paper
last_modified_at: 2026-12-09
language: fr
visibility: public
document_role: source
document_kind: technical-note
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/docs/mcp-tasks-cop-bridge.md
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# MCP Tasks : standardiser un savoir-faire d'interaction

L'évolution de [MCP 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
illustre la même tendance que le catalogue Cogentia : un agent ne doit pas
réapprendre une convention d'interaction pour chaque nouvelle capacité.
La norme décrit **comment interagir**, pas le résultat métier précis que
l'outil atteindra. L'extension facultative
[Tasks](https://modelcontextprotocol.github.io/ext-tasks/specification/2026-07-28/tasks.html)
normalise la demande de travail différé, la consultation de son état, la
fourniture d'informations complémentaires et l'annulation coopérative.

Ce protocole n'épuise ni la définition d'une Continuation, ni celle d'un
Cognitive Packet, ni la coordination COP. Il rend ces notions **accessibles
à des clients MCP qui ne connaissent pas Cogentia**.

## Correction FBF — Localité du Paquet et FractaLog (23 novembre 2026)

Le raccordement initial faisait du topic `mcp-task:<taskId>` une histoire
persistante sans Paquet réel, et sa composition acceptait la projection
SQLite portable `cop_events` sans engagements cryptographiques par topic.
Ces deux raccourcis, motivés par la commodité d'intégration, ont été
identifiés comme **non conformes au Principe de Localité et à FractaLog**.

Le runtime corrigé réalise désormais les opérations suivantes :

1. `tools/call` crée par `createPacketWithInitialContinuation` **un vrai
   Paquet COP** (`pkt-mcp-<uuid>`) et sa continuation, dont la création
   est le premier événement du topic source `packet:pkt-mcp-<uuid>`.
   `task:<uuid>` est uniquement la poignée MCP, dérivée sans table
   de correspondance mutable ni seconde histoire canonique.
2. Les phases `created`, `claimed`, `input_received`, `completed`,
   `cancel_requested`, `cancelled`, `failed` et
   `reconciliation_required` sont inscrites dans cette **seule histoire
   locale**. Les précédences causales sont résolues atomiquement avec
   l'append COP.
3. Chaque phase porte un `fractalog.act-record/v1` avec son empreinte de
   document, sa référence au Paquet, son instance source explicite et
   son prédécesseur causal. L'implémentation utilise les engagements
   SHA-256 par topic et l'audit déjà fournis par
   `inseme/packages/cop-core/src/sqlite-cop-event-store.js`.
4. En production optionnelle, `COGENTIA_MCP_TASKS_COP_DATABASE` doit
   désigner une **source COP locale préexistante, dotée de
   `cop_topic_commitments`** ; le runtime refuse le schéma antérieur
   utilisé comme simple projection. Il exige
   `COGENTIA_MCP_LOCAL_INSTANCE_REF` et les conditions d'attestation
   JHN déjà vérifiées pour ce pilote de lecture.
5. Au redémarrage, seuls les topics de Paquets appartenant à ce profil
   sont découverts par requête locale et audités. On ne parcourt pas tous
   les topics du magasin partagé. Une création altérée reste découvrable
   et échoue à l'audit ; une corruption d'un topic étranger ne paralyse
   pas cette localité.

**Reality Tests (27 tests automatiques réussis, plus un parcours du vrai
serveur HTTP) :** exécution MCP 2026-07-28 et résultat après redémarrage,
avec démon Cogentia et projection Supabase volontairement inaccessibles ;
vérification du Paquet, de sa continuation et de trois événements source
FractaLog ; refus du vieux schéma portable, refus d'une histoire du
Paquet falsifiée, autonomie face à un topic sans rapport également
endommagé. Le test du vrai serveur local retourne `completed` avant
et après son redémarrage. Aucune projection fédérée n'est requise pour
ce travail. Sa reconstruction effective sur plusieurs nœuds reste un
test distinct.

**Statut :** correction développée et testée dans le dépôt source,
**sans activation ni changement de stockage du service public**.
Les paragraphes antérieurs ci-dessous documentent les étapes du
prototype, notamment sa compatibilité avec la projection portable ;
ils ne remplacent pas cette exigence actuelle de source COP chaînée.
Le stockage effectivement autoritaire du service de production reste
à désigner suivant la localité du travail et la gouvernance COP,
et non à choisir parce qu'une base globale est commode.

## Reality Test à deux localités : placement, référence et reconstruction

**Observation du 23 novembre 2026.** Un contrôle de l'intégration
MCP Tasks ↔ COP a découvert que le Paquet, bien que durable, était créé
avec un manifeste de `placements` vide. Cela empêchait le résolveur
existant `createPrimaryPlacementPacketClaimResolver` de déterminer
son autorité locale, même lorsque l'histoire restait correctement
enregistrée.

**Correction FBF :** la création du Paquet exige désormais un
`primaryStoreId` explicite (magasin de source, pas URL de hub).
Elle persiste un unique placement primaire `sqlite` avec un
`locator`, et en transmet le témoin à sa Continuation. Dans
la composition HTTP, l'hôte fournit cet identifiant par
`COGENTIA_MCP_LOCAL_STORE_ID` ; la réouverture avec une identité
de magasin différente échoue à l'audit des Paquets déjà présents.
La désignation ne crée pas à elle seule une autorité de mandat :
les revendications gouvernées restent du ressort du résolveur COP.

Le test `scripts/lib/mcp-tasks-cop-federation.test.mjs` instancie deux
magasins COP et deux bus COP distincts, A et B, sur le même hôte
de test. Il vérifie l'enchaînement suivant :

1. A crée un Paquet et une Continuation avec `sqlite:node-a` comme
   placement primaire. B apprend seulement `packet_ref`,
   `primary_store_id` et `topic_ref` par la fédération des bus.
   Le magasin de B ne reçoit aucun événement source.
2. Le résolveur de revendication de B refuse de substituer
   `sqlite:node-b` à l'autorité de `sqlite:node-a`.
3. B est isolé ; A termine le travail et conserve son journal
   FractaLog source sans bus fédéré.
4. Lorsque la communication revient, un serveur HTTP de test
   *en lecture seule* sur A fournit les enveloppes du topic et
   l'engagement local `topicCommitment`. B vérifie les enveloppes,
   les empreintes FractaLog, la causalité et le chaînage SHA-256 ;
   il reconstruit ensuite une projection jetable `completed`.
5. La projection de B est supprimée puis reconstruite une seconde
   fois sans modifier A. Un résultat falsifié est refusé.

**Preuves :** 28 tests MCP/COP verts dans Cogentia, auxquels s'ajoutent
6 tests Inseme verts sur la résolution de localité, l'outbox FractaLog,
les accusés HTTP et les reprises après perte d'ACK.

**Frontière démontrée :** la référence peut circuler tandis que la
source, l'histoire, la continuation et l'autorité de revendication
restent dans leur localité ; une vue distante peut se reconstruire
depuis des événements vérifiables. Le transport HTTP du test est
temporaire et ne constitue **pas** un protocole de récupération de
Paquets déployé. Les deux magasins sont simulés sur un seul hôte :
ceci n'est pas encore un essai sur deux FractaNodes physiques.

**Frontières restant à résoudre, avant raccordement réseau réel :**

- authentification et autorisation des demandes inter-localités de
  lecture, minimisation du contexte divulgué et application de la
  visibilité du Paquet ;
- convention de référence, manifeste de placement et découverte du
  bon pair, sans autorité de catalogue globale ;
- transport durable des preuves relatives aux Paquets (y compris
  lorsqu'une réponse HTTP manque), réutilisant l'outbox FractaLog
  existante et ses receipts, sans confondre réplication et transfert
  d'autorité ;
- vérification de l'identité de la source et de son engagement
  indépendamment de la seule réponse du serveur HTTP ; en
  particulier, une empreinte fournie et vérifiée par le même serveur
  n'est pas une preuve d'origine indépendante ;
- reconstruction d'une projection réceptrice persistante, contrôle
  des trous d'événements, rejeu et déduplication après partitions ;
- transfert primaire **explicite et gouverné** si l'autorité d'un
  Paquet doit réellement changer de localité. Une copie distante
  ne devient jamais primaire par simple réception.

Ces points sont des frontières d'intégration identifiées, et non des
raisons pour introduire d'emblée une base, un ordonnanceur ou un hub
central supplémentaire.

## Contrat de découverte et négociation

La révision 2026-07-28 est **sans session de protocole** et ne demande plus
le couple classique `initialize` / `initialized`. `server/discover` est
obligatoire côté serveur, facultatif côté client. Les requêtes modernes
transportent leur version et leurs capacités dans `params._meta` ; il ne faut
pas inférer une capacité facultative du seul numéro de version.

Dans `server/discover`, un serveur ayant réellement installé l'extension
annonce :

```json
{"capabilities":{"extensions":{"io.modelcontextprotocol/tasks":{}}}}
```

Le client compatible annonce **sur chaque requête concernée** :

```json
{
  "jsonrpc":"2.0",
  "id":"req-1",
  "method":"tools/call",
  "params":{
    "name":"some_tool",
    "arguments":{"objective":"Produire un inventaire"},
    "_meta":{
      "io.modelcontextprotocol/protocolVersion":"2026-07-28",
      "io.modelcontextprotocol/clientCapabilities":{
        "extensions":{"io.modelcontextprotocol/tasks":{}}
      }
    }
  }
}
```

Il n'est alors **pas nécessaire d'expliquer au client** ce que sont
`taskId`, `tasks/get`, `tasks/update` et `tasks/cancel` : ils ont une
sémantique normalisée que le client a déclaré prendre en charge. Mais
**MCP moderne seul ne suffit pas** : l'annonce de l'extension reste
indépendante et facultative. Les clients anciens conservent leur flux MCP
normal. Une Task n'est pas créée pour chaque `tools/call` : le serveur peut
choisir de retourner directement un résultat `resultType: "complete"`.

## Traduction MCP ↔ COP

| Façade MCP | Substrat COP / Cogentia | Limite à respecter |
|---|---|---|
| `tools/call` | Demande de capacité avec arguments, autorisation et provenance | Une demande ne vaut pas résultat, et n'accorde aucune autorisation supplémentaire |
| `resultType: "task"`, `taskId` | Handle durable corrélé à une continuation ou mission | Ne retourner le handle qu'une fois la Task effectivement créée et interrogeable |
| `tasks/get` | Projection du journal canonique : état, résultat, demandes d'entrée | Chaque lecture est autorisée pour cet appelant ; pas de divulgation d'autres paquets |
| `status: "working"` | Travail en cours / en attente interne | Un `Parked` n'est pas automatiquement un échec définitif |
| `status: "input_required"` | Continuation attendant une réponse ou une clarification | `inputRequests` ne deviennent pas plus fiables en passant par Tasks |
| `tasks/update` | Réponse corrélée à une demande d'entrée pendante | Accusé de prise en compte, pas garantie que le travail a déjà repris |
| `tasks/cancel` | Intention d'annulation et réconciliation | Coopératif et éventuellement concurrent avec la fin du travail |
| `status: "completed"`, `result` | Résultat normalisé et historisé | Peut correspondre à `isError: true` d'un outil ; ne signifie pas succès métier |
| `status: "failed"`, `error` | Échec de la Task elle-même | Distinguer d'une erreur métier dans une Task terminée |

Le `taskId` MCP est un **handle public à portée d'un client**, pas
nécessairement l'identité canonique du Cognitive Packet. Il doit être
non prédictible et relié par un mécanisme de correspondance à une tâche
réelle, sans révéler d'identifiants confidentiels. Il n'est ni un droit
d'exécuter ni une autorisation d'accéder à toutes les continuations.

L'annulation ne supprime pas l'histoire. Le `tasks/cancel` standard est une
**intention coopérative** : son accusé ne prouve pas que le travail ait été
stoppé. Le résultat peut encore arriver, et COP doit pouvoir le réconcilier.
L'extension fournit aussi des notifications facultatives sur les Tasks ; le
polling via `tasks/get` suffit pour un premier adaptateur portable.

## État exact du code au 17 novembre 2026

`cogentia-mcp-core.js` connaît les versions `2025-11-25` et `2026-07-28`.
Le module `scripts/lib/mcp-tasks-2026-contract.mjs` et son raccordement
optionnel à `createMcpCore(...,{mcpTasksAdapter})` ajoutent :

- contrôle de l'annonce `io.modelcontextprotocol/tasks` **par requête** ;
- publication de l'extension côté serveur seulement lorsqu'un adaptateur
  déclarant un stockage durable et les méthodes requises est configuré ;
- traitement des requêtes standard `tasks/get`, `tasks/update`, `tasks/cancel` ;
- retour `resultType:"task"` seulement après création et relecture du
  `taskId` sous le même contexte d'appel ;
- préservation des restrictions existantes d'accès aux outils privés ou
  mutateurs avant toute création de Task ;
- réponse `reconciliation required` si l'issue de création est ambiguë :
  **pas de seconde invocation automatique**.

**Il s'agit d'une façade prête à recevoir un adaptateur, pas encore d'une
Task MCP active sur la production Cogentia.** Aucun `mcpTasksAdapter` persistant
n'est branché au service actuel et aucun `taskId` réel n'est exposé. La
simple présence du code et du support de version ne justifie pas l'annonce
des capacités. Une déclaration d'adaptateur `durable:true` doit être auditée
contre le vrai store, pas simplement crue sur parole. Les tests emploient
un adaptateur fictif *réellement persisté* dans un journal SQLite jetable.

Les travaux restants sont de brancher un adaptateur COP concret :
identifiant opaque et non devinable, liaison sûre à l'appelant, état
reconstructible et résultat conforme à la spécification, opérations
idempotentes, contrôle de confidentialité de chaque `tasks/get/update/cancel`,
annulation et compensation causales, et retour de résultat au parent.
La prise en charge des notifications `notifications/tasks` et des abonnements
`subscriptions/listen` peut être ajoutée indépendamment du polling.

## Point FBF — raccordement progressif au 23 novembre 2026

La façade MCP Tasks est déjà intégrée au noyau Cogentia et ses tests
utilisent le vrai journal événementiel SQLite COP. En revanche, **l'adaptateur
persistant de production n'est pas encore installé** : annoncer le support
effectif de Tasks sur la seule base du numéro de protocole serait un bug de
conformité. Le test de contrat a été réaligné sur les métadonnées obligatoires
de chaque requête MCP moderne. Ses huit tests passent.

Le test COP ne se contente plus d'acquitter fictivement `tasks/update` et
`tasks/cancel` : les demandes d'entrée et d'annulation sont journalisées,
vérifiées après réouverture du store et distinguées de leur effet ultérieur.
Une annulation demandée n'est pas une exécution déjà interrompue.

Trois niveaux doivent être raccordés, sans créer trois identités canoniques :

1. **MCP Tasks** : poignée publique `taskId`, opérations standard de
   consultation, fourniture d'entrée et demande d'annulation, autorisées
   pour le demandeur effectif.
2. **COP** : Paquet Cognitif canonique, événements et résultats persistants,
   coordination, reprise et autorisation. `COPJobScheduler` fournit une vue
   d'ordonnancement mais sa table `jobs` en mémoire n'est pas, à elle seule,
   une garantie de persistance.
3. **l9 (Inox, héritier de l8)** : tâches et continuations locales. La
   révision publique du 23 novembre comporte une `task/class` et des
   méthodes de pause/reprise/fork/spawn ; toutefois `make.task` est encore
   explicitement marqué *stub*. `npm run test:l9` réussit 16/16 tests de
   bootstrap et d'exécution de base, **sans valider la tâche locale complète**.

Le premier test d'intégration pertinent est donc **MCP ↔ COP**, sur un
Paquet existant et un journal COP durable, avec retour `taskId` uniquement
après création attestée, `tasks/get` après redémarrage, `tasks/update`
journalisé, `tasks/cancel` coopératif et même autorité contrôlée à chaque
appel. Le lien **COP ↔ l9** doit ensuite être testé à une frontière locale
effective, après stabilisation du constructeur l9. Ce découpage n'impose
ni nouveau scheduler global, ni identité de travail supplémentaire.

## Reality Test MCP ↔ COP — 23 novembre 2026

**État : validé en bac-à-sable, pas activé sur le serveur de production.**

Le pilote `scripts/lib/mcp-tasks-cop-pilot.mjs` relie désormais le contrat
MCP 2026-07-28 au **journal événementiel SQLite COP existant**, sans nouveau
stockage, sans nouveau scheduler et sans identité canonique de Job.
`taskId` est une poignée opaque ; le travail conserve sa référence de
Paquet Cognitif dans l'événement de création. L'adaptateur n'est pas branché
automatiquement dans `scripts/cogentia-mcp-http.js`.

Le test `scripts/lib/mcp-tasks-cop-pilot.test.mjs` exerce :

- création d'une Task par `tools/call`, annoncée seulement avec un adaptateur
  configuré et l'extension client déclarée ;
- relecture `tasks/get` après fermeture et réouverture du journal COP
  et recréation du noyau MCP ;
- demande d'entrée `input_required`, réponse `tasks/update` journalisée ;
- exécution d'un **vrai outil Cogentia en lecture seule**, stockage COP du
  résultat, livraison par `tasks/get`, et non-réexécution après résultat ;
- `tasks/cancel` comme demande coopérative durable ; si la demande précède
  l'acquisition du travail, le worker confirme `cancelled` sans l'exécuter ;
- lecture et modification limitées à l'identité de l'appelant dans
  l'adaptateur (le mode anonyme n'est autorisé que par le banc de test) ;
- véritable échange HTTP MCP avant et après recréation du serveur de test.

**Résultat observé : 13/13 tests réussis** en exécutant ensemble le pilote
et les tests du contrat existant. Le test HTTP utilise un serveur éphémère
lié au noyau MCP de test, pas le déploiement Cogentia en production.

Limites restantes pour un premier déploiement : adapter le pilote au
routage COP du travail réel, à la récupération des exécutions interrompues
sans double effet, au registre des capacités autorisées et à l'attestation
du Principal et des acteurs du transport HTTP effectif. Le worker de pilote
est déclenché explicitement ; une simple création de Task ne constitue
donc pas encore un ordonnancement autonome. Aucun support Tasks ne doit être
annoncé publiquement avant l'intégration et le test de ces raccordements.

Le raccordement l9 demeure séparé : la suite de bootstrap Inox ne prouve
pas encore le fonctionnement complet de `make.task` et de son scheduling.

## Raccordement à l'ordonnanceur COP — Reality Test du 23 novembre 2026

L'étape suivante du pilote utilise **les deux ordonnanceurs existants dans
Inseme** : `COPJobScheduler` enregistre la vue d'ordonnancement et
`COPScheduler` invoque le handler. L'adaptateur
`scripts/lib/mcp-tasks-cop-scheduler.mjs` projette dans ces composants
les demandes déjà durables dans le journal événementiel COP. Il n'ajoute
ni nouveau scheduler, ni seconde base de données, ni autorité d'exécution.

Un appel MCP `tools/call` peut désormais produire un `taskId` puis, sans
appel manuel au worker, provoquer le dispatch COP d'un véritable outil en
lecture seule et la livraison différée du résultat par `tasks/get`. Le
Reality Test HTTP complet vérifie ce parcours avant et après redémarrage.

**Invariants désormais testés :**

- un état `input_required` bloque effectivement l'admission par COP,
  reste suspendu après redémarrage et ne reprend qu'après
  `tasks/update` et journalisation de la réponse ;
- les tâches durablement créées mais non revendiquées peuvent être
  reprogrammées après redémarrage ; celles déjà revendiquées restent
  en **issue incertaine à réconcilier**, sans nouvelle invocation aveugle ;
- à cette étape historique, le prototype ne fabriquait pas une
  référence de Paquet à partir du `taskId`. La correction FBF ci-dessus
  crée depuis un Paquet canonique réel et lie la poignée MCP à celui-ci ;
- le handler est résolu par COP et ne s'exécute que si l'hôte fournit
  une identité de dispatch admissible ; l'identité stockée dans un
  événement ne constitue pas un jeton d'autorisation.

**Périmètre :** banc d'essai, ordonnanceurs COP et journal SQLite COP ;
la programmation d'une Task ne requiert plus l'appel direct à
`pilot.run()` dans le scénario HTTP. Le banc utilise uniquement
`allowAnonymous` et un résolveur d'identité fictif dans son
environnement isolé. Les suites de contrat, du premier pilote et de
l'ordonnanceur doivent passer ensemble avant intégration.

**Vérification supplémentaire :** le même pilote a été exécuté avec
`apps/platform/mcp/cop/sqliteRuntimeStore.js` d'Inseme et ses tables
portables `cop_events`, au lieu du seul journal SQLite autonome du
noyau COP. La création, le dispatch par COP, la livraison et la relecture
après réouverture du stockage passent également. Les suites MCP Tasks,
pilote et ordonnanceur totalisent désormais **20 tests réussis**.
Cela confirme la compatibilité des interfaces du stockage COP de plateforme
pour ce profil, sans établir le choix du magasin de production.

**Frontière suivante :** identifier le store et le routeur COP effectivement
déployés,
fournir au worker la résolution effective des mandats et des capacités,
réconcilier les claims interrompus par un résultat observable ou un
jugement, et raccorder le bootstrap du service HTTP réel. Le pilote
n'est pas une preuve de conformité de ces composants de production ;
l'extension Tasks doit rester non annoncée tant que le montage n'est
pas effectivement déployé et contrôlé.

## Raccordement effectif à l'entrée HTTP — pilote activable, non déployé

Le serveur réel `scripts/cogentia-mcp-http.js` accepte maintenant une
composition facultative `scripts/lib/mcp-tasks-cop-runtime.mjs`. Sans
`COGENTIA_MCP_TASKS_COP_ENABLED=1`, aucun adaptateur n'est ouvert ni
annoncé et le comportement MCP précédent est conservé.

L'activation exige maintenant **une source COP locale préexistante**
désignée par `COGENTIA_MCP_TASKS_COP_DATABASE`, avec les tables
`cop_events` et `cop_topic_commitments` de COP/Core. Elle exige
également l'identité source `COGENTIA_MCP_LOCAL_INSTANCE_REF`.
Le démarrage refuse de créer une nouvelle base implicite ou de
promouvoir une simple projection portable en autorité. Il exige également l'attestation JHN déjà utilisée par
Cogentia (`COGENTIA_MCP_JHN_MUTATE` et le secret JHN existant), sans
nouveau jeton. L'interception reste limitée au seul outil en lecture
`cogentia_pattern_list` et à un appelant effectivement attesté.
À chaque dispatch, l'hôte revalide l'identité, puis contrôle que l'outil
reste publiquement disponible avec `readOnlyHint: true` avant de l'invoquer.
Le propriétaire enregistré dans COP ne constitue pas une autorisation,
et **l'attestation JHN n'est pas en soi une MandateDeclaration COP**.
Ce pilote se limite donc à l'autorité publique de lecture déjà disponible ;
les opérations gouvernées exigent le rattachement à un mandat COP vérifié.

**Observation du stockage autoritaire (lecture seule, 23 novembre 2026).**
Aucune base SQLite COP portable préexistante n'a été identifiée dans
les chemins de service inspectés sur Fracta2. Le projet Supabase JHN,
toujours actif, contient 555 lignes dans `public.cop_event_log`,
mais aucune dans `public.cop_mandates` ni dans
`public.cop_accounting_budget` (et une ligne d'époque et une réservation
d'époque). L'absence d'un mandat JHN exploitable dans ce projet reste
donc constatée. Le protocole public de lecture fonctionne sans en
déduire une autorisation pour des opérations gouvernées. La connexion
de production doit réutiliser un journal COP canonique effectivement
désigné, pas créer une base secondaire par défaut.
La release active de `mcp-cogentia.service` n'a pas été modifiée.

L'ordonnanceur COP conserve les continuations en attente, évite de
réenregistrer un timer pour la même tâche et reconstruit les travaux
éligibles depuis le journal lors du redémarrage.

**Reality Test effectué sur Fracta2 :** exécution réelle du serveur
`cogentia-mcp-http.js` sur une interface locale éphémère et une base
de test COP/Core chaînée pour la correction de localité (après un premier
essai historique avec la projection portable) ; requête MCP 2026-07-28 avec attestation factice,
`tools/call` → Task → ordonnanceurs COP → outil Cogentia →
`tasks/get` = `completed` ; arrêt et relancement du processus puis
`tasks/get` = `completed` sur le même `taskId`.
Le test ne dépend ni d'une invocation directe du worker ni d'un
environnement d'authentification simulé dans le noyau MCP.

**État opérationnel :** le service public `mcp-cogentia.service`
charge toujours une release figée distincte du dépôt de développement.
Aucun chemin existant de base COP partagée n'a encore été configuré
pour cette extension, et aucun redéploiement ni redémarrage n'a été
effectué. Le déploiement est à poursuivre par le contrôle de plan
de déploiement Operium, désignation du stockage COP effectivement
autoritaire et vérification de la capacité effective d'administration
du service. Un simple `git pull` n'active pas ces fonctionnalités.

## Analogie avec les codes de procédure

Un code de procédure juridique est également un **protocole de mise en œuvre
de capacités institutionnelles**, mais il définit en outre la compétence,
la recevabilité, les délais et les effets normatifs des actes. L'agent qui
sait appliquer ce code peut enchaîner les actes reconnus sans redécouvrir la
procédure à chaque dossier. De même, un agent MCP qui a déclaré Tasks
comprend ses conventions de consultation et de réponse. Les deux usages
bénéficient de la **standardisation de la procédure plutôt que de la
prédétermination des résultats**.

Toutefois, la connaissance d'un code juridique n'habilite pas son lecteur à
exercer toutes les compétences prévues ; symétriquement, connaître un
protocole MCP ne crée ni mandat COP, ni droit de divulguer des données,
ni permission d'utiliser un fournisseur. Le catalogue de protocoles
facilite les opérations sans devenir une nouvelle source d'autorité.

Suivi : [Cogentia #336](https://github.com/JeanHuguesRobert/cogentia/issues/336).


## 2026-12-23 — Stable ordinary Task submission (#108)

An authenticated caller of the already enabled pattern-list Tasks pilot or
MultiMCP program adapter may now supply an optional
`params._meta["cogentia.submission_key"]` (1–128 ASCII letters, digits,
underscore, dot, colon or hyphen). Choose and retain the key **before**
sending the request. Repeat the same tool, arguments and key under the same
verified caller identity after an uncertain transport outcome; the existing
deterministic Task identity and atomic COP creation transaction return the
same Task, not a second invocation. Changed arguments under the same key
are rejected. JSON-RPC request ids remain transport correlation only.
The key is not a credential, mandate or assignment. It cannot replace
host-admitted commissioned work. Ordinary requests without a key retain
their existing behavior. An explicit key on an unsupported or unauthorized
path fails rather than falling back to synchronous execution.

This is a Cogentia extension of the existing modern Tasks surface, not
an assertion of support by every MCP client. The caller still needs the
existing Tasks protocol negotiation and the actual enabled adapter.
The isolated HTTP crash test re-submits the same key after SIGKILL between
COP commit and scheduling, with the original response lost; it verifies
the same task id, one claim, one completion, and no replay after another
restart. MultiMCP composition tests check identical and conflicting
submissions, and replay after reopening the journal. No second registry
or work store is introduced.

## 2026-11-26 — Explicit logical assignment and stable submission (#342)

The existing Tasks pilot accepts an optional **host-side** `prepareCreation`
admission callback. It supplies an explicitly admitted submission key and
work assignment, not an authority assertion supplied by the MCP caller.
With this option the existing Task handle is deterministic within the owner,
tool and submission-key scope. A repeat of the same request returns the same
handle; a conflicting payload/assignment is refused. Creation of the Packet,
its initial Continuation and the Inseme logical assignment event occur in one
transaction. No second work store or scheduler is introduced. Existing
callers without the option retain their previous behavior.

`scripts/lib/mcp-tasks-john-work.test.mjs` exercises the real John Core with
`corpus.search` (public results only), assigned logical responsibility,
packet-local result, same-key concurrent submissions, collision rejection,
SQLite close/reopen before dispatch and after delivery, anonymous read denial,
and atomic rollback if assignment fails. A local run with
`COGENTIA_342_REALITY_DAEMON_URL=http://127.0.0.1:8790` uses the real public
Corpus backend while keeping the COP store and caller credentials isolated
fixtures. It returned three CCC sources, one provider call, four packet
local events and a verified topic commitment. This is not evidence of live
canonical JHN mandate admission or a second authenticated external agent.

The production composition is not activated by the callback's existence.
The next integration must obtain the commissioning authority and destination
policy from verified context, recheck admission at dispatch and retrieval,
and use the existing production packet-local source and COP budget rather
than make a transport label into a grant. The authenticated synchronous
John search observed separately in #342 wrote a progress receipt, but not
the delivered result itself; do not conflate the two paths.

## 2026-11-26 — Canonical admission of a public John work pilot (#342)

`john-public-work-admission.js` composes the existing Task pilot with the
canonical issuer verifier, mandate preflight, Inseme delegated-budget ledger,
logical work assignment and governed-capability invocation. It introduces no
new issuer or work store. The host must independently resolve the exact
commissioning and public destination context; a JHN transport bearer or
client-supplied claim cannot supply that proof. This context is bound to the
submission digest and rechecked at dispatch and result retrieval. The result
is restricted to the public corpus projection, not John's internal trace.

The pilot accepts only a bounded keyword `corpus.search` request through the
existing `cogentia_john_run` tool. Three step units are allocated once to the
work's budget topic; actual reported steps are settled locally and the
sealed summary settles the parent allocation. The act chain and result are
recorded in the packet topic. A crash or unresolved reservation must be
reconciled, never blindly replayed. No claim is made that the pilot is a
generic work-submission protocol or that its context callback is a production
identity verifier.

Tests use a separately signed **fixture** mandate authorizing `corpus.search`
and fixture commissioning/destination evidence. They reject unsigned scope,
forged transport, stale versions, wrong destination, private view and revoked
authority. With the real public daemon the fixture returned three CCC sources,
one provider invocation, two settled steps and a verified local commitment.
The full targeted regression run passed 42 tests. No production mandate or
new production work store was created by the test.

Production reality check: actual v8 independently verified; `host.process.run`
is in scope (real private MCP invocation settled with `canonical_cop:true`),
whereas `corpus.search` and `work.submit` return `capability_out_of_scope`.
Ordinary public search remains available independently of the funded-work
pilot. The adapter is not activated in the HTTP composition. Do not substitute
the host-process permission for a semantic search grant, or infer Principal
commissioning from the transport token. Before activation, use #327's existing
OAuth/Principal identity components and an explicit commissioning/destination
contract, and decide the generic work authority under #299/#341 rather than
issuing per-search mandates.

## 2026-11-26 — Transport-independent commissioning contract (#342/#341)

`scripts/lib/work-commissioning-contract.js` factors the work-order value
out of the public John admission pilot. It is a candidate application contract,
not a new canonical COP event family, mandate, or work registry. The pilot
persists it as the existing Packet creation's `access_context` and includes
it in the submission digest. The assignment remains the existing Inseme
assignment projection; funding remains the existing delegated COP budget.

The contract separates the governing Principal, commissioning Principal
(root) or commissioning agent and parent work (delegation), original requesting
agent, responsible logical agent, request hash, mandate/version/capability,
parent budget and bounded allocation, and delivery recipient/destination.
Subject, Twin and destination provider account are separate optional references;
unknown values remain null, never inferred from a Principal or token.
Delivery currently means retrieval by reference, not a permission to send a
message or publish. The original requesting agent is immutable historical
context, not a declaration of the current retrieving caller's identity.

The trusted host must independently verify commissioning evidence, including
the parent relationship for delegated work, and the recipient/destination
entitlement. The generic constructor checks consistency and returns
`grants_authority:false`; it does not authenticate the input. Current
John admission still checks signed semantic authority, rechecks the
resolved contract at dispatch and retrieval, and settles the existing
packet-local budget. Contract mismatch does not silently redirect delivery
or increase funding. The current John pilot remains root-only; the delegated
form is exercised by generic value-level tests, not a live delegation.

Validation: 46 focused tests passed, plus a separate run against the actual
public Corpus daemon using the independently signed fixture mandate. That
run returned three CCC results, one provider call and two settled steps.
Tests cover root and delegated shape, missing evidence, inconsistent
commissioners, changed subject/Twin/account, recipient, destination, mandate
and budget, collision on stable submission, and source-packet persistence.
The generic contract is not yet a production identity resolver. The two
remaining integration boundaries are independent caller/commissioner/destination
resolution (#327) and actual semantic authority for funded work (#299).
Do not amend v8 automatically or require a new human mandate per search.

### User experience: Babbu Natale and the workshop

The Principal's authored source [Le Père Noël revient — et cette fois, il aide les adultes](https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/le_pere_noel_revient.md)
(2026-07-18) is an architectural guide, not a protocol vocabulary.
[FractaAgent](../research/fractaxxxx.md#fractaagent--candidate-name-for-recursive-governed-agent-composition-2026-11-07)
already translates its recursive workshop into governed delegation.

A wish is not yet an order; an order is not a mandate. The personal Twin
helps clarify the wish and identify the desired outcome, then organizes the
work under existing authority. The human should not have to select a tool,
handler, budget dimension, transport protocol or physical host. Those belong
to the workshop. A Job is a work Packet with a delivery contract, not every
Cognitive Packet and not every capability invocation. One order may entail
several subordinate work items and several deliverables.

At the root John works for the real Principal; each delegated work has one
responsible agent and an actual commissioning agent. An elf may coordinate
subwork without becoming a new Principal. The existing COP authority and
delegated-budget machinery must verify subdelegation and reserve the child's
share. The generic contract constructor alone does neither. The three-level
fixture in `work-commissioning-contract.test.js` makes this distinction
executable, with each child returning to its commissioner rather than
silently redirecting to the root destination.

The current pilot's `retrieve_by_reference` establishes an intended mode of
delivery and a durable result. It does not establish receipt by the
commanditaire or assimilation into the parent's work. Preserve the existing
[Return, Ithaca and assimilation](../research/cognitive_packet_closure_and_packet_native_semantics.md#11-return-ithaca-and-assimilation)
distinction: fabrication/solved, availability for retrieval, returned yield,
and assimilated result are not interchangeable. A GET, Task completed or
transport success must not manufacture human acknowledgement or business
assimilation. Later multi-deliverable Jobs should reuse COP return and
assimilation evidence, not a second delivery ledger.

The originating requester is historical; a later client acting for the same
Principal must be independently entitled to retrieve the result in the
authorized destination. Do not require identical client sessions, and do
not equate the original requester with the authenticated current caller.
The current pilot still compares the resolved full contract and does not
demonstrate this cross-client retrieval path. The identity work in #327
must supply that independent resolution. John should coordinate silently
within his mandate; Gabriel and the angelots observe and report, without
displacing the Principal's decision or the agent's responsibility.

> La magie est dans l'expérience ; la traçabilité est dans l'atelier.

### 2026-11-28 — Agent-commissioned child work, first executable admission

`john-subwork-commissioning.js` composes existing COP primitives rather than
introducing another workshop service. An authenticated John can commission
a member already declared and available in his Twin, from an active funded
parent packet at a work boundary. The child work must name an independently
verified existing child mandate, exact normal routes included in the parent
work and both applicable scopes, a bounded allocation and a deadline no
later than the parent's review/expiry. The signed v1 delegation-depth limit
is recovered from the verified root and current issuer lineage, not from
mutable metadata on the latest amendment. The first implementation supports
one agent-delegation level; the actual v8 lineage was checked read-only and
retains the signed depth of one.

The existing COP Task pilot has a host-only delegated creation path, with
the actual child as responsible agent, John as commissioner and recipient,
and the parent packet as destination. No owner session is fabricated. The
existing parent-local reservation and child grant fund that work; no further
root reservation or mandate is minted. Repeating the same order for the
same parent and member is idempotent; changed content conflicts. Closing
a parent allocation while a child reservation is outstanding is refused
by the existing ledger. An interrupted creation/funding remains explicitly
unfunded or requires reconciliation; it cannot execute on the root budget.

Signed fixture tests create an actual child Packet and allocation, settle
a simulated Step and reconcile the child and then the parent budget. They
also refuse unknown members, missing or unverified child mandates, widened
routes, excess budget, expired bounds, forged caller and revoked authority.
This increment does not yet implement issuance of independently verifiable
submandates, the separate child caller binding or its actual execution and
return handler. The available supervised members Mercure and Vulcain are
not thereby granted autonomous authority. No production commission endpoint
is enabled; do not fund a real child until that execution/return path exists.
The root signature check is production evidence; the subwork cycle is a
fixture test, not a production Reality Test.

## 2026-11-26 — Retrieval by a second authenticated client (#342/#327)

The initial requesting agent is historical commissioning evidence. A later
client need not impersonate that requester or John in order to retrieve a
completed delivery. The optional public John pilot delivery resolver reuses
the existing OAuth issuer/subject bindings and checks independently verified
JWT evidence. The server keeps the exact in-process verified token object
(immutable, WeakSet-branded); JSON metadata or a copied "verified" flag is
not evidence. The HTTP bearer parser's erroneous escaped whitespace was
corrected (FBF). The task retrieval context carries this read evidence
separately from execution identity; it is not supplied on update/cancel.

The host-configured resolver requires both `cogentia.private.read` and
`cogentia.work.retrieve` scopes, an unambiguous existing issuer/subject-to-
Principal binding and an exact destination entitlement on that binding.
The additional `work_delivery` array on an existing binding may specify
the recipient, destination, visibility, subject, Twin and provider account
references. Unknown subject/Twin/account must be explicitly null in this
pilot; they are not inferred. The same Principal alone does not permit
a different destination. This is an opt-in application read policy, not
a separate authentication service or a new execution grant.

For the first pilot only completed successful public-corpus results are
exposed. The canonical packet commitment, assignment, request binding,
issuer provenance and pinned active mandate are checked; the existing
revocation policy is unchanged. Retrieval does not claim a new work,
reserve budget, mutate the packet, acknowledge receipt or assimilate the
result. The owner-bound legacy Task paths are unchanged. No new exposure
for incomplete or failed work is introduced.

Regression evidence: 70 targeted tests passed. Separate run with the
actual public corpus daemon and isolated signed fixture mandate and OAuth
issuer: two independently signed subjects bound to the same Principal and
destination retrieved identical results (three CCC sources), one provider
call, two settled steps and zero additional events on retrieval. Anonymous,
copied proof, wrong destination/Principal, missing scope, expired evidence,
revoked mandate and attempted update/cancel were refused. This is not
evidence of two independently enrolled production clients.

Production inspection on 26 November: the active service has no OAuth
issuer/resource/JWKS/identity-bindings configuration and no Tasks COP
enablement setting. The John pilot is not connected to production HTTP
composition. The new scope has not been issued by a real provider. Before
activation, #327 must provide real independently verified client bindings
and commissioning context, and #299/#341 must settle semantic work
authority; no automatic mandate amendment is implied. The normal public
search and existing JHN transport remain independent.

## 2026-11-26 — Supabase OAuth client identity profile (#327/#342)

The real JHN project is active; its OpenID discovery and ES256 JWKS respond.
The documented MCP discovery URL returned 404 at inspection. One autonomous
JHN instance has a bound Principal. Read-only SQL metadata showed zero
registered OAuth clients/authorizations, 43 public tables with RLS enabled,
25 public policies and no policy text explicitly referring to client_id.
The last count is not a complete policy/security audit.

Supabase's native OAuth server currently supports standard OIDC scopes, not
arbitrary application scopes. It signs a client_id claim alongside the user
subject. See
[OAuth flows](https://supabase.com/docs/guides/auth/oauth-server/oauth-flows)
and [token security](https://supabase.com/docs/guides/auth/oauth-server/token-security).
Its tokens can also reach existing user data APIs; do not enable broad
OAuth access to the JHN project without reviewing those policies.

The optional Supabase delivery profile reuses the existing signed JWT
verifier and issuer/subject binding. It additionally requires a signed
client_id, non-anonymous authenticated user, pinned project issuer/JWKS and
an exact single HTTPS resource audience. It deliberately rejects the
generic authenticated audience. Each allowed client_id needs an explicit
delivery entitlement on the existing identity binding. No standard
OIDC scope is promoted into a private-read or execution grant. Ordinary
login tokens, copied evidence, ambiguous bindings, wrong destination and
removed entitlement are rejected. The generic scoped OAuth route remains
unchanged.

74 focused tests passed. With the real public Corpus daemon and isolated
signed Supabase-shaped ES256 fixture credentials, two client IDs of the
same user retrieve one identical three-source CCC result, with one provider
call, two settled steps and zero additional events on retrieval. This is
not a live Supabase-issued credential or proof of production enrollment.

Next: audit the existing project OAuth/RLS boundaries and choose a
resource-specific audience issuance configuration; enroll two actual clients
through the existing authorization UI. No Auth hook, database policy,
client registration or provider configuration was changed in this lot.
The optional profile is not wired to the production HTTP adapter yet.
The existing signed semantic work-authority and commissioning boundaries
remain prerequisites for the financed work pilot.

## 2026-12-09 — Multi-client identity projection (#368)

The first three conversational cases are Claude, ChatGPT and Mistral Vibe
Free. The same signed issuer/subject/client verification and identity tool
serve all three. No provider name is used as an authentication rule.

The existing operator-maintained COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS
JSON array remains the identity source for this increment. An optional
twin_root_ref and client_profiles array enrich a principal binding:

```json
[
  {
    "issuer": "https://issuer.example/auth/v1",
    "subject": "11111111-1111-4111-8111-111111111111",
    "principal": "principal:example",
    "twin_root_ref": "twin:example",
    "client_ids": ["22222222-2222-4222-8222-222222222222"],
    "client_profiles": [
      {
        "client_id": "22222222-2222-4222-8222-222222222222",
        "client_ref": "client:example-reviewer",
        "logical_agent_ref": "agent:example:reviewer"
      }
    ]
  }
]
```

This is a fictional example, not a live configuration. The authenticated
identity response now includes oauth_client_id; where profiles are
configured, exactly one matching entry is required and its explicit local
references are returned. Existing client_ids-only bindings remain accepted.
A removed client or ambiguous/missing profile is not authenticated by this
projection. The caller cannot supply those references through request metadata.
They confer no access or execution authority: mandate_ref remains null and
grants_authority remains false. The installation_ref is explicitly null:
an OAuth registration can be shared by multiple installations, and an
authenticated transport/session is not yet a durable installation enrollment.

The next increment must qualify the real Claude issuer flow and the
per-connection evidence available across consent and refresh before defining
installation identity and revocation. Do not equate removing a registration
from the identity allowlist with revoking a particular installation, or claim
that this projection changes the independent legacy access/delivery paths.

### Reality Test — 9 December 2026

The Principal connected Claude via the existing registered public OAuth
client with PKCE. The actual modern MCP identity result returned
authenticated=true, principal:jhn, twin:jhn, client:claude and
agent:jhn:claude, with no installation or mandate reference and no granted
authority. Independent read-only Supabase evidence showed one active
consent and one OAuth session created at 06:30:57 UTC, with no refresh
observed at that check. See #325 and #368 for the dated evidence.
This qualifies the first real enrollment, not revocation or refresh.

The initial reviewer exercise deliberately uses public, versioned
sources and a human-mediated return of the review, applying
prompts/reviewer.md and the ongoing-work extension in
docs/multi-agent-decorrelated-review-master-plan.md. No new write
entitlement or parallel mandate system is required for this exercise.
The review result is not yet a cryptographically attributed COP receipt;
a later governed ingress must bind a commissioned checkpoint, actual
reviewer identity, result and budget. A return must not become approval
or source mutation by implication.

A retrieval defect was exposed by preparing the exercise:
cogentia_docs_snippet accepted a line interval but called the legacy
keyword-snippet route without its required q. It now reuses the existing
view-aware context/lines reader, preserving the public access boundary
and defaulting to a bounded 40-line interval. The legacy keyword route
itself is unchanged. The regression test exercises default/explicit
intervals, identical get_lines output, and denial for a non-public source.

### Assimilation of the first external review — 9 December 2026

The Principal returned Claude's review
`review:oauth-multiclient:2026-12-09`, SHA256
`1c05d86dcd303e72ef3fbc6d90e6d8e5af292d8d1b7960bb69eb15020956935f`
of the received Markdown bytes. Human-mediated attribution, not an
authenticated receipt. The reviewer declared incomplete source coverage.
The OAuth implementation files were unchanged between e89fbd45 and
78d888d0; the latter commit made the public Reviewer prompt directly
readable without indexing it. The daemon now returns HTTP 200 for that
prompt.

Dispositions (Reviewer item IDs):
- E1, corrected in the description: direct corpus reading currently
  accepts Markdown, not arbitrary source code. Code search returns
  fragments; the full public implementation is available at the pinned
  GitHub revision. Do not describe that as full MCP code reading.
  Revision-pinned source reading remains an engineering piste; a commit
  must attest the returned bytes, not merely the working-tree HEAD.
- U1/O3, corrected in the shared identity resolver: it now requires
  the existing verifier-issued WeakSet provenance, rejects expired
  evidence, and enforces a declared client_ids list in every consumer.
  The two Principal session/step-up paths pass the original verifier
  object rather than spreading it. The historical scoped issuer/subject
  contracts without a list are retained; they are not conversational
  enrollment. Supabase work delivery also requires its exact audience,
  profile and per-client destination entitlement; a client removal
  cannot be bypassed by a remaining delivery entitlement. This is
  defense in depth, not evidence of an externally exploitable incident.
- R1, partially settled: existing signature/issuer/audience/scope
  verification precedes identity resolution in HTTP, Principal
  session and step-up. Work delivery has additional checks.
  The native Supabase HTTP path supplies identity evidence only, not
  legacy private-read evidence. Signed fixture tests cover wrong
  audience, missing scopes, expiry and ordinary Supabase session
  claims. No production bearer was extracted or replayed. The actual
  Claude result and corroborating session establish that the resource
  audience was accepted for that issuance; refresh remains untested.
- R2/R5, corrected and tested for shared resolver, legacy MCP private
  read, Principal session, step-up and both delivery resolvers. R4:
  existing other-Principal and client-only binding tests show no
  default Twin; no claim of installation identity.
- O1/O2, arbitration: distinguish OAuth registration, authorization
  grant, issuer session, logical agent and physical device. Do not
  promise device-level independence when a provider shares a grant.
  Investigate signed session_id and actual grant/session lifetime
  across refresh, consent and revocation before choosing a connection
  grain. The environment is an alpha bootstrap, not the proposed
  multi-user enrollment store. Prefer an existing canonical identity
  registry with current-state admission rather than a new parallel
  registry. No architecture decision, consent or revocation made here.
- CIMD/DCR and RFC 8707 claims: verify the current normative specification
  and actual provider support before relying on them. The real Supabase
  issuer did not advertise DCR and rejected a URL-shaped client_id in
  the prior probe; the registered UUID client worked. This establishes
  current behavior, not impossibility of another adapter.
- R3/R6/R7 and strong attribution: open. A hash can identify review
  bytes, not prove their author. Use a governed receipt binding the
  actual authenticated agent and commissioned review checkpoint.

### Signed session correlation (#368)

The Supabase documentation defines session_id as a signed UUID identifying
an auth.sessions row, with the same session renewed by access/refresh
tokens. The verifier retains this claim in its frozen verified evidence.
The conversational identity projection optionally returns an opaque
oauth_session_ref: SHA-256 over the versioned JSON tuple of issuer,
subject, client_id and canonical lowercase session UUID. No raw UUID,
bearer or refresh token is returned. The reference is absent (null) if
the signed claim is missing or not a UUID. Other providers may need a
different verified session profile; no client-supplied label substitutes
for issuer evidence.

This is a correlation reference, not a proof of current session status,
physical installation, independent revocability, or grant of authority.
installation_ref remains null. Synthetic signed tests distinguish
sessions of one client, the same session across renewed tokens, and
different clients. The production exercise can compare this reference
with the separately derived digest of an actual Supabase session row,
then observe repeated calls across refresh. No provider account or
Supabase configuration is modified by this increment. A fresh session
admission check and actual revocation tests remain separate work.

### Current admission of personal OAuth connections (#368)

The initial environment binding was an alpha bootstrap. The optional
`COGENTIA_MCP_OAUTH_ADMISSION_SOURCE=instance_config` mode uses the
existing Supabase personal Twin directory and per-instance Vault, not a
second identity registry. For each native Supabase MCP request bearing a
verified token, the adapter resolves exactly one claimed/active/autonomous
personal living-person instance by its authenticated Principal UUID.
It reads the exact server-only `mcp_oauth_admission` Vault row for that
instance, requiring is_secret=true, is_public=false, a valid version and
the schema cogentia.mcp-oauth-admission/v1. The policy has explicit
principal, twin_root_ref, client_ids, client_profiles and
revoked_session_refs. The TwinRoot must match the instance registry;
the Principal and logical agent are not inferred from a name.

#### Better Auth / CIMD identity profile (#368, 31 December 2026)

The same current-policy admission now accepts an independently verified
Better Auth access token. The opt-in profile is
`COGENTIA_MCP_OAUTH_PROFILE=better-auth`, with the configured HTTPS
issuer `https://id.acorsica.org/api/auth`, JWKS at `issuer + /jwks`,
the existing MCP resource audience, and
`COGENTIA_MCP_OAUTH_ADMISSION_SOURCE=instance_config`. It advertises
`openid mcp.read` in protected-resource metadata and the identity tool
challenge. These are identity/resource scopes, not COP powers.

A real isolated Better Auth 1.7.30 authorization-code/PKCE exchange
established the signed access-token shape: `typ=at+jwt`, user UUID
`sub`, HTTPS CIMD URL `client_id` and matching `azp`, UUID `sid`,
and audiences containing the exact MCP resource and the issuer's own
`/oauth2/userinfo`. The common signature/issuer/expiry/JWKS verifier
requires this profile; any other additional audience, missing scope,
invalid session or ID token is rejected. Only the verified profile
normalizes `sid` into the existing session correlation mechanism.

A Better Auth user UUID is **not** a Supabase user UUID. The existing
`COGENTIA_MCP_OAUTH_IDENTITY_BINDINGS` configuration selects an
explicit issuer-qualified subject binding with `principal_id`
(the internal UUID), `principal` and `twin_root_ref`. It is a bridge
to the existing directory, not an authorization store. No implicit
matching by email or equal UUIDs, no environment-only admission fallback.
The selected directory and Vault row must agree on Principal and Twin.
The existing policy may contain UUID registrations and exact CIMD
HTTPS client URLs, each with its existing client/agent profile. Client
removal and session revocation continue to use that current policy.

Qualification: two synthetic subjects x two CIMD clients, removal of
one client and revocation of a separate session, unchanged other
relationships, denial of forged/mismatched proof, and a real isolated
HTTP adapter with fixture JWKS/Vault. A genuine token from the
provider's isolated OAuth flow was accepted through this verifier and
admission with synthetic policy; its ID token was rejected. No real
account, policy, environment or connector was changed. The profile is
selectable in source; production activation, durable subject binding
from verified enrollment, and actual client sign-in remain to qualify.
The existing Supabase result delivery and MCP Events runtime remain
Supabase-profile-specific in this increment; they are not silently
enabled for the new profile.

#### Transitional parallel discovery on the same HTTP listener

The existing `/mcp` resource keeps its issuer, resource audience, scopes
and all established clients. Different clients negotiate different OAuth
profiles; a single discovery response cannot reliably select two issuers
and two scope sets for clients which select only one authorization server.
The #368 qualification resource is therefore `/mcp/cimd`, enabled by
`COGENTIA_MCP_CIMD_ISSUER=https://id.acorsica.org/api/auth` in the
existing MCP service. It has its own RFC 9728 metadata at
`/.well-known/oauth-protected-resource/mcp/cimd` and exact resource
audience, with the same HTTP dispatcher, Core implementation, existing
personal Twin directory and current per-instance admission policy.
No second runtime service, database, or authority registry is introduced.
The Normal projection uses the Better Auth profile, not the historical
JHN administration credential. The Supabase-specific Events and COP
result/offer features remain on their established profile until their
admission is generalized. The provider must list the new exact resource.
With the flag absent, both the new MCP route and its metadata return 404.

The parallel HTTP regression test exercises both profiles in a single
listener, authenticates the historical Supabase token, authenticates a
CIMD token on the new resource, rejects cross-resource tokens and checks
selective CIMD client revocation without affecting the Supabase session.
Owner: #368. Activation criterion: provider and edge configured,
live independent discovery and challenge checks plus preservation of
historical discovery. Exit criterion: after actual client and enrollment
qualification, reconcile the canonical Normal endpoint and remove the
transitional resource/flag when no longer necessary, or document its
continued purpose explicitly. Do not silently migrate an established
client or remove its working issuer.


There is no cache of current admission, no fallback to the environment
binding in this mode, and no authority derived from the service credential.
The adapter passes process-local admission evidence tied to the verified
token; a copied result or the token alone is insufficient. A signed
session ID is required. The result includes oauth_admission and
oauth_admission_version, in addition to the opaque session reference.
The existing legacy scoped OAuth and separately attested MCP paths are
unchanged. This mode does not silently enable any delivery or mutation.

A Principal's authorized Vault administrator can deny one session by
appending its exact oauth_session_ref to revoked_session_refs in the
current policy, with an optimistic version check and incremented version.
Remove a client and its corresponding profile to deny every session of
that client. Empty client lists disable all native connections of that
instance. Do not edit the existing consent or remove a Principal or Twin
to revoke a connection. Changes take effect at the next request admission
without process restart, even if the old access token is still signed and
unexpired. Missing or invalid policy denies admission; unavailable backend
is not treated as a successful login. No public MCP policy writer is
provided; operator control uses the existing private Vault boundary.

This is Cogentia-side session admission/revocation. It does not revoke
Supabase tokens, assert that the issuer session row still exists, cancel
already admitted work, or prevent a new explicitly consented session.
Provider-side revocation, per-operation fresh checks for future sensitive
effects, and the Principal's human consent interface remain separate work.
The session deny list must not be automatically cleared or restored from
a stale environment cache. A new enrollment uses a new signed session
rather than removing an old revocation.

Reality Test preparation: the existing JHN binding was imported with
the existing Vault Core, verifying the Principal UUID against the
personal instance. One client, no revoked sessions, version 1, no new
grants or changes to auth tables. The Vault policy classification lives
in Inseme. The actual Claude session has refreshed once (07:38:29 UTC).
The signed fixture test exercises two sessions of the same client,
renewal of a denied session, another client, client removal, ambiguity,
private row metadata, backend failure and attempted admission forgery.
No real session was revoked. A subsequent actual Claude identity call
must qualify the live admission source.

### OAuth result ingress for assigned reviewers (2026-12-09, #368/#330)

The current admission source is loaded in the production MCP process
(observed release 91416a73, PID 2113758). An authenticated Claude call
through that mode is still required as a live end-to-end check.

The existing cogentia_continuation_result_submit contract and
commitMcpContinuationResult port now accept an optional server-composed
native OAuth host. No second MCP tool, receipt table or legacy JHN
allowMutate credential is created. The OAuth host uses current admission
evidence for the exact verified JWT, and requires a durable continuation
whose state.oauth_result_assignment contains schema
cogentia.oauth-result-assignment/v1, the exact Principal, TwinRoot,
logical agent, client and opaque session refs, assignment_ref,
scope_sha256 (the 64-hex digest used by the version-pinned independent
review preparation), and the one assigned idempotency_key. The canonical
continuation supplies mandate_ref, version_pin, budget_id,
budget_reservation_id, attempt, execution binding, challenge, provider,
channel and PacketClaim. None is granted by a submitted result.

The injected independent issuer verifier must attest the applicable
declaration and complete lineage, including the delegation depth and
the exact parent version/issuing agent for each child. The host checks
the current mandate and ancestors, capability, explicit provider/channel
permission, funded budget, exact active reservation and claim. The
session is re-admitted immediately before commit. The existing Inseme
SQLite receipt adapter's versioned synchronous validateAppend contract
re-evaluates local authority, assignment and budget in the same
transaction as the claim fence and receipt append. An old adapter cannot
silently ignore this guard. This is not a distributed atomic transaction
with the separate Supabase Vault; a remote revocation racing an already
admitted commit is not a rollback of that commit.

The receipt's restricted COP event records server-derived authenticated
transport attribution, the session and admission version, assigned scope
digest, mandate and version, and provider/channel. It does not record
bearers or raw issuer session UUIDs. A receipt proves an attributed
observation, not that a specific model generated the text, not approval,
not assimilation. The result host does not commission, dispatch, issue a
mandate, settle a budget or independently resume a continuation. A retry
of the same committed result returns the existing receipt after the
mandate ends, provided the assigned identity remains currently admitted.

Qualification: signed JWT and independent signed fixture mandate
lineage, real temporary SQLite COP database, exact session/assignment
binding, same-client other session and other-client denial, revoked
session between admission and append, ancestor revocation immediately
before transaction, one durable receipt after reopen, conflicting
retry denial, no legacy private read or generic mutation. The fixture
does not represent a production grant. Actual root v10 has
cogentia.continuation.result.submit, but the canonical read-only
inspection found zero mandate declarations for agent:jhn:claude.
The existing John root issuer verifier is root-specific, not a child
issuer. Do not enable the OAuth host merely by mapping Claude to John.
Next: reuse the existing #285 child-issuer/commissioning work to provide
an independently verifiable bounded authority and budget; then compose
the host and perform one real user-mediated native MCP return.

### First-depth delegated mandate issuance (2026-12-09, #285/#368)

The signed John root v10 has a signed initial maximum delegation depth of
one and includes the result-return capability. The actual canonical
read-only inspection found neither a Claude LogicalAgent declaration nor
a Claude mandate. The existing root verifier and the subwork commissioner
now share a first-depth, Principal-ratified child issuer and verifier:
john-child-mandate.js. The first bootstrap reuses the already pinned
Principal key and exact canonical proposal signatures; no new signing key
or authorization store is created. This is a Principal attestation of an
exact delegation from John, not evidence that John independently signed
it. A future autonomous child issuer requires independently trusted
issuer custody; no ordinary MCP bearer or journal flag substitutes.

The proposal binds the current parent declaration event and version,
Principal, child identity, Twin, validity, explicit supported capability
subset, inherited denials, scoped normal routes where applicable, and
budget ceiling. No grandchildren. Parent updates or revocation require
fresh evaluation and this first-depth profile pins the exact parent
version. The optional initial LogicalAgent enrollment is also signed;
the declaration, availability transition and mandate are committed in
one existing COP transaction. Issuance does not grant a budget. A
commission allocates from an existing funded parent work and independently
admits the claim. The child verifier is now used by the actual subwork
and OAuth receipt integration tests, including the parent-to-child
budget allocation.

The existing pinned SSH key can ratify one child via
scripts/ops/john-child-mandate.mjs prepare/apply. Signing namespace:
cogentia-john-child-mandate-v1. The prepare path is read-only and returns
exact bytes. Apply requires their real independent signature. A
return-only Claude reviewer proposal was prepared against v10 with one
step ceiling per allocation and validity no later than its parent
(2027-11-06); no existing authority was changed. This does not require
another signature for every review under the active child mandate.

Runtime composition uses the existing result host's explicitly reviewed
provider/channel list. It activates native ingress only for configured
native MCP channels, with instance_config admission and the versioned
Inseme transaction guard. Live channel list still contains only
local-fixture:mcp and chatgpt:browser. The actual deployed Inseme
dependency reports revision 12598f0102840702d6b5d4bd525889dcad1dd818,
older than guard v1 (4ec109f). Namespace import and explicit guard
detection preserve legacy startup with that dependency; tested against
the real deployed dependency in a temporary directory, removed after
test. Native ingress stays disabled if the guard is missing. Operium
mainline convergence currently reuses the previous Inseme release;
upgrading that pinned dependency and qualifying the native channel
remain required before live Claude result admission. No configuration,
service, authority, user consent, or session was changed by this increment.

### OAuth-bound assignment preparation (#330, #72, #368)

The internal `oauth-cps-assignment.js` preparer declares the return target
for an already commissioned, funded and claimed task. It does not expose
a new MCP tool or create authority, reserve funds, acquire claims, deliver
browser prompts or resume the parent. A trusted supervisor must provide the
reviewed task reference, immutable scope hash and question, exact child
mandate version and a reservation from its existing budget. Its caller must
possess the actual independently verified token and request admission for
the intended reviewer. In particular, a browser session name or a guessed
OAuth client id cannot substitute for that evidence.

`oauthCpsAssignmentId` derives a stable continuation identity from provider
and task reference. The step reservation must use
`oauthCpsReservationKey(id)` and the existing exclusive claim must target
`packet:` followed by that id and belong to the authenticated reviewer.
The first profile convention is the server-defined `client:<provider>`.
Admission is refreshed before the synchronous SQLite transaction, and
the current child/ancestor mandate proofs, channel permission, active
reservation, budget ceiling and claim are rechecked inside that transaction
using the same authority predicate as the native return host. The remote
admission and local transaction remain distinct boundaries.

Exact replays return the original declaration, not a second assignment
or permission to send; changed session, task, scope or mandate conflicts.
A recorded result prevents issuing another delivery template. The returned
submission template is restricted to the assigned session and is not
authority. The native receipt remains an observation, not assimilation.

The signed-fixture tests commission distinct Claude and Mistral identities
against the same question and scope, obtain separate durable MCP receipts,
reject cross-client/session returns, copied admission, wrong reservation,
missing claim, changed scope and revoked authority. They use actual COP
SQLite primitives and test keys, not live provider inference.

Remaining composition: from an authenticated reviewer request obtain
server-side admission evidence, bind a separately authorized and funded
review work to it, and deliver only the exact assignment. Browser initiation
and asynchronous dispatch/receipt assimilation through the canonical join
remain separate; the supervisor must not retrieve credentials from a browser
or invent identity evidence to pre-assign an external session. No live
native channel or child mandate is activated by this source increment.

### Émetteur John réutilisable (#285, #368) — 9 décembre 2026

Le mandat signé de John contient déjà une profondeur de délégation de 1.
Le rattachement de la clé publique Ed25519 d'un émetteur John au Principal,
au Twin et à la déclaration parent exacte authentifie cet émetteur ;
il ne constitue pas un second mandat ni une allocation. Une fois ce
rattachement signé par le Principal (preuve portable Ed25519 ou SSHSIG
dans l'espace cogentia-john-delegation-issuer-v1), John peut signer
plusieurs propositions enfants sans ratification individuelle.
Ce profil n'est pas lié au fournisseur ni au rôle de Reviewer.

**Historique — parcours portable optionnel, supplanté pour le parcours normal par la correction FBF du 21 décembre ci-dessous.**

Le rattachement est limité à la déclaration et à la version parent
courantes ainsi qu'à une période contenue dans celle du parent. Un
changement de version du parent invalide ce rattachement et requiert
son renouvellement ; ce choix conservateur n'est pas une exigence de
signature par travail. La révocation du parent ou d'un enfant est
réévaluée par le vérificateur de mandat existant. La révocation spécifique
d'une clé d'émetteur sans changement de version n'est pas encore implémentée.

createJohnChildIssuer reçoit le signataire comme dépendance interne
de l'hôte de confiance, jamais comme entrée MCP. La signature enfant,
le rattachement et sa preuve sont conservés dans la déclaration COP
existante. Le même vérificateur vérifie les signatures directes
du Principal et les signatures de John ; dans le second cas il attribue
explicitement la signature et l'enrôlement à John. Le contrôle
transactionnel refuse une révocation ou une modification intervenue
pendant la signature. Aucun budget n'est créé par l'émission.

Le CLI existant john-child-mandate.mjs offre prepare-issuer en lecture
seule, et apply-delegated pour importer une proposition et sa preuve
externe exacte. Il ne génère ni ne lit de clé privée. Les tests emploient
des clés distinctes Principal/John, une véritable signature SSHSIG de
rattachement, des sessions OAuth signées et des budgets COP réels de
test. Le registre de production a permis une préparation en lecture
seule avec une clé éphémère non enrôlée. La proposition Claude
non émise a été reformulée sous mandate:jhn:claude et
profile:conversational-agent ; l'affectation de Reviewer restera
au travail, pas dans le profil.

L'émetteur de production et la preuve de sa garde restent à qualifier
avec le chantier commun #285. Aucun signataire réel n'a été enrôlé.
La signature portable est un format de preuve disponible, pas une
obligation de refaire une cérémonie SSH par travail. Le parcours de
consentement Supabase souhaité devra produire une preuve de rattachement
indépendamment vérifiable, sans assimiler un événement auto-déclaré du
journal normal à cette preuve. Aucune nouvelle surface d'émission MCP,
aucune activation de canal ni modification d'autorité n'est réalisée ici.

### OAuth offer and explicit pickup (2026-12-10, #330/#368/#72)

An internal supervisor can register a pre-commissioned and already funded
CPS work offer with `createOAuthCpsOfferHost` in oauth-cps-offer.js.
The existing continuation topic carries one restricted offer event:
immutable request/scope, selected Principal/Twin/agent/client, bound
reservation and claim, expiry, and a hash of the supervisor's random
correlation reference. This does not create funding, mandate or claim.
The current delegated authority and channel are checked at registration
and again at pickup; the first successful pickup binds the actual session.
The nonce is not an authorization credential: the selected independently
admitted OAuth identity remains mandatory.

Reuse `cogentia_continuation_inspect` with the exact offer reference as
`id` and explicit `accept_assignment: true`. Ordinary inspection is
unchanged. This explicit mode may create the assignment declaration; its
tool annotation therefore no longer claims universally read-only behavior.
Unconfigured ingress, missing or copied admission, wrong client/reference,
expired offer, changed claim or mandate, and another session after pickup
are refused. Exact replay returns the same assigned work without another
declaration. Do not retry a browser send merely because an offer replay
exists. After a result is observed no new work template is returned.

The native result runtime composes the offer host only when native OAuth
and the existing qualified result channel/receipt guard are configured.
Registration is an internal supervisor method, not an exposed mutation tool.
No additional API for anonymous callers. The actual commissioned-work
supervisor still needs to call this method with its funded request.

oauth-cps-wake.js prepares the same role-neutral wake message for Claude,
Mistral and a future native OAuth ChatGPT route. It carries the correlation
reference, not the audit payload or a bearer. It does not navigate or
submit anything. The current legacy ChatGPT browser route is unchanged.
Mistral's web entry remains chat.mistral.ai (Vibe, formerly Le Chat).
Official connector docs:
- https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- https://docs.mistral.ai/vibe/work/web/connectors/mcp-connectors
- https://docs.mistral.ai/getting-started/platform-overview

For a personal Claude account, Anthropic's Consumer Terms section 3(7)
(https://www.anthropic.com/legal/consumer-terms, effective 2025-10-08)
requires an API or explicit permission for automated access. Do not
activate a copied UI automation recipe for that account. The human-initiated
native connector route remains available in principle; an authorized API
or explicitly permitted route can later consume the same wake contract.
Mistral's EEA consumer terms section 3 expressly permit MCP connectors
subject to applicable rights and distinguish them from product integration
and content extraction
(https://legal.mistral.ai/terms/eu-consumers-terms-of-service/).
Review actual subscription/channel permission independently before automated
browser initiation. No DOM selectors guessed or provider calls attempted.

Integrated signed fixtures execute the existing MCP JSON-RPC inspect
method for both selected agents, then the native receipt method with
distinct authenticated sessions and mandates. These are not provider
inferences. Remaining composition: canonical supervisor allocation and
offer registration, actual permitted wake transport, native receipt
recognition and settlement, and the existing all-children join. No
production channel, credential, mandate or service activation by this
source change.

### Correction FBF — émission canonique de John sans nouvelle clé (2026-12-21, #285/#342)

Le Principal a rejeté le retour à une cérémonie de signature SSH pour
exercer une délégation déjà autorisée. Le parcours local proposé dans
3bf61edd est remplacé : le port `issue-local` et son signataire sont
retirés. Les anciennes preuves portables restent vérifiables pour les
mandats existants ; les sections historiques ci-dessus ne prescrivent
plus une étape d'enrôlement pour l'émission normale.

**Parcours normal** : la préparation en lecture seule de la proposition
exacte (`john-child-mandate.mjs prepare`) résout la déclaration parent
courante. L'outil privé `cogentia_mandate_delegate` reçoit cette proposition
et le Core transmet seulement son objet d'authentification John résolu
par le serveur. Le runtime de mission canonique compose
`createCanonicalJohnChildIssuer`. Le registre existant vérifie la preuve
indépendante du parent, la profondeur signée, l'identité de John, le
périmètre, la validité, la version et les interdictions héritées. Sous
la même transaction il enregistre l'intention de délégation attribuée à
John et la déclaration enfant, avec l'éventuel enrôlement logique. Le
rejeu exact est sans nouvel effet ; une proposition divergente est refusée.
Le client ne transmet ni preuve d'émetteur ni autorité. L'allocation de
budget et le commissionnement restent des actes distincts.

Le vérificateur de l'enfant vérifie la déclaration, l'événement exact
attribué et la lignée parent avec les mêmes contrôles de révocation et
d'atténuation. Il distingue le reçu d'émission authentifiée de John
(`cogentia.john-canonical-delegation/v1`) d'une signature du Principal
ou d'un enfant signé. Il s'appuie sur le périmètre de confiance du journal
COP canonique, comme les intents Supabase déjà en production ; ce n'est
pas une preuve cryptographique portable indépendante de cette garde.
Aucun nouvel accès, jeton, signataire ou mécanisme d'authentification.

Les tests de non-régression couvrent deux enfants émis sans nouvelle clé
ni approbation, l'admission MCP réelle sur fixture, l'identité inventée,
le mauvais acteur, le mandat transport incorrect, la profondeur absente,
l'élargissement de portée ou budget, le rejeu, la révocation et le refus
d'importer un reçu natif comme une preuve portable. Voir la règle active
[Authority and mandate](../instructions/AGENTS.policy-authority.md#direct-supabase-authenticated-mandate-application-fbf-2026-11-15).

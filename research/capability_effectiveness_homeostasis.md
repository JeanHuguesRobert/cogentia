---
title: "Effectivité des capacités et homéostasie opérationnelle"
date: 2026-12-28
last_modified_at: 2026-12-28
language: fr
visibility: public
document_role: source
document_kind: design
status: working-paper
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
---

# Effectivité des capacités et homéostasie opérationnelle

Chantier transversal [Operium #88](https://github.com/JeanHuguesRobert/operium/issues/88),
cas Guide [Cogentia #195](https://github.com/JeanHuguesRobert/cogentia/issues/195).
Ce document prolonge [Corpus situés et agents personnels](situated_corpus_navigation.md).
Il s'agit d'une proposition de design, non d'une nouvelle politique
d'autorité ni d'une implémentation déployée.

## Observation réelle et problème

Le 28 décembre 2026 à 15:05:27 UTC, un Reality Test volontaire a
sollicité le pilote de synthèse Cloudflare résident alors inactif.
Il a obtenu cinq pistes documentaires, HTTP 200, en 52 ms côté serveur,
sans inférence. Observation Guide
`838736b4-3074-48f1-b242-ff7eb474c09c`, raison
`guide_resident_not_enabled`. Origine du test documentée dans
le reçu CPS #88 `eac043aee90d5e8adc90`.

À 20:11:53 UTC, la lecture réelle de /guide/health indique toujours
degraded_observed, un seul traitement dans la fenêtre retenue de 24 h,
et ce même résultat. ONA remonte encore la dégradation. Ce constat est
correct comme historique, mais n'établit ni incident spontané d'un
lecteur ni panne actuelle. Une nouvelle interrogation du même
historique ne constitue pas un nouvel échec. La sonde sémantique
rapporte également ok=true avec semantic_retrieval=unknown ; les
compteurs de catégories absentes remontent null malgré une fenêtre
observée. Ce sont deux défauts de projection à traiter FBF.

## Acquis à réutiliser

- Guide : journal système et identifiant de traitement début/fin ;
  projection bornée 24 h, distinction entre réponse documentaire et
  synthèse candidate, référence de consommation COP si disponible.
- Operium lib/node-agent/whatsapp-health.js : une observation de
  connexion seule ne suffit pas ; acquittement serveur frais et
  invocation courante sont nécessaires. Le probe-worker compare
  les états et écrit health.whatsapp_transition dans event_log.
- Operium lib/node-agent/homeostasis.js : journalisation des transitions
  matérielles plutôt que chaque échantillon inchangé.
- Operium lib/node-agent/ci-anomalies.js : faits durables COP dans la
  base ONA existante, identité déterministe, transaction et projection,
  pas de fermeture déduite d'une disparition. Le modèle CI est une
  meilleure base de persistance que probe_history (500 lignes au
  maximum, TTL 7 jours) ou event_log (TTL).
- Sleep Cycle : phases bornées, reçus, mesures CPU et contrôle de
  disponibilité ; review queue et paquets existants. La queue de
  revue documentaire n'est pas à transformer en registre générique
  de pannes. Réutiliser plutôt la projection FBF existante d'ONA
  et les paquets cognitifs propriétaires ; ne pas ouvrir un ticket
  par échantillon.

## Quatre dimensions indépendantes

1. Disponibilité du transport : joignable, indisponible, inconnu.
2. Effectivité par capacité attendue : attestée, dégradée, inconnue.
3. Fraîcheur et couverture : preuve fraîche, ancienne, absente,
   observation partielle ou indisponible.
4. Situation opérationnelle : aucun incident connu, à examiner,
   incident ouvert, rétablissement attesté, ou résolution de cause
   distinctement vérifiée.

La quatrième dimension est une projection de faits et décisions
durables, non une traduction mécanique du booléen HTTP.
Un service peut rendre une orientation documentaire utile, manquer
de capacité d'inférence et ne présenter aucun défaut logiciel.
Une attente de disponibilité est liée au profil, à la capacité et
à la politique effective : un pilote non activé ne doit pas être
traité comme un service engagé à fournir cette capacité.
À l'inverse, une capacité attendue mais désactivée peut justifier
un incident de configuration.

Une synthèse candidate valide structurellement atteste une capacité
d'inférence pour le traitement considéré, pas sa fidélité sémantique
universelle. Cache, orientation documentaire et inférence fraîche
restent distincts.

## Origine, intention et résultat attendu

La seule distinction test/production est insuffisante. Un test
délibérément négatif peut réussir en obtenant le refus attendu.
Un test nominal qui échoue peut au contraire être la première preuve
d'une dégradation réelle. Un test nominal qui réussit peut attester
un rétablissement, s'il exerce la même capacité pertinente dans le
périmètre et la configuration en cause.

Associer à l'observation une origine et une attente qualifiées :
trafic ordinaire, test nominal, test de dégradation attendue,
ou origine non attestée. Conserver le résultat réellement observé,
et séparément l'écart à l'attente. Ne pas prendre un champ arbitraire
fourni par un visiteur pour une attestation de test ; cela permettrait
de soustraire ses requêtes à l'observation. Utiliser le canal local
de test ou le reçu COP de l'acte déjà authentifié, en le corrélant
à l'identifiant exact du traitement. Aucune nouvelle clé de
ratification ni procédure humaine par test.

Pour le test historique cité ci-dessus, rattacher une annotation
d'évidence à cet identifiant et au reçu existant, sans réécrire
les événements originaux. Les autres observations historiques
sans origine vérifiable restent non qualifiées. Ne pas rétroactivement
inventer leur provenance.

## Identité et transitions

L'identité d'une capacité n'est pas l'identité d'une requête.
Premier périmètre : nœud/service/profil/capacité attendue/politique
applicable. Pour les Guides, distinguer au minimum orientation,
retrieval sémantique et synthèse ; conserver fournisseur/modèle/route
en preuves, et ne segmenter les incidents par eux que lorsqu'ils
désignent des capacités effectivement différentes.

Une observation doit garder une identité stable de fait, sa date
d'effet (non celle du poll), sa provenance, son périmètre, sa
classification et sa relation au résultat attendu. Les répétitions
du même fait sont idempotentes. Les nouveaux faits concordants
enrichissent le même épisode ; une nouvelle cause observée peut
justifier un dossier distinct après diagnostic, mais ne doit pas
automatiquement créer une nouvelle panne globale.

Règles de transition proposées :

| Évidence nouvelle | Conséquence |
|---|---|
| Absence de preuve, lecture interrompue, historique partiel | Observation inconnue/partielle ; ne pas effacer l'incident antérieur. |
| Test de dégradation conforme à son attente | Test réussi ; pas d'incident de service par ce seul fait. |
| Premier écart avéré à une capacité attendue | Dossier à examiner, éventuellement ouverture immédiate selon la gravité. |
| Nouvel écart concordant | Enrichissement de l'épisode existant ; escalade selon impact et politique. |
| Même fait relu | Aucun nouvel incident, aucun nouveau compteur d'occurrence. |
| Preuve positive plus récente dans le même périmètre | Rétablissement observé de la capacité ; conserver la cause et sa résolution distinctes. |
| Preuve positive antérieure, cache ou autre profil | Ne clôt pas l'épisode. |
| Expiration de la fenêtre statistique ou silence | La fraîcheur diminue ; aucun rétablissement déduit. |
| Écart après rétablissement | Nouvelle occurrence liée à l'incident précédent. |

Les seuils d'escalade et fenêtres de fraîcheur sont des paramètres
liés à la nature de la capacité, non une constante arbitraire commune.
Une capacité à trafic passif peut rester non attestée faute de
demande ; ne pas générer d'inférences pour remplir un indicateur.
Les sondes actives de qualification s'inscrivent dans les budgets
et les mandats existants.

Le quota effectivement atteint, un refus conforme au mandat, une
configuration incorrecte, un échec fournisseur, une candidate
invalide et une panne de l'observateur appellent des réponses
différentes. Le diagnostic peut réviser une classification initiale
sans altérer les preuves. Une panne de l'observateur n'est pas
une panne de la capacité observée.

## Persistance et projection

Garder les traces détaillées dans les journaux existants et
transmettre à ONA un petit flux d'évidences qualifiées, borné,
avec identifiants et ordre de source stables ; le résumé 24 h
seul est insuffisant pour les transitions. Examiner d'abord une
projection enrichie avec références d'événements et continuité
de lecture ; si un flux paginé est nécessaire, utiliser les
interfaces locales existantes. Un trou ou un dépassement de
couverture est explicite, pas assimilé à un acquittement.

Réutiliser la table cop_events d'ONA pour les faits d'incident
et transitions durables, suivant le précédent CI. Les identifiants
des événements doivent dériver de la capacité, de la preuve
et de la transition, non de l'heure du poll. Dans une transaction,
append idempotent et projection du dernier épisode ; détecter
les conflits de même identité et contenu différent plutôt que
les ignorer. Vérifier la reprise après interruption, ordre
des observations, preuves tardives et rejeu. Aucun nouveau
magasin d'incidents ou ledger de dépense.

La Nasa, /node/fbf et le Sleep Cycle doivent lire les mêmes
faits et épisodes. Exposer séparément statistiques d'activité,
dernière preuve pertinente, fraîcheur et état de l'incident.
La lecture d'un reçu ne donne aucune autorité supplémentaire.
Les compteurs absents dans une fenêtre effectivement observée
peuvent valoir zéro dans cette fenêtre retenue ; sans observation
ni lecture valide, null. Le coût natif non mesuré reste null.

## Boucle de régulation

Observer -> qualifier -> corriger -> vérifier -> réconcilier.

Les règles déterministes identifient les écarts et regroupent
les épisodes, sans Judgment ni nouvelle inférence. John peut
reprendre les cas nouveaux ou matériellement modifiés au cours
de ses travaux FBF, ou lors d'une phase bornée du Sleep Cycle,
avec les mécanismes de réveil existants si l'urgence le justifie.
Le paquet propriétaire reçoit la preuve et l'identité de
l'incident, pas une copie de tout le journal.

Un diagnostic plus complexe peut mobiliser du Judgment si les
ressources et le mandat le permettent. La correction est un Acte
distinct. John choisit et effectue les corrections couvertes par
son mandat ; pas d'approbation par opération à l'intérieur du
périmètre déjà confié. Une capacité supplémentaire ou un acte
hors mandat ne se déduit jamais d'une anomalie. La correction
peut être technique, une réallocation autorisée, une attente
jusqu'au renouvellement du quota, ou une amélioration
documentaire. Aucun redémarrage aveugle déclenché par un poll.

La preuve de rétablissement doit vérifier la capacité visée
dans le Réel. Vérifier ensuite l'effet de la correction et
conserver le lien entre preuve initiale, Acte, version chargée
et nouvelle preuve. Une reprise du fournisseur peut rétablir
le service sans que la cause profonde ait été supprimée :
rétablissement et résolution technique sont distincts.

## Incréments proposés et critères

1. FBF de l'observation : inconnue != ok, zéro conditionnel à
   une fenêtre observée, provenance des tests, annotation du
   Reality Test historique exact. Tester la non-usurpation par
   un champ public et le maintien du diagnostic historique.
2. Projecteur pur des transitions avec fixtures : rejeu du même
   échec, cinq échecs distincts, cache, test négatif conforme,
   test nominal échoué, preuve tardive, rétablissement plus
   récent, récidive, nouveau profil, silence et couverture
   partielle. Vérifier qu'aucune inférence ni effet n'est requis.
3. Raccorder le projecteur à ONA et à son journal COP existant,
   d'abord en report-only puis écriture des faits qualifiés ;
   comparer à la production, qualification après restart.
4. Projeter les épisodes dans La Nasa et /node/fbf ; vérifier
   l'interface authentifiée et distinguer la santé du Guide
   de la capacité du fournisseur.
5. Intégrer la revue FBF au Sleep Cycle avec phase bornée,
   déduplication et reprise du paquet existant ; mesurer
   le coût CPU/mur et la quantité réelle de travail évitée.
   Un premier cas réel doit parcourir correction et preuve
   de rétablissement avant généralisation à WhatsApp et
   autres capacités.

Au moment de l'étude, seuls les mécanismes d'observation et
la projection historique du Guide sont déployés et vérifiés.
Les transitions d'incident, l'annotation qualifiée du test,
la correction autonome et leur raccordement au Sleep Cycle
ne sont pas encore implémentés. Aucun test de consommation
d'inférence ni changement de configuration n'est nécessaire
pour cette étude.

## Premier incrément qualifié — 29 décembre 2026

Le journal d'origine a été relu, sans modification. La qualification
rétrospective du seul Reality Test connu est rattachée à l'identifiant
exact, à la date, au profil, au résultat et au motif constatés, ainsi
qu'au reçu CPS eac043aee90d5e8adc90. Les traces historiques demeurent
inchangées. Le projecteur conserve `state: degraded_observed` comme
statistique historique et produit séparément `assessment:
expected_test_only` lorsque les seuls traitements observés sont des tests
négatifs conformes, sans traitement incomplet ni couverture partielle.
Les autres observations restent d'origine non qualifiée, même si une
requête publique prétend être un test. Aucun incident ni rétablissement
n'est déduit de cette annotation.

La réponse HTTP fournit maintenant un identifiant généré par le serveur,
`X-Guide-Observation-Id`, pour rattacher une preuve ultérieure à un
traitement exact. Cette corrélation n'est ni une authentification ni une
attribution de test. L'annotation historique unique est explicite dans
le projecteur ; le flux généralisé d'attribution via le canal mandaté et
les reçus COP reste à développer lors du prochain incrément.

Les compteurs de catégories absentes valent zéro dans une fenêtre
contenant au moins un traitement terminal observé ; en l'absence de
traitement, leur valeur reste inconnue. La mesure native reste null
sans reçu mesuré. ONA sépare l'état historique de l'évaluation,
présente les tests conformes comme neutres pour le score de santé, et
ne classe plus la recherche sémantique inconnue en réussite. Le
tableau FractaNet et la projection La Nasa préservent cette distinction,
ainsi que la date de la preuve réelle, distincte de la date du poll.

Relecture réelle, 29 décembre 10:43:34 UTC : 1 traitement, 1 test de
dégradation conforme, 0 synthèse candidate, 0 traitement non qualifié,
aucune consommation native mesurée ; état historique degraded_observed,
évaluation expected_test_only. Aucun nouvel appel d'inférence.
Tests unitaires, suite HTTP isolée y compris une prétention de test
fournie par le client (ignorée), suite ONA et projection La Nasa
qualifiés. Il s'agit de relecture avec le nouveau code local, pas d'une
preuve de déploiement. Les transitions persistantes et les épisodes
FBF restent le prochain incrément.

## Deuxième incrément — projecteur pur d'épisodes, 29 décembre 2026

Operium `lib/node-agent/capability-episodes.js` réalise maintenant la
projection déterministe `operium.capability-episodes/v1`. Son entrée
est un ensemble de faits déjà qualifiés
(`operium.capability-evidence/v1`), fourni par un adaptateur de confiance :
identité du fait, date de l'effet, nœud/service/profil/capacité/politique,
origine, attente, résultat, motif et référence de preuve. Le projecteur
ne constitue pas un authentificateur de ces preuves. Aucun champ
visiteur n'est utilisé pour les qualifier.

Le résultat expose les épisodes, leurs occurrences distinctes, la
première et dernière preuve négative, la preuve positive de
rétablissement, les liens de récidive et les faits à examiner.
L'identité du fait est stable et distincte de celle de l'épisode ;
les répétitions sont dédupliquées, les conflits de même identifiant
refusés explicitement. Les faits sont triés par date effective,
non par ordre d'arrivée. Si une preuve tardive change le premier
échec de l'épisode, son identifiant dérivé change : le futur
raccordement persistant devra réconcilier cet ancrage et les liens
de reprise, et non ouvrir silencieusement un deuxième dossier.

Un échec sous attente nominale ouvre ou enrichit un épisode. Un
test négatif ne correspond à son attente que si le motif attendu
correspond également. Un test non conforme ou une attente inconnue
est à examiner ; ni l'un ni l'autre ne fabrique à lui seul un
incident de service. Un refus classé comme tel par l'adaptateur
n'atteste pas une dégradation de la capacité ; l'adaptateur devra
distinguer refus conforme et défaut effectif de capacité. Une
preuve positive qualifiée et strictement ultérieure dans le même
périmètre rétablit l'épisode, sans démontrer la résolution de sa
cause. Des preuves contradictoires simultanées sont à examiner
et ne permettent pas d'inventer leur ordre. Cache, silence,
absence de données et changement de profil/politique ne clôturent
pas l'épisode.

La couverture (complete/partial/unknown) accompagne la projection.
Pour cette première tranche, l'appelant doit fournir l'ensemble
des faits retenus, y compris les faits des épisodes ouverts :
une fenêtre glissante de 24 h seule ne constitue pas un historique
suffisant. Un ensemble vide ne prouve aucune capacité nominale.
Aucune IO, horloge implicite, inférence, persistance ou correction
n'est effectuée par ce projecteur.

Qualification : 10 tests dédiés, ajoutés à la suite Operium
habituelle, et 6 tests de non-régression CI/homéostasie. Une
première exécution combinée a été interrompue au test homéostasie ;
relancé isolément, ce groupe passe 3/3, et les 13 autres tests
passent ensemble. Relecture report-only de l'événement historique
838736b4-3074-48f1-b242-ff7eb474c09c issu du journal réel, par
l'adaptateur explicite de qualification déjà établi : un test
négatif conforme, zéro épisode ouvert, zéro fait à examiner,
capacité non attestée, couverture partielle (un événement ciblé).
Ce n'est pas une affirmation d'absence d'incidents dans toute
la production. Aucun nouvel appel Guide ni IA.

Reste à généraliser l'attribution et l'admission des faits, à les
persister dans les cop_events d'ONA avec réconciliation des ancrages
lors d'arrivées tardives, puis à projeter les épisodes dans /node/fbf,
La Nasa et le Sleep Cycle. Le projecteur pur n'est pas encore
appelé par le worker résident.

## Troisième incrément — mémoire des épisodes, 29 décembre 2026

Le module Operium `lib/node-agent/capability-episode-memory.js`
réutilise la table `cop_events` existante. Il y inscrit deux catégories
de faits : `fbf.capability.evidence.v1` (preuve qualifiée immuable) et
`fbf.capability.reconciliation.v1` (conséquences de l'admission d'un
lot sur la projection). Aucun nouveau registre ni migration SQL.
Le projecteur pur reste l'unique définition des épisodes.

`previewCapabilityEvidence` calcule le même plan en lecture seule.
`recordCapabilityEvidence` admet le lot et sa réconciliation dans
une seule transaction SQLite BEGIN IMMEDIATE. L'identité de la preuve
est dérivée de son ID stable, le contenu canonique est comparé en cas
de rejeu. Un conflit d'identité ou une erreur d'écriture annule tout
le lot. Le rejeu exact et le lot vide n'ajoutent rien, indépendamment
de l'heure du poll. `projectStoredCapabilityEpisodes` reconstruit les
épisodes à partir des preuves retenues, y compris les anciens faits
des épisodes ouverts. L'expiration des journaux chauds d'ONA ne
supprime pas ces faits.

La réconciliation s'appuie sur les identifiants de preuves négatives
communes aux projections précédente et nouvelle, plutôt que sur
le premier échec chronologique seul. Trois cas ont été vérifiés :
réancrage par un échec antérieur, scission par une preuve positive
tardive, fusion par une preuve négative simultanée contredisant un
rétablissement précédemment déduit. Les anciennes références
demeurent lisibles dans les événements de réconciliation.
`readCapabilityEpisodeRelations` retourne les relations historiques
d'une référence. Une scission n'est pas assimilée à une redirection
unique : le consommateur FBF doit réconcilier explicitement son travail
avec les preuves qui le justifient. Une fusion conserve les références
aux épisodes précédents. Aucun travail FBF n'est encore créé ou déplacé.

La lecture bornée (20 000 preuves retenues maximum, lots de 256)
refuse explicitement un dépassement plutôt que de tronquer l'histoire
et de fabriquer une clôture. Ce sont des bornes du pilote, pas une
politique de rétention définitive ; un futur maintien devra préserver
les preuves uniques et les liens durables. La couverture est une
propriété explicite de la lecture fournie par l'adaptateur, inconnue
par défaut ; elle n'est pas déduite du nombre de faits mémorisés.

Qualification : six tests de persistance et réconciliation, dix
tests du projecteur et trois tests de non-régression CI (19/19).
Redémarrage SQLite, balayage TTL, rejeu, lot conflictuel et panne
d'écriture injectée ont été vérifiés. La preuve réelle du Reality
Test historique du 28 décembre a été relue depuis journald, qualifiée
par le projecteur Guide existant et importée dans une base ONA
temporaire. Après réouverture : une preuve, un test conforme, zéro
épisode, zéro fait à examiner, synthèse non attestée ; deux
événements COP (preuve et réconciliation), zéro ajout au rejeu.
Couverture partielle du seul événement ciblé. La base temporaire a
été retirée après qualification. Le journal de production n'a pas
été modifié.

Reste à raccorder le flux de preuves qualifiées au worker résident,
avec continuité et couverture explicites, et à généraliser la
provenance des tests. La projection /node/fbf, La Nasa et la reprise
Sleep Cycle exploiteront ensuite ces mêmes épisodes. Pas de nouvelle
autorité, de correction autonome ni de consommation d'inférence
dans cet incrément.

## Quatrième incrément — flux local des preuves vers ONA

Le Guide inscrit maintenant, sur les nouvelles observations, la
politique du chemin réellement sélectionné par le serveur et son
attente de service. Le pilote explicitement demandé mais désactivé
est not_expected ; les voies de synthèse configurées ont une attente
nominale. Les anciens faits sans politique restent non qualifiés sur
ce point, hors attribution historique exacte déjà attestée. Le code
`qualifyGuideCapabilityFact` réutilise cette attribution canonique ;
il ignore toute prétention de provenance fournie par le visiteur.
Un résultat documentaire dû à l'absence de sources ou à
l'indisponibilité du retrieval, une interruption de livraison ou
un refus ne sont pas assimilés à une preuve d'échec d'inférence.
L'attribution généralisée des futurs Reality Tests par reçu mandaté
reste à faire ; leur origine est sinon non qualifiée.

Operium `lib/node-agent/guide-evidence-reader.js` lit directement
le journal système de mcp-cogentia.service sur le même nœud.
Il utilise une page bornée de 256 lignes, une ligne supplémentaire
pour signaler la suite, et un curseur journald inclusif dont
l'identité doit correspondre exactement à l'ancre précédente.
Il ne s'appuie ni sur la statistique 24 h, ni sur l'heure du poll.
L'amorçage depuis le journal retenu et les pages suivantes restent
de couverture partielle : la complétude depuis l'origine du service
n'est pas démontrée. Un curseur disparu ou une lecture invalide
ne fait pas avancer le point de reprise ; le traitement d'une
discontinuité réelle reste un prochain incrément.

Le curseur validé est mémorisé dans le même journal COP d'ONA,
kind `fbf.guide.evidence.cursor.v1`, après la transaction des
preuves et réconciliations. Une interruption entre les deux
transactions provoque seulement un rejeu idempotent ; le curseur
ne peut pas régresser silencieusement (comparaison avec l'ancre
précédente). Un début de traitement sans résultat terminal n'est
pas converti en preuve d'échec. Pas d'appel d'inférence.

Le worker résident réutilise sa cadence existante et le Guide
local configuré sur 127.0.0.1:8791. Mode preview par défaut,
record sur configuration `ONA_GUIDE_EVIDENCE_MODE=record`, off
pour désactiver. La prévisualisation n'écrit ni preuve ni curseur ;
le résultat agrégé figure dans la trace de cycle existante. Les
défauts de lecture sont distingués des dégradations de synthèse.
Aucun nouveau service, scheduler, endpoint d'admission ou clé.

Qualification : 21 tests Operium (5 lecteur/worker, 6 mémoire,
10 projecteur), suite ONA status et 5 tests qualification Guide,
suite HTTP JSON/SSE. Le journal réel retenu contenait deux lignes
du Reality Test historique ; sur une SQLite de qualification en
mémoire, preview ne crée rien, record crée une preuve, une
réconciliation et un curseur ; le poll suivant reprend exactement
à l'ancre et ne crée rien. Un test conforme, zéro épisode, zéro
revue, aucune preuve de synthèse nominale. L'intégration en
production doit être vérifiée séparément du test isolé.

## Cinquième incrément — éviter le Judgment redondant lors du retrieval

Le 31 décembre, la relecture des huit traitements terminaux retenus
montre quatre interruptions FractaVolta entre 7978 et 7999 ms,
trois synthèses candidates pour Musée, Cogentia et School (21,5 à
29 secondes), et le Reality Test négatif connu. Aucun lien direct
avec un appelant précis n'a été établi pour les interruptions.
Deux chemins John (draft.js et guide-step-capability.js) demandent
cependant une synthèse Guide avec une limite par défaut de 8000 ms,
avant leur propre Judgment. C'est un défaut indépendant de la
qualification causale des quatre interruptions.

La route existante /guide/chat accepte désormais la demande explicite
synthesis_policy=documentary_only. Elle réutilise le pack public
keyword ou le lecteur local de manifeste et le format des pistes
attribuées. Aucun appel de planification, embedding, chat ou
recherche web dans ce mode. Les extraits sont aussi retournés sous
context.excerpts, le contrat déjà consommé par John. Ce dernier
sélectionne ce mode pour ses recherches ne demandant pas de
vérification web actuelle ; le comportement des demandes de web
est inchangé à ce stade. Le Guide conversationnel existant conserve
son comportement. Le résultat documentary_retrieval est distinct
du documentary_fallback, sans avertissement de panne du chat.
L'observation de la politique documentary-only classe l'attente de
synthèse not_expected ; elle ne constitue ni une panne de synthèse
ni une preuve de rétablissement de celle-ci.

Qualification : six tests d'observation, trois tests du loop Guide
de John, neuf tests du contrat de réponse de John, suite HTTP
complète (29 batches), avec assertion d'absence de nouveaux appels
aux fournisseurs et au planificateur sur le nouveau chemin.
Tests isolés, aucun nouvel appel d'inférence réel ni message
WhatsApp. La latence en production et la causalité historique
des interruptions ne sont pas encore qualifiées.

Au 31 décembre à 18:39 UTC, l'activation d'ONA reste différée par
source_sync_blocked sur Cogentia (brouillon concurrent
research/sprints/weekly_digest_2026-W53.md). Il n'a pas été modifié.
Le Mandat du pilote FractaVolta avait été vérifié effectif lors de
l'audit de 11:30 UTC, mais le fournisseur Cloudflare résident
restait non chargé. Ne pas refaire la ratification. Reprendre par
convergence ONA, lecture des preuves réelles, qualification du
nouveau chemin documentaire en production et activation sélective
de la synthèse. Ne pas activer un mode global qui désactive les
autres Guides.

---
title: "Code Vivant (Living Code)"
subtitle: "De la livraison de versions à la convergence opérationnelle de main"
author: Jean Hugues Noël Robert, baron Mariani
affiliation: Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica
date: '2026-12-22'
last_modified_at: '2026-12-31'
version: '0.4'
status: "working-paper — décision de principe adoptée ; migration à qualifier"
license: CC BY-SA 4.0
language: fr
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/living_code.md
document_role: source
document_kind: method-note
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
ai_assisted_by:
  - ChatGPT GPT-6.2
provenance:
  origin_type: repository
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: '33076c8750608a3962be4672d098b345d06493bc'
  origin_date: '2026-12-22'
  derived_from:
    - instructions/AGENTS.policy-engineering.md
    - research/optimistic_mainline_governance.md
review:
  status: unreviewed
  reviewed_by: []
---

# Code Vivant (Living Code)

> Le logiciel opérationnel est le code de main. Le déploiement est la convergence de ses consommateurs vers ce code.

## 1. Objet et décision

Le 22 décembre 2026, le Principal choisit de généraliser en Mode Super Agile
le principe Live Code du 4 décembre : exécuter main, et jamais une autre
version choisie comme logiciel opérationnel. Les autres états du code sont
réservés aux tests de développement local. Il souligne qu'il est l'unique
développeur humain de son écosystème : les agents qui coopèrent avec lui
doivent réduire la complexité de coordination, et non importer les cérémonies
d'une organisation de grande taille sans besoin constaté.

Le Code Vivant prolonge le [Corpus Vivant](cogentia_commons_living_corpus.md),
la [gouvernance optimiste de main](optimistic_mainline_governance.md) et
la sobriété sémantique. La décision normative est déjà inscrite dans
[la politique Super Agile](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests).
Ce document en expose le modèle et une proposition d'implémentation progressive ;
il ne crée pas de nouveau mandat. Les résultats opérationnels restent du ressort
d'Operium.

## 2. Invariants et conséquences

- Une seule ligne canonique d'évolution par dépôt : main. Un dépôt historique
  dont la branche canonique s'appelle autrement est une divergence à
  réconcilier, pas une invitation à renommer à l'aveugle ses interfaces externes.
- Une seule version opérationnelle désirée par composant : son main courant.
  L'historique Git permet d'examiner les états antérieurs, non de les maintenir
  comme menu de versions à déployer.
- Éditer et tester localement, intégrer par petits commits sur main, propager,
  observer le résultat, corriger en avançant. Pas de rollback automatique.
- Exécuter depuis les checkouts canoniques par défaut ; ne construire que les
  dérivés réellement nécessaires (dépendances installées, compilation,
  génération, distribution imposée par un environnement).
- Éliminer la duplication de code et de dépendances, les copies de secours
  reproductibles, les redémarrages et reconstructions sans effet utile.
- Préserver les données uniques, les preuves, les travaux en cours et les
  frontières d'autorité effectivement nécessaires.

**Clarification du Principal, 31 décembre 2026.** Aucune nouvelle branche
non canonique sur GitHub en Mode Super Agile. Les Feature Flags sont le moyen
privilégié de remonter tôt sur main des fonctionnalités incomplètes ou
expérimentales sans les activer nécessairement. Une branche exceptionnellement
nécessaire reste locale à Fracta2, sans push ni exposition publique ; après
réussite des tests pertinents pour l'intégration, intégrer dans main, publier
main, converger et retirer la branche devenue inutile. Les branches distantes
préexistantes sont à réconcilier sans perdre leurs acquis uniques. La
[politique Engineering](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests)
porte la règle opérationnelle ; ni nouveau système de flags ni cycle de
livraison indépendant.

La branche main désigne la source désirée, non une promesse que tous les
processus distribués changent simultanément. Une divergence observée est une
obligation de convergence ou de correction, non une version alternative
légitime. Ce régime vaut pour les composants que nous gouvernons ; il ne
modifie pas unilatéralement les engagements pris auprès de tiers.

## 3. Identités : source, entrées, exécution

Pour un composant C sur un nœud N, distinguer :

| Identité | Signification |
|---|---|
| Source désirée | Référence canonique main et SHA observé côté source |
| Source locale | Branche, HEAD et état réel du checkout |
| Entrées effectives | Code, dépendances, configuration, ressources et documents effectivement consommés |
| Exécution observée | Identité chargée par le processus, PID ou équivalent, état de santé et preuve fonctionnelle |

L'identité des entrées peut être représentée par un digest déterministe de
leur fermeture pertinente, sans inventer un nouveau numéro de version
choisissable. Un commit documentaire peut changer la source désirée et les
connaissances accessibles sans changer les entrées chargées au démarrage
d'un processus. Les Skills, prompts, politiques et données peuvent au
contraire être des entrées effectives. La classification se fonde sur leur
consommation, non sur leur extension de fichier.

Un processus ne devient pas automatiquement à jour parce que Git l'est.
Le contrôle d'identité doit distinguer modules déjà chargés, lectures
dynamiques et artefacts générés. Les reçus identifient les SHA effectivement
observés, sans imposer leur conservation sous forme de copies exécutables.

### 3.1. Une source, plusieurs matérialisations — clarification du 26 décembre 2026

La version canonique du code et la configuration effective de son exécution
sont deux dimensions indépendantes. Une même révision de main peut produire
un moteur instrumenté, un moteur rapide ou un moteur expérimental, ou
permettre plusieurs comportements configurables du même service. Il ne
s'agit ni de branches concurrentes ni de versions historiques à maintenir.
Ne conserver que les matérialisations répondant à un besoin réel.

Distinguer, pour une capacité, sa présence dans la source, son inclusion dans
l'artefact exécutable, son activation effective, sa qualification et son
cycle de vie. Un flag peut être une constante de compilation, un choix au
démarrage, une condition de compilation d'un consommateur ou une variable
d'exécution. Sa mutabilité et sa portée dépendent de la matérialisation.
Une demande de configuration n'est pas une preuve d'activation.

Inox fournit un cas concret : les flags C++ sont consultables par
`--features` et dans le langage lui-même ; une compilation Inox peut
écarter une branche source avant de produire le code. En revanche, les
modes de diagnostic peuvent rester modifiables dans certaines
matérialisations et être constants dans d'autres. La sélection doit être
effectuée à la frontière la plus précoce compatible avec le dynamisme utile,
sans ajouter de tests à chaque opération ordinaire.

Le reçu de qualification doit permettre de retrouver les conditions
effectivement observées lorsqu'elles influent sur le résultat. Deux
exécutions du même SHA avec des flags différents ne sont pas nécessairement
équivalentes. Les anciennes branches de code devenues inutiles disparaissent
par correction en avant ; un flag temporaire est rattaché à un travail
existant et cesse d'être nécessaire à son adoption ou sa mise en sommeil.
Un mode durable, tel que le diagnostic, n'a pas cette obligation de retrait.

La pratique rejoint le [Trunk-Based Development](https://trunkbaseddevelopment.com/feature-flags/),
la distinction entre flags transitoires et durables de [Pete Hodgson](https://martinfowler.com/articles/feature-toggles.html)
et le cycle de vie des extensions du langage [Erlang/OTP](https://www.erlang.org/eeps/eep-0060).
Le module [erl_features](https://www.erlang.org/doc/apps/stdlib/erl_features.html)
illustre notamment l'intérêt de distinguer les fonctionnalités connues,
configurables, activées et utilisées lors d'une compilation. Nous reprenons
ces distinctions là où elles ont une valeur effective, sans imposer leur
architecture ni un service central de configuration.

Voir la [politique Super Agile](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests)
et [le retour d'expérience Inox](https://github.com/JeanHuguesRobert/Inox/blob/master/research/inox-logical-control.md#fixbugsfirst-previous-fast-state-and-related-feature-practices-2026-12-26).
Cette clarification ne crée pas de nouveau composant ni de protocole de
reçus ; elle s'applique progressivement aux surfaces de configuration et
d'observation existantes.

### 3.2. Tester largement et souvent — décision du 26 décembre 2026

Le Principal privilégie les tests d'intégration : un petit programme
de test peut mobiliser beaucoup de code réel et vérifier la coopération
de nombreux composants. Leur rendement doit être apprécié au regard
des régressions effectivement détectables et du coût total d'écriture,
d'exécution et de maintenance des tests, plutôt que de leur nombre
ou de la seule couverture de code.

La fréquence des tests est déterminante. Lorsque les modifications sont
petites et les tests fréquents, l'intervalle entre le dernier succès et
le premier échec est étroit. Cette proximité facilite la localisation
des régressions et compense en partie la moindre granularité diagnostique
des tests d'intégration. Réduire leur latence et leur coût de préparation
est donc un investissement dans la rapidité de la boucle Super Agile.

Tester les comportements observables avec des composants réels permet
aussi de préserver la liberté de refactorisation. Un test lié à une
décomposition interne contingente risque de rendre le code plus coûteux
à faire évoluer. Les tests unitaires ciblés restent utiles pour reproduire
un défaut, qualifier un cas limite ou isoler un mécanisme difficilement
observable. Les tests de propriétés, différentiels et de performances
complètent cette démarche selon leur utilité effective. Il ne s'agit
ni d'interdire une catégorie de tests ni d'imposer une pyramide ou un
objectif universel de couverture.

> Tester largement, tester souvent, tester peu de choses artificiellement isolées.

Les tests d'intégration ne remplacent pas la confrontation à la Réalité
du consommateur opérationnel. Voir la [politique Super Agile](../instructions/AGENTS.policy-engineering.md#super-agile--forward-only-development-live-reality-tests).

### Le cas des modifications locales

Un checkout modifiable ne garantit pas à lui seul que le code exécuté
correspond à un commit. Les tests de développement peuvent porter sur du
code non commité ; le service opérationnel ne doit pas consommer ces
modifications par accident (imports différés, fichiers relus à chaud).
Identifier les surfaces d'exécution et de lecture dynamique. Employer
le contrôle le plus léger qui rende la distinction effective : petits
commits, séquencement de l'édition et du rechargement, processus de test
local quand nécessaire, vérification des entrées pertinentes et trace.
Si une frontière indépendante impose une projection vérifiée de main,
conserver cette frontière et rendre sa convergence observable ; pas de
copie historique conservée pour rollback.

## 4. Virtual Monorepo : un écosystème, des dépôts distincts

Cogentia, Inseme, Operium, Inox et les autres composants sous notre
gouvernance forment un graphe de dépendances. Leur cohérence logique ne
suppose pas leur fusion physique, ni une nouvelle administration centrale.

Appliquer progressivement One-Version et Live at Head à nos dépendances
internes : un consommateur ne choisit pas une ancienne version d'un
composant pour éviter de corriger un contrat. Lorsqu'une évolution change
un contrat, son auteur contribue aussi à la correction des consommateurs
concernés. Tester les interfaces réelles et maintenir des changements
suffisamment petits pour diagnostiquer rapidement leurs effets.

Un vecteur de SHA des dépôts observés ensemble est une trace de cohérence,
pas une nouvelle branche de release. Pendant la migration, les pins internes
existants restent des obligations de réconciliation à traiter avec leurs
consommateurs, pas des versions à pérenniser. Plusieurs dépôts n'offrent
pas spontanément de commit atomique commun : préparer les évolutions
transversales par étapes compatibles lorsque nécessaire, puis retirer
le contrat transitoire dès que ses consommateurs ont convergé.

Les dépendances externes, dont nous ne gouvernons pas main, conservent
leurs lockfiles, vérifications et mises à jour explicites. Le Code Vivant
n'est pas une prescription d'installer aveuglément le dernier commit de
tous les projets tiers.

## 5. Convergence, pas fabrication de releases

Réutiliser le cycle existant Operium Node Agent (ONA), son catalogue,
ses jobs, ses observations et ses reçus. La NASA projette l'état de
convergence ; les COP portent les obligations et les jugements de
réparation. Aucun nouveau scheduler ni registre parallèle.

Boucle cible :

1. Observer source canonique, état local et processus effectif.
2. Réconcilier les contributions et avancer le checkout sans écraser un WIP.
3. Déterminer les entrées affectées et les consommateurs correspondants.
4. Mettre à jour uniquement les ressources dérivées nécessaires, par les
   outils existants et leurs locks ; effectuer les tests ciblés utiles.
5. Recharger ou redémarrer seulement les consommateurs dont les entrées
   chargées ont changé, par la voie autorisée ; réconcilier la documentation
   lue dynamiquement selon son contrat propre.
6. Observer l'effet réel (identité chargée, santé, test fonctionnel).
   En cas de défaut, rendre l'échec visible et corriger sur main.
7. Retirer les artefacts devenus inutiles après réconciliation des
   références et des données uniques.

Une indisponibilité du dépôt distant n'autorise pas une sélection de version
historique : continuer l'état effectif lorsque possible, signaler la fraîcheur
inconnue et reprendre la convergence. Une modification concurrente ou un
échec de test entraîne une réconciliation ciblée, pas une prolifération de
branches, clones ou releases.

### 5.1. Le déploiement comme interruption volontaire — orientation du Principal, 2026-12-22

Le Principal explicite son inspiration Erlang/OTP : puisque le système doit
savoir redémarrer après un crash, une actualisation du code peut se matérialiser
par une interruption volontaire suivie du même mécanisme de reprise.
Le déploiement devient ainsi un exercice ordinaire de résilience.

Distinguer la cause et l'intention de l'interruption (panne ou actualisation
autorisée), non multiplier les mécanismes de reconstruction. Un arrêt normal
peut faciliter la continuité, mais la sûreté de la reprise ne doit pas dépendre
de son achèvement. Les informations nécessaires au redémarrage appartiennent
aux états durables canoniques, non à la seule mémoire du processus. Les COP,
continuations, reçus, transactions et protections contre les rejeux doivent
permettre de retrouver le travail engagé sans réémettre aveuglément ses effets.

Le superviseur doit rester capable d'observer et de réparer le composant
interrompu. Réutiliser ONA et systemd ; conserver les frontières d'autorité,
la qualification des entrées effectivement consommées, les protections contre
les boucles de redémarrage et la vérification fonctionnelle après reprise.
Le redémarrage ne devient nécessaire que lorsque les entrées chargées changent
ou qu'une réparation le justifie. Une reprise ne garantit pas à elle seule une
disponibilité sans interruption. La mutualisation des services logiques et
l'isolation des travaux ou des superviseurs répondent à des besoins différents.

Cette orientation prolonge le [Reality Test de mort de processus du résident
Inox](../docs/resident-inox-continuation-pull.md#process-death-reality-test-and-otp-style-supervision).
Voir les [principes de supervision Erlang/OTP](https://www.erlang.org/doc/system/sup_princ.html)
et Candea & Fox, [Crash-Only Software](https://static.usenix.org/events/hotos03/tech/full_papers/candea/candea_html/),
HotOS 2003, comme ressources voisines. Elle n'implique ni autorisation de
provoquer une panne en production ni obligation d'employer SIGKILL pour un
déploiement. Qualifier les arrêts brutaux par des Reality Tests bornés, puis
mesurer la reprise des travaux et des effets. Le chantier opérationnel
[Operium #87](https://github.com/JeanHuguesRobert/operium/issues/87) reste propriétaire
de la mise en œuvre.

### 5.2. Continuité du travail et disponibilité des processus — orientation du Principal, 2026-12-22

Le Principal rapproche cette reprise de la généralisation de
[Store, Process & Forward](cogentia_continuation_packet_routing.md#31-store-process--forward--principal-decision-2026-12-03).
Une interruption brève d'un service peut devenir un simple délai de
traitement, si le paquet et la responsabilité de sa reprise ont été
durablement conservés. Le travail doit survivre au processus qui l'exécute.
La réception durable précède son acquittement ; les étapes et résultats
validés sont récupérables, les effets incertains réconciliés avant rejeu.
Le routage reprend lorsque le consommateur redevient disponible.
Ce modèle favorise la mutualisation de fonctions et l'exécution à la
demande plutôt que la multiplication des processus résidents. Il ne rend
pas automatiquement récupérables les appels synchrones non admis
durablement, ni ne garantit les échéances : distinguer continuité du
travail, disponibilité instantanée et délai de service. Mesurer les
interruptions et la reprise effective dans les Reality Tests existants.

**Déchargement intégral par redémarrage — proposition du Principal, 2026-12-23.**
Le premier mécanisme de déchargement des capacités mobilisées à la demande
peut être simplement le redémarrage complet de leur processus hôte.
Le cache de code et les ressources résidentes récupérables par le système
d'exploitation sont ainsi libérés sans mécanisme spécifique d'éviction
des modules. Au redémarrage, le noyau minimal se reconstitue et les
capacités sont remobilisées selon les besoins : une application du Boot
permanent et de FractaCache. Distinguer ce redémarrage du domaine
d'exécution concerné d'un redémarrage coordonné de toute l'infrastructure :
les états durables et la capacité de supervision doivent survivre.

**Complémentarité du chargement paresseux et du redémarrage — orientation du Principal, 2026-12-23.**
Le chargement dynamique réduit le travail nécessaire à la reconstruction
du processus : le redémarrage ne remobilise que son noyau résident.
Réciproquement, le redémarrage intégral évite de devoir implémenter
l'éviction fine des capacités chargées. Ces deux mécanismes se renforcent :
réduire le noyau réduit le coût du nettoyage, et un nettoyage peu coûteux
permet une résidence plus opportuniste des capacités. Mesurer séparément
le délai de retour du service, le coût de la première invocation après
reprise et la reprise effective des travaux ; le gain de latence au
redémarrage est une conséquence attendue à vérifier, non une mesure acquise.

L'objectif est que le travail admis durablement ne perde aucun résultat
validé, obligation ni effet engagé ; seuls la latence et, éventuellement,
le recalcul de travail intermédiaire non validé constituent le coût de
la reconstruction. Les effets de résultat incertain doivent être
réconciliés avant rejeu. Ce n'est pas encore une propriété démontrée pour
tous les chemins MCP synchrones. Qualifier d'abord une continuation
durable traversant un redémarrage, avec preuve de reprise, absence
d'effet dupliqué, mémoire libérée et durée mesurée. Réutiliser le
redémarrage autorisé et la supervision existante (#87), sans ajouter
d'éviction fine ni de politique automatique tant que leur nécessité
n'est pas observée.

**Proportionnalité de la convergence — précision du Principal, 2026-12-24.**
Ne pas complexifier le contrôle des dépendances dans le seul but d'éviter
des redémarrages que le Boot permanent rend peu coûteux. Distinguer une
qualification nécessaire pour éviter un déploiement incorrect ou un
blocage injustifié d'une optimisation visant seulement à éviter un
redémarrage. Préférer le mécanisme simple lorsque le coût constaté de la
reprise est faible ; n'affiner la granularité que si un bénéfice
opérationnel le justifie. Sur Fracta2, le journal systemd du 24 décembre
montre 14 redémarrages MCP, de la demande d'arrêt à la remise en écoute
HTTP : médiane 745,5 ms, minimum 698 ms, maximum 1 213 ms. Consent :
467 ms (un redémarrage). Dernier cycle de convergence MCP : 35,729 s
(incluant le contrôle Consent), dont environ 30,9 s avant l'arrêt MCP.
Ces mesures ne confondent pas écoute HTTP, santé vérifiée et reprise
effective de tous les travaux. Elles orientent l'effort vers la
préparation et la robustesse, plutôt que vers l'évitement systématique
des redémarrages. Aucun seuil automatique nouveau.

### 5.3. La maintenance du Code Vivant comme travail paquetisé — orientation du Principal, 2026-12-22

Appliquer récursivement la [Commutation de Paquets Cognitifs](cognitive_packet_switching.md)
à la maintenance de son propre substrat. Une divergence observée entre
main et un consommateur, un défaut fonctionnel ou une pression sur les
ressources constitue un besoin de travail, non la prescription d'un
script particulier. Réutiliser les obligations COP, continuations,
événements et reçus existants ; ONA reste le superviseur et le point
de mobilisation des capacités. Ne pas ajouter de file ou de scheduler
indépendant.

Le travail de convergence porte sur une cible logique et son état
désiré courant, et non sur la livraison successive de chaque SHA.
Une nouvelle observation peut actualiser le besoin encore ouvert,
regrouper les convergences compatibles et invalider les calculs
devenus obsolètes, sans perdre les résultats acquis, les contributions
uniques, les actes déjà engagés ni leurs reçus. Une étape dont l'effet
est incertain doit être réconciliée avant toute répétition. FBF donne
priorité aux défauts constatés, sous les contraintes d'éligibilité
et de ressources existantes.

Chaque étape dépose ses preuves et la continuation utile avant
de libérer son exécuteur. La vérification finale porte sur l'état
effectif et la capacité fonctionnelle, pas seulement sur l'exécution
d'une commande. L'admission et l'observation de la reprise doivent
survivre au service à actualiser. La maintenance utilise ainsi la
même résilience que le travail ordinaire, avec mutualisation et
exécution à la demande lorsque les contraintes le permettent.

Premier cas à qualifier dans Operium #87, en coordination avec #82 :
une obligation de convergence MCP survit à la disparition du client
et au redémarrage du MCP, est reprise via ONA et les voies déjà
autorisées, puis clôturée sur preuve de l'identité chargée et d'un
appel fonctionnel. Mesurer aussi la mémoire de pointe et le délai
de reprise ; comparer au chemin synchrone actuel. Ne pas confondre
cette cible expérimentale avec une capacité déjà déployée. Le passage
au checkout canonique et les corrections des frontières d'autorité
déjà recensées dans #87 conservent leurs préconditions.

## 6. État de départ et migration

Les mesures du 21 décembre 2026 sur Fracta2 (Operium #82) ont identifié
60 transitions de révision MCP observées, dont 12 limitées à Markdown.
Elles représentaient environ 295 Mo de sources logiques dans les archives
complètes, non un gain disque garanti. Après la collecte, 48 releases MCP
restaient ; 27 étaient hors du graphe conservateur des services actifs.
D'autres répertoires étaient retenus parce qu'une fraction de leur contenu
servait de dépendance à un autre. Ces chiffres sont des observations datées.

Le contrôleur de services actuel utilise des chemins de releases indexés par
SHA et un contrôle d'identité associé ; MCP, JHN Consent et ONA utilisent
des racines distinctes. Les prétests d'import depuis le checkout Cogentia
ont réussi le 22 décembre, mais le runtime Events manquait et les dépendances
internes étaient encore désalignées. Ce sont des problèmes concrets de
migration, pas des raisons de fabriquer indéfiniment de nouvelles releases.

Proposition ordonnée, à traiter en incréments verticaux :

| Étape | Travail | Preuve de réalisation |
|---|---|---|
| M0 — Doctrine | Ce document, lien vers la politique, coordination #87/#82 | Sources publiées, responsabilités explicites |
| M1 — Fermeture réelle | Inventorier entrées et consommateurs de MCP, état des checkouts et des locks ; réconcilier les travaux locaux et les dépendances utiles | Imports ciblés depuis la racine canonique ; dépendances et identité attestées |
| M2 — Premier Code Vivant | Adapter la convergence et la voie de gestion autorisée pour MCP ; conserver les contrôles d'identité, de service et d'autorité ; préparer un test local distinct si nécessaire | Racine effective canonique, état chargé observé, santé et vrai appel MCP réussis |
| M3 — Convergence sélective | Tester une modification documentaire et une modification exécutable ; mesurer les ressources et l'actualisation des connaissances | Documentation à jour sans release ni restart inutile ; code changé effectivement chargé ; échec observable et correction en avant |
| M4 — Fermeture du cycle | Migrer Consent puis ONA selon leur voie autorisée ; retirer les anciennes directives et les liens entre releases ; extraire les preuves uniques puis collecter les copies | Aucune référence nécessaire perdue ; collecteurs terminalement vérifiés ; espace réellement libéré |
| M5 — Fractanet | Étendre aux autres services et nœuds, en privilégiant une seconde application réelle avant généralisation | Convergence observée de deux types de composants/nœuds, reprise après interruption, reçus NASA existants |

Les étapes M1–M3 forment le premier incrément utile ; M4 n'attend pas
une généralisation abstraite pour retirer des copies déjà inutiles.
Évaluer l'intérêt de hot reload par consommateur, sans en faire un
prérequis du modèle. La frontière protégée du contrôleur actuel exige sa
voie propriétaire existante : une décision de méthode ne confère pas
une nouvelle autorité d'installation.

Le paquet de convergence [Operium #87](https://github.com/JeanHuguesRobert/operium/issues/87)
est propriétaire de la migration ; le paquet de stockage
[Operium #82](https://github.com/JeanHuguesRobert/operium/issues/82) porte
la fermeture du cycle matériel et la réserve de stockage.
Les changements de mandats et les travaux existants gardent leurs propres
registres. Aucun nouveau paquet général n'est nécessaire.

## 7. Critères d'effectivité et coût net

Réutiliser les mesures déjà disponibles : délai du commit au Reality Test,
divergence observée par composant, redémarrages, copies créées et retirées,
octets réellement alloués ou libérés, CPU/I/O, santé fonctionnelle et
interventions humaines nécessaires. Ne pas instituer de score composite.
Une transition documentaire ne doit plus créer de release exécutable
lorsqu'aucune entrée chargée ne change ; une transition exécutable doit
être réellement appliquée. Les erreurs, états inconnus et retards
sont distingués du succès.

La réussite n'est pas la conformité à un organigramme de déploiement :
c'est moins d'états à maintenir et davantage de capacité effective à
corriger le système, tout en préservant ses connaissances et ses données.

## 8. Travaux voisins et coopération

Sources primaires consultées le 22 décembre 2026 :

- DORA, [Trunk-based development](https://dora.dev/capabilities/trunk-based-development/) :
  intégration par petits lots sur une ligne commune. Le Code Vivant
  applique cette simplification à l'exécution, sans imposer une chaîne
  de releases distincte.
- Titus Winters, *Software Engineering at Google* (2020),
  [Version Control and Branch Management](https://abseil.io/resources/swe-book/html/ch16.html) :
  One-Version et virtual monorepo. Réutiliser la réduction de la diversité
  des versions internes sans fusionner les dépôts.
- Titus Winters, [Dependency Management](https://abseil.io/resources/swe-book/html/ch21.html) :
  Live at Head, extension de l'intégration sur trunk aux dépendances.
  Réutiliser la responsabilité envers les consommateurs et les tests
  transversaux ; distinguer dépendances internes et tierces.
- [OpenGitOps](https://opengitops.dev/) : état désiré versionné,
  récupération automatique et réconciliation continue. ONA est notre
  point de réutilisation de cette boucle, non un second système GitOps.
- Danilo Sato, [Parallel Change](https://martinfowler.com/bliki/ParallelChange.html)
  (2014) : extension, migration, contraction d'un contrat. Utile pour
  traverser les modifications multi-dépôts et les migrations de données
  sans maintenir durablement des versions concurrentes.

Ces travaux sont des ressources et des pistes de coopération, pas
des concurrents ni des prescriptions à adopter en bloc. Le modèle doit
rester proportionné à notre situation : un développeur humain, des
agents coopérants et un écosystème en évolution rapide.

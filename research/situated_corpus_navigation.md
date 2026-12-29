---
title: "Corpus situés et agents personnels — navigation documentaire des Livres Vivants"
date: 2026-12-28
last_modified_at: 2026-12-29
language: fr
visibility: public
document_role: source
document_kind: design
status: working-paper
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
---

# Corpus situés et agents personnels

## Finalité

Le Principal propose le 28 décembre 2026 de permettre au lecteur de
mobiliser son propre agent conversationnel lorsque le Guide hébergé ne
répond pas, et d'offrir à chaque Livre Vivant un accès au Corpus situé
dans sa thématique. La première possibilité doit rester accessible
même lorsque le Guide fonctionne. Elle relève de l'Autonomie de Capacité
et de la liberté instrumentale du lecteur, pas seulement de l'économie
de Neurons.

Ce prolongement réutilise le [contrat BYOAI des KYS Services](byoai_commons_service_protocol.md),
le [portail du Corpus](../docs/corpus-portal.md), le
[Knowledge Mesh](../docs/knowledge_mesh.md) et la [Living Book Factory](living_book_factory.md).
Le fournisseur apporte la compétence documentaire publique ; l'usager
mobilise son propre assistant. Aucune inférence hébergée n'est nécessaire
pour préparer le passage de contexte.

## Acquis observés

Le portail corpus.fractavolta.com possède déjà le catalogue
/livres-vivants, la recherche, les représentations Markdown/JSON/RAW,
les guides llms.txt et les parcours du Corpus. Le catalogue est construit
par buildBookCatalogue dans scripts/lib/corpus-portal-navigation.js depuis
les profils de publication des Livres et le registre public-web d'Operium.

Les Livres disposent déjà de corpus.yml, de profils guide-profile.yml
et, souvent, de site/llms.txt. Le profil de PrivAI, par exemple, désigne
des sources précises dans projects/privai et des documents de recherche
transversaux hors de ce répertoire. Capable possède un autre profil.
Une simple restriction au préfixe du dossier serait insuffisante.

La Factory propose déjà « Poursuivre avec votre agent personnel » dans
assets/guide-page.html et compose-agent dans assets/guide-client.js.
La composition locale transporte la question, éventuellement la réponse
et ses sources et, sur choix du lecteur, l'historique. Elle ne contient
pas encore systématiquement les points d'entrée documentaires du Livre.
Elle préfère actuellement lastUserText() à la question non envoyée :
un fallback doit prendre d'abord la question effectivement présente
dans le champ, afin de fonctionner sans premier appel distant.

## Une projection située, pas un corpus dupliqué

Proposition : prolonger le catalogue par une famille de vues,
par exemple /livres-vivants/privai et /livres-vivants/capable sur
corpus.fractavolta.com. Les chemins ci-dessous sont candidats, pas des
URL attestées en production.

- /livres-vivants/{id} : index lisible et liens vers le Livre, ses
  éditions, ses sources et ses chemins de lecture.
- /livres-vivants/{id}/llms.txt : aide de navigation courte avec liens
  absolus, adaptée à l'assistant du lecteur.
- /livres-vivants/{id}?format=json ou format=markdown : même modèle
  de projection, sources et provenance.
- /livres-vivants/{id}/search?q=... : recherche dans la vue située,
  puis proposition explicite d'élargissement au Corpus global.
- Liens de retour vers la vue générale et vers d'autres Livres.

L'appartenance thématique est N:M. Une même source canonique peut
participer à plusieurs vues. La projection doit distinguer le noyau
éditorial (manifeste et sources du profil), les prolongements publics
explicitement associés, les rapprochements proposés et l'extérieur.
Un lien sortant n'est pas à lui seul une inclusion. Le périmètre est
une aide à la pertinence, non une nouvelle frontière d'autorité.
Une source reste soumise à l'admission publique du lecteur canonique.
L'agent du lecteur peut élargir ses recherches lorsqu'il le juge utile,
en rendant visible ce changement de contexte.

Réutiliser le lecteur Git publié et ses métadonnées de provenance.
Pour la recherche, appliquer le périmètre avant la troncature du
classement, ou interroger les sources du périmètre : filtrer seulement
les 15 premiers résultats globaux peut masquer les bons documents.
Distinguer source indisponible, absence de résultat et absence de
connaissance. Ne pas recopier le texte des sources ou constituer un
nouvel index indépendant sans nécessité démontrée.

Les sites des Livres peuvent exposer un lien vers la même vue centrale
dans leur llms.txt et sur la page Guide. Une adresse locale ou un
sous-domaine thématique éventuel reste un alias de cette projection,
pas un serveur ni un dépôt supplémentaire par Livre.

## Passage de contexte BYOAI

Proposer à côté de « Interroger le Guide » une action « Interroger mon
propre agent ». Le prompt modifiable est composé dans le navigateur,
sans inférence ni envoi automatique. Il comprend au minimum :

1. L'identité et la finalité du Livre, sa page et son index situé.
2. Les points d'entrée absolus Markdown/JSON, le guide llms.txt et les
   liens directs vers les documents structurants.
3. La question actuelle ; optionnellement les extraits publics déjà
   trouvés, les réponses et l'historique choisis par le lecteur.
4. La méthode : lire les sources avant de conclure, citer les passages
   utiles, distinguer propositions, faits et inconnus, signaler si
   l'élargissement au Corpus général est pertinent.

Si l'assistant ne dispose pas de navigation Web, donner aussi un
contexte textuel copiable ou téléchargeable, limité aux sources publiques
sélectionnées, avec références. Ne pas remplacer un contexte par une
simple URL inaccessible. L'action doit rester utilisable avant toute
réponse du Guide, en cas de quota, d'indisponibilité ou de réponse
insuffisante. Le lecteur peut choisir un agent sans que notre interface
doive choisir son fournisseur ni faire un appel à sa place. La réponse
externe peut être réimportée selon le mécanisme local existant.

## Deux prestations complémentaires et permanentes — décision du 29 décembre 2026

Le Guide fournit la meilleure réponse qu'il peut produire avec ses
connaissances et ses ressources disponibles. **Chaque réponse est aussi
accompagnée d'un prompt destiné à l'agent personnel du visiteur.**
La restitution documentaire, la synthèse hébergée et la continuation
externe ne sont pas des choix mutuellement exclusifs. L'assistant
personnel peut disposer de meilleures capacités d'inférence et d'une
meilleure connaissance de son utilisateur. Le Guide apporte son
avantage documentaire propre, notamment la connaissance du Corpus et
des moyens d'y trouver les sources utiles.

Le prompt est un produit dérivé déterministe, disponible même sans
synthèse et préparé aussi avant le premier appel. Il reste modifiable
et son transfert volontaire. Préserver la question originale, le
contexte situé, les liens et extraits pertinents, la réponse éventuelle
et le moyen effectif de poursuivre la recherche. Ne pas confondre
documents consultés et preuves de chaque affirmation.

La vue locale du portail constitue le point d'entrée de cette
coopération : elle explique à l'agent externe comment interroger le
périmètre du Livre, accéder aux documents originaux et, si nécessaire,
élargir sa recherche. Le prompt doit employer les adresses réellement
servies, et non présenter les routes encore proposées comme disponibles.

## Rattachement d'un site Web existant — Reality Case FractaVolta

La face Site Web fait déjà partie des cinq faces du Livre Vivant.
Elle peut être constituée par un site préexistant dont les pages et
applications restent utiles indépendamment du manuscrit. La Factory
doit pouvoir adopter cette face sans en remplacer l'accueil, les
routes métier, le Guide ou la chaîne de publication.

Le [Livre Vivant FractaVolta](https://github.com/JeanHuguesRobert/FractaVolta/tree/main/projects/fractavolta)
a été amorcé dans son dépôt d'origine (commit 534a4ff8366cec0bfaa551a276c21eb8de08c81c).
Le site Jekyll existant a pour source `docs/` et pour adresse
https://fractavolta.com/. Au contrôle du 29 décembre, cette adresse
répond 200 et /book.html répond 404. La sélection de travail du
manuscrit a été validée par la Factory ; aucune nouvelle page du Livre
n'est encore publiée sur le site.

Ce cas révèle un besoin transversal : le catalogue des Livres
et les vues situées doivent résoudre l'origine effective d'un Livre,
y compris hors de barons-Mariani, à partir de manifestes et de preuves
de publication admises. Ils ne doivent pas supposer que tous les
Livres sont des sites statiques générés par la Factory. Le Guide
FractaVolta et son BYOAI existants sont à réutiliser ; le rattachement
du Livre, son profil documentaire et la vue située restent à qualifier.

### Réalisation initiale vérifiée le 29 décembre

Le Livre FractaVolta est maintenant servi sur https://fractavolta.com/book.html
par son site Jekyll existant (GitHub Pages, commit 5838f742, fabrication built
et contenu vérifié). Un adaptateur de projection réutilise la sélection
publique de la Factory et ne génère que la page de lecture. Le Guide prépare
un prompt modifiable avant tout appel et après chaque réponse ; le
`llms.txt` local expose les entrées documentaires réellement accessibles.
Six vérifications Chromium réussies avec fournisseurs simulés, sans
inférence. La régénération récurrente du manuscrit reste à intégrer.

Les manifestes FractaVolta sont accessibles par le lecteur public existant.
Le catalogue actuel et la recherche située restent à étendre : ne pas
inscrire ce site dans les profils de remplacement de racine. Une inscription
d'origine et de manifestations observées doit permettre de résoudre les
manifestes souverains (FractaVolta, puis les autres dépôts) ; le périmètre
documentaire et la recherche doivent ensuite être dérivés de ces sources.
Le chemin thématique proposé n'est pas encore servi.

### Registre vivant des clés d’indexation — 29 décembre

Le texte des Livres est aussi un attracteur documentaire. Les clés
d’indexation globales et locales, leur file de candidats et les
localisations calculées constituent des produits distincts. Voir
[le registre vivant](indexing-key-registry.md) et le pilote sur
FractaVolta, PrivAI et Capable. Les `concepts.md` restent les sources
de déclarations conceptuelles ; les décisions complémentaires
d’indexation sont conservées dans les `indexing-keys.yml`.
La vue située pourra exploiter ces produits avec leur provenance,
sans convertir une occurrence ou un rapprochement lexical en
équivalence sémantique.

## Actualisation et progression agile

La vue et le guide de navigation sont des projections déterministes
des manifestes publics admis, et non des éditions gelées. Réutiliser
les contrats de produits dérivés et le Corpus Réactif : une modification
des sources ou du périmètre se répercute sur la vue ; un changement
sémantique du périmètre peut demander un Judgment. Ne pas introduire
de génération IA périodique pour maintenir des liens déterministes.

Premier incrément : améliorer le composer BYOAI existant avec les
liens actuels réellement accessibles, même sans appel Guide. Qualifier
PrivAI et Capable, deux livres de périmètres différents partageant
des documents transversaux. Ensuite ajouter la projection située
dans le portail à partir des profils de publication, corpus.yml et
guide-profile.yml publics, sans imposer une nouvelle taxonomie.
Tester la cohérence HTML/Markdown/JSON, l'exclusion des fichiers non
publics, le changement de manifeste et les recherches ciblées.
Puis vérifier un passage de contexte réel dans deux agents choisis,
sur une question documentaire, sans appeler nos fournisseurs.
Le service hébergé reste complémentaire pour les lecteurs sans agent.

## Incrément : le fallback devient une orientation documentaire

Le Principal précise que la disponibilité permanente de BYOAI ne remplace
pas le comportement de repli du Guide hébergé. En cas d'échec de mobilisation
des ressources d'inférence, quelle qu'en soit la cause, le Guide doit
continuer à rendre un service documentaire utile.

Le mode `documentary_fallback` remplace `extractive_fallback` sur les
surfaces Guide HTTP existantes. Il ne présente plus un assemblage de
phrases comme une synthèse. Il restitue des pistes attribuées (référence,
lien disponible et extrait public associé) et un contexte copiable pour
l'agent personnel, même en l'absence d'extraits. Les liens généraux
utilisent les portes d'entrée existantes du portail, non les futures
routes thématiques. Une vue de Livre ne s'élargit pas automatiquement
parce que ses résultats sont vides.

`ok:true` indique ici la livraison d'un service d'orientation, tandis que
`synthesis_available:false` et
`epistemic_status:documentary_orientation` distinguent explicitement
cette restitution d'une réponse inférée. Le diagnostic reste dans
`fallback.reason`; le coût et le reçu natif déjà observés sont préservés
si une inférence a été consommée sans résultat valide. Le fallback lui-même
ne lance aucune nouvelle inférence ni recherche web ; une recherche
locale par mots-clés est possible si aucun résultat précédent n'est
disponible et si la surface n'est pas restreinte à un Livre.

Le client de distribution de la Factory préfère la question non envoyée
à la précédente, ajoute le site du Livre et les points d'entrée du
Corpus, et remplit le contexte BYOAI dès réception du fallback. Si le
serveur ne répond pas, le navigateur peut toujours composer localement
un contexte avec la question et ces liens. Le widget FractaVolta réutilise
son panneau BYOAI existant et l'ouvre automatiquement sur ce mode ; il
fait de même en cas d'erreur réseau. Ces mécanismes n'envoient rien à
l'agent choisi par le lecteur.

Qualification : suite HTTP JSON/SSE (legacy et pilote résident),
test fail-fast (zéro appel de chat), et quatre tests dédiés couvrant
références, quota, absence de sources, erreur de retrieval, résultat
invalide, conservation du coût et résultat inconnu. Les fournisseurs
sont simulés. Les copies distribuées des Guides des Livres restent à
propager, et les vues thématiques du portail restent à implémenter.

## Effectivité observable du Guide — incrément 28 décembre 2026

Le Principal demande que les dégradations soient observables dans La Nasa
et les surfaces équivalentes. Le paquet transversal existant est
Operium #88 (Capability effectiveness probes and incident transitions),
avec #195 comme propriétaire du cas Guide.

Audit réel : HTTP 200 et magistral_configured n'attestent pas une synthèse.
La sonde guide_semantic est ignorée sur Fracta2 (URL non configurée).
Le cockpit perdait le détail des résultats des sondes. Le journal de
service systemd est persistant sur Fracta2 et accessible à l'observateur
local. La comptabilité COP de l'ancien Guide est partiellement en mémoire ;
elle ne constitue pas un historique durable des traitements.

Première tranche : observer les traitements acceptés de /guide/chat à la
frontière HTTP commune JSON/SSE. Deux événements structurés par traitement
normal, début et fin ; fin unique même si finish puis close. Une
interruption est distincte d'une livraison au transport. Le finish HTTP
n'atteste pas que le lecteur a lu ou assimilé le résultat. Une requête
commencée sans fin reste observable, sans inventer une conclusion.
Aucun texte de question, réponse, extrait, URL de visiteur ou historique.
Identité aléatoire du traitement, profil résolu, transport, date, durée,
type de service, motif typé, nombre de sources/extraits, fournisseur
et modèle si connus, mesure native et reçu COP si disponibles.
Une synthèse est une candidate et non une preuve de qualité sémantique.
Cache, refus et états inconnus restent distincts.

Réutilisation du journal systemd de mcp-cogentia.service : marqueur
GUIDE_OBSERVATION, pas de nouveau magasin ni de nouvel événement
d'autorité COP. Les références aux règlements COP préservent la
comptabilité canonique ; aucune nouvelle dépense n'est fabriquée.
La projection /guide/health.effectiveness lit les dernières 24 heures,
avec un maximum de 2000 événements, délai de lecture borné à 2 s et cache
de 5 s. La couverture porte exclusivement sur le journal retenu, pas une
garantie d'exhaustivité. Le plafond ou un événement illisible indique
partial. L'absence de données est unknown, non une synthèse saine.
Dégradation observée dans la fenêtre n'est pas nécessairement panne
actuelle. Les Neurons mesurés sont dédupliqués par reçu et ne constituent
pas le coût complet de toutes les phases : sans mesure, null, non zéro.

ONA réutilise la même lecture /guide/health pour une seconde sonde
guide_effectiveness, distincte de guide_semantic. L'absence de preuve
est non attestée ; la dégradation observée n'est pas un succès de
synthèse. /ops/status et le tableau FractaNet rendent la projection
visible ; La Nasa authentifiée conserve les compteurs, le dernier
motif, la couverture et les Neurons mesurés dans la table existante
des sondes. Pas de nouvel observateur indépendant.

Tests : journal d'un véritable serveur HTTP de test (JSON/SSE et fallback),
projection après rejeu des observations, coût dédupliqué, interruption,
couverture partielle ; ONA status/probe worker et projection La Nasa.
Fournisseurs simulés. Le code publié n'est pas encore une preuve de
déploiement. À qualifier : convergence MCP/ONA/front JHN, configuration
ONA_GUIDE_HEALTH_URL via voie habituelle, test documentaire réel sans
inférence, lecture durable et observation Nasa, puis transitions
d'incident et traitement FBF/Sleep Cycle via #88. Les surfaces OpenAI
hors /guide/chat et les défaillances côté navigateur ne sont pas
couvertes par cette première instrumentation.


## Première tranche des vues situées — 29 décembre 2026

Le périmètre pilote est celui déjà déclaré dans
[indexing-scope.yml](indexing-scope.yml), sans deuxième registre.
Le lecteur Git public construit une vue de FractaVolta, PrivAI ou Capable
à partir du manifeste du Livre, de sa sélection de travail, du profil
documentaire et des références explicites du corpus.yml. Les répertoires
et liens sortants ne sont pas développés automatiquement. Les références
inter-dépôts ne sont retenues que si le lecteur canonique les admet.
Les documents gardent leur provenance et leurs rôles (Livre, Magazine,
Cas du Réel, Annexes, Orientation, Associé).

Routes implémentées : /livres-vivants/{id}, ?format=json|markdown,
/llms.txt (liens absolus lorsque la base publique est configurée),
/search?q=... . Le catalogue général expose les trois vues pilotes.
La recherche littérale porte sur les chemins exacts admis avant
classement et limitation à 30 résultats, sans élargissement automatique.
Les limites et éventuelles lectures partielles sont visibles ; un
renvoi explicite permet de poursuivre dans le Corpus général.
Aucun texte du Corpus n'est dupliqué, aucune inférence n'est mobilisée.

Tests HTTP sur dépôts Git de fixture : une référence inter-dépôt,
une source associée hors projet, un document privé refusé et 35
résultats globaux hors périmètre ne masquent pas les trois résultats
situés. Six tests ciblés réussis. Vérification réelle sur Fracta2,
avec l'attestation publique effective : FractaVolta 17 documents
(stockage : 4 résultats), PrivAI 58 (KYS : 17), Capable 84
(effectivité : au moins 30). La génération analytique courante ne
sert pas encore à cette vue : son cache est périmé, le Sleep Cycle
diffère pour charge. Les index des clés, les renvois dans les éditions
et leur intégration à la vue, ainsi que l'orientation BYOAI vers ces
routes, demeurent les prochaines tranches.

## Raccordement des index — 29 décembre 2026

Le point d'entrée /livres-vivants/{id}/index restitue les seules clés
retenues de l'index analytique existant, avec les liens vers leurs
localisations dans les sources publiées. HTML et Markdown regroupent
les localisations par document ; JSON conserve toutes les lignes.
Le portail et le Judgment éditorial partagent le lecteur vérifié du
cache existant. Les empreintes des sources sont obtenues pendant la
lecture de l'inventaire public déjà nécessaire, sans nouvelle analyse
ni nouveau stockage. Une génération périmée ou corrompue est
indisponible plutôt que présentée comme courante. La recherche située
reste disponible indépendamment du cache. Les candidats ne sont pas
exposés comme entrées éditoriales retenues. Pas de nouvelle base,
nouveau service, nouveau scheduler ou protocole de publication.

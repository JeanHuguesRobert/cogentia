---
title: "3Code — Three Code, Free Code : des références humaines pour un Web durable"
description: "Présentation à double lecture du projet 3Code : utilité publique, genèse biographique, format court, collisions assumées, associations URL et fédération des registrars."
author: "Jean Hugues Noël Robert (conception et témoignage)"
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
date: "2026-11-12"
last_modified_at: "2026-12-22"
license: "CC BY-SA 4.0"
language: fr
canonical_url: "https://github.com/JeanHuguesRobert/cogentia/blob/main/research/3code.md"
status: "working-paper — présentation publique non validée"
version: "0.1.5"
document_role: source
document_kind: presentation
visibility: public
lifecycle_state: working
target_audience:
  - grand public
  - informaticiens
  - spécialistes des systèmes distribués
target_scene: public
document_function: presentation
update_policy: UP-DEFAULT-REVIEWED
ai_assisted_by:
  - "GPT-6 (rédaction structurée à partir des échanges avec le concepteur)"
provenance:
  origin_type: conversation
  origin_repository: unknown
  origin_ref: unknown
  origin_date: "2026-11-12"
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
---

# 3Code
## *Three Code. Free Code.*

**Neuf caractères pour retrouver une ressource numérique. Même si son adresse change.**

> Les références sont globales, les opérations sont locales et leur coordination est fractale.

**État du projet.** 3Code est une proposition ouverte portée par son concepteur et envisagée comme service d'intérêt général de l'association **C.O.R.S.I.C.A.** Le format et les principes ci-dessous sont des choix de conception ; un service fédéré, son niveau de disponibilité et la pérennité des associations restent à démontrer. Les exemples de codes et de résolutions sont illustratifs.

# Première lecture — Pour tout le monde

## Un problème quotidien

Les adresses Internet sont parfois longues, difficiles à dicter et impossibles à mémoriser. Elles changent lorsque les sites déménagent, lorsqu'une organisation change d'hébergeur ou lorsqu'un service disparaît.

Un QR code simplifie l'accès immédiat, mais il ne résout pas ce problème : si l'adresse encodée cesse de fonctionner, le QR imprimé peut devenir inutile.

**3Code propose une référence courte, lisible et facile à transmettre**, que l'on puisse écrire sur une étiquette, citer au téléphone, publier dans un livre ou transmettre à un assistant numérique.

Par exemple :

### `3XY-Z89-P2K`

Trois groupes de trois caractères. Neuf caractères significatifs au total, toujours avec un `3` initial.

Cette référence pourrait renvoyer vers une page Web, une archive, une photographie, plusieurs documents, un service ou toute autre ressource disposant d'une adresse numérique.

L'adresse réelle peut changer. L'ambition est que **le 3Code reste le même**.

## Un usage sans cérémonie

Dans l’architecture fédérée visée, une personne pourra produire librement un code sur son appareil. Dans notre premier service, John reste l’unique source de nouveaux codes : les usagers les demandent, notamment par courriel, avec un crédit renouvelable de 20 codes non enregistrés. Elle choisit ensuite, si elle souhaite rendre la référence retrouvable, un **registrar** participant : un service qui enregistre l'association entre le code et une ou plusieurs URL.

Pas besoin de demander l'attribution d'un numéro à une autorité mondiale.

Pour retrouver la ressource, elle saisit ou dicte le code auprès de n'importe quel registrar participant. Un simple courriel pourrait suffire, aussi bien pour enregistrer que pour rechercher.

**Si plusieurs ressources partagent le même code**, le service propose plusieurs résultats. Quelques indices aident alors à retrouver le bon : lieu, époque, thème, hashtags, description.

Cela ressemble au fonctionnement ordinaire des noms : plusieurs personnes peuvent porter le même nom, mais nous savons généralement les distinguer par le contexte.

## Une histoire concrète

Imaginons un panneau évoquant un ancien chemin près de Corte. Une association y inscrit un 3Code. L'adresse du site qui présente son histoire change quelques années plus tard ; l'association actualise son enregistrement, sans remplacer le panneau.

Une personne ayant conservé le code le retrouve. Même si elle ne se souvient plus de l'association, elle peut préciser « ancien chemin, Corte ». Si plusieurs références correspondent au code, ces souvenirs permettent de les départager.

La personne pourrait recevoir une première réponse immédiatement, puis un complément si une information plus récente est découverte ailleurs dans le réseau.

**La résolution est une recherche, pas nécessairement une redirection aveugle vers une destination unique.**

## « Three Code », « Free Code »

Le nom **3Code** joue sur la proximité sonore anglaise de *three* et *free*.

- **Three** : trois groupes de trois caractères, dont le premier commence par `3`.
- **Free** : liberté de générer le code, de choisir son registrar et, dans l'architecture visée, de changer d'opérateur sans perdre son enregistrement.
- **Code** : une référence humaine, non une adresse figée ni un mot de passe.

La liberté de génération n'implique pas que tout service d'hébergement ou de conservation sera nécessairement gratuit.

## Pourquoi accepter les collisions ?

Deux personnes peuvent produire le même code. Ce n'est **pas** une anomalie que nous cherchons à rendre impossible.

Dans un annuaire, le nom « Martin » peut correspondre à plusieurs personnes. Dans un moteur de recherche, quelques mots peuvent renvoyer à plusieurs pages. Le système donne des candidats et le contexte permet de choisir.

**3Code applique cette logique aux références numériques.** Nous privilégions des codes réellement courts et praticables, en assumant qu'ils ne constituent pas chacun une identité mondiale unique.

Ce choix demande de traiter sérieusement les ambiguïtés et les abus. Il ne les fait pas disparaître.

## Un réseau, plutôt qu'un guichet mondial

Les registrars pourraient être exploités par des associations, des collectivités, des entreprises ou des particuliers. Ils échangent les enregistrements, relaient les recherches et conservent des répliques.

Un utilisateur ne devrait pas avoir besoin de savoir chez quel registrar une association a été enregistrée initialement.

La popularité d'une référence peut rendre sa résolution plus rapide en favorisant sa mise en cache. Mais **popularité ne signifie ni authenticité ni propriété**.

La promesse recherchée est simple : **une référence humaine utilisable partout, sans dépendre durablement d'un seul opérateur**. Cette propriété devra être vérifiée expérimentalement.

## Genèse — Une idée ancienne, une impasse, puis un renversement

*Récit à la première personne d'après le témoignage du concepteur ; les dates de cette période ancienne restent à documenter.*

> Il y a de nombreuses années, j'avais déjà consacré beaucoup de travail à cette idée. Je souhaitais créer des références Internet universelles, très courtes et vraiment pratiques pour les humains.
>
> J'avais alors imaginé une solution centralisée. Je pensais qu'une référence devait nécessairement être unique dans le monde entier. Cette exigence a probablement pesé sur mon choix d'architecture.
>
> Mais les calculs de fréquence des collisions me semblaient condamner des codes aussi courts. Après y avoir beaucoup travaillé, j'ai abandonné le projet, non sans un réel mécontentement.
>
> Ce n'est que très récemment que j'ai compris que les collisions pouvaient être acceptées. Mieux : renoncer à les interdire permettait de repenser le système. Une référence pouvait désigner plusieurs associations, et des registrars fédérés pouvaient coopérer sans autorité mondiale d'attribution.
>
> Les mathématiques n'avaient pas changé. **C'était la contrainte que je m'imposais qui avait changé.**

Il ne s'agit pas d'affirmer que toute collision serait souhaitable : **c'est leur acceptation, combinée à une résolution contextuelle, qui ouvre une architecture différente**. Le lien causal entre exigence d'unicité et centralisation ancienne demeure une hypothèse biographique explicitement qualifiée.

---

# Seconde lecture — Pour informaticiens et spécialistes

Cette section précise le contrat envisagé, ses dépendances aux standards existants et les inconnues qui nécessitent des tests.

## 1. Format de classe 3

Forme de représentation : `3XX-XXX-XXX`.

- **9 caractères significatifs** ; le `3` initial est un discriminateur de classe.
- Les **8 caractères suivants** sont générés uniformément et indépendamment dans l'alphabet Base32 de Crockford :
  `0123456789ABCDEFGHJKMNPQRSTVWXYZ`.
- L'espace théorique de génération de cette classe est donc de `32^8 = 2^40 = 1 099 511 627 776` codes.
- Les tirets et espaces sont des séparateurs de présentation, ignorés lors de la normalisation.
- Les lettres peuvent être acceptées en minuscules lors de la saisie. Les confusions courantes `O→0`, `I/L→1` peuvent être prises en charge par le parseur.
- **Aucun caractère de contrôle n'est prévu dans cette classe** : les huit positions postérieures au préfixe restent aléatoires.
- Les classes `1` (Unique, Sujet) et `2` (Double, représentation située) sont définies ci-dessous ; les autres classes restent réservées. Le format, l’alphabet, la normalisation et l’espace de 40 bits sont communs aux trois classes.

Le 3Code **n'est pas** un secret, un titre de propriété, une authentification ou une preuve d'autorité.

La vocalisation pourra utiliser l'alphabet phonétique OACI/OTAN pour les lettres, avec dénomination explicite des chiffres ; son ergonomie réelle devra être testée.

### Classe 1 — identifiant personnel communicable (décision du 18 décembre 2026)

Le concepteur a choisi le préfixe `1` parce qu'il évoque le mot « unique » : l'unicité de la personne. Ce choix mnémotechnique ne signifie pas que le code court soit mondialement unique.

La représentation `1XX-XXX-XXX` conserve les huit positions aléatoires de Crockford Base32, soit `2^40 = 1 099 511 627 776` valeurs. Elle désigne une personne (le Sujet) dans la localité d'un émetteur ; les règles de présentation et de normalisation sont communes aux classes 1, 2 et 3, sans checksum supplémentaire. La référence ne garantit pas l'unicité physique mondiale de la personne.

Le premier fournisseur prévu est `id.acorsica.org` ([paquet directeur acorsica.org#1](https://github.com/acorsica/acorsica.org/issues/1)). Dans le parcours d'authentification initial, l'attribution a lieu à l'enrôlement effectif, par tirage cryptographiquement uniforme et réservation atomique sous contrainte d'unicité locale ; en cas de collision, nouveau tirage. À `n` valeurs occupées, la probabilité par tirage est `n/2^40` et le nombre moyen de tirages `1/(1-n/2^40)` ; même à huit milliards d'attributions, environ 1,0073 tirage suffit en moyenne. Pas de compteur global. Les codes attribués ne sont jamais réattribués, même après retrait. L'identifiant reste stable lors des changements d'adresse de contact et de moyens d'authentification. Un rejeu de la même opération d'enrôlement doit rendre le même code, sans double attribution. Un code de classe 1 attribué n'est pas un crédit d'attribution de classe 3.

Le code court est une référence humaine publique au sens de communicable, non un secret, ni une preuve d'identité civile, de contrôle ou de mandat. Il n'est pas nécessairement publié dans un annuaire. Deux fournisseurs indépendants peuvent attribuer le même code ; la référence qualifiée comprend le fournisseur, par exemple `https://id.acorsica.org/1K7-M4P-9TX` (exemple fictif, route cible). L'identité technique Better Auth et le couple OIDC `(issuer, sub)` restent distincts et stables ; une résolution de code ne crée aucune liaison de Subject ou de Twin et ne révèle aucune adresse de messagerie par défaut. Le modèle fédéré de classe 3, avec homonymies admises, demeure inchangé.

L'instance d'identité peut attribuer les codes de sa propre classe 1 sans attendre le registrar généraliste de classe 3. Elle réutilise le contrat de représentation 3Code ; ne pas créer un second registre généraliste ni faire dépendre le premier pilote d'un consensus inter-registrars. Les premières preuves attendues sont la normalisation, le tirage uniforme par construction, la collision forcée, l'attribution concurrente et idempotente, la stabilité après redémarrage, la non-réattribution et la résolution qualifiée de deux codes homonymes émis par deux instances. La publication volontaire dans DIASPORA est une étape distincte.

### Classes 1 et 2 — Sujet et Double (orientation du Principal, 22 décembre 2026)

Le [paquet #323, continuation du 22 décembre](https://github.com/JeanHuguesRobert/cogentia/issues/323#issuecomment-7965146551) étend le contrat documentaire sans affaiblir celui de l'enrôlement. La classe 1 évoque la personne elle-même, le territoire ; la classe 2 évoque un Double, une carte située de ce territoire. Les représentations de soi et d'autrui peuvent être multiples, évoluer et diverger. La classe 3 conserve son contrat de référence à des ressources.

| Classe | Référent | Identité technique |
| --- | --- | --- |
| `1XX-XXX-XXX` | Sujet personnel | `subject_ref` |
| `2XX-XXX-XXX` | Une représentation située précise | `representation_ref`, associée à `subject_ref` et à `observer_ref` |
| `3XX-XXX-XXX` | Enregistrement associant des ressources | `record_id` |

Une référence de classe 1 peut désigner un Sujet documentaire avant tout enrôlement. Cette extension à implémenter ne crée pas de compte, ne vérifie pas une adresse et ne constitue pas une attestation d'identité civile. Un rattachement ultérieur à un compte exige une liaison explicite, vérifiée et traçable, distincte de l'attribution documentaire ; aucun rapprochement automatique par nom ou email seul. Le parcours Better Auth et ses garanties restent inchangés. Conserver les codes et identifiants déjà attribués, traiter les conflits de liaison explicitement et ne pas réattribuer les codes historiques.

**Précision du Principal, 24 décembre 2026.** La nature du Sujet et la classe du 3Code sont orthogonales. La classe 2 désigne une représentation située d'un Sujet, y compris d'une personne morale, d'une institution ou d'un collectif, sans nouveau préfixe. La nature juridique est une métadonnée sourcée ; distinguer une organisation, ses organes et ses représentants. L'import documentaire Inseme accepte désormais le type opérationnel `collective` en plus des personnes physiques vivantes et décédées (Inseme #204, commit `24dd439a217e81051a8a1a0e850eb706d4e46652`). Les autres types précis du schéma COP restent à raccorder selon les besoins et les capacités qualifiées. Ce changement ne modifie pas le régime opérationnel de la classe 1.

Une référence de classe 2 désigne une représentation, non son observateur, son compte ou un agent. Elle conserve son code à travers les révisions d'une même représentation ; une représentation distincte reçoit une autre identité et un autre code, y compris si le Sujet et l'observateur sont identiques. Ne pas déduire l'identité de la représentation du seul couple Sujet–observateur. Un Double documentaire n'implique ni agent actif, ni mandat, ni droit de représenter le Sujet. Réutiliser les objets existants d'[Inseme #30](https://github.com/JeanHuguesRobert/inseme/issues/30) et [#204](https://github.com/JeanHuguesRobert/inseme/issues/204), notamment `subject_ref`, `subject_root_ref` et les références documentaires, sans dupliquer l'annuaire.

**Contrat technique proposé pour le premier incrément.** Le 3Code est une référence courte typée ; le registrar conserve le rattachement au référent stable et sa provenance, non une copie du référent. Pour les classes 1 et 2 : réservation atomique et unicité locale par classe et émetteur, nouveau tirage en cas de collision, non-réattribution, rejeu idempotent et référence qualifiée par émetteur. Une homonymie inter-émetteurs reste possible. L'autorité de modification et la visibilité appartiennent au référent et aux règles effectives de sa localité, non à la connaissance du code. La classe 1 ne doit pas révéler l'existence ou le nombre de Doubles restreints ; le résolveur et ses caches ne divulguent que les descripteurs autorisés. Aucune modification du quota ni du régime fédéré de classe 3.

Pour le premier registrar de John, rattachements durables dans Supabase JHN et Fracta2 reconstructible ; conserver les ACL du registre d'authentification. Le placement exact des nouvelles références doit être qualifié à partir des mécanismes existants, sans élargir les droits du registre privé. Un cache de résolution conserve la version, l'émetteur et la portée de visibilité ; une réponse restreinte ne devient jamais une entrée publique.

Premières recettes : un Sujet synthétique sans compte, plusieurs Doubles dont deux du même observateur ; stabilité après révision, nouvelle identité pour un autre Double, homonymes, collision forcée, rejeu concurrent, panne et reprise, séparation des vues autorisées et refus des liaisons conflictuelles. Vérifier également la non-régression de la classe 1 authentifiée et de la classe 3. Le premier incrément s'arrête aux références documentaires et à leur résolution, non à la génération d'une persona.

## 2. La collision n'est pas une erreur de protocole

Pour `n` codes indépendamment générés dans un espace de `M = 2^40` valeurs, la probabilité approximative d'au moins une collision parmi l'ensemble est :

`P(collision quelconque) ≈ 1 − exp(−n(n−1)/(2M))`.

Ce n'est **pas** la probabilité qu'un code précis soit ambigu. Pour une référence donnée confrontée à `n−1` autres attributions aléatoires :

`P(au moins un homonyme) ≈ 1 − exp(−(n−1)/M)`.

Ces probabilités décrivent des tirages aléatoires honnêtes, **pas** le risque d'imitations délibérées, de spam, de détournement ou de squattage de codes, lesquels nécessitent leurs propres défenses.

Une recherche peut légitimement retourner zéro, un ou plusieurs enregistrements. Les résultats contextuels sont classés, pas effacés arbitrairement par un filtre supposé infaillible.

## 3. Le modèle de données : dissocier les identités

Un **3Code** est une étiquette publique pouvant être partagée.

Un **enregistrement** est un objet distinct, doté d'un identifiant technique stable, d'une provenance, d'une autorité de modification et d'un historique de révisions.

Une **association** relie un enregistrement à une ou plusieurs URL et à des métadonnées facultatives : titre, description, langue, catégorie, hashtags, géolocalisation déclarée et temporalité.

Il peut exister :
- plusieurs enregistrements indépendants pour un même 3Code ;
- plusieurs URL pour un même enregistrement ;
- plusieurs 3Code pour une même ressource ;
- des états provisoires, des révocations et des divergences détectables.

Le **droit de modifier un enregistrement** ne découle jamais de la simple connaissance de son code.

### Journal d'événements commun aux classes 1 et 3 (18 décembre 2026)

Décision du Principal : rester simple. Pour le parcours d’enrôlement de classe 1, le minimum fonctionnel initial est « un email, un 3Code », avec un journal d'événements. Précision du Principal du 18 décembre 2026 : une identité peut avoir plusieurs adresses électroniques. Chaque adresse vérifiée selon la preuve effectivement disponible est associée à au plus un identifiant personnel actif dans le fournisseur initial ; les adresses principales et secondaires d'une même identité résolvent le même 3Code. Un rattachement supplémentaire produit un événement `email_linked`, sans créer de compte, de code, de moyen de connexion ni de mandat supplémentaire. La connaissance d'une adresse ou le champ From seul ne constituent pas une preuve de provenance du message. Une demande répétée correctement vérifiée retrouve le même identifiant, sans nouvelle attribution. Ce régime ne constitue pas une déduplication mondiale des personnes physiques. Les cas de changement d'adresse, perte d'accès ou contestation seront traités progressivement selon les difficultés réelles, en conservant la stabilité du code.

Les classes 1 et 3 partagent le même contrat de journalisation, étendu à la classe 2 dans le contrat documentaire du 22 décembre : une suite d'événements datés, ordonnés et ajoutés sans réécriture de l'histoire, rattachée à l'enregistrement technique stable et donc à son 3Code qualifié par le fournisseur. En cas d'homonymie, les journaux restent distincts. Chaque événement porte au minimum un type, une date, un identifiant stable et, lorsqu'elle existe, une référence à la demande ou à la preuve. L'attribution constitue le premier événement ; les modifications, restitutions, révocations et corrections ultérieures sont ajoutées au fil des opérations effectivement offertes. Les écritures d'état et de journal doivent réussir ensemble, avec idempotence lors du retraitement d'une demande. Une correction est un nouvel événement.

Le journal est privé par défaut ; le code communicable ne donne aucun droit de consulter le courrier, les preuves ou l'historique privé. Ne pas recopier le message brut, les secrets ou les jetons dans ce journal. Réutiliser la persistance du service, sans imposer de blockchain, de nouveau bus d'événements ni une architecture complète d'event sourcing. Pour le premier incrément, une table d'événements et la transaction d'attribution suffisent. Le mécanisme doit être réutilisable en classes 2 et 3 sans imposer un stockage commun à toutes les instances.

L'état de l'art sur la certification, la déduplication, les attestations, l'usurpation et la portabilité reste une réserve de recherche ; ne pas en faire des prérequis au premier enrôlement. Les garanties déjà nécessaires à l'authentification, à l'intégrité de l'attribution et à la confidentialité ne sont pas supprimées.

### Cas d'application — identité des éditions des Livres vivants (4 décembre 2026)

La [décision canonique](https://github.com/JeanHuguesRobert/barons-Mariani/blob/95725d36bac595c47e9359f10902d227924ce0a4/research/livre_vivant.md) attribue le 3Code d'une édition dès sa naissance en préparation. Le gel conserve ce code et crée un successeur distinct, doté d'un nouveau code. L'identité technique de l'édition ne se confond ni avec celle d'une révision ni avec celle d'un exemplaire. Dans le registrar maîtrisé, le régime initial rejette les collisions par nouveau tirage et réservation atomique ; cela ne change pas le protocole fédéré qui accepte les homonymies. Supabase de John est le registre opérationnel des Livres vivants. Le lien historique conserve son référent ; une destination dynamique de contribution est distincte. Implémentation à coordonner avec #323 et #353.

### Régime opérationnel initial : attribution et crédit renouvelable (5 décembre 2026)

Décision du concepteur : dans notre service initial, John est l'unique source de nouveaux 3Codes. Pas de génération autonome par les usagers pour l'instant. La liberté de génération du protocole fédéré reste une perspective distincte, non une capacité offerte par ce service.

Chaque usager dispose par défaut d'un crédit renouvelable de **20 codes attribués mais non enregistrés**. Une réserve peut être générique ou affectée à une destination (par exemple un modèle de tract) ; les deux consomment le même crédit. L'affectation ne vaut pas enregistrement. Chaque attribution consomme une unité ; le premier enregistrement effectif ou la restitution définitive d'un code inutilisé la libère exactement une fois. Un code restitué n'est pas réattribué. Les exceptions au quota sont traitées manuellement, sans augmentation automatique. Le quota limite le stock en attente, non le nombre cumulé d'enregistrements.

Dans le registre PostgreSQL/Supabase de John, contrôler le crédit et réserver les nouveaux codes dans une même transaction atomique, y compris pour les lots concurrents ; distinguer identité d'usager, code attribué, affectation facultative, enregistrement et restitution. Les demandes répétées doivent être idempotentes ; les doublons d'enregistrement ou de restitution ne libèrent aucun crédit supplémentaire. Un code attribué n'est ni un secret ni une preuve de l'existence matérielle d'un objet. L'attribution de codes internes d'édition est distincte du quota des usagers. Les règles exactes d'identification des usagers et de traitement des demandes partielles restent à préciser dans #323. Ce contrat n'atteste pas encore son implémentation.

### Enregistrement simplifié : Web et attribution directe par courriel (5 décembre 2026)

Trois chemins convergent vers le même enregistrement pérenne : (1) enregistrement par courriel d'un 3Code déjà réservé ; (2) enregistrement Web d'un 3Code réservé, sans compte supplémentaire ni ressaisie de l'adresse email déjà connue de John ; (3) demande d'enregistrement par courriel sans 3Code préalablement réservé, auquel cas John attribue et enregistre le nouveau code dans une seule transaction. Ce dernier chemin ne laisse aucun crédit immobilisé et reste possible même si les 20 crédits sont occupés : le quota porte exclusivement sur les attributions non enregistrées.

Pour le chemin Web, distinguer la référence publique du droit d'enregistrer : la connaissance d'un 3Code ne constitue pas un secret ni une authentification. Utiliser une preuve d'autorité liée à la réservation, par exemple un lien individuel d'enregistrement délivré avec le lot, sans imposer de connexion ou de nouveau courriel à l'usager. John peut adresser au titulaire une confirmation informative après enregistrement, avec une voie de contestation ; aucune validation supplémentaire obligatoire dans le parcours nominal. Ne pas exposer l'adresse du titulaire dans la résolution publique. Le mécanisme précis de preuve d'autorité reste à spécifier dans #323.

Pour le chemin direct par courriel, John crée l'identité technique et son code, enregistre les associations et confirme le résultat au demandeur. Le registre conserve une clé d'idempotence de la demande : un retraitement du même message ne doit ni créer un autre code ni modifier deux fois les crédits. Les demandes de lots suivent la même logique. L'enregistrement d'une référence numérique n'atteste pas l'impression ou la circulation matérielle de l'objet. La réservation est une faculté et non un préalable obligatoire.

## 4. Opérations conceptuelles

| Opération | Effet |
|---|---|
| `generate()` | Génération locale dans la cible fédérée ; réservée à John dans le régime initial |
| `allocate(user, count, purpose?)` | Attribution par John, crédit contrôlé atomiquement |
| `returnAllocation(allocationId)` | Restitution définitive autorisée, libération unique du crédit |
| `register(code, links, metadata)` | Enregistrement d'un code réservé, par Web ou courriel, avec autorité appropriée |
| `allocateAndRegister(user, links, metadata, requestId)` | Attribution et enregistrement atomiques sur demande par courriel, sans réservation préalable ni crédit durablement immobilisé |
| `resolve(code, context?)` | Recherche et classement des enregistrements candidats |
| `update(recordId, revision, authority)` | Modification autorisée d'un enregistrement |
| `revoke(recordId, authority)` | Révocation attestée et propagée |
| `render(code, medium)` | Représentation texte, URL, QR ou étiquette |

Les formes exactes des API, les schémas et les règles de confiance restent à spécifier. Le protocole doit séparer **identifiant humain, identité technique, autorité et localisation de stockage**.

## 5. Registrars fédérés et principe de localité

Un registrar peut stocker des enregistrements primaires, des répliques durables, des caches et un index de découverte.

Le réseau envisagé est maillé : les registrars échangent des lots d'enregistrements et de révocations, recherchent des pairs et relaient des requêtes sans imposer de registrar central mondial.

**Principe : les références sont globales ; les opérations sont locales ; leur coordination est fractale.**

La résolution commence au plus près du demandeur et élargit le champ si les indices et les réponses disponibles ne suffisent pas.

Pendant une partition réseau :
- génération et enregistrement local restent possibles ;
- les résultats peuvent être incomplets ou périmés et doivent être annoncés comme tels ;
- les changements autorisés concurrents ne doivent pas être résolus silencieusement par simple dernier horodatage ;
- la reconnexion doit permettre anti-entropie, détection des divergences et réconciliation contrôlée.

**Une autorité canonique de modification n'implique pas un serveur canonique unique.** La portabilité de cette autorité après la disparition d'un registrar reste un problème majeur à résoudre.

### Persistance des classes 1 et 3 et FractaCache (18 décembre 2026)

Décision du Principal : les attributions confirmées, enregistrements, associations, réservations, crédits, révocations et journaux nécessaires des deux classes doivent survivre à la perte de Fracta2. Pour les registrars initiaux de John, Supabase JHN est le stockage durable retenu (le registre des éditions des Livres Vivants y existe déjà). Ce choix de placement ne crée ni registre mondial obligatoire ni dépendance universelle au fournisseur Supabase. Conserver les autorités de chaque registrar et leurs localités distinctes. Les autres instances choisissent leur propre persistance et leur chemin de récupération, proportionnés aux enjeux. Voir [Locality Principle — FractaCache et FractaNodes reconstructibles](locality_principle.md#1213-reconstructible-fractanodes-and-proportionate-damage-control-principal-clarification-2026-12-18) et [Measured Risk](measured_risk.md).

Fracta2 peut accélérer la résolution, la génération des projections, le rendu des QR codes et les calculs par des caches reconstruisibles. Les attributions et modifications acquittées, y compris les crédits et l'événement correspondant, ne dépendent pas de la survie d'une file locale volatile. Ne pas confondre cache de lecture, travail provisoire, réplique durable et autorité d'écriture. En cas d'indisponibilité du stockage de John, une lecture en cache peut rester utile avec son état de fraîcheur explicite ; ne pas annoncer un nouvel enregistrement comme acquis tant que la persistance requise n'est pas effective. Le régime fédéré demeure compatible avec d'autres registrars autonomes dont les écritures sont durablement engagées dans leur propre localité. Pas de changement du format, du quota ou de la sémantique des collisions. Tester la reconstruction d'un résolveur depuis une localité de travail vide et la continuité des références historiques avant d'ajouter des mécanismes de haute disponibilité coûteux.

## 6. Résolution progressive et courrier électronique

Une requête peut fournir rapidement les réponses présentes en cache, puis être complétée si un résultat plus récent, une révocation ou un meilleur candidat est découvert.

La continuation de recherche peut être identifiée par un `query_id` et ses notifications regroupées dans un même fil de courriels. Des limites de durée, d'envoi et de conservation sont nécessaires.

Les registrars devraient relayer des identifiants techniques de requête plutôt que propager à tout le maillage l'adresse e-mail du demandeur.

L'e-mail peut aussi servir à confirmer des actions, mais **le contrôle d'une boîte mail n'établit ni identité civile ni propriété d'une URL**.

Le protocole doit éviter qu'un déploiement de grande taille serve au suivi non consenti des consultations de références.

## 7. Standards à réutiliser

Ne pas réinventer les primitives existantes :
- Douglas Crockford, [Base32 for Humans](https://www.crockford.com/base32) : alphabet de représentation.
- [RFC 8288 — Web Linking](https://www.rfc-editor.org/rfc/rfc8288) et [RFC 9264 — Linkset](https://www.rfc-editor.org/rfc/rfc9264) : liens typés et représentation d'associations multiples.
- [GS1 Digital Link, principes transférables](https://gs1.github.io/DigitalLinkDocs/principles/) et [standard du résolveur GS1](https://ref.gs1.org/standards/resolver/1.2.1/) : séparation identifiant/destination et sélection de liens.
- [IPNS](https://docs.ipfs.tech/concepts/ipns/) et [GNU Name System](https://docs.gnunet.org/v0.24.x/users/gns.html) : références distribuées, gestion des modifications et espaces de nommage.

Ces systèmes sont des **précédents et références techniques**, non des implémentations équivalentes de 3Code. En particulier, GS1 et IPNS ne fournissent pas nativement la sémantique 3Code des **collisions volontaires au niveau de la référence humaine**.

Les réponses d'un registrar pourront inclure un `Linkset` par enregistrement candidat, mais une enveloppe propre à 3Code sera nécessaire pour exposer **plusieurs enregistrements homonymes**, avec provenance, statut et niveau de fraîcheur.

## Mise en oeuvre pilote limitee — 19 novembre 2026

La proposition generale reste independante du premier cas d'usage.
Le registrar C.O.R.S.I.C.A. / KYS commence avec un seul operateur et
limite ses enregistrements aux **Bouteilles a la Mer**, exemplaires
singuliers lies a une campagne contributive. Il ne propose pas encore
l'association libre de tout 3Code a une URL arbitraire. Ce choix
d'exploitation ne reduit ni le protocole general, ni la liberte de
generation des codes, ni la future confederation.

La procedure initiale conserve le code public, un record_id stable,
un identifiant d'exemplaire, le registrar d'origine, le mode de
controle par cle privee, la politique de publication acceptee, le
challenge d'un courriel entrant et un journal local d'evenements
avec empreintes chainees. Les enregistrements du pilote pourront
ulterieurement adopter des preuves plus fortes sans perdre leur
identite technique ni leur historique initial.

Un courriel recu ne prouve ni identite civile, ni propriete, ni
authenticite materielle. Les empreintes conservees localement ne
constituent pas une preuve independante du registrar. La federation,
la signature des controleurs, le transfert d'autorite et les
revocations distribuees ne sont pas encore deployes. La promotion
reste modeste ; les defenses evolueront selon les besoins et
incidents effectivement observes.

## 8. MVP et Test du Réel

**Service pilote envisagé : C.O.R.S.I.C.A., via KYS Services, sur `services.acorsica.org/3code`.** Cette URL est une destination candidate : cette publication GitHub n'est pas une preuve de déploiement du service.

Progression minimale :
1. Génération locale correcte et vérifiable ; documentation publique, normalisation et tests de conformité.
2. Premier registrar : enregistrement, associations multiples, recherche, modification autorisée, révocation, export ; interface Web et e-mail selon capacité de transport réellement disponible.
3. Second registrar indépendant : synchronisation, requête fédérée, gestion des mêmes codes et reprise après partition simulée.
4. Publication du service avec contrôle de l'abus, consentement, traçabilité des modifications et procédures de sauvegarde.

**Critères de réussite :**
- une personne peut créer, enregistrer et retrouver une référence sans compte obligatoire ;
- une autre implémentation peut interopérer en suivant seulement la documentation et les tests ;
- deux registrars conservent les enregistrements et leurs révocations sans écraser silencieusement des modifications concurrentes.

**Non-objectifs initiaux :** annuaire planétaire complet, algorithme sémantique propriétaire, blockchain, consensus mondial des attributions, comptes obligatoires, garantie absolue de conservation.

L'adjectif **« pérenne » désigne un objectif de conception**, dépendant de la continuité des opérateurs, de la portabilité de l'autorité et de la réplication ; aucune durée de vie n'est garantie par neuf caractères.

## 9. Statut et gouvernance

3Code doit pouvoir être mis en œuvre par un registrar tiers **sans licence exclusive ni autorisation discrétionnaire de C.O.R.S.I.C.A.** L'association peut inaugurer le service et publier une implémentation de référence ; elle ne devient pas pour autant propriétaire des codes générés par le public.

La présente publication est une **présentation canonique de travail**, non une spécification finalisée ni une norme adoptée. Les décisions techniques resteront corrigibles à la lumière des tests du réel.

---

*3Code — Three Code. Free Code. Des références humaines, des ressources numériques, une résolution distribuée.*

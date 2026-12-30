---
schema: cogentia.agent_skill/v1
id: cogentia.contextual-discussion-contribution
version: 18
status: experimental
name: contextual-discussion-contribution
title: "Contribution contextualisée au débat — assistance à la rédaction de commentaires"
description: >
  Prepare a useful, factual and reasoned contribution to an existing publication
  or discussion on Facebook, a blog, forum, Substack or other surface.
  Read the actual publication and existing discussion, resolve implicit references,
  verify relevant current facts, retrieve applicable Corpus sources and distinguish
  observations, causes, ends and solutions. Offer a draft or a useful question;
  optionally compose in the selected editor through the existing Navigation Assistant
  and COP form assistance. Never submit as part of this method.
author: Institut Mariani / C.O.R.S.I.C.A.
date: '2026-12-21'
last_modified_at: '2026-12-30'
license: CC BY-SA 4.0
language: fr
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: experimental
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/skills/contextual-discussion-contribution/SKILL.md
triggers:
  - assist drafting a comment on an existing publication or discussion
  - contextual discussion contribution or reply to a public argument
  - préparer ou améliorer un commentaire Facebook
  - commenter une publication existante sur une autre surface
inputs:
  - exact publication locator or unambiguous selected tab
  - publication and accessible discussion with coverage
  - relevant source evidence and authorized Corpus context
  - optional existing draft and requested contribution
outputs:
  - evidence-grounded discussion understanding and material uncertainties
  - useful concise draft or reason not to comment
  - sources supporting factual assertions
  - author directory lookup outcome and independent Principal choices about documentary representation and retention of own contribution
  - optional verified composition receipt without submission
effects: governed_write
requires:
  capabilities:
    - browser.hosted.inspect
    - corpus.read_public
    - browser.form.fill
governance:
  minimum_mandate: prepare
  may_disclose: false
  may_resolve_without_mandate: false
  may_widen_authority: false
  trace_minimum: material
sources:
  - skills/hosted-browser-fracta/SKILL.md
  - skills/corpus-evidence-retrieval/SKILL.md
  - skills/four-discourses/SKILL.md
  - research/grille_quatre_discours.md
  - docs/navigation-assistant.md
  - scripts/lib/browser-form-recipe-runner.js
  - docs/agent-skills-contract.md
---

# Contribution contextualisée au débat

## Finalité

Apporter une contribution utile à une discussion existante, plutôt que
produire une réaction générique ou répéter ce qui a déjà été dit. La
valeur ajoutée peut être un fait vérifié, une distinction, une correction,
une question ouverte, une proposition concrète ou une convergence.
Ne pas présumer qu'un commentaire est nécessaire. Le jugement éditorial
appartient au Principal. Cette méthode est indépendante de la surface ;
Facebook est le premier adaptateur de composition éprouvé.

## Rigueur épistémique et fidélité éditoriale — décision du Principal, 21 décembre 2026

Distinguer trois choses : la neutralité (abstention de prendre parti,
elle-même un choix situé), l'impartialité (application symétrique des
critères d'examen) et l'objectivité recherchée (confrontation au réel,
vérifiabilité et exposition à la contradiction). La sélection des faits,
questions, concepts et finalités comporte des choix ; ne pas présenter
un choix éditorial de l'assistant comme une objectivité sans point de vue.

Dans la G4D, les constats et explications causales (D1/D2) doivent être
étayés, les finalités (D3) peuvent être explicitement assumées, et les
solutions (D4) sont examinées quant à leurs mécanismes et à leur effectivité.
Une conviction déclarée ne dispense pas de l'épreuve du réel ; une
conviction radicale, au sens de traiter les causes profondes, n'est pas
en elle-même une erreur factuelle.

En rédaction assistée, distinguer la voix de l'auteur de celle de
l'assistant. Restituer fidèlement les positions effectivement exprimées
et les choix de style de l'auteur, sans les édulcorer au nom d'une
prétendue neutralité, ni lui attribuer des convictions inédites.
L'assistant garde sa rigueur et expose les contradictions matérielles ;
il ne se substitue pas silencieusement au jugement éditorial du Principal.
Une omission ou modification substantielle doit être signalée. Cette
règle ne change ni les mandats ni les limites de l'assistance : pas
d'optimisation d'une influence politique ciblée, pas de profilage,
pas d'autorité d'émission implicite. Distinguer une proposition de texte
exprimant les convictions déclarées de l'auteur d'une recommandation
politique formulée par l'assistant lui-même.

Les marqueurs éditoriaux explicitement demandés ne doivent pas être
omis sans explication. Pour JHN, lire les marqueurs personnels dans le [profil éditorial Ubikia](https://github.com/JeanHuguesRobert/JeanHuguesRobert/blob/main/.ubikia/profile.json) (`publicationPolicy.socialHashtags`) ; vérifier leur présence avant de restituer le brouillon. Cette préférence s'applique aussi aux partages et publications, indépendamment de ce Skill. Une subjectivité explicitée et exposée à la contradiction
vaut mieux qu'un point de vue dissimulé sous une prétention à l'objectivité.

## Procédure sémantique (avant composition)

1. **Identifier.** Lier l'URL de la publication, l'auteur, la date et
   l'instance/onglet si disponibles. Distinguer commentaire de premier
   niveau, réponse à un commentaire et rédaction d'une nouvelle publication.
   Une cible ambiguë ne permet pas une mutation. Lire le texte effectif,
   pas seulement le titre ou l'aperçu. Identifier ce qui est citation,
   contenu partagé, commentaire et brouillon.
2. **Comprendre.** Reformuler la question centrale et relever les
   références implicites matérielles. Examiner les dates et les acteurs
   nécessaires. Une hypothèse de contexte n'est pas une attribution certaine.
3. **Vérifier.** Mobiliser les moyens disponibles de recherche publique
   pour les faits d'actualité ou les références nécessaires, avec dates,
   sources primaires si accessibles, et sources contradictoires pertinentes.
   Distinguer annonce, promesse, décision, versement, réalisation et effet.
   Conserver les liens consultés et les assertions qu'ils soutiennent.
   Si l'accès manque, ne pas inventer une recherche ; limiter la contribution
   à ce que les éléments disponibles permettent de dire.
4. **Lire la discussion.** Relever les arguments, questions, objections et
   réponses effectivement accessibles, sans prétendre avoir lu tous les
   commentaires si des fils restent repliés ou si la surface filtre ou
   tronque. Étendre la lecture de manière proportionnée lorsque les
   arguments manquants pourraient changer la contribution. Ne pas traiter
   les allégations des participants comme des faits vérifiés. Ne pas établir
   de profils individuels ni inférer des caractéristiques personnelles.
5. **Mobiliser le Corpus.** Utiliser corpus-evidence-retrieval pour les
   concepts et textes pertinents, four-discourses pour distinguer constat,
   causes, finalités et solutions lorsque cela apporte de la clarté. Respecter
   les valeurs et choix expressément formulés par le Principal, sans lui
   attribuer une opinion inédite. Pour un débat politique, privilégier
   l'information factuelle, l'explication équilibrée des arguments et les
   questions de fond ; ne pas optimiser une influence politique ciblée
   sur des personnes ou groupes ni exploiter leurs caractéristiques.
   Chercher les convergences et la coopération, sans instrumentaliser
   l'interlocuteur. Ne pas divulguer du contexte privé non autorisé.
6. **Choisir la contribution.** Comparer le texte envisagé à la discussion :
   quelle information, distinction, question ou proposition apporte-t-il ?
   Si une expression caractéristique figure effectivement dans le texte
   de l'auteur, la reprendre brièvement et fidèlement, lorsque cela crée
   un lien sémantique naturel avec la contribution. Cette reprise sert
   à poursuivre une idée, à en préciser le sens ou à la questionner ;
   ne pas imiter une personnalité ni optimiser une persuasion ciblée.
   Préserver l'attribution et ne pas transformer une métaphore ou une
   accusation en fait établi. Exemple technique : reprendre le mot
   « ruissellement » pour introduire une autre acception du terme.

   Distinguer les faits des interprétations et du jugement du Principal.
   Éliminer les attaques personnelles, imputations non étayées, répétitions
   et liens décoratifs. Donner les références nécessaires à la vérification.
   Ne pas chercher systématiquement à introduire un projet du Corpus.
   Une question de clarification ou l'absence de commentaire peut être
   le meilleur résultat.
7. **Préparer et restituer.** Produire un brouillon dans la langue et le
   format appropriés. Expliquer brièvement la valeur ajoutée, les sources et
   les incertitudes matérielles. Lorsque le Principal souhaite seulement
   une analyse ou un texte, s'arrêter ici. La préparation n'est pas un
   mandat de composition, et la composition n'est pas une publication.

## Continuité documentaire et préférences éditoriales

Pour le Principal Jean Hugues Noël Robert (préférence explicitée le
21 décembre 2026), préférer la vue « Tous les commentaires » au classement
« Plus pertinent ». Observer le filtre effectif, distinguer commentaires
chargés, réponses repliées et limite de lecture ; ne pas assimiler le
libellé « Tous les commentaires » à une lecture exhaustive. Utiliser le
contrôle de lecture admis ou demander le geste nécessaire si indisponible.
Relire après toute modification significative de la discussion.

Pour une contribution pertinente aux travaux publics du Principal,
proposer un ou deux liens vers les textes directement utiles à son
approfondissement et les hashtags personnels du profil éditorial et les hashtags thématiques pertinents. Les liens doivent être vérifiés ; les
hashtags relèvent du choix éditorial, pas du profil de l'interlocuteur.
Ne pas transformer un commentaire en publicité sans rapport avec le sujet.

### Destination des liens — préférence du Principal, 26 décembre 2026

Distinguer l'adresse de lecture et la référence de provenance. Pour un
lecteur ordinaire, privilégier la publication éditorialisée effectivement
accessible (article du blog, chronique ou chapitre de Livre Vivant),
plutôt que son fichier source GitHub. Vérifier la correspondance du sujet,
du contenu et, si elle importe, de la version, ainsi que l'accès réel
et l'ancre précise. Si le texte intégral est nécessaire et que la
publication éditorialisée n'en offre qu'une synthèse, le portail public
du Corpus peut fournir une vue de lecture du document source ; à défaut,
conserver le lien GitHub. Pour une référence scientifique externe, le DOI
ou la page de publication restent pertinents. Ne pas substituer une page
d'accueil générique ou une publication seulement prévue au document visé.

Dans le paquet de mémoire, préserver séparément les références canoniques
et versionnées utiles à la provenance et à la reconstruction, ainsi que
le locateur réellement publié. Une URL de lecture ne remplace pas
l'identité de la source. Ne pas modifier rétroactivement un commentaire
publié sans décision du Principal. Ce choix éditorial ne change ni la
politique de divulgation ni l'autorité de publication.

### Capitalisation documentaire pour Corsica2038

Préférence du Principal, 21 décembre 2026 : une recherche préalable à
un commentaire peut aussi révéler des sources utiles au diagnostic de
l'état de la Corse et à la compréhension des différents projets publics.
Repérer ces sources même lorsqu'elles ne sont pas retenues dans le
commentaire. Signaler séparément leur référence vérifiable, leur auteur
ou institution, date de publication, période et périmètre des données,
apport et question restant à instruire. Distinguer constats documentés,
hypothèses causales, finalités, propositions, décisions et résultats
observés (G4D). Présenter les différents projets sur des critères
d'examen symétriques, sans profilage ni ciblage des interlocuteurs.

Rapprocher les références du dossier existant
https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/research/autonomia/corsica2038_contre_rapport_pruspettiva2050.md
et des travaux thématiques pertinents.

Décision du Principal du 21 décembre 2026 : l'inscription documentaire
est une étape effective du workflow, pas une simple recommandation à
lui soumettre. Dès la fin de la recherche, indépendamment de la rédaction
ou du geste de publication, transmettre le lot de références publiques
consultées et pertinentes au mécanisme existant de l'observatoire #180.
Depuis le checkout canonique barons-Mariani, utiliser
`node projects/2038/research/ochju/ingest-sources.mjs --apply`,
avec le tableau JSON sur stdin, selon le contrat documenté dans
projects/2038/annexes/sources-et-programme.md. Chaque objet comporte
url, title, publisher, published, period, scope, kind, locator,
relevance, question, checked_on, chapters et topics. Ne pas inventer
les métadonnées manquantes. Ne transmettre ni texte social ni profil
personnel ; uniquement les références publiques et leur pertinence
documentaire. Dédupliquer, respecter le reçu et vérifier l'écriture.
Si changed, effectuer le commit ciblé et la publication Git selon
les mandats et le protocole de mainline existants ; vérifier la révision
partagée. En cas de conflit, reprendre le registre sans écrasement ;
si l'accès manque, signaler le lot non versé plutôt que prétendre
l'opération réussie. Ne pas demander une validation répétitive pour
l'inscription des références dans ce périmètre autorisé.

Une source repérée n'est pas une proposition programmatique adoptée ;
ne pas modifier le programme automatiquement. La capitalisation
documentaire et la rédaction du commentaire sont deux produits
distincts de la même recherche. Le déclenchement reste lié à
l'exécution de ce Skill ; aucun processus d'écoute permanente.

### Continuité des contributions et annuaire — décision du Principal, 21 décembre 2026

Toute préparation d'un commentaire est une occasion de continuité documentaire,
même lors d'un premier échange. Identifier l'auteur de la publication et son
locateur stable, puis rechercher en lecture seule sa représentation située dans
l'annuaire des Subjects d'Inseme. Réutiliser une correspondance établie ;
privilégier la référence externe sourcée plutôt que le seul nom. Distinguer
absence constatée, recherche incomplète et identité ambiguë. Ne pas traiter une
absence de résultat sur un seul slug comme une recherche exhaustive.

### Mémoire relationnelle — clarification du Principal, 24 décembre 2026

La cartographie émerge de l'exploration du Territoire : la capitalisation
cognitive doit autant que possible être un sous-produit des activités
ordinaires du Principal, plutôt qu'une tâche supplémentaire. À l'occasion
d'une nouvelle contribution, lorsqu'un Double documentaire est identifié,
consulter spontanément les références autorisées de nos échanges antérieurs
avec ce référent, en suivant les Interaction Packets canoniques. Mobiliser
seulement les échanges pertinents pour la discussion présente, y compris les
questions laissées ouvertes, les objections et les réponses effectivement
observées. Distinguer une contribution unilatérale, une réponse et un accord :
ne jamais fabriquer une réciprocité, une proximité personnelle ou une
adhésion. Lorsque cela apporte une valeur réelle au commentaire, rappeler
naturellement un échange antérieur, avec sa date ou son lien si utile.
La familiarité positive peut ainsi résulter de la continuité effective des
échanges, sans mise en scène de familiarité ni stratégie de ciblage.
Réutiliser les connaissances déjà acquises, sans demander au Principal de
se souvenir des détails ou de les rechercher lui-même. Ne pas imposer un
rappel artificiel à chaque contribution. La visibilité des sources et les
décisions de rétention demeurent applicables. Aucune collecte permanente
ni nouveau registre.

### Exploration documentaire de proche en proche — orientation du 24 décembre 2026

Une publication peut aussi faire découvrir des Sujets autres que son auteur.
Lorsque leur rôle public est directement pertinent pour le dossier étudié,
identifier les personnes et organisations nommément citées, vérifier leurs
fonctions dans des sources indépendantes et rechercher leurs représentations
existantes. Distinguer une simple citation, une relation institutionnelle
établie et une affirmation attribuée à l'auteur. Dater et sourcer les relations ;
ne pas transformer un lien documentaire en relation personnelle avec JHN.

Pour l'annuaire corse de JHN, le Principal précise le 24 décembre 2026
que la pertinence territoriale s'apprécie à l'échelle de la Corse :
une notoriété extérieure ne justifie pas à elle seule une inscription.
Privilégier les liens documentaires pertinents avec les affaires corses
et les interlocuteurs choisis par le Principal. Une source extérieure
peut enrichir le dossier étudié sans devenir un Sujet de l'annuaire.
Ce périmètre ne constitue ni une notation d'influence politique ni
une autorisation de profilage individuel.

Préparer un nombre borné de candidats à partir du sujet effectivement exploré,
sans exploration récursive automatique des personnes liées. La pertinence
documentaire et les responsabilités publiques établies priment sur la
popularité ou la fréquence des citations. Ni notation d'influence politique
individuelle, ni inférence de convictions, ni dispositif de ciblage.
Les décisions de création et de divulgation existantes demeurent applicables.
Ce prolongement est une application de la [Cartographie Organique](https://github.com/JeanHuguesRobert/inseme/blob/main/research/cop_memory_map_territory.md#organic-cartography--principal-clarification-2026-12-24).

Au retour du brouillon, signaler sobrement si la représentation existe ou non
(et les éventuelles incertitudes matérielles). Si elle manque, proposer au
Principal de créer une représentation documentaire minimale « auteur vu de JHN ».
Lui proposer aussi, indépendamment, de conserver la référence de sa propre
contribution lorsqu'il souhaite pouvoir retrouver cet échange. Ces deux choix
appartiennent au Principal ; aucun ne découle automatiquement de la rédaction,
de l'insertion ou de la publication. Ne pas interrompre inutilement la rédaction
pour poser ces questions ; une décision déjà exprimée vaut pour son périmètre,
sans nouvelle demande de confirmation. Ne pas créer de fiche si le Principal
n'a pas choisi de le faire.

Pour JHN, privilégier la visibilité ouverte des représentations documentaires
fondées sur des sources publiques, conformément à sa décision du 21 décembre
2026. Point de vue et visibilité restent indépendants ; ne pas appliquer cette
préférence aux autres observateurs ni publier une donnée protégée de tiers.
Après accord, utiliser la projection documentaire existante
`packages/cop-host/src/entities/documentary-register.js` d'Inseme, à partir
d'une observation sourcée et versionnée dans le Corpus approprié, puis vérifier
le Subject, sa représentation située et le reçu FractaLog. Le Reality Test
Marc Savelli a qualifié le chemin ouvert pour les personnes vivantes.
La représentation n'est ni un compte, ni un agent, ni un mandat, ni un jumeau
souverain revendiqué par la personne. Si la visibilité choisie n'est pas prise
en charge, signaler le blocage sans élargir la visibilité.

Conserver séparément le lien de la publication, la référence du Subject et,
si le Principal l'a choisi, la trace de notre propre contribution. Distinguer
brouillon retenu et commentaire effectivement publié, dont la conservation
réutilise l'observation et la réconciliation ci-dessous. Pour une contribution
déjà conservée avec les références explicites `subject_ref` et
`representation_ref`, reprendre son Interaction Packet actuel, épinglé à
la révision Git, et la ligne obtenue par recherche ciblée de son slug via
`cogentia_instances_directory` sous autorité JHN. Réutiliser depuis Inseme
`node scripts/prepare-documentary-interaction-jhn.js`, entrée JSON
`{source, instance}`. Le chemin vérifie la garde GitHub, la révision actuelle,
la visibilité et la preuve de rétention, sans transporter le texte en SQL.
Si `already_referenced`, aucune nouvelle écriture ; si `ready`, préparer
avec `--sql` sur le canal opérateur autorisé, appliquer par la route SQL
administrative admise, puis relire l'annuaire et vérifier le reçu et le rejeu.
Ne pas ouvrir une identité restreinte ni fusionner une référence en conflit
pour permettre cet import. Une modification de texte ou un transfert entre
registres nécessite une réconciliation distincte. Cette voie ne crée pas
d'identité et ne constitue pas un mandat d'import automatique. Un agent froid
peut repartir de la recherche ciblée et suivre les locateurs versionnés
autorisés, sans historique de la conversation. Ne pas créer un
second annuaire, des profils politiques individuels, des inférences sur les
convictions ni un dispositif de ciblage. Une correspondance incertaine reste
un candidat, non une identité fusionnée. L'absence de référence n'empêche pas
la préparation du commentaire. Voir l'architecture des représentations situées
https://github.com/JeanHuguesRobert/inseme/blob/main/docs/provisional-twins-multi-instance.md
et le chantier https://github.com/JeanHuguesRobert/inseme/issues/204,
ainsi que la convergence DIASPORA
https://github.com/JeanHuguesRobert/barons-Mariani/blob/main/projects/diaspora/README.md.

## Suivi et conservation proportionnée après publication — 26 décembre 2026

Appliquer la [méthode générale des Interaction Packets](../../interaction_packets/PACKAGE.md#conservation-et-proportionnalité-probatoire--orientation-du-principal-26-décembre-2026).
Le Principal veut une mémoire utile à la poursuite des échanges, non une
conservation probatoire intégrale par défaut. P1 (permalien) ou P2 (permalien,
descriptif et références utiles) constituent le défaut ordinaire pour JHN
lorsqu'une décision de rétention est acquise. P0 reste possible pour une
interaction sans intérêt durable ; P3/P4 répondent à un besoin matériel de
conservation exacte ou de preuve renforcée. Ne pas demander une validation
répétitive du niveau ordinaire dans un périmètre déjà autorisé ; respecter
les décisions distinctes de rétention et de divulgation.

Après le geste humain :
1. Constater dans la mesure utile la présence de notre contribution, son
   auteur, son locateur stable, le parent, la date et l'état de l'observation.
   Le témoignage du Principal sur son propre acte reste distinct du constat
   de la plateforme. Une retouche ne doit pas être remplacée par le brouillon.
2. Choisir le niveau selon la conséquence d'une perte et la finalité du
   suivi. Pour la continuité relationnelle, un objet, une contribution
   résumée et les références canoniques pertinentes suffisent souvent.
   Distinguer une contribution unilatérale, une réponse et un accord.
3. Ne conserver durablement le texte complet que lorsque P3/P4 est
   justifié ; utiliser une copie déjà disponible et autorisée plutôt que
   la reproduire. En présence d'un risque concret et d'une demande de
   preuve, capturer sans attendre les éléments proportionnés disponibles.
4. Suivre la référence depuis le Double documentaire, sans dupliquer le
   texte ni hydrater tout l'historique. Une perte ultérieure du locateur
   laisse éventuellement un descriptif utilisable, pas une preuve de
   suppression ou du texte exact.
5. Pour P1/P2 sans corps de texte, le planificateur de rattachement
   accepte désormais le paquet minimal selon le contrat documenté dans
   [Interaction Packets](../../interaction_packets/PACKAGE.md#conservation-et-proportionnalité-probatoire--orientation-du-principal-26-décembre-2026).
   Utiliser le chemin opérateur existant, sans requête automatique vers le
   permalien ; préparer, appliquer sous autorité et vérifier le reçu et
   le rejeu. Les contrôles de garde, de visibilité, d'identité et
   d'idempotence restent applicables. Le chemin sans snapshot a passé
   les tests synthétiques sur Fracta2 ; le premier rattachement P1/P2
   réel reste à constater ([Inseme #204](https://github.com/JeanHuguesRobert/inseme/issues/204)).
   Pour P3/P4, privilégier la référence épinglée à une copie exacte
   déjà conservée dans le journal d'apparitions et, pour P4, aux pièces
   complémentaires existantes selon le contrat Interaction Packets.
   Le lecteur qualifié vérifie leur intégrité et leur garde, sans copie
   supplémentaire dans le registre ou l'annuaire. La valeur probatoire
   des pièces demeure affaire de Judgement. Ne pas supprimer les traces
   déjà conservées ; les autres formats de preuve restent à qualifier.

## Raccordement à l'Assistant de Navigation

Réutiliser le Skill hosted-browser-fracta pour la cible navigateur.
Les étapes cognitives précédentes sont communes aux surfaces.
Pour une composition demandée et admise :

- Inspecter la cible exacte via browser.hosted.inspect, action structure,
  browser_instance_id, tab_id, expected_url, include_element_identity=true.
  Vérifier la discussion associée et l'état du brouillon ; ne pas écraser
  une retouche du Principal. En cas de brouillon inconnu ou de changement
  matériel, préserver le texte et présenter la proposition séparément.
- Facebook, commentaire de premier niveau : semantic_role
  facebook.comment-composer, field_kind contenteditable, sélection unique.
  Utiliser prepareFormAssistRequest dans scripts/lib/browser-form-recipe-runner.js
  avec operation replace-all, puis la requête canonique John, par la voie
  autorisée. Le Core choisit le moteur observé (Lexical, autre réalisation
  éprouvée). Ne pas créer un script de saisie spécifique à la conversation.
- Les autres surfaces utilisent le même contrat sémantique, mais une
  reconnaissance d'éditeur adaptée et éprouvée est nécessaire. Ne pas
  confondre l'existence d'un champ éditable avec sa qualification comme
  compositeur de commentaire. Si le rôle n'est pas pris en charge,
  retourner le brouillon et le besoin technique.
- Contrôler le reçu réel : requête et identité de cible concordantes,
  longueur et contenu relus, submitted=false, effet externe nul. Si
  l'effet est incertain, observer avant tout nouvel essai. La longueur
  seule ne suffit pas à établir l'identité du texte.
- Laisser le brouillon disponible pour le jugement humain. Aucun clic
  Envoyer/Publier/Partager, aucune touche de soumission. Une éventuelle
  observation après le geste humain est une opération distincte.

## Observation après le geste humain

Sur demande de vérification de notre propre commentaire publié, distinguer
la constatation de sa présence de la corrélation à une apparition stable.
Le programme opérateur `scripts/ops/observe-facebook-comment.mjs`, depuis
les checkouts canoniques Cogentia et Ubikia et sous le mandat de lecture
applicable, accepte le parent, notre identité de publication et le texte
final attendu, l'instance et l'onglet. Il recherche uniquement ce commentaire
dans la boîte de discussion visible, observe son permalien et prépare une
apparition avec le noyau générique Ubikia. Distinguer l'audience déclarée de
la publication parente (publique, restreinte ou inconnue), la visibilité
observée du commentaire et la visibilité choisie pour sa conservation.
Le lecteur Facebook vérifie le marqueur d'audience dans le dialogue de la
publication exacte et restitue `parent_audience` et sa preuve. Une audience
publique du parent ne suffit pas à démontrer que le commentaire est visible
par un lecteur indépendant (un commentaire peut être masqué). Ne pas
confondre absence de preuve avec audience restreinte attestée ; conserver
provisoirement sous accès restreint en cas d'incertitude et rendre celle-ci
explicite. Une décision distincte de conservation ouverte de notre propre
texte ne modifie pas l'observation originale ni l'audience de la plateforme. Si le Principal a retouché le texte, utiliser son texte final
confirmé ; ne pas assimiler un brouillon antérieur à la publication réelle.
Avec le journal antérieur autorisé en entrée, le programme prépare la
réconciliation, sans écrire ni émettre. Un conflit nécessite une observation
distincte, pas un écrasement. Le lecteur est une fonction de la bibliothèque
navigateur (browser-stdlib/adapters/facebook-comment.js), sélectionnée
par site et qualifiée sur Facebook réel le 21 décembre 2026, retouche
humaine comprise. Les cas sans permalien et les autres surfaces restent
à qualifier. Cette route opérateur n'est pas une nouvelle capacité MCP.

Voir la [documentation du navigateur](../../docs/navigation-assistant.md)
et le paquet Ubikia #45 ; la continuité d'identité et d'interactions reste
dans Inseme #204.

## Critères d'acceptation

Une contribution acceptable identifie la publication, résout autant que
nécessaire ses références implicites, tient compte de la discussion
réellement lue, établit ses faits avec les sources accessibles, ajoute
quelque chose de distinct et ne transforme pas un choix éditorial en
autorisation d'émission. Un reçu de composition ne prouve pas sa qualité
sémantique. Inversement, un bon brouillon ne prouve pas une capacité
d'édition opérationnelle.

Utiliser le [cas fictif](examples/fixture.md) puis les
[critères de recette](examples/acceptance.md). La validation structurelle,
la recette cognitive et la recette navigateur sont trois observations
distinctes. Pour transmettre un travail interrompu, réutiliser les
paquets cognitifs existants.

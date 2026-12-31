> **État au 31 décembre 2026 : dispositif retiré.**
>
> La chaîne `Principal issuer → Grant root → registre d'autorisations` décrite par ce document a été supprimée. Le runtime actuel utilise directement le Mandat effectif et la réservation COP ; le broker crée le `PrivilegedEffectClaim`, exécute, puis règle la réservation sur le reçu observé. Ce document est conservé comme trace historique du dispositif abandonné.

---
title: "COP — Pont de confiance Principal, signature et émission privilégiée"
author: "Institut Mariani / C.O.R.S.I.C.A."
affiliation: "Institut Mariani / C.O.R.S.I.C.A."
date: "2026-11-07"
last_modified_at: "2026-12-31"
version: "0.8"
status: "working-paper"
language: "fr"
license: "CC BY-SA 4.0"
document_role: "operational"
document_kind: "technical-note"
visibility: "public"
update_policy: "UP-DEFAULT-REVIEWED"
related_documents:
  - "docs/cop-proportionate-risk-implementation.md"
  - "docs/cogentia-super-install.md"
  - "research/integration/fractanet_principal_trust_2026-11-05.md"
  - "research/integration/proportionate_privileged_maintenance_2026-11-07.md"
provenance:
  origin_type: "conversation"
  origin_repository: "JeanHuguesRobert/cogentia"
  origin_date: "2026-11-07"
  origin_ref: "da90be8c17e25789389c4adefc947ff5fba58aed"
  derived_from: []
review:
  status: "unreviewed"
  reviewed_by: []
---

> **Archéologie — 8 novembre 2026 :** la voie d'enrôlement d'un mandat de maintenance du propriétaire (`enroll` et `restart_mcp`) est abandonnée et retirée des sources du broker. Ce document conserve l'historique de l'émission de mandats **pour les délégations distinctes**, mais ne prescrit plus d'émettre un mandat pour l'administration SSH/sudo de `fracta2` par son propriétaire. Voir [décision active](fractanode-owner-administration-2026-11-08.md).

# Pont d'issuer — réalisé et restant

> **Réorientation du Principal — 31 décembre 2026 (#285).** Les tranches
> historiques ci-dessous décrivent des réalisations et des choix successifs,
> pas une obligation de construire une nouvelle chaîne de défiance. La
> [tranche 10](#tranche-10--confiance-et-responsabilité-des-mandataires-31-décembre-2026)
> corrige la priorité et la méthode de reprise. Ne pas poursuivre par défaut
> la multiplication des gardes, des identités et des contrôles de jugement.


## Réalisé, avec tests

- `scripts/super/principal-effect-issuer.mjs` : vérifie une approbation SSHSIG indépendante sous namespace `cogentia-super-effect-v1`, la signature des octets canoniques de la proposition, Principal, acteur, validité courte, mandat/version, réservation identifiée, cible, `super`, hash de la commande exacte, récupération déclarée. Il ne crée PAS de grant.
- `scripts/lib/principal-super-effect-admission.js` : compose cette vérification avec **le véritable évaluateur** de mandat du paquet Inseme COP et l'existence des événements de réservation/financement dans un magasin COP. Il ne crée PAS de grant. `issuerVerified=true` n'est qu'une dépendance injectée par un *issuer* protégé ; l'exposer au client serait une vulnérabilité. Les magasins non protégés ne conviennent pas à la production.
- Tests incluant une signature Ed25519 générée par `ssh-keygen -Y sign` et vérifiée par `ssh-keygen -Y verify`, y compris refus des octets modifiés, mauvaises cibles, expiration, mandat/version ou réservation erronés.
- Suite de tests enregistrée dans le FBF CI sans exposer de clé ni de secret réel.

## 7 novembre — Verrou anti-rejeu COP (réalisé dans le code)

- L'admission `admitSignedSuperEffect` vérifie maintenant les événements terminaux : une réservation historiquement émise mais **libérée ou soldée** ne peut plus servir à émettre un effet privilégié.
- `claimSignedSuperEffect` enregistre un événement `PrivilegedEffectClaim` unique dans **le même journal COP**, sur un topic dédié à l'identifiant de réservation. L'append explicite `seq=1` rend une deuxième émission impossible pour un store disposant d'une contrainte atomique `(topic, seq)` ; test vérifié avec deux handles sur un fichier SQLite Inseme réel.
- Un reçu `COP_CLAIMED_NOT_ISSUED` est délibérément distinct d'un grant root : une panne entre la claim COP et l'émission root laisse un acte non exécuté et **non rejouable automatiquement**. Une reprise nécessitera une réconciliation gouvernée du paquet et de la réservation, sans re-signature implicite.
- **Limite de confiance déterminante :** les tests peuvent injecter des simulateurs d'issuer et de vérification de signature. Ces fonctions ne sont **pas une surface MCP**, et leur seul résultat n'établit pas l'identité du Principal. En production, seuls du code et une clé publique installés sous le contrôle root, avec accès au registre COP également protégé, pourront les appeler. Ne pas propager un booléen `issuerVerified` reçu d'un client comme preuve.

## 7 novembre — Émetteur root et chemin d'enrôlement signés (source et prévisualisation)

L'infrastructure source complète désormais les primitives précédentes :

- `root-maintenance-mandate.mjs` accepte **une première déclaration v1 signée indépendamment** de `mandate:jhn:maintenance`, dans une portée limitée (`host.process.run`, nœud Fracta2, `super`, budget au plus 50 étapes et validité bornée). Elle crée atomiquement déclaration et budget dans le COP **root-owned**, sans produire de grant d'effet.
- `root-super-prepare.mjs` vérifie le mandat, réserve une étape COP, fabrique la proposition exacte à signer sous `cogentia-super-effect-v1`, et rend le travail traçable. Une réservation non revendiquée peut être libérée après expiration ; une claim déjà émise impose la réconciliation.
- `root-principal-effect-issue.mjs` vérifie la signature SSHSIG sur l'effet exact, la réservation courante et la claim unique, puis prépare un grant consommable dans le magasin de l'unique courtier `root`. Ce code refuse l'exécution hors du répertoire source root-owned et des magasins protégés.
- Le même processus `cogentia-super` expose les opérations internes `enroll`, `prepare`, `issue`, `run`. Aucune n'accepte une provenance d'autorité déclarée par le client à la place d'une signature réelle ; seul `run` exécute l'acte, après consommation de son grant. Les opérations d'issuer ne doivent jamais être ajoutées en tant que raccourcis de mutation MCP non authentifiés.
- `build-principal-issuer-bundle.py` produit un paquet déterministe de la fermeture des sources ; `verify-principal-issuer-bundle.py` valide la liste blanche et les hashes de chaque fichier. `install-principal-issuer-bundle.py` reste en prévisualisation par défaut et exige `--activate`, le privilège root et les empreintes explicites de l'archive et de la clé publique ; aucun mandat n'est généré par l'installation.

Les tests locaux prouvent une signature SSH réelle, un enrôlement canonique dans SQLite, une préparation bornée, une claim unique et la séparation `COP_CLAIMED_NOT_ISSUED` / `ROOT_GRANT_ISSUED_NOT_EXECUTED`. Ils ne démontrent pas encore une installation root ni un effet système sur Fracta2. **Une approbation de commande effectuée dans ChatGPT reste insuffisante pour attester une présence humaine au courtier.** À ce stade, SSHSIG depuis le ThinkPad est le canal initial ; un approbateur OAuth avec présence humaine vérifiée pourra ensuite diminuer le nombre de signatures manuelles pour la maintenance B.

## Dernière frontière avant activation

1. Depuis une session SSH du ThinkPad authentifiant le Principal, contrôler le paquet construit **après commit Git**, sa SHA256, et la SHA256 de la clé SSH effectivement contrôlée par l'humain ; installer une fois la version root-owned avec le script à activation explicite. Aucun code privilégié ne doit être importé depuis un dépôt non protégé.
2. Établir le mandat COP initial par une **proposition v1 effectivement signée sur le ThinkPad** (`cogentia-maintenance-mandate-v1`) et l'enregistrer dans le store protégé ; l'installation de la clé publique ne crée pas en elle-même ce mandat. Les futures évolutions doivent utiliser un amendement signé du même identifiant. Pour les actes B, une UI OAuth/approbation légère pourra produire une assertion de présence humaine exacte après enrôlement d'un issuer dédié ; une simple session ChatGPT ou un bouton d'app ne suffit pas.
3. Réaliser une admission transactionnelle **mandat actif + version + budget réservé non consommé + issuer approuvé + hash exact**, puis inscrire un grant à usage unique dans le registre root-owned lu par `cogentia-super`. Le contrôle refuse désormais une réservation soldée ou libérée et prend un verrou de claim à usage unique dans COP ; il reste à vérifier l'atomicité transversale et la cohérence entre ce journal et le registre root-owned du courtier, sans laisser une panne intermédiaire provoquer une double exécution.
4. Consommer le grant par le broker, obtenir un reçu corrélé, constater l'état réel de `mcp-cogentia.service`, puis seulement demander la reconnexion ChatGPT et vérifier les deux nouveaux outils (`cogentia_mcp_apps_demo`, `cogentia_risk_assess`).
5. Préparer une procédure d'installation unique, inspectable et indépendante du MCP que l'on redémarre, à exécuter depuis le ThinkPad. Aucune commande de bootstrap ne doit être demandée tant que sa portée et sa récupération ne sont pas prouvées.

Ce lot établit **l'admission préparatoire réelle** ; il n'achève pas l'émission sécurisée en production. On ne doit pas assimiler `grants_authority=false` à une activation et il est interdit d'élargir la liste des origines acceptées par le courtier pour masquer l'absence d'émetteur vérifié.

## 9 décembre 2026 — Raccordement du mandat permanent : lecture de preuve indépendante

Le Reality Test Musée (#348) a distingué le vrai défaut de l'ancien chemin :
le broker root répond, mais `root-super-prepare` est lié à `maintenance`,
désormais expiré. `john-root` v10 est actif et contient le profil `super`
ratifié depuis v8. Il ne faut ni prolonger `maintenance`, ni faire approuver
chaque commande une seconde fois.

Le vérificateur de lignée Supabase existant contrôle la cohérence des événements
dans un journal sous la garde de l'issuer au moment du consentement. Il ne
produit pas une signature Supabase exportable. Sur Fracta2, le fichier
`john-root-v1.sqlite` appartient actuellement à `ubuntu`, comme le service de
consentement. Une copie de ce journal, ou un booléen transmis par le client,
n'est donc pas une preuve indépendante pour le broker root. L'accès normal
MCP et ses preuves ne sont pas modifiés par ce constat.

`scripts/lib/john-protected-standing-issuer.js` compose le lecteur de preuve
indépendant avec l'évaluateur canonique Inseme. Il exige une garde vérifiée,
la même déclaration (identifiant et empreinte), le même engagement de tête
du topic de mandat, la lignée vérifiée côté source protégée et l'activité
courante dans les deux vues. Un changement de version, une révocation ou une
divergence pendant la lecture interrompt la prévalidation. Le résultat ne
constitue ni un grant, ni une réservation de budget. Il ne remplace pas la
revérification au moment de l'émission et de la consommation.

`scripts/super/root-standing-authority-reader.mjs` constitue le lecteur
local prévu pour le broker existant : contexte root, code et fichiers
protégés, chemin fixe du registre déjà existant, clé du Principal épinglée.
Aucun chemin, callback ou attribut de confiance ne provient d'un appel MCP.
Ce module ne crée aucun fichier d'autorité, n'importe pas le journal agent
et n'ouvre aucune route. **Il est en source, non installé.** Sa fermeture de
sources devra être empaquetée dans le mécanisme de déploiement protégé
existant avant toute utilisation réelle. Les tests emploient des fixtures
et ne prouvent pas la présence du mandat permanent dans le journal root.

Suite minimale : achever, avec le service JHN et la vérification Supabase
existants, la conservation de la preuve authentifiée du mandat déjà ratifié
et de ses contrôles dans une garde indépendante du compte agent. Il s'agit
de la même autorité et du même identifiant de mandat, pas d'un second mandat.
La synchronisation doit provenir d'un canal authentifié indépendant, jamais
d'une importation aveugle de SQLite. Ensuite composer ce lecteur avec
`john-standing-super-admission.js`, la vérification de l'effet exact et du
budget du paquet, le claim protégé et l'unique writer du registre de grants
du broker. Tester révocation/version/rejeu avant l'effet diagnostic, puis le
Musée. Aucune réactivation automatique ni changement de mandat n'est livré
par cette tranche.

### Reality Test propriétaire — registre protégé, 9 décembre

La lecture SQLite `mode=ro` exécutée par le Principal via son SSH/sudo a
retourné zéro événement pour `john-root` dans le registre root, et un unique
événement de déclaration `maintenance` v1, expiré le 7 décembre à
08:50:19.445 UTC. Le registre normal contient bien `john-root` v10, actif
jusqu'au 6 novembre 2027. La lignée normale est vérifiée et les huit topics
de consentement Supabase sont cohérents. Il ne faut pas réactiver maintenance.

Le nouvel outil de revue, `node scripts/ops/jhn-standing-authority-report.mjs`,
produit en lecture seule les empreintes exactes de la déclaration, de la
portée et des preuves de consentement. Il ne contient pas les jetons ni les
signatures et ne peut pas être utilisé comme grant ou preuve de garde root.
Le lecteur protégé compare aussi les événements de contrôle, stockés dans
des topics distincts des déclarations ; une divergence de révocation ou
une modification pendant la lecture est refusée.

Le rapport de revue n'est pas un format d'importation. Il prépare le
raccordement de la preuve existante avec le propriétaire via le canal
indépendamment authentifié, sans réémettre le mandat. Aucun bootstrap de
garde ni émetteur opérationnel n'a été livré à ce stade.

## Décision de simplification — 9 décembre 2026 (#285)

Le Principal valide la convergence vers une autorité canonique unique :
`john-root`, avec ses consentements et contrôles au Principal, budget et
intention au paquet, reçu d'exécution au nœud et jugement au paquet. Normal
et super sont des routes d'un même acte `host.process.run`. Le broker est
un exécuteur et conservateur des reçus, non une seconde source de mandat.
Éviter une synchronisation permanente de deux registres faisant autorité.
Conserver les archives de `maintenance` sans renouveler ce mandat expiré.

La simplification ne modifie pas les droits ratifiés : preuve indépendante,
portée exacte, réservation, révocation, autorisation dérivée et observation
restent applicables. Aucune signature humaine répétée pour les actes déjà
couverts. Les privilèges Unix effectifs sont une question distincte : le
broker actuel lance les commandes comme `ubuntu`, même en mode super.

Première tranche : `john-standing-host-policy.js` devient la source commune
pour les profils, les classes d'administration et les obligations du mandat.
Le planificateur, le résolveur normal et l'admission super préexistante
réutilisent ses prédicats. Le format historique de la proposition v8 est
préservé ; le planificateur réel reconnaît toujours v10 sans amendement.
Aucun chemin d'admission nouveau n'est ouvert : les vérifications de garde,
d'identité, de jugement, de budget et d'effet exact restent dans les
adaptateurs existants. Cette tranche ne résout pas la garde canonique ni
l'émission effective du broker.

Suite : mutualiser l'admission et la comptabilité sans déplacer la localité
primaire du paquet ; définir une garde canonique commune pour les preuves
et leur révocation, avec un raccordement authentifié au broker existant ;
faire une recette sur l'identité réellement exécutée, les refus et les
reçus, puis la publication du Musée. Retirer les routes historiques
uniquement après la recette. Voir #285 (travail principal), #348 (recette
publication), #274 (Factory). Ce texte ne constitue aucun nouvel octroi.

### Tranche 2 — comptabilité commune des actes

`john-standing-step-accounting.js` mutualise la réservation d'un pas et son
règlement/libération, en réutilisant le ledger COP existant. Le résolveur
normal et les transactions locales de préparation/résultat super emploient
les mêmes primitives. L'acte tenté consomme son pas même en cas d'échec ;
un acte non dispatché libère sa réservation. Les identifiants historiques,
les preuves, les frontières transactionnelles et le budget choisi par
l'appelant restent inchangés. Une version épinglée ne déclenche jamais une
nouvelle tentative sur une version différente ; sans version épinglée, seules
les collisions de version sont reprises, avec la même clé d'idempotence.
Cette extraction ne crée ni budget ni admission et ne raccorde pas le broker.

### Tranche 3 — source canonique et localité : décision de conception

Inventaire en lecture seule du registre JHN sur Fracta2 (9 décembre) :
1 411 événements sur les topics `execution-budget`, 341 sur `continuation`,
23 sur `principal-consent`, 12 sur `mandate`, 41 sur `packet-coordination`.
Le contrôle SQLite `quick_check` répond `ok`. Trente-cinq fichiers sources
sous `scripts` référencent directement le chemin du registre. Le MCP et le
service JHN de consentement sont toujours sous l'identité ubuntu ; le
broker est root. La CI de e66a2ca3 a réussi et le MCP fonctionne sur cette
révision, tandis que le listener de consentement demeure sur 8e834184.

Conclusion : ne pas déplacer la base mixte entière vers le broker et ne
pas bâtir un synchroniseur de deux sources d'autorité. Le service existant
de consentement JHN est le candidat naturel pour la garde canonique des
mandats, preuves authentifiées et contrôles du Principal. Ce choix reste
une proposition d'implémentation, pas une modification de garde réalisée.
La garde doit être établie indépendamment par le propriétaire, conformément
au mandat ratifié. Le budget, les continuations et les reçus conservent leur
localité. Une vue lue par un exécuteur ne constitue pas un second registre
faisant autorité ; ni un budget ni une vue ne peuvent émettre un mandat.
Éviter de créer un service supplémentaire si le listener existant peut
assumer cette responsabilité après examen de ses dépendances et de sa garde.

Preuve de conception : `john-authority-locality.test.js` compose les
primitives existantes, sans nouvelle API runtime. Deux bases SQLite de
recette, signature Ed25519 générée pour le test, lecteur d'autorité en
lecture seule, préflight COP, comptabilité séparée. Le règlement ne touche
pas le registre d'autorité ; le budget seul et l'issuer non vérifié sont
refusés ; la révocation dans la source rend la prévalidation suivante
négative. Ce test n'établit ni la provenance d'un budget de production, ni
la garde indépendante du service de consentement actuel, ni l'admission
super complète. Aucun effet privilégié n'est exécuté.

La frontière de production reste précise : déterminer avec le propriétaire
la garde du service JHN et la migration contrôlée des preuves existantes,
préserver les événements et les obligations ratifiées, puis raccorder les
lecteurs et l'exécuteur à une seule source. Examiner en particulier les
transactions existantes qui lient consentement, amendement et financement,
et les chemins d'administration de ce service, avant de changer son rôle.
La recette finale devra vérifier l'identité effective de l'exécuteur,
l'admission de l'acte exact, la révocation et l'absence de double règlement.
Les droits en production, les anciens registres et le broker restent
inchangés tant que cette étape indépendante n'est pas réalisée.

### Tranche 4 — audit de garde et cohérence transactionnelle du consentement

Le service JHN réel tourne sous ubuntu avec `NoNewPrivileges=yes`, mais
son release et le fichier de configuration Inseme appartiennent à ubuntu.
Le déployeur de service existant exige explicitement cette identité Unix
(`safeUnit`), et dispose d'une délégation distincte pour les mises à jour.
Un changement d'UID seul ne rendrait donc pas l'issuer indépendant : il
faut examiner ensemble identité, garde du code, configuration, droit de
mise à jour et journal. Ne pas traiter la route de déploiement actuelle
comme une autorisation de changer la frontière d'autorité. Ne pas donner
à l'agent le pouvoir de ratifier sa propre autorité administrative.

Audit du workflow : la voie directe authentifie le Principal puis écrivait
l'intention et la déclaration en deux append distincts. Correction FBF :
les deux écritures sont atomiques dans la transaction SQLite existante,
avec revalidation de la proposition après authentification. Le format des
événements et les conditions de preuve ne changent pas. Une erreur de
persistance annule les deux écritures ; une révocation pendant l'attente
Supabase ne produit aucune intention. Les tests emploient uniquement des
mandats de recette et des sessions simulées. La voie de challenge historique
conserve pour l'instant sa consommation séparée (frontière à examiner).

Décision de garde à soumettre au propriétaire avant tout déploiement de
cette frontière : conserver le service JHN de consentement comme gardien
canonique, avec une identité et une installation administrées indépendamment
par le propriétaire ; les exécuteurs en consultent les décisions, sans
modifier le code d'issuer, la preuve de consentement ou le contrôle de
révocation. Ce choix n'impose ni deuxième mandat ni nouvel émetteur. Une
alternative est de garder l'autorité auprès d'un service externe déjà
indépendamment administré ; elle impose d'établir sa véritable garde, et
non de supposer qu'un jeton Supabase de service disponible à ubuntu suffit.
Aucune nouvelle autorité, migration, configuration ou permission de
production n'est créée par cette tranche. Les modifications d'autorité
restent sous contrôle indépendant du Principal.


### Tranche 5 — frontière transactionnelle à préserver (22 décembre)

Le mandat permanent v14 comporte toujours la politique administrative ratifiée,
avec vérification indépendante et sans signature humaine par acte conforme.
Le rapport d'autorité confirme la portée dans le registre examiné, mais ne
constitue ni une preuve de garde protégée ni une admission privilégiée.

Inventaire du 22 décembre : le service de consentement est actif, mais son
code, son compte et le journal opérationnel demeurent dans le périmètre du
mandataire. Le registre commun contient 6 443 événements de comptabilité,
343 de continuation et 18 dans les topics de mandat ; 41 fichiers sous
`scripts` référencent son chemin. Ces nombres sont une observation datée,
non une spécification de schéma ni un inventaire exhaustif des écrivains.
Le listener compose actuellement consentement, commissionnement, observation,
réponse aux Jugements et financement natif.

**Invariant de migration :** une décision authentifiée, l'amendement normatif
correspondant et le financement qu'il autorise restent atomiques. Le callback
`fundConsentedStepExtension` applique aujourd'hui cette propriété dans la
transaction de `applyAuthenticated`. Une panne après l'écriture du financement
ne doit laisser ni consentement orphelin, ni version partielle, ni augmentation
de crédit, ni perte des réservations existantes. La recette couvre désormais
explicitement ce cas, sur un registre de test.

**Proposition de séquencement, sans activation :**

1. Définir la frontière logique de garde : déclarations, contrôles, décisions
   authentifiées et octrois normatifs sous contrôle indépendant du Principal ;
   réservations, règlements et Paquets restent des écritures de gestion selon
   leurs localités. Le mandataire n'acquiert pas de droit d'auto-ratification.
2. Cartographier les lecteurs et écrivains effectifs et les transactions qui
   traversent cette frontière. Préserver en premier lieu l'unité transactionnelle
   consentement/amendement/financement dans le service existant ; ne pas déplacer
   séparément les topics sur la seule foi de leur préfixe. Si la séparation
   physique exige une coordination, spécifier et tester sa reprise avant la
   migration ; une duplication asynchrone ne fournit pas cette garantie.
3. Choisir avec le Principal la garde indépendante effective de cette unité,
   comprenant code chargé, configuration, identité, déploiement, journal et
   contrôle de révocation. Préférer la réutilisation du service de consentement
   et des interfaces sémantiques COP existantes à un nouveau registre normatif.
   Une vue agent n'est jamais une seconde source d'autorité ; une projection
   historique ne doit pas servir de preuve sans provenance indépendante.
4. Qualifier en environnement de recette la continuité des mandats et budgets,
   les amendements concurrents, les échecs transactionnels, la révocation, la
   restauration et le refus des écritures normatives non autorisées. Vérifier
   aussi la continuité des consommateurs ordinaires et du commissionnement.
5. Seulement après validation indépendante de la garde et qualification du
   raccordement existant, réaliser la recette d'administration privilégiée
   réelle et vérifier l'effet, son reçu, son règlement et la révocabilité.

Cette tranche ne déplace aucune donnée de production, n'installe aucun code
privilégié, n'accorde aucun droit et ne change ni mandat ni broker. Le choix de
la garde reste une décision d'organisation distincte de l'exercice des droits
déjà ratifiés. Le budget attentionnel interdit d'en faire une cérémonie par acte.


### Tranche 6 — décision d'organisation validée par le Principal (23 décembre 2026)

Le Principal valide explicitement la proposition de garde formulée dans
[#285](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7986439871) :
confier au service COP existant la garde indépendante de son registre
transactionnel, sous son contrôle de propriétaire, tout en préservant
l'autonomie de gestion du mandataire dans son mandat.

La décision retient l'unité transactionnelle du registre JHN, une identité
de service distincte du mandataire et de root, la garde indépendante du
code, de la configuration et des preuves normatives, et les interfaces
sémantiques COP pour les opérations de gestion. Les délégations dérivées
admissibles, la localité des Paquets et budgets locaux, l'atomicité, la
révocation et la traçabilité restent à préserver. Le broker reste exécuteur,
non émetteur de mandat. Il n'est pas demandé de nouveau mandat pour chaque
acte administratif ordinaire conforme.

**État : architecture validée ; réalisation et recette à poursuivre.**
Cette déclaration consigne une décision humaine d'organisation. Elle ne
constitue pas un justificatif cryptographique de garde, un amendement du
mandat v14, une autorisation d'effet consommable par le broker, ni une
preuve de migration effective. La mise en service doit emprunter le canal
indépendant du propriétaire prévu par l'architecture, après recette isolée
et revue de la migration, avec continuité des consommateurs et récupération.
La qualification du montage SSHFS reste distincte et non acquise.


### Tranche 7 — réouverture du choix de substrat (23 décembre 2026)

Le Principal conteste la nécessité d'un UID supplémentaire : le mandat doit
rester le lieu de décision de l'autorisation. La garde indépendante et
l'autonomie de gestion validées dans la tranche 6 restent les finalités ;
l'identité Unix distincte cesse d'être présentée comme une nécessité
démontrée. La composition de recette [0724ae47](https://github.com/JeanHuguesRobert/cogentia/commit/0724ae47862d4d7cc7f6dd3f2c1c26333af99682)
reste un résultat limité et non une obligation de migration.

Le vérificateur de lignée distingue la signature initiale et les preuves
d'amendement. Les consentements Supabase conservés dans le journal ne sont
pas, en l'état, des attestations portables vérifiables indépendamment de
leur garde. Un engagement de chaîne ne suffit pas à prouver la provenance
ou la fraîcheur. L'indépendance nécessaire porte sur la vérification des
droits actuels, de leur provenance, de la révocation et de l'admission de
l'effet exact, non sur la multiplication des comptes ou des politiques.

Comparer le modèle à UID séparé (référence), la réutilisation de la
frontière de confiance déjà existante du broker, et une source normative
externe effectivement indépendante. Pour chaque candidat : identifier le
mécanisme de preuve réellement disponible, les coûts de migration et de
gestion, les dépendances, les effets de panne et la récupération. Le
candidat minimal doit préserver les conditions du mandat ratifié,
l'intégrité de la preuve, la révocation, l'anti-rejeu et le budget ; il ne
peut pas supposer qu'un journal modifiable par le mandataire constitue
une preuve indépendante. Le broker reste exécuteur ; aucune autorité
nouvelle ne lui est conférée par cette réouverture.

Reality Test discriminant proposé, exclusivement sur fixtures : mêmes
droits et mêmes contrôles pour les candidats, comparaison des cas
ordinaires admis, preuve absente ou modifiée, version obsolète, révocation,
rejeu, échec transactionnel et commissionnement exigé. Comparer aussi
la charge d'intégration et d'exploitation. Ne pas déployer le nouvel UID
ni modifier l'admission privilégiée tant que le choix n'est pas justifié
et la voie de mise en service indépendante qualifiée. Pas de nouveau
consentement par acte ordinaire et pas d'élargissement de v14.

Le cas est aussi un exemple de REP : une pratique courante a été promue
de candidate à nécessité avant comparaison, puis a créé ses propres
sous-problèmes. Voir [FractaCognition](../research/fractacognition_principles.md)
et la clarification du 22 décembre dans AGENTS.policy-epistemics.md.


### Tranche 8 — nettoyage Super Agile (23 décembre 2026)

La composition expérimentale de garde COP n'a aucun consommateur actif :
son seul import est son propre test, et aucun usage n'a été trouvé dans
les checkouts Cogentia, Inseme et Operium. Retirer le module et son test
spécifique du code courant ; conserver le résultat de l'expérience et les
sources reproductibles dans [0724ae47](https://github.com/JeanHuguesRobert/cogentia/commit/0724ae47862d4d7cc7f6dd3f2c1c26333af99682)
et le [reçu de recette](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7987219217).
La recette de vérification indépendante des preuves et de comptabilité
locale reste active (574192ed), ainsi que les tests d'admission, de
révocation et d'exécution existants. Ne pas conserver une interface de
compatibilité pour un prototype jamais déployé. Ce retrait ne modifie
aucun contrôle actif ni aucune preuve de consentement.

### Tranche 9 — fermeture de sources du lecteur permanent (31 décembre 2026)

Le lecteur protégé existant est désormais inclus dans l'archive source
vérifiée du broker avec sa fermeture d'imports. La primitive historique
`stableSerialize` est déplacée sans modification d'octets dans le module de
digest existant, ce qui évite d'importer les magasins et l'exécution des
effets dans le vérificateur de signature. Le format historique des signatures
et l'encodage des propositions COP authentifiées restent distincts et
inchangés. La vérification de l'archive de récupération historique conserve
exactement son ancien ensemble de membres.

La recette de lignée Supabase directe compose maintenant le vrai vérificateur
hors ligne et le lecteur de preuve indépendante sur deux journaux de test :
source du consentement et vue de gestion. Elle vérifie la version amendée,
l'absence de preuve de consentement, la révocation dans la source et l'absence
de mutation par le lecteur. Le test d'archive importe le lecteur hors du
checkout et constate son refus en contexte non privilégié. Ces essais ne
créent aucune autorité, ne démontrent pas la garde de la production et
n'installent pas le lecteur. Aucun nouvel endpoint du broker ni writer de
grants n'est introduit.

La prochaine question reste celle de la preuve indépendamment détenue de la
lignée actuelle v15 et des contrôles du Principal. La revue de la base normale
est une preuve de cohérence, non une attestation indépendante de garde.
L'installation du code seul ne résout pas cette question ; ne pas recopier
le journal du mandataire dans un répertoire root pour simuler cette preuve.
Conserver les conditions ratifiées et le canal indépendant existant, et ne
pas renouveler le mandat maintenance ni demander une signature par acte.

### Tranche 10 — confiance et responsabilité des Mandataires (31 décembre 2026)

Le Principal conteste la présomption de défiance entre Mandataires et demande
la correction de cette dérive. La finalité du chantier est l'exercice effectif
du Mandat Permanent, non la construction d'une infrastructure qui rendrait
impossible toute faute d'un Agent. Le Mandataire chargé de décider applique
le mandat et répond de cette décision ; l'exécuteur répond de l'exécution
conforme à la demande admise, de ses propres obligations et de son reçu.
Un second jugement n'est pas nécessaire du seul fait qu'un autre acteur
pourrait mal exercer son mandat. Voir la doctrine existante du 18 novembre
et la [clarification du 31 décembre](../instructions/AGENTS.policy-authority.md#mandate-first-security-trust-observability-and-response-to-infractions-principal-decision-2026-11-18).

**Genèse vérifiée.** La portée administrative v8 a été ratifiée le 26 novembre
via Supabase ([reçu](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7199823593)).
La proposition comprend notamment l'issuer protégé et l'admission de l'effet
exact. Le 9 décembre, le Principal valide l'autorité canonique unique, le
broker exécuteur et la non-répétition de la ratification. Le 23 décembre, il
valide une organisation de garde puis conteste l'UID distinct
([décision](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7986912423),
[réouverture](https://github.com/JeanHuguesRobert/cogentia/issues/285#issuecomment-7987973578)).
Il serait inexact d'attribuer toutes les conditions existantes à des choix
spontanés et non ratifiés de l'Agent ; leur nécessité technique demeure
révisable. L'erreur de la tranche 9 est d'avoir réinstallé la garde séparée
comme objectif par défaut alors que son utilité devait être démontrée.

**Reprise.** Partir de l'admission COP déjà utilisée pour les actes ordinaires
et de la séparation décision/exécution déjà voulue. Examiner ce que chaque
composant vérifie réellement, et si la vérification répond à une obligation
propre ou duplique un jugement déjà réalisé. Rechercher la plus petite
composition compatible avec les contrôles effectivement applicables ;
préserver l'authentification, les limites du mandat, le budget, le lien entre
acte admis et effet exécuté, la révocation, l'attribution et la récupération.
Ne pas assimiler la confiance à une assertion anonyme, à une élévation de
privilèges, ni à la suppression d'une condition ratifiée. Si une condition
du mandat doit évoluer, distinguer la proposition de la décision normative
et utiliser la procédure existante. Pas de second registre normatif, pas de
signature humaine par acte ordinaire, pas de nouvelle frontière technique
sans nécessité établie. La recette de tranche 9 reste un acquis logiciel,
non une obligation d'installation. Le prochain résultat à qualifier est un
acte administratif utile qui aboutit sous l'autorité effective avec reçu,
non une nouvelle démonstration abstraite de sûreté. Aucun changement de
mandat actif, de privilèges ou d'admission n'est effectué par cette note.

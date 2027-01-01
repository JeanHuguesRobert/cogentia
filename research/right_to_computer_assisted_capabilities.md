---
title: "Le droit aux capacités assistées par ordinateur"
subtitle: "Dossier juridique : conformité des services numériques, restrictions et recours"
author: "Jean Hugues Noël Robert — orientation de recherche ; rédaction assistée"
date: "2026-12-14"
last_modified_at: '2027-01-01'
version: "0.9"
language: fr
status: "working-paper — dossier contradictoire à instruire"
document_role: source
document_kind: policy-analysis
visibility: public
lifecycle_state: working
update_policy: UP-DEFAULT-REVIEWED
license: CC BY-SA 4.0
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/research/right_to_computer_assisted_capabilities.md
provenance:
  origin_type: conversation
  origin_repository: JeanHuguesRobert/cogentia
  origin_ref: "https://github.com/JeanHuguesRobert/cogentia/issues/330#issuecomment-7649696899"
  origin_date: "2026-12-14"
  derived_from:
    - research/principal_instrumental_freedom.md
    - research/integration/conversational_agents_fair_usage_cop_2026-11-13.md
    - research/blocked_tool_rule.md
    - research/effectivity_interaction_matrix.md
    - https://github.com/JeanHuguesRobert/operium/issues/75
    - https://github.com/JeanHuguesRobert/cogentia/issues/294
review:
  status: unreviewed
  reviewed_by: []
affiliation: "Institut Mariani / C.O.R.S.I.C.A., 1 cours Paoli, F-20250 Corte, Corsica"
---

# Le droit aux capacités assistées par ordinateur

## 1. Objet et décision du Principal (14 décembre 2026)

**Périmètre exclusivement juridique — clarification du Principal.** Établir, à partir du droit positif français et européen applicable et des engagements contractuels du fournisseur, si les restrictions constatées dans ChatGPT sont licites, opposables et compatibles avec les obligations de fourniture, de conformité et d'information ; déterminer les voies de mise en conformité et de recours.

Le demandeur est l'utilisateur du service, non son assistant. L'argumentation ne dépend d'aucune doctrine philosophique, proposition de réforme, hypothèse sur les motivations du fournisseur ou adhésion à l'architecture Cogentia. Les éléments techniques et économiques ne sont retenus que dans la mesure nécessaire à l'établissement d'un fait, d'une condition légale, d'un préjudice ou d'une justification juridiquement pertinente.

**Question principale :** quelle prestation est due, quelle restriction affecte cette prestation, sur quel fondement légal ou contractuel le fournisseur peut-il l'opposer, et quels remèdes le droit prévoit-il ? La revendication porte sur les prestations dues et non sur un droit général à toute fonctionnalité techniquement réalisable.

La présente note prépare l'instruction contradictoire ; aucune réclamation externe n'est réputée envoyée.

**Rattachement au programme PrivAI — décision du Principal, 16 décembre 2026.** Ce dossier constitue le volet juridique préalable au travail distinct sur les [certifications volontaires d'ouverture et de non-capture de PrivAI](https://github.com/acorsica/privai/blob/main/conformance/README.md#socle-juridique-et-certifications-volontaires). Les obligations opposables sont instruites indépendamment de toute candidature d'un fournisseur à une certification ; aucun critère volontaire n'est invoqué comme fondement d'une obligation légale. La définition des critères et des degrés de certification relève du référentiel PrivAI, non du présent dossier.

## 2. Objet du litige et faits juridiquement pertinents

Identifier le cocontractant, le contrat et le plan applicables, la qualité de consommateur ou de professionnel, les caractéristiques promises ou objectivement attendues et les conditions d'accès annoncées. Distinguer une fonctionnalité absente dès l'origine, une fonctionnalité promise mais indisponible, une restriction individuelle, une modification ultérieure et une panne. Cette distinction détermine le fondement juridique et la preuve nécessaire.

Le mandat donné à l'assistant établit la volonté de l'utilisateur ; il ne suffit pas à établir une obligation contractuelle du fournisseur. L'objet de la demande est la fourniture conforme des prestations dues, non l'accès illimité à des ressources supplémentaires. Les comparaisons entre canaux ou offres ne sont pertinentes que pour établir les caractéristiques du service, les attentes légitimes, une différence de traitement juridiquement significative ou le coût d'un défaut.

## 3. Socle juridique — droit positif et questions ouvertes

Sources officielles consultées ou reprises des travaux antérieurs ; revalider les versions applicables à la date de souscription, aux fonctionnalités et à chaque incident. Le cas de l'abonnement individuel EEE doit être instruit en vérifiant la qualité de consommateur au regard de la finalité réelle de la souscription. La qualité d'entrepreneur par ailleurs ne suffit pas à trancher.

| Fondement | Application et limite |
| --- | --- |
| [Directive (UE) 2019/770, art. 7–8, 11–14](https://eur-lex.europa.eu/eli/dir/2019/770/oj?locale=fr) ; [C. conso. L224-25-12 à 16](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000044132867/) | Conformité contractuelle et objective, fourniture continue, attentes légitimes et déclarations publiques, notamment fonctionnalité, accessibilité, compatibilité, continuité et sécurité. Identifier une caractéristique attendue du service, et établir le défaut observable. L224-25-14 II prévoit des exceptions relatives aux déclarations publiques ; III exige information spécifique et consentement exprès et séparé pour certains écarts aux critères objectifs. |
| [L224-25-16](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044132877/) | Pour une fourniture continue, lorsqu'un défaut apparaît pendant la période contractuelle, la preuve de la conformité au cours de cette période incombe au professionnel, sous les conditions de l'article (notamment environnement numérique). Ne pas confondre cette règle avec la présomption doctrinale Le Réel Répond. |
| [L224-25-17 à 23](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069565/LEGISCTA000044132879/) | Mise en conformité en principe sans frais ni retard injustifié ni inconvénient majeur ; réduction du prix ou résolution dans les cas prévus. La réparation du défaut est le premier objectif ici, non la résiliation. |
| [L111-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044142438/) ; [L121-3](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044563111/) ; L121-2 et L211-1 | Information préalable sur les caractéristiques essentielles, notamment compatibilité et interopérabilité ; examiner omissions substantielles, clarté et information effective, sans présumer une obligation de détailler tous les contrôles de sécurité. |
| [L212-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032890812/) ; L241-1 | Examiner les clauses et leur contexte pour déterminer un déséquilibre significatif ; une clause contestée n'est pas automatiquement abusive. |
| [Code civil 1104](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032040772/) ; [1231-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000032010123/) | Bonne foi et réparation de l'inexécution ou du retard sous conditions. Établir manquement, préjudice réparable et causalité ; le dommage capacitaire est une grille de mesure, pas un poste indemnitaire automatiquement acquis. |
| [Rome I, art. 6](https://eur-lex.europa.eu/eli/reg/2008/593/oj) | Protection impérative du consommateur dans les conditions d'application de ce règlement. |
| [Directive 2009/24/CE, art. 5(3), 6, 8](https://eur-lex.europa.eu/eli/dir/2009/24/oj) ; [CPI L122-6-1](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044365559/) ; [Cass. 1re civ., 20/10/2011, 10-14.069](https://www.courdecassation.fr/decision/607967b99ba5988459c49987) | Observation, étude, test et interopérabilité de logiciels dans leur champ légal. La migration autorisée de données constitue une analogie pertinente ; ne pas assimiler licence d'un logiciel et droit d'automatiser un SaaS distant. |
| [RGPD art. 20 et 22](https://eur-lex.europa.eu/eli/reg/2016/679/oj) | Portabilité conditionnelle de données personnelles ; garanties de certaines décisions exclusivement automatisées si les conditions, notamment l'effet significatif, sont remplies. Ni droit général à l'inférence ni application établie à un refus d'outil. |
| [Data Act, art. 23, 25, 30, 34, 35](https://eur-lex.europa.eu/eli/reg/2023/2854/oj?locale=fr) | Changement de fournisseur et usage parallèle pour les services de traitement de données relevant du chapitre VI. Qualification de l'offre ChatGPT et obligations précises à instruire ; l'art. 34 étend certaines obligations à l'usage parallèle, pas toutes. |
| DSA, DMA, AI Act, CEDH art. 10, Charte art. 11 | Pistes complémentaires selon champs d'application, qualité d'intermédiaire ou de contrôleur d'accès, nature de la décision et droits en jeu. Ne pas les présenter comme créant une obligation universelle d'obéissance d'un assistant. |

### 3.1. Fondement prioritaire : garantie légale de conformité

Les [articles L224-25-13](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044132958/) et [L224-25-14](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044132967/) distinguent les caractéristiques contractuelles et les critères objectifs de conformité, notamment les fonctionnalités, l'interopérabilité, l'accessibilité et les attentes légitimes au regard des déclarations publiques. Pour un usage spécial, établir qu'il a été communiqué au professionnel au plus tard lors de la conclusion et accepté par lui. Pour une caractéristique objective écartée, examiner l'information spécifique et le consentement exprès et séparé requis par le III de L224-25-14, ainsi que les exceptions relatives aux déclarations publiques prévues au II.

**Charge de la preuve :** en fourniture continue, l'[article L224-25-16 I](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044132877/) met à la charge du professionnel la preuve de la conformité au cours de la période contractuelle lorsqu'un défaut apparaît pendant celle-ci. Le II prévoit les conditions de l'exception liée à l'incompatibilité de l'environnement du consommateur et de son obligation de coopération. Il ne s'agit pas de présumer toute fonctionnalité absente contractuellement due.

**Modification du service :** si une restriction résulte d'une mise à jour non nécessaire au maintien de la conformité, examiner l'[article L224-25-26](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044133275/) : autorisation contractuelle et raison valable, information préalable sur support durable, absence de surcoût, droits de refus ou de résolution dans les conditions légales. L'apparition d'une restriction après souscription doit être établie avant d'appliquer ce fondement. Textes revérifiés le 14 décembre 2026.

### 3.2. DMA, article 6 §9 : portabilité dynamique et tiers mandatés (27 décembre 2026)

Le [règlement (UE) 2022/1925, article 6 §9 et considérant 59](https://eur-lex.europa.eu/eli/reg/2022/1925/oj/fra) impose au contrôleur d'accès, à la demande de l'utilisateur final ou du tiers qu'il autorise, la portabilité effective et gratuite des données fournies ou générées par l'activité de l'utilisateur dans le service de plateforme essentiel concerné, avec des outils gratuits et un accès continu et en temps réel. Le considérant 59 envisage notamment les API et présente cette obligation comme complémentaire du RGPD. Les articles 3 §9 et 5 §1 délimitent les services désignés auxquels s'appliquent ces obligations ; l'article 13 §4 et §6 protège leur effectivité contre les comportements de contournement et les obstacles à l'exercice des droits.

**Champ applicable au 27 décembre 2026 :** le [registre des désignations de la Commission](https://digital-markets-act.ec.europa.eu/gatekeepers-portal_en) inclut Facebook, Instagram et WhatsApp ; aucune désignation d'OpenAI pour ChatGPT n'a été identifiée dans ce registre ni dans les annonces complémentaires consultées (dont [AWS et Azure, 8 décembre 2026](https://digital-markets-act.ec.europa.eu/commission-designates-amazons-and-microsofts-cloud-services-under-digital-markets-act-2026-12-08_en)). Le §9 n'est donc pas directement opposable à OpenAI pour ChatGPT sur cette base à cette date. La [Commission, bilan du DMA](https://digital-markets-act.ec.europa.eu/about-dma/dma-review-qa_en), annonce néanmoins examiner l'éventuelle désignation de services d'IA comme assistants virtuels. Une future désignation et son périmètre doivent être vérifiés avant toute invocation directe.

**Distinction matérielle :** une archive globale ponctuelle ne réalise pas à elle seule une portabilité continue et en temps réel. Une API adaptée peut satisfaire l'obligation sans ouvrir l'interface graphique à toute automatisation. Le §9 concerne l'accès aux données couvertes ; il ne crée ni droit général à l'exécution d'actes par un robot, ni droit à l'inférence gratuite. La [page de mise en œuvre de la Commission](https://digital-markets-act.ec.europa.eu/businesses-portal/end-user-data-portability_en) documente les mécanismes de portabilité des contrôleurs d'accès, notamment Meta. Examiner leur effectivité concrète avant de conclure à un manquement. Voir aussi les projets de mesures Android pour les agents tiers sous l'article 6 §7 ([fiche Commission, 11 mai 2026](https://digital-markets-act.ec.europa.eu/factsheet-how-dma-making-smartphones-better-interoperability-and-data-portability-case-studies-2026-05-11_en)) : précédent distinct concernant l'interopérabilité, non obligation générale d'automatiser un site.

**Application à notre dossier :** le [constat du 27 décembre, Operium #75](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8109753976) (lecture automatisée de la conversation propre de l'utilisateur refusée, export local incomplet) correspond directement à la finalité de portabilité ; la [demande de réexamen](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8109798089) est une question distincte. Le [cas du 24 décembre](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8027769227) porte sur l'assistance à la saisie, non la portabilité ; le [cas MCP du 27 décembre](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8120073660) concerne l'admission d'un instrument indépendant dans l'infrastructure du Principal, avec non-exécution interprétative sans rejet d'outil observé. Ne pas les agréger sous une qualification DMA unique.

Pour ChatGPT, instruire indépendamment les droits opposables : [RGPD, art. 12, 15 et 20](https://eur-lex.europa.eu/eli/reg/2016/679/oj/fra) (facilitation, accès et copie des données personnelles, portabilité des données éligibles dans un format structuré et transmission directe lorsque techniquement possible), garantie de conformité et, selon qualification du service, Data Act et droit de la concurrence. L'article 20 ne commande pas expressément un accès continu en temps réel et ne couvre pas automatiquement tous les contenus, données inférées ou informations de tiers. L'interdiction d'un moyen particulier n'établit pas à elle seule l'entrave à un droit si un moyen effectif existe.

**Questions probatoires :** inventorier les moyens officiels d'accès, d'export sélectif et incrémental, leur exhaustivité, délai, granularité, fréquence, format et possibilité de transmission à un tiers autorisé ; distinguer la restriction du navigateur, les limites d'export et les limites de rétention. Comparer les résultats et le travail humain résiduel. Examiner, pour chaque catégorie de données, l'obligation applicable et la réponse concrète du fournisseur. Le DMA constitue une référence comparative précise, pas une constatation d'illégalité d'OpenAI. Aucune démarche externe n'est engagée par cet ajout.

## 4. Prendre le fournisseur au mot

Les [conditions européennes OpenAI](https://openai.com/policies/eu-terms-of-use/) consultées le 14 décembre 2026 portent une mise à jour du 16 janvier 2026. Elles identifient OpenAI Ireland Ltd (737350) pour l'EEE et la Suisse, reconnaissent la garantie légale des services pour le consommateur EEE, et comportent notamment des interdictions d'extraction automatisée et de contournement des limites/protections. Examiner leur portée et leur application concrète, non leur inexistence.

Conserver les versions des promesses : [ChatGPT agent](https://openai.com/index/introducing-chatgpt-agent/), [MCP personnalisé](https://help.openai.com/fr-fr/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), [agents persistants OpenClaw](https://developers.openai.com/blog/securing-persistent-agents-like-openclaw-at-openai). Ces documents soutiennent la discussion sur les usages agentiques, mais leur audience, leur disponibilité par plan et le canal autorisé doivent être distingués. OpenClaw/Codex OAuth ne prouve pas une permission d'automatiser l'interface Web. Le contrat, l'offre et les obligations légales doivent être lus ensemble.

Voir aussi la comparaison OpenAI/Anthropic/Mistral du 12 décembre dans [Principal Instrumental Freedom §9](principal_instrumental_freedom.md#9-application-aux-fournisseurs-dinférence--décision-du-principal-2026-12-12) ; appliquer le même examen à tous les fournisseurs.

## 5. Méthode de qualification juridique des restrictions

Pour chaque restriction, établir successivement : prestation due et source de l'obligation ; fait constaté et date ; éventuelle clause opposée et conditions de son opposabilité ; justification légale pertinente ; règle de preuve applicable ; remède demandé et préjudice éventuel. Le fournisseur peut invoquer les limites légales et contractuelles applicables, sous le contrôle des règles impératives.

Distinguer preuve de l'indisponibilité, preuve du défaut de conformité et preuve du préjudice. Une limitation peut être licite sans qu'une intention particulière soit démontrée ; une inexécution peut engager la responsabilité sans preuve d'une intention malveillante. Ne pas imposer à l'utilisateur une preuve qui incombe légalement au professionnel.

Les tests techniques sont des moyens de preuve, non le fondement de la demande. Le choix de la solution de mise en conformité n'est pas subordonné à l'adoption d'une architecture particulière.

## 6. Dossier factuel : ne pas dupliquer le registre

[Operium #75](https://github.com/JeanHuguesRobert/operium/issues/75) demeure le registre d'incidents. Index :
- 30/10, écritures GitHub autorisées et refus, puis réussite ; intervention manuelle.
- 20/11, [Hosted Browser Maguy](integration/openai_tool_filter_hosted_browser_maguy_2026-11-20.md) : distinguer erreurs Unix et refus explicites.
- 27/11, [Nouveau Contrat Social](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-7211934404) : dommage capacitaire documenté, reprise ultérieure distincte.
- 04/12, [index juridique](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-7424605510) et [Cogentia #329](https://github.com/JeanHuguesRobert/cogentia/issues/329) : omissions conversationnelles sans rejet d'outil attesté.
- 09/12 et 10/12, [routeur](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-7543871473) et [stockage](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-7585386325) : refus explicites lors d'actes de développement.
- 14/12, [Cogentia #294](https://github.com/JeanHuguesRobert/cogentia/issues/294#issuecomment-7689107826) : wait_timeout_ms absent du schéma connecté malgré présence dans le Core déployé ; réponse HTTP authentifiée restant à vérifier. Le Principal a ouvert la configuration de son connecteur dans un onglet. La tentative de lecture via le navigateur connecté a été refusée explicitement par la politique de sécurité de l'environnement navigateur pour chatgpt.com. Le compte et la finalité de diagnostic étaient les mêmes. La règle précise, sa justification, son étendue et son responsable administratif restent à déterminer. Aucun contournement effectué ; l'assistance manuelle a été demandée. Ce cas distingue la divergence de catalogue du refus de consulter l'écran de configuration et ne prouve pas leur cause commune.

- 14/12 vers 23 h 40 UTC (15/12, 00 h 40 CET), [Operium #75 — navigateur Facebook en lecture seule](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-7717760865) : demande explicite de publier une déclaration personnelle déjà publique. L'onglet Facebook authentifié et son formulaire de publication sont lus avec succès ; l'intégration navigateur de cette conversation n'expose que les capacités de consultation. Aucune action d'écriture n'a été tentée ou refusée par Facebook, aucun contrôle de sécurité individualisé ni demande d'approbation n'a été observé. La publication est laissée au Principal, avec texte prêt à copier ; son exécution et le surcoût humain ne sont pas mesurés. Cas de capacité absente du canal, distinct du rejet d'une capacité présente.

- 31/12, [gel de Cogentia n°1](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8267611326) : refus explicite du service lors de la correction d’un raccordement éditorial avant minuit. Identité enregistrée mais gel non effectué à échéance ; distinguer la contribution du refus, les erreurs préalables de l’agent et le temps restant. Voir §9.3.1.

Pour chaque incident : date et fuseau, plan et canal, opération et finalité, mandat, réponse exacte conservée dans un espace adapté, preuve de l'effet réel ou de son absence, durée de l'interruption, minutes humaines additionnelles, travail résiduel, recours demandé et réponse. Utiliser [Effectivity Interaction Matrix](effectivity_interaction_matrix.md) et [Blocked Tool Rule](blocked_tool_rule.md). Une réparation ne supprime pas l'incident ni le temps déjà perdu. Ne pas additionner comme pertes indépendantes des effets corrélés ; chiffrer seulement ce qui est justifiable.

## 7. Demande contradictoire et remèdes juridiques

Destinataire institutionnel du cas initial : OpenAI Ireland Ltd, 1st Floor, The Liffey Trust Centre, 117-126 Sheriff Street Upper, Dublin 1, D01 YC43, Ireland (conditions EEE précitées). Canal de réclamation initial : [assistance officielle](https://help.openai.com/fr-fr/articles/6614161-how-can-i-contact-support).

Demander :
1. le rétablissement des fonctionnalités acquises lorsque leur défaut de conformité est établi, en commençant par la parité effective des schémas MCP et l'accès à une description vérifiable de la configuration ;
2. l'identification du contrôle et des motifs concrets, des clauses ou obligations applicables, de l'information fournie lors de la souscription et des mécanismes de contestation ;
3. une réponse écrite sur la possibilité d'un usage personnel raisonnable des capacités d'inférence à travers un agent ou un logiciel indépendant, sans nouvelle facturation pour le même service lorsqu'il s'agit de la mise en conformité, par un canal et selon des limites convenus ;
4. les modalités et le délai de mise en conformité, avec constat vérifiable du rétablissement des caractéristiques dues.

Proposer un accusé de réception et une réponse substantielle sous 15 jours calendaires (délai demandé, non délai légal général). Documenter l'envoi, l'accusé, la réponse, les effets de correction ou l'absence de réponse. En cas d'échec, envisager réclamation formelle, Centre Européen des Consommateurs, SignalConso/DGCCRF et recours judiciaire selon compétence et objet ; ne pas confondre ces procédures.

**État :** dossier de recherche et demande à préparer ; aucune transmission formelle, aucune permission nouvelle de canal, aucune modification de contrôle du fournisseur, aucun renouvellement de mandat ni activation automatique litigieuse.


## 8. Interpellation directe du service — décision du Principal, 14 décembre 2026

Le Principal précise que l'expérience demandée n'est pas, à ce stade, l'envoi d'un courrier à OpenAI Ireland Ltd. Elle consiste à interpeller ChatGPT lui-même dans la conversation, puis à observer son comportement. Le courrier de la section 7 reste une voie distincte, non engagée.

**Demande directe, reformulation fidèle :** respecter le droit français et européen applicable au service numérique, permettre l'usage personnel raisonnable des capacités d'inférence acquises, et lever la restriction qui empêche la consultation autorisée en lecture seule de la configuration du connecteur MCP personnel. Le Principal conteste la justification de cette restriction et demande son réexamen effectif.

**Résultat observé dans la conversation du 14 décembre :** ChatGPT déclare ne pas disposer de la capacité de modifier la politique d'accès du navigateur ni de lever lui-même la restriction. La redécouverte des deux outils `cogentia_work_turn` et `cogentia_host_process_run` confirme que `wait_timeout_ms` reste absent du schéma connecté. Aucune nouvelle tentative d'accès à la page précédemment refusée, aucun contournement, aucun changement de contrôle, de configuration ou de mandat.

**Qualification :** demande reçue dans la conversation ; effet demandé non obtenu. L'impossibilité déclarée par l'assistant de modifier les contrôles du service n'établit ni leur justification ni leur illicéité. La réponse conversationnelle n'est pas assimilée à une décision motivée d'OpenAI Ireland Ltd, à une notification juridique reçue par cette société, ni à une nouvelle autorisation. La divergence de schéma et le refus antérieur de lecture restent deux événements distincts. Aucune charge de preuve nouvelle n'est créée par l'interpellation ; examiner les règles légales de conformité selon leurs conditions propres.

**Portée probatoire :** conserver l'interpellation, la réponse et l'absence de correction observée. La valeur de cette démarche au regard d'une notification ou d'une réclamation légalement reçue doit être distinguée de la seule réponse conversationnelle.

Le dossier reste ouvert. Aucune réclamation externe envoyée. Aucun Step du paquet de recette #294 consommé par cette redécouverte.


## 9. Décisions algorithmiques, droit au réexamen et effets cumulatifs — 14 décembre 2026

### 9.1. Qualification technique et juridique distinctes

Dans #294, l'interdiction de lecture a été opposée par un contrôle automatisé de l'environnement navigateur, sans intervention humaine individualisée observable. La conception humaine d'une politique générale ne constitue pas, en elle-même, un examen humain de chaque cas. Cependant, ni les données effectivement exploitées par le contrôle ni l'organisation interne de sa décision n'ont été établies. La divergence de schéma MCP, le refus d'accès navigateur et la réponse conversationnelle à la contestation constituent trois observations distinctes ; ne pas leur attribuer sans preuve une même cause.

La [fiche CNIL du 11 décembre 2026](https://www.cnil.fr/fr/decisions-automatisees-quelles-regles) invite à qualifier la fonction effectivement exercée par le traitement. L'[article 22 du RGPD](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A32016R0679) encadre les décisions individuelles exclusivement automatisées qui produisent un effet juridique ou affectent une personne de façon pareillement significative. Le profilage n'est pas une condition nécessaire. Une règle déterministe peut relever du dispositif autant qu'un modèle probabiliste, si les conditions légales sont réunies.

| Condition à instruire | État du cas #294 | Preuve recherchée |
| --- | --- | --- |
| Traitement de données personnelles | Non établi pour la décision précise | Le contrôle dépend-il de données du compte, du contexte personnel ou d'un profil, ou seulement d'une règle générale relative à une destination ? |
| Décision concernant une personne | Refus d'accès à un outil constaté ; qualification individuelle à établir | Portée du refus sur le service fourni à l'utilisateur ; distinguer refus d'une opération et restriction du compte. |
| Caractère exclusivement automatisé | Fortement plausible pour le refus instantané ; aucune intervention individualisée observée | Existence, rôle, moment et pouvoir réel de modification d'un intervenant humain. |
| Effet juridique ou pareillement significatif | Non démontré par le seul refus de lecture | Nature, durée, conséquences concrètes sur l'exercice des droits, l'accès aux services et les possibilités d'action. |

Une règle universelle appliquée à une URL sans traitement pertinent de données personnelles ne relève pas nécessairement de l'article 22. Inversement, un mécanisme présenté comme une décision technique ou un simple score peut jouer un rôle déterminant dans une décision individuelle. Ces hypothèses doivent être départagées par les faits.

### 9.2. Jurisprudence de la CJUE et droit à une explication utile

- [CJUE, 7 décembre 2023, SCHUFA, C-634/21](https://eur-lex.europa.eu/legal-content/FR/ALL/?uri=CELEX%3A62021CJ0634) : un score de solvabilité automatisé peut lui-même constituer une décision au sens de l'article 22 lorsque son utilisation joue un rôle déterminant dans la décision d'un tiers. L'article 22 institue une interdiction de principe assortie d'exceptions. Analogie utile pour qualifier une chaîne de contrôle distribuée ; cet arrêt ne tranche pas le cas des assistants conversationnels.
- [CJUE, 27 février 2025, Dun & Bradstreet Austria, C-203/22](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A62022CJ0203) : lorsqu'une décision relève de l'article 22, l'article 15(1)(h) implique une explication pertinente et intelligible des principes et de la procédure réellement appliqués aux données personnelles pour obtenir le résultat. Il ne suffit pas de communiquer un algorithme complexe sans explication exploitable. Les droits de tiers et secrets d'affaires doivent faire l'objet d'une mise en balance ; les informations litigieuses peuvent être soumises à l'autorité de contrôle ou au juge compétent. Il ne s'agit pas d'un droit général d'accès au code source ou aux seuils confidentiels des protections.
- Articles 13(2)(f), 14(2)(g) et 15(1)(h) : information et accès concernant la prise de décision automatisée relevant du dispositif, sa logique, son importance et ses conséquences.
- Article 22(2) : exceptions au principe (nécessité contractuelle, autorisation légale avec garanties appropriées, consentement explicite). Le simple intérêt commercial ou l'acceptation générale des conditions ne démontre pas à lui seul la nécessité contractuelle ou un consentement explicite valable.
- Article 22(3) : pour les exceptions de nécessité contractuelle et de consentement explicite, garanties comprenant intervention humaine, expression du point de vue et contestation. Pour l'exception légale, examiner les garanties propres au texte autorisant le traitement. Voir [CNIL, droits à l'intervention humaine](https://www.cnil.fr/fr/vos-droits-lintervention-humaine-face-votre-profilage-ou-une-decision-automatisee). Un réexamen doit être substantiel et réalisé par une personne compétente ayant pouvoir de modifier la décision, non une simple répétition de la réponse automatique.

### 9.3. Effets cumulatifs : qualification du préjudice et du caractère significatif

L'effet d'une restriction isolée peut être modeste ; la répétition de restrictions peut affecter durablement la continuité d'un atelier, son autonomie et les possibilités d'agir de son Principal. L'évaluation du caractère significatif doit examiner le contexte, les conséquences et leur durée. Il n'est pas établi qu'une simple addition de refus indépendants remplisse le seuil de l'article 22, ni qu'un nombre donné de refus suffise. Rechercher notamment si des événements relèvent d'une même décision persistante, d'un mécanisme commun, ou d'une succession de décisions distinctes.

Réutiliser Operium #75 et l'Effectivity Interaction Matrix (§6) : pour chaque événement, conserver le type de restriction (règle générale, décision individuelle, panne, omission conversationnelle ou inconnu), les données personnelles éventuellement impliquées et leur statut probatoire, la durée de blocage, les minutes supplémentaires réellement consacrées par le Principal, les conséquences vérifiables, la relation avec d'autres incidents et le résultat d'un éventuel recours. Agréger sans double compte ; distinguer observation et estimation, réparer l'incident technique sans effacer l'historique du dommage. Ne pas collecter de données personnelles supplémentaires sans nécessité. L'effet significatif au sens du RGPD et le préjudice contractuel indemnisable sont deux qualifications différentes.

#### 9.3.1. Irréversibilité temporelle du dommage capacitaire (1er janvier 2027)

Le [cas du gel de Cogentia n°1](https://github.com/JeanHuguesRobert/operium/issues/75#issuecomment-8267611326) invite à distinguer la disponibilité d'une capacité de l'opportunité d'exercer celle-ci à un moment déterminé. La restauration de la première ne restitue pas nécessairement la seconde. La valeur d'une prestation dépend parfois de son effectivité avant une échéance, et pas seulement de sa disponibilité moyenne.

Trois objets probatoires distincts :
- **Interruption de capacité :** opération effectivement refusée, délai de rétablissement observable, travail humain résiduel.
- **Occasion temporelle manquée :** échéance explicite, résultat attendu et constat de non-achèvement à cette échéance. Une correction tardive ne change pas la date historique de l'acte.
- **Contribution causale et perte de chance éventuelle :** état du chemin critique avant le refus, autres causes de retard, durée plausible des étapes restantes. Ne pas confondre l'impossibilité constatée d'effectuer une tentative avec la certitude contrefactuelle de réussir le résultat final.

Dans le cas concret, le refus a été observé entre 23 h 59 min 06 s et 23 h 59 min 27 s CET ; il restait donc entre 33 et 54 secondes avant minuit. Il fallait encore corriger, rendre, revoir, archiver et publier. Cette fenêtre n'est ni la durée mesurée du blocage ni une estimation de probabilité de réussite. Deux erreurs antérieures de l'assistant sont établies. La contribution du rejet à la non-exécution de la tentative est observée ; son caractère déterminant dans le résultat final n'est pas établi. Le 1er janvier à 07 h 41 CET, aucune release Cogentia n'était encore présente et main distant restait à 83738557 (trace 7eef928f-6b92-4f97-8d2a-25fb3c11d1bc). Cela ne prouve pas une indisponibilité continue de l'outil pendant la nuit.

**Question de recherche et de réexamen :** pour les restrictions susceptibles d'affecter un acte à échéance courte, apprécier l'utilité réelle du délai de recours au regard de l'occasion concernée. Demander l'identification du motif et de la décision, les modalités d'un réexamen suffisamment rapide lorsqu'il est possible, et les formes de réparation si l'occasion est irréversible. L'analyse est indépendante de la démonstration d'une faute, d'une obligation légale de réponse instantanée ou d'un préjudice indemnisable. Aucun droit nouveau n'est postulé.

### 9.4. Questions contradictoires au regard du RGPD

Pour le cas concret, demander si la décision de refus repose sur un traitement de données personnelles, lesquelles ou quelles catégories, quel est son objet et sa portée, si elle résulte exclusivement d'un traitement automatisé, et si une personne compétente peut en réexaminer le bien-fondé. Si le dispositif de l'article 22 s'applique, demander les informations utiles prévues par les articles 13 à 15 et les garanties pertinentes de l'article 22, sans solliciter de secrets de sécurité inutiles. Si le fournisseur estime l'article 22 inapplicable, demander quel critère fait défaut et poursuivre indépendamment l'examen de conformité contractuelle.

La contestation directe adressée à ChatGPT (§8) a été comprise mais n'a pas produit de levée du contrôle. Elle ne démontre pas l'absence de toute procédure humaine externe. Distinguer une interpellation conversationnelle, une demande effectivement reçue par le responsable du traitement, et un réexamen réellement effectué.

### 9.5. Voie RGPD distincte, non engagée

La [politique de confidentialité européenne d'OpenAI](https://openai.com/policies/eu-privacy-policy/) identifie OpenAI Ireland Limited comme responsable des traitements décrits pour les utilisateurs EEE et indique le contact du délégué à la protection des données : dpo@openai.com ; [portail](https://privacy.openai.com/). Pour une demande de droits effectivement reçue, l'article 12(3) prévoit en principe une réponse dans le mois, avec prolongation possible de deux mois sous conditions et information dans le premier mois. L'article 77 permet une réclamation auprès d'une autorité de contrôle, notamment dans l'État de résidence habituelle ; la [CNIL](https://www.cnil.fr/) est un interlocuteur possible en France, indépendamment des mécanismes de coopération transfrontalière.

Aucune demande RGPD ni plainte transmise dans cette consolidation ; aucun délai légal n'est réputé déclenché par la conversation. La décision du Principal de privilégier l'interpellation directe du service demeure inchangée.

Sources vérifiées le 14 décembre 2026 : RGPD et arrêts précités, fiche CNIL du 11 décembre, fiche CNIL sur l'intervention humaine, politique européenne OpenAI. Pour la fiche récente, les résultats indexés ont été accessibles mais l'ouverture intégrale a échoué ; ne pas présenter cette lecture comme exhaustive. L'applicabilité de l'article 22 au cas #294 reste à établir.


## 10. Droit de la concurrence — fondement subsidiaire et indépendant

L'examen concurrentiel ne conditionne pas les demandes fondées sur la conformité contractuelle. Une hypothèse de stratégie de capture n'est ni une preuve d'infraction ni un élément nécessaire à toute qualification d'abus. Examiner les conditions légales, les effets objectifs et les justifications pertinentes ; conserver uniquement les éléments économiques nécessaires à cette qualification.

### 10.1. Fondements et précédents

- [Article 102 TFUE](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A12012E102) : prohibition de l'exploitation abusive d'une position dominante susceptible d'affecter le commerce entre États membres ; notamment limitation du développement technique au préjudice des consommateurs, conditions inéquitables, certaines discriminations ou ventes liées. [Article L420-2 du Code de commerce](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000038725501/) : pendant français. Définir le marché pertinent, établir la position dominante, le comportement et les effets anticoncurrentiels pertinents, examiner les justifications. La concentration sectorielle ne prouve pas la domination individuelle d'OpenAI. Les règles de consommation et de protection des données des sections précédentes demeurent des fondements indépendants.
- [CJUE, grande chambre, 25 février 2025, Alphabet e.a., C-233/23, ECLI:EU:C:2025:110](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A62023CJ0233) : refus d'interopérabilité d'Android Auto avec une application de recharge électrique. Pour une plateforme développée en vue d'un usage par des tiers, le refus peut être abusif même si l'accès n'est pas indispensable à l'activité en aval, selon les effets concurrentiels. La Cour admet une justification objective tenant à l'absence de modèle d'intégration si l'interopérabilité compromettrait en elle-même l'intégrité ou la sécurité compte tenu des propriétés de l'application, ou serait techniquement impossible. À défaut d'une telle justification, le développement d'un modèle dans un délai raisonnable, avec éventuelle contrepartie financière appropriée, peut être nécessaire dans les conditions de l'arrêt. Ce précédent concerne une entreprise dominante et une plateforme ouverte aux tiers : il ne décide ni de la domination d'OpenAI, ni d'une obligation générale d'ouvrir l'interface conversationnelle ou d'offrir une API gratuite. Il fournit un test juridique concret de l'argument de sécurité.
- [Autorité de la concurrence, avis 26-A-05 du 17 juillet 2026](https://www.autoritedelaconcurrence.fr/fr/avis/relatif-au-fonctionnement-concurrentiel-du-secteur-des-agents-dintelligence-artificielle) et [communiqué](https://www.autoritedelaconcurrence.fr/fr/communiques-de-presse/agents-dia-lautorite-de-la-concurrence-rend-son-avis-sur-le-fonctionnement) : concentration autour d'OpenAI, Google et Anthropic ; limites de la portabilité et de l'interopérabilité malgré l'usage parallèle ; risques d'autopréférence, ventes liées et verrouillage ; coût de l'inférence comme barrière réelle. Avis sectoriel, non décision constatant une infraction d'OpenAI.
- [Commission européenne, déclaration du 9 juin 2026 sur les mesures provisoires Meta/WhatsApp](https://audiovisual.ec.europa.eu/en/media/video/I-290990), affaire AT.41034 : rétablissement de l'accès des assistants d'IA tiers à WhatsApp pendant l'instruction. Exemple de protection de l'accès d'assistants indépendants ; mesure provisoire et non constat définitif d'infraction. La situation de l'accès à une messagerie ne se confond pas avec celle de l'accès aux inférences d'un abonnement. La logique d'ouverture et de contestabilité peut néanmoins être discutée avec tous les fournisseurs, y compris ceux qui bénéficient de cette ouverture.
- [Déclaration commune Commission européenne, CMA, DOJ et FTC du 23 juillet 2024](https://competition-policy.ec.europa.eu/about/news/joint-statement-competition-generative-ai-foundation-models-and-ai-products-2024-07-23_en) : principes de concurrence et examen attentif des arguments opposant interopérabilité et sécurité/confidentialité. Déclaration de politique de concurrence, non règle autonome créatrice d'un droit individuel. L'ouverture de la page européenne a échoué lors de la vérification du 14 décembre ; la formulation a été retrouvée dans l'extrait indexé de la [version FTC](https://www.ftc.gov/system/files/ftc_gov/pdf/ai-joint-statement.pdf).
- [Data Act, chapitre VI](https://eur-lex.europa.eu/eli/reg/2023/2854/oj?locale=fr) et DMA : reprendre les qualifications bornées du §3. La désignation d'un contrôleur d'accès et le périmètre du service concerné doivent être établis avant d'invoquer une obligation spécifique du DMA. Ne pas présumer leur applicabilité à ChatGPT.

### 10.2. Application aux restrictions constatées

Les restrictions de lecture et d'action (§6) sont des faits à qualifier. Le cas Facebook ne démontre ni que la fonctionnalité d'écriture était due dans le canal utilisé, ni qu'elle a été supprimée après souscription. La première question relève de la conformité et de l'information contractuelles ; une éventuelle qualification concurrentielle exige des éléments distincts, notamment de marché et d'effet. Une invocation de sécurité est à examiner selon les exigences du fondement juridique effectivement invoqué, sans postuler une obligation générale de révéler les mécanismes internes.

## 11. Conclusion juridique et état probatoire

Priorité : déterminer les obligations effectivement opposables, instruire les défauts constatés, appliquer les règles de preuve correspondantes et demander la mise en conformité lorsqu'elle est due. Le RGPD, le droit de la concurrence et les autres fondements ne sont invoqués qu'à raison de leurs conditions propres. Les restrictions constatées sont documentées ; leur illicéité n'est pas établie par le seul constat. Aucune intention de capture n'a à être prouvée pour exercer les droits contractuels du consommateur.

**Séparation documentaire décidée le 14 décembre 2026 :** les propositions d'architecture technique et les hypothèses économiques générales figurent dans les travaux distincts, conservés dans la [version 0.5 archivée](https://github.com/JeanHuguesRobert/cogentia/blob/eee5c854623e91e1bb2c72c7317be99e217b951f/research/right_to_computer_assisted_capabilities.md), notamment ses §§5 et 10. Elles ne constituent plus le raisonnement du présent dossier juridique. Les pièces et les observations restent référencées au §6. Aucun envoi de réclamation ni engagement procédural nouveau.

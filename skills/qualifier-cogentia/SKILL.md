---
schema: cogentia.agent_skill/v1
id: cogentia.qualifier-cogentia
version: 1
status: "working-paper — experimental"
author: unknown
affiliation: unknown
date: 2026-12-21
last_modified_at: 2026-12-21
license: CC BY-SA 4.0
language: fr
update_policy: UP-DEFAULT-REVIEWED
canonical_url: https://github.com/JeanHuguesRobert/cogentia/blob/main/skills/qualifier-cogentia/SKILL.md
document_role: operational
document_kind: documentation
visibility: public
lifecycle_state: active
classification_source: cogentia.js
classification_version: "1"
classification_rule: skill-procedure
classification_confidence: strong
provenance:
  origin_type: unknown
  origin_repository: unknown
  origin_ref: unknown
  origin_date: unknown
  derived_from: []
review:
  status: unreviewed
  reviewed_by: []
name: qualifier-cogentia
title: Cogentia connection qualification
description: Vérifier à la demande la connexion OAuth et la découverte des outils du MCP Cogentia Qualification.
effects: read_only
governance:
  minimum_mandate: read_public
  may_disclose: false
  may_resolve_without_mandate: false
  may_widen_authority: false
sources:
  - skills/cogentia-mcp/SKILL.md
  - scripts/lib/cogentia-mcp-core.js
---

Utiliser exclusivement le serveur cogentia-qualification de ce plugin. Appliquer le Skill cogentia-mcp pour les distinctions de preuve. Si absent, signaler la dernière étape observable et demander la connexion dans ChatGPT. Ne jamais demander de jeton.
Relever les outils réellement disponibles et distinguer catalogue filtré et liste complète. Appeler cogentia_views_snapshot si disponible avec limit 1, no_store_probe true et include_remote false. Ne restituer que le statut.
Pour établir l’authentification, appeler cogentia_identity si disponible et si l’utilisateur souhaite établir la connexion. Une réponse publique ne prouve rien sur la session. Ne jamais lancer de travail ni modifier un mandat. Après reconnexion, répéter la lecture protégée et comparer. Rapporter séparément découverte, lecture, authentification, reconnexion et erreur exacte expurgée de toute donnée privée.

/**
 * corpus.orient — P0 conceptual orientation (Cogentia #122).
 *
 * Structure first, similarity second. Reuses navigation.js (seed aliases,
 * resolveConceptAlias, guideResolve) plus the existing concept graph
 * (parents / children / related + reference documents).
 *
 * Deliberately not introduced here: a gravity score, persistent Concept
 * Attractors, a new relation ontology, or an LLM sufficiency judge.
 */
import { resolveConceptAlias, guideResolve, SEED_CONCEPT_ALIASES } from "./navigation.js";
import { sourceBoundDomainSeeds } from "./corpus-orient-domain-signals.js";

export const ORIENT_SCHEMA = "cogentia.orientation.v1";

/** Experiment parameters, not doctrine (conceptual_gravity.md §11 / §36 / §43). */
export const DEFAULT_ORIENT_POLICY = Object.freeze({
  max_seeds: 5,
  max_hops: 2,
  max_nodes: 24,
  residual_limit: 6,
});

export const EVIDENCE_CLASS = Object.freeze({
  explicit: "explicit",
  derived_structurally: "derived_structurally",
  learned_routing_signal: "learned_routing_signal",
  semantic_candidate: "semantic_candidate",
  unresolved: "unresolved",
});

export const TRACE_INFLUENCE = Object.freeze({
  attention_only: "attention_only",
  corroborated: "corroborated",
});

/**
 * Bounded orientation receipt for an agent reasoner.
 *
 * The orientation engine already found these paths; passing only a concept
 * count to the reasoner made the mandatory orientation operationally inert.
 * Source candidates are navigation hints, NOT verified textual evidence.
 * All returned fields are intentionally bounded and public-corpus-only.
 */
export function projectOrientationForAgent(orientation) {
  if (orientation?.ok !== true || orientation?.schema !== ORIENT_SCHEMA) {
    return { ok: false, reason: "orientation_unavailable" };
  }
  const isPublicPath = (value) =>
    typeof value === "string" && value.length < 280 &&
    !value.startsWith("/") && !value.includes("..") &&
    /^[A-Za-z0-9_./-]+$/.test(value);
  const candidates = (Array.isArray(orientation.read_first) ? orientation.read_first : [])
    .filter((item) =>
      item && isPublicPath(item.repo) && isPublicPath(item.path)
    );
  // "Explicit" describes the relationship in the concept registry, not proof
  // that the text makes a given claim. The reasoner still needs search/lines.
  // Source-bound cross-domain routing already found a public canonical
  // source under two independent cues. An unrelated explicit alias (e.g.
  // "Capable" political party versus "capable" technical permission) must
  // not overtake that source merely because the alias relationship is explicit.
  const isPriority = item => ["purpose_reading_path", "source_bound_domain"].includes(item.routing_signal);
  const sorted = [
    ...candidates.filter(isPriority),
    ...candidates.filter((item) => !isPriority(item) && item.provenance === "explicit"),
    ...candidates.filter((item) => !isPriority(item) && item.provenance !== "explicit"),
  ];
  const read_first = [];
  const seen = new Set();
  for (const item of sorted) {
    const id = item.repo + "/" + item.path;
    if (seen.has(id)) continue;
    seen.add(id);
    read_first.push({
      repo: item.repo,
      path: item.path,
      title: String(item.title || item.path).replace(/[\r\n\t]+/g, " ").slice(0, 140),
      provenance: item.provenance === "explicit" ? "explicit" :
        item.provenance === "derived_structurally" ? "derived_structurally" : "semantic_candidate",
      ...(isPriority(item) ? { routing_signal: item.routing_signal } : {}),
    });
    if (read_first.length >= 3) break;
  }
  return {
    ok: true,
    type: "orientation_result",
    source: "corpus.orient",
    schema: ORIENT_SCHEMA,
    terminal_state: orientation.terminal_state || null,
    resolved_concept_count: Array.isArray(orientation.resolved_concepts)
      ? orientation.resolved_concepts.length : 0,
    read_first,
    evidence_status: "unverified_navigation_hints",
    next_action: "Verify a candidate passage with corpus search/get_lines before asserting prior art or novelty.",
  };
}

const STOPWORDS = new Set([
  "a", "an", "the", "of", "for", "to", "in", "on", "and", "or", "as",
  "what", "how", "does", "do", "did", "mean", "this", "that", "these",
  "should", "when", "can", "could", "is", "are", "be", "been", "being",
  "with", "from", "by", "between", "relation", "behalf", "about",
  "into", "its", "it", "if", "not", "no", "yes", "than", "then",
]);

const CHECKPOINT_RE = /(sprints\/weekly_digest|\/CPKT-|checkpoint|handoff)/i;
const IMPLEMENTATION_RE = /(^|\/)(scripts|packages|src|lib)\//;
const EXTERNAL_RE =
  /leave the corpus|external research|state of the art|current law|current price|current standard|newer than/i;

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Purpose routing is an attention hint derived from an explicitly declared
// reading path and a view-filtered orientation document, not a doctrine alias.
// A bare "why" about a technical mechanism is not a personal-purpose query.
function purposeReadingHint(query, documents, repositories) {
  const q = norm(query).replace(/[^a-z0-9]+/g, " ").trim();
  const explicitPurpose = /\b(convictions?|motivations?|motivates?|finalites?|intentions?|values?|beliefs?|purposes?|raisons d agir|raison d etre)\b/.test(q);
  const why = /\b(pourquoi|why)\b/.test(q);
  const humanAction = /\b(developpe|developper|develops?|developing|built|builds?|creates?|cree|creer|travaille|works?|working|consacre|devotes?|poursuit|pursues?|defend|defends?|souhaite|wants?|cherche|seeks?)\b/.test(q);
  // Avoid interpreting technical Principal/author vocabulary as motivation.
  if (!explicitPurpose && !(why && humanAction)) return null;
  const personal = /\b(principal|auteur|author|concepteur|designer|founder|fondateur|ses convictions|ses motivations|ses valeurs|his convictions|his motivations|his values|her convictions|her motivations|her values)\b/.test(q);
  const candidates = [];
  for (const repo of repositories) {
    if (repo.kind !== "entry_point" || !Array.isArray(repo.navigation?.canonical_reading_path)) continue;
    const rel = repo.navigation.canonical_reading_path.find(path => documents.some(doc =>
      doc.repo === repo.name && (doc.rel || doc.path) === path && doc.document_function === "orientation"));
    if (!rel) continue;
    const doc = documents.find(doc => doc.repo === repo.name && (doc.rel || doc.path) === rel && doc.document_function === "orientation");
    // Never invent an entry from registry metadata alone; the inventory has
    // already been filtered to the caller's view.
    const nameTokens = norm(String(repo.name || "").replace(/([a-z])([A-Z])/g, "$1 $2")).split(/[^a-z0-9]+/).filter(x => x.length > 2);
    const named = nameTokens.length >= 2 && nameTokens.every(token => q.split(" ").includes(token));
    candidates.push({ doc, named });
  }
  const named = candidates.filter(c => c.named);
  const selected = named.length === 1 ? named[0] : named.length === 0 && personal && candidates.length === 1 ? candidates[0] : null;
  if (!selected) return null;
  const doc = selected.doc;
  return { repo: doc.repo, path: doc.rel || doc.path, title: doc.title || doc.rel || doc.path,
    via_concept: null, provenance: EVIDENCE_CLASS.derived_structurally, routing_signal: "purpose_reading_path" };
}

function tokenize(text) {
  return norm(text)
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function stem(token) {
  return token.length >= 7 ? token.slice(0, 6) : token;
}

function conceptKey(concept) {
  return `${concept.repo || ""}::${norm(concept.name)}`;
}

function haystackForConcept(concept) {
  return norm(
    [
      concept.name,
      concept.slug,
      concept.short_definition,
      ...(concept.aliases || []),
      ...(concept.related || []),
      ...(concept.parents || []),
      ...(concept.children || []),
    ].join(" ")
  );
}

function scoreHaystack(haystack, tokens) {
  if (!haystack || !tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    if (haystack.includes(token)) score += 3;
    else if (haystack.includes(stem(token))) score += 1;
  }
  return score;
}

function titleContainsTokens(title, tokens) {
  const normalizedTitle = norm(title || "");
  const titleTokens = tokenize(title || "");
  return Boolean(
    titleTokens.length && tokens.length && tokens.every((token) => titleTokens.includes(token) || normalizedTitle.includes(stem(token)))
  );
}

/**
 * Match a source title even when the user adds context beyond its words.
 *
 * A long question can contain the entire canonical document title; requiring
 * every question token to appear in that title (the old direction) misses it.
 * Keep the short-query title match too (e.g. "locality" -> Locality Principle).
 *
 * This is only a structural retrieval signal, not semantic truth.
 */
function sourceTitleMatchesQuery(title, queryTokens) {
  if (titleContainsTokens(title, queryTokens)) return true;
  const titleTokens = tokenize(title);
  if (titleTokens.length < 2 || !queryTokens.length) return false;
  return titleTokens.every((nameToken) =>
    queryTokens.some((queryToken) =>
      queryToken === nameToken ||
      (queryToken.length >= 6 && nameToken.length >= 6 &&
       stem(queryToken) === stem(nameToken))
    )
  );
}

function parseDocRef(raw, fallbackRepo) {
  const text = String(raw || "").trim();
  if (!text) return null;
  const github = text.match(/github\.com\/[^/]+\/([^/]+)\/(?:blob|tree)\/[^/]+\/(.+?)(?:#.*)?$/i);
  if (github) {
    return { repo: github[1], rel: github[2].replace(/\\/g, "/") };
  }
  const scoped = text.match(/^([A-Za-z0-9._-]+)[:/](.+\.md)$/);
  if (scoped && !text.startsWith("http")) {
    return { repo: scoped[1], rel: scoped[2].replace(/\\/g, "/") };
  }
  const cleaned = text.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.endsWith(".md") || cleaned.includes("/")) {
    return { repo: fallbackRepo || null, rel: cleaned.replace(/^\.\//, "") };
  }
  return { repo: fallbackRepo || null, rel: cleaned, basename: true };
}

function docId(doc) {
  if (!doc) return "";
  return `${doc.repo || ""}/${String(doc.rel || doc.path || "").replace(/\\/g, "/")}`;
}

function uniqueBy(list, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = keyFn(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Resolve a bounded seed set from aliases, the concept registry, and
 * inventory titles. Similarity is a last resort (caller residual hits).
 */
export function selectSeedConcepts(query, concepts = [], documents = [], policy = DEFAULT_ORIENT_POLICY) {
  const q = String(query || "").trim();
  const tokens = tokenize(q);
  const maxSeeds = Number(policy.max_seeds) > 0 ? Number(policy.max_seeds) : DEFAULT_ORIENT_POLICY.max_seeds;
  const scored = [];

  // Source-bound bilingual cues are bounded and only emitted when two
  // independent domain facets match an already visible canonical source.
  // They are navigation hypotheses, not quoted evidence.
  for (const hit of sourceBoundDomainSeeds(q, documents, maxSeeds)) {
    scored.push({
      concept: {
        name: hit.name, repo: hit.repo,
        documents: [hit.repo + ":" + hit.rel],
        parents: [], children: [], related: [],
        short_definition: "", synthetic: true,
      },
      score: hit.score,
      provenance: EVIDENCE_CLASS.semantic_candidate,
      reason: "source_bound_domain:" + hit.domain + ":" + hit.matched_facets,
    });
  }

  // A source whose title directly answers the request is stronger structural
  // evidence than an alias inferred from a secondary document basename.
  for (const doc of documents) {
    if ((doc.document_role !== "source" && doc.role !== "source") ||
        !sourceTitleMatchesQuery(doc.title, tokens)) continue;
    scored.push({
      concept: {
        name: doc.title || doc.rel,
        repo: doc.repo,
        documents: [doc.rel],
        parents: [],
        children: [],
        related: [],
        short_definition: "",
      },
      // Prefer the longest *literal* source title present in the need.
      // In "Cognitive Packet Switching", a partial "Cognitive Packets"
      // stem match must not outrank the exact canonical source title.
      score: 110 + Math.min(tokenize(doc.title).length, 8) * 2 +
        (norm(q).includes(norm(doc.title)) ? 20 : 0),
      provenance: EVIDENCE_CLASS.derived_structurally,
      reason: "seed_source_title",
    });
  }

  const aliasHit = resolveConceptAlias(q, documents);
  if (aliasHit.hit) {
    // A document can be referenced by MANY concepts. Sharing a source
    // cannot make an unrelated concept an alias of the named doctrine.
    // Resolve identity by name and canonical repository, otherwise use
    // an explicit synthetic source anchor instead of a false conceptual edge.
    const match = concepts.find(
      (c) => c.repo === aliasHit.canonical_repo && norm(c.name) === norm(aliasHit.name)
    );
    scored.push({
      concept: match || {
        name: aliasHit.name,
        repo: aliasHit.canonical_repo,
        documents: [aliasHit.canonical_rel],
        parents: [],
        children: [],
        related: [],
        short_definition: "",
      },
      score: 100,
      provenance: EVIDENCE_CLASS.explicit,
      reason: `seed_alias:${aliasHit.resolution_kind || "hit"}`,
    });
  }

  for (const seed of SEED_CONCEPT_ALIASES) {
    const aliases = [seed.name, ...(seed.aliases || [])].map(norm);
    if (aliases.some((a) => a && (norm(q).includes(a) || a.includes(norm(q))))) {
      const match = concepts.find((c) => norm(c.name) === norm(seed.name));
      scored.push({
        concept: match || {
          name: seed.name,
          repo: seed.canonical_repo,
          documents: [seed.canonical_rel],
          parents: [],
          children: [],
          related: [],
          short_definition: "",
        },
        score: 90,
        provenance: EVIDENCE_CLASS.explicit,
        reason: `seed_alias:${seed.name}`,
      });
    }
  }

  for (const concept of concepts) {
    const name = norm(concept.name);
    const nameTokens = tokenize(concept.name);
    let score = 0;
    if (name && name.length > 3 && (norm(q).includes(name) || name.includes(norm(q)))) {
      score += 20;
    } else if (nameTokens.length && nameTokens.every((w) => w.length < 4 || tokens.includes(w))) {
      score += 12;
    }
    const defScore = scoreHaystack(haystackForConcept(concept), tokens);
    score += defScore;
    if (score >= 3) {
      scored.push({
        concept,
        score,
        provenance: name && norm(q).includes(name) ? EVIDENCE_CLASS.explicit : EVIDENCE_CLASS.derived_structurally,
        reason: `concept_score:${score}`,
      });
    }
  }

  const resolved = [];
  const seen = new Set();
  scored
    .sort((a, b) => b.score - a.score)
    .forEach((row) => {
      const key = norm(row.concept.name);
      if (!key || seen.has(key) || resolved.length >= maxSeeds) return;
      seen.add(key);
      resolved.push(row);
    });

  return resolved.slice(0, maxSeeds);
}

function neighborNames(concept) {
  return uniqueBy(
    [...(concept.parents || []), ...(concept.children || []), ...(concept.related || [])].map((n) => String(n || "").trim()).filter(Boolean),
    (n) => norm(n)
  );
}

function indexConcepts(concepts) {
  const byName = new Map();
  for (const concept of concepts) {
    const key = norm(concept.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(concept);
  }
  return byName;
}

/**
 * Bounded BFS over existing parent/child/related links only.
 */
export function traverseConceptGraph(seeds, concepts, policy = DEFAULT_ORIENT_POLICY) {
  const maxHops = Number(policy.max_hops) >= 0 ? Number(policy.max_hops) : DEFAULT_ORIENT_POLICY.max_hops;
  const maxNodes = Number(policy.max_nodes) > 0 ? Number(policy.max_nodes) : DEFAULT_ORIENT_POLICY.max_nodes;
  const byName = indexConcepts(concepts);
  const route = [];
  const nodes = [];
  const missing = [];
  const queue = [];
  const seen = new Set();

  for (const seed of seeds) {
    const concept = seed.concept || seed;
    const key = conceptKey(concept);
    if (seen.has(key)) continue;
    seen.add(key);
    queue.push({ concept, hop: 0, via: null, edge: "seed", provenance: seed.provenance || EVIDENCE_CLASS.explicit });
  }

  let budgetHit = false;
  while (queue.length) {
    const current = queue.shift();
    if (nodes.length >= maxNodes) {
      budgetHit = queue.length > 0;
      break;
    }
    nodes.push(current.concept);
    route.push({
      concept: current.concept.name,
      repo: current.concept.repo,
      hop: current.hop,
      via: current.via,
      edge: current.edge,
      provenance: current.provenance,
    });
    if (current.hop >= maxHops) continue;
    for (const name of neighborNames(current.concept)) {
      const matches = byName.get(norm(name)) || [];
      if (!matches.length) {
        missing.push({ from: current.concept.name, ref: name, repo: current.concept.repo });
        continue;
      }
      const next = matches.find((m) => m.repo === current.concept.repo) || matches[0];
      const key = conceptKey(next);
      if (seen.has(key)) continue;
      if (nodes.length + queue.length + 1 > maxNodes) {
        budgetHit = true;
        continue;
      }
      seen.add(key);
      queue.push({
        concept: next,
        hop: current.hop + 1,
        via: current.concept.name,
        edge: "related",
        provenance: EVIDENCE_CLASS.derived_structurally,
      });
    }
  }

  return { route, nodes, missing_links: uniqueBy(missing, (m) => `${m.from}::${m.ref}`), budget_exhausted: budgetHit };
}

function lookupInventory(documents, repo, rel) {
  const wantRel = String(rel || "").replace(/\\/g, "/").replace(/^\.\//, "");
  const wantBase = wantRel.split("/").pop();
  // Prefer an exact repository/path identity over a basename fallback (aliases
  // left by a source migration may otherwise shadow the canonical document).
  const exact = documents.find(d => (!repo || d.repo === repo) &&
    String(d.rel || d.path || "").replace(/\\/g, "/").replace(/^\.\//, "") === wantRel);
  if (exact) return exact;
  return documents.find((d) => {
    const got = String(d.rel || d.path || "").replace(/\\/g, "/");
    if (repo && d.repo !== repo && !got.endsWith(wantRel)) return false;
    return got === wantRel || got.endsWith(`/${wantRel}`) || got.endsWith(`/${wantBase}`) || got === wantBase;
  });
}

function classifyPath(rel, role) {
  const path = String(rel || "");
  if (CHECKPOINT_RE.test(path)) return "checkpoint";
  if (IMPLEMENTATION_RE.test(path)) return "implementation";
  // An architecture paper in research/ may legitimately have operational
  // frontmatter. It is still a document to READ, not merely executable code.
  if (role === "source" || path.includes("research/") || path.includes("instructions/") || path.startsWith("identity/")) return "source";
  if (role === "operational") return "implementation";
  return "other";
}

function collectEvidence(route, nodes, documents, residualHits, policy) {
  const readFirst = [];
  const thenRead = [];
  const implementation = [];
  const checkpoints = [];
  const seen = new Set();
  const routeByKey = new Map(route.map((s) => [`${s.repo || ""}::${norm(s.concept)}`, s]));

  const push = (bucket, entry) => {
    const id = docId(entry);
    if (!id || seen.has(id)) return;
    seen.add(id);
    bucket.push(entry);
  };

  for (const concept of nodes) {
    const routeStep = routeByKey.get(conceptKey(concept));
    const hop = routeStep?.hop;
    const refs = concept.documents || [];
    for (const raw of refs) {
      const parsed = parseDocRef(raw, concept.repo);
      if (!parsed) continue;
      const found = lookupInventory(documents, parsed.repo, parsed.rel);
      // Concept "Used in" sections sometimes contain plain prose or partial
      // citations. Do not invent a readable document when no view-filtered
      // inventory entry actually exists: source routing is NOT source proof.
      if (!found) continue;
      const kind = classifyPath(found.rel, found.document_role);
      const entry = {
        repo: found.repo,
        path: found.rel,
        title: found.title || found.rel,
        via_concept: concept.name,
        ...(concept.synthetic ? { routing_signal: "source_bound_domain" } : {}),
        provenance: concept.synthetic
          ? EVIDENCE_CLASS.semantic_candidate
          : routeStep?.provenance || EVIDENCE_CLASS.explicit,
      };
      if (kind === "implementation") push(implementation, entry);
      else if (kind === "checkpoint") push(checkpoints, entry);
      else if (hop === 0) push(readFirst, entry);
      else push(thenRead, entry);
    }
  }

  const residualLimit = Number(policy.residual_limit) > 0 ? Number(policy.residual_limit) : DEFAULT_ORIENT_POLICY.residual_limit;
  for (const hit of (residualHits || []).slice(0, residualLimit)) {
    const rel = hit.rel || hit.path;
    const entry = {
      repo: hit.repo,
      path: rel,
      title: hit.title || rel,
      via_concept: null,
      provenance: hit.provenance || EVIDENCE_CLASS.semantic_candidate,
    };
    const kind = classifyPath(rel, hit.document_role);
    if (kind === "implementation") push(implementation, entry);
    else if (kind === "checkpoint") push(checkpoints, entry);
    else if (!readFirst.length) push(readFirst, entry);
    else push(thenRead, entry);
  }

  for (const doc of documents) {
    const rel = String(doc.rel || "");
    if (!CHECKPOINT_RE.test(rel)) continue;
    const titleHay = norm(`${doc.title || ""} ${rel}`);
    const related = nodes.some((c) => tokenize(c.name).some((t) => titleHay.includes(t)));
    if (!related) continue;
    push(checkpoints, {
      repo: doc.repo,
      path: rel,
      title: doc.title || rel,
      via_concept: null,
      provenance: EVIDENCE_CLASS.derived_structurally,
    });
  }

  return { readFirst, thenRead, implementation, checkpoints };
}

function lexicalResidual(query, documents, already, limit) {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const normalizedQuery = norm(query);
  const hits = documents
    .map((doc) => {
      const hay = norm(`${doc.title || ""} ${doc.rel || ""} ${doc.description || ""}`);
      const title = norm(doc.title || "");
      const exactTitle = Boolean(title && title === normalizedQuery);
      const titleContainsQuery = sourceTitleMatchesQuery(doc.title, tokens);
      const sourceTitleMatch = (doc.document_role === "source" || doc.role === "source") && titleContainsQuery;
      const score = exactTitle ? 100 : sourceTitleMatch ? 60 : scoreHaystack(hay, tokens);
      const provenance = exactTitle
        ? EVIDENCE_CLASS.explicit
        : sourceTitleMatch
          ? EVIDENCE_CLASS.derived_structurally
          : EVIDENCE_CLASS.semantic_candidate;
      return { doc, score, provenance, direct_title_match: exactTitle || sourceTitleMatch };
    })
    .filter((row) => row.score >= 4)
    .sort((a, b) => b.score - a.score || String(a.doc.title || "").localeCompare(String(b.doc.title || "")))
    .filter((row) => !already.has(docId({ repo: row.doc.repo, rel: row.doc.rel })))
    .slice(0, limit)
    .map((row) => ({
      repo: row.doc.repo,
      rel: row.doc.rel,
      title: row.doc.title || row.doc.rel,
      document_role: row.doc.document_role,
      provenance: row.provenance,
      direct_title_match: row.direct_title_match,
    }));
  return hits;
}

function decideSufficiency({ seeds, traversal, query, readFirst }) {
  if (!seeds.length && !readFirst.length) {
    if (EXTERNAL_RE.test(query)) {
      return {
        status: "external_required",
        reason: "No internal conceptual structure resolved; query looks like a current/external question.",
      };
    }
    return { status: "incomplete", reason: "No seed concept or source document resolved from existing structure." };
  }
  if (traversal.budget_exhausted) {
    return {
      status: "budget_exhausted",
      reason: `Hit max_nodes/max_hops before the explicit graph was exhausted.`,
    };
  }
  if (EXTERNAL_RE.test(query) && readFirst.length) {
    return {
      status: "structurally_exhausted",
      reason:
        "Bounded structural traversal finished. Query also concerns leaving the Corpus; treat external research as a subsequent step, not a substitute for the sources already listed.",
    };
  }
  return {
    status: "structurally_exhausted",
    reason: "Bounded explicit-structure traversal finished under the configured P0 policy. This is not epistemic sufficiency.",
  };
}

function conflictsAmong(nodes) {
  const byName = new Map();
  for (const concept of nodes) {
    const key = norm(concept.name);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(concept);
  }
  const conflicts = [];
  for (const [name, list] of byName) {
    const repos = uniqueBy(list, (c) => c.repo).map((c) => c.repo);
    if (repos.length > 1) {
      conflicts.push({ concept: list[0].name, repos, provenance: EVIDENCE_CLASS.explicit });
    }
    void name;
  }
  return conflicts;
}

/**
 * Build a cogentia.orientation.v1 packet from already-visible concepts/docs.
 * Callers must apply view filtering before invoking this.
 */
export function orientCorpus({
  query,
  concepts = [],
  documents = [],
  residualHits = [],
  repositories = [],
  policy = {},
  view = "public",
} = {}) {
  const q = String(query || "").trim();
  const bounds = { ...DEFAULT_ORIENT_POLICY, ...policy };
  const routingTrace = [];
  const pushTrace = (step, detail, evidenceClass = EVIDENCE_CLASS.derived_structurally) => {
    routingTrace.push({
      step,
      detail,
      evidence_class: evidenceClass,
      influence: TRACE_INFLUENCE.attention_only,
    });
  };

  if (!q) {
    return {
      ok: false,
      schema: ORIENT_SCHEMA,
      error: "missing_query",
      query: "",
      view,
      policy: bounds,
    };
  }

  pushTrace("query", q, EVIDENCE_CLASS.explicit);
  const seeds = selectSeedConcepts(q, concepts, documents, bounds);
  pushTrace(
    "resolve_seeds",
    seeds.map((s) => `${s.concept.name}@${s.concept.repo}`).join(", ") || "(none)",
    seeds[0]?.provenance || EVIDENCE_CLASS.unresolved
  );

  const registered = concepts;
  const traversal = traverseConceptGraph(seeds, registered, bounds);
  pushTrace(
    "traverse_explicit_graph",
    `${traversal.route.length} nodes, hops<=${bounds.max_hops}, nodes<=${bounds.max_nodes}`,
    EVIDENCE_CLASS.derived_structurally
  );

  const already = new Set(
    traversal.nodes.flatMap((c) =>
      (c.documents || []).map((ref) => {
        const parsed = parseDocRef(ref, c.repo);
        return parsed ? docId(parsed) : "";
      })
    )
  );
  const inventoryResidual = lexicalResidual(q, documents, already, bounds.residual_limit);
  const extraResidual = [...inventoryResidual, ...(residualHits || [])];
  if (extraResidual.length) {
    pushTrace(
      "residual_retrieval",
      extraResidual.slice(0, bounds.residual_limit).map((h) => `${h.repo}/${h.rel || h.path}`).join(", "),
      EVIDENCE_CLASS.semantic_candidate
    );
  }
  const directTitleMatches = extraResidual.filter((hit) => hit.direct_title_match);
  if (directTitleMatches.length) {
    pushTrace(
      "resolve_document_title",
      directTitleMatches.map((hit) => `${hit.repo}/${hit.rel || hit.path}`).join(", "),
      directTitleMatches[0].provenance || EVIDENCE_CLASS.derived_structurally
    );
  }

  const evidence = collectEvidence(traversal.route, traversal.nodes, documents, extraResidual, bounds);
  const resolvedConcepts = uniqueBy(
    seeds.map((s) => ({
      name: s.concept.name,
      repo: s.concept.repo,
      slug: s.concept.slug || null,
      provenance: s.provenance,
      reason: s.reason,
    })),
    (c) => `${c.repo}::${norm(c.name)}`
  );
  const conflicts = conflictsAmong(seeds.map((s) => s.concept));
  const guide = guideResolve(q, documents);
  if (guide.ok && guide.canonical_rel) {
    const entry = {
      repo: guide.canonical_repo || null,
      path: guide.canonical_rel,
      title: guide.result?.name || guide.canonical_rel,
      via_concept: null,
      provenance: guide.layer === 1 ? EVIDENCE_CLASS.explicit : EVIDENCE_CLASS.semantic_candidate,
    };
    const id = docId({ repo: entry.repo, rel: entry.path });
    const known = [...evidence.readFirst, ...evidence.thenRead].some((d) => docId({ repo: d.repo, rel: d.path }) === id);
    // Low-confidence similarity must not displace a stronger source.
    if (!known) {
      const corroboratedRoute = seeds.some(seed =>
        String(seed.reason || "").startsWith("source_bound_domain:")
      );
      // Literal lookup into an unrelated project name must not override a
      // multi-facet technical route (Capable vs technical capability).
      if ((guide.layer === 1 && !corroboratedRoute) || evidence.readFirst.length === 0) {
        evidence.readFirst.unshift(entry);
      } else {
        evidence.thenRead.push(entry);
      }
    }
    pushTrace(`guide_resolve:layer${guide.layer}`, `${entry.repo}/${entry.path}`, entry.provenance);
  }

  const purpose = purposeReadingHint(q, documents, repositories);
  if (purpose) {
    const id = docId(purpose);
    for (const bucket of [evidence.readFirst, evidence.thenRead, evidence.implementation, evidence.checkpoints]) {
      for (let i = bucket.length - 1; i >= 0; i--) if (docId(bucket[i]) === id) bucket.splice(i, 1);
    }
    evidence.readFirst.unshift(purpose);
    pushTrace("purpose_reading_path", `${purpose.repo}/${purpose.path}`, EVIDENCE_CLASS.derived_structurally);
  }

  const sufficiency = decideSufficiency({
    seeds,
    traversal,
    query: q,
    readFirst: evidence.readFirst,
  });
  if (conflicts.length && sufficiency.status === "structurally_exhausted") {
    sufficiency.status = "conflicting";
    sufficiency.reason = `Seed concept names resolve to multiple repos: ${conflicts.map((c) => c.concept).join(", ")}`;
  }

  const openQuestions = [];
  if (sufficiency.status === "incomplete" || sufficiency.status === "external_required") {
    openQuestions.push("No sufficient conceptual route was reconstructed from current structure.");
  }
  if (EXTERNAL_RE.test(q) && sufficiency.status !== "external_required") {
    openQuestions.push(
      "After reading the listed Corpus sources, apply the Living evidence / boundary-detection rule before treating the Corpus as the last word."
    );
  }
  for (const miss of traversal.missing_links.slice(0, 8)) {
    openQuestions.push(`Referenced but undefined concept: ${miss.ref} (from ${miss.from})`);
  }

  return {
    ok: true,
    schema: ORIENT_SCHEMA,
    query: q,
    view,
    policy: bounds,
    resolved_concepts: resolvedConcepts,
    conceptual_route: traversal.route,
    read_first: evidence.readFirst,
    then_read: evidence.thenRead,
    implementation_evidence: evidence.implementation,
    recent_checkpoints: evidence.checkpoints,
    open_questions: uniqueBy(openQuestions, (x) => x),
    conflicts,
    missing_links: traversal.missing_links,
    sufficiency,
    routing_trace: routingTrace,
  };
}

function haystackFromPacket(packet) {
  const parts = [];
  for (const c of packet.resolved_concepts || []) parts.push(c.name, c.repo);
  for (const step of packet.conceptual_route || []) parts.push(step.concept, step.repo);
  for (const bucket of ["read_first", "then_read", "implementation_evidence", "recent_checkpoints"]) {
    for (const doc of packet[bucket] || []) parts.push(doc.repo, doc.path, doc.title);
  }
  return norm(parts.join(" "));
}

function targetMatches(target, packet) {
  const hay = haystackFromPacket(packet);
  const id = norm(target.id || target.name || target.path || "");
  if (!id) return false;
  if (hay.includes(id)) return true;
  const pathId = norm(String(target.id || "").replace(/\\/g, "/"));
  if (pathId && hay.includes(pathId.split("/").slice(-2).join("/"))) return true;
  const base = pathId.split("/").pop();
  return Boolean(base && hay.includes(base.replace(/\.md$/, "")));
}

/**
 * Score one Orientation Packet against a Reality Test fixture.
 * author_memory misses are inspectable navigation debt and MUST NOT
 * promote a canonical relation.
 */
export function scoreOrientationAgainstFixture(packet, fixture) {
  const must = fixture.expected?.must_reach || [];
  const should = fixture.expected?.should_reach || [];
  const missedMust = [];
  const missedShould = [];
  const reachedMust = [];
  const reachedShould = [];

  for (const target of must) {
    if (targetMatches(target, packet)) reachedMust.push(target);
    else missedMust.push(target);
  }
  for (const target of should) {
    if (targetMatches(target, packet)) reachedShould.push(target);
    else missedShould.push(target);
  }

  const hintable = missedMust.filter((t) => (t.expectation_basis?.type || fixture.expectation_basis?.type) !== "author_memory");
  const authorMemoryMisses = missedMust.filter((t) => (t.expectation_basis?.type || fixture.expectation_basis?.type) === "author_memory");
  const externalOk = fixture.external_research_expected
    ? packet.sufficiency?.status === "external_required"
    : packet.sufficiency?.status !== "external_required" || (packet.read_first || []).length > 0;

  const contextCost =
    (packet.read_first || []).length +
    (packet.then_read || []).length +
    (packet.conceptual_route || []).length;

  return {
    id: fixture.id,
    question: fixture.question,
    sufficiency: packet.sufficiency?.status || null,
    must_reach_recovered: `${reachedMust.length}/${must.length}`,
    should_reach_recovered: `${reachedShould.length}/${should.length}`,
    reached_must: reachedMust.map((t) => t.id),
    missed_must: missedMust.map((t) => ({
      id: t.id,
      kind: t.kind,
      expectation_basis: t.expectation_basis || fixture.expectation_basis,
    })),
    reached_should: reachedShould.map((t) => t.id),
    missed_should: missedShould.map((t) => ({
      id: t.id,
      kind: t.kind,
      expectation_basis: t.expectation_basis || fixture.expectation_basis,
    })),
    human_bootstrap_hints: hintable.length,
    author_memory_misses: authorMemoryMisses.map((t) => t.id),
    promote_canonical: false,
    external_boundary_ok: externalOk,
    context_cost_proxy: contextCost,
    conceptual_route: (packet.conceptual_route || []).map((s) => s.concept),
    stop_state: packet.sufficiency?.status || null,
    inspectable_debt: missedMust.concat(missedShould).map((t) => ({
      id: t.id,
      kind: t.kind,
      expectation_basis: t.expectation_basis || fixture.expectation_basis,
    })),
  };
}

export async function runOrientationBenchmark(orient, fixtures, options = {}) {
  const results = [];
  for (const fixture of fixtures) {
    const policy = { ...DEFAULT_ORIENT_POLICY, ...(fixture.budget || {}), ...(options.policy || {}) };
    const packet = await orient(fixture.question, policy);
    const scored = scoreOrientationAgainstFixture(packet, fixture);
    results.push({ ...scored, packet: options.includePackets ? packet : undefined });
  }
  const requiredHints = results.reduce((n, r) => n + r.human_bootstrap_hints, 0);
  return {
    ok: true,
    schema: "cogentia.orientation_benchmark.v1",
    total: results.length,
    human_bootstrap_hints: requiredHints,
    results: results.map(({ packet, ...rest }) => (options.includePackets ? { ...rest, packet } : rest)),
    note: "Failures are navigation debt. author_memory misses MUST NOT promote canonical relations.",
  };
}

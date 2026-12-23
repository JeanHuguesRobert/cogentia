export const ORIENT_SCHEMA = "cogentia.orientation.v1";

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

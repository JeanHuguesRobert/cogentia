import { extractFrontmatter } from "./frontmatter-validator.js";

/**
 * The upstream S7 card index sometimes stores a human-readable section label
 * appended to the file path, e.g. "research/second_method.md (Rule 0 + Five
 * Rules)". That label is not part of the path or URL — strip it before
 * building source_id/canonical_rel/canonical_url, or it leaks into visible
 * citations and produces a broken GitHub URL (2026-09-24, found via the
 * legacy-vs-V2 Guide re-A/B, operium#45).
 */
export function stripS7AnchorLabel(value) {
  return String(value || "").replace(/\s*\([^()]*\)\s*$/, "").trim();
}

// A reading-path synthesis is not itself the original declaration. Follow at
// most one explicitly pinned, bounded source passage, through the same public
// corpus reader. No network dereference of an arbitrary document URL.
export function pinnedGuideProvenanceRef(text) {
  const { data, error } = extractFrontmatter(text);
  if (error || data?.visibility !== "public" || data.document_function !== "orientation") return null;
  const refs = data.provenance?.derived_from;
  if (!Array.isArray(refs)) return null;
  for (const url of refs) {
    if (typeof url !== "string") continue;
    const m = url.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/blob\/([a-f0-9]{40}(?:[a-f0-9]{24})?)\/([A-Za-z0-9_./-]+\.md)#L([1-9]\d*)-L([1-9]\d*)$/);
    if (!m || m[4].split("/").some(part => !part || part.startsWith("."))) continue;
    const start = Number(m[5]), end = Number(m[6]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start || end - start >= 80) continue;
    return { repo: m[2], path: m[4], revision: m[3], start, end, url };
  }
  return null;
}

export async function fetchPinnedGuideProvenance(ref, { readLines, allowed }) {
  if (!ref || typeof allowed !== "function" || !allowed(ref)) return null;
  const source_id = ref.repo + ":" + ref.path + "@" + ref.revision + "#L" + ref.start + "-L" + ref.end;
  try {
    const read = await readLines({ ref: ref.repo + ":" + ref.path, revision: ref.revision, start: ref.start, end: ref.end });
    // The existing reader admits the public view and validates immutable Git
    // evidence. Match the exact URL as well, including owner and line interval.
    if (read?.ok !== true || read.view !== "public" || read.source_kind !== "published_git_blob" ||
        read.revision !== ref.revision || read.source_id !== source_id || read.github_url !== ref.url ||
        read.start_line !== ref.start || read.end_line !== ref.end ||
        typeof read.text !== "string" || !read.text.trim() || read.text.length > 6000) return null;
    return {
      source: { source_id, repo: ref.repo, path: ref.path, title: ref.path.split("/").pop(),
        github_url: ref.url, url: ref.url, start_line: ref.start, end_line: ref.end,
        description: "Explicit versioned provenance passage of the orientation document" },
      context: { source_id, text: read.text },
    };
  } catch { return null; }
}

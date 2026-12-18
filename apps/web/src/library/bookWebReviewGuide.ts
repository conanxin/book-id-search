import type { BookWebResearchResponse, BookWebResearchSource } from "./bookWebResearch";

const labels = {
  analysis: "评价与分析",
  reflection: "读书体会",
  section: "书单中的段落",
};
export const REVIEW_GUIDE_NOTICE = "以下片段未入选，供核对原文。相似节选可能来自同一篇文章，不能据此判定首发或转载。";

function passage(source: BookWebResearchSource) {
  const raw = source.reviewPassage;
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 3
    || !Object.keys(raw).every(key => ["kind", "start", "end"].includes(key))) return;
  const { kind, start, end } = raw as Record<string, unknown>;
  if ((kind !== "analysis" && kind !== "reflection" && kind !== "section")
    || typeof start !== "number" || typeof end !== "number" || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)
    || start < 0 || end > source.excerpt.length || end - start < 24 || end - start > 240) return;
  // Display only complete slices of the source snapshot. No prose from this field.
  const text = source.excerpt.slice(start, end);
  if (/^[\udc00-\udfff]|\n/u.test(text) || !/[。！!.]$/u.test(text) || !text.trim()) return;
  return { source, text, label: labels[kind] };
}

type Item = NonNullable<ReturnType<typeof passage>>;

// Ignore headlines, punctuation and spacing. A shared title, repeated slogan
// or a small common quote cannot produce 160 distinct shared 12-character runs.
function shingles(source: BookWebResearchSource) {
  const body = source.excerpt.startsWith(source.title) ? source.excerpt.slice(source.title.length) : source.excerpt;
  const chars = Array.from(body.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const result = new Set<string>();
  for (let i = 0; i + 12 <= chars.length; i++) result.add(chars.slice(i, i + 12).join(""));
  return result;
}
function overlap(a: Set<string>, b: Set<string>) {
  const threshold = Math.max(160, 0.75 * Math.max(a.size, b.size));
  if (Math.min(a.size, b.size) < threshold) return false;
  let count = 0;
  for (const part of a) if (b.has(part) && ++count >= threshold) return true;
  return false;
}

export function bookWebReviewGuide(result: BookWebResearchResponse) {
  const groups: Item[][] = [];
  if (result.scope !== "direct_book_review") return groups;
  const prints = new Map<string, Set<string>>();
  for (const source of result.sources) {
    if (result.citedSourceIds.includes(source.id)) continue;
    const item = passage(source);
    if (!item) continue;
    const parts = shingles(source);
    prints.set(source.id, parts);
    // Do not infer A ≈ C from A ≈ B and B ≈ C. Keep all IDs in original order.
    const group = groups.find(g => g.every(other => overlap(parts, prints.get(other.source.id)!)));
    if (group) group.push(item);
    else groups.push([item]);
  }
  return groups;
}

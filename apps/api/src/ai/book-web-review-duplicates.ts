type Source = { id: string; title: string; excerpt: string; url: string };

function compact(value: string): string {
  return value.normalize("NFKC").replace(/\s+/gu, "");
}

// Only stable-looking article identifiers. Ignore hostnames, dates, generic
// path words and tracking parameters. These are hints, never sufficient alone.
function articleKeys(raw: string): Set<string> {
  const url = new URL(raw);
  const leaf = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
  const values = [leaf.replace(/\.(?:s?html?|aspx?)$/iu, "")];
  for (const [key, value] of url.searchParams) {
    if (/^(?:id|article_?id|news_?id|content_?id|k)$/iu.test(key)) values.push(value);
  }
  return new Set(values.filter(v => /^[a-z\d_-]{8,64}$/iu.test(v) && /[a-z]/iu.test(v) && /\d/u.test(v)));
}

function sharesPassage(a: string, b: string, width = 120, variety = 24): boolean {
  // A long contiguous match can occur in different parts of the two
  // excerpts. Require matching text beyond the common headline.
  for (let i = 0; i + width <= a.length; i++) {
    const passage = a.slice(i, i + width);
    if (b.includes(passage) && new Set(passage).size >= variety) return true;
  }
  return false;
}

// Syndicated essays may move the reading frame before or after the subtitle.
// The complete quoted work and the distinctive remaining headline must agree.
function readingTitle(title: string): string | undefined {
  const frames = [...title.matchAll(/(?:重读|再读|读)?《([^《》]+)》(?:有感|读后感)?/gu)];
  if (frames.length !== 1) return;
  const rest = title.replace(frames[0][0], "").replace(/[^\p{L}\p{N}]/gu, "");
  if (rest.length >= 8) return frames[0][1] + "|" + rest;
}

// A syndicated version may add a short column label or byline to the
// same headline. Require a single quoted work plus a substantial common
// subtitle and an almost complete body match outside long quotations.
function syndicationKey(title: string): string | undefined {
  const frames = [...title.matchAll(/《([^《》]+)》/gu)];
  if (frames.length !== 1) return;
  const rest = title.replace(/^(?:【[^【】《》]{2,16}】|文学评论|文学批评|文艺评论|[\p{Script=Han}]{2,4}:)/u, "")
    .replace(frames[0][0], "").replace(/[^\p{L}\p{N}]/gu, "");
  if (rest.length >= 8) return frames[0][1] + "|" + rest;
}
function syndicated(a: string, b: string): boolean {
  const clean = (s: string) => s.replace(/[“「『"][^”」』"]{64,}[”」』"]/gu, "").replace(/[^\p{L}\p{N}]/gu, "");
  const x = clean(a), y = clean(b);
  const width = Math.max(480, Math.ceil(0.82 * Math.max(x.length, y.length)));
  return sharesPassage(x, y, width, 80);
}

function likelySameArticle(a: Source, b: Source): boolean {
  const title = compact(a.title);
  const other = compact(b.title);
  const body = (s: Source) => compact(s.excerpt).replace(compact(s.title), "");
  const common = syndicationKey(title);
  if (common && common === syndicationKey(other) && syndicated(body(a), body(b))) return true;
  if (title !== other) {
    const key = readingTitle(title);
    if (!key || key !== readingTitle(other)) return false;
    const x = body(a), y = body(b);
    return sharesPassage(x, y, Math.max(480, Math.ceil(0.75 * Math.max(x.length, y.length))), 70);
  }
  if (title.length < 10) return false;
  const x = body(a), y = body(b);
  if (x === y && x.length >= 320 && new Set(x).size >= 48) return true;
  const keys = articleKeys(a.url);
  if (![...articleKeys(b.url)].some(key => keys.has(key))) return false;
  return sharesPassage(x, y);
}

/** Keep the first eligible ID in model order. The caller retains all raw
 * sources and never fills the freed slot with an unselected source. */
export function distinctReviewIds(ids: string[], sources: Source[]): string[] {
  const byId = new Map(sources.map(s => [s.id, s]));
  const kept: Source[] = [];
  for (const id of ids) {
    const source = byId.get(id);
    if (source && !kept.some(prev => likelySameArticle(prev, source))) kept.push(source);
  }
  return kept.map(s => s.id);
}

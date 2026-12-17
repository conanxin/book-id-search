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

function sharesPassage(a: string, b: string): boolean {
  // A long contiguous match can occur in different parts of the two
  // excerpts. Require matching text beyond the common headline.
  const width = 120;
  for (let i = 0; i + width <= a.length; i++) {
    const passage = a.slice(i, i + width);
    if (b.includes(passage) && new Set(passage).size >= 24) return true;
  }
  return false;
}

function likelySameArticle(a: Source, b: Source): boolean {
  const title = compact(a.title);
  if (title.length < 10 || title !== compact(b.title)) return false;
  const body = (s: Source) => compact(s.excerpt).replace(title, "");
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

import { comparisonText } from "./book-web-review-forms.js";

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
  const rest = title.replace(/^(?:【[^【】《》]{2,16}】|文学评论|文学批评|文艺评论)[|:·•—-]?/u, "")
    .replace(/^[\p{Script=Han}]{2,4}:/u, "")
    .replace(frames[0][0], "").replace(/[^\p{L}\p{N}]/gu, "");
  if (rest.length >= 8) return frames[0][1] + "|" + rest;
}
function syndicated(a: string, b: string): boolean {
  const clean = (s: string) => s.replace(/[“「『"][^”」』"]{64,}[”」』"]/gu, "").replace(/[^\p{L}\p{N}]/gu, "");
  const x = clean(a), y = clean(b);
  const width = Math.max(480, Math.ceil(0.82 * Math.max(x.length, y.length)));
  if (sharesPassage(x, y, width, 80)) return true;
  // Scattered note markers can split an otherwise identical essay. Require
  // the same specific title, long varied bodies and high overlap on BOTH
  // sides. A shared introduction in much longer commentary is insufficient.
  if (Math.min(x.length, y.length) < width || new Set(x).size < 80 || new Set(y).size < 80) return false;
  function windows(text: string) {
    const result = new Set<string>();
    for (let i = 0; i + 16 <= text.length; i++) result.add(text.slice(i, i + 16));
    return result;
  }
  const left = windows(x), right = windows(y);
  let common = 0;
  for (const part of left) if (right.has(part)) common++;
  return common >= 400 && common >= 0.84 * Math.max(left.size, right.size);
}

// Variant scripts can break every long exact substring. Use only the
// reader-essay frame, and require different scripts throughout a long body.
// This extra folding is deliberately private to deduplication.
const scriptPairs = "們们創创貴贵銳锐紀纪趨趋開开嶄崭頁页亞亚敗败傑杰運运漲涨連连熱热犧牺幾几稱称來来業业積积備备奮奋終终欽钦顧顾給给參参細细膩腻獨独誰谁親亲蓮莲掙挣脫脱舊旧縛缚尋寻堅坚氣气覺觉婦妇麼么驗验綺绮麗丽從从養养" +
  "審审視视擬拟詞词場场斷断層层豐丰關关懷怀還还強强顯显殺杀滿满蘊蕴異异應应帶带確确機机興兴傾倾聽听態态純纯兩两罰罚貓猫壯壮證证嚴严織织狀状趙赵劊刽踐践";
const scriptMap = new Map(scriptPairs.match(/../gu)!.map(pair => [pair[0],pair[1]]));
function parallelEssay(a: Source, b: Source): boolean {
  const fold = (s: string) => comparisonText(s).replace(/\p{Script=Han}/gu, ch => scriptMap.get(ch) ?? ch);
  const frame = (title: string) => {
    const value = fold(compact(title));
    const part = /^([\p{Script=Han}]{2,4})?《([^《》]+)》:([^《》]+)$/u.exec(value);
    if (part) return { prefix: part[1], work: part[2], subtitle: part[3].replace(/[^\p{L}\p{N}]/gu,"") };
  };
  const one = frame(a.title), two = frame(b.title);
  if (one || two) {
    // A publisher may add the author's name before the quoted title.
    // Do not discard two conflicting names, or compare unrelated subtitles.
    if (!one || !two || one.work !== two.work || one.subtitle.length < 8
        || one.subtitle !== two.subtitle || (one.prefix && two.prefix && one.prefix !== two.prefix)) return false;
  } else {
    const work = (title: string) => {
      const t = comparisonText(title);
      const frames = [...t.matchAll(/《([^《》]+)》/gu)];
      if (frames.length === 1 && /读后感/u.test(t)) return frames[0][1];
    };
    const key = work(a.title);
    if (!key || key !== work(b.title)) return false;
  }
  const clean = (s: Source) => compact(s.excerpt).replaceAll(compact(s.title),"")
    .replace(/[“「『"][^”」』"]{64,}[”」』"]/gu,"").replace(/[^\p{L}\p{N}]/gu,"");
  const x = clean(a), y = clean(b), size = Math.min(x.length,y.length);
  if (size < 480 || size < 0.95*Math.max(x.length,y.length)
    || new Set(x).size < 100 || new Set(y).size < 100) return false;
  // Site labels at the start can differ. Align the ends and retain every
  // interior position so a different ending cannot hide under a shared intro.
  const left = x.slice(-size), right = y.slice(-size);
  const first = fold(left), second = fold(right);
  let shared=0, variants=0;
  for (let part=0;part<3;part++) {
    const start=Math.floor(size*part/3), end=Math.floor(size*(part+1)/3);
    let equal=0, changes=0;
    for (let i=start;i<end;i++) {
      if (first[i] !== second[i]) continue;
      equal++;
      if (left[i] !== right[i]) changes++;
    }
    if (equal < 0.90*(end-start) || changes < 5) return false;
    shared+=equal;
    variants+=changes;
  }
  return variants>=40 && shared>=0.94*size;
}


// Syndicators sometimes serve a consecutive slice. Match the end to the
// beginning, excluding a shared epigraph or a quote as the only overlap.
function consecutive(x: string, y: string) {
  if (Math.min(x.length,y.length)<450) return false;
  for (let offset=0;offset<=32;offset++) {
    const start=y.slice(offset,offset+80);
    const index=x.lastIndexOf(start);
    if (index<160 || y.length-offset-(x.length-index)<160 || !y.startsWith(x.slice(index),offset)) continue;
    const clean = x.slice(index).replace(/^[^“「『”」』]*[”」』]|[“「『"][^”」』"]*[”」』"]|[“「『][^”」』]*$/gu,"")
      .replace(/[^\p{L}\p{N}]/gu,"");
    if (clean.length>=40 && new Set(clean).size>=30) return true;
  }
  return false;
}

// A numeric suffix alone may denote a different article. Require a matching
// page marker in the headline and a distinctive work-specific subtitle.
function articlePage(source: Source) {
  const url = new URL(source.url);
  if (!/^https?:$/u.test(url.protocol) || url.search || url.hash) return;
  const path = /^(.*\/\d{5,})(?:_([2-9]|[1-9]\d))?(\.html?)$/iu.exec(url.pathname);
  if (!path) return;
  const title = compact(source.title);
  const marker = /\((\d+)\)$/u.exec(title);
  if (marker?.[1] !== path[2]) return;
  const heading = marker ? title.slice(0,-marker[0].length) : title;
  if (!syndicationKey(heading)) return;
  return { article:url.origin+path[1]+path[3], heading, page:path[2] ?? "1" };
}

// A journal abstract and a reprinted article can quote different sections.
// Require the same work, the same distinctive quoted idea in both headings
// and separated matches in the authors' prose outside quotations.
function sameStudy(abstract: Source, article: Source): boolean {
  if (!/摘要/u.test(abstract.excerpt) || !/\babstract\s*[:：]/iu.test(abstract.excerpt)) return false;
  const key = (s: Source) => {
    const h = comparisonText(compact(s.title));
    const works = [...h.matchAll(/《([^《》]+)》/gu)];
    const ideas = [...h.replace(/《[^《》]+》/gu,"").matchAll(/[“「"](\p{Script=Han}{4,18})[”」"]/gu)];
    if (works.length===1 && ideas.length===1) return works[0][1]+"|"+ideas[0][1];
  };
  const title=key(abstract);
  if (!title || title!==key(article)) return false;
  const prose = (s: Source) => comparisonText(compact(s.excerpt).replace(compact(s.title),""))
    .replace(/[“「『"][^”」』"]{14,}[”」』"]/gu," ");
  const record = prose(abstract), essay = prose(article);
  if (!/^[^。:《》]{1,40}(?:学报|期刊|杂志)(?:\([^()]{1,24}\))?[。:]摘要:/u.test(record)
      || !/abstract:[a-z]/iu.test(record) || /摘要:|abstract:/iu.test(essay)
      || !/(?:[一二三四五六七八九十]+、|引言|结语|结论|余论)/u.test(essay)) return false;
  const letters = (s: string) => s.replace(/[^\p{Script=Han}]/gu,"");
  const x = letters(record.split(/abstract:/iu,1)[0]), y = letters(essay);
  if (x.length<140 || y.length<360) return false;
  for (let i=0; i+120<=x.length; i++) {
    const first=x.slice(i,i+40);
    if (new Set(first).size<20) continue;
    const j=y.indexOf(first);
    if (j>=0 && sharesPassage(x.slice(i+100),y.slice(j+100),20,13)) return true;
  }
  return false;
}

// A renamed reprint needs the same quoted work and near-identical,
// substantial prose, not just a common introduction or a long quotation.
function renamedReview(a: Source, b: Source): boolean {
  const work = (s: Source) => {
    const titles = [...compact(s.title).matchAll(/《([^《》]+)》/gu)];
    if (titles.length===1) return titles[0][1];
  };
  const name=work(a);
  if (!name || name!==work(b)) return false;
  // Body overlap alone also matches critics using the same long quotation.
  // Require one of two asymmetric editorial changes to the same credit.
  const wrapped=(one:string,two:string)=>{
    const credit= /^(?:[^《》:]{0,16}经典回顾[|:]?)?(\p{Script=Han}{2,4}):《[^《》]+》$/u.exec(one);
    if (credit && (two===credit[1]+":《"+name+"》" || two.endsWith(credit[1]+":《"+name+"》")
        && /^[^《》:]{0,16}经典回顾/u.test(two)
        || two.includes(credit[1]+"的") && /——(?:重读|再读|评)《[^《》]+》(?:〔评论〕|【评论】)$/u.test(two))) return true;
    return one==="《"+name+"》读后感" && two.endsWith(one)
      && /^\p{Script=Han}{2,8}(?:·\p{Script=Han}{1,8}){0,2}(?:长篇|中篇|短篇)?小说$/u.test(two.slice(0,-one.length));
  };
  const h=compact(a.title), k=compact(b.title);
  if (h===k || (!wrapped(h,k) && !wrapped(k,h))) return false;
  const clean = (s: Source) => compact(s.excerpt).replace(compact(s.title),"")
    .replace(/[“「『"][^”」』"]{32,}[”」』"]/gu,"").replace(/[^\p{L}\p{N}]/gu,"");
  const x=clean(a), y=clean(b);
  const width=Math.max(600,Math.ceil(0.88*Math.max(x.length,y.length)));
  return Math.min(x.length,y.length)>=width && sharesPassage(x,y,width,100);
}

// An editorial column can add a short label, or a work and signature,
// to a plain headline. A shared title by itself is never a reason to merge.
// This alphabet is private to long cross-script comparisons.
const extraPairs = "進进術术繆缪醫医護护沒没緊紧職职區区擺摆該该蘭兰盧卢剛刚紐纽約约報报惡恶譴谴濫滥衛卫習习憤愤脅胁東东將将災灾願愿別别卻却夠够憐怜當当嘗尝況况隨随勝胜偉伟";
const columnMap = new Map([...scriptMap, ...extraPairs.match(/../gu)!.map(p => [p[0],p[1]] as const)]);
function columnReprint(a: Source, b: Source): boolean {
  const fold = (s:string) => comparisonText(s).replace(/\p{Script=Han}/gu, ch => columnMap.get(ch) ?? ch);
  const plain = /^\p{Script=Han}{7,32}$/u;
  const h = fold(compact(a.title)), k = fold(compact(b.title));
  const short = plain.test(h) ? h : plain.test(k) ? k : "";
  if (!short || new Set(short).size < 6) return false;
  const other = short === h ? k : h;
  const column = /^(?:品读经典|经典重读|名著赏析|文学评论):(\p{Script=Han}+)$/u.exec(other);
  const signed = /^《([^《》]{2,24})》:(\p{Script=Han}+)\(\p{Script=Han}{2,4}\)$/u.exec(other);
  if (other !== short && column?.[1] !== short && signed?.[2] !== short) return false;

  const prose = (s:Source) => compact(s.excerpt).replaceAll(compact(s.title),"")
    .replace(/^\p{Script=Han}{2,14}(?:报|网|频道)。/u,"")
    .replace(/[“「『"][^”」』"]{24,}[”」』"]/gu,"")
    .replace(/[^\p{L}\p{N}]/gu,"");
  const x=prose(a), y=prose(b), size=Math.min(x.length,y.length);
  if (size < 430 || size < .91*Math.max(x.length,y.length)) return false;
  const raw=x.slice(-size), copy=y.slice(-size), left=fold(raw), right=fold(copy);
  if (signed) {
    const work = signed[1].replace(/[^\p{L}\p{N}]/gu,"");
    if (work.length < 2 || !left.includes(work) || !right.includes(work)) return false;
  }
  if (new Set(left).size<120 || new Set(right).size<120) return false;
  // Same-script pairs need an explicit editorial wrapper and identical prose.
  // Otherwise require genuine script differences throughout, not local edits.
  if (raw===copy) return other!==short;
  for (let i=0; i<3; i++) {
    const start=Math.floor(size*i/3), end=Math.floor(size*(i+1)/3);
    let errors=0, variants=0;
    for (let j=start; j<end; j++) {
      if (left[j]!==right[j]) errors++;
      else if (raw[j]!==copy[j]) variants++;
    }
    if (errors > .025*(end-start) || variants < 10) return false;
  }
  return true;
}

function likelySameArticle(a: Source, b: Source): boolean {
  if (columnReprint(a,b)) return true;
  const left = articlePage(a), right = articlePage(b);
  if (left && right && left.article===right.article && left.heading===right.heading && left.page!==right.page) return true;
  if (renamedReview(a,b) || parallelEssay(a,b)) return true;
  const title = compact(a.title);
  const other = compact(b.title);
  const body = (s: Source) => compact(s.excerpt).replace(compact(s.title), "");
  const common = syndicationKey(title);
  if (common && common === syndicationKey(other) && syndicated(body(a), body(b))) return true;
  if (title === other && common && (consecutive(body(a),body(b)) || consecutive(body(b),body(a)))) return true;
  if (title !== other) {
    // A column can prepend both its label and the contributor's name.
    // Only remove that wrapper when the entire distinctive title survives.
    const wrapped = (long: string, short: string) =>
      !!readingTitle(short) && long.endsWith(short) &&
      /^【[^【】《》]{2,16}】[\p{Script=Han}]{2,4}$/u.test(long.slice(0, -short.length));
    if ((wrapped(title,other) || wrapped(other,title)) && syndicated(body(a),body(b))) return true;
    const key = readingTitle(title);
    if (!key || key !== readingTitle(other)) return false;
    const x = body(a), y = body(b);
    return sharesPassage(x, y, Math.max(480, Math.ceil(0.75 * Math.max(x.length, y.length))), 70);
  }
  if (title.length < 10) return false;
  const x = body(a), y = body(b);
  if (x === y && x.length >= 320 && new Set(x).size >= 48) return true;
  // Matching comparative headlines can carry staggered excerpts. Require
  // substantial shared prose outside block quotes, even across domains.
  if (/^《[^《》]+》(?:与|和)《[^《》]+》[:—][^《》]{8,}$/u.test(title)) {
    const prose = (v:string) => v.replace(/[“「『"][^”」』"]{60,}[”」』"]/gu, "");
    const width = Math.max(480, Math.ceil(0.66*Math.min(x.length,y.length)), Math.ceil(0.54*Math.max(x.length,y.length)));
    if (sharesPassage(prose(x),prose(y),width,100)) return true;
  }
  const keys = articleKeys(a.url);
  if (![...articleKeys(b.url)].some(key => keys.has(key))) return false;
  return sharesPassage(x, y);
}

/** Prefer a selected article to its selected abstract. Otherwise keep the
 * first eligible ID in model order. The caller retains all raw
 * sources and never fills the freed slot with an unselected source. */
export function distinctReviewIds(ids: string[], sources: Source[]): string[] {
  const byId = new Map(sources.map(s => [s.id, s]));
  const kept: Source[] = [];
  const selected = ids.map(id=>byId.get(id)).filter((s): s is Source => !!s);
  for (const source of selected) {
    if (selected.some(other=>other!==source && sameStudy(source,other))) continue;
    if (!kept.some(prev => likelySameArticle(prev, source))) kept.push(source);
  }
  return kept.map(s => s.id);
}

/** Require stronger separation for an optional second article than for
 * two ordinary model choices. Different sites alone cannot rule out syndication. */
export function independentReviewPair(primary: Source, extra: Source): boolean {
  const site = (s: Source) => new URL(s.url).hostname.replace(/^(?:(?:www|m|mobile|wap)\.)+/iu, "").replace(/\.$/u, "");
  if (site(primary) === site(extra) || sameStudy(primary,extra) || sameStudy(extra,primary) || likelySameArticle(primary, extra)) return false;
  const key = (s: string) => comparisonText(s.normalize("NFKC")).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (key(primary.title) === key(extra.title)) return false;
  // A quoted passage of the novel can legitimately appear in both reviews.
  const prose = (s: Source) => key(s.excerpt.replace(/[“「『"][^”」』"]{64,}[”」』"]/gu, " "))
    .replace(key(s.title), "");
  const a = prose(primary), b = prose(extra);
  if (!a || !b || (Math.min(a.length,b.length) >= 48 && (a.includes(b) || b.includes(a)))) return false;
  return !sharesPassage(a, b, 96, 32);
}

/** Keep the search order. Only consider screened cards in this result. Do not
 * borrow from unrelated cards or reintroduce an abstract of a selected study. */
export function reviewAlternatives(pool: Source[], selected: string[], sources: Source[]): string[] {
  const cited = sources.filter(s => selected.includes(s.id));
  if (!selected.length || cited.length !== selected.length) return [];
  const remaining = pool.filter(s => !selected.includes(s.id)
    && cited.every(primary => independentReviewPair(primary, s)));
  return distinctReviewIds(remaining.map(s => s.id), sources);
}

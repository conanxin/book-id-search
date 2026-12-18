import { publicationPanel } from "./book-web-review-foreign.js";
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

// Keep these folds local to matching whole articles. Never fold search keys.
const reprintPairs = "這这為为書书畫画張张學学腳脚誕诞話话僅仅論论徵征與与詩诗語语結结並并個个體体現现寫写戰战時时歐欧爭争虛虚無无價价毀毁類类對对種种籲吁淪沦義义處处問问題题喚唤於于雖虽討讨倫伦廣广闊阔領领筆笔風风簡简練练鋒锋鍵键達达讀读須须説说著着溫温輝辉閱阅眾众經经迴回響响實实會会複复雜杂發发濟济讓让復复費费許许勞劳繼继續续長长構构愛爱執执陰阴籠笼絕绝擁拥頭头遠远滾滚過过認认間间樣样說说後后頂顶窮穷動动慘惨諸诸順顺樂乐罷罢屬属識识懲惩導导貧贫盡尽穫获";
const reprintMap = new Map([...columnMap, ...reprintPairs.match(/../gu)!.map(p => [p[0],p[1]] as const)]);

// Match only whole, aligned script variants. Keep the extra conversions local
// to this check so they cannot change search, ranking or the displayed text.
const alignedPairs = "記记馬马劉刘譯译國国緩缓繪绘脈脉礦矿綿绵邊边盜盗紛纷煢茕數数歷历險险節节聯联舉举輕轻羅罗鬆松錯错暢畅難难歸归傳传統统徑径裡里訶诃鏡镜緣缘艱艰獷犷蠻蛮華华驚惊郵邮車车羈羁噓嘘離离譫谵調调彈弹憶忆覓觅見见聞闻紹绍敘叙觀观詼诙諧谐錄录猶犹斕斓萬万潔洁內内則则橫横韌韧荊荆聲声嘩哗鑽钻營营師师門门財财揮挥滅灭攢攒黃黄夢梦劇剧標标靈灵潑泼漢汉藝艺觸触圖图組组員员瀆渎專专僑侨飽饱贊赞揚扬聰聪優优質质壞坏殘残責责評评計计奧奥驛驿講讲採采刪删";
const alignedMap = new Map([...reprintMap, ...alignedPairs.match(/../gu)!.map(p => [p[0],p[1]] as const)]);

function alignedReprint(a: Source, b: Source): boolean {
  const h = compact(a.title), k = compact(b.title);
  const body = (s: Source) => {
    const title = compact(s.title);
    const raw = compact(s.excerpt).replace(/[|丨]/gu,"");
    const text = raw.startsWith(title) ? raw.slice(title.length).replace(/^\p{Script=Han}{2,16}。/u,"") : raw;
    return (text.startsWith(title) ? text.slice(title.length) : text)
      .replace(/\((?:[来來]源:\p{Script=Han}{2,16}|[记記]者\p{Script=Han}{2,4})\)$/u,"");
  };
  if (h === k) {
    // A signed article may be sampled on opposite sides of a page break.
    // The overlap must cross two quotations AND their intervening heading,
    // with adjacent numbered sections on either side of the seam.
    if (!syndicationKey(h) || !/作者:?\p{Script=Han}{2,4}$/u.test(h) || !/[“「][^”」]{4,16}[”」]/u.test(h)) return false;
    const joins = (x: string, y: string) => {
      const at = x.lastIndexOf(y.slice(0,60));
      const shared = x.slice(at);
      if (at < 180 || shared.length < 240 || y.length-shared.length < 180
          || !y.startsWith(shared) || new Set(shared).size < 100) return false;
      return /一是[\p{Script=Han},、]{6,24}:[“「]/u.test(x.slice(0,at))
        && /[”」]二是[\p{Script=Han},、]{6,24}:[“「]/u.test(shared)
        && /[”」]三是[\p{Script=Han},、]{6,24}:[“「]/u.test(y.slice(shared.length));
    };
    const x = body(a), y = body(b);
    return joins(x,y) || joins(y,x);
  }
  const prose = (s: Source) => body(s).replace(/[“「『"][^”」』"]{24,}(?:[”」』"]|$)/gu,"")
    .replace(/[^\p{L}\p{N}]/gu,"");
  const fold = (s: string) => s.replace(/\p{Script=Han}/gu,ch => alignedMap.get(ch) ?? ch);
  if (syndicationKey(h) && fold(h) === fold(k)) {
    const x = prose(a), y = prose(b);
    if (x.length < 480 || new Set(x).size < 120 || fold(x) !== fold(y)) return false;
    for (let part=0; part<3; part++) {
      let changes = 0;
      for (let i=Math.floor(part*x.length/3); i<Math.floor((part+1)*x.length/3); i++) {
        if (x[i] !== y[i]) changes++;
      }
      if (changes < 10) return false;
    }
    return true;
  }
  // The extended headline must preserve the whole short headline and name
  // the work that opens both articles. Require identical unquoted prose.
  const [short, full] = h.length < k.length ? [h,k] : [k,h];
  const extended = /^(\p{Script=Han}{8,32})(?:--|——)(《[^《》]{2,24}》)读后感$/u.exec(full);
  if (!extended || short.replace(/[,、]/gu,"") !== extended[1] || new Set(extended[1]).size < 6
      || !body(a).startsWith(extended[2]) || !body(b).startsWith(extended[2])) return false;
  const x = prose(a);
  return x.length >= 480 && new Set(x).size >= 120 && x === prose(b);
}

function variantReprint(a: Source, b: Source): boolean {
  if (alignedReprint(a,b)) return true;
  const h = compact(a.title), k = compact(b.title);
  if (h === k) return false;
  const prose = (s: Source) => {
    const heading = compact(s.title);
    const raw = compact(s.excerpt).replace(/[|丨]/gu,"");
    const body = raw.startsWith(heading) ? raw.slice(heading.length).replace(/^\p{Script=Han}{2,16}。/u,"") : raw;
    return body.replace(/本文为我原创,未经授权禁止转载$/u,"")
      .replace(/[“「『"][^”」』"]{24,}(?:[”」』"]|$)/gu,"")
      .replace(/[^\p{L}\p{N}]/gu,"");
  };
  const fold = (s: string) => s.replace(/\p{Script=Han}/gu,ch => reprintMap.get(ch) ?? ch);
  if (fold(h) === fold(k) && syndicationKey(h)) {
    const x = prose(a), y = prose(b);
    if (x.length !== y.length || x.length < 380 || new Set(x).size < 120 || new Set(y).size < 120) return false;
    const left = fold(x), right = fold(y);
    // Require real script changes throughout, allowing isolated localizations.
    for (let part=0; part<3; part++) {
      let variants=0, errors=0;
      for (let i=Math.floor(part*x.length/3); i<Math.floor((part+1)*x.length/3); i++) {
        if (left[i] !== right[i]) errors++;
        else if (x[i] !== y[i]) variants++;
      }
      if (variants < 10 || errors > 2) return false;
    }
    return true;
  }

  const [plain, extended] = h.length < k.length ? [a,b] : [b,a];
  const title = compact(plain.title), full = compact(extended.title);
  if (syndicationKey(title) && full.toLowerCase() === title.toLowerCase()+".docx") {
    // A manuscript mirror repeats the title before the structured abstract.
    const x = prose(plain), y = prose(extended);
    const heading = title.replace(/[^\p{L}\p{N}]/gu,"");
    return x.length >= 420 && new Set(x).size >= 120 && /^摘要.{40,180}关键词.{2,60}引言.{240,}/u.test(x)
      && y.slice(0,heading.length+x.length+64).includes(heading+x);
  }
  if (/^《[^《》]+》:[^《》]{8,}$/u.test(title) && full.endsWith(title)) {
    const label = full.slice(0,-title.length);
    if (!/^\p{Script=Han}{2,12}$/u.test(label) || !compact(extended.excerpt).startsWith(label+"|"+title)) return false;
    const x = prose(plain);
    return x.length >= 600 && new Set(x).size >= 140 && x === prose(extended);
  }

  // A newspaper and a longer version can show opposite ends of one essay.
  // Require matching book metadata and ordered matches across the seam.
  if (!/^\p{Script=Han}{8,30}$/u.test(title) || !full.startsWith(title)) return false;
  const edition = /^——(《[^《》]+》)\([^()]{1,14}版\)书评$/u.exec(full.slice(title.length));
  if (!edition || !compact(plain.excerpt).includes(title+edition[1])) return false;
  const x = prose(extended), y = prose(plain);
  const start = y.lastIndexOf(x.slice(0,24)), end = x.indexOf(y.slice(-48));
  if (start < 160 || end < 160 || x.length-end < 208 || y.length-start < 220) return false;
  const overlap = y.slice(start);
  if (new Set(overlap).size < 100) return false;
  let at=0, matched=0;
  for (let i=0; i+12<=overlap.length; i+=12) {
    const next = x.indexOf(overlap.slice(i,i+12),at);
    if (next < 0 || next+12 > end+48) continue;
    at=next+12;
    matched+=12;
  }
  return matched >= 0.7*overlap.length;
}

// An editor can change the headline or trim a column. Compare distinctive
// prose, not a quoted extract or the title of the book alone.
function sharedEssay(a: Source, b: Source) {
  if (a.excerpt.length < 450 || b.excerpt.length < 450) return false;
  const key = (s: string) => comparisonText(compact(s)).replace(/[^\p{L}\p{N}]/gu, "");
  const prose = (s: Source) => key(s.excerpt.replace(/[“「『"][^”」』"]{24,}[”」』"]/gu, " ")).replace(key(s.title), "");
  const x = key(a.title), y = key(b.title);
  const sameColumn = Math.min(x.length, y.length) >= 7 && (x.endsWith(y) || y.endsWith(x))
    && !/[《》]|读后感|笔记|摘录|书摘/u.test(a.title + b.title);
  const work = a.excerpt.match(/读了\p{Script=Han}{2,5}的《[^《》]{2,16}》/u)?.[0];
  if (sameColumn && work && b.excerpt.includes(work)) {
    const u = prose(a), v = prose(b);
    const pos = key(work);
    if (u.includes(pos) && v.includes(pos) && sharesPassage(u, v, 70, 40)
        && sharesPassage(u.slice(0, 200), v.slice(0, 200), 36, 23)) return true;
  }
  const placements = (s: string): string[] => s.match(/(?:编|收)入了?《[^《》]{2,16}集》/gu) ?? [];
  const refs = placements(a.excerpt);
  if (refs.length < 2 || !placements(b.excerpt).some(ref => refs.includes(ref))) return false;
  const u = prose(a), v = prose(b);
  return sharesPassage(u, v, Math.max(480, Math.ceil(0.78 * Math.max(u.length, v.length))), 115);
}

// A second heading followed by a fresh introduction in the middle of
// another essay signals a compilation. Leave its original card accessible.
function restartedReview(s: Source) {
  const body = comparisonText(s.excerpt.normalize("NFKC"));
  const work = comparisonText(s.title).match(/《(\p{Script=Han}{2,18})》/u)?.[1];
  if (!work) return false;
  const restart = new RegExp("[。!?] +" + work + "(?:读后感|读书心得|书评) +《" + work + "》", "u");
  const match = restart.exec(body);
  return !!match && match.index >= 40 && /最近我|我有幸|我读完|读了这本/u.test(body.slice(match.index, match.index + 110));
}

// A site can truncate its page heading just before the subtitle. The
// excerpt must restore the complete title as its own heading. Confirm
// author and work in BOTH passages, independently of that heading.
function restoredSubtitle(a: Source, b: Source): boolean {
  const h = compact(a.title), k = compact(b.title);
  if (!/^\p{Script=Han}{9,28}$/u.test(h) || new Set(h).size < 8 || !k.startsWith(h)) return false;
  const sub = /^——(?:评|读|重读)(\p{Script=Han}{2,4})的《([^《》]{2,16})》$/u.exec(k.slice(h.length));
  const short = compact(a.excerpt), full = compact(b.excerpt);
  if (!sub) {
    // Newspaper and e-paper snippets may cover consecutive portions of
    // one column. Verify the imprint, restored heading and exact seam.
    const link = /^——(?:评|读|重读)(\p{Script=Han}{2,4})《([^《》]{2,16})》$/u.exec(k.slice(h.length));
    const imprint = /^\p{Script=Han}{2,12}。/u.exec(short.slice(h.length))?.[0];
    if (!link || !imprint || !short.startsWith(h + imprint + k) || !full.startsWith(k + imprint)) return false;
    const left = short.slice(h.length + imprint.length + k.length), right = full.slice(k.length + imprint.length);
    if (!left.includes("《" + link[2] + "》") || [left, right].some(text => text.length < 450
        || new Set(text).size < 100 || text.split(link[1]).length < 3
        || /内容简介|书目推荐|相关链接|推荐阅读|作品列表|书评汇总|ISBN|购买|定价/iu.test(text))) return false;
    const seam = left.lastIndexOf(right.slice(0, 120));
    return seam >= 160 && right.startsWith(left.slice(seam)) && consecutive(left, right);
  }
  const start = short.slice(h.length).replace(/^\p{Script=Han}{2,12}。/u, "");
  if (!short.startsWith(h) || !start.startsWith(k) || !full.startsWith(k)) return false;
  return [start, full].every(text => {
    const body = text.slice(k.length).replace(/[“「『"][^”」』"]{12,}[”」』"]/gu, "");
    return body.length >= 400 && new Set(body).size >= 100
      && !/目录|内容简介|相关链接|推荐阅读|作者简介|作品列表|点击阅读|书评汇总|转载自/u.test(body)
      && body.split(sub[1]).length >= 3 && body.includes("《" + sub[2] + "》");
  });
}

// A newspaper may move the writer and book to the other side of a
// distinctive subtitle. Require the entire credit and matching prose.
function reframedColumn(a: Source, b: Source): boolean {
  const clean = (s: string) => compact(s).replace(/[|丨]/gu, "");
  const x = clean(a.title), y = clean(b.title);
  if (x === y) return false;
  const column = /^([^《》:]{8,32})——(?:读|评)(\p{Script=Han}{2,4})《([^《》]{2,18})》$/u.exec(x);
  const label = /^“[^“”《》]{2,12}”阅读计划([^《》]{8,32}——《[^《》]{2,18}》读后感)$/u.exec(x);
  if (!(column && y === column[2]+"《"+column[3]+"》:"+column[1]) && label?.[1] !== y) return false;
  const body = (s: Source) => {
    const raw = clean(s.excerpt), h = clean(s.title);
    return raw.startsWith(h) ? raw.slice(h.length).replace(/^\p{Script=Han}{2,12}。/u, "") : "";
  };
  return syndicated(body(a), body(b));
}

// An author can revise an essay years later. Keep both source cards, but
// don't count them as independent readings or promise interchangeable text.
function revisedCollection(a: Source, b: Source): boolean {
  const one = compact(a.title), two = compact(b.title);
  const label = /^(\p{Script=Han}{2,12})\|?我正在读的一本书$/u.exec(one);
  if (!label || !two.includes("散文集《"+label[1]+"》")) return false;
  const match = /(?:^|[·|])(\p{Script=Han}{2,4}?)(\p{Script=Han}{6,16})读(\p{Script=Han}{2,4})散文集《/u.exec(two);
  if (!match) return false;
  const left = compact(a.excerpt), right = compact(b.excerpt);
  if (!left.includes(match[2]) || !left.includes(match[3]) || !left.includes("散文集《"+label[1]+"》")) return false;
  const windows = (s: string) => {
    const t = s.replace(/[“「『"][^”」』"]{18,}[”」』"]/gu, "").replace(/[^\p{L}\p{N}]/gu, "");
    const grams = new Set<string>();
    for (let i=0; i+12<=t.length; i++) grams.add(t.slice(i,i+12));
    return grams;
  };
  const p=windows(left), q=windows(right);
  return p.size>=500 && q.size>=500 && [...p].filter(x=>q.has(x)).length>=200;
}

function sameReviewCopy(a: Source, b: Source) {
  return reframedColumn(a,b) || reframedColumn(b,a)
    || restoredSubtitle(a,b) || restoredSubtitle(b,a) || variantReprint(a,b)
    || columnReprint(a,b) || sharedEssay(a,b);
}


// Keep strong reprint evidence separate from independent recommendations.
// The link points to an existing card. It never requests the page here.
export function reviewCopies(selected: string[], sources: Source[]) {
  const copies: {sourceId:string;copyId:string}[] = [];
  const used = new Set(selected);
  const site = (s:Source) => new URL(s.url).hostname.replace(/^(?:(?:www|m|mobile|wap)\.)+/iu, "");
  for (const sourceId of selected) {
    const primary=sources.find(s=>s.id===sourceId);
    if (!primary) continue;
    for (const other of sources) {
      if (used.has(other.id) || publicationPanel(other.title,other.excerpt) || site(primary)===site(other)
          || /(?:百科|配送范围|商品详情|加入购物车|购买本书|立即购买|好评率|图书来源)/u.test(other.title+" "+other.excerpt)) continue;
      if (sameReviewCopy(primary,other)) {
        copies.push({sourceId,copyId:other.id});
        used.add(other.id);
      }
    }
  }
  return copies;
}

function likelySameArticle(a: Source, b: Source): boolean {
  if (sameReviewCopy(a,b) || revisedCollection(a,b) || revisedCollection(b,a)) return true;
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
  const remaining = pool.filter(s => !selected.includes(s.id) && !restartedReview(s)
    && cited.every(primary => independentReviewPair(primary, s)));
  return distinctReviewIds(remaining.map(s => s.id), sources);
}

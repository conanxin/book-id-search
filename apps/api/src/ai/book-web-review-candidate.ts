import { columnReading } from "./book-web-review-column.js";
import { focusedSection } from "./book-web-review-focus.js";
import { foreignEssay } from "./book-web-review-foreign-essay.js";
import { periodicalReading } from "./book-web-review-periodical.js";
import { essayReading } from "./book-web-review-essay.js";
import { publicationPanel, foreignReading, ambiguousByline } from "./book-web-review-foreign.js";
import { twainReading } from "./book-web-review-twain.js";
import { attributedStudy } from "./book-web-review-studies.js";
import { scopedReview } from "./book-web-review-titles.js";
import { relatedReview } from "./book-web-review-relation.js";
import { linkedReading } from "./book-web-review-concordance.js";
import { quotedCommentator } from "./book-web-review-quotation.js";
import { creditedReading } from "./book-web-review-context.js";
import { alignedWorkTitle, comparisonText } from "./book-web-review-forms.js";
import { workForms, pairedCredit, narrativeCredit, declaredWriter, attributedSurname, framedYear } from "./book-web-review-identity.js";
import { criticalReading, interpretedWork, literaryReading } from "./book-web-review-argument.js";
import { deriveBookWebSourceClues, type BookWebSourceClues } from "./book-web-source-clues.js";

type Book = { title: string; author: string; isbn: string };
type Source = { title: string; excerpt: string; truncated?: boolean };
type Cut = { title?: boolean; excerpt?: boolean };

export interface BookReviewCandidateEvidence {
  linkedReading?: true;
  work: {
    titleForm: "full" | "alias" | "main_title" | "not_seen";
    authorTextSeen: boolean;
    titleAmbiguous: boolean;
  };
  genre: { reviewTextSeen: boolean; nonReviewTextSeen: boolean };
  edition: { isbnText: BookWebSourceClues["isbn"] };
  eligible: boolean;
}

// Disallow a competing explicit attribution for the same Chinese title.
// The catalog author may only have appeared as a reviewer or in a comparison.
function competingCredit(heading: string, excerpt: string, credits: AuthorHint[]): boolean {
  // An unseen co-credit cannot turn a quoted critic into the author.
  // Don't infer roles from name endings (e.g. 图), or discard a visible coauthor.
  if (credits.length > 1 && credits.every(c => !c.fromMetadata && /^[\p{Script=Han}]{2,5}$/u.test(c.text))) {
    const visible = credits.filter(c => heading.includes(c.text) || excerpt.includes(c.text));
    if (visible.length === 1) return competingCredit(heading, excerpt, visible);
  }
  const credit = credits[0];
  if (credits.length !== 1 || credit.fromMetadata || !/^[\p{Script=Han}]{2,4}$/u.test(credit.text)) return false;
  const explicit = /(?:^|[\s:。!?;,—-])(?:作者|作家|诗人|原著作者|小说家)\s*:?\s*([\p{Script=Han}]{2,4}?)(?:的|著|所著|创作的|的小说)?《》|《》(?:的作者是|原著作者:|作者:)\s*([\p{Script=Han}]{2,4})(?=$|[\s:。!?;,—-])/gu;
  for (const m of (heading + "\n" + excerpt).matchAll(explicit)) {
    const name = m[1] ?? m[2];
    if (!name || /^(?:通过|借助|借用|结合|评价|所说|读过|分析|提到|重读|介绍|围绕|从|认为|针对|评论|点评|笔下|曾在|选择|阅读|谈到|阐释|解读|引用|讨论|对比)$/u.test(name)) continue;
    if (name !== credit.text && !name.endsWith(credit.text)) return true;
  }
  // Here 《》 masks this work, while every other quoted title keeps its name.
  // Reject a borrowed name only when *all* occurrences visibly credit other
  // works and a competing name is linked to this one. Keep literal clues.
  const text = heading + "\n" + excerpt;
  // Every occurrence must be accounted for. A separate authorship
  // credit survives even if the writer also criticized another argument.
  // A different writer is explicitly attached to the reviewed work.
  // An analogy with the catalog writer's characters is not a second credit.
  const byline = /(?:^|[—–\s:])(?:重读|再读|读|评|论)([\p{Script=Han}]{2,4})《》/u.exec(heading);
  if (byline && byline[1] !== credit.text && !byline[1].endsWith(credit.text)) {
    const comparison = new RegExp(credit.text + "笔下(?:的)?[^。!?;《》]{1,20}[,，]?在(?:这|该|本)(?:部|本)?(?:小说|作品|书|剧作)中", "gu");
    if (text.includes(credit.text) && !text.replace(comparison," ").includes(credit.text)) return true;
  }
  const criticism = "(?:批判|批评|驳斥|质疑|反驳)";
  const modifier = "(?:严厉|尖锐|公开|强烈|严肃)?";
  const end = "(?=$|[\\s。!?,;、])";
  const passive = "(?:遭到|受到|遭受)(?:了|过)?" + credit.text + "的" + modifier + criticism;
  const active = credit.text + "(?:曾经|曾)?" + modifier + criticism + "了?(?:这一?|这种|该)(?:主张|观点|说法|论调)";
  const critic = new RegExp("(?:" + passive + "|" + active + ")" + end, "gu");
  // The empty brackets denote the current work. Quoting a different work
  // or drawing an analogy with a character is not an attribution here.
  const allusion = new RegExp("(?:(?:引用|借用|援引|套用)(?:了)?\\s*" + credit.text +
    "(?=(?:先生|女士)?(?:在|的(?:小说|作品)?)?\\s*《[^《》]{1,80}》)|(?:近似|类似|仿佛|如同|酷似|犹如|就像)(?:于)?\\s*" +
    credit.text + "(?=笔下(?:的)?))", "gu");
  const remaining = text.replace(critic, " ").replace(allusion, " ");
  if (text.includes(credit.text) && (!remaining.includes(credit.text) || quotedCommentator(remaining, credit.text))) return true;
  const otherWork = new RegExp(credit.text + "(?=(?:的(?:长篇小说|小说|作品)?|所著|著)\\s*《[^《》]{1,80}》)", "gu");
  if (text.includes(credit.text) && !text.replace(otherWork, " ").includes(credit.text)) {
    const linked = /(?:^|[\s:。!?,;、—》-])(?:而|但|与|如|像|反观|再看|作家|作者)?([\p{Script=Han}]{2,4}?)(?:的(?:长篇小说|小说|作品)?|所著|著)\s*《》/gu;
    for (const [, name] of text.matchAll(linked)) {
      if (!name.endsWith(credit.text)
        && !/我的|自己|笔下|眼中|心中|故乡|读者|我们|时代|记忆|属于|关于|不同|书写|小说|文学|经典|阅读|再版|重读|推荐|喜欢|谈论|所说|这本|这部|难忘|独特|熟悉|版本/u.test(name)) return true;
    }
  }
  const named = /^(?:重读|再读|评|读|论)?([\p{Script=Han}]{2,4}?)(?:的|所著|著)《》/u.exec(heading);
  return !!named && named[1] !== credit.text && !named[1].endsWith(credit.text)
    && !/我的|笔下|眼中|心中|故乡|读者|时代|记忆|属于|关于|不同|书写|小说|文学|经典|阅读|再版|重读/u.test(named[1]);
}

/** Text cues for a work-level candidate, never a verified review or edition.
 * Uses only the cleaned visible title/excerpt. No site reputation, URL inference,
 * invented aliases, transliteration, or model-generated classification. */
function normalized(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}
function titleText(value: string): string {
  return normalized(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function catalogTitle(value: string): string {
  // Imported records can serialize a title/subtitle boundary with two spaces.
  // Treat it as a hint, never as permission for an arbitrary word prefix.
  const raw = value.trim(), parts = raw.split(/ {2,}/u);
  const main = parts[0] ?? "";
  const substantive = titleText(main).split(" ").filter(word => !/^(?:a|an|the|of|and|in|on|to|for)$/u.test(word));
  const usable = /^[\p{Script=Han}\p{N}]{2,}$/u.test(main) || substantive.length >= 2;
  return parts.length === 2 && usable && !/[:：]/u.test(main) ? main + ": " + parts[1] : raw;
}
function mainTitle(value: string): string {
  return value.split(/[:：]/u, 1)[0].trim();
}
function titleForm(candidate: string, target: string): BookReviewCandidateEvidence["work"]["titleForm"] {
  if (titleText(candidate) === titleText(target) && titleText(target)) return "full";
  if (/[:：]/u.test(candidate) && /[:：]/u.test(target)) return "not_seen";
  const main = titleText(mainTitle(target));
  // A subtitle is an explicit colon-delimited form, not arbitrary prefix matching.
  return main.length >= 2 && main === titleText(mainTitle(candidate)) ? "main_title" : "not_seen";
}
function wholeText(haystack: string, needle: string): boolean {
  if (!needle) return false;
  let start = 0;
  while (start <= haystack.length - needle.length) {
    const at = haystack.indexOf(needle, start);
    if (at < 0) return false;
    const before = haystack[at - 1] ?? "", after = haystack[at + needle.length] ?? "";
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return true;
    start = at + 1;
  }
  return false;
}
function headlineTitle(source: string, target: string) {
  const quoted: string[] = [];
  let open = -1;
  const unclear = { titleForm: "not_seen" as const, titleAmbiguous: true };
  for (let index = 0; index < source.length; index++) {
    if (source[index] === "《") {
      if (open >= 0) return unclear;
      open = index;
    } else if (source[index] === "》") {
      if (open < 0 || index === open + 1) return unclear;
      quoted.push(source.slice(open + 1, index));
      open = -1;
    }
  }
  if (open >= 0) return unclear;
  if (quoted.length) {
    const forms = quoted.map(value => titleForm(value, target));
    return { titleForm: forms.includes("full") ? "full" as const
      : forms.includes("main_title") ? "main_title" as const : "not_seen" as const,
    titleAmbiguous: new Set(quoted.map(titleText)).size > 1 };
  }
  const headline = titleText(source);
  if (wholeText(headline, titleText(target))) return { titleForm: "full" as const, titleAmbiguous: false };
  const unframed = normalized(source)
    .replace(/^(?:book review|review|书评|書評)\s*[:：]\s*/iu, "")
    .replace(/\s*[:：|—–-]\s*(?:book review|review|书评|書評|读后感|讀後感)\s*$/iu, "");
  if (/[:：]/u.test(target) && /[:：]/u.test(unframed)) return unclear;
  const main = titleText(mainTitle(target));
  return { titleForm: main.length >= 2 && wholeText(headline, main) ? "main_title" as const : "not_seen" as const,
    titleAmbiguous: false };
}
function initialSpacing(value: string): string {
  return value.replace(/\b(\p{L})\.(?=\p{L})/gu, "$1. ");
}
function framedSpacedTitle(source: string, target: string): boolean {
  if (source.includes("《")) return true; // headlineTitle already checked complete brackets and subtitle conflicts.
  const main = titleText(mainTitle(target));
  const framed = titleText(normalized(source)
    .replace(/^(?:book review|review)(?:\s+of\b|\s*[:：])\s*/iu, "")
    .replace(/\s*[:：|—–-]\s*(?:book review|review|书评|書評|读后感|讀後感)\s*$/iu, ""));
  return framed === main || framed.startsWith(main + " by ");
}
type AuthorHint = { text: string; fromMetadata: boolean; countryTagRemoved?: boolean; country?: string };
function explicitMetadataAuthors(value: string): string[] | null {
  // Some imported English records spill subtitle, author, publisher and year
  // into author. Accept only a bounded publisher/year suffix, never arbitrary
  // comma fragments or inferred names from the source page.
  const parts = value.normalize("NFKC").trim().replace(/,+$/u, "").split(",").map(part => part.trim());
  if (parts.length < 3 || !/^(?:1[5-9]\d{2}|20\d{2})$/u.test(parts.at(-1) ?? "")
    || !/\b(?:press|publishing|publishers?|books|house|business)\b/iu.test(parts.at(-2) ?? "")) return null;
  const credit = parts.at(-3) ?? "";
  if (/\b(?:editor|edited|translator|translated)\b/iu.test(credit)) return [];
  const names = credit.split(/\s+(?:and|&)\s+/iu).map(name => initialSpacing(name).trim());
  const nameShape = (name: string) => name.length <= 100
    && /^[\p{Script=Latin}\p{M}][\p{Script=Latin}\p{M}.'’ -]+$/u.test(name)
    && name.split(/\s+/u).length >= 2 && name.split(/\s+/u).length <= 6
    && !/\b(?:the|of|for|in|on|with|from|by|and|edition|volume|press|publishing|publisher|books|house|business)\b/iu.test(name);
  const preceding = parts.at(-4) ?? "";
  // A neighboring name-shaped fragment may be a lost surname, coauthor or
  // place. Do not silently discard it to manufacture a shorter responsibility.
  if (preceding && (nameShape(preceding) || /^[\p{Script=Latin}\p{M}.'’-]+$/u.test(preceding))) return [];
  // Validate each named responsibility, but require the complete joint credit
  // in the page. A single coauthor or surname is not a replacement anchor.
  return names.length > 0 && names.length <= 4 && names.every(nameShape) ? [initialSpacing(credit)] : [];
}
// A leading empty responsibility field followed only by publishing details
// is not an author, even if a copied catalog line repeats the entire string.
function catalogCredit(part: string, comparison: boolean): AuthorHint {
  const credit = part.normalize("NFKC").replace(/^(?:作者|著者)\s*:\s*/u, "").trim()
    .replace(/^〔([^〔〕]+)〕/u, "($1)");
  if (/^,.*,\s*(?:1[5-9]\d{2}|20\d{2})\s*,*$/u.test(credit)) return { text: "", fromMetadata: false };
  // A country tag may precede a Chinese name in an explicit author credit.
  // Do not unwrap arbitrary parentheses, role descriptions, or initials.
  const responsibility = comparison ? credit.replace(/原著$/u, "著") : credit;
  const named = (comparison && /^\((?:哥伦|哥倫|哥伦比亚|哥倫比亞|阿根廷|巴西|智利|墨西哥|葡萄牙|爱尔兰|愛爾蘭)\)\s*([\p{Script=Han}]{1,8}(?:·[\p{Script=Han}]{1,8}){1,3})\s*著$/u.exec(responsibility))
    // Long country tags are comparison-only. Keep the original discovery
    // query and the displayed catalog credit, including the parentheses.
    || (comparison && /^\((?:[苏蘇][联聯]|俄国|俄罗斯|法国|德国|日本|奥地利|意大利|西班牙|荷[兰蘭]|瑞士|加拿大|澳大利[亚亞])\)\s*([\p{Script=Han}]{2,4}|[\p{Script=Han}]{1,8}(?:·[\p{Script=Han}]{1,8}){1,3})\s*著$/u.exec(responsibility))
    || /^\((?:美|英|法|德|日|俄|意|加|澳|西|荷|瑞|苏|蘇|奥|奧|印度|美国|英國|英国|美國)\)\s*([\p{Script=Han}]{2,4}|[\p{Script=Han}]{1,8}(?:·[\p{Script=Han}]{1,8}){1,3})\s*著$/u.exec(responsibility);
  if (named && !/[编編译譯校注述]/u.test(named[1])) return { text: named[1], fromMetadata: false, countryTagRemoved: true, country: responsibility.slice(1,responsibility.indexOf(")")) };
  return { text: credit.replace(/\s*(?:编著|編著|著)\s*$/u, "").trim(), fromMetadata: false };
}
function authors(value: string, comparison = false): AuthorHint[] {
  // Explicit responsibility segments only. Editors/translators do not become
  // authors just because their name appears on a catalog record.
  const parts = value.split(/[;；]/u).map(part => part.trim()).filter(Boolean);
  const hasWriter = parts.some(part => /(?:[^译譯]著|[撰作])$/u.test(part) || /^(?:作者|著者)\s*[:：]/u.test(part));
  return parts
    // An explicit adaptation credit is not a second writer of the original.
    // Keep the discovery query unchanged and never discard a coauthor.
    .filter(part => !comparison || !hasWriter || !/^[\p{Script=Han}]{2,8}改写$/u.test(part))
    // In a mixed credit prefer explicit writers. Never strip a final 书
    // from an unmarked name such as 钱钟书 or from a coauthor marked 著.
    .filter(part => !hasWriter || !/[\p{Script=Han}]{2,}\s*[书書]$/u.test(part) || /^(?:作者|著者)\s*[:：]/u.test(part))
    .filter(part => !/(?:校勘|校注|校訂|校订|校点|校點|点校|點校|整理|注释|註釋|译著|譯著|编译|編譯|书法|書法|书写|書寫|插图|插圖|绘|繪|绘画|繪畫|编|編|注|註|illustrator|calligrapher)\s*$/iu.test(part)
      && !/^(?:校勘|校注|点校|點校|书法|書法|书写|書寫|插图|插圖|绘者|繪者)\s*[:：]/u.test(part)
      && !/^(?:illustrated|annotated)\s+by\b/iu.test(part))
    .filter(part => !/(?:主编|主編|编者|編者|编辑|編輯|译|譯|editor|translator)\s*[)）]?\s*$/iu.test(part)
      && !/^(?:主编|主編|编者|編者|编辑|編輯|译者|譯者)\s*[:：]/u.test(part)
      && !/^(?:edited|translated)\s+by\b/iu.test(part))
    .flatMap(part => {
      const metadata = explicitMetadataAuthors(part);
      return metadata === null ? [catalogCredit(part, comparison)]
        : metadata.map(text => ({ text, fromMetadata: true }));
    }).filter(hint => !!hint.text);
}

/** Search hints only. Never fragment a long or ambiguous credit, or put
 * publisher/year spillover back into a work-level query. */
export function reviewSearchAuthor(value: string): string {
  if (value.length > 300) return "";
  const names = authors(value).map(hint => hint.text);
  if (!names.length || names.some(name => /[,，:：\n]|https?:|\b(?:press|publishing|publishers?)\b/iu.test(name))) return "";
  const joined = [...new Set(names)].join("；");
  return joined.length <= 300 ? joined : "";
}

// Only for comparing a complete personal name. Keep punctuation in public
// source clues, catalog text and discovery requests exactly as received.
function nameDots(value: string): string {
  return value.replace(/ ?[·•・] ?/gu, "·");
}

function visiblePersonalName(source: Source, name: string, cuts: Cut): boolean {
  // The derived name contains only Han characters and literal middle dots. Avoid shortening a longer
  // personal name, or counting an attributed translator or reviewer as author.
  const dotted = name.includes("·");
  // Only the validated country-tagged and dotted forms reach this path.
  const occurrence = new RegExp(name, "gu");
  for (const key of ["title", "excerpt"] as const) {
    const field = normalized(source[key]);
    const text = dotted ? nameDots(field) : field;
    for (const match of text.matchAll(occurrence)) {
      const left = text.slice(0, match.index), right = text.slice(match.index + name.length);
      if (dotted && (/[\p{Script=Latin}\p{N}\p{M}_]$/u.test(left)
        || /^[\p{Script=Latin}\p{N}\p{M}_]/u.test(right))) continue;
      if ((cuts[key] && !right) || /[·•・]$/u.test(left) || /^[·•・]/u.test(right) || /(?:评论者|評論者|书评作者|書評作者|翻译|翻譯|书评人|書評人|译者|譯者|撰文|主编|主編|评者|評者)\s*[:：]?\s*$/u.test(left)
        || /^\s*(?:译|譯|翻译|翻譯|编译|編譯|主编|主編|评介|評介|撰文|书评人|書評人)/u.test(right)) continue;
      if (/\p{Script=Han}$/u.test(left) && !(dotted && /(?:读了|品读了|读过|作家之一的|小说家|小說家|人类学家|人類學家|社会学家|社會學家|哲学家|哲學家|文学家|文學家|心理学家|心理學家|经济学家|經濟學家|诗人|詩人)$/u.test(left))
        && !/(?:作者|作家|学者|學者|史家|教授|先生|所著|历史学家|歷史學家|读|讀|评|評|对|對|由|在|与|與|从|從|关于|關於)$/u.test(left)) continue;
      if (dotted && /^(?:是|受(?:到|命|邀|[\p{Script=Han}]{0,18}(?:任命|委托|委託))|写道|寫道|所写|所寫|创作|創作|于\d|於\d|提出|指出|所作|所著)/u.test(right)) return true;
      if (!/^\p{Script=Han}/u.test(right) || /^(?:的|著|所著|撰写|撰寫|在|以|用|将|將|把|笔下|筆下|先生|教授|认为|認為|通过|通過|围绕|圍繞|这本|這本)/u.test(right)) return true;
    }
  }
  return false;
}
function attributedMetadataAuthor(source: Source, target: string, author: string, cuts: Cut): boolean {
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const credit = escape(normalized(initialSpacing(author))), main = escape(normalized(mainTitle(target)));
  const mainPattern = new RegExp("(?<![\\p{L}\\p{N}])" + main + "(?![\\p{L}\\p{N}])", "gu");
  const possessive = new RegExp("(?<![\\p{L}\\p{N}])" + credit + "['’]s\\s+[\"“'《]?" + main + "(?![\\p{L}\\p{N}])", "gu");
  const byCredit = new RegExp("\\bby\\s+" + credit + "(?![\\p{L}\\p{N}])", "gu");
  for (const key of ["title", "excerpt"] as const) {
    const text = normalized(initialSpacing(source[key]));
    if ([...text.matchAll(possessive)].some(match => !cuts[key] || match.index + match[0].length < text.length)) return true;
    for (const match of text.matchAll(byCredit)) {
      if (cuts[key] && match.index + match[0].length === text.length) continue;
      const before = text.slice(0, match.index);
      const title = [...before.matchAll(mainPattern)].at(-1);
      if (!title) continue;
      const tail = before.slice(title.index + title[0].length).trim().replace(/^["'”’》]+|["'”’》]+$/gu, "").trim();
      // The name must be attached to the work's title, optionally through an
      // explicit subtitle. A page byline or a place merely occurring is not enough.
      if (!tail || (tail.length <= 180 && /^[:：—–-]/u.test(tail)
        && !/[.!?。！？]/u.test(tail)
        && !/\b(?:review|reviewed|article|post|foreword|preface|afterword|introduction|edited|translated|published|printed|distributed|written)\b/iu.test(tail))) return true;
    }
  }
  return false;
}
function withoutTargetTitle(value: string, target: string, exact = false): string {
  let text = normalized(value).replace(/《([^《》\r\n]+)》/gu, (whole: string, inner: string) =>
    (exact ? titleForm(inner, target) !== "full" : titleForm(inner, target) === "not_seen") ? whole : "《》");
  // Mask book-name words before genre checks: Interview with the Vampire is
  // a title, and the words "interview" or "review" in it are not page genres.
  for (const form of [normalized(target), normalized(mainTitle(target))]) {
    if (form.length < 2) continue;
    const escaped = titleText(form).split(" ").join("[^\\p{L}\\p{N}]+");
    text = text.replace(new RegExp("(?<![\\p{L}\\p{N}])" + escaped + "(?![\\p{L}\\p{N}])", "gu"), " ");
  }
  return text;
}

function reviewCue(pattern: RegExp, text: string, cut: boolean): boolean {
  return [...text.matchAll(new RegExp(pattern.source, pattern.flags + "g"))]
    .some(match => !cut || match.index + match[0].length < text.length);
}

/** Section combinations describe a page's function more reliably than one
 * word such as "推荐" or "评分". Keep single mentions in signed essays usable.
 * The input is already NFKC-normalized, with the work title masked. */
function editionListing(heading: string, excerpt: string): boolean {
  const listing = /包邮|免邮/u.test(heading) || /图书品相|品相说明/u.test(excerpt);
  if (listing && /出版社(?:\s*:|\s+)/u.test(excerpt) && /isbn\s*:?\s*\d/u.test(excerpt)
    && /图文详情|(?:装帧|开本|页数)(?:\s*:|\s+)/u.test(excerpt)) return true;
  return /解读点评|导读版/u.test(heading) && excerpt.includes("词条统计")
    && /最近更新|概述图册|导读与教学应用/u.test(excerpt);
}

function collectionLayout(text: string): boolean {
  const synopsis = /(?:内容|內容|图书|圖書|作品|本书|本書)简[介述]|(?:內容|圖書|作品|本書)簡[介述]|\b(?:book description|about the book|synopsis)\b/u.test(text);
  const biography = /(?:作者|著者)(?:简介|簡介|介绍|介紹)|\babout the author\b/u.test(text);
  const recommendations = /推荐理由|推薦理由|推荐语|推薦語|名家推荐|名家推薦|编辑推荐|編輯推薦|课程荐书|課程薦書|精彩书评|精彩書評|\b(?:editorial reviews|endorsements|advance praise|praise for the book)\b/u.test(text);
  const score = /(?:评分|評分|星级|星級)\s*:?\s*\d(?:\.\d+)?|\b\d(?:\.\d+)? (?:out of 5|stars)\b/u.test(text);
  const reviewCount = /(?:书评|書評|短评|短評)\s*[:(]?\s*\d+(?:\s*[)条條篇个個]|\s|$)|\d+\s*(?:条|條|篇|个|個)(?:书评|書評|短评|短評|评分|評分)|\b\d[\d,]* (?:ratings|reviews)\b/u.test(text);
  const userPanel = /评分及书评|評分及書評|给这本书评了|給這本書評了|用户评论|用戶評論|读者短评|讀者短評|\b(?:ratings and reviews|community reviews)\b/u.test(text);
  const download = /下载地址|下載地址|电子书下载|電子書下載|\bdownload (?:epub|mobi|pdf)\b/u.test(text);
  const listing = /(?:定价|定價|装帧|裝幀|页数|頁數|出版年)|\b(?:paperback|hardcover|list price)\b/u.test(text);
  const ratings = /(?:读者评[价價]|评[价價]|评分)\s*:?\s*(?:\d(?:\.\d)?\s*(?:共)?)?\s*\d+\s*(?:个|条|條)(?:评分|短评|书评)/u;
  return (ratings.test(text) && /(?:默认|最热|最熱|热门)\s*最新/u.test(text))
    || (synopsis && biography && recommendations)
    || (score && reviewCount && (synopsis || listing || /默认\s*(?:最新|最热)|按(?:时间|热度|评分)排序|热门\s*最新/u.test(text)))
    || (userPanel && (score || reviewCount))
    || (download && (synopsis || biography) && listing);
}

/** Allow a focused critique even if the headline has no literal "书评".
 * Require an explicit assessment of this book and an analytical reason in
 * the same completed passage. A synopsis or unfinished phrase is insufficient. */
function explicitCritique(text: string): boolean {
  const judgment = /(?:本书|本書|这本书|這本書|该书|該書|这部著作|這部著作|全书|全書|《》)(?:最|的|更|主要|真正|最大|突出|明显|明顯|一大|一个|一個|之|尤为|尤為){0,4}(?:贡献|貢獻|局限|缺陷|不足|弱点|弱點|价值|價值|问题|問題|长处|長處|可贵之处|可貴之處|说服力|說服力)(?:之处|之處)?(?:是|在于|在於|体现|體現|来自|來自)/u;
  const reasoning = /论证|論證|论点|論點|史料|证据|證據|方法(?:论|論)?|推论|推論|因果|材料的|分析框架|解释力|解釋力|忽略了|忽视了|忽視了|未能(?:解释|解釋|说明|說明)|低估了|高估了/u;
  for (const sentence of text.matchAll(/[^。！？!?\n]{1,300}[。！？!?]/gu)) {
    const assessment = judgment.exec(sentence[0]);
    if (!assessment || /[“”「」『』"？?]|(?:推荐语|推薦語|广告语|廣告語|读者来信|讀者來信|思考题|思考題|讨论题|討論題|作者自述|这篇书评|這篇書評)/u.test(sentence[0])) continue;
    const reason = sentence[0].slice(assessment.index + assessment[0].length);
    if (reason.length >= 10 && !/^(?:什么|什麼|否|不是|如何)/u.test(reason) && reasoning.test(reason) && !/[《》]/u.test(reason)) return true;
  }
  return false;
}

// Keep the given-name substitution local to an explicit work credit. Never
// use edit distance, partial family names or these forms in search queries.
function variantCredit(source: Source, target: string, credits: AuthorHint[]): boolean {
  if (credits.length !== 1 || !credits[0].countryTagRemoved) return false;
  const [given, family, extra] = credits[0].text.split("·");
  if (extra || !family || !/^[\p{Script=Han}]{2,6}$/u.test(family)) return false;
  const alternate = given === "居斯塔夫" ? "古斯塔夫" : given === "古斯塔夫" ? "居斯塔夫" : "";
  const work = normalized(target);
  if (!alternate || work.length < 3 || /[《》]/u.test(work)) return false;
  const person = alternate + "[·.]" + family;
  const prefix = "(?:^|[\\s:。!?,;—]|(?:翻开|翻開|重读|重讀|再读|再讀|合上|作家|学家|學家|作者))";
  const before = new RegExp(prefix + person + "(?:的(?:著作|小说|小說)?|所著|(?:这|那)本(?:薄薄的|厚厚的)?(?:小册子|小说|书))?$", "u");
  const after = new RegExp("^(?:是|为|為)(?:(?:法国|法國|英国|英國|德国|德國|美国|美國)?(?:社会心理学家|心理学家|社会学家|作家|哲学家))?" +
    person + "(?:所著|的(?:一部|一本)?(?:经典|經典)?(?:著作|作品|小说|小說))(?=[,。!;\\s])", "u");
  for (const field of [source.title, source.excerpt]) {
    const text = nameDots(normalized(field));
    for (const match of text.matchAll(/《([^《》]+)》/gu)) {
      if (match[1].trim() !== work) continue;
      const left = text.slice(0, match.index), right = text.slice(match.index + match[0].length);
      if (/(?:译|譯|著者另有|书评人|書評人|撰文|编者|編者|评论者|評論者|书评作者|書評作者|并非|并不是|不是)[^。!?;]{0,32}$/u.test(left)
        || /^\s*(?:译|譯|翻译|翻譯)/u.test(right)) continue;
      if (before.test(left) || after.test(right)) return true;
    }
  }
  return false;
}

// A final name component alone is not an identity cue. Only compare it in
// an explicit credit adjacent to the exact work, with one catalog writer.
function shortCredit(source: Source, target: string, credits: AuthorHint[]): string | undefined {
  if (credits.length !== 1 || !credits[0].countryTagRemoved) return;
  const parts = credits[0].text.split("·");
  const name = parts.at(-1)!;
  if (parts.length < 2 || !/^[\p{Script=Han}]{2,9}$/u.test(name)) return;
  const work = normalized(target);
  if (work.length < 3 || /[《》]/u.test(work)) return;
  const before = new RegExp(
    "(?:(?:^|[\\s:|—–,。;!?-])(?:翻开|翻開|合上|重读|重讀|再读|再讀|读|讀|评|評|论|論|析)" +
    "|(?:小说家|小說家|作家|学者|學者|作者|著者)\\s*:?|^)" +
    "\\s*" + name + "(?:的(?:长篇小说|長篇小說|中篇小说|中篇小說|小说|小說|著作)?|所著)?\\s*$", "u");
  const linked = new RegExp("(?:^|[\\s:|—–,。;!?-]|英国|法国|俄国|美国|德国|日本)" +
    name + "(?:的(?:长篇|经典|短篇)?(?:小说|作品|名著)?|所著|著)$", "u");
  const after = new RegExp("^\\s*的?(?:作者|著者)\\s*:?\\s*" + name + "(?:[\\s,。:;!?]|所著|在书中|在書中)", "u");
  for (const field of [source.title, source.excerpt]) {
    const text = normalized(field);
    for (const match of text.matchAll(/《([^《》]+)》/gu)) {
      if (match[1].trim() !== work) continue;
      const left = text.slice(0, match.index);
      const right = text.slice(match.index + match[0].length);
      if (/(?:译者|譯者|书评人|書評人|书评作者|書評作者|撰文|评论者|評論者|翻译|翻譯)\s*:?\s*[^。！？!?,;]{0,14}$/u.test(left)) continue;
      if (/^\s*(?:译本|譯本|译者|譯者|翻译|翻譯)/u.test(right)) continue;
      // The surname must own this exact title. A byline, translator or
      // different dotted name can never supply the missing given name.
      if (/(?:并非|不是|译者|编者|改写|主编|撰文|书评人|评论者|书评作者|翻译)[^。!?;]{0,22}$/u.test(left)
        || /^(?:改写|改编|译|的译本)/u.test(right)) continue;
      if (before.test(left) || after.test(right) || linked.test(left)) return name;
    }
  }
}

// Require article evidence beyond a scholarly-looking title. Ignore a
// bibliography on its own and do not take a nearby work's analysis.
function researchEssay(heading: string, excerpt: string): boolean {
  // A multi-sentence post preview is not an article title.
  if (!heading.includes("《》") || /[。！？!?].{2,}/u.test(heading)
    || /书讯|書訊|试题|試題|考点|考點|教案|课件|課件|练习|練習|征稿|征文|论文题目|論文題目|参考答案|范文|範文|书单|書單|荐书|薦書|活动通知|活動通知/u.test(heading)
    || /(?:内容|內容)(?:简介|簡介)|编辑推荐|編輯推薦|教学目标|教學目標|标准答案|標準答案|原文摘录|原文摘錄|全文概述|自动摘要|自動摘要/u.test(excerpt)) return false;
  const argument = /(?:^|[\s:|—–-])(?:试论|試論|浅论|淺論|论|論|重审|重審|解读|解讀|细读|細讀)\s*《》|从《》看|從《》看|《》.{1,36}(?:探析|研究|辨析|阐释|闡釋|解读|解讀|意蕴|意蘊|叙事|敘事|形象|隐喻|隱喻|美学|美學|理想|象征|象徵|视角|視角|思想|结构|結構)/u.test(heading);
  if (!argument) return false;
  const body = excerpt.split(/参考文献|參考文獻|参考书目|參考書目/u, 1)[0];
  for (const [s] of body.matchAll(/[^。！？!?]+。/gu)) {
    if (s.length < 18 || s.length > 360 || /《[^《》]+》|思考题|思考題|推荐语|推薦語|摘录|摘錄/u.test(s)) continue;
    if (!/《》|这部小说|這部小說|这部作品|這部作品|本书|本書|作者的|小说中|小說中/u.test(s)) continue;
    if (/叙事|敘事|形象|审美|審美|意象|结构|結構|象征|象徵|隐喻|隱喻|精神|观念|觀念|理想|悲剧|悲劇|牧歌|视角|視角|文化|历史|歷史|主旨|论证|論證|写法|寫法|语言|語言|价值|價值/u.test(s)
      && /揭示|表现|表現|呈现|呈現|体现|體現|折射|反映|暗示|寄托|意味着|意味著|根源|原因|源于|源於|并非|並非|不在于|不在於|试图|試圖|与其说|與其說|称作|稱作|探讨|探討|阐释|闡釋|建构|建構|塑造|刻画|刻畫|通过|通過|指出|认为|認為|将其|將其/u.test(s)) return true;
  }
  return false;
}

// Some critics analyse a technique without calling the article a review.
// The caller has already established the full title and the credited writer.
// Require a complete claim tied to that work, independent of any references.
function literaryStudy(heading: string, excerpt: string, writer?: string): boolean {
  const h = heading.trim();
  if (excerpt.length < 220 || /《[^》]+》|[。!?]|采访|演出|教学|试题|教案|读书会|荐书|范文|摘要|片段|摘录|目录|合集|书单|征文/u.test(h)
      || /百科|教学目标|内容简介|书籍介绍|编辑推荐|精彩摘录|原文摘录|推荐语|思考题|参考答案|图书目录|考点|课件|论文题目|电影|电视剧|改编剧|舞台剧|编者按|新书发布/u.test(excerpt)) return false;
  // A repeated search headline is not evidence in the article itself.
  const text = excerpt.trimStart();
  const prose = text.startsWith(h) ? text.slice(h.length).trimStart() : text;
  const body = prose.split(/参考文献|参考书目|參考文獻|參考書目/u, 1)[0]
    .replace(/[“「『"][^”」』"]{16,}[”」』"]/gu, "…");
  // An unquoted main title needs an exact, quoted opening in the prose.
  // Require both an account of form and the reader's own response, before
  // another work is introduced.
  if (/^:.{5,}/u.test(h)) {
    const lead = body.replace(/^[^《。]{1,24}。\s*/u, "").split(/《[^》]/u, 1)[0].slice(0, 440);
    return lead.startsWith("《》")
      && /(?:打乱|突破|颠覆|重构)[^。!?]{0,18}(?:叙事结构|叙事顺序|叙述顺序)[^。!?]*。/u.test(lead)
      && /(?:初读|细读|重读|再读)[^。!?]{0,16}我(?:认为|惊讶|感叹|意识到|感到)[^。!?]+。/u.test(lead);
  }
  // A titled study needs a claim about this work outside the repeated
  // headline and bibliography, not merely the critic's name.
  if (writer && /^\p{Script=Han}{2,4}$/u.test(writer) && h.startsWith(writer+"《》:")
      && /主义|语境|叙事|美学|修辞|象征|隐喻/u.test(h) && body.includes(writer)
      && /《》(?:中|所|提供|对)[^。!?《》]{2,48}(?:寓言|反讽|审美|隐喻|象征|叙事|虚构|相对立|折射)[^。!?《》]*。/u.test(body)
      && !/译者|编译|书评人|引文|转引|作者[是为:]|并非.{0,5}作者/u.test(body)) return true;
  const framed = /^(?:试论|论|浅论|析|浅析|试析|细读|解读|重读|重审|从)《》|《》(?:[里中]的|的.{0,16}(?:叙事|修辞|象征|隐喻|意象|视角|结构|美学)|赏析|探析|:.{5,})/u.test(h);
  if (!framed) return false;
  const focus = body.includes("《》") && !/《[^》]+》/u.test(body);
  for (const match of body.matchAll(/[^。!?;]+。/gu)) {
    const sentence = match[0];
    if (sentence.length < 14 || sentence.length > 320 || /《[^》]+》|引文|原文|转引|引用|他认为|她认为|有人认为|据说|摘自|[“「『"][^”」』"]*《》/u.test(sentence)) continue;
    if (!sentence.includes("《》") && !(focus && /作者(?:采取|采用|借助|运用|通过)/u.test(sentence))) continue;
    if (/^《》:/u.test(h) && /《》[^。]{1,30}最具[^。]{0,12}象征性[^。]{0,8}作品/u.test(sentence)) {
      const following = body.slice(match.index + sentence.length).split(/《[^》]/u, 1)[0];
      if (/(?:情节|人物|结构|叙述)[^。]{0,100}。[^。]{0,40}(?:魅力|魅惑力|感染力|意义)在于[^。]{12,}。/u.test(following)) return true;
    }
    if (/叙事|叙述|意象|视角|修辞|象征|反讽|互文|隐喻|美学|结构|表现手法|文学传统|传统的.{0,12}文学/u.test(sentence)
        && /借用|勾勒|揭示|意味着|凸显|观照|折射|阐释|映照|打破|消解|重构|突破|颠覆|转化为/u.test(sentence)) return true;
  }
  return false;
}

// A review can mention a bookstore, carry a byline from a broadcaster,
// or discuss an encyclopedia. Require corroborating page structure.
// Column labels need supporting fields. A review can discuss the binding,
// mention an ISBN or reproduce a rating without being a product listing.
function storefront(heading: string, excerpt: string): boolean {
  const text = (heading && excerpt.startsWith(heading) ? excerpt.slice(heading.length) : excerpt).trimStart()
    .replace(/薦/gu,"荐").replace(/顏/gu,"颜").replace(/裝/gu,"装").replace(/幀/gu,"帧")
    .replace(/紙/gu,"纸").replace(/簡/gu,"简").replace(/內/gu,"内")
    .replace(/驗/gu,"验").replace(/設/gu,"设").replace(/計/gu,"计").replace(/開/gu,"开");
  const front = text.slice(0,420);
  if (/(?:出版社|出版时间|出版日期)/u.test(front) && /isbn\s*:?\s*(?:97[89][\s-]*)?\d[\d\s-]{7,20}[\dx]/iu.test(front)
      && /评分\s*:?\s*(?:[0-9]|[★☆]{2})|[★☆]{3,}/u.test(front) && /内容简介|书籍介绍|书籍介紹/u.test(front)) return true;
  return /(?:^|[。!?\s])推荐理由\s*:/u.test(text)
    && /(?:^|[。!?\s])(?:外观颜值|外观展示|使用体验|装帧设计|外观设计)\s*:/u.test(text)
    && /纸张|印刷|封面|开本|精装|平装|装帧/u.test(text.replace(/装帧设计\s*:/gu,""));
}

function listingOrProgram(heading: string, excerpt: string): boolean {
  const front = excerpt.slice(0, 560);
  if (/暂无库存|库存不足|库存状态|售罄|无货/u.test(front)) {
    const fields = [/开本\s*:/u, /装帧\s*:/u, /关注年龄\s*:/u, /推荐级别\s*:/u, /定价\s*:/u, /商品编码\s*:/u];
    if (fields.filter(field => field.test(front)).length >= 2) return true;
  }
  const program = /出品|主播[:：]|有声(?:书|剧)|音频专辑/u.test(heading)
    && /喜马拉雅|蜻蜓\s*FM|懒人听书|荔枝播客/iu.test(front.slice(0, 180));
  if (program && !/评《|读《|读后感|书评|评析|评论/u.test(heading)) return true;
  // A bare title followed by its encyclopedia masthead. A reviewer citing
  // the encyclopedia later in an essay is not an entry.
  if (/^(?:《》)?$/u.test(heading.trim()) && /^(?:《》\s*)?(?:百度|搜狗|互动|求真)百科[。:]/u.test(front.trimStart())
      && /(?:^|[。\s])目录(?:\s|:)|推荐指数\s*:|(?:作者|内容)\s*:.*(?:推荐指数|出版时间)/u.test(excerpt)) return true;
  return /(?:百度|搜狗|互动)百科/u.test(front.slice(0, 160)) && /图书目录|作品目录|词条目录/u.test(excerpt);
}

function compiledReviews(heading: string, excerpt: string): boolean {
  if (/(?:读后感|讀後感|书评|書評|读书笔记|讀書筆記).{0,16}(?:合集|集锦|集錦|锦集|錦集|汇编|彙編|汇总|彙總|大全|精选集|精選集|[二三四五六七八九十百两兩2-9]\d*篇|1\d+篇)/u.test(heading)) return true;
  // Two different numbered sections. A repeated heading or a single
  // installment of a series is not enough to identify a compilation.
  const numbers = new Set<string>();
  for (const m of excerpt.matchAll(/(?:^|[\s。!?])(?:书评|读后感|读书心得|读书笔记|阅读感想)\s*(\d{1,2}|[一二三四五六七八九十])\s*[:、.]/gu)) numbers.add(m[1]);
  if (numbers.size > 1) return true;
  numbers.clear();
  // Some collections put the ordinal before a repeated work title. Do not
  // reject an isolated series installment, a chapter or another book.
  if (/读后感|读书心得|心得体会|读书笔记|书评/u.test(heading)) {
    const section = /(?:^|[\s。!?])第\s*([一二三四五六七八九十百\d]{1,4})\s*篇\s*[:、.]\s*《》的?(?:读后感|读书心得|读书笔记|书评)(?=$|[\s:、(])/gu;
    for (const m of excerpt.matchAll(section)) {
      numbers.add(m[1]);
      if (numbers.size > 1 || (m.index >= 64 && /[。!?]/u.test(excerpt.slice(0,m.index)))) return true;
    }
    numbers.clear();
  }
  if (/读后感|读书心得|心得体会|读书笔记/u.test(heading)) {
    for (const match of excerpt.matchAll(/(?:^|\s)篇\s*([一二三四五六七八九十百\d]{1,4})(?=\s|[:、.]|$)/gu)) numbers.add(match[1]);
    if (numbers.size > 1) return true;
    // A numbered sample following a substantial preceding review, or a
    // word-count template next to a numbered section, is a collection cue.
    if (/读后感\s*\d{2,5}字\s*篇\s*[\d一二三四五六七八九十]/u.test(excerpt)
      || /^.{80,}《》的?读后感\s*篇\s*[\d一二三四五六七八九十]/u.test(excerpt)) return true;
  }
  for (const match of excerpt.matchAll(/(?:读后感|讀後感|书评|書評|读书笔记|讀書筆記)\s*(?:篇\s*|\(\s*|第\s*|\s+)([一二三四五六七八九十百\d]{1,4})(?=\s|[):、.篇]|$)/gu)) {
    numbers.add(match[1]);
    if (numbers.size > 1) return true;
  }
  return false;
}

/** Some by-name headlines put the complete author between 读/评 and
 * the quoted work. Only a standalone reading verb plus the catalog credit
 * qualifies. In particular, 荐读, 速读 and 选读 are not this construction. */
function namedReviewHeading(heading: string, credits: AuthorHint[], short?: string): boolean {
  for (const match of nameDots(heading).matchAll(/(?:^|[\s:|—–-])(?:重读|重讀|再读|再讀|读|讀|评|評)\s*([\p{Script=Han}]{2,7}|[\p{Script=Han}]{1,8}(?:·[\p{Script=Han}]{1,8}){1,3}的?)\s*《》/gu)) {
    const name = match[1];
    const matches = (value: string) => value === name || value + "的" === name;
    if ((short && matches(short)) || credits.some(credit => !credit.fromMetadata && (matches(credit.text) || name === credit.text + "著作"))) return true;
  }
  return false;
}

// A thesis abstract needs an actual conclusion or a stated interpretation,
// not just a topic, keyword list or promise to discuss it. For essays require
// a recognizable critical frame and a complete claim tied to this work.
function literaryArgument(heading: string, excerpt: string): boolean {
  if (!heading.includes("《》") || /[。！？!?].{2,}/u.test(heading.replace(/[“「][^”」]*[”」]/gu, ""))
    || /征稿|征文|书单|書單|课程|課程|教案|课件|試題|试题|练习|教材|推荐语|推荐理由|思考题|参考答案|读者来信|名家推荐|原文摘录|内容简介|內容簡介|编辑推荐|报道|新闻稿|活动通知|讲座预告|范文|文化展|展览|图书介绍|全文概述|自动摘要|自動摘要|内容提要|定价[: ]|开题报告/u.test(heading + " " + excerpt)) return false;
  const body = excerpt.split(/参考文献|參考文獻|参考书目|參考書目/u, 1)[0];
  const thesis = /(?:学位论文|论文摘要|论文作者|关键词|關鍵詞|硕士论文|博士论文)/u.test(body)
    && /摘要/u.test(body);
  const criticism = /文学争鸣|文学评论|文艺评论|文学价值|(?:小说|小說)视野下的《》|(?:浅评|淺評).{0,16}《》|(?:再谈|也谈|重读|重讀|细读|細讀|论|論|解读|解讀)《》|《》.{0,20}(?:赏析|賞析|解读|解讀|阐释|叙事|敘事|人物|文本|悲剧|写作|读书分享|隱喻|隐喻|意象|写法|冲突|艺术|形象|主题|美学)/u.test(heading);
  const reflection = /《》\s*(?:读后散记|讀後散記|读书札记|读后随笔|读书随笔|读后有感|阅读札记)/u.test(heading)
    || /^《》$/u.test(heading.trim());
  if (!thesis && !criticism && !reflection) return false;
  const content = thesis ? body.slice(body.indexOf("摘要") + 2) : body;
  for (const [s] of content.matchAll(/[^。！？!?]+。/gu)) {
    if (s.length < 18 || s.length > 320 || /《[^《》]+》|(?:读者|推荐人|编者)(?:说|认为|按)|[“「『"](?:《》|本书|作者)/u.test(s)) continue;
    if (thesis && s.includes("《》") && /本文|本论文|研究发现|研究表明|笔者/u.test(s)
      && /提出|揭示|认为|表明|阐明|揭露|挖掘|发现|指出|论证了/u.test(s)
      && /反讽|叙事|文本|结构|意象|象征|隐喻|形象|手法|人物|主题/u.test(s)
      && !/拟|旨在|计划|试图|尝试|将要|将对|研究现状|文献综述/u.test(s)) return true;
    if (!thesis && criticism && /《》|这部小说|这部作品|作者对|作者的/u.test(s)
      && /悲剧|命运|人物|性格|描写|意象|语言|书写|叙事|象征|自传|小说|结构|艺术|复调|隐喻|主旨|笔法|视角|形象/u.test(s)
      && /揭示|刻画|体现|表现|象征|隐喻|反映|呈现|而是|并非|不仅|意味着|在于|暗示|认为|折射|寄托|展现|塑造|根源|仿佛|对照|展示了/u.test(s)) return true;
    if (!thesis && reflection && /《》|这本书|本书|该书|这部作品/u.test(s)
      && /我(?:以为|认为|觉得|最)|在我看来|细读过后|读罢|局限性|最吸引人|值得商榷/u.test(s)
      && /剖析|论证|观点|提出|批判|叙事|标题|语言|描绘|揭示|人物|笔触|结构|史料/u.test(s)) return true;
  }
  return false;
}

// A reflection or guide needs a finished judgment about this work. Do not
// turn a generic heading, an exercise, or copied praise into a genre cue.
function focusedDiscussion(heading: string, excerpt: string): boolean {
  if (!/《》\s*(?:有感|读后有感|讀後有感|导读|導讀|赏析|賞析)(?:$|[\s:|—–-])/u.test(heading)
    || /荐书|薦書|书单|書單|摘录|摘錄|范文|範文|推荐语|推薦語|精彩书评|精彩書評|编辑推荐|編輯推薦|内容简介|內容簡介|思考题|思考題|讨论题|討論題|原文摘|读者来信|讀者來信/u.test(heading + " " + excerpt)) return false;
  for (const [sentence] of excerpt.matchAll(/[^。！？!?\n]+[。！!]/gu)) {
    if (sentence.length > 300 || /《[^《》]+》/u.test(sentence)) continue;
    if (!/^[^《]*[“「『"]/u.test(sentence)
      && /《》的(?:艺术特色|藝術特色|叙事结构|敘事結構|写作手法|寫作手法|语言风格|語言風格).{0,12}(?:表现|表現|体现在|體現在|在于|在於).{6,}/u.test(sentence)) return true;
    if (!/[“”「」『』"]/u.test(sentence)
      && /(?:这本书|這本書|本书|本書|该书|該書|《》|作者)/u.test(sentence)
      && /(?:分析|论证|論證|视角|視角|史料|观点|觀點|方法|叙述|敘述|前言|序言|笔法|筆法)/u.test(sentence)
      && /我认为|我認為|在我看来|在我看來|令我|说服力|說服力|值得商榷|过于|過於|低估了|忽略了|不足之处|不足之處|客观|客觀/u.test(sentence)) return true;
  }
  return false;
}

// A discussion of the play can mention its staging. Look for an actual
// performance as the subject, not a single reference to the theatre.
function performanceReview(heading: string, excerpt: string): boolean {
  if (/舞台上|舞台版|剧场里|观剧|观演|演出评论|演出评析|演出赏析|舞台改编|剧场版/u.test(heading)) return true;
  const body = excerpt.split(/参考文献|参考书目|特别声明/u, 1)[0];
  return /表演者|演员的表演|登台演出|剧照|本次演出|这场演出|本场演出|这台戏/u.test(body)
    && /二度创作|舞台调度|导演|原著.{0,12}改编|改编.{0,12}原著/u.test(body);
}

// Keep catalog responsibility parsing and the competing-author veto common
// to both passes. Neither a translator nor a second writer can seed a rescue.
export function singleReviewWriter(book: Book, source: Source) {
  const credits = authors(nameDots(comparisonText(book.author.normalize("NFKC"))), true);
  if (credits.length !== 1 || credits[0].fromMetadata) return;
  const mask = (s: string) => withoutTargetTitle(comparisonText(s), comparisonText(book.title));
  if (ambiguousByline(credits, source.title, source.excerpt)
    || competingCredit(mask(source.title), mask(source.excerpt), credits)) return;
  return credits[0];
}

export function assessBookReviewCandidate(source: Source, book: Book, cut?: Cut): BookReviewCandidateEvidence {
  // When only the aggregate flag survives, be conservative. snapshotSources
  // supplies the precise cut flags, so an old pageAge cut cannot hide a review.
  const cuts = cut ?? { title: !!source.truncated, excerpt: !!source.truncated };
  // Compare local copies only. The source API, selection payload and search
  // hints retain the text exactly as supplied by the catalog and the page.
  const isbnText = deriveBookWebSourceClues(book, source, cuts).isbn;
  const original = source;
  const catalog = comparisonText(book.title);
  source = { ...source, title:comparisonText(source.title), excerpt:comparisonText(source.excerpt) };
  const originalTitle = catalogTitle(catalog);
  const credits = authors(nameDots(comparisonText(book.author)), true);
  if (credits.length === 1 && credits[0].countryTagRemoved && credits[0].text.includes("·") && !cuts.title) {
    source = { ...source, title:alignedWorkTitle(source.title, originalTitle), excerpt:alignedWorkTitle(source.excerpt, originalTitle) };
  }
  const forms = workForms(originalTitle, credits);
  const pair = (work: string) => !!forms && (pairedCredit(source.title, work, forms.writers, !!cuts.title)
    || pairedCredit(source.excerpt, work, forms.writers, !!cuts.excerpt));
  const alternate = !cuts.title && forms?.titles.find(work => work !== normalized(originalTitle)
    && headlineTitle(source.title, work).titleForm === "full"
    && framedYear(work, source.title)
    && pair(work));
  const targetTitle = alternate || originalTitle;
  let title = cuts.title ? { titleForm: "not_seen" as const, titleAmbiguous: false }
    : headlineTitle(source.title, targetTitle);
  if (forms && !framedYear(targetTitle, source.title)) title = { titleForm: "not_seen", titleAmbiguous: true };
  if (targetTitle !== catalog.trim() && title.titleForm === "main_title" && !framedSpacedTitle(source.title, targetTitle)) {
    title = { titleForm: "not_seen", titleAmbiguous: true };
  }
  const credited = !cuts.title && targetTitle === originalTitle
    && creditedReading(source.title, source.excerpt, targetTitle, credits);
  if (credited) title = { titleForm: "full", titleAmbiguous: false };
  const authorSource = { title: initialSpacing(source.title), excerpt: initialSpacing(source.excerpt) };
  const heading = withoutTargetTitle(source.title, targetTitle);
  const excerpt = withoutTargetTitle(source.excerpt, targetTitle);
  // A shared main title cannot bind a surname to a different subtitle.
  const evidenceText = /《[^《》]*[:：]/u.test(source.excerpt) ? withoutTargetTitle(source.excerpt, targetTitle, true) : excerpt;
  const narrative = !cuts.title && !title.titleAmbiguous && title.titleForm === "full"
    ? narrativeCredit(heading, evidenceText, credits, targetTitle, cuts.excerpt) : undefined;
  const short = !cuts.title && !title.titleAmbiguous && title.titleForm === "full"
    ? shortCredit(source, targetTitle, credits)
      ?? declaredWriter(heading, excerpt, credits, targetTitle)
      ?? narrative?.family
      ?? (normalized(targetTitle).length >= 3 ? attributedSurname(heading, excerpt, credits) : undefined)
    : undefined;
  const variant = !cuts.title && !title.titleAmbiguous && title.titleForm === "full"
    && variantCredit(source, targetTitle, credits);
  const authorTextSeen = credited || !!alternate || pair(originalTitle) || !!short || variant || credits.some(author => {
    // Never interpolate arbitrary metadata into the literal-name matcher.
    if (!author.fromMetadata && /^[\p{Script=Han}]{1,8}(?:·[\p{Script=Han}]{1,8}){1,3}$/u.test(author.text)) {
      return visiblePersonalName(source, author.text, cuts);
    }
    return deriveBookWebSourceClues({ title: "", author: initialSpacing(author.text), isbn: "" }, authorSource, cuts).text.includes("author")
      && (!author.countryTagRemoved || visiblePersonalName(source, author.text, cuts))
      && (!author.fromMetadata || attributedMetadataAuthor(source, targetTitle, author.text, cuts));
  });
  const reviewHeading = reviewCue(/书评|書評|读后感|讀後感|评介|評介|评述|評述|(?:读|讀|评|評)《|\breview\b/iu, heading, !!cuts.title);
  const reviewExcerpt = reviewCue(/书评|書評|读后感|讀後感|\bbook review\b|\breview(?:ed)? (?:by|of)\b/iu, excerpt, !!cuts.excerpt);
  const nonReviewHeading = /采访|採訪|访谈|訪談|专访|專訪|出版汇总|出版彙總|书目|書目|馆藏|館藏|目录|目錄|商品|购买|購買|\binterview\b|\bcatalog(?:ue)?\b|\bproduct\b|\broundup\b/iu.test(heading);
  const nonReviewExcerpt = /库存信息|庫存資訊|好评率|好評率|本书口碑|本書口碑|接受(?:[\p{Script=Han}]{0,14}记者)?采访|接受採訪|记者采访|记者问[: ]|专访实录|商品评论\s*\(\d+条\)|商品编号|立即购买|限时抢购|扫码购书|到手价|课程大纲|教学课件|采访实录|訪談實錄|访谈实录|出版汇总|出版彙總|商品详情|商品詳情|加入购物车|加入購物車|购买入口|購買入口|购买本书|購買本書|馆藏记录|館藏記錄|不是(?:第三方)?书评|不提供评论正文|\b(?:author interview|interview with|interviewed by|add to cart|buy now|customer reviews|reader reviews|product details)\b/iu.test(excerpt);
  const critique = title.titleForm === "full" && authorTextSeen && source.title.includes("《")
    && !title.titleAmbiguous && !/《[^《》]+》/u.test(excerpt) && explicitCritique(excerpt);
  const namedReading = !cuts.title && authorTextSeen && !title.titleAmbiguous && title.titleForm !== "not_seen"
    && namedReviewHeading(heading, credits, short);
  const discussion = !cuts.title && authorTextSeen && title.titleForm === "full" && !title.titleAmbiguous
    && (credited || narrative?.critical || focusedDiscussion(heading, excerpt) || researchEssay(heading, excerpt) || literaryArgument(heading, excerpt)
      || criticalReading(heading, excerpt)
      || literaryReading(heading, excerpt, credits.map(c => c.text))
      || interpretedWork(heading, excerpt, credits.map(c => c.text), short));
  const launchReport = /推(?:出)?(?:散文集|新作|小说|新书|诗集)?《》.{0,16}新书(?:获赞|首发|发布|上市)/u.test(heading)
    && /(?:记者[/: ]|月出版后|多位.{0,8}(?:推崇|盛赞|推荐))/u.test(excerpt);
  const genre = { reviewTextSeen: reviewHeading || reviewExcerpt || critique || namedReading || discussion,
    nonReviewTextSeen: publicationPanel(source.title, source.excerpt) || storefront(heading, excerpt) || listingOrProgram(heading, excerpt) || launchReport || nonReviewHeading || nonReviewExcerpt || performanceReview(heading, excerpt) || collectionLayout(excerpt)
      || editionListing(heading, excerpt) || compiledReviews(heading, excerpt)
      || /电影解说|剧评|话剧版|电影赏析|电影解析|电影《》|《》电影|剧集|改编剧|影视剧|影片赏析|观后感|书评汇总|全部书评及评分|课程讲义|音乐剧|改编版|电影版|电影评论|电影影评|影视改编|影评|电视剧|观影|舞台剧|\b(?:film|movie|tv series|screen adaptation)\b/u.test(heading)
      || /(?:馆藏|借阅)(?:状态|信息|索书号)|索书号\s*[:：]|(?:累计|全部|用户)评分\s*[:\d]|评分及书评\s*\d|给这本书评了\s*\d|(?:条|个)短评\s*(?:热门|最新)|图书定价\s*:|加入书架.{0,24}立即|立即下单|购书链接|馆藏地点|课程讲义|立即阅读|在线免费阅读|开始阅读|篇\s*[一二三四五六七八九十\d]+.{0,15}范文/u.test(excerpt) };
  // Main-title compatibility always needs an author cue. Even an exact ISBN
  // cannot bypass a missing/wrong headline, or certify a mixed-ISBN page.
  const creditConflict = competingCredit(heading, excerpt, credits)
    || ambiguousByline(credits, source.title, source.excerpt);
  const identityCue = !creditConflict
    && title.titleForm !== "not_seen" && !title.titleAmbiguous
    && (authorTextSeen || (title.titleForm === "full" && isbnText === "matched"));
  if (!creditConflict && !(identityCue && genre.reviewTextSeen) && !cuts.title && !title.titleAmbiguous
      && !genre.nonReviewTextSeen && isbnText !== "mixed" && originalTitle === catalog.trim()) {
    if (identityCue && authorTextSeen && title.titleForm === "full" && !cuts.excerpt && literaryStudy(heading, excerpt, credits.length===1 && !credits[0].fromMetadata ? credits[0].text : undefined)) {
      // Add this after the existing batch recovery, like a bilingual byline.
      return { linkedReading: true, work: { ...title, authorTextSeen }, genre: { ...genre, reviewTextSeen: true },
        edition: { isbnText }, eligible: true };
    }
    if (!cuts.excerpt) {
      const relation = relatedReview(originalTitle, credits, source.title, source.excerpt, authorTextSeen)
        ?? scopedReview(originalTitle, credits, source.title, source.excerpt)
        ?? attributedStudy(originalTitle, credits, source.title, source.excerpt)
        ?? (focusedSection(originalTitle, credits, source.title, source.excerpt) ? "full" as const : undefined)
        ?? columnReading(originalTitle, credits, source.title, source.excerpt)
        ?? foreignReading(originalTitle, credits, source.title, source.excerpt)
        ?? (twainReading(book.title, book.author, original.title, original.excerpt) ? "alias" as const : undefined)
        ?? foreignEssay(book.title, book.author, original.title, original.excerpt)
        ?? (essayReading(book.title, book.author, original.title, original.excerpt)
          || periodicalReading(book.title, book.author, original.title, original.excerpt) ? "full" as const : undefined);
      if (relation) return { linkedReading: true, work: { titleForm: relation, authorTextSeen: true, titleAmbiguous: false },
        genre: { ...genre, reviewTextSeen: true }, edition: { isbnText }, eligible: true };
    }
    const linked = linkedReading(originalTitle, credits, source.title, source.excerpt, !!cuts.excerpt);
    if (linked) return { linkedReading: true, work: { titleForm: linked, authorTextSeen: true, titleAmbiguous: false },
      genre: { ...genre, reviewTextSeen: true }, edition: { isbnText }, eligible: true };
  }
  return { work: { ...title, titleForm: alternate ? "alias" : title.titleForm, authorTextSeen }, genre, edition: { isbnText },
    eligible: identityCue && genre.reviewTextSeen && !genre.nonReviewTextSeen };
}

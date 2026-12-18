import { assessBookReviewCandidate, type BookReviewCandidateEvidence } from "./book-web-review-candidate.js";

type Book = { title: string; author: string; isbn: string };
type Source = { title: string; excerpt: string };
export type ReviewPassage = { kind: "analysis" | "reflection" | "section"; start: number; end: number };

// This is a navigation aid for close reading. Never use it for citation eligibility.
// Require both a judgment and an aspect of the writing or argument, close together.
const judgment = /我(?:觉得|覺得|认为|認為|以为|以為|看来|看來|最|尤其|不敢苟同)|令我|让我|讓我|于我而言|於我而言|佩服|可贵|可貴|难得|難得|精彩|深刻|独到|獨到|独特|獨特|简练|簡練|条理分明|條理分明|有据可查|有據可查|说服力|說服力|令人信服|遗憾|遺憾|局限|缺陷|失之|未能|不足之处|不足之處|忽略了|忽视了|忽視了|低估了|高估了|过于|過於|没看出|沒看出|值得商榷|\b(?:convincing|persuasive|compelling|unconvincing|overlooks|underestimates|fails to|strength|weakness|shortcoming)\b/iu;
const aspect = /论证|論證|论点|論點|论断|論斷|史料|史观|史觀|证据|證據|因果|解释力|解釋力|框架|视角|視角|方法|观点|觀點|叙述|敘述|结构|結構|引经据典|引經據典|笔法|筆法|文笔|文筆|取材|人物塑造|田野调查|田野調查|\b(?:argument|analysis|evidence|methodology|narrative|framework|archives|interpretation|characterization)\b/iu;
const personal = /我(?!国|國|们|們)|没看出|沒看出|读罢|讀罷|读完|讀完|重读|重讀|阅读感受|閱讀感受|\b(?:I|my)\b/u;
const notes = /读书笔记|讀書筆記|读书心得|讀書心得|读后感|讀後感|阅读札记|閱讀札記|\breading notes\b/iu;
const list = /书单|書單|荐书|薦書|[零一二三四五六七八九十百两兩\d]+(?:本(?:好)?[书書]|部著作)|多书|多書|书目推荐|書目推薦|\breading list\b/iu;
const listing = /(?:评分|評分)\s*[:：]?\s*1\s+2\s+3\s+4\s+5|AI\s*(?:导读|導讀|摘要|总结|總結)|版本推荐|版本推薦|作者(?:简介|簡介)|(?:内容|內容)(?:简介|簡介)|精彩书评|精彩書評|下载地址|下載地址|读者短评|讀者短評|评分及书评|評分及書評|百科名|\b(?:product description|editorial reviews|about the author|abstract only|citation metadata)\b/iu;
const attributed = /推荐语|推薦語|广告语|廣告語|名家推荐|名家推薦|读者来信|讀者來信|讨论题|討論題|思考题|思考題|摘录|摘錄|原文摘|[“”「」『』"]|\b(?:blurb|endorsement|discussion question)\b/iu;

function aligned(check: BookReviewCandidateEvidence) {
  return check.work.authorTextSeen && !check.work.titleAmbiguous && check.work.titleForm !== "not_seen";
}

// A different quoted work creates a boundary, even inside a single article.
// A list needs its own local title + credit; neither adjacent entry can lend one.
function localWork(text: string, book: Book) {
  const names = [...text.matchAll(/《([^《》\n]+)》/gu)];
  if (!names.length || names.length > 3 || text.replace(/《[^《》\n]+》/gu, "").match(/[《》]/u)) return null;
  return assessBookReviewCandidate({ title: names.map(n => n[0]).join(" "), excerpt: text }, book);
}

export function findReviewPassage(
  source: Source, book: Book, evidence: BookReviewCandidateEvidence, titleCut: boolean,
): ReviewPassage | undefined {
  if (titleCut || evidence.genre.nonReviewTextSeen || listing.test(source.title + "\n" + source.excerpt)) return;
  const section = list.test(source.title);
  if (!section && !aligned(evidence)) return;
  const note = notes.test(source.title);
  // Only complete, contiguous sentences from a single paragraph. UTF-16 offsets
  // refer to the delivered excerpt, never to a normalized copy or the raw page.
  let previous = -1, otherWork = false, incidental = false;
  for (const sentence of source.excerpt.matchAll(/[^。！？!?\n.]*[。！？!?\n.]/gu)) {
    const end = sentence.index + sentence[0].length;
    const start = sentence.index + sentence[0].length - sentence[0].trimStart().length;
    if (/[《》]/u.test(sentence[0])) {
      const here = localWork(sentence[0], book);
      otherWork = !here || here.work.titleAmbiguous || here.work.titleForm === "not_seen";
      incidental = !!here && !here.work.titleAmbiguous && /(?:参见|參見|参阅|參閱|引自|援引)《|》(?:传世|傳世)/u.test(sentence[0]);
    }
    // A named reading notebook can cite another text in passing. Resume only
    // at a first-person chapter transition, never over the quote itself.
    if (otherWork && incidental && note && !section && !/[《》]/u.test(sentence[0])
      && /(?:这章|這章|本章|这一章|這一章|第[一二三四五六七八九十百\d]+章)/u.test(sentence[0])
      && /我(?:认为|認為|觉得|覺得|读到|讀到)/u.test(sentence[0])) otherWork = false;
    const partial = sentence[0].endsWith(".") && (source.excerpt[end] === "." || /\d\.$/u.test(sentence[0]));
    if (otherWork || partial || !/[。！!.]$/u.test(sentence[0]) || attributed.test(sentence[0]) || sentence[0].length < 4) {
      previous = -1;
      continue;
    }
    for (const from of [start, previous]) {
      if (from < 0 || end - from < 24 || end - from > 240) continue;
      const text = source.excerpt.slice(from, end);
      const body = text.replace(/《[^《》\n]+》/gu, "");
      if (!judgment.test(body) || !aspect.test(body)) continue;
      if (section) {
        const here = localWork(text, book);
        if (!here || !aligned(here) || here.genre.nonReviewTextSeen) continue;
        return { kind: "section", start: from, end };
      }
      if (note && !personal.test(body)) continue;
      return { kind: note || personal.test(body) ? "reflection" : "analysis", start: from, end };
    }
    previous = start;
  }
}

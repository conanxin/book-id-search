import { comparisonText } from "./book-web-review-forms.js";

const fold = (text: string) => comparisonText(text.normalize("NFKC")).replace(/\s+/gu, " ").trim();
const listing = /百科|词条|资料库|馆藏记录|索书号|内容简介|作者简介|作品简介|出版历史|创作背景|本书特色|目录|评分|定价[: ]|商品|购买链接|试读|书摘|(?:原文|精彩|片段)摘录|摘抄|节选|片段|书单|推荐语|编辑推荐|读者短评|范文|教案|教学|试题|参考文献|摘要|征文|访谈|改编|电影|影评|观后感|ISBN/iu;
const dispute = /同名(?:作品|新作)|误署|误传|另有其人|代笔|译者|编译|主编|原著作者|续集|续篇|选编|(?:并非|不是|非由)[^。!?《》]{0,16}(?:写的|创作|所著|作者)/u;
const collection = /杂文|杂感|散文|随笔|小品文/u;
const analysis = /讽刺|反讽|自嘲|讥评|针砭|嘲骂|抒情|寓庄于谐|揭示|反衬|折射|暗示|体现|见长|批判|影射|自我反思/u;
const opinion = /我以为|我觉得|我认为|在我看来|读来|读罢|读完|佩服|可贵|高明|深刻|独特|精彩|遗憾|不足|耐人寻味|有意味|发人深省/u;

// Match one named collection. A comparison in the body may introduce other
// works, but cannot lend their criticism to this one. An explicitly contained
// piece ("《集》里的《篇》") is part of the local discussion.
function passages(body: string) {
  return body.split("《》").slice(1).map(section => section
    .replace(/^((?:[里中]的?|(?:一|这)?全本书中,?(?:只有)?在))《[^《》。!?]{1,28}(?<!集)》/u, "$1某篇")
    .split("《", 1)[0].slice(0, 340));
}

export function essayReading(title: string, author: string, heading: string, excerpt: string): boolean {
  const target = fold(title), credit = fold(author);
  if (!/^\p{Script=Han}{2,16}$/u.test(target) || /编|译|整理|选注|等著/u.test(credit)) return false;
  const name = /^(?:\(中国\))? *(\p{Script=Han}{2,4}?) *(?:著|撰)?$/u.exec(credit)?.[1];
  if (!name) return false;
  const work = "《" + target + "》", h = fold(heading), raw = fold(excerpt);
  if (/摘录/u.test(h) || listing.test(h + "。" + raw) || dispute.test(h + "。" + raw) || /[《》]/u.test(h.replace(work, ""))) return false;
  const body = (raw.startsWith(h) ? raw.slice(h.length) : raw).replaceAll(work, "《》");
  if (raw.includes("《" + target) && new RegExp("《" + target + "[^》]", "u").test(raw)) return false;
  if (body.length < 240 || !body.includes("《》") || !body.includes(name)) return false;
  for (const [, writer] of body.matchAll(/《》(?:是|为|由|的作者是)(\p{Script=Han}{2,4}?)(?:先生|女士)?(?:所著|创作的|的(?:第.{1,4}[部本])?(?:杂文|散文|随笔|杂感)集)/gu)) {
    if (writer !== name) return false;
  }
  const head = h.replace(work, "《》");
  const writer = name + "(?:先生|女士)?";
  const notes = new RegExp("^(?:重读|再读|读)?" + writer + "的?《》(?: *[—:–-]+ *)?的?(?:一点|几点)?(?:读书散记|读书札记|读书随笔|读书笔记|读后感想?|感想|有感|随想)(?:之[一二三四五六七八九十0-9]+)?$", "u");
  const review = new RegExp("^《》 *[—:–-]+ *" + writer + "(?:最近|新近|最新)?的(?:杂感)?(?:散文|杂文|随笔|杂感)集$", "u");
  // A first-person retrospective can reproduce the writer's own earlier
  // review. Require the essay title in both fields and actual close reading.
  const memoir = /^我与《》:[^。!?]{0,20}[“「"]([^”」"]{2,20})[”」"][^。!?]{0,16}发表/u.exec(head);
  if (memoir && memoir[1].includes("读" + name) && body.includes("《" + memoir[1] + "》")
      && /我在《|曾在[^。!?]{1,20}发表《/u.test(body) && collection.test(body)
      && /《》的(?:某一页|一段|一页|一篇)/u.test(body)) {
    return passages(body).some(s => /^[里中]的?某篇/u.test(s) && analysis.test(s) && /何等|精妙|精彩|独到|深刻/u.test(s));
  }

  const prose = body.replace(/“[^”]*(?:”|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)/gu, "…");
  if (!prose.includes(name) || !prose.includes("《》")) return false;
  const parts = passages(prose);
  if (h === target || h === work) {
    // A bare heading needs several independent, work-specific arguments.
    const lead = prose.slice(prose.indexOf("《》")).split(/《[^》]/u, 1)[0];
    return target.endsWith("集") && /全书.{0,4}解读/u.test(prose.slice(0, prose.indexOf("《》")))
      && new RegExp("(?:^|[ 。!?])" + writer + "(?:不只|不仅|通过|借助|以|用)", "u").test(lead)
      && /《》(?:的核心|的意义|的价值|的关键)[^。!?]{0,40}不是[^。!?]{1,50}而是[^。!?]{8,100}。/u.test(lead)
      && /(?:序言|前言|后记|全书)[^。!?]{1,75}(?:使全书|体现了|意味着|揭示了|呈现出)[^。!?]{6,80}。/u.test(lead);
  }
  if (!(notes.test(head) || review.test(head)) || !collection.test(prose) || !opinion.test(prose)) return false;
  return parts.some(part => [...part.matchAll(/[^。!?]+[。!]/gu)].some(([s]) =>
    s.length >= 15 && analysis.test(s) && (collection.test(s) || /某篇|笔调|文笔|笔法|语言|文字|书名|文章|(?:用|借).{1,12}(?:反讽|自嘲)/u.test(s))));
}

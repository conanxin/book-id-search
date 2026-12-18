import { comparisonText } from "./book-web-review-forms.js";

const fold = (s: string) => comparisonText(s.normalize("NFKC")).replace(/\s+/gu," ").trim();
const other = /百科|目录|书摘|节选|原文摘录|摘抄|书目|书讯|新书发布|作者简介|内容简介|编辑推荐|在线阅读|购书|商品|评分|定价|试读|影视改编|课程|习题|访谈|误署|同名作品|代笔|编著|主编|译者|并非.{0,10}所著|ISBN/iu;
const noQuotes = (s: string) => s.replace(/“[^”]*(?:”|$)|「[^」]*(?:」|$)|"[^"]*(?:"|$)/gu,"…");

// Only for complete fields after the normal genre and conflict checks.
export function periodicalReading(title: string, author: string, heading: string, excerpt: string): boolean {
  const target = fold(title), name = /^(\p{Script=Han}{2,4})著$/u.exec(fold(author))?.[1];
  if (!name || /编|译|等|撰|校/u.test(name) || !/^\p{Script=Han}{2,16}$/u.test(target)) return false;
  const h = fold(heading), work = "《"+target+"》", raw = fold(excerpt);
  if (!h.includes(work) || /[《》]/u.test(h.replace(work,"")) || other.test(h+"。"+raw)) return false;
  const body = (raw.startsWith(h) ? raw.slice(h.length) : raw).replaceAll(work,"《》");
  if (body.length < 240 || new Set(body).size < 90 || !body.includes(name)) return false;
  const head = h.replace(work,"《》");

  // Distinguish the newspaper reviewer (原署) from the book writer.
  if (/^《》 *(?:〔批评与介绍〕|【批评与介绍】|\(批评与介绍\)|〔书评〕|〔评介〕)$/u.test(head)) {
    const byline = /原署: *[^。:《》]{2,12}。 *原载: *\d{4}年[^。]{0,20}《[^《》]{2,20}》[^。]{0,32}。 *(?:评介图书|所评图书): *(\p{Script=Han}{2,4})(?:著|作)(?=[, 。《])/u.exec(body);
    if (!byline || byline[1] !== name) return false;
    const prose = noQuotes(body.slice(byline.index + byline[0].length)).split(/《[^》]/u,1)[0];
    return prose.length >= 180 && prose.includes(name) && prose.split("《》").length >= 3
      && /读(?:了|完|过|罢)(?:这|本|此|全).{0,14}(?:杂文|杂感|随笔|散文|文章|书)/u.test(prose)
      && /《》[^。!?]{0,72}(?:揭发|揭示|暴露|抨击|反讽|讽刺|表现|批判|刻画|映照)/u.test(prose)
      && /(?:感受|感觉|体会|可见|我以为|我认为|比起|在我看来)/u.test(prose);
  }

  // A series headline can end in an ellipsis. Require a complete thesis
  // and an explicit collection → piece → writer relation in the excerpt.
  const writer = name+"(?:先生|女士)?";
  if (!new RegExp("^"+writer+"的(?:创作|写作|文学)[^《》]{1,42}[—:–-]+ *《》的","u").test(head)) return false;
  if (!/《》的[^《》。!?]{0,15}(?:修辞|笔法|叙事|写法|反讽|语言)/u.test(body.slice(0,160))) return false;
  const link = new RegExp("《》(?:里|中)[^。!?《》]{0,24}《([^《》。!?]{1,22})》[^《》。!?]{0,16}"+writer+"如何(?:借|用|把|以|将|通过)","u").exec(body);
  if (!link || link[1] === target) return false;
  const analysis = noQuotes(body.slice(link.index+link[0].length)).split("《",1)[0];
  return analysis.length >= 180 && analysis.includes(name)
    && /(?:读者|叙述者|人物|比喻|象征|颠倒)/u.test(analysis)
    && /(?:写法|手法|笔法|对比|反讽|讽刺|降格|对照)/u.test(analysis)
    && /(?:精妙|最妙|巧妙|高明|精彩|深刻|耐人寻味|妙在|妙处)/u.test(analysis);
}

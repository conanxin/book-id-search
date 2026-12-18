import { comparisonText } from "./book-web-review-forms.js";

// Limit alternate transliterations to a complete work name. Keep the public
// evidence, search hints, and offsets independent of these comparison copies.
const work = "哈克贝利·费恩历险记";
function fold(text: string) {
  return comparisonText(text.normalize("NFKC")).replace(/\s+/gu, " ").trim()
    .replace(/費/gu, "费").replace(/曆险记/gu, "历险记").replace(/説/gu, "说")
    .replace(/創/gu, "创").replace(/獨/gu, "独").replace(/價/gu, "价").replace(/響/gu, "响")
    .replace(/ ?(?:\*\*)?[·•‧・](?:\*\*)? ?/gu, "·")
    .replace(/马克·?吐温/gu, "马克·吐温")
    .replace(/哈克贝[利里]·?(?:费恩|芬恩?)历险记/gu, work);
}

const catalogWriter = /^(?:\(美国?\)|\[美国?\]|【美国?】)? *马克·吐温 *(?:原?著)?(?: *; *\p{Script=Han}{2,6}译)?$/u;
const excluded = /百科|作品评价|名家点评|名人名言|语录|摘抄|书摘|引文集|评分|内容简介|作者简介|书目|书单|试读|定价|商品|影评|观后感|改编|改写|同名|误署|托名|编译|译者|编者|主编|书评人|评论者|访谈|参考文献|摘要/u;
const conflict = /·马克·吐温|马克·吐温(?:·|译|编|评|改写)|(?:并非|不是|非由|引述|引用|引自|援引|翻译|撰文|评论家) *:? *马克·吐温|(?:作者|著者) *(?:是|为|:) *(?! *马克·吐温)\p{Script=Han}/u;

// The heading, the work credit and the reading must agree. In an essay on
// several books require two local attributions, independent of quoted praise.
const named = /(?:^|[ ,。!?;:])(?:重温|重读|读|评|美国作家)?马克·吐温(?:的(?:长篇)?(?:小说)?|所著的?)《哈克贝利·费恩历险记》/u;
const written = /《哈克贝利·费恩历险记》(?:是(?:由)?|[^《》。]{1,70}。 *这是)(?:美国(?:作家|小说家)?)?马克·吐温(?:所著|创作|撰写)的(?:一部)?(?:长篇)?小说/u;
const created = /《哈克贝利·费恩历险记》(?:诞生|问世)了?, *马克·吐温[^《》。!?]{1,65}(?:刻画|描写|塑造|描绘)/u;
const writerInWork = /(?:^|[ ,。!?;:])马克·吐温在《哈克贝利·费恩历险记》[中里](?:完成|塑造|刻画|揭示|描绘|运用|描写|创造)/u;
const representative = /《哈克贝利·费恩历险记》[^《》。!?]{0,65}(?:被认为是|是)马克·吐温的?代表(?:之)?作/u;
const craft = /语言|口语|方言|叙事|叙述|人物|形象|风格|笔调|小说|写作|寓言|文学/u;
const interpretation = /独特|深刻|体现|揭示|反映|揭露|意义|价值|鲜明|讽刺|创新|开创|反叛|突破|改造|束缚|影响|批判|表现|不失|改变|恰恰|流畅|扎根|革新/u;

export function twainReading(title: string, author: string, heading: string, excerpt: string): boolean {
  if (fold(title) !== work || !catalogWriter.test(fold(author))) return false;
  const h = fold(heading), raw = fold(excerpt);
  if (!h || excluded.test(h + "。" + raw) || conflict.test(h + "。" + raw)) return false;
  const prose = (raw.startsWith(h) ? raw.slice(h.length) : raw)
    .replace(/“[^”]*”|「[^」]*」|『[^』]*』|"[^"]*"/gu, "…");
  const book = "《" + work + "》";
  if (prose.length < 260 || !prose.includes(book) || !prose.includes("马克·吐温")) return false;
  if (/[《》]/u.test(h.replace(book, "")) || /哈克贝利·费恩历险记(?:》的?)?(?:续|外传|后传|前传|新编)/u.test(h + "。" + prose)) return false;
  const focused = h.includes(book) || h === work || /^读哈克贝利·费恩历险记(?:小说)?有感$/u.test(h);
  if (focused) {
    if (!named.test(h) && !named.test(prose) && !written.test(prose) && !created.test(prose) && !writerInWork.test(prose)) return false;
  } else if (!writerInWork.test(prose) || !representative.test(prose)) return false;

  // Keep comparisons with the earlier Tom Sawyer novel in context. Other
  // books end the passage until this work is explicitly named again.
  const local = prose.replace(/《[汤湯]姆·?索[亚亞]历险记》(?:小说)?(?:的(?:续集|姊妹篇)|中就)/gu, "前作");
  const readings = new Set<string>();
  for (const section of local.split(book).slice(1)) {
    const part = section.split("《", 1)[0].slice(0, 340);
    for (const sentence of part.split(/[。!?;]/u)) {
      if (sentence.length >= 20 && craft.test(sentence) && interpretation.test(sentence)) readings.add(sentence);
    }
  }
  return readings.size >= 2;
}

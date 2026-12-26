import { comparisonText } from "./book-web-review-forms.js";

// These are comparison copies. Do not rewrite the title, evidence or query.
function fold(s:string) {
  return comparisonText(s.normalize("NFKC")).replace(/\s+/gu," ").trim()
    .replace(/創/gu,"创").replace(/鎖/gu,"锁").replace(/顯/gu,"显")
    .replace(/後/gu,"后").replace(/畫/gu,"画").replace(/獨/gu,"独")
    .replace(/[•・‧]/gu,"·");
}
const noise=/百科|书目|书单|书摘|摘录自|试读|名家点评|语录|摘要|关键词|推荐理由|好书推荐|图书推荐|作者简介|内容简介|作品简介|商品|购买|购书|评分|库存|定价|品相|编辑推荐|评论汇总|读后感合集|访谈|影评|观后感|改编|同名|代笔|误署|编译|译者|书评人|翻译者|主编|译本|采访|课程|试题|教学|课件|ISBN/iu;
const craft=/人物|主人公|情节|形象|笔法|笔锋|笔调|叙事|叙述|结构|结局|视角|语言|创作技巧|对比|写法|意象|象征|小说|文体/u;
const reading=/揭示|折射|象征|隐喻|体现|反映|反思|深刻|独特|影射|批判|意味|剖析|彰显|暗示|投射|表现|刻画|细腻|荒诞|代表着|在我看来|我认为|我想|我们可以看到|我们尽可以|然而|对照|看作/u;

export function foreignEssay(title:string,author:string,heading:string,excerpt:string):"alias"|"full"|undefined {
  const name=fold(title);
  if(!/^\p{Script=Han}{2,16}$/u.test(name)) return;
  // One named writer, optionally followed by explicitly marked translators.
  const entry=/^\((美|英|法|德|俄|日|美国|英国|法国|德国|俄国|日本)\) *(\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){1,3}) *著(?: *; *\p{Script=Han}{2,6}(?:,\p{Script=Han}{2,6}){0,3}译)?$/u.exec(fold(author));
  if(!entry) return;
  const [,country,writer]=entry;
  const known=/^英国?$/u.test(country) && /^(?:威廉·)?萨[姆默][塞赛]特·毛姆$/u.test(writer) ? "毛姆"
    : /^英国?$/u.test(country) && /^戴维·(?:赫伯特·)?劳伦斯$/u.test(writer) ? "劳伦斯" : undefined;
  const book="《"+name+"》", h=fold(heading), raw=fold(excerpt);
  if(!h.includes(book) || /[《》]/u.test(h.replace(book,"")) || noise.test(h+"。"+raw)) return;
  // A bibliography can follow an original analysis but cannot supply the
  // attribution or any of the required interpretive sentences.
  const text=(raw.startsWith(h)?raw.slice(h.length):raw)
    .split(/参考文献|注释:|参考资料/u,1)[0]
    .replace(/“[^”]*(?:”|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)/gu,"…");
  const short=known??writer;
  const context=(h+"。"+text).replaceAll(writer,short);
  if(new RegExp("(?:引用|引自|援引|译者|编者|评论者|评论家|撰文|并非|非由|不是) *:? *"+short+"|·"+short+"|"+short+"(?:·|译|编|评介)|(?:作者|著者) *(?:为|是|:) *(?!"+short+")\\p{Script=Han}","u").test(context)) return;
  // Only a Latin parenthesis inside the exact title is optional. Another
  // work ends the local scope; do not borrow analysis from it.
  const local=text.replace(new RegExp("《"+name+" *\\([A-Za-z][A-Za-z .,'’-]{2,68}\\)》","gu"),book)
    .replaceAll(book,"《》").split(/《[^》]/u,1)[0];
  if(!local.includes("《》") || local.length<260 || new Set(local).size<90
      || local.split(/[。!?]/u).filter(s=>s.length>=18 && craft.test(s)).length<2 || !reading.test(local)) return;
  const head=h.replace(book,"《》");
  if(/(?:读|重读|再读)《》(?:有感|札记|随想|笔记|读后感)$/u.test(head)
      && local.includes(writer+"的《》") && local.split(writer).length>=3
      && new RegExp(writer+"(?:从|以|通过|笔下|借|写|运用|描写)","u").test(local)) return "full";
  if(!known) return;
  const b=local.replaceAll(writer,short);
  if(b.split(short).length<3) return;
  if(new RegExp("^"+short+"的\\p{Script=Han}{2,16}(?:与|和)《》的(?:创作|叙事|写作|人物塑造)$","u").test(head)
      && /《》(?:如同|仿佛|通过|写出|描写|反映|折射|体现|揭示|表现)/u.test(b)
      && /叙述者|创作技巧|表现手法|创作手法/u.test(b)) return "full";
  const autobiographical=new RegExp("《》(?:\\([A-Za-z][A-Za-z .,'’-]{2,68}\\))?是(?:一本|一部)?(?:带着|带有)?"+short+"的?(?:长篇)?(?:半)?自传(?:色彩的|体)小说","u");
  if(autobiographical.test(b) && /读《》有感$|^《》.{1,8}自己$/u.test(head)
      && /主人公|人物|叙述/u.test(b) && /影射|投射|象征|彰显|折射|剖析/u.test(b)) return "full";
}

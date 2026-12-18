import { singleReviewWriter } from "./book-web-review-candidate.js";
import { writerSpellings } from "./book-web-review-context.js";
import { comparisonText } from "./book-web-review-forms.js";

type Book = { title: string; author: string; isbn: string };
type Card = { id: string; title: string; excerpt: string };

function fold(value: string) {
  return comparisonText(value.normalize("NFKC")).replace(/\s*[·•・‧]\s*/gu, "·")
    .replace(/亞/gu, "亚").replace(/萊/gu, "莱").replace(/創/gu, "创")
    .replace(/\s*([《》])\s*/gu, "$1").replace(/\s+/gu, " ").trim();
}

// Front matter or a commercial page can contain a perfectly good quoted
// essay. A passage from it alone cannot establish an independent article.
const listing = /ISBN|电子书|图书选购|书店|网店|书城|购物|包邮|商品|定价|售价|扫码|图书目录|出版时间|出版日期|出版社[: ]|出版历史|馆藏|图书详情|本书特色|内容简介|作者简介|书籍简介|评分|短评|给这本书评了|读者评论|读者点评|名家推荐|编辑推荐|下载地址|书目推荐|推荐书单|故事梗概|好书推荐|读后感[合大]集|读后感范文|第[一二三四五六七八九十\d]+篇|book introduction|[★☆]{2,}/iu;
const otherFormat = /采访|专访|访谈|改编自|改编版|话剧版|电影版|领衔主演|剧组|影评|影片|观后感|舞台剧|演出|首演|演员|导演|试题|答案解析|教案|教学|课件|备考|课堂实录|新书发布|首发式|新书推介|内容提要|故事摘要|免费阅读|分卷内容|衍生作品|百度百科|互动百科|维基百科|人物生平|作品目录|版权声明:本书/u;
const reviewFrame = /读后|书评|评析|解读|阐释|赏析|批评|探析|论述|——评|书写|思考|重读|细读|品读|读《|评《|有感|研究|笔记|感悟|评论/u;
const focus = /小说家|叙事|叙述|视角|结构|笔法|描写|人物|角色|形象|情节|结局|写作|主题|开头|结尾|语言|意象|象征|隐喻|讽刺|悲剧|喜剧|艺术|手法|风格|作品|作者|剧中|小说|剧本|文本|文体|情感|写法|冲突|命运|对话|独白|心理|细节|情绪|线索|读者/u;
const reading = /揭示|刻画|塑造|折射|反映|表现|表达|体现|暗示|意味|指向|诠释|象征|隐喻|寓意|批判|讽刺|展现|呼应|映照|衬托|反衬|凸显|打破|颠覆|突出|呈现|指出|揭露|揭开|超越|映射|传达|探讨|探究|追问|叩问|反思|描绘|质疑|挑战|隐含|探寻|试图|深刻|巧妙|独特|娴熟|精彩|张力|魅力|极具|最[为有令]|令人|使人|让人|可贵|动人|感人|失败之处|局限|典型|演绎|设计|矛盾|并非|并不|恰恰|不只是|不仅|在于|意味着|我们认为|我认为|我觉得|在我看来|可以看出|值得注意|不同于|对照|写出|融入|渗透|暗含|描写|充分|淋漓|生动|侧面|引人|思考|共鸣|诠释|使得|可见|象征|绝非|然而|实际上/u;
const roles = /译者|编者按|作者访谈|主编|撰文[: ]|书评人[: ]|评论者[: ]|原著改编|改写本|并非.{0,14}所著|不是.{0,14}所著/u;

function analyze(card: Card, book: Book): string | undefined {
  const title = fold(book.title);
  if (!/^[\p{Script=Han}A-Za-z0-9·]{2,20}$/u.test(title)) return;
  const h = fold(card.title), raw = fold(card.excerpt);
  const all = h+"。"+raw;
  if (raw.length < 160 || listing.test(all) || roles.test(all) ||
    /电影|电视|舞台|改编|影视|摘要$|梗概|剧评|英剧|日剧|美剧|剧场|剧情|原文|在线阅读|读后感大全|读后感汇总|合集|讲义|导购|书单|译本|书讯/u.test(h)) return;
  // A brief screen comparison inside an explicitly framed reading can be
  // relevant. The interpretation must concern the novel itself.
  if (otherFormat.test(all.replace(/电影版/gu,"")) ||
    (/电影版/u.test(all) && !(reviewFrame.test(h) && /但小说中/u.test(raw)))) return;
  const writer = singleReviewWriter(book, card);
  if (!writer || !/^\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){0,3}$/u.test(writer.text)) return;
  const foreign = !!writer.countryTagRemoved && writer.text.includes("·");
  if (!foreign && (writer.countryTagRemoved || !/^\p{Script=Han}{2,4}$/u.test(writer.text) ||
    !/^[\p{Script=Han}]{2,4}著(?:[;；]|$)/u.test(book.author))) return;
  const full = writerSpellings(writer).map(fold);
  const last = writer.text.split("·").at(-1)!;
  // Restrict this title variant to the verified work, writer and protagonist.
  const alias = title==="美国的悲剧" && writer.text==="西奥多·德莱塞" && /^(?:美|美国)$/u.test(writer.country??"")
    && h.includes("《美国悲剧》") && /克莱德/u.test(raw);
  const work = "《"+(alias ? "美国悲剧" : title)+"》";
  const pairedHeading = full.some(n=>h.startsWith(title+" ") && h.endsWith(n) &&
    /^(?:\[[\p{Script=Han}]{1,4}\]|\([\p{Script=Han}]{1,4}\))?$/u.test(h.slice(title.length+1,-n.length).trim()));
  if ((!h.includes(work) && !pairedHeading) || /[《》]/u.test(h.replaceAll(work,""))) return;
  const excerpt = (raw.startsWith(h) ? raw.slice(h.length) : raw).split(/参考文献|文献目录|参考书目/u,1)[0];
  const b = excerpt.split("【赏析】").at(-1)!;
  // Never cross into a different quoted work. Only complete, visible
  // sentences are allowed, even if the search excerpt was truncated.
  const scoped = b.replaceAll(work,"《》").replace(/书名叫做《[^《》]{2,20}》(?=.{0,24}改写为《》)/gu,"原书名");
  const firstOther = scoped.search(/《[^》]/u);
  const text = firstOther<0 ? scoped : scoped.slice(0,firstOther);
  const end = Math.max(text.lastIndexOf("。"),text.lastIndexOf("!"),text.lastIndexOf("?"));
  if (end<40) return;
  const body = text.slice(0,end+1).replace(/[“「『"][^”」』"]{14,}[”」』"]/gu,"…")
    .replace(/[“「『][^”」』]{14,}$/u,"");
  const headline = h.replaceAll(work,"《》");
  const span = headline+"。"+body;
  if (/《》(?![^。!?]*《》)[^。!?]{0,10}(?:并非|不是|并非由)[^。!?]{0,16}(?:著|创作|写的)/u.test(span)) return;
  const names = [...full, ...(foreign && last.length>=3 && !/^(?:托尔斯泰|史密斯|布朗|约翰逊|詹姆斯|威廉姆斯|安德森|米勒|马丁)$/u.test(last) ? [last] : [])];
  // All interpolated values are checked Han names with optional middle dots.
  const name = "(?:"+names.map(n=>n.replaceAll("·","·?")).join("|")+")";
  const prefix = "(?:^|[\\s。!?,:;、—–)\\]】]|(?:重读|再读|作家|诗人|剧作家|小说家|读|评|论|析|而|但|是|在|从|由|对))";
  const linked = new RegExp(prefix+name+"(?:的|所著|所写|创作的|笔下的|经典|新作|代表作|(?:的)?(?:长篇|短篇|中篇)?小说|(?:于)?\\d{4}年发表的)?《》", "u");
  const attribution = new RegExp("《》(?:是|为|由|作者:?|的作者是)(?:英国|美国|法国|俄国|德国|日本|作家|小说家|剧作家){0,2}"+name+"(?:的|所著|创作|最早|发表于|经典|著|写于|写的|早期|晚期|代表作|笔下)", "u");
  const action = new RegExp(prefix+name+"(?:先生|更是|着力|有意|精心|特意|反复|并不|擅长|之所以|巧妙地|刻意)?(?:在《》中|在这[里部本]|(?:对|对于|在)[^。!?《》]{1,18}(?:描写|表现|安排|设计|塑造|着墨|刻画|笔触)|通过|笔下|塑造|把|将|创作了|写成|刻画|写出|描绘|以|运用|借助|赋予|描写|安排|采用|设计|创造|选择|构建|营造|表现|揭示|让|用|写的|写作|写了|的(?:笔触|叙事|描写|构思|创作|小说|写作|笔法|艺术))", "u");
  const conflict = /(?:原作者|原著作者|本书作者|作者)\s*(?:[是为]\s*:?|:)\s*([\p{Script=Han}·]{2,22})(?=[，,。!?\s;]|$)|《》(?:是|由|为)([\p{Script=Han}·]{2,20}?)(?:所著|创作的|写的|的(?:长篇|短篇|中篇)?小说)/gu;
  for (const m of span.matchAll(conflict)) {
    const who = (m[1]??m[2]).replace(/^(?:英国|美国|法国|俄国|德国|日本)?(?:作家|小说家|剧作家)?/u,"")
      .replace(/(?:最早出版|早期|晚期)$/u,"");
    if (!new RegExp("^"+name+"(?:最具[\\p{Script=Han}]{2,8})?$","u").test(who)) return;
  }
  // A linked credit to someone else is stronger than a comparison or a
  // reviewer discussing technique under the same title.
  for (const m of span.matchAll(/(?:^|[。!?:,; ])(?:作家|小说家)?([\p{Script=Han}·]{2,18}?)(?:创作的|所著|写的|的小说)《》/gu)) {
    if (!new RegExp("^"+name+"$","u").test(m[1])) return;
  }
  if (foreign && new RegExp("[\\p{Script=Han}]·"+last,"u").test(span) &&
    !full.some(n=>span.includes(n))) return;
  if (/译|评论者|评论家|引述|转述|推荐人/u.test(h) || new RegExp("(?:译者|译自|评论家|采访|推荐人|并非|不是|并不|引用|译|翻译|转述|书评人|编者|撰稿人)[: ]*"+name,"u").test(span)) return;
  if (new RegExp(name+"(?:译|翻译|编译|改写|评论《》|评《》|读《》)","u").test(span)) return;
  const bound = linked.test(span) || attribution.test(body) ||
    new RegExp("《》(?:.{0,10}的)?(?:是|,是|,这(?:部)?是)"+name+"(?:的)?(?:[\\p{Script=Han}]{0,12})(?:成名之作|代表作|长篇小说|短篇小说|处女作)","u").test(body);
  if (pairedHeading && !body.includes("《》")) return;
  const active = action.test(body);
  if (!bound && !active) return;

  const sentences = body.match(/[^。!?]+[。!?]/gu) ?? [];
  const claims = sentences.filter(s=>s.length>=22 && s.length<=360 &&
    (focus.test(s) || action.test(s)) && reading.test(s));
  if (!claims.length) return;
  const local = sentences.some((s,i) => claims.includes(s) && (s.includes("《》") || action.test(s) ||
    (i>0 && action.test(sentences[i-1]) && s.length+sentences[i-1].length<=260)));
  const framed = reviewFrame.test(h) || /【赏析】/u.test(raw);
  // A single strong claim needs an attribution in the same sentence or
  // a second, explicit credit. More distant claims require corroboration.
  if (!bound) {
    if (!local || !active) return;
    if (!body.includes("《》") && (!framed || claims.length<2)) return;
    if (!framed && claims.length<2 && !claims.some(s=>s.includes("《》") && action.test(s))) return;
  } else if (!local && !(framed && claims.length>=2) &&
    !(linked.test(headline) && body.includes("《》") && claims.some(s=>/主题|风格|叙事|结构/u.test(s)))) return;
  return body;
}

export function recoverReviewIds(cards: Card[], book: Book): string[] {
  const ids: string[] = [];
  const seen: string[] = [];
  for (const card of cards) {
    const body = analyze(card,book);
    if (!body) continue;
    const key = body.replace(/[^\p{L}\p{N}]/gu,"");
    // Only suppress a repeated substantive section, never by headline.
    if (key.length>=360 && new Set(key).size>=90 && seen.includes(key)) continue;
    seen.push(key);
    ids.push(card.id);
    if (ids.length===4) break;
  }
  return ids;
}

// Numbered reader contributions can contain convincing individual passages.
// A compilation is not one more independently attributable article.
export function singleReviewArticle(card: Card): boolean {
  const text = fold(card.title + "。" + card.excerpt);
  return !/(?:书评|读后感|阅读感想|读书心得|读书笔记|读者感言|读者感悟)\s*[(（]?(?:[二三四五六七八九十]|[2-9]|1\d)[)）]?\s*[:、.。]|(?:书评|读后感|读书心得)(?:汇编|集锦|选登|合集|汇总|精选|[两二三四五六七八九十\d]+篇)/u.test(text);
}

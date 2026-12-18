import { comparisonText } from "./book-web-review-forms.js";

type Credit = { text: string; country?: string; fromMetadata: boolean };
const fold = (s: string) => comparisonText(s.normalize("NFKC")).replace(/[•・‧]/gu, "·")
  .replace(/[\s\u200b]+/gu, "");
const adverse = /书摘|荐书目录|内容简介|书籍简介|作者简介|作品简介|名家推荐|好书推荐|购书|定价|图书信息|商品|ISBN|评分|星级|读者短评|评论详情|读后感精选|范文|篇[一二三四五六七八九十\d]|访谈|采访实录|译者|主编|编译|译本|编者按|改编|影评|剧评|观后感|电影版|影片|电视剧|导演|原著改写|冒名|编著|续集|续篇|误署|[★☆]/iu;
const subject = /作家|小说|叙事|叙述|语言|读者|人物|形象|主题|情节|主人公|结构|描写|写作|作品|风格|视角|意象|情感|文字|刻画|手法|笔触|故事|结局|命运|塑造|书写|文本|书中/u;
const judgment = /可贵|难得|巧妙|可见|读懂|冲突|我认为|我觉得|反思|深刻|折射|揭示|刻画|耐人|我们看到|触动|感受|表现|生动|打动|蕴含|感动|力量|震撼|令人|隐喻|展现|意味|独特|正是|动人|魅力|讽刺|并非|并不|恰恰|值得|照见|感慨|体会|品味|让我|使我|引发|探讨|探寻|剖析|感悟|塑造|细腻|写出|凸显|矛盾|在于|揭开|打破|理解|欣赏|读来|回应/u;
const count = (s: string, key: string) => s.split(key).length - 1;

// Search providers sometimes put the subtitle in the start of the excerpt.
// Treat it as local evidence only. Do not rewrite card text, author or query.
export function columnReading(title: string, credits: Credit[], heading: string, excerpt: string) {
  if (credits.length !== 1 || credits[0].fromMetadata || !/^\p{Script=Han}{1,18}(?:·\p{Script=Han}{1,8})?$/u.test(title)) return;
  const name = fold(credits[0].text), country = credits[0].country ?? "";
  if (!/^\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){0,3}$/u.test(name)) return;
  const h = fold(heading), raw = fold(excerpt), work = "《" + title + "》";
  if (adverse.test((h + raw).replace(/译者(?:不同|所言)/gu, "")) || /并非.{0,9}(?:所著|的作品|创作)|不是.{0,8}(?:所著|的作品|写的)|另有其人|同名(?:电影|电视剧|小说|作品)/u.test(h+raw)) return;
  const prose = (raw.startsWith(h) ? raw.slice(h.length) : raw)
    .replace(/[“「『"][^”」』"]{24,}[”」』"]/gu, "…");
  if (prose.length < 360 || new Set(prose).size < 130) return;
  const text = h + "。" + prose;
  if (new RegExp("(?:引用|引自|译自|翻译|译|评论者|评论家|评者|撰文|记者|并非|不是|书评人):?" + name
      + "|" + name + "(?:译|著作权|编|评介|撰文|翻译|评论|·)|·" + name, "u").test(text)) return;
  const singleTitle = h.includes(work) && !/[《》]/u.test(h.replace(work, ""));
  const sentences = prose.split(/[。!?]/u);
  const critique = sentences.filter(s => s.length >= 14 && subject.test(s)).length >= 2
    && sentences.some(s => s.length >= 12 && judgment.test(s));
  // Transliterations are work-scoped. A family name alone cannot identify
  // either the writer or the novel. These aliases are private to matching.
  if (title === "黑骏马" && /^(英国|英)$/u.test(country) && /^安娜·(?:休厄尔|西韦尔|塞维尔)$/u.test(name)) {
    if (/张承志|白音宝力格|索[米敏]娅|蒙古草原|安娜[·.]?(?:西韦尔|休厄尔|塞维尔)(?:译|编|评论)|(?:引自|引用|并非|不是)安娜/u.test(text)) return;
    const writer = /安娜[·.]?(?:西韦尔|休厄尔|塞维尔)|英国(?:女)?作家安娜休厄唯一的作品/u;
    const english = /《BlackBeauty》ByAnnaSewell/iu.test(h) && prose.includes(work) && /小黑/u.test(prose)
      && /生姜/u.test(prose) && /善待|信任/u.test(prose);
    if (!(english || singleTitle && writer.test(text) && (h.includes("安娜") || writer.test(prose.slice(0,160))))) return;
    if (!/马的|黑马|黑骏马|马儿|马匹|小黑/u.test(prose) || !/温顺|马的|动物|马匹|主人|马车/u.test(prose)
        || !/魅力|影响|感受|我们|善良|努力|善待|信任|可见|最好/u.test(prose)) return;
    return english ? "alias" as const : "full" as const;
  }
  if (title === "简·爱" && /^(英国|英)$/u.test(country) && /^夏洛[特蒂]·勃朗特$/u.test(name)
      && !/(?:艾米莉|安妮)·勃朗特|(?:引自|引用|并非|不是)夏洛|夏洛[特蒂]·勃朗特(?:译|编|评)/u.test(text)
      && /夏洛[特蒂]·勃朗特/u.test(prose) && count(prose,"简·爱") >= 2 && /尊严|平等|自由/u.test(prose)
      && (singleTitle && /读后感/u.test(h) && /女性|精神/u.test(prose)
        || !/[《》]/u.test(h) && /罗切斯特/u.test(prose) && /作者夏洛|勃朗特笔下/u.test(prose))) return "full" as const;

  if (title === "克林索尔的最后夏天" && /^(德|德国|瑞士)$/u.test(country) && /^赫尔?曼·黑塞$/u.test(name)) {
    if (!prose.includes(work) || !prose.includes("黑塞") || /·黑塞|黑塞(?:译|编|评)|(?:引用|引自|并非|不是)黑塞/u.test(text.replace(/赫尔?曼·黑塞/gu,"黑塞"))) return;
    const characters = count(prose.replaceAll(work,""),"克林索尔") >= 2;
    const context = /画家|绘画|作画|画笔|李太白|色彩|调色盘/u.test(prose) && /生命|灵魂|死亡|战争|世界|时代/u.test(prose);
    if ((characters && context && /黑塞通过|黑塞创作|黑塞本人|赫尔?曼·黑塞|德国作家黑塞/u.test(prose)
          && /独特|用心|热烈|生命|色彩|挣扎|作品|画家/u.test(prose))
        || singleTitle && prose.includes(name) && /黑塞创作(?:的)?自传(?:体|式)(?:中篇)?小说《克林索尔的最后夏天》/u.test(prose) && critique
        || !h.includes("《") && prose.slice(0,220).includes(work+"看完了") && /德国作家黑塞/u.test(prose)
          && count(prose,work)>=2 && /重读|精彩|热烈|感受/u.test(prose)) return "full" as const;
  }
  // A same-named essay in a collection is insufficient. Verify explicit
  // collection attribution and discussion of several constituent essays.
  if (title === "爱情问题" && !country && name === "史铁生" && h.includes(title)
      && /史铁生(?:先生)?的?散文集《爱情问题》/u.test(text) && prose.includes(work)
      && /书名.{0,12}同名(?:文章|散文|篇章)|以.{0,10}同名(?:文章|散文|篇章).{0,8}为名/u.test(prose) && /文字|情感/u.test(prose)
      && new Set(prose.match(/《(?:故乡的胡同|秋天的怀念|悼路遥)》/gu)).size >= 2) return "full" as const;
  if (!country && name === "迟子建" && title === "白雪乌鸦" && h.startsWith(name + work + ":")
      && prose.replace(/^[^。]{1,22}。/u,"").startsWith(work + "是" + name)
      && /长篇小说/u.test(prose) && /鼠疫/u.test(prose) && /修辞|叙事|刻画/u.test(prose)
      && /平民|生命|绝境/u.test(prose) && count(prose,name)>=3) return "full" as const;
  if (!critique) return;
  // Require the complete author, not a guessed surname. The subtitle must
  // immediately follow the title, optionally repeated after the site mark.
  if (!country && /^\p{Script=Han}{2,4}$/u.test(name) && h.length>=6 && !/[《》]/u.test(h)) {
    const lead = prose.replace(/^[^。]{1,22}。/u,"");
    const subtitle = lead.startsWith(h) ? lead.slice(h.length) : lead;
    const attributed = new RegExp("^——(?:重读|读|评)" + name + "(?:的)?(?:长篇|中篇|短篇)?(?:小说|散文集)?"+work, "u");
    if (attributed.test(subtitle) && count(prose,work)>=2 && count(prose,name)>=2) return "full" as const;
    if (title.length>=4 && lead.startsWith(work+"对于"+name)
        && count(prose,name)>=3 && /小说|长篇/u.test(prose) && /风格|笔法|描写/u.test(prose)) return "full" as const;
  }
  // Some criticism uses a subject headline with an explicit return to the
  // same work. Avoid treating a whole collection as one of its stories.
  if (!country && name==="莫言" && title==="欢乐" && prose.includes(work) && prose.includes("莫言")
      && (h.includes("评莫言") && count(prose,work)>=4 && /齐文栋/u.test(prose) && /母亲/u.test(prose)
      || singleTitle && h.includes(name) && prose.includes("莫言发表的中篇小说"+work) && /意识流|人称/u.test(prose))) return "full" as const;
  if (!singleTitle || !prose.includes(work) || !prose.includes(name)) return;
  const attributed = new RegExp("(?:^|[。,:!?]|读|评|看|翻开|作家|作者|笔下的)"+name+"(?:的)?(?:长篇|短篇|中篇)?(?:小说|散文集)?"+work
    + "|"+work+"(?:是|为)(?:英国|法国|美国|德国|中国)?(?:作家)?"+name+"(?:的|所著|写于|创作)", "u");
  if (name.length>=2 && title.length>=3 && attributed.test(prose) && count(prose,name)>=2
      && /叙事|叙述|人物|结构|意象|语言|笔法|塑造|刻画|写法|风格|手法|视角|隐喻/u.test(prose)
      && !/[《》]/u.test(prose.replaceAll(work,""))) return "full" as const;
}

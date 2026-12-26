import { comparisonText } from "./book-web-review-forms.js";

// A fresh opening after a complete ending, or several independently
// dated users, is stronger evidence than the word 范文 or 有用 alone.
function feedbackList(heading: string, excerpt: string): boolean {
  const body = comparisonText(excerpt.normalize("NFKC")).replace(/\s+/gu, " ");
  const votes = body.match(/\d+ 有用 [^。!?]{1,32} 20\d\d-\d\d-\d\d \d\d:\d\d(?::\d\d)?/gu);
  if (votes && votes.length >= 2) return true;
  const parts = body.match(/(?:读后感|读书心得|阅读感想) *(?:范文|篇) *[一二三四五六七八九十\d]+/gu);
  if (parts && new Set(parts).size >= 2) return true;
  const work = comparisonText(heading).match(/《[\p{Script=Han}·]{2,18}》/u)?.[0];
  if (!work || !/有感|读后感|读书心得/u.test(heading)) return false;
  const start = new RegExp("[。!?] +(?:今天|昨天|最近)[, ]*(?:当)?我(?:又)?(?:看|读)完了?"+work+"(?:这本书)?(?:时|后|,)", "u").exec(body);
  if (!start || start.index<180) return false;
  const first = body.slice(0,start.index), next = body.slice(start.index);
  return first.includes(work) && /值得|回味|推荐|亲切|启发|感动|难忘/u.test(first.slice(-80))
    && /这本书是|本书是|作者是|这本书讲/u.test(next.slice(0,140)) && next.length>=180;
}

// A single content veto applies before strict, recovered and manual options.
// "出版" or "百科" in critical prose alone does not make a listing.
export function publicationPanel(heading:string, excerpt:string):boolean {
  const text=comparisonText((heading+" "+excerpt).normalize("NFKC")).replace(/\s+/gu,"");
  // Mixed promotional prose can end with an antique book listing. Require
  // both an edition/condition cue and physical inventory or selling evidence.
  const usedBook = /旧书|二手书|旧版书|旧书店|绝版书|二手图书/u.test(text)
    && /自然旧|品相[:为]|内页(?:干净|整洁|完好|无)|无涂画|无笔迹|无划线|无缺页|几成新|[一二三四五六七八九0-9]成新/u.test(text)
    && /淘宝百科|商品详情|库存|售价|包邮|收藏这本|出版社.{0,24}开本|[0-9]+开本|现货|下单|入手价|拍下/u.test(text);
  return feedbackList(heading,excerpt) || usedBook || /(?:百度百科|搜狗百科|互动百科|百科词条)/u.test(text)
      && (/播报编辑|编辑播报|参考资料|收录.{1,24}的书籍|词条目录|出版信息|词条统计/u.test(text)
        || /词条摘要.{0,160}基本介绍/u.test(text) && /书名:/.test(text)
          && /作者:/.test(text) && /出版社:/.test(text) && /出版年:|页数:|装帧:/.test(text))
    || /(?:图书来源|图书馆配书|U书快借|馆藏地|借阅服务)/u.test(text)
      && /(?:配送范围|借阅期限|借阅次数|可借数量|图书配送|预约借书)/u.test(text);
}
type Credit={text:string;country?:string;fromMetadata:boolean};
const fold=(s:string)=>comparisonText(s.normalize("NFKC")).replace(/[‧•・]/gu,"·")
  .replace(/話/gu,"话").replace(/繆/gu,"缪").replace(/誕/gu,"诞").replace(/結/gu,"结")
  .replace(/紗/gu,"纱").replace(/過/gu,"过").replace(/後/gu,"后").replace(/倫/gu,"伦")
  .replace(/顯/gu,"显").replace(/爭/gu,"争").replace(/徵/gu,"征").replace(/壓/gu,"压")
  .replace(/強/gu,"强").replace(/\s+/gu," ").trim();

// Treat the short form as local evidence only for the identified writer.
// Never substitute a family name into public text or discovery queries.
function authorIdentity(credit:Credit) {
  if (!credit.country || credit.fromMetadata) return;
  const name=fold(credit.text);
  if (/^(?:法国|法)$/u.test(credit.country) && name==="阿尔贝·加缪") return "加缪";
  if (!/^(?:英|英国)$/u.test(credit.country)) return;
  if (/^(?:威廉·)?萨[默姆][塞赛]特·毛姆$/u.test(name)) return "毛姆";
  if (/^戴维·(?:赫伯特·)?劳伦斯$/u.test(name)) return "劳伦斯";
}

// Short credits can be strong enough to match works across transliterations,
// but cannot distinguish unrelated writers with the same family name.
// Limit this restriction to surnames for which we recognize catalog spellings.
function compatibleSurname(person:Credit) {
  const name=fold(person.text), family=name.split("·").at(-1);
  if (!name.includes("·")) return true;
  switch (family) {
    // Both first-name transliterations occur in catalogued Hemingway
    // editions. Keep the exception for an explicit full byline below.
    case "海明威":
      return (!person.country || /^(美|美国)$/u.test(person.country)) && /^(?:欧内斯特|厄纳斯特|厄内斯特)·海明威$/u.test(name);
    case "莎士比亚":
      return (!person.country || /^(英|英国)$/u.test(person.country)) && /^威廉·莎士比亚$/u.test(name);
    case "狄更斯":
      return (!person.country || /^(英|英国)$/u.test(person.country)) && /^(查尔斯|查理)·狄更斯$/u.test(name);
    case "屠格涅夫":
      return (!person.country || /^(俄|俄国|俄罗斯)$/u.test(person.country)) && /^(?:伊|伊凡|伊万)(?:·(?:谢|谢尔盖耶维奇))?·屠格涅夫$/u.test(name);
    case "黑塞":
      return /^(?:德|德国|瑞士)$/u.test(person.country??"") && /^赫尔?曼·黑塞$/u.test(name);
    case "吐温":
      return /^(?:美|美国)$/u.test(person.country??"") && name==="马克·吐温";
    case "加缪": case "劳伦斯": case "毛姆":
      return authorIdentity(person)===family;
    case "肖洛霍夫":
      return /^(苏|苏联|俄|俄罗斯)$/u.test(person.country ?? "") && /^米哈[依伊]尔(?:·亚历山德罗维奇)?·肖洛霍夫$/u.test(name);
    case "陀思妥耶夫斯基": case "陀斯妥耶夫斯基":
      return /^(俄|俄国|俄罗斯)$/u.test(person.country ?? "") && /^(?:费|费[奥奧]多尔)(?:·米哈[依伊]洛维奇)?·陀[思斯]妥耶夫斯基$/u.test(name);
    case "契诃夫":
      return /^(俄|俄国|俄罗斯)$/u.test(person.country ?? "") && /^安东?(?:·巴甫洛维奇)?·契诃夫$/u.test(name);
    case "巴尔扎克": case "大仲马": case "小仲马": case "福楼拜": case "莫泊桑": case "雨果":
      return /^(法|法国)$/u.test(person.country ?? "")
        && /^(?:[奥欧]诺雷(?:·德)?·巴尔扎克|亚历山大·[大小]仲马|[格居古]斯塔夫·福楼拜|居伊(?:·德)?·莫泊桑|维克多(?:·马里)?·雨果)$/u.test(name);
    case "克罗宁": case "伍尔夫":
      return /^(英|英国)$/u.test(person.country ?? "")
        && /^(?:阿(?:奇博尔德)?·约(?:瑟夫)?·克罗宁|弗吉[尼妮][亚娅]·伍尔夫)$/u.test(name);
    case "德莱塞": case "斯坦贝克":
      return /^(美|美国)$/u.test(person.country ?? "")
        && /^(?:西奥多·德莱塞|约翰(?:·[埃欧]内斯特)?·斯坦贝克)$/u.test(name);
    case "王尔德":
      return /^(英|英国|爱|爱尔兰)$/u.test(person.country ?? "") && name === "奥斯卡·王尔德";
    case "尼采":
      return /^(德|德国)$/u.test(person.country ?? "") && /^弗里德里希(?:·威廉)?·尼采$/u.test(name);
    default: return true;
  }
}

export function ambiguousByline(credits:Credit[], heading:string, excerpt:string) {
  if (credits.length!==1 || credits[0].fromMetadata || compatibleSurname(credits[0])) return false;
  const name=fold(credits[0].text);
  // An explicit full byline can refer to a different person. A translator's
  // credit, a quotation or a substring of a longer dotted name cannot.
  const explicit=(v:string)=>{
    const parts=fold(v).split(name);
    return parts.slice(1).some((after,i)=>!/(?:·|引自|引用|评论者|译者|主编|撰文|翻译|编者|评论家|并非|不是) *:? *$/u.test(parts[i])
      && !/^ *(?:·|译|主编|编译|评介|评论|撰文)/u.test(after));
  };
  return !explicit(heading) && !explicit(excerpt);
}

const pageNoise=/书单|书讯|推荐理由|好书推荐|导读版|教案|课程简介|读后感精选|读后感大全|读后感[（(]?\d|篇[一二三四五六七八九十]|合集|汇编|简介|书摘|作者介绍|词条|评分|图书来源|当当网|出版日期|推荐语|定价|百科|在线阅读|购买|书评人|译者|采访|访谈|对谈|剧评|影评|改编|电影版|电视剧|舞台剧|关键词|摘要[: ]|参考文献|主编|编著|译本|[★☆]|\b(?:isbn|abstract|film|movie|reviewed by)\b/iu;
const conflict=/并非|不是.{0,8}(?:所著|写的|创作的)|同名|误署|转述|另有其人|书评作者|评论者[: ]|翻译者|改写本|续集|续篇|前传|冒名|外传/u;
const analysis=/叙事|叙述|语言|结构|形象|人物|意象|主人公|荒诞|笔法|写法|表现|手法|象征|描写|思想|命运|隐喻|寓意|刻画|主题|精神|情节|风格|人性|反抗|哲学|写作|表达|故事|读者/u;
const appraisal=/读完|我认为|在我看来|感受|意味|令人|体现|揭示|探讨|深刻|细腻|独特|其实|然而|意义|荒诞|价值|赞同|隐喻|象征|反映|表现|批判|反思|读者|看似|用力过猛|巧妙|读懂|启示|探寻|觉得/u;

export function foreignReading(title:string,credits:Credit[],heading:string,excerpt:string) {
  if (!credits.length || !/^\p{Script=Han}{1,18}$/u.test(title)) return;
  const primary=credits[0], full=fold(primary.text);
  const known=authorIdentity(primary);
  // For any other surname require the complete catalog name in the discussion
  // as well as a syntactic work attribution. Do not infer names from suffixes.
  const allowFull=credits.length===1 && !!primary.country && !primary.fromMetadata
    && /^\p{Script=Han}{1,8}(?:·\p{Script=Han}{2,8}){1,3}$/u.test(full);
  const family=known ?? (allowFull ? full.split("·").at(-1) : undefined);
  if (!family) return;
  const target=fold(title), h=fold(heading);
  let b=fold(excerpt);
  // A trailing group marked 著 is ambiguous. It is not dropped generally.
  // Only recognize an explicit first-writer/work relation, never alter the catalog.
  if (credits.length>1 && !(credits.length===2 && family==="加缪" && target==="西西弗神话"
      && !credits[1].fromMetadata && /^\p{Script=Han}{2,4}(?:,\p{Script=Han}{2,4}){1,3}$/u.test(fold(credits[1].text))
      && !fold(credits[1].text).split(",").some(n=>(h+b).includes(n)))) return;
  const alias=known==="加缪" && target==="西西弗神话" && h.includes("《西西弗的神话》");
  const work="《"+(alias?"西西弗的神话":target)+"》";
  if (!h.includes(work) || /[《》]/u.test(h.replace(work,"")) || pageNoise.test(h+" "+b)
      || conflict.test(h+" "+b) || /电影|导演|主演|剧照|银幕/u.test(h+" "+b.replace(/像是?看了(?:一部)?电影/gu,""))) return;
  if (b.startsWith(h)) b=b.slice(h.length);
  b=b.replace(/[“「『"][^”」』"]{18,}[”」』"]/gu,"…");
  if (b.length<280 || new Set(b).size<90 || !appraisal.test(b)
      || b.split(/[。!?]/u).filter(s=>s.length>=16 && analysis.test(s)).length<2) return;
  if (!known && (/(?:引用|引自|译者|译自|评论家|编者|翻译|援引)[: ]*$/u.test(b.split(full)[0]) || !b.includes(full) || !h.includes(work) || target.length<2 || !b.includes(work))) return;
  if (known==="加缪" && target==="西西弗神话" && !alias)
    b=b.replace(/《西西弗的神话》(?=是阿尔贝·加缪的哲学随笔)/gu,work);
  const writer=!known ? full : family==="劳伦斯"? /(?:戴维·(?:赫伯特·)?|D[.·] *H[.·] *)劳伦斯/giu
    : family==="毛姆" ? /(?:威廉·)?萨[默姆][塞赛]特·毛姆/gu : /阿尔贝·加缪/gu;
  const text=typeof writer==="string" ? (h+"。"+b).replaceAll(writer,family) : (h+"。"+b).replace(writer,family);
  if (new RegExp("(?:作者|作家|小说家)[: ]*(?!"+family+")\\p{Script=Han}{2,6}的?"+work,"u").test(text) || text.split(family).length<3 || new RegExp("[·•・]"+family+"|"+family+"(?:[·•・]|译|编|评论|评介)|(?:援引|引用|引自|译者|编者|评论家|评论者|借用)"+family,"u").test(text)
      || new RegExp("《"+target+"[^》]","u").test(text)) return;
  const before="(?:^|[ ,。—:;!?|])";
  const named=new RegExp(before+"(?:精读|试论|解读|重读|再读|品读|读完|读|评|论)?"+family+"(?:的|的小说|小说|散文|的散文|的作品)?"+work,"u");
  const isWork=new RegExp(work+"(?:是|为)"+family+"(?:创作的|的(?:长篇|小说|哲学随笔|代表作|作品))","u");
  const relation=named.test(text)||isWork.test(text);
  if (!known && !relation) return;
  if (target.length===1) {
    if (family!=="劳伦斯" || !/D[.·] *H[.·] *劳伦斯/iu.test(b) || !h.includes(work+"人物")
        || !b.includes(work+"的结尾") || !/探讨|剖析/u.test(h+b) || !/人物/u.test(b) || !/赞同|象征|思想/u.test(b)) return;
  } else if (!relation) {
    const question=!!known && h.includes(work+":") && h.endsWith(family)
      && b.includes(family+"的安排") && /人物/u.test(b) && /作者|主人公/u.test(b);
    const interpretation=known==="加缪" && target==="西西弗神话" && h.includes("读"+work)
      && /加缪[^。]{0,10}(?:把|将)西西弗斯写成/u.test(b) && /加缪的描写/u.test(b);
    if (!question && !interpretation) return;
  }
  return alias?"alias" as const:"full" as const;
}

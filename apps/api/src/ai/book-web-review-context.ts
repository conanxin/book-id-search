// These are alternative full names for the same catalog writer, never
// interchangeable surnames. Compare privately, preserving the displayed text.
type Writer = { text:string; country?:string; fromMetadata:boolean; countryTagRemoved?:boolean };
const spellings = [
  ["弗吉尼亚·吴尔夫","弗吉尼亚·伍尔夫","弗吉尼亚·伍尔芙","弗吉尼亚·吴尔芙","维吉尼亚·吴尔芙","维吉尼亚·伍尔芙"],
  ["简·奥斯汀","简·奥斯丁"],
  ["查蒂·史密斯","扎迪·史密斯"],
];

export function writerSpellings(w: Writer) {
  return (/^(英|英国)$/u.test(w.country??"") && spellings.find(row=>row.includes(w.text))) || [w.text];
}

function clean(s:string) {
  return s.normalize("NFKC").replace(/\s*[·•・‧]\s*/gu,"·").replace(/亞/gu,"亚")
    .replace(/萊/gu,"莱").replace(/納/gu,"纳").replace(/創/gu,"创").replace(/術/gu,"术")
    .replace(/運/gu,"运").replace(/極/gu,"极").replace(/無/gu,"无").replace(/說/gu,"说");
}

// Use the exact title, before any masking of short titles. A credited
// reference and a literary claim must both be present in the same scope.
export function creditedReading(heading:string, excerpt:string, title:string, writers:Writer[]) {
  if (writers.length!==1 || !/^\p{Script=Han}{2,18}$/u.test(title)) return false;
  const w=writers[0];
  if (w.fromMetadata || !w.countryTagRemoved || !/^\p{Script=Han}{1,9}·\p{Script=Han}{3,9}$/u.test(w.text)) return false;
  const names=writerSpellings(w);
  const work="《"+title+"》";
  const h=clean(heading), b=clean(excerpt).split(/参考文献|参考书目|文献目录|特别声明/u,1)[0];
  const all=h+"。"+b;
  if (/《[^《》]*《|》[^《》]*》/u.test(h) || /(?:不是|并非|从未|并未|没有)(?:由)?[^。!?]{0,12}(?:所著|创作|写下|所写)/u.test(all)) return false;
  if (/电影|改编|演出|导演|舞台|剧评|复习|课堂|课件|教材/u.test(h) || !all.includes(work) || /资料卡|读者评分|商品|译者|翻译|主编|译本|改编自|话剧演出|舞台演出|演出现场|导演访谈|导演说|影评|影视|电影版|导购|简介|题库|原文摘录|教学|教案|试题|练习题|馆藏|百科全书|访谈|专访|书单|评分及书评|编辑推荐|读后感范文|读后感合集|读后感大全|读书报告合集|不是.{0,12}所著|并非(?:由|作家)?[^，,。()]{0,12}《/u.test(all)) return false;
  const full="(?:"+names.map(n=>n.replace("·","[·.]?")).join("|")+")";
  const surname=w.text.split("·")[1];
  const start="(?:^|[\\s。!?,;:—–-])";
  const author=new RegExp("^"+full+"$","u");
  for (const [,other] of all.matchAll(/(?:原作者|原著者|本书作者|作者)(?:是(?!为)|系|为|:)\s*([\p{Script=Han}·]{2,18})(?=$|[\s。!?,;])/gu)) {
    if (!author.test(other) && other!==surname) return false;
  }
  if (/^(?:影评人|评论家|评论者|译者|采访|记者|撰文|改写者|作者访谈)/u.test(h)) return false;
  const creditedElsewhere=new RegExp(start+"(?:作家|小说家)?([\\p{Script=Han}·]{2,16}?)(?:所著|写下了?|创作了?)"+work,"gu");
  for (const [,other] of b.matchAll(creditedElsewhere)) {
    if (!author.test(other) && other!==surname) return false;
  }
  const declared = new RegExp(work+"(?:是|由|为)([\\p{Script=Han}·]{2,18}?)(?:所著|创作|写的|所写)","gu");
  for (const [,other] of all.matchAll(declared)) {
    if (!author.test(other) && other!==surname) return false;
  }
  // Two-work criticism needs an entire, explicitly attributed argument about
  // the requested book. A list of titles or a discussion of its peer fails.
  const pair=/^《([^《》]+)》(?:与|和)《([^《》]+)》[:—]/u.exec(h);
  if (pair && pair[1]!==pair[2] && [pair[1],pair[2]].includes(title)) {
    if ((h.match(/《/gu)??[]).length!==2 || /书单|选读|推荐|合集|合订|套装|导读|梗概|内容提要/u.test(h)) return false;
    return new RegExp(start+full+"在"+work+"的?(?:结尾|开头|结局|叙述中|描写中|最后一章)[^。!?《》]{6,90}"+
      "(?:以此|借此|从而)(?:来)?(?:表达|揭示|表现|展现|反映|批判|凸显|讽刺)[^。!?《》]{6,70}。","u").test(b);
  }
  if (/《|》/u.test(h.replaceAll(work,""))) return false;
  // A newspaper headline may be followed immediately by the actual byline.
  // Require both a complete subtitle and a second authorship statement.
  if (!h.includes(work)) {
    if (/[《》]/u.test(h) || h.length<5 || h.length>60 || !b.startsWith(h) || /[!?]|目录|活动|报道|书目|合集|推荐|速读/u.test(h)) return false;
    for (const name of names) {
      const subtitle=new RegExp("^"+h.replace(/[.*+?^$()|[\]\\]/gu,"\\$&")+"[^《》。!?]{0,22}。\\s*——(?:重读|读|评)"+name+"的?"+work+"\\s","u");
      if (subtitle.test(b) && new RegExp("(?:作家|小说家)"+name+"在(?:成名作|小说|处女作)?"+work+
        "中[^。!?《》]{0,20}(?:动人|深刻|独特|精彩|出色)[^。!?《》]{2,30}。","u").test(b)) return true;
    }
    return false;
  }
  const body=b.startsWith(h) ? b.slice(h.length) : b;
  const primary=body.split(new RegExp("《(?!"+title+"》)","u"),1)[0];
  const headCredit=new RegExp(start+"(?:读|评|重读)?"+full+"的?"+work+"(?:[:—]|$|书评|读后感)","u").test(h);
  if (headCredit && (new RegExp(work+"不仅是对[^《》。!?]{2,35}的挑战,也是对[^《》。!?]{2,30}的挑战。","u").test(primary)
    || /(?:意象|引子|叙事|节奏|结构|线索|隐喻|对照|意蕴|象征)[^《》。!?]{0,35}(?:呼应|象征|揭示|凸显|暗示|体现|折射|表现|反衬|烘托)[^《》。!?]{5,70}。/u.test(primary)
    || /既呼应[^《》。!?]{2,26}(?:节奏|结构|主题|旋律|意象),也是[^《》。!?]{4,30}。/u.test(primary))) return true;
  if (names.length>1 && names.some(n=>h.startsWith(n.split("·")[1]+work)) &&
    new RegExp(work+"[^《》。!?]{0,22}(?:这|那)[^《》。!?]{0,15}是"+full+
      "[^《》。!?]{0,14}(?:技巧|叙事|笔法)[^《》。!?]{1,22}(?:极限|成功|独特|鲜明)[^《》。!?]{0,60}。","u").test(primary)) return true;
  if (/书评|读后感|读书随笔|读书札记/u.test(h) &&
    new RegExp(start+full+"的(?:早期|后期|晚期|代表)?(?:作品|小说|名著)"+work+
      "(?:是|以|写|描|通过)[^《》。!?]{4,90}。","u").test(primary)) return true;
  // The family name needs two matching credits, one with a country and
  // professional role, plus an independent judgment about the writing.
  const country = ({美:"美国",英:"英国",法:"法国",德:"德国",俄:"俄国"} as Record<string,string>)[w.country??""] ?? w.country;
  if (!country || !/^\p{Script=Han}{2,5}$/u.test(country)) return false;
  if (new RegExp(start+surname+work+"(?:究竟|到底|[:—]|是|书评)","u").test(h) &&
    new RegExp(work+"是"+country+"(?:自然主义|现代主义|浪漫主义|现实主义|批判现实主义)?(?:作家|小说家)"+surname+
      "的(?:第[一二三四五六七八九十]+部|代表性|著名|成名)?(?:长篇|短篇|中篇)?小说[,。]","u").test(primary)
    && /(?:作者|作家|文学|写作|小说|笔触|人物)[^《》。!?]{0,62}(?:揭示|展现|刻画|塑造|反映|描写|揭露|批判|表现)[^《》。!?]{5,70}。/u.test(primary)) return true;
  return false;
}

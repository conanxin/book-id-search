// Public literary titles, keyed to one catalog writer, never used to expand a
// query, certify an edition or change the public spelling. Surnames alone
// cannot select a row. Add a title and its author together.
type Entry = {
  authors: string[];
  english: string;
  country: string;
  otherCountries?: string[];
  families: string[];
  works: Record<string,string>;
};

const concordance: Entry[] = [
  { authors:["弗吉尼亚·伍尔夫","弗吉尼娅·伍尔夫","弗吉尼亚·伍尔芙"], country:"英", english:"Virginia Woolf",
    families:["伍尔夫","伍尔芙"], works:{"奥兰多":"Orlando","远航":"The Voyage Out","一间自己的房间":"A Room of One's Own","自己的房间":"A Room of One's Own","幕间":"Between the Acts","海浪":"The Waves","达洛维夫人":"Mrs Dalloway","到灯塔去":"To the Lighthouse"} },
  { authors:["简·奥斯丁","简·奥斯汀"], country:"英", english:"Jane Austen", families:["奥斯丁","奥斯汀"],
    works:{"诺桑觉寺":"Northanger Abbey","曼斯菲尔德庄园":"Mansfield Park","理智与情感":"Sense and Sensibility","劝导":"Persuasion","爱玛":"Emma"} },
  { authors:["罗伯特·路易斯·斯蒂文森","罗伯特·路易斯·史蒂文森","罗伯特·路易斯·斯蒂文生","罗伯特·史蒂文森"], country:"英",
    english:"Robert Louis Stevenson", families:["斯蒂文森","史蒂文森","斯蒂文生"], works:{"化身博士":"The Strange Case of Dr Jekyll and Mr Hyde","金银岛":"Treasure Island","诱拐":"Kidnapped"} },
  { authors:["威廉·莎士比亚"], country:"英", english:"William Shakespeare", families:["莎士比亚"],
    works:{"莎士比亚十四行诗":"Shakespeare's Sonnets","罗密欧与朱丽叶":"Romeo and Juliet","李尔王":"King Lear","奥赛罗":"Othello","第十二夜":"Twelfth Night","理查三世":"Richard III","冬天的故事":"The Winter's Tale","哈姆雷特":"Hamlet","暴风雨":"The Tempest","麦克白":"Macbeth","威尼斯商人":"The Merchant of Venice","仲夏夜之梦":"A Midsummer Night's Dream"} },
  { authors:["奥斯卡·王尔德"], country:"爱尔兰", otherCountries:["英","英国"], english:"Oscar Wilde", families:["王尔德"],
    works:{"道林·格雷的画像":"The Picture of Dorian Gray"} },
  { authors:["查尔斯·狄更斯","查理·狄更斯"], country:"英", english:"Charles Dickens", families:["狄更斯"],
    works:{"荒凉山庄":"Bleak House","小杜丽":"Little Dorrit","匹克威克外传":"The Pickwick Papers","董贝父子":"Dombey and Son","老古玩店":"The Old Curiosity Shop","艰难时世":"Hard Times","双城记":"A Tale of Two Cities","雾都孤儿":"Oliver Twist","远大前程":"Great Expectations"} },
  { authors:["马克·吐温"], country:"美", english:"Mark Twain", families:["马克·吐温"],
    works:{"汤姆·索亚历险记":"The Adventures of Tom Sawyer","汤姆索亚历险记":"The Adventures of Tom Sawyer","哈克贝利·费恩历险记":"Adventures of Huckleberry Finn","王子与贫儿":"The Prince and the Pauper"} },
  { authors:["约翰·斯坦贝克","约翰·斯坦培克"], country:"美", english:"John Steinbeck", families:["斯坦贝克","斯坦培克"],
    works:{"小红马":"The Red Pony","伊甸之东":"East of Eden","愤怒的葡萄":"The Grapes of Wrath","人鼠之间":"Of Mice and Men","珍珠":"The Pearl","罐头厂街":"Cannery Row"} },
  { authors:["欧内斯特·海明威","厄内斯特·海明威"], country:"美", english:"Ernest Hemingway", families:["海明威"],
    works:{"流动的盛宴":"A Moveable Feast","乞力马扎罗的雪":"The Snows of Kilimanjaro","老人与海":"The Old Man and the Sea","永别了，武器":"A Farewell to Arms","太阳照常升起":"The Sun Also Rises"} },
];

type Credit = { text:string; fromMetadata:boolean; country?:string };
const fold = (s:string) => s.normalize("NFKC").replace(/亞/gu,"亚").replace(/麗/gu,"丽").replace(/銀/gu,"银")
  .replace(/島/gu,"岛").replace(/蘭/gu,"兰").replace(/諾/gu,"诺").replace(/覺/gu,"觉").replace(/創/gu,"创")
  .replace(/(?<=\p{Script=Han})\s*[·•・.]\s*(?=\p{Script=Han})/gu,"·").replace(/’/gu,"'").replace(/\s+/gu," ").trim();
const listing = /百科|图书详情|评分|评级人数|用户推荐指数|书籍介绍|内容简介|购买|借阅|书目|图书定价|编辑推荐|新书发布|课件|读后感范文|【荐书】|好书推荐|电影|影视|影评|观后感|话剧|剧场|演员|演出|舞台|[★☆]{2}|\b(?:ratings|summary and study guide|goodreads|film review|movie review|stage production|buy now|add to cart)\b/iu;
const role = /(?:书评人|译者|编者|评论者|撰文|翻译|改编|并非|不是|并不是|非由|误署|误传|并未|未曾|并无|否认|并不|勿将|并不是由)[^。!?;]{0,22}$/u;

// A memoir can cite chapters before it identifies the book. Re-enter at a
// complete sentence with explicit attribution and interpretation. Never join
// an author from one sentence to a claim about an unrelated title.
function memoirReading(h: string, body: string, work: string, original: string, family: string) {
  if (/线上共读|阅读打卡|分享会|读书会|新书推荐|名家推荐|文章摘录|书单|导购|电子书/u.test(h)
      || /译者|书评人|翻译|原作者|本书作者|作者[是:]|并非|不是|编者|非由|误署|改写自/u.test(body)) return;
  const exact = "《"+work+"》";
  if (/[《》]/u.test(h.replaceAll(exact,""))) return;
  const sentences = body.split(/[。!?;]/u);
  // All interpolated values come from the closed concordance.
  const attribution = new RegExp(exact+"(?:既是|是|由)"+family+"(?:对|记录|回忆|描绘|所写|写下|笔下)", "u");
  if (h.includes(exact) || (/^书评/u.test(h) && h.endsWith(family+","+work))) {
    for (const sentence of sentences) {
      if (!attribution.test(sentence)) continue;
      const statement = sentence.slice(sentence.indexOf(exact)+exact.length);
      if (!statement.replaceAll(exact,"").includes("《") && /回忆|重建|写作|叙事|描绘/u.test(statement)
          && /亦是|也可以说|不过|却是|并不只是|不仅|折射|意味着/u.test(statement))
        return "full" as const;
    }
  }

  // A bilingual headline needs both the credited original and an explicit
  // translation of the title, with a judgment about the writing.
  const credit = family+"的 "+original+" 是回忆录";
  if (h.endsWith("读 "+original) && h.includes(work)
      && sentences.some(s => s.includes(" "+credit) || s.startsWith(credit))
      && body.includes("中文译名"+exact) && /书名.{0,14}(?:意境|含义|意味|象征|合适|生动)/u.test(body))
    return "alias" as const;
}

// Compare punctuation only inside an explicit, complete writer credit.
// A quoted title and its author must be in the same authorship clause.
function creditedEssay(credit: Credit, target: string, h: string, body: string) {
  const name = fold(credit.text);
  if (!credit.country || !/^\p{Script=Han}{1,6}$/u.test(credit.country) || !/^\p{Script=Han}{2,9}(?:·\p{Script=Han}{2,9}){1,3}$/u.test(name)
      || !/^\p{Script=Han}{3,16}$/u.test(target)) return false;
  const work = "《"+target+"》";
  if (!h.includes(work) && ![target+"读后感",target+"的读后感"].includes(h)) return false;
  if (/[《》]/u.test(h.replaceAll(work,"")) || !/读后感|读《|书评|评《/u.test(h)
      || /大全|多篇|合集|好评率|访谈|编译|译者|翻译|主编|改编|书单|商品|读后感\s*\d|[二三四五六七八九十\d]篇|作者[为是:]|原作者|误署|误传|并非作者/u.test(h+body)
      || !/我(?:认为|觉得|读|感到|更|不禁)|让我|使我|在我看来|人性|象征|意味|隐喻|叙事|讽刺/u.test(body)) return false;
  const country = credit.country.replace(/国$/u,"");
  const origin = country.length===1 ? country+"国" : credit.country;
  const author = "(?:"+name+"|"+name.replaceAll("·","")+")";
  // Only validated catalog country tags, bounded Han-only names and works above enter the regex.
  const forward = new RegExp(work+"是(?:由)?(?:[0-9]{1,2}世[纪记])?([\\p{Script=Han}]{1,6})作家"+author+"(?:写的|所著|创作的)","u");
  const reverse = new RegExp(origin+"作家"+author+"(?:所著|创作|写)(?:的)?(?:长篇|科幻|短篇|中篇|经典)?(?:小说|作品)?"+work,"u");
  for (const sentence of body.split(/[。;!?]/u)) {
    if (/[《》]/u.test(sentence.replaceAll(work,"")) || /并非|不是|非由|否认|评论者|原著|误认|并不|书评人|撰文/u.test(sentence)) continue;
    const direct = forward.exec(sentence);
    if (direct && direct[1].replace(/国$/u,"") === country) return true;
    const inverse = reverse.exec(sentence);
    if (inverse && !/非|未|不|无/u.test(sentence.slice(Math.max(0,inverse.index-2),inverse.index))) return true;
  }
  return false;
}

// Special translations are useful only within the matching author's entry.
// A mention of an actor inside a novel is insufficient on its own.
function variantEssay(target: string, h: string, body: string) {
  if (/原作者|作者[是为:]|并非.{0,6}所著|误署|改编|剧评|舞台剧|导演|演出阵容|观众|演技|访谈|摘录|习题|试题|推荐语|书单/u.test(h+body)) return;
  if (target==="莎士比亚十四行诗" && h.includes("莎翁") && body.includes("莎士比亚")) {
    if ((h.startsWith("莎翁《十四行诗》") && body.includes("莎翁《十四行诗》") && /第\d+首/u.test(body) && /诗章|意象|修辞/u.test(body))
        || (!/[《》]/u.test(h) && body.includes("莎士比亚十四行诗共154首") && /诗体|结构|韵律/u.test(body) && /歌颂|抒发|讽刺|象征/u.test(body)))
      return "alias" as const;
  }
  if (target==="道林·格雷的画像" && /^王尔德《道[林连]·[格葛]雷的画像》:[^《》]{6,}$/u.test(h)
      && /道[林连]/u.test(body) && body.includes("画像") && /自欺|虚伪|讽刺|象征|揭示|折射|隐喻|意味/u.test(body))
    return "alias" as const;
}

// Return the literal linked work, not a fabricated excerpt. English titles
// must carry a complete byline in the headline. A city, character, film,
// unrelated author or adjacent quote in the body cannot make this match.
export function linkedReading(title:string, credits:Credit[], heading:string, excerpt:string, cut:boolean) {
  if (credits.length !== 1 || credits[0].fromMetadata) return;
  const credit=credits[0], name=fold(credit.text), target=fold(title);
  const entry=concordance.find(e => Object.hasOwn(e.works,target) && e.authors.includes(name)
    && (!credit.country || credit.country===e.country || credit.country===e.country+"国" || e.otherCountries?.includes(credit.country)));
  const h=fold(heading), raw=fold(excerpt);
  const novel = entry && target==="道林·格雷的画像";
  const screened = novel && !/剧评|舞台剧|导演|观众|演技|改编|\b(?:stage review|theatre review|cast|directed by|adaptation)\b/iu.test(raw)
    ? raw.replace(/舞台|演员|演出|stage production/giu,"") : raw;
  if (raw.length<140 || listing.test(h+"。"+screened) || /(?:电影|影视|rating|film|movie|stage|screen|adaptation)/iu.test(h)) return;
  const body=(cut ? raw.slice(0,Math.max(0,raw.search(/[。!?.][^。!?.]*$/u)+1)) : raw)
    .split(/参考文献|参考书目|文献目录/u,1)[0].replace(/[“「『"][^”」』"]{18,}[”」』"]/gu,"…");
  if (body.length<80) return;
  if (!cut && creditedEssay(credit,target,h,body)) return "full" as const;
  if (!entry) return;
  if (!cut && variantEssay(target,h,body)) return "alias" as const;
  const original=entry.works[target], writer=entry.english;
  if (target==="流动的盛宴" && !cut) {
    const memoir=memoirReading(h,body,target,original,entry.families[0]);
    if (memoir) return memoir;
  }
  const frame=h.toLowerCase().replace(/\s+[–—-]\s+by\s+/u," by ").replace(/\s*:\s*/gu,": ");
  const by=(original+" by "+writer).toLowerCase(), possessive=(writer+"'s "+original).toLowerCase();
  // Accept the comma only between the full work and its complete byline.
  // A named reading column also needs first-hand criticism in the prose.
  const punctuated = (original+", by "+writer).toLowerCase();
  const column = /^(?:[a-z]+(?: [a-z]+){0,2}'s )?(?:bookshelves|bookshelf|reading notes|book reviews): /u.exec(frame);
  const columnReview = column && [by,punctuated].includes(frame.slice(column[0].length))
    && /\b(?:i (?:think|love|found|wonder|read|reread|return|felt|admire)|in my view|for me)\b/iu.test(body)
    && /\b(?:irony|characteri[sz]ation|narrat(?:or|ive|ion)|structure|metaphor|imagery|satire|symbolism|point of view)\b/iu.test(body)
    && !/\b(?:reading list|synopsis|plot summary|publisher's description|study questions|book club pick|reading guide|interview)\b/iu.test(body);
  const numbered = frame.replace(/^(?:(?:horror|fiction|classic|mystery|fantasy) )?book review (?:#|no\.? )?\d{1,4}: /u,"");
  const serial = numbered!==frame && numbered.replace(/ \((?:1[5-9]|20)\d\d\)$/u,"")===by;
  const dash = [" – "," — "," - "].some(separator => frame===("review: "+original+separator+writer).toLowerCase());
  const critical = (serial || dash) && /\bnovel(?:la)?\b/iu.test(body)
    && /\b(?:gothic|irony|moral|themes?|narrat(?:or|ive|ion)|imagery|symbolism|satire|metaphor)\b/iu.test(body)
    && !/\b(?:synopsis|plot summary|reading guide|study questions|publisher's description|book club pick|interview)\b/iu.test(body);
  if (critical || columnReview || [by,punctuated,possessive].some(pair=>["book review: ","review: ","review of ","book review of ","analysis of ","literary analysis of ","a review of "]
    .some(prefix=>frame===prefix+pair) || [pair+" – independent book review",pair+" book review",pair+" – book review"].includes(frame))) {
    if (/\b(?:reviewed by|translated by|not (?:written )?by|adapted by|misattributed to|its author is|the author is)\s+[a-z]/iu.test(body)
      || /(?:本书作者|原作者|作者是|原著作者)/u.test(body)) return;
    return "alias" as const;
  }

  const work="《"+target+"》";
  if (!h.includes(work) || /[《》]/u.test(h.replaceAll(work,"")) || /访谈|译本|读者分享|推荐语|梗概|摘录|习题|参考答案/u.test(h)) return;
  if (!cut && entry.families.some(f => h.startsWith("为什么说"+f+"的这本"+work) && body.includes(f+"的这本"+work))
      && !/作者[是为:]|原作者|误署|新书推荐|访谈/u.test(body)
      && /(?:以为|原以为)[^。]{2,40}(?:没想到|却发现|其实)/u.test(body)
      && /前言|序言|人物|结局|命运|叙事/u.test(body)) return "full" as const;
  const section=body.replaceAll(work,"《》").split(/《[^》]/u,1)[0];
  const text=h.replaceAll(work,"《》")+"。"+section;
  const names=[...entry.authors,...entry.families];
  // Only names from the literal table above enter these patterns.
  const writerPattern="(?:"+names.map(n=>n.replaceAll("·","·?")).join("|")+")";
  const boundary="(?:^|[\\s,。!?:;、—(]|(?:英国|美国|作家|小说家|剧作家|是|由|提到|读|评|论|但|而|谈及))";
  const creditPattern=new RegExp(boundary+writerPattern+"(?:创作该书|创作了《》|在《》中|的(?:作品|小说|悲剧|喜剧)?《》|试图告诉读者|笔下的|写的是|通过|塑造了|借此|刻画了|写尽|运用|描写了|采用了|巧妙地|赋予了)","gu");
  const claims=/(?:本书的?作者|原著作者|原作者|作者)\s*(?:[是为]\s*:?|:)\s*(?:英国|美国)?(?:作家|小说家|剧作家)?([\p{Script=Han}·]{2,24})(?=[,。!?\s;]|$)|《》(?:是|由|为)([\p{Script=Han}·]{2,24}?)(?:所著|创作的|写的|的(?:小说|悲剧|作品|喜剧))/gu;
  let linked=false;
  for(const m of text.matchAll(claims)) {
    if (!names.some(n=>n.replaceAll("·","")===(m[1]??m[2]).replaceAll("·","")) || role.test(text.slice(0,m.index))) return;
    linked=true;
  }
  if (/(?:译者|翻译|译本|书评人|评论者|撰文|并非|并不是|不是|误署|否认|原著改编|编译者)[^。!?;]{0,14}(?:通过|借此|采用|试图|所著|创作|在《》)/u.test(text)) return;
  if (/《》[^。!?]{0,12}(?:并非|不是|并不是)|(?:另有其人|并非作者|并非原作者)/u.test(text)) return;
  const paired=new RegExp("《》(?:是|由|为)(?:英国|美国)?(?:作家|小说家|剧作家)?"+writerPattern+"(?:的(?:作品|小说|悲剧|喜剧)|所著|创作|\\d{4}年出版)","gu");
  for(const pattern of [paired,creditPattern]) for(const m of text.matchAll(pattern)) {
    if (!role.test(text.slice(0,m.index+m[0].search(/[\p{Script=Han}《]/u))) && !/^(?:译|翻译|改编)/u.test(text.slice(m.index+m[0].length))) linked=true;
  }
  if (!linked || section.length<100) return;
  const review=/书评|读《》|读后感|有感|评析|解读|作品点评|思考|悲剧|觉醒|意象|隐喻|叙事|象征|批评|评论|分析|主义/u.test(h)
    || /(?:结构|叙事|形象|艺术|手法|暗示|隐喻|刻画|表现|语言|人物|悲剧|矛盾|成长|解脱|文学|象征|意义|价值观)/u.test(section);
  if (review && /意味着|试图|并非|并不|在于|读者|然而|我认为|使我|让我|写尽|不同|揭示|塑造|刻画|展现|冲突|描写|折射|风格|深刻|决裂|写的是|象征|讽刺|巧妙|启示/u.test(section))
    return "full" as const;
}

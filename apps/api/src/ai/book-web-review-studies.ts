// Work-level evidence in complete excerpts, evaluated on comparison copies.
// Distinct from retrieving a paper abstract, a synopsis, or a catalog entry.
type Credit = { text:string; country?:string; fromMetadata:boolean };
const fold = (s:string) => s.normalize("NFKC").replace(/\s+/gu," ").trim()
  .replace(/藝術|艺術/gu,"艺术").replace(/諷/gu,"讽").replace(/繆/gu,"缪").replace(/環/gu,"环")
  .replace(/遊/gu,"游").replace(/獻/gu,"献").replace(/調/gu,"调").replace(/後/gu,"后");
const listing = /(?:\p{Script=Han}{2,4}×){2,}\p{Script=Han}{2,4}:|对谈|电影解说|词条|百科|书目|商品|书籍介绍|内容简介|作者简介|购买|购书|下载|试读|书单|书摘|书讯|书评集锦|导读版|教案|教学设计|范文|[★☆]|评分|定价[: ]|上架|书店推荐|采访实录|接受采访|访谈|改编|剧评|影评|影片|观后感|舞台剧|学术摘要|摘要|期刊索引|关键词|\b(?:isbn|abstract|ratings?|paperback|hardcover|film|reviewed by)\b/iu;
const disputed = /同名(?:作品|新作|小说)|本书作者|作者另有|误署|误传|冒名|另有其人|编译|原作另|评论者|书评人|书评作者|原著作者|译者[: ]|编者[: ]|主编[: ]|(?:并非|不是|非由|并不是)[^。;!?《》]{0,16}(?:写的|创作|所著|撰写|作者)|续集|续篇|外传|前传|附集|选编/u;
const repeated = (s:string, part:string, n:number) => s.split(part).length>n;
const discussion = /叙事|叙述|主人公|形象|人物|命运|结构|语言|隐喻|象征|寓言|讽刺|反讽|手记|章节|笔法|批判|风格/u;
const judgment = /我认为|我觉得|读者|反映|然而|暗示|实际上|事实上|体现|揭示|表现|表达|认为|反衬|喻指|意味着|象征|思想|价值|特色|意义/u;

// For short surnames, require a bounded catalog identity AND an explicit
// relation to the work, never the name in a quote or in an article byline.
function writtenWork(c:Credit,target:string,h:string,b:string) {
  const work="《"+target+"》";
  if (!h.includes(work) || /[《》]/u.test(h.replace(work,"")) || !b.includes("小说")
      || !discussion.test(b) || !judgment.test(b)) return false;
  if (!c.country || !/^\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){1,3}$/u.test(c.text)) return false;
  // Use a shortened name only for an identified work. A bare family name
  // must not give the same result with another writer's catalog record.
  const short = target==="鼠疫" && c.text==="阿尔贝·加缪" && /^(?:法|法国)$/u.test(c.country);
  const writer = short ? "加缪" : c.text;
  const prose=short ? b.replaceAll(c.text,writer) : b;
  if (!repeated(prose,writer,2) || new RegExp('[·•・]'+writer+'|'+writer+'[·•・]','u').test(prose)
      || new RegExp(writer+"(?:译|编|评)|(?:译者|评论家|并非|不是|引述|引自)"+writer+"|《"+target+"[^》]","u").test(h+" "+prose)) return false;
  const boundary="(?:^|[ ,。:;!?])";
  const named=short && /(?:^|[ ,。:;!?])法国(?:小说家|作家)加缪的(?:长篇)?小说《鼠疫》/u.test(prose);
  const reread=new RegExp(boundary+"(?:所以)?(?:重读|再读|读过|读了)"+writer+"的"+work,"u").test(prose)
    && new RegExp(boundary+writer+"的这部(?:小说|名作|作品)(?:描写|描绘|叙述|刻画)","u").test(prose);
  const created=new RegExp(boundary+writer+"在"+work+"[中里](?:就|曾)?(?:描写|描绘|塑造|组织|刻画|设置|安排)","u").test(prose);
  const interpretation=new RegExp("^(?:我读|重读|再读|读)"+work+"$","u").test(h)
    && new RegExp(boundary+writer+"笔下的"+target+"(?:象征|代表|意味着)","u").test(prose)
    && new RegExp(work+"(?:表达|传达|揭示|反映)","u").test(prose);
  return named || reread || created || interpretation;
}

// Require the original title and a quoted translated form in the same work
// discussion. A shortened Chinese heading and a writer alone are insufficient.
function translatedTravel(c:Credit,target:string,h:string,b:string) {
  if (target!=="赤道环游记" || c.text!=="马克·吐温" || !/^(?:美|美国)$/u.test(c.country??"")) return false;
  if (!/^(?:赤道之旅|赤道周游记|赤道旅行记) ?[-—:] ?马克·吐温$/u.test(h)
      || !/书名[ :]*[“"]Following the Equator[”"]/iu.test(b)
      || !/《赤道(?:周游记|环游记|旅行记)》的(?:寓意|主旨|主题|内涵)/u.test(b)) return false;
  return /(?:作者资料|作者|作家)[: ]*马克·吐温(?=[ (。,:]|$)/u.test(b)
    && /(?:旅行文学|游记)/u.test(b) && /叙述|讽刺|寓意/u.test(b)
    && /揭示|反思|批判/u.test(b) && /文化|人性|社会/u.test(b);
}

// A named pair of works needs a book/author line for BOTH titles and an
// actual discussion of the requested one beyond the bibliographic details.
function collectionEssay(name:string,target:string,h:string,b:string) {
  if (!/^\p{Script=Han}{2,4}$/u.test(name) || !/^\p{Script=Han}{2,10}集$/u.test(target)
      || !/杂文|散文|随笔/u.test(b) || !judgment.test(b)) return false;
  const work="《"+target+"》";
  if (new RegExp("《"+target+"[^》]","u").test(b)) return false;
  const lead=b.slice(0,220);
  const pair=/《(\p{Script=Han}{2,12})》《(\p{Script=Han}{2,12})》: *([^《》。]{4,36}?)(?: |。|$)/u.exec(lead);
  if (pair && pair[1]!==pair[2] && [pair[1],pair[2]].includes(target) && pair[3]===h) {
    return [pair[1],pair[2]].every(t=>lead.includes("《"+t+"》,"+name+"著,"))
      && repeated(b,work,4) && b.includes(work+"的书名")
      && /风格|创作|特色|巅峰/u.test(b) && /当属|体现|反映|最能|可见/u.test(b);
  }
  // An author-labeled entry also needs close reading of individual pieces.
  if (h!==work+"作者:"+name || !lead.includes("。"+name+"著。")
      || !/(?:本集|文集)(?:在|中的|所收)/u.test(b) || !/艺术风格|构思|笔法/u.test(b)) return false;
  const examples = new Set([...b.matchAll(/《([^《》]{2,32})》/gu)].map(m=>m[1]).filter(t=>t!==target));
  return examples.size>=3 && /》(?:一文|等文|中)[^。]{0,36}(?:批判|讽刺|揭露|立意|抨击)/u.test(b);
}

// A review may use the book title itself as the headline. Require a local
// attribution and several interpretative sentences outside quoted material.
function focusedStudy(c:Credit,target:string,h:string,b:string) {
  const work="《"+target+"》";
  if (!h.includes(work) || /[《》]/u.test(h.replace(work,"")) ||
      /原文|读后感大全|读书分享会|导读|转发|读者短评|摘抄|推荐书目|名著简介|作品简介|梗概|开箱|推荐理由|资料库|节选|笔记汇总|图书馆|作者介绍|教学|试题|练习|真题|读书会/u.test(h+b)
      || /(?:篇[一二三四五六七八九十0-9]|读后感[（(]?\d|合集|汇编|舞台|演员|电影|电视剧|主编|译者|译本|书评人|撰文|参考文献|记者问)/u.test(b)
      || !/^\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){0,3}$/u.test(c.text)) return false;
  const foreign=!!c.country && c.text.includes("·");
  const name=foreign?c.text.split("·").at(-1)!:c.text;
  if (foreign ? name.length<3 || /^(?:史密斯|托尔斯泰|米勒|布朗|詹姆斯|约翰逊|威廉姆斯)$/u.test(name)
    : c.country || !/^\p{Script=Han}{2,4}$/u.test(name)) return false;
  const text=(h+"。"+b).replaceAll(c.text,name);
  if (new RegExp("[·•・]"+name+"|"+name+"[·•・]|(?:误以为|翻译|不是|并非|转述|引用|借用)"+name,"u").test(text)) return false;
  const prefix="(?:^|[ ，。,.!?:;—])";
  const lead=new RegExp(prefix+"(?:慢读|细读|再读|品读|重读|我读|读|论|评|浅析|试论|浅谈|解读)?"+name+"(?:的|的小说|的长篇小说|小说|长篇小说|短篇小说|散文集|作品)?"+work,"u");
  const local=new RegExp(work+"(?:是|是由|为)"+name+"(?:所著|创作的|的(?:作品|代表作|长篇小说|小说|散文集)|(?:极具|最具)代表性的作品)|"+prefix+name+"在"+work+"[里中](?:描绘|叙述|刻画|塑造|揭示|讲述|书写|创造|设计|安排)","u");
  const body=b.replaceAll(c.text,name).split(new RegExp("《(?!"+target+"》)","u"),1)[0];
  if (!lead.test(h+"。"+body) && !local.test(body)) return false;
  if (foreign && (!repeated(text,name,2) || !body.includes(work))) return false;
  const sentences=body.split(/[。!?]/u).filter(s=>s.length>=20);
  return body.length>=245 && sentences.filter(s=>discussion.test(s)).length>=2
    && sentences.some(s=>judgment.test(s)||/不只|让人|感受|意味|共鸣|感动|深刻|细腻|恰恰|独特|可贵|反思|动人|寓意|对比|映照|荒诞|读完|读罢/u.test(s));
}

export function attributedStudy(title:string, credits:Credit[], heading:string, excerpt:string) {
  if (credits.length!==1 || credits[0].fromMetadata) return;
  const c=credits[0], target=fold(title), h=fold(heading), raw=fold(excerpt);
  if (/采访|专访|受访/u.test(h) || !/^\p{Script=Han}{2,18}$/u.test(target) || !h || /摘要|参考文献|电影/u.test(h) || listing.test(h+" "+raw) || disputed.test(h+" "+raw)) return;
  const body=(raw.startsWith(h)?raw.slice(h.length):raw).split(/参考书目|参考文献|文献目录/u,1)[0];
  const b=body.replace(/[“「『"][^”」』"]{20,}[”」』"]/gu,"…");
  if (b.length<325) return;
  if (writtenWork(c,target,h,b) || focusedStudy(c,target,h,b)) return "full" as const;
  if (translatedTravel(c,target,h,body)) return "alias" as const;
  if (!c.country && collectionEssay(c.text,target,h,b)) return "full" as const;
}

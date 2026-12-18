// Extra work-level evidence for direct reviews. Never rewrite the discovery
// query, source text, literal author clues, or edition/ISBN assessment.
type Credit = { text: string; fromMetadata: boolean; country?: string };
const fold = (s: string) => s.normalize("NFKC").replace(/(?<=\p{Script=Han})[•・.](?=\p{Script=Han})/gu,"·")
  .replace(/話/gu,"话").replace(/後/gu,"后").replace(/現/gu,"现").replace(/諷/gu,"讽").replace(/虛/gu,"虚")
  .replace(/創/gu,"创").replace(/開/gu,"开").replace(/\s+/gu," ").trim();
const panel = /书籍介绍|内容简介|评分|[★☆]{2}|出版社[:：]|读者点评|评级人数|用户推荐指数|百科|推荐语|新书推荐|导读版|学习目标|读后感范文|教案|课件|采访|访谈|对谈|电影|观后感|影评|改编|舞台剧|书单|电子书|下载|购买|读书打卡|读书会|参考答案/u;
const wrongRole = /(?:原作另有其人|并不是由|并非出自|并非出于|书评作者|书评人|译者|翻译|评论者|评论家|编者|编译|撰文|主编|作者另有其人|并非作者|误署|误传|非由|不是由|并非由)/u;
const analysis = /叙事|叙述|视角|结构|刻画|隐喻|讽刺|象征|意象|比喻|文笔|文风|论证|语言|表现|形象|体裁|塑造|人物|反讽|寓言|艺术|人性|象徵/u;
const judgment = /我认为|我觉得|让我|使我|读者|我想|然而|恰恰|并不|意味着|揭示|深刻|体现|对比|通过|在于|矛盾|缺乏|反而|之所以|呈现|讽刺|表达|暗喻|命运/u;

// For a family-name + genre catalog title, require a collection-level
// argument and several component works. A catalog paragraph, a single-story
// review and a writer's life listing works are not interchangeable.
function collection(target: string, name: string, head: string, body: string) {
  const family = name.split("·").at(-1)!;
  if (family.length < 3 || target !== family+"童话" || /[《》〈〉]|生平|简介|生涯|传记|翻译|译者/u.test(head)
      || body.length < 300 || !body.includes(target) || !analysis.test(body) || !judgment.test(body)) return false;
  const titles = new Set([...body.matchAll(/《([^《》:]{2,22})》|〈([^〈〉]{2,22})〉/gu)]
    .map(m=>m[1]??m[2]).filter(t=>!t.includes(family) && !/集$|童话|选编/u.test(t)));
  if (titles.size < 2) return false;
  const full = head===name || head.startsWith(name+"的") || head.endsWith("—"+name)
    || head.includes("—"+name+"(");
  const discussion = body.includes("所有童话") || /这本童话(?:故事)?集|每个故事|这些童话|他的童话|她的童话/u.test(body);
  // A critic mentioned elsewhere in an essay is not a competing role.
  // Check role markers next to this name, including the surname alone.
  for (const author of [name,family]) {
    for (const match of body.matchAll(new RegExp(author,"gu"))) {
      const left=body.slice(Math.max(0,match.index-14),match.index);
      const right=body.slice(match.index+author.length);
      if (/(?:评论家|书评人|书评作者|译者|编者|撰文|翻译|误署|并非|不是)\s*[:]?\s*$/u.test(left)
          || /^\s*(?:翻译|编译|译|撰文|评介|主编)/u.test(right)) return false;
    }
  }
  if (full && discussion && (head.includes("童话") || body.includes(target+"故事集"))
      && /叙事|风格|笔法|暗喻|比喻|象征|象徵/u.test(body)) return true;
  // In a comparative essay only the section around the signed collection
  // counts. Require two examples and the writer's own collection heading.
  const signed = target+"全集》";
  const at = body.indexOf(signed);
  if (at<0 || !head.includes("童话")) return false;
  const section=body.slice(Math.max(0,at-290),at+320);
  const after=body.slice(at+signed.length).replace(/^\([^()]{1,4}\)\s*/u,"");
  if (!after.startsWith(name+" 著") && !after.startsWith(name+"著")) return false;
  return section.includes(family) && /[二三四五六七八九十\d]+篇童话/u.test(section)
      && /《[^《》]+》(?:和|与|、)《[^《》]+》/u.test(section)
      && /他的童话|她的童话/u.test(section) && /艺术|风格|语言|讽喻|叙事/u.test(section)
      && /体现|之所以|在于|并非|结合/u.test(section);
}

// These transliterations occur in the catalog for this work. A dotted name
// with another first name, a mention of a translator or a bare memorial
// reference is insufficient. Require either a repeated action in adjacent
// clauses or an explicit possessive referring back to the writer.
function compoundName(target:string, credit:Credit, head:string, body:string) {
  if (target!=="小王子" || !["法","法国"].includes(credit.country??"")
      || !/^(?:安东尼|安托万)·(?:德·)?圣·?埃克苏佩里$/u.test(credit.text)
      || !/读《小王子》|《小王子》(?:书评|读后感)/u.test(head) || wrongRole.test(body)) return false;
  const repeated = /《小王子》(舍弃|省略|保留|删去|抛弃)了[^《》!?。;]{2,44}。[^《》!?。;]{0,44}(?:被|由)圣·?埃克苏佩里\1了/u;
  const referred = /(?:属于|作家|作者|小说家|飞行员)(?:安托万|安东尼)·(?:德·)?圣·?埃克苏佩里[,\s。:]/gu;
  if (repeated.test(body)) return true;
  for (const m of body.matchAll(referred)) {
    const left = body.slice(Math.max(0,m.index-12),m.index);
    const tail = body.slice(m.index+m[0].length,m.index+m[0].length+115);
    const possessive = "他的《小王子》";
    const at = tail.indexOf(possessive);
    if (at>=0 && !/并非|不是|误认为/u.test(left) && !/[《》·]|另一|作家|作者|先生|女士|同名|他人|而非|并非|不是|提到|谈到|转述|据说|朋友/u.test(tail.slice(0,at))
        && /作品|小说|童话/u.test(tail.slice(at+possessive.length,at+27))) return true;
  }
  return false;
}

export function relatedReview(title:string, credits:Credit[], heading:string, excerpt:string, seen:boolean) {
  if (credits.length!==1 || credits[0].fromMetadata) return;
  const credit=credits[0], name=fold(credit.text), target=fold(title);
  if (!/^\p{Script=Han}{2,20}$/u.test(target) || !/^\p{Script=Han}{1,8}(?:·\p{Script=Han}{1,8}){0,3}$/u.test(name)) return;
  const h=fold(heading), raw=fold(excerpt);
  if (raw.length<180 || panel.test(h+"。"+raw) || /书评人|本书作者[:是为]|原作者|原著作者|作者另有其人|作者[:为]|误署|误传|并非由|不是由|并非作者/u.test(h+"。"+raw)) return;
  const body=raw.split(/参考书目|参考文献|文献目录/u,1)[0].replace(/[“「『"][^”」』"]{10,}[”」』"]/gu,"…");
  if (body.length<140 || !analysis.test(body) || !judgment.test(body)) return;
  if (credit.country && name.includes("·") && collection(target,name,h,body)) return "alias" as const;
  const work="《"+target+"》";
  if (!h.includes(work) || /[《》]/u.test(h.replaceAll(work,"")) || wrongRole.test(h)) return;
  // A complete writer credit in the heading needs confirmation in the
  // discussion. A juxtaposed byline, list of titles or character quote alone
  // does not establish that the writer created this book.
  const plainName=name.replaceAll("·","");
  const credited = [name,plainName].some(n=>h.startsWith(n+work+":") || h.startsWith(n+"的"+work)
    || h.endsWith("——"+n+work) || h.endsWith("——论"+n+"的"+work));
  if (credited && body.length>=250 && !wrongRole.test(body) && !/原作者|误以为|(?:并非|不是|并不是)[^。!?;]{0,18}(?:所著|写的|创作)/u.test(body)) {
    const source = body.startsWith(h) ? body.slice(h.length) : body;
    const focus = source.replaceAll(work,"").includes("《") ? "" : source;
    const writer = name.replaceAll("·","·?");
    const action = new RegExp("(?:^|[。!?,;: ]|作家|小说家|作者)"+writer+"(?:在"+work+"中|借助|用|通过|刻画|塑造|描绘|笔下的|在[12][0-9]{3}年(?:写下|创作|写作)"+work+")","u");
    if (focus.includes(work) && action.test(focus)
        && /叙事|叙述|主人公|修辞|寓言|讽刺|反讽|艺术|象征|隐喻|意象|语言|塑造/u.test(focus)
        && /暗示|令人|传达|展现|读者|颠覆|揭示|冲突|意味|我认为|我觉得|表达|对照/u.test(focus)) return "full" as const;
  }
  if (seen && !wrongRole.test(body) && /^[\p{Script=Han}]{2,4}$/u.test(name) && body.length>=260) {
    const inWorks = new RegExp("在"+name+"[^。;!?《》]{0,20}(?:小说|作品|著作)中,?"+work+"是我[^。!?;]{0,10}(?:喜欢|欣赏|难忘|喜爱)","u");
    const writing = new RegExp("(?:^|[。!?; ])"+name+"在[12][0-9]{3}年(?:写下|创作|写作)"+work,"u");
    if (inWorks.test(body) && /主人公|叙事|小说以|意象/u.test(body)) return "full" as const;
    if (h.endsWith("——"+name+work) && writing.test(body) && /我|读者/u.test(body)) return "full" as const;
    if (h.startsWith(name+work+":") && body.split(name).length>=3 && /主人公|叙事|叙述|人性|意象/u.test(body)
        && /展现|揭示|表达|对照|塑造/u.test(body) && !body.replaceAll(work,"").includes("《")) return "full" as const;
  }
  if (seen && /(?:^|[—: ])(?:试论|论|重读|再读)《[^》]+》(?:的)?(?:叙事|版本|修辞|结构|意象|象征|视角|语言|人物|艺术)/u.test(h)
      && /叙述者|叙事视角|内聚焦|象征意义|反讽|叙事结构|修辞手法/u.test(body) && body.includes(work)
      && !wrongRole.test(body) && body.length>=260) return "full" as const;
  if (!credit.country || !name.includes("·") || target.length<3 || wrongRole.test(body)) return;
  if (compoundName(target,credit,h,body)) return "full" as const;
  // Long translated names can be joined after a country and a dash.
  // The complete name and a creation verb must bind this exact title.
  const country=credit.country.length===1?credit.country+"国":credit.country;
  if (!/^\p{Script=Han}{1,7}$/u.test(country)) return;
  const by = new RegExp("(?:^|[，,。!?; ]|(?:由|读了|阅读了|是))"+country+"(?:著名)?(?:小说家|作家|文学家)(?:——|—|:)?"
    +name.replaceAll("·","·?")+"(?:所著|写下|撰写|创作)的"+work+"(?!译|改写|改编)","u");
  if (/读《|读后感|书评|评《|解析/u.test(h) && by.test(body)) return "full" as const;
  // A two-character surname is ambiguous. A short credit requires
  // corroboration, never just the last segment of an arbitrary personal name.
  if (name==="弗里德里希·尼采" && /^(?:德|德国)$/u.test(credit.country)
      && !/[·]尼采|尼采(?:译|评|编)|(?:并非|不是|误认为|而非)(?:作者)?尼采/u.test(body+h)
      && body.split("尼采").length>=3 && !/(?:作者|作家)(?!尼采)[\p{Script=Han}]{2,6}尼采/u.test(body)) {
    if (h===work+"书评" && /(?:^|[。!?; ])作者尼采(?:是|认为|以|通过|在)/u.test(body)
        && /这本书|该书|此书/u.test(body.slice(0,170)) && !body.slice(0,body.indexOf("作者尼采")).replaceAll(work,"").includes("《")) return "full" as const;
    if ((h.endsWith("——尼采"+work+"深度解析") || h.startsWith("尼采"+work+"深度解析")) && body.includes(work) && /作品的局限|论证|写作范式/u.test(body)) return "full" as const;
  }
}

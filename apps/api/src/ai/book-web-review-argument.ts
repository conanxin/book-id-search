// A completed claim about technique and its effect. Never join disconnected
// keywords across sentences, quotes, other works or bibliographic sections.
export function criticalReading(heading: string, excerpt: string): boolean {
  const all = heading + " " + excerpt;
  if (/《[^《》]+》|思考题|教学|参考答案|教案|练习题|范文|内容简介|推荐语|编辑推荐|读者来信|作者简介|图书推荐|试读|书摘|导购|馆藏|征稿|拟研究|开题报告|梗概|剧情简介|全文概述|原文摘录|百科|免费编辑|新闻稿|摘编自|述评集|\b(?:study guide|lesson plan|synopsis|editorial reviews|endorsements|quiz|reading questions|praise for)\b/u.test(all)) return false;
  const body = excerpt.split(/参考文献|参考书目|\bbibliography\b/u, 1)[0];
  if (heading.includes("《》")) {
    for (const [s] of body.matchAll(/[^。！？!?\n]+。/gu)) {
      if (s.length < 22 || s.length > 300 || /[“”「」『』"…]|\.{3}|读者认为|编者按|推荐理由|本文拟|试图分析/u.test(s)) continue;
      if (!/《》|这部(?:小说|作品|著作)|这本书|本书|全书|书中|小说中|作者(?:在|的|用|以|借|把|将|通过)/u.test(s)) continue;
      if (/讽喻|寓言|隐喻|象征/u.test(heading) && /《》/u.test(s)
        && /寓言|讽刺|讽喻|象征|隐喻/u.test(s) && /读来.{0,12}(?:震撼|发人深省|令人|打动|深刻)|依然具有.{0,6}(?:批判|现实)意义/u.test(s)) return true;
      if (/读书笔记|札记|漫谈|有感/u.test(heading) && /本书中|书中|《》/u.test(s)
        && /过分强调|一味强调|过于强调/u.test(s) && /却?忽(?:略|视)了.{4,}。/u.test(s)) return true;
      const craft = /叙述|叙事|结构|笔触|笔法|描写|刻画|人物|语言|视角|意象|隐喻|反讽|象征|写法|对照|论证|文体|塑造|笔下|写作手法/u.exec(s);
      if (!craft) continue;
      const effect = s.slice(craft.index + craft[0].length);
      if (/^.{0,50}(?:揭示了|折射出|凸显了|意味着|使得|使读者|让读者|暗示了|表现出|传达出|展现了|呈现出|反映出|从而|因此|恰恰|而是).{6,}。$/u.test(effect)
        || /《》|这部(?:小说|作品|著作)|这本书|本书|全书/u.test(s) && /我(?:认为|以为|觉得|最欣赏|最喜欢|最难忘|印象最深)|在我看来|令我|打动我|最精彩|最成功|值得商榷|局限在于|不足在于/u.test(s)) return true;
    }
  }
  for (const [s] of body.matchAll(/[^.!?\n]+\./gu)) {
    if (s.length < 55 || s.length > 400 || /[“”"]|…/u.test(s)) continue;
    if (/\b(?:this|the) (?:novel|book|author|novelist)\b/u.test(s)
      && /\b(?:prose|irony|narrative|narration|structure|imagery|characterization|satire|symbolism|pacing)\b/u.test(s)
      && /\b(?:i (?:found|admire|loved|think|disliked)|fails to|succeeds in|undermines|exposes|most effective|masterfully|unconvincing|particularly effective)\b/u.test(s)) return true;
  }
  return false;
}

// Keep a local argument tied to the target even when the rest of a
// comparative essay mentions other works. The clause needs a subject,
// a literary device or theme, and a claim about its function.
export function interpretedWork(heading: string, excerpt: string, writers: string[], short?: string): boolean {
  // A trailing periodical citation may contain a subject such as 教学.
  excerpt = excerpt.replace(/(?:节|摘|选|转)自[^。!?《》]{0,30}《[^《》]{1,22}》\d{4}年第\d+期[。.)） ]*$/u, "");
  if (!heading.includes("《》") || /[。!?].{2,}/u.test(heading)
    || /思考题|教学|练习题|参考答案|教案|范文|课件|考试|招生|考点|试题|讲座|征文|获奖名单|读者来信|好书推荐|推荐理由|编辑推荐|内容简介|作者简介|原文摘录|书摘|读书会预告|开题报告|关键词列表|全文概述|自动摘要|导购|馆藏|书目|图书简介|作者访谈|剧情简介|剧情解析|购书|试读|参考书目推荐/u.test(heading + " " + excerpt)) return false;
  const body = excerpt.split(/参考文献|参考书目|文献目录/u, 1)[0];
  const other = /《[^《》]+》/u.test(body);
  const names = [...writers, short].filter((s):s is string => !!s && /^[\p{Script=Han}·]{2,16}$/u.test(s));
  const frame = /漫评|感悟|书写|写作|作品|主题|史诗|视野|品格|叙述|叙事|伦理|意蕴|意象|笔调|艺术|人物|阐释|反思|探析|解读|整本阅读|新论|浅析|简析|赏析|文学|重读|如何评价|读书分享|悦读分享|读书心得|读书随笔/u.test(heading);
  for (const match of body.matchAll(/[^。!?\n]+。/gu)) {
    const s = match[0];
    // Brief quoted terms are common in criticism. Keep the actual claim
    // outside quotations and require this work on both sides of the link.
    if (s.length >= 22 && s.length <= 320 && !/推荐语|编者按|本文拟|计划|引述|摘录|《[^《》]+》|[“「『"]《》/u.test(s)) {
      const terms = s.replace(/“([\p{Script=Han}]{2,6})”/gu, "$1");
      if (/^\s*《》在(?:文体|结构|叙事|语言|形式)上的[\p{Script=Han}]{2,10}(?:意味着|体现了|揭示了|反映了)《》(?:文本|写作|叙事|结构|语言)的[\p{Script=Han}]{2,16}[,。]/u.test(terms)) return true;
    }
    if (s.length < 22 || s.length > 320 || /[“”「」『』"…]|\.{3}|《[^《》]+》|能否|是否|读者说|读者认为|作者自述|推荐语|引用|拟从|本文旨在|试图研究|本文将|有待|拟对|拟通过|将从|计划|关键词|这篇书评|这篇论文|译者按/u.test(s)) continue;
    const exact = s.includes("《》");
    if (exact && /^\s*(?:他的|她的)?《》(?:的长处)?不在[^,。]{2,38}(?:见长|取胜|突出|为主)?,而(?:主要)?是(?:以|靠|凭)[^。]{4,42}(?:取胜|见长|打动读者)(?:的)?。/u.test(s)
      && /对话|描绘|文体|语言|节奏|叙述|情节|笔法|笔触|结构/u.test(s)
      && !/电影|镜头|演员|表演|演出|导演|改编/u.test(s)) return true;
    // A named writer making an explicit choice in the novel can anchor a
    // passage before another title is introduced later in the excerpt.
    if (!exact && other && (!s.includes("在小说中") || /《[^《》]+》/u.test(body.slice(0, match.index)))) continue;
    const named = names.some(name => s.includes(name));
    const subject = exact || /这部小说|这部作品|这本书|书中|全书|该书|本书|小说中/u.test(s);
    if (!(subject || (frame && named))) continue;
    const device = /叙事|叙述|人物|文体|语言|写法|节奏|手法|笔法|笔调|笔触|象征|隐喻|意象|形象|视角|写实|对话|刻画|塑造|结构|描写|情节|复调|史诗|讽刺|幽默|伦理|对比|艺术|悲剧|表达方式/u;
    const argument = /揭示|折射|寄托|意味着|表现了|表现出|展现出|呈现出|反映了|构成了|勾勒出|突出[了的]|使得|从而|令读者|让读者|体现了|体现出|凸显|形成了|赋予|塑造成为|经历了.{2,16}嬗变|不是.{2,35}而是|不在于.{2,35}而在于/u;
    if (frame && exact && named && device.test(s) && !/推荐理由|改编|导演|演员|编者按|拟分析/u.test(s)
      && /(?:我认为|在我看来|我以为),?并非.{2,35},而是.{4,}。$/u.test(s)) return true;
    if (frame && named && /在小说中/u.test(s) && /赞扬了|讽刺了|批判了|揭露了/u.test(s)
      && /塑造了|描绘了|刻画了/u.test(s)) return true;
    if (device.test(s) && argument.test(s) && (frame || named || (exact && /通过|以.{1,12}为|并非|而是/u.test(s)))) return true;
    if (frame && exact && /读者|视角|视野|人性|叙述|艺术|人物|主题|思想|意蕴/u.test(s)
      && /提供了.{1,20}(?:视角|可能|思路)|突破了.{1,20}(?:局限|框架)|表现出|体现着|凸显了|重新审视|改变了.{2,16}(?:理解|认识)/u.test(s)) return true;
  }
  return false;
}

// Look for an interpretation within one finished sentence. A named work
// elsewhere in the paragraph cannot supply the subject of a generic claim.
export function literaryReading(heading: string, excerpt: string, authors: string[]): boolean {
  if (/[。!?].{2,}/u.test(heading) || !heading.includes("《》") || /《[^《》]+》/u.test(heading)) return false;
  const body = excerpt.split(/参考文献|参考书目|文献目录/u, 1)[0];
  if (/试读|教学|教案|题库|答案|课件|讲座|导购|导读书目|投稿|读书会预告|课程|书摘|图书简介|内容简介|作者简介|本书简介|荐书|好书推荐|推荐语|编辑推荐|馆藏|范文|读后感合集|出版.{0,8}周年|出版纪念|出版回顾|全文概述|自动摘要|作品梗概|剧情简介|开题报告|研究计划|访谈|新闻稿/u.test(heading + " " + body)) return false;
  const names = authors.filter(x => /^[\p{Script=Han}·]{2,18}$/u.test(x));
  const signed = names.some(n => heading.includes(n));
  const critical = /文学评论|文学批评|作品赏析|重读|再读|重温|《》读后|解读|叙事|书写|人物|意象|意蕴|美学|笔下|写作|阐释|细读|评析|批评|文学研究|艺术/u.test(heading);
  const another = /《[^《》]+》/u.test(body);
  const anchored = !another && /《》[^。]{0,28}(?:小说|作品|作者|主人公|写作|人物|描写)|(?:作品|小说)《》/u.test(body);
  // Ignore words printed inside a quotation, including multi-sentence quotes.
  const prose = body.split(/(?:表示|评论道|曾说|写道|引述|指出|转述|提到|评道|评价道)\s*[:：]/u, 1)[0].replace(/[“「『"][^”」』"]*[”」』"]/gu, "…");
  for (const [s] of prose.matchAll(/[^。!?\n]+。/gu)) {
    if (s.length < 22 || s.length > 290 || /["“”「」『』…]|\.{3}|《[^《》]+》|电影|镜头|电视剧|剧集|改编|影片|演员|导演|舞台剧|能否|是否|试图分析|本文拟|拟从|有待|将从|本文将|拟探讨|目的在于|读者认为|自述|译者按|引用|编者按|推荐理由/u.test(s)) continue;
    const exact = s.includes("《》");
    if (!exact && (another || !(signed || critical || anchored))) continue;
    const writer = names.some(n => s.includes(n));
    const about = /作者|作家|叙述者|笔下|书中|小说|作品|全书|本书|该书/u.test(s);
    const perspective = (signed || critical) && /以.{1,18}视角.{0,8}(?:阐释|审视|揭示|呈现)/u.test(s);
    if (!(exact || writer || about || perspective)) continue;
    const technique = /叙述|叙事|人物|写法|语言|笔法|形象|意象|象征|讽刺|情节|视角|视野|刻画|塑造|描写|笔调|文体|结构|笔墨|对比|隐喻|手法|细节|笔触|用文字|文学性|主题|写作|表现手法/u.exec(s);
    if (!technique) continue;
    const rest = s.slice(technique.index + technique[0].length);
    if (/^.{0,95}(?:揭示|折射|体现|凸显|强化|突出|深化|阐释|呈现|展现|反映|构成|映照|寄托|承载|揭露|讴歌|消解|颠覆|重构|转化为|表现出|传达|勾勒|刻画出|增加了|赋予|使得|让读者|使读者|从而|形成了|营造了|损伤了|削弱了).{6,}。$/u.test(rest)) return true;
    if ((critical || signed) && /(?:并非|不是|并不|不在于|并无|不仅|既有|固然).{2,80}(?:而是|却|但是|但|而在于|反而|更是|还在于).{4,}。$/u.test(s)) return true;
    if (exact && /(?:初读|重读|读完|读到|读来|读罢|在我看来|我觉得|我认为|我想|我以为|最令我)/u.test(s)
      && /(?:细腻|生动|精妙|深刻|高超|动人|独特|欠缺|不足|薄弱|遗憾|缺乏|令人|打动|失望|耐人寻味|感受到|感染力|功力)/u.test(s)) return true;
  }
  return false;
}

// Local concordance from paired catalog records (see the experiment notes).
// Never use these forms to expand queries, correct metadata or infer an ISBN.
const dostoevskyForms = ["费奥多尔·陀斯妥耶夫斯基", "费奥多尔·陀思妥耶夫斯基", "陀思妥耶夫斯基", "fyodor dostoevsky"];
const ostrovskyForms = ["尼·奥斯特洛夫斯基", "尼古拉·奥斯特洛夫斯基"];
const works = [
  { titles: ["白痴", "the idiot"], writers: dostoevskyForms },
  { titles: ["傲慢与偏见", "pride and prejudice"], writers: ["简·奥斯汀", "简·奥斯丁", "jane austen"] },
  { titles: ["一九八四", "1984", "nineteen eighty-four"], writers: ["乔治·奥威尔", "george orwell"] },
];

type Credit = { text: string; fromMetadata: boolean; countryTagRemoved?: boolean; country?: string };
const normalize = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ");

export function workForms(title: string, credits: Credit[]) {
  if (credits.length !== 1 || credits[0].fromMetadata) return;
  return works.find(w => w.titles.includes(normalize(title)) && w.writers.includes(normalize(credits[0].text)));
}

// A year mentioned in passing is not a title. This guard is only used on
// the known pair, including when the catalog itself uses the numeric form.
export function framedYear(title: string, heading: string): boolean {
  return normalize(title) !== "1984"
    || /《1984》|^(?:(?:book )?review(?: of|:)\s*)?(?:1984(?: by george orwell)?|george orwell['’]s 1984)$/u.test(normalize(heading));
}

// Both arguments interpolated here come exclusively from the closed list above.
export function pairedCredit(text: string, title: string, writers: string[], cut: boolean): boolean {
  const value = normalize(text).replace(/ ?[·•・] ?/gu, "·");
  const work = normalize(title);
  for (const writer of writers) {
    const name = writer.replace("·", "·?");
    const boundary = "(^|[\\s:。!?,;—–-]|(?:作者|作家|重读|再读|读|评|出自))";
    const linked = new RegExp(boundary + "(?:" +
      name + "(?:['’]s\\s+|的(?:经典|名著|作品|小说|长篇小说)?|所著)?\\s*《" + work + "》" +
      "|《" + work + "》(?:是|为|的作者是?|作者:?)\\s*" + name + "(?:的|所著|著|(?=[\\s,。!;]|$))" +
      "|" + name + "['’]s\\s+" + work + "(?![\\p{L}\\p{N}])" +
      "|" + work + "\\s+by\\s+" + name + "(?![\\p{L}\\p{N}]|\\s+[a-z])" +
      ")", "gu");
    for (const match of value.matchAll(linked)) {
      if (cut && match.index + match[0].length === value.length) continue;
      if (/(?:书评作者|书评人|译者|编者|撰文|翻译|并非|不是|reviewed by|translated by)[:\s]*$/u.test(value.slice(0, match.index + match[1].length))) continue;
      if (!/^\s*(?:译|编译|翻译|译本|改编)/u.test(value.slice(match.index + match[0].length))) return true;
    }
  }
  // A bilingual inline credit may explicitly connect both spellings to
  // the exact title via a verb of authorship, even without a full Han name.
  const boundary = "(?:^|[\\s:。!?,;—–-]|作家|作者)";
  for (const writer of writers.filter(w => w.includes("·"))) {
    const family = writer.split("·").at(-1);
    const latin = writers.find(w => /^[a-z]/u.test(w));
    if (!latin) continue;
    const linked = new RegExp(boundary + family + "\\(" + latin + "\\)所(?:写|著|描写|描述|创作)的" +
      "[\\p{Script=Han}]{0,18}《" + work + "》", "gu");
    for (const match of value.matchAll(linked)) {
      if (/(?:译者|书评人|评论者|翻译|并非|不是)[:\s]*$/u.test(value.slice(0, match.index))) continue;
      if (!cut || match.index + match[0].length < value.length) return true;
    }
  }
  return false;
}

// An additional path for a sole catalog writer. Require an attribution in
// context, not an isolated surname or two incidental mentions of a person.
export function attributedSurname(heading: string, excerpt: string, credits: Credit[]): string | undefined {
  const headingWork = heading.includes("《》");
  if (credits.length !== 1 || !credits[0].countryTagRemoved
    || (!headingWork && !(/书评|读后感/u.test(heading) && excerpt.includes("《》")))
    || /译者|譯者|书评人|書評人|评论者|書評作者|书评作者|撰文|编者|并非作者/u.test(heading + " " + excerpt)) return;
  const parts = credits[0].text.split("·");
  const name = parts.at(-1)!;
  if (parts.length < 2 || !/^[\p{Script=Han}]{2,9}$/u.test(name)) return;
  const boundary = "(?:^|[\\s:。!?,;—–-]|作家|作者|小说家|哲学家)";
  const linked = new RegExp(boundary + name + "(?:在《》中|的(?:著作|小说|作品)《》|在本书中|在书中|在这部小说中)", "u");
  const subject = new RegExp(boundary + name + "(笔下|写道|描写|塑造|指出|提出|主张|认为|的论证|的观点|的叙事|通过|将|把)", "gu");
  // The next named work ends the scope for a surname. If one occurs,
  // insist on the explicit target before it.
  const beforeReferences = excerpt.split(/参考文献|参考书目/u, 1)[0];
  const body = beforeReferences.split(/《[^《》]+》/u, 1)[0];
  if (body !== beforeReferences && !body.includes("《》")) return;
  if (new RegExp("[·•・]" + name + "(?![·•・])", "u").test(body.replaceAll(credits[0].text, ""))) return;
  // Bind a last name to a complete authorship statement or to repeated
  // discussion of this novel. Do not turn a location or a critic into a writer.
  if (/(?:改编者|改写者|翻译|主编|编辑|不是作者|作者另有|并非|不是.{0,8}所著)/u.test(body)) return;
  if (/(?:读者|评论家|书评家|读书人|读者代表|学者)[:\s]*[\p{Script=Han}]{2,9}在(?:这部)?小说中/u.test(body)) return;
  if (linked.test(body)) return name;
  const stated = new RegExp(boundary + name +
    "(?:在(?:这部|这本)?(?:长篇)?小说中|在这部(?:长篇)?(?:巨著|作品)(?:中|里)|在《》里|笔下的(?:人物|主人公|主角)|塑造了(?:一|这)|塑造的(?:人物|主人公))", "u");
  const occurrences = [...body.matchAll(new RegExp(boundary + name +
    "(?=在|笔下|让|写|的|将|把|通过|塑造|没有|描|用|以|从|特别|借|接受|还|认为|指出|提出|试图|所|，|,|。)", "gu"))];
  if (stated.test(body) && /(?:小说中|巨著里|作品中|巨著中|作品里)[^。!?]{0,28}(?:描写|刻画|塑造|勾勒|揭示|描绘)|笔下的(?:人物|主人公)|塑造了|塑造的(?:人物|主人公)/u.test(body)) return name;
  if (occurrences.length >= 2 && body.includes("《》")
    && /人物形象|主人公|人物性格|笔触|叙事|故事情节|人物描写|小说中|文学价值|艺术力量|作者的|作者.{0,5}写|人物塑造|这部作品|这部小说|长篇小说|小说的|人道主义|情节|塑造|刻画/u.test(body)) {
    const creative = new RegExp(boundary + name +
      "(?:写出|在小说中.{0,28}(?:描写|刻画|塑造)|笔下|塑造|描绘|通过|把.{1,24}(?:写|塑造|描写|放在)|没有把.{1,16}写成|的(?:小说|作品|创作|著作|笔触|文笔)|(?:用|以).{1,32}(?:刻画|描写|塑造))", "u");
    if (creative.test(body)) return name;
  }
  const actions = new Set([...body.matchAll(subject)].map(m => m[1]));
  if (actions.size >= 2 && /《》|本书|这部小说|这本书|书中/u.test(body)) return name;
}

// The heading already has a complete, unambiguous title. Require a direct
// attribution, even for the two spellings backed by paired catalog records.
export function declaredWriter(heading: string, excerpt: string, credits: Credit[], title: string): string | undefined {
  if (!heading.includes("《》") || normalize(title).length < 2 || credits.length !== 1
    || !credits[0].countryTagRemoved || credits[0].fromMetadata) return;
  const full = credits[0].text;
  if (!/^(?:[\p{Script=Han}]{1,8}·){1,3}[\p{Script=Han}]{3,9}$/u.test(full)) return;
  const surname = full.split("·").at(-1)!;
  const knownWork = normalize(title) === "钢铁是怎样炼成的" && surname === "奥斯特洛夫斯基";
  if (knownWork && !ostrovskyForms.includes(full)) return;
  const names = knownWork ? ostrovskyForms : [full];
  const body = excerpt.split(/参考文献|参考书目/u, 1)[0].replace(/ ?[·•・] ?/gu, "·");
  if (/《[^《》]+》|译者|譯者|翻译|翻譯|编者|改写者|书评作者|书评人|评论者|撰文|并非(?:本书的?)?(?:作者|著者)|(?:作者|著者)并非|不是作者|作者另有/u.test(heading + " " + body)) return;
  const forms = names.map(n => n.replaceAll("·", "·?")).join("|");
  const prefix = "(?:^|[。!?;,]|《》的?)\\s*(?:(?:本书|这本书|这部小说)的?)?" +
    "(?:作者|著者)\\s*(?:是|为|:)?\\s*(?:(?:前苏联|苏联|俄国|法国|美国|英国)?(?:著名)?(?:作家|小说家))?";
  const statement = new RegExp(prefix + "(?:" + forms + "|" + surname + ")(?=[。!;,]|称得上|在(?:本书|文|小说)中)", "gu");
  const remaining = body.replace(statement, " ");
  if (remaining === body) return;

  // Ignore verified names only at word boundaries. A second name glued to
  // the surname can contradict the credit even without a middle dot.
  const otherText = heading.replace(/ ?[·•・] ?/gu, "·") + "。" + remaining;
  const known = new RegExp("(?<![\\p{L}·])(?:" + forms + ")", "gu");
  const unresolved = otherText.replace(known, " ");
  if (new RegExp("[\\p{L}·] *" + surname, "u").test(unresolved)) return;
  if (new RegExp("(?:并非|不是)[^。!?;]{0,16}" + surname, "u").test(otherText)) return;
  return surname;
}

const differentSubject = /另(?:一|几)?(?:本|部|篇)|别的作品|电影|影片|改编剧|导演|影视|演员|电视剧|舞台剧/u;

function contestedCredit(text: string, name: string): boolean {
  const attribution = /《》(?:的?(?:原著)?作者(?:是|为|:)\s*([\p{Script=Han}·]{2,18})(?=[。!,;\s]|$)|是([\p{Script=Han}·]{2,18}?)的(?:长篇|短篇|中篇)?(?:小说|作品))/gu;
  for (const m of text.matchAll(attribution)) {
    if (m[2] && /^(?:这位作家|该作者|这位作者|这位小说家)$/u.test(m[2])) continue;
    if (m[2] && new RegExp("^" + name + "(?:最|颇|极|非常|较|早期|晚期)", "u").test(m[2])) continue;
    if (!new RegExp("^(?:" + name + ")$", "u").test(m[1] ?? m[2])) return true;
  }
  return /《》(?:并非|不是|并不是)[^。!?]{0,18}(?:所著|所写|创作)/u.test(text);
}

// A character description can support a country-tagged, undivided name.
// Keep it in the passage of this work, before another title or a role label.
function characterCredit(body: string, name: string): boolean {
  const action = new RegExp("(?:^|[\\s。!?,;]|作家|小说家)" + name +
    "(?:塑造|刻画|描绘)(?:了|的|这|出)[^。!?《》]{0,50}(?:人物|形象|角色|主人公|性格|命运|母亲|父亲|少年|女性|青年|精神)[^。!?《》]{0,70}[。!]", "u");
  for (const part of body.split("《》").slice(1)) {
    const scene = part.slice(0, 300).split(/《|参考文献|参考书目|原标题|译者|书评人|评论者|编者|撰文/u, 1)[0].split(differentSubject, 1)[0];
    if (action.test(scene) && /(?:人物|形象|主人公|命运|角色|性格|典型|小说)/u.test(scene)) return true;
  }
  return false;
}

// The same author may be mentioned many times in an essay about a period.
// Require an explicit link to this work and evidence of the writer's choices.
function comparativeArgument(body: string, name: string): boolean {
  const relation = new RegExp("(?:^|[\\s。!?,;])在" + name +
    "的(?:众多|诸多|全部|所有)?(?:文学)?(?:作品|小说|著作)(?:当)?中,?\\s*《》" +
    "(?:(?:是|有|占|处)[^《》。!?]{1,42}。\\s*(?:它|这部作品|该作|本书|这部小说)[^《》。!?]{0,24})?" +
    "(?:延续|继承|承接|承继|沿袭)(?:了|着)?《[^《》]{1,40}》" +
    "的(?:主题|风格|母题|写法|叙事)[^。!?《》]{0,30}《[^《》]{1,40}》的(?:先声|前奏|铺垫|雏形)[。!]", "u");
  const linked = relation.exec(body);
  if (linked && !differentSubject.test(linked[0]) && !/并非|并未|没有|未曾|不是/u.test(linked[0])) return true;
  const direct = new RegExp("(?:^|[\\s。!?,;])在《》(?:中|里),?\\s*" + name + "(?:在|以|用|把|将|借|通过|让|对|[^。!?《》]{0,12}地(?:将|把|写|展现|表现)|展现|表现|描写|刻画)", "u");
  const contrast = new RegExp("(?:^|[\\s。!?,;])" + name +
    "在(?:这部)?小说中,?\\s*(?:并)?(?:没有|未|不曾)[^。!?《》“”]{3,45},而是[^。!?《》“”]{5,80}[。!]", "u");
  const link = direct.exec(body);
  if (!link) return false;
  const passage = body.slice(link.index + link[0].length, link.index + 640).split(/《|参考文献|原标题/u, 1)[0].split(differentSubject, 1)[0];
  return contrast.test(passage);
}

// In a title like "《…》书评_作者_站名", the middle slot alone could
// be the reviewer. Require separate narrative evidence in the article.
function reviewByline(heading: string, body: string, name: string): boolean {
  const slot = new RegExp("^《》\\s*(?:书评|读后感|评论)(?:[·•/](?:书评|读后感))?\\s*([_|])\\s*" + name +
    "\\s*\\1\\s*[^_|《》]{2,24}$", "u");
  if (!slot.test(heading)) return false;
  const craft = new RegExp("(?:^|[\\s。!?,;])" + name +
    "(?:不愧[^。!?《》]{1,16},[他她]?)?(?:将|把|通过|用|以)[^。!?《》]{1,38}" +
    "(?:编织|串联|描绘|刻画|塑造|展现|揭示|组织)[^。!?《》]{0,120}[。!]", "u");
  return body.replaceAll(heading, " ").split("《》").slice(1)
    .some(s => {
      const action = craft.exec(s.slice(0, 400).split(/《/u, 1)[0])?.[0];
      return !!action && !differentSubject.test(action) && !/书评|评论|译本|读后感/u.test(action)
        && /故事|人物|角色|情节|叙事|悬念|小说|对白|对话|形象|主人公/u.test(action);
    });
}

// A country label is usable only when the catalog actually has that
// responsibility. Do not equate unrelated countries by their first letter.
function countryKey(label: string) {
  return /^(?:美|英|法|德|俄)国$/u.test(label) ? label[0] : label === "俄罗斯" ? "俄" : label;
}

// Evaluate one title at a time. The literal full name has already been folded
// and the caller has excluded conflicting given names and contributor roles.
function contextualCredit(heading: string, body: string, name: string, country: string) {
  const text = heading + "。" + body;
  if (differentSubject.test(text) || /导演|剧照|舞台|原文摘录|图书简介|讨论题|思考题|对话实录|译序|采访|影评|读书笔记合集|书评汇总/u.test(text)) return;
  const label = /^(?:\[([^\]]{1,6})\]|【([^】]{1,6})】|〔([^〕]{1,6})〕)/u.exec(heading);
  const prose = body.split(/《[^《》]+》/u,1)[0].replace(/[“「『"][^”」』"]*[”」』"]/gu, "…");
  // An explicit attribution takes precedence over weaker reading cues.
  const signed = /(?:^|[\s。!?,;:])(?:小说家|作家)?([\p{Script=Han}·]{2,14}?)(?:所著|所写|写下了?|创作了?)《》/gu;
  for (const [,person] of body.matchAll(signed)) {
    if (!new RegExp("^" + name + "$","u").test(person)) return;
  }
  const nationality = new RegExp("(俄国|俄罗斯|英国|美国|法国|德国|日本|意大利|苏联|西班牙|奥地利)" +
    "(?:著名|伟大|现代|当代|杰出|批判现实主义|现实主义|浪漫主义|现代主义)?(?:小说家|作家|剧作家)" + name, "gu");
  for (const [,tag] of text.matchAll(nationality)) {
    if (!country || countryKey(tag) !== countryKey(country)) return;
  }
  if (label) {
    const tag = label[1] || label[2] || label[3];
    if (!country || countryKey(tag) !== countryKey(country)) return;
    const credit = new RegExp("^\\s*" + name + "的?《》$", "u");
    if (!credit.test(heading.slice(label[0].length))) return;
    const conflicting = /(?:^|[\s。!?,;])([\p{Script=Han}·]{2,14})(?:的|所著)《》/gu;
    for (const [,person] of prose.matchAll(conflicting)) {
      if (!new RegExp("^(?:作家|小说家)?" + name + "$","u").test(person)) return;
    }
    // Do not use a byline alone to turn a listing into an article.
    if (!/《[^《》]+》/u.test(body) && /(?:^|[。!?,;])\s*(?:第[一二三四五六七八九十百\d]{1,4}章|作家|作者|小说|全书)[^《》。!?“”]{0,30}(?:对话|情节|叙事|语言|结构|笔触|意象)[^《》。!?“”]{0,24}(?:刻画|塑造|揭示|折射|表现|凸显|烘托)[^《》。!?“”]{4,60}。/u.test(prose)) return {critical:true};
    return {critical:false};
  }
  const start = "(?:^|[\\s。!?,;—–-])";
  const craft = new RegExp(start + "(?:而|但)?" + name +
    "(?:以|用|借|把|通过|将|在书中|在小说中|笔下的|的(?:语言|叙事|笔触|笔法|文笔))[^《》。!?“”]{0,60}" +
    "(?:描写|描绘|勾勒|呈现|写出|刻画|塑造|揭示|反映|记录|展开|表现|讽刺|批判|展现|折射)[^《》。!?]{4,145}。","u");
  const action = craft.test(prose);
  // A subtitle can introduce the reviewer. Require separate prose evidence.
  const review = new RegExp("(?:^|[:—–])\\s*" + name + "的?《》(?:书评|读后感|评论)(?:$|\\s|[|_-])","u");
  const predicate = new RegExp("《》(?:是|为)" + name + "(?:最|颇|极|非常|较|早期|晚期)[\\p{Script=Han}]{0,14}的(?:长篇|中篇|短篇)?(?:小说|作品)[,。!]","u");
  if (action && (review.test(heading) || predicate.test(prose))) return {critical:false};
  const opening = new RegExp(start + "(?:(?:轻轻|重新|再次|每次|年少时?|当我|第一次|最近|又一次|刚刚|终于|我)?(?:摊开|打开|翻开|合上|读完|读罢|初读|细读|读到|读))" +
    name + "(?:的(?:长篇小说|小说|作品)?|所著)《》(?=[,。!;]|时[,。])","u");
  if (action && opening.test(prose)) return {critical:false};
  const writer = new RegExp(start + "(?:(?:[一二三四五六七八九十\\d]{1,4}世纪)?(?:俄国|俄罗斯|英国|美国|法国|德国|日本|意大利|苏联|西班牙|奥地利)?" +
    "(?:著名|伟大|现代|当代|杰出|批判现实主义|现实主义|浪漫主义|现代主义)?(?:小说家|作家|剧作家))" +
    name + "的(?:长篇|短篇|中篇)?(?:小说|作品|名著|剧本)《》(?=[,。!;]|是|在|写|描|讲|以|反映|揭示|被|流传|讲述|塑造)","u");
  if (writer.test(prose)) return {critical:false};

  // Require two author-bound observations about the same character before
  // another named work. A passing reference to one character is not enough.
  if (!prose.includes("《》") || /演出|二度创作|表演者|排演|改编|(?:另|其他)(?:一部|作品)/u.test(prose)) return;
  const portrayal = new RegExp(start + "(?:而|但)?" + name +
    "(?:着力|重点|精心|细致)?(?:塑造|刻画|描绘)的(\\p{Script=Han}{2,7}?)(?:却|则|本|正)?是[^。!?《》]{3,72}。","gu");
  for (const m of prose.matchAll(portrayal)) {
    if (!prose.slice(0,m.index).includes("《》") || /^(?:他们|她们|它们|我们|你们|自己|对方|他人|别人|众人|主人公|主角|配角|角色|人物|形象|这个人|这个角色|这个人物)$/u.test(m[1])) continue;
    const claim = new RegExp(start + m[1] + "(?:正|也|就)?是" + name +
      "对[^。!?《》]{3,32}的(?:描绘|刻画|塑造|讽刺|批判|反思|象征|写照)[^。!?《》]{0,110}。","u");
    if (claim.test(prose.slice(m.index+m[0].length, m.index+650))) return {critical:true};
  }
}


// The title is already exact, complete and bracketed in the heading. For
// short works, require a syntactic link, not proximity to a bare surname.
function directWorkCredit(heading: string, body: string, name: string, shortTitle: boolean, cut: boolean, country: string) {
  const text = heading + "。" + body;
  if (/对谈|访谈|改编者|改编自|编译|译者|编者|读者来信|推荐语|编辑推荐|荐书|书单|内容简介|参考答案|原文摘录|练习题|教案|教学目标|剧情简介/u.test(text)) return;
  if (/(?:并非|不是|并不是|没有|并未|未曾)(?:由|作家)?[^。!?;]{0,18}《》/u.test(text)) return;
  // A credited third party anywhere in the text overrides the inference.
  const declared = /(?:^|[\s。!?,;]|《》的?)(?:(?:本书|该书|原著|这本书|这部小说)的?(?:作者|著者)|原著|原作者|作者|著者)\s*(?:是|为|系|:)\s*([\p{Script=Han}·]{2,18})(?=$|[\s。!?,;])/gu;
  for (const m of text.matchAll(declared)) {
    if (!new RegExp("^" + name + "$", "u").test(m[1])) return;
  }
  const writtenBy = /《》(?:是|为|由|出自)([\p{Script=Han}·]{2,18}?)(?:所著|创作|写作|所写|写的|撰写|著于|之手)/gu;
  for (const m of text.matchAll(writtenBy)) {
    if (!new RegExp("^" + name + "$", "u").test(m[1])) return;
  }
  const start = "(?:^|[\\s。!?,;—–-])";
  const ownership = new RegExp(start + "(?:在|读|重读|再读|论|评|作家|小说家)?" + name +
    "(?:的(?:(?:长篇|中篇|短篇)?小说|著作|作品)?|所著|写下了?|创作了?)\\s*《》", "gu");
  const predicate = new RegExp("《》(?:是|为)" + name + "的(?:一部)?(?:长篇|短篇|中篇)?(?:小说|作品)(?=[。!,;]|$)", "u");
  const essay = new RegExp(start + "(?:试析|浅析|试论|浅谈|谈|论|细读|解读|重读|再读)" + name +
    "的?《》(?:中|的|里|[。!?,;: ]|$)", "u");
  if (essay.test(heading) && !/《》的?(?:译本|改编|演出|书评|电影|读后感|舞台剧)/u.test(heading)) return {critical:false};
  const contextual = contextualCredit(heading, body, name, country);
  if (contextual) return contextual;
  if (!shortTitle) return;
  for (const [field, truncated] of [[heading, false], [body, cut]] as const) {
    if (predicate.test(field + (truncated ? "…" : ""))) return {critical:false};
    for (const m of field.matchAll(ownership)) {
      const following = field.slice(m.index + m[0].length);
      if (truncated && !following.trim()) continue;
      if (/(?:导演|演员|摄影|图|图注|剧照|读者|学者|影评人|记者|改编|翻拍|评论家|评论人|插图|主编|译自|撰稿)[:/\s]*$/u.test(field.slice(0,m.index))) continue;
      if (/^\s*(?:的\s*)?(?:书评|评论|读后感|译|翻译|导读|改编|改写|续写|剧评|影评|解读|评注|读书笔记|笔记|插图|序言|研究|舞台剧|话剧|演出|电影|剧本改编|新译|翻拍|电视)/u.test(following)) continue;
      return {critical:false};
    }
  }
  // A choice of narrator must have an interpretation in the same sentence.
  const narrator = new RegExp("(?:^|[\\s。!?,;]|注)在《》(?:中|里),?\\s*" + name +
    "(?:把|将)[^《》。!?]{1,20}(?:安排|设置|设定)为(?:第一人称)?叙述者[^《》。!?]{0,108}" +
    "(?:承担了.{1,22}的功能|使读者|让读者|从而)[^《》。!?]{0,60}。", "u");
  if (narrator.test(body) && !differentSubject.test(body)) return {critical:true};
}


// Only recognize a surname as an agent of writing, never as a free keyword.
// A new work in a comparison ends the scope of every prior attribution.
export function narrativeCredit(heading: string, excerpt: string, credits: Credit[], title: string, cut = false) {
  const writer = credits[0];
  if (credits.length !== 1 || writer.fromMetadata || !writer.countryTagRemoved || !heading.includes("《》")) return;
  const work = normalize(title);
  if (/教案|练习题|練習題|试卷|試卷|考试题|考試題/u.test(heading)) return;
  if (/^\p{Script=Han}{2,4}$/u.test(writer.text)) {
    const prose = excerpt.split(/参考文献|参考书目|原标题|特别声明/u, 1)[0];
    if (work.length >= 2 && !/译者|翻译|撰文|评论者|书评人|书评作者|改编者|并非作者|作者另有/u.test(heading + " " + prose)
      && !contestedCredit(heading + "。" + prose, writer.text) && characterCredit(prose, writer.text)) return { family: writer.text, critical: false };
    return;
  }
  if (!/^(?:\p{Script=Han}{1,8}·){1,3}\p{Script=Han}{3,9}$/u.test(writer.text)) return;
  const family = writer.text.split("·").at(-1)!;
  const knownIdiot = work === "白痴" && dostoevskyForms.includes(writer.text);
  if (work.length < 2) return;
  if (work === "钢铁是怎样炼成的" && family === "奥斯特洛夫斯基" && !ostrovskyForms.includes(writer.text)) return;
  const names = knownIdiot ? ["陀思妥耶夫斯基", "陀斯妥耶夫斯基"] : [family];
  const name = "(?:" + names.join("|") + ")";
  // Fold only verified full names. Preserve any other given name so a
  // conflicting credit remains visible, even without a middle dot.
  const fullNames = knownIdiot ? dostoevskyForms.filter(n => n.includes("·")) : [writer.text];
  const full = new RegExp("(?<![\\p{L}·])(?:" + fullNames.join("|") + ")", "gu");
  const fold = (s: string) => s.replace(/ ?[·•・] ?/gu, "·").replace(full, family);
  const body = fold(excerpt.split(/原标题\s*:|参考文献|参考书目|特别声明/u, 1)[0]);
  const text = fold(heading) + "。" + body;
  // A collective judgment is not a reviewer byline. Keep all individual roles.
  const roles = text.replace(/评论家[们們](?=一致|普遍|认为|称赞|赞赏)/gu,"");
  if (/译者|翻译|主编|改写者|编者|书评人|评论家|评论者|书评作者|撰文|并非作者|作者另有|作者不是|不是.{0,10}所著/u.test(roles)) return;
  if (new RegExp("[·.]" + name, "u").test(text)) return;
  if (new RegExp("(?:作者|著者|作家|即|全名)\\s*[:是为]?\\s*\\p{Script=Han}{1,8}" + name,"u").test(text)) return;
  const boundary = "(?:^|[\\s。!?,;:、”」]|作家|小说家)";
  const contested = contestedCredit(text, name);
  if (!contested && comparativeArgument(body, name)) return { family, critical: true };
  if (!contested && /^\p{Script=Han}{2,}$/u.test(work)) {
    const direct = directWorkCredit(fold(heading), body, name, work.length === 2, cut, writer.country ?? "");
    if (direct) return {family, ...direct};
  }
  if (!knownIdiot && work.length < 3) return;
  if (!contested && reviewByline(heading, body, name)) return { family, critical: false };
  const credit = new RegExp(boundary + name + "(?:在创作|写出|写下|创作|撰写)(?:了)?《》", "u");
  const direct = new RegExp("《》(?:。?这)?(?:是|为)(?:前苏联|苏联|俄国|法国|英国|美国)?(?:著名)?(?:作家|小说家)?" +
    name + "的(?:一部)?(?:长篇|中篇|短篇)?(?:小说|作品)", "u");
  const single = !/《[^《》]+》/u.test(body);
  const analysis = new RegExp(boundary + name + "在创作《》时[^。!?《》]{0,28}(?:试图|意在|旨在)(?:探讨|揭示|表现|展现)[^。!?《》]{6,120}[。!]", "u");
  if (analysis.test(body) && !/(?:并非|不是|没有|未曾)[^。!?;]{0,14}在创作/u.test(body)) return {family, critical:true};
  if (single && !/(?:并非|不是|未曾|没有)(?:由|作家)?[^。!?;]{0,14}《》/u.test(body)) {
    if (credit.test(body) || direct.test(body)) {
      return { family, critical:false };
    }
    const mentions = [...body.matchAll(new RegExp(boundary + name, "gu"))];
    const writing = new RegExp(boundary + name + "(以笔墨|的(?:文字|笔触|叙述|叙事|文笔)|将[^。!?《》]{1,18}(?:描写|刻画|塑造)为)", "gu");
    const effects = new Set([...body.matchAll(writing)].map(m => m[1]));
    const ending = new RegExp("小说(?:的)?(?:结尾|结局)[, ]*" + name + "[^。!?《》]{0,18}(?:把|让|安排|塑造|描写|刻画)", "u");
    const pairedHeading = knownIdiot && heading.includes("评《》") && names.some(n=>heading.includes(n));
    if ((pairedHeading && effects.size) || (mentions.length >= 2 && (effects.size >= 2 ||
      (ending.test(body) && new RegExp("作家[, ]*" + name,"u").test(body))))) {
      return {family, critical:false};
    }
  }
  // A comparative review must explicitly return to this novel. An evaluation
  // must accompany the observation about technique in the same sentence.
  if (!body.includes("《》")) return;
  const passage = body.split("《》").at(-1)!;
  if (!/^(?:这本书|这部小说|这部作品|一书)(?:中|里)/u.test(passage)) return;
  const local = passage.split(/《|作者\s*:|译者|书评人/u,1)[0].slice(0,560);
  const criticism = new RegExp(boundary + name + "在(?:这里|此处|此段|这一段|这段)[^。!?“”]{0,22}" +
    "(?:描写|笔墨|刻画|对话|笔触)[^。!?“”]{0,28}(?:但|却|反而|使得|让读者)[^。!?“”]{4,70}。","u");
  if (criticism.test(local)) return {family,critical:true};
}

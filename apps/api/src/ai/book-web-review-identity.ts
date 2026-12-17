// Local concordance from paired catalog records (see the experiment notes).
// Never use these forms to expand queries, correct metadata or infer an ISBN.
const works = [
  { titles: ["傲慢与偏见", "pride and prejudice"], writers: ["简·奥斯汀", "简·奥斯丁", "jane austen"] },
  { titles: ["一九八四", "1984", "nineteen eighty-four"], writers: ["乔治·奥威尔", "george orwell"] },
];

type Credit = { text: string; fromMetadata: boolean; countryTagRemoved?: boolean };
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
  const pair = ["尼·奥斯特洛夫斯基", "尼古拉·奥斯特洛夫斯基"];
  const knownWork = normalize(title) === "钢铁是怎样炼成的" && surname === "奥斯特洛夫斯基";
  if (knownWork && !pair.includes(full)) return;
  const names = knownWork ? pair : [full];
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

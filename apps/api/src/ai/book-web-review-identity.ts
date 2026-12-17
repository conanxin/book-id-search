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
  if (credits.length !== 1 || !credits[0].countryTagRemoved || !heading.includes("《》")
    || /《[^》]+》|译者|譯者|书评人|書評人|评论者|書評作者|书评作者|撰文|编者|并非作者/u.test(heading + " " + excerpt)) return;
  const parts = credits[0].text.split("·");
  const name = parts.at(-1)!;
  if (parts.length < 2 || !/^[\p{Script=Han}]{2,6}$/u.test(name)) return;
  const boundary = "(?:^|[\\s:。!?,;—–-]|作家|作者|小说家|哲学家)";
  const linked = new RegExp(boundary + name + "(?:在《》中|的(?:著作|小说|作品)《》|在本书中|在书中|在这部小说中)", "u");
  const subject = new RegExp(boundary + name + "(笔下|写道|描写|塑造|指出|提出|主张|认为|的论证|的观点|的叙事|通过|将|把)", "gu");
  const body = excerpt.split(/参考文献|参考书目/u, 1)[0];
  if (linked.test(body)) return name;
  const actions = new Set([...body.matchAll(subject)].map(m => m[1]));
  if (actions.size >= 2 && /《》|本书|这部小说|这本书|书中/u.test(body)) return name;
}

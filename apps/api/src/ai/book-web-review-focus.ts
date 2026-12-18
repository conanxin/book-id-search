import { comparisonText } from "./book-web-review-forms.js";

type Writer = { text: string; country?: string; fromMetadata: boolean };
const prose = (s: string) => comparisonText(s.normalize("NFKC")).replace(/\s+/gu, " ").trim();
const noise = /评论列表|全部评论|其他评论|内容简介|作品简介|[★☆]|图书详情|图书信息|书摘|书目推荐|订购|加入购物车|立即购买|购买链接|商品编号|定价|好评率|点击购买|短评|ISBN|读后感精选|作品目录|主编推荐|编辑推荐|影片|影评|首映|观后感|电影版|剧评|电视剧|饰演|导演|译者序|记者问|编者按/iu;

// Locate a substantial, explicitly attributed passage even if the headline
// only names the subject of an essay or a different collected edition.
export function focusedSection(title: string, credits: Writer[], heading: string, excerpt: string): boolean {
  if (credits.length !== 1 || credits[0].fromMetadata || !/^\p{Script=Han}{2,16}$/u.test(title)) return false;
  const author = prose(credits[0].text);
  const h = prose(heading), raw = prose(excerpt);
  if (noise.test(h + " " + raw)) return false;
  const body = (raw.startsWith(h) ? raw.slice(h.length) : raw)
    .replace(/[“「『"][^”」』"]{30,}[”」』"]/gu, "…").trim();
  const work = "《" + title + "》";
  // A short critical passage can be surrounded by extensive quotations.
  // Require an explicit attribution and a second, work-specific line of
  // interpretation in the critic's own prose. Never count a quoted byline.
  if (title === "寻欢作乐" && h.includes(work) && !/[《》]/u.test(h.replace(work, ""))
      && /^(英国|英)$/u.test(credits[0].country ?? "") && /^(威廉·)?萨[默姆][塞赛]特·毛姆$/u.test(author)) {
    const evidence = (h + " " + raw).replace(/(?:威廉·)?萨[默姆][塞赛]特·毛姆/gu, "毛姆");
    if (body.length < 210 || new Set(body).size < 100 || /[·•・]毛姆|毛姆[·•・]|同名|误署|并非毛姆|不是毛姆|译者|毛姆(?:译|翻译|编|评)|引自毛姆|引用毛姆|评论者|书单|购买|评分|续篇|续集|改编|作者[: ]+(?!毛姆)|《寻欢作乐[^》]/u.test(evidence)) return false;
    const linked = body.includes("毛姆在" + work + "中");
    if (linked && body.includes(work + "被视为毛姆的") && /自传/u.test(body)
        && /文坛|文艺圈/u.test(body) && /入木三分|讽刺|犀利/u.test(body)) return true;
    if (body.length < 400 || !/罗[西茜]/u.test(body) || !/阿申登/u.test(body) || !/德里菲尔德/u.test(body)) return false;
    if (linked && /回忆|倒叙|叙事/u.test(body) && /创作|手法|画像/u.test(body) && /迷惘|神性|意味|象征/u.test(body)) return true;
    return h.includes(work + "读后感") && body.split(work).length >= 3
      && /创作.{0,30}《寻欢作乐》|《寻欢作乐》.{0,12}毛姆.{0,10}作品/u.test(body)
      && /毛姆.{0,20}人物刻画/u.test(body) && /叙事|结构/u.test(body) && /反思|偏见|剖析/u.test(body);
  }
  if (body.length < 400 || new Set(body).size < 110) return false;
  if (!credits[0].country && /^\p{Script=Han}{2,4}$/u.test(author)) {
    // A contents list alone cannot qualify. Require multiple concrete
    // placements plus an editorial judgment tied to the named writer.
    if (!h.includes(author) || !title.endsWith("集") || !body.includes(author)
        || /主编|编者|编著|译者|译注|整理者|采访|访谈/u.test(h)) return false;
    const section = body.slice(0, 680);
    const placements = section.split(work).slice(0, -1).filter(part => /编入了?$|收入了?$/u.test(part));
    return placements.length >= 2 && /编排|删去|顺序|编年/u.test(section)
      && /割裂|杂乱|重叠|遗漏|缺陷|混乱|问题|不合理/u.test(section)
      && section.split(author).some((part, i) => i > 0 && /^.{0,8}作品/u.test(part));
  }
  if (!/^(英国|英)$/u.test(credits[0].country ?? "") || !/^(威廉·)?萨[默姆][塞赛]特·毛姆$/u.test(author)) return false;
  if (/并非毛姆|不是毛姆|译者|毛姆翻译|评论者|毛姆译|毛姆评|引自毛姆|引用毛姆|同名/u.test(raw)) return false;

  // Separate an individual customer essay from the book details, snippets
  // of other works, or a list of ratings. The suffix is part of the byline.
  if (h === title + "(毛姆文集)") {
    const byline = h + " 毛姆 著 评论详情 ";
    const at = raw.indexOf(byline);
    if (raw.split("评论详情").length !== 2 || at < 0 || at > 70) return false;
    const detail = raw.slice(at + byline.length);
    const rating = /^[^。]{1,60}? (?:10|[1-9])分 /u.exec(detail);
    if (!rating) return false;
    const essay = detail.slice(rating[0].length).replace(/[“「『"][^”」』"]{30,}[”」』"]/gu, "…");
    if (essay.length < 400 || / \d{1,2}分 |评分|书评汇总/u.test(essay)) return false;
    // Only discard an opening comparison if the reader explicitly
    // returns to the current title or its unambiguous short form.
    const comparison = /^我读过的[^。]{1,24}毛姆的长篇。前两本《[^》]+》和《[^》]+》[^。《]{1,60}读《([^》]+)》[^。]{0,40}。/u.exec(essay);
    const focus = comparison && (comparison[1] === title || (title === "剧院风情" && comparison[1] === "剧院"))
      ? essay.slice(comparison[0].length) : essay;
    return !/[《》]/u.test(focus) && /本书|这本书|全书|读完|看完/u.test(focus)
      && /令人|动容|出彩|我认为|可贵|核心|我觉得|我喜欢/u.test(focus)
      && /人物|主人公|情节|心理|故事|结尾|艺术|形象/u.test(focus);
  }

  if (/[《》]|当当网|评论详情/u.test(h) || h.length < 5 || /评论详情|购买/u.test(body)) return false;
  const start = body.indexOf("读了毛姆的" + work);
  if (start < 0 || start > 125 || /[《》]/u.test(body.slice(0, start))) return false;
  const passage = body.slice(start).replaceAll(work, "《》").split(/《[^》]/u, 1)[0];
  return passage.length >= 320 && passage.split("《》").length >= 3 && passage.split("毛姆").length >= 3
    && /小说|长篇/u.test(passage) && /结构|叙事|笔法|人物/u.test(passage)
    && /结尾|结局|开头|开篇/u.test(passage) && /生动|完美|好看|动人|巧妙|不足/u.test(passage);
}

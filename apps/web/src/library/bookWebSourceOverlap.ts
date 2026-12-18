// Local text correspondence only. Never a recommendation or a quality score.
const clean = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// A locked personal space can return HTTP 200 with an entire help page.
// A login link, a mention of "锁定" or a discussion of account restrictions
// cannot by itself override an actual article.
function spaceNotice(text: string): boolean {
  if (text.length > 960) return false;
  const plain = text.normalize("NFKC").trim();
  const start = plain.search(/(?:经过核实[,，]?\s*)?(?:本空间|当前机构空间)(?:由于|已被)/u);
  if (start<0 || start>360 || /[。!?《》]/u.test(plain.slice(0,start))) return false;
  const notice = plain.slice(start).replace(/\s+/gu,"");
  return /已被管理员(?:\(或客服\))?(?:锁定|封锁)[。.!]/u.test(notice)
    && /(?:本空间现|目前机构空间)无法正常访问[,，]也无法进行任何操作[。.!]/u.test(notice)
    && /如需(?:解锁|重新开放)[^。!?]{1,80}联系[^。!?]{0,80}处理[。.!]?$/u.test(notice)
    && !/[《》]/u.test(notice);
}

export function excerptCheck(source: { title: string; excerpt: string }, page: { text: string; truncated: boolean }) {
  if (!page.truncated && spaceNotice(page.text)) return "locked";
  const body = clean(page.text.slice(0, 30000));
  if (body.length < 100 && /正在加载|加载中|正在跳转|正在跳轉|请稍候|请启用|pleasewait|loading|redirecting/u.test(body)) {
    return "placeholder";
  }
  // Short breadcrumbs and page chrome can be the only visible text on
  // a dynamic article. Preserve genuine short prose even if it mentions a menu.
  const raw = page.text.normalize("NFKC").trim().toLowerCase();
  if (body.length < 140 && !/[。！？!?]/u.test(raw)) {
    const breadcrumb = /当前位置|當前位置|您所在的位置|您现在的位置|您的位置|您目前的位置|所在位置|you are here/u.test(raw);
    const controls = new Set(raw.match(/首页|首頁|返回顶部|回到顶部|上一页|下一页|上一条|下一条|上一篇|下一篇|正文|网站地图|网站导航|跳至内容|\b(?:home|next|previous|top)\b/gu));
    const divider = /[>›»→|]/u.test(raw);
    if ((breadcrumb && (controls.size > 0 || divider)) || (divider && controls.size >= 2)
      || (controls.size >= 3 && raw.includes("\n"))) return "navigation";
  }
  // A teaser may be repeated verbatim in the search excerpt.
  if (!page.truncated && raw.length <= 100) {
    const intro = /^(?:【导语】\s*:?|导语\s*:)\s*([^\r\n]+)$/u.exec(raw);
    if (intro && /小编.{0,12}介绍|来了解一下|阅读全文|点击查看/u.test(intro[1])) return "intro";
  }
  const title = clean(source.title);
  const excerpt = clean(source.excerpt);
  const snippet = title ? excerpt.replaceAll(title, "") : excerpt;
  const width = 48;
  let usable = false;
  for (let i = 0; i + width <= snippet.length; i++) {
    const fragment = snippet.slice(i, i + width);
    if (new Set(fragment).size < 14) continue;
    usable = true;
    if (body.includes(fragment)) return "match";
  }
  if (!usable) return "short";
  if (page.truncated || page.text.length > 30000) return "partial";
  // Check only after the full excerpt comparison. A real review may have
  // unrelated headlines and a feed attached below the article.
  const works = [...source.title.matchAll(/《([^《》]+)》/gu)].map(m => clean(m[1]));
  if (title && !body.includes(title) && !works.some(work => work && body.includes(work))) {
    const lines = raw.split(/\r?\n/u).map(s => s.trim()).filter(Boolean);
    const dates = lines.filter((s,i) => s === "推荐" && /^\d{4}-\d\d-\d\d \d\d:\d\d$/u.test(lines[i+1] ?? ""));
    if (dates.length >= 2 && lines.includes("点击加载更多") && lines.includes("友情链接")) return "feed";
    if (raw.length <= 120 && lines.length >= 3 && lines.length <= 5 &&
      /^\d+跟[贴帖]$/u.test(lines.at(-2)!) && lines.at(-1) === "app专享") return "feed";
  }
  return "absent";
}

export const excerptMessages = {
  match: "网页文字与搜索节选有连续相同的内容，仍需判断是否为本书书评。",
  navigation: "可能只读到导航或栏目名称，未取得可核对的正文。请打开原网页查看。",
  feed: "可能只读到推荐列表或其他文章的卡片，未确认正文。请打开原网页查看。",
  intro: "可能只读到导语，未确认正文。请打开原网页查看。",
  locked: "这个空间已被锁定，当前页面只有访问提示，未取得文章正文。",
  placeholder: "读到的可能只是加载或跳转提示，请打开原网页查看。",
  short: "去掉标题后，节选中可供比对的文字不足。",
  partial: "仅比对了部分网页文字，暂未找到连续相同的内容。",
  absent: "在已提取的文字中未找到连续相同的内容，原网页可能已更新或提取不完整。",
};

// Local text correspondence only. Never a recommendation or a quality score.
const clean = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function excerptCheck(source: { title: string; excerpt: string }, page: { text: string; truncated: boolean }) {
  const body = clean(page.text.slice(0, 30000));
  if (body.length < 100 && /正在加载|加载中|正在跳转|正在跳轉|请稍候|请启用|pleasewait|loading|redirecting/u.test(body)) {
    return "placeholder";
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
  return page.truncated || page.text.length > 30000 ? "partial" : "absent";
}

export const excerptMessages = {
  match: "网页文字与搜索节选有连续相同的内容，仍需判断是否为本书书评。",
  placeholder: "读到的可能只是加载或跳转提示，请打开原网页查看。",
  short: "去掉标题后，节选中可供比对的文字不足。",
  partial: "仅比对了部分网页文字，暂未找到连续相同的内容。",
  absent: "在已提取的文字中未找到连续相同的内容，原网页可能已更新或提取不完整。",
};

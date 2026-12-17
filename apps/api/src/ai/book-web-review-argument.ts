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

import { describe, expect, it } from "vitest";
import { essayReading } from "./book-web-review-essay.js";

const title = "春风集", author = "王林著";
const notes = "王林的《春风集》——读书散记之三";
const opening = "我以为王林先生的散文有两种不同的写法。一种是坐在灯下回想童年的细节，一种是写眼前的故乡，读来仿佛很近，却总隔着无法回去的那些年。";
const context = "在北方小城生活的人，都还记得旧时河岸上长长的一排杨树。到了开春，雪水还未化尽，渡口便有了往来的人，几位老人常常坐在树下闲话。".repeat(3);
const argument = "《春风集》里的散文借空荡荡的渡口反衬出故乡人内心的孤独。";
const essay = opening + context + argument;
const test = (h: string, e = essay, a = author) => essayReading(title, a, h, e);

describe("reading a collection of essays", () => {
  it.each([notes, "读王林先生《春风集》的一点感想", "《春风集》 ——王林最近的杂感散文集"])("matches %s", h => {
    expect(test(h, h + "。" + essay)).toBe(true);
  });
  it("can discuss another book before returning to the named collection", () => {
    expect(test(notes, "我也读过《秋水》。" + essay)).toBe(true);
    expect(test(notes, opening + context + "《春风集》刚出版。" + argument.replace("春风集", "秋水"))).toBe(false);
  });
  it("requires more than a bare title and general praise", () => {
    expect(test(title)).toBe(false);
    const study = "全书解读 《春风集》写的是故乡。王林通过反复出现的渡口写时间。《春风集》的核心不是思乡，而是人们如何在失去故园之后重新认识自己。序言追溯归乡之路，使全书具有细致而深沉的感情色彩。";
    expect(test(title, study + context)).toBe(true);
    expect(test(title, study.replace("王林","王森") + context)).toBe(false);
  });
  it.each(["王森的《春风集》——读书散记", "读王林《春风集》《秋水》有感", "王林的《春风集续篇》——读书散记", "读王林《春风集》片段", "王林的散文"])("ignores %s", h => {
    expect(test(h)).toBe(false);
  });
  it.each(["王林编著", "王林、李夏著", "王林译", "王林林著", ""])("does not infer a writer for %s", a => {
    expect(test(notes, essay, a)).toBe(false);
  });
  it.each(["百度百科", "内容简介", "参考文献", "《春风集》是王森的散文集。", "同名作品"])("excludes %s", prefix => {
    expect(test(notes, prefix + essay)).toBe(false);
  });
  it("requires complete commentary outside reported speech", () => {
    for (const text of [opening + context, essay.slice(0,-1), opening + context + "“" + argument + "”", argument])
      expect(test(notes, text)).toBe(false);
  });
});

it("links a writer's retrospective to the author's own published reading", () => {
  const memoir = "我与《春风集》：回忆“重读王林”发表的往事";
  const text = opening + context + "我在《重读王林》中这样写过：“试看《春风集》的一页。《春风集》里的《北岸》以沉默反衬喧闹，构思何等精妙！”";
  expect(test(memoir, text)).toBe(true);
  expect(test(memoir, text.replace("我在", "别人曾在"))).toBe(false);
  expect(test(memoir, text.replace("北岸", "夏日集"))).toBe(false);
  expect(test(memoir, text.replace("重读王林", "冬日随想"))).toBe(false);
});

import { describe, expect, it } from "vitest";
import { assessBookReviewCandidate as assess, singleReviewWriter } from "./book-web-review-candidate.js";
import { quotedCommentator } from "./book-web-review-quotation.js";

const book = { title: "鼠疫", author: "鲁迅著", isbn: "" };
const review = (excerpt: string, title = "温故篇读《鼠疫》的记忆") => ({ title, excerpt });
const passage = "它被鲁迅称作“反抗绝望”，而被北岛表述为“走向冬天”。";

describe("a cited speaker or reviewer cannot be the sole writer cue", () => {
  it.each([
    passage, "这种精神被鲁迅先生称为「勇气」。", "此举被作家鲁迅概括为“坚韧”。",
    "這被魯迅稱為「堅韌」。", "文章引用鲁迅的一句话：“请先读书。”",
    "借用鲁迅的说法，“别样的眼光”。", "鲁迅评《鼠疫》对人物的刻画。",
    "书评人：鲁迅。", "书评作者鲁迅认为，描写很有意思。", "译者鲁迅。", "鲁迅撰文。", "评论者：鲁迅。",
    passage + "鲁迅说：“勇气可贵。”", "主编鲁迅。"+passage,
  ])("checks each mention in %s", excerpt => {
    const card = review(excerpt);
    expect(assess(card,book).eligible).toBe(false);
    expect(singleReviewWriter(book,card)).toBeUndefined();
  });
  it("keeps literal evidence in the source while vetoing the false credit", () => {
    const card = Object.freeze(review(passage));
    expect(assess(card,book)).toMatchObject({work:{authorTextSeen:true},genre:{reviewTextSeen:true},eligible:false});
    expect(card.excerpt).toBe(passage);
    expect(assess(card,{...book,author:"北岛著"}).eligible).toBe(false);
  });
  it.each(["鲁迅的《鼠疫》另有深意。", "《鼠疫》的作者鲁迅说，细节很重要。",
    "鲁迅创作的《鼠疫》以医生为线索。","这部作品由鲁迅创作。","作品被鲁迅写成了小说。"])(
    "preserves a distinct writing credit %s", credit => {
      expect(assess(review(passage+credit),book).eligible).toBe(true);
      expect(assess(review(credit+passage),book).eligible).toBe(true);
    });
  it("preserves a heading credit even if every body mention is quoted", () => {
    expect(assess(review(passage,"读鲁迅的《鼠疫》有感"),book).eligible).toBe(true);
  });
  it("does not cross the heading boundary or veto an ambiguous judgment",()=>{
    expect(quotedCommentator("被鲁迅\n称作“戏言”","鲁迅")).toBe(false);
    expect(quotedCommentator("由鲁迅创作的《》","鲁迅")).toBe(false);
    expect(quotedCommentator("鲁迅认为：“值得再读。”","鲁迅")).toBe(false);
    expect(quotedCommentator("作者鲁迅评述《》","鲁迅")).toBe(false);
    expect(quotedCommentator("他被冠以鲁迅的称号。","鲁迅")).toBe(false);
  });
});

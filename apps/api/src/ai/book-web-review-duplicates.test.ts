import { describe, expect, it } from "vitest";
import { distinctReviewIds } from "./book-web-review-duplicates.js";

describe("reordered review titles", () => {
  const body = Array.from({ length:640 }, (_,i) => String.fromCodePoint(0x4e00+i)).join("");
  const one = { id:"W1", title:"读《河谷》：流动的时间与静止的山川", url:"https://a.test/a", excerpt:"甲站" + body };
  const two = { id:"W2", title:"流动的时间与静止的山川——读《河谷》有感", url:"https://b.test/b", excerpt:body + "乙站" };
  it("keeps first in selector order and leaves both sources intact", () => {
    const inputs = [one,two], copy = structuredClone(inputs);
    expect(distinctReviewIds(["W2","W1"], inputs)).toEqual(["W2"]);
    expect(inputs).toEqual(copy);
  });
  it.each([
    {title:two.title.replace("河谷","河流")}, {title:two.title.replace("山川","山水")},
    {excerpt:body.slice(0,470)}, {excerpt:body + "另文".repeat(210)},
  ])("keeps distinct context %#", change => {
    expect(distinctReviewIds(["W1","W2"],[one, {...two,...change}])).toEqual(["W1","W2"]);
  });
  it("ignores low-diversity boilerplate", () => {
    const excerpt = "请输入您的评论".repeat(120);
    expect(distinctReviewIds(["W1","W2"],[{...one,excerpt},{...two,excerpt}])).toHaveLength(2);
  });
});

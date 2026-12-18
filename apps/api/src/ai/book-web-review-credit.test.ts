import { describe, expect, it } from "vitest";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";

describe("surname-only statements and competing full names", () => {
  const book = { title: "钢铁是怎样炼成的", author: "（苏联）尼·奥斯特洛夫斯基原著", isbn: "" };
  const title = "《钢铁是怎样炼成的》书评";
  const credit = "本书作者是奥斯特洛夫斯基。";

  it.each(["亚历山大奥斯特洛夫斯基", "亚历山大·奥斯特洛夫斯基", "亚历山大・奥斯特洛夫斯基",
    "亚历山大 奥斯特洛夫斯基", "尼基塔奥斯特洛夫斯基"])("rejects a competing byline %s", name => {
    expect(assess({ title: title + "｜" + name, excerpt: credit }, book).eligible).toBe(false);
  });

  it.each(["即亚历山大奥斯特洛夫斯基。", "全名是亚历山大奥斯特洛夫斯基。",
    "但他并非作者。", "作者另有其人。"])("rejects a conflicting explanation %s", tail => {
    expect(assess({ title, excerpt: credit + tail }, book).eligible).toBe(false);
  });

  it("does not turn a known title and a surname into an arbitrary catalog identity", () => {
    for (const author of ["（俄）亚历山大·奥斯特洛夫斯基著", "（苏）亚·奥斯特洛夫斯基著"]) {
      expect(assess({ title, excerpt: credit }, { ...book, author }).eligible).toBe(false);
    }
  });

  it("checks conflicts outside the known title too", () => {
    const other = { title: "远方的海岸", author: "（俄）安东·彼得洛夫著", isbn: "" };
    const heading = "《远方的海岸》书评";
    const excerpt = "本书作者是彼得洛夫。";
    expect(assess({ title: heading + "｜伊万彼得洛夫", excerpt }, other).eligible).toBe(false);
    expect(assess({ title: heading + "｜安东彼得洛夫", excerpt }, other).eligible).toBe(true);
  });

  it.each(["这本书的结局其实并非必然。", "尼古拉奥斯特洛夫斯基写出了人的脆弱。",
    "奥斯特洛夫斯基称得上是现实的保尔。"])("retains a compatible statement %s", tail => {
    expect(assess({ title, excerpt: credit + tail }, book).eligible).toBe(true);
  });
});

describe("edition field separators", () => {
  const book = { title: "复活", author: "（俄罗斯）托尔斯泰原著", isbn: "" };
  it.each([" ", "　", "：", ": ", "\n"])("reads separated listing fields %j", sep => {
    const excerpt = "托尔斯泰的《复活》书评。出版社" + sep + "甲社 ISBN 9787530154045 页数" + sep + "168";
    expect(assess({ title: "包邮《复活》书评", excerpt }, book).eligible).toBe(false);
  });
  it("requires a listing context as well as field labels", () => {
    const excerpt = "托尔斯泰的《复活》书评。出版社 甲社 ISBN 9787530154045 页数 168。人物的转变引人深思。";
    expect(assess({ title: "《复活》书评", excerpt }, book).eligible).toBe(true);
  });
});

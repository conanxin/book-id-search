import { describe, it, expect } from "vitest";
import { comparisonText } from "./book-web-review-forms.js";
import { assessBookReviewCandidate as assess, reviewSearchAuthor } from "./book-web-review-candidate.js";

const work = {title:"悲惨世界",author:"（法）维克多·雨果著；奇异堡改写；詹翀绘画",isbn:""};
const source = {title:"《悲慘世界》讀後感",excerpt:"法國作家雨果在小說中描寫了巴黎的街道。"};
describe("comparison copies and last-name attribution", () => {
  it("compares the title and the credited original writer without changing input or search credit", () => {
    const copy = structuredClone(source);
    expect(assess(source, work).eligible).toBe(true);
    expect(source).toEqual(copy);
    expect(reviewSearchAuthor(work.author)).toBe("维克多·雨果；奇异堡改写");
    expect(assess({...source,title:"《悲惨世界》书评"}, {...work,title:"悲慘世界"}).eligible).toBe(true);
    expect(assess(source,work,{title:true} ).eligible).toBe(false);
  });
  it.each(["遠大前程","戰爭與和平","紅樓夢","歷險記","長篇小說"])("preserves length in %s", value => {
    expect(comparisonText(value)).toHaveLength(value.length);
    expect(comparisonText(value)).not.toBe(value);
  });
  it("leaves ambiguous characters and punctuation alone", () => {
    expect(comparisonText("發髮，💡《后》")).toBe("發髮，💡《后》");
  });
  it.each(["这是我的读书笔记。雨果的《悲惨世界》给我留下深刻印象。", "法国雨果著《悲惨世界》。", "雨果在这部长篇巨著里，着重刻画了社会各阶层的矛盾。"])("recognizes linked author %s", excerpt => {
    expect(assess({...source,excerpt},work).eligible).toBe(true);
  });
  it("stops surname evidence at the next named work", () => {
    const text = "《悲慘世界》中，雨果在小說中塑造了许多人物。";
    expect(assess({...source,excerpt:text+"另一部《小说》。"},work).eligible).toBe(true);
    expect(assess({...source,excerpt:"先谈《小说》。"+text},work).eligible).toBe(false);
    expect(assess({...source,excerpt:"另一·雨果。"+text},work).eligible).toBe(false);
  });
  it.each(["并非作家雨果的《悲惨世界》。", "译者雨果在《悲惨世界》中写道。", "《悲惨世界》读者雨果在小说中发现了问题。", "《悲惨世界》很有意义。雨果在小说中看到了自己的经历。", "雨果梦见一座城市。", "雨果曾经到访。雨果在这里生活过。", "译者：雨果的《悲惨世界》。", "作家小雨果在小说中写到了河流。", "书评作者雨果在小说中看到了许多问题。", "另一·雨果在这部小说中提出质疑。", "雨果在《其他作品》中写了一段描写。", "安·雨果的《悲惨世界》。", "雨果的《悲惨世界》译本。", "不是雨果的《悲惨世界》。"])("does not infer an author from %s", excerpt=>{
    expect(assess({...source,excerpt}, work).eligible).toBe(false);
  });
  it.each(["（法）维克多·雨果著；刘某著", "（法）维克多·雨果译", "（法）维克多·雨果改写", "（法）维克多·雨果编著", "（法）维克多·雨果主编"])("rejects %s", author=>{
    expect(assess(source,{...work,author}).eligible).toBe(false);
  });
  it.each(["《悲慘世界》《第二部》書評", "《悲慘世界續篇》書評", "《悲慘世界》改編版影評", "《悲慘世界》館藏目錄", "《悲慘世界》書評課程講義"])("preserves exclusions %s", title => {
    expect(assess({...source,title},work).eligible).toBe(false);
  });
});
describe("work-specific analysis", () => {
  const book={title:"河谷",author:"王海著",isbn:""};
  const title="王海《河谷》的史诗性品格";
  const claim="《河谷》将核心人物塑造成为具有强烈历史使命感的普通劳动者。";
  it.each([claim, "前文提到了《山野》。"+claim, "王海用朴实的语言和克制的描写勾勒出两代人截然不同的精神面貌。"])("allows a complete argument about the named work %s", excerpt => {
    expect(assess({title,excerpt},book).eligible).toBe(true);
  });
  it.each([claim.slice(0,-1),"《山野》将核心人物塑造成为具有强烈历史使命感的普通劳动者。","“"+claim+"”","教学目标。"+claim,"本文旨在探讨叙述手法。","参考文献："+claim,"编者推荐语："+claim, "这部作品的写法很简洁。它使得读者印象深刻。"])("does not borrow a claim %s",excerpt => {
    expect(assess({title,excerpt},book).eligible).toBe(false);
  });
});

import { describe, it, expect } from "vitest";
import { focusedSection } from "./book-web-review-focus.js";
import { ambiguousByline } from "./book-web-review-foreign.js";
import { reviewAlternatives, reviewCopies, distinctReviewIds } from "./book-web-review-duplicates.js";

const writer = { text: "萨默塞特·毛姆", country: "英", fromMetadata: false };
const local = { text: "鲁迅", fromMetadata: false };
const analysis = "在我看来，小说最动人的地方是结尾。开头满屋子的客人还在争论演员的生活为何必须取悦别人，" +
  "结束时她却独自享受安静的晚餐。这段叙事里的转折令人物的选择显得十分可信。" +
  "舞台和餐厅之间的距离给了读者重新理解她的机会。即使说她并不后悔过去的时光，也不会损害作品的结构。" +
  "艺术生涯中的种种决定，通常出于人们根本没有注意到的念头。至于那些热闹的对白，反倒像是专门用来掩盖它们的。";
const story = "上周读了毛姆的《剧院风情》。我觉得《剧院风情》里毛姆的安排很巧妙。" + analysis.repeat(3);
const history = "甲文编入《集外集》，乙文也编入了《集外集》。我认为这种编排割裂了鲁迅作品的连续性。";
const volume = "剧院风情(毛姆文集)";
const detail = volume + " 毛姆 著 评论详情 角色的选择 10分 看完这本书，" + analysis.repeat(3);

describe("substantial discussion outside an exact headline", () => {
  it("uses an attributed reading in the lead", () => {
    expect(focusedSection("剧院风情", [writer], "舞台之外的自由", story)).toBe(true);
  });
  it.each(["读了别人的", "引用毛姆的", "译者写的", "读了毛姆翻译的", "读了安东的"])("does not transfer %s", replace => {
    expect(focusedSection("剧院风情", [writer], "舞台之外的自由", story.replace("读了毛姆的", replace))).toBe(false);
  });
  it("requires specific evidence on editing and the target", () => {
    const test = (s: string) => focusedSection("集外集", [local], "鲁迅作品编年得失", s + analysis.repeat(3));
    expect(test(history)).toBe(true);
    expect(test(history.replace("割裂", "体现"))).toBe(false);
    expect(test(history.replace("《集外集》", "《集外集拾遗》"))).toBe(false);
    expect(test(history.replace("鲁迅", "作者"))).toBe(false);
  });
  it("recognizes just one substantive review, with a matching credit", () => {
    expect(focusedSection("剧院风情", [writer], volume, detail)).toBe(true);
    expect(focusedSection("剧院风情", [writer, local], volume, detail)).toBe(false);
    expect(focusedSection("剧院风情", [{ ...writer, fromMetadata: true }], volume, detail)).toBe(false);
  });
  it.each(["加入购物车", "评论详情 另一条 8分 ", "《为爱而来》", "本书定价", "评论列表", "评分", "ISBN"])("excludes %s", tail => {
    expect(focusedSection("剧院风情", [writer], volume, detail + tail)).toBe(false);
  });
});

describe("dotted credits with incomplete evidence", () => {
  it.each([["美","厄纳斯特·海明威"],["美国","欧内斯特·海明威"],["美","厄内斯特·海明威"],
    ["英","威廉·莎士比亚"],["英国","查尔斯·狄更斯"],["俄","伊·屠格涅夫"],["俄罗斯","伊凡·屠格涅夫"]])("retains %s %s", (country,text) => {
    const family = text.split("·").at(-1)!;
    const credit = { country, text, fromMetadata: false };
    const unknown = { ...credit, text: "亚伦·" + family };
    expect(ambiguousByline([credit], family, analysis)).toBe(false);
    expect(ambiguousByline([unknown], family, analysis)).toBe(true);
    expect(ambiguousByline([unknown], family, "译者：" + unknown.text)).toBe(true);
    expect(ambiguousByline([unknown], family, unknown.text + "著")).toBe(false);
  });
});

const card = (id: string, title: string, excerpt: string) => ({ id, title, excerpt, url: "https://" + id + ".example.org/review" });
describe("mirrors and independent options", () => {
  const a = card("W1", "鲁迅作品编年得失", history + analysis.repeat(4));
  const b = card("W2", "再谈集外文", history + analysis.repeat(4));
  it("collapses a renamed editorial essay while keeping a cross-site link", () => {
    expect(distinctReviewIds(["W2","W1"], [a,b])).toEqual(["W2"]);
    expect(reviewCopies(["W1"],[a,b])).toEqual([{ sourceId:"W1", copyId:"W2" }]);
    expect(reviewCopies(["W1"],[a,{ ...b,url:a.url+"2" }])).toEqual([]);
  });
  it("does not merge two discussions by the same quoted block", () => {
    const cards = [a,b].map(c => ({...c, excerpt:history + "“" + analysis.repeat(4) + "”" + c.title }));
    expect(distinctReviewIds(["W1","W2"], cards)).toEqual(["W1","W2"]);
  });
  it("omits a second introduction in the middle of a different article from manual options", () => {
    const mixed = card("W3","莫言《白狗秋千架》解读", "之前的情节引人入胜".repeat(6) + "。 白狗秋千架读后感 《白狗秋千架》是莫言的作品，最近我有幸拜读。");
    const essay = card("W4","读《白狗秋千架》","这是另一篇作者独立成文的读书感想。");
    expect(reviewAlternatives([mixed, essay],["W1"],[a,mixed,essay])).toEqual(["W4"]);
    expect(reviewAlternatives([essay],[],[essay])).toEqual([]);
  });
});

describe("novel-specific discussion outside extensive quotations", () => {
  const h = "文坛的众生相——读《寻欢作乐》";
  const detail = "《寻欢作乐》被视为毛姆的情感自传。毛姆在《寻欢作乐》中描绘文艺圈，笔锋犀利。";
  const varied = Array.from({length:430},(_,i)=>String.fromCodePoint(0x6300+i)).join("");
  const check = (body: string, heading=h) => focusedSection("寻欢作乐",[writer],heading,body);
  it("requires work attribution and an independent judgment",()=>{
    expect(check(detail+varied)).toBe(true);
    expect(check(detail)).toBe(false);
    expect(check("“"+detail+"”"+varied)).toBe(false);
    expect(check(detail.replace("情感自传","随笔")+varied)).toBe(false);
    expect(check(detail+varied,h+"与《月亮与六便士》")).toBe(false);
    expect(check(detail+varied,"另一本小说")).toBe(false);
    expect(check(detail.replaceAll("毛姆","卡洛·毛姆")+varied)).toBe(false);
    expect(check("译者序"+detail+varied)).toBe(false);
  });
  it("checks characters and narrative interpretation together",()=>{
    const body="毛姆在《寻欢作乐》中回忆罗茜和德里菲尔德，阿申登凝视画像时感到迷惘。";
    expect(check(body+varied)).toBe(true);
    for(const name of ["阿申登","罗茜","德里菲尔德","迷惘","画像","回忆"])expect(check(body.replace(name,"")+varied)).toBe(false);
    expect(focusedSection("寻欢作乐",[{...writer,text:"卡洛·毛姆"}],h,body+varied)).toBe(false);
  });
});

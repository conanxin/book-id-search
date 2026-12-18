import { describe, expect, it } from "vitest";
import { columnReading } from "./book-web-review-column.js";
import { publicationPanel } from "./book-web-review-foreign.js";
import { assessBookReviewCandidate } from "./book-web-review-candidate.js";
import { reviewCopies, distinctReviewIds, independentReviewPair } from "./book-web-review-duplicates.js";

const passage = (offset = 0) => Array.from({length: 630}, (_, i) => String.fromCodePoint(0x6800 + i + offset)).join("");
const varied = passage();
const credit = (text: string, country?: string) => [{text, country, fromMetadata: false}];
const review = "这篇小说从头到尾都在刻画人物的命运。笔触细腻，叙事手法又出人意料，令人深思。";
const book = "黑骏马";
const heading = "读《黑骏马》有感";
const body = "英国女作家安娜·西韦尔的《黑骏马》，让我感受到小黑与主人之间的信任。" + review + varied;

describe("column attribution stays scoped to one work", () => {
  it("recognizes the translated credit without admitting a namesake", () => {
    expect(columnReading(book, credit("安娜·休厄尔","英"), heading, body)).toBe("full");
    for (const who of [credit("彼得·休厄尔","英"), credit("安娜·休厄尔","美"),
      credit("休厄尔","英"), [{text:"安娜·休厄尔",country:"英",fromMetadata:true}]]) {
      expect(columnReading(book, who, heading, body)).toBeUndefined();
    }
  });
  it("rules out competing books, translator credit and a missing argument", () => {
    for (const other of [body + "张承志", body.replace("尔的", "尔译的"), body.replace(varied,""), "引用" + body.slice(5)]) {
      expect(columnReading(book,credit("安娜·休厄尔","英"),heading,other)).toBeUndefined();
    }
  });
  it("keeps a painter's story tied to the credited writer", () => {
    const title = "克林索尔的最后夏天", h = "画笔尖的盛夏";
    const s = "黑塞通过《克林索尔的最后夏天》写出了画家克林索尔。克林索尔的色彩与生命。" + review + varied;
    expect(columnReading(title,credit("赫尔曼·黑塞","德"),h,s)).toBe("full");
    expect(columnReading(title,credit("彼得·黑塞","德"),h,s)).toBeUndefined();
    expect(columnReading(title,credit("赫尔曼·黑塞","德"),h,"引自"+s)).toBeUndefined();
  });
  it("distinguishes the sisters when matching a translated name", () => {
    const read = (who: string) => columnReading("简·爱",credit("夏洛特·勃朗特","英"),"《简·爱》读后感",
      who + "笔下的女性，简·爱的尊严，简·爱的自由。" + review + varied);
    expect(read("夏洛蒂·勃朗特")).toBe("full");
    expect(read("艾米莉·勃朗特")).toBeUndefined();
  });
  it("keeps the author and work in the lead of an otherwise untitled column", () => {
    const title = "孤城的另一面", name = "林青", h = "雨声改变了人物的命运";
    const lead = "副刊。" + h + "——读林青的长篇小说《孤城的另一面》。林青从《孤城的另一面》开篇就这样写。" + review + varied;
    expect(columnReading(title,credit(name),h,lead)).toBe("full");
    for (const other of [lead.replace("林青","林蓝"), lead.replace("副刊。", "一篇随笔。其他文章。"),lead.replace("读林青","读林青译")]) {
      expect(columnReading(title,credit(name),h,other)).toBeUndefined();
    }
  });
  it("accepts an attributed single-work essay and rejects a mere mention", () => {
    const read = (s: string) => columnReading("山居记",credit("林青"),"《山居记》的结构",s + review + varied);
    expect(read("林青的小说《山居记》。作家林青。")).toBe("full");
    expect(read("提及《山居记》。林青。林青。")).toBeUndefined();
    expect(read("林青的小说《山居记》。林青还有《其他》。")).toBeUndefined();
  });
  it("does not conflate a collection and a single essay", () => {
    const read = (s: string) => columnReading("爱情问题",credit("史铁生"),"读《爱情问题》",s + "以同名文章为名，文字饱含情感。" + varied);
    expect(read("史铁生的散文集《爱情问题》。《故乡的胡同》《秋天的怀念》。")).toBe("full");
    expect(read("史铁生的散文集《爱情问题》。《故乡的胡同》《故乡的胡同》。")).toBeUndefined();
    expect(read("史铁生的散文《爱情问题》。《故乡的胡同》《秋天的怀念》。")).toBeUndefined();
  });
});

describe("separate readers and stitched exercise pages", () => {
  it("vetoes two separate dated comments before candidate admission", () => {
    const first = body + " 0 有用 某人 2023-12-26 02:43:28 上海";
    const excerpt = first + " " + review + " 1 有用 他人 2024-01-01 09:45 北京";
    expect(publicationPanel(heading,first)).toBe(false);
    expect(publicationPanel(heading,excerpt)).toBe(true);
    expect(assessBookReviewCandidate({title:heading,excerpt},{title:book,author:"（英）安娜·休厄尔著",isbn:""}).eligible).toBe(false);
  });
  it("requires a complete ending and an independent opening", () => {
    const first = body + "这是一本令人回味的书！ ";
    expect(publicationPanel(heading, first + "今天，当我看完了《黑骏马》这本书时，明白这本书是怎样的作品。" + varied)).toBe(true);
    expect(publicationPanel(heading, first + "今天，我读完了《黑骏马》后，继续思考。" + varied)).toBe(false);
    expect(publicationPanel(heading, "读后感范文一 " + varied + " 读后感范文二")).toBe(true);
  });
});

const card = (id: string, title: string, body = varied) => ({id,title,excerpt:title + " " + body,url:"https://"+id+".example.org/read"});
describe("reprints and revisions represent distinct reading choices", () => {
  const original = card("a","抚慰伤痛的修辞艺术——读迟子建《白雪乌鸦》");
  const headline = "迟子建《白雪乌鸦》：抚慰伤痛的修辞艺术";
  it("links a recast headline only with independently matching prose", () => {
    const mirror = card("b",headline);
    expect(reviewCopies(["a"],[original,mirror])).toEqual([{sourceId:"a",copyId:"b"}]);
    expect(distinctReviewIds(["b","a"],[original,mirror])).toEqual(["b"]);
    for (const other of [card("b",headline,passage(800)), card("b",headline.replace("迟子建","他人")),card("b",headline.replace("乌鸦","白鸽"))]) {
      expect(reviewCopies(["a"],[original,other])).toEqual([]);
    }
    const quote = "“" + varied + "”";
    expect(reviewCopies(["a"],[card("a",original.title,quote),card("b",headline,quote)])).toEqual([]);
  });
  it("allows a reading-plan prefix on the same essay", () => {
    const title = "尊严与爱，方成简·爱——《简·爱》读后感";
    expect(reviewCopies(["b"],[card("a","“美好少年”阅读计划 | "+title),card("b",title)])).toHaveLength(1);
  });
  it("does not offer a later revision as an interchangeable page", () => {
    const title = "书香·航空 鼓舞我砥砺前行 读史铁生散文集《爱情问题》有感 2018-05-24";
    const a = card("a","爱情问题 | 我正在读的一本书","鼓舞我砥砺前行。史铁生先生的散文集《爱情问题》。"+varied);
    const b = card("b",title,varied.slice(0,300)+passage(800));
    expect(reviewCopies(["a"],[a,b])).toEqual([]);
    expect(distinctReviewIds(["a","b"],[a,b])).toEqual(["a"]);
    expect(independentReviewPair(b,a)).toBe(false);
    expect(distinctReviewIds(["a","b"],[a,card("b",title,passage(800))])).toEqual(["a","b"]);
  });
});

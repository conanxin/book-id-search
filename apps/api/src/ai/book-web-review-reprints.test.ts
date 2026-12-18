import { describe, it, expect } from "vitest";
import { distinctReviewIds, independentReviewPair, reviewAlternatives } from "./book-web-review-duplicates.js";

describe("column headings, script variants and signed reprints",()=>{
  const prose=Array.from({length:570},(_,i)=>String.fromCodePoint(0x5300+i)+(i%4?"":"學")).join("")+"柳林风声";
  const text=prose.replaceAll("學","学");
  const a={id:"W2",title:"加繆寫的也是我們",excerpt:"甲报。"+prose,url:"https://first.test/a"};
  const b={id:"W4",title:"加缪写的也是我们",excerpt:"乙方网。"+text,url:"https://second.test/b"};
  const c={id:"W8",title:"品读经典：加缪写的也是我们",excerpt:"观点频道。"+text,url:"https://third.test/c"};
  it.each([["W2","W4","W8"],["W4","W8","W2"],["W8","W2","W4"]])(
    "keeps the first choice %s without offering other copies as options",(first,second,third)=>{
      const sources=[a,b,c], before=structuredClone(sources);
      expect(distinctReviewIds([first,second,third],sources)).toEqual([first]);
      expect(reviewAlternatives(sources,[first],sources)).toEqual([]);
      expect(sources).toEqual(before);
    });
  it.each([
    {title:"加缪写的是另一个我们"},
    {title:"另一篇评论：加缪写的也是我们"},
    {excerpt:text.slice(0,390)},
    {excerpt:text.slice(0,-50)+"其他意见。".repeat(10)},
    {excerpt:prose.slice(0,300)+text.slice(300)},
    {excerpt:"“"+text+"”这是不同的评论。"},
    {excerpt:text+"另外的思考".repeat(65)}
  ])("preserves separate content or uncertain attribution %#",variant=>{
    expect(distinctReviewIds(["W2","W4"],[a,{...b,...variant}])).toEqual(["W2","W4"]);
  });
  it("does not turn a short or low-variety shared text into a duplicate",()=>{
    for(const excerpt of ["节选".repeat(320),text.slice(0,280),"「"+text+"」"]){
      expect(distinctReviewIds(["W4","W8"],[{...b,excerpt},{...c,excerpt}])).toEqual(["W4","W8"]);
    }
  });
  it("needs the work itself in the aligned prose of a signed reprint",()=>{
    const x={...b,title:"对友谊和大自然的赞美",excerpt:"山河日报。"+"序言".repeat(14)+text};
    const y={...c,title:"《柳林风声》：对友谊和大自然的赞美（彭懿）"};
    expect(distinctReviewIds(["W4","W8"],[x,y])).toEqual(["W4"]);
    expect(independentReviewPair(x,y)).toBe(false);
    expect(distinctReviewIds(["W4","W8"],[x,{...y,title:y.title.replace("柳林风声","雪山河谷")}])).toEqual(["W4","W8"]);
    expect(distinctReviewIds(["W4","W8"],[x,{...y,excerpt:"新说".repeat(150)+text}])).toEqual(["W4","W8"]);
  });
  it("retains both signed readings when the credits disagree",()=>{
    const title="《柳林风声》：对友谊和大自然的赞美";
    expect(distinctReviewIds(["W4","W8"],[{...b,title:title+"（甲君）"},{...c,title:title+"（乙君）"}])).toEqual(["W4","W8"]);
  });
  it("keeps only the first of two syndicated essays with a column prefix",()=>{
    const name="余华《世事如烟》：梦魇般战栗于这荒诞的生死之间";
    const x={...b,title:"文学评论 "+name}, y={...c,title:name};
    expect(distinctReviewIds(["W4","W8"],[x,y])).toEqual(["W4"]);
    expect(distinctReviewIds(["W8","W4"],[x,y])).toEqual(["W8"]);
  });
});

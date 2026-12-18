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

describe("syndicated commentary across publishers", () => {
  const body = Array.from({length:650},(_,i)=>String.fromCodePoint(0x5000+i)).join("");
  const x = { id:"W1", title:"王海《雪原》：沉默、回响与河流", url:"https://one.test/a", excerpt:"甲报。" + body };
  const y = { ...x, id:"W2", url:"https://two.test/b", excerpt:"乙报。" + body + "。原文刊载" };
  it.each(["文学评论 | ","【文艺讲坛】","张帆：","","文艺评论 | 段爱松：","【文学评论】张帆：","文艺评论 张帆:"])("recognizes a shared headline after %s",prefix=>{
    const src = [x,{...y,title:prefix+y.title.replace("：","")}];
    expect(distinctReviewIds(["W2","W1"],src)).toEqual(["W2"]);
    expect(distinctReviewIds(["W1","W2"],src)).toEqual(["W1"]);
  });
  it.each([{title:y.title.replace("河流","山川")},{title:y.title.replace("雪原","河谷")},
    {excerpt:y.excerpt+"不同的文章".repeat(60)},{excerpt:y.excerpt.slice(0,440)}])("keeps unrelated material %#",part=>{
    expect(distinctReviewIds(["W1","W2"],[x,{...y,...part}])).toHaveLength(2);
  });
  it("allows scattered note numbers only with the same specific headline and extensive overlap",()=>{
    const copy = { ...y, title:"文艺评论 | 张帆："+x.title, excerpt:"乙报。"+body.replace(/.{120}/gu,"$&[11]") };
    for (const ids of [["W1","W2"],["W2","W1"]]) {
      expect(distinctReviewIds(ids,[x,copy])).toEqual([ids[0]]);
      for (const change of [{ title:copy.title.replace("雪原","高原") }, { title:copy.title.replace("河流","山脉") },
        { excerpt:copy.excerpt.slice(0,360)+"另一篇文章".repeat(80) }, {excerpt:"“"+body+"” 这是新文章。"}]) {
        expect(distinctReviewIds(ids,[x,{...copy,...change}])).toEqual(ids);
      }
    }
  });
  it("does not collapse independent essays sharing a long quotation or generic title",()=>{
    for (const [title,passage] of [[x.title,"“"+body+"”"],["《雪原》读后感",body]]) {
      expect(distinctReviewIds(["W1","W2"],[{...x,title,excerpt:passage+"甲评"},{...y,title,excerpt:passage+"乙评"}])).toHaveLength(2);
    }
  });
});

describe("parallel script versions of the same reader essay",()=>{
  const prose=Array.from({length:640},(_,i)=>String.fromCodePoint(0x5300+i)+(i%4?"":"學")).join("");
  const a={id:"W4",title:"寒假读后感：《河谷》",excerpt:"甲站。"+prose.replaceAll("學","学"),url:"https://example.org/a"};
  const b={id:"W9",title:"《河谷》讀後感",excerpt:"乙站导语。"+prose,url:"https://example.com/b"};
  it("deduplicates in model order without overwriting either raw card",()=>{
    const sources=[a,b], before=structuredClone(sources);
    expect(distinctReviewIds(["W9","W4"],sources)).toEqual(["W9"]);
    expect(distinctReviewIds(["W4","W9"],sources)).toEqual(["W4"]);
    expect(sources).toEqual(before);
  });
  it.each([{title:"《河流》讀後感"},{excerpt:prose.slice(0,350)},{excerpt:prose.slice(0,-48)+"新的结尾".repeat(12)},
    {excerpt:"“"+prose+"”"},{excerpt:prose.replaceAll("學","学")},{title:"《河谷》《河流》讀後感"}])(
    "retains distinct essays, partial text and long quotations %#",variant=>{
      expect(distinctReviewIds(["W4","W9"],[a,{...b,...variant}])).toEqual(["W4","W9"]);
    });
});

describe("comparative essays with identical headlines",()=>{
  const title="《青河》与《秋山》：不同时间中的两种文学视角";
  const body=Array.from({length:630},(_,i)=>String.fromCodePoint(0x4e00+i)).join("");
  const pair=(x:string,y:string,h=title)=>distinctReviewIds(["W2","W1"],[
    {title,url:"https://one.test/a",id:"W1",excerpt:x},
    {title:h,url:"https://two.test/b",id:"W2",excerpt:y}]);
  it("keeps the first proposal for overlapping, offset excerpts",()=>{
    expect(pair("甲".repeat(220)+body,body+"乙".repeat(110))).toEqual(["W2"]);
  });
  it("retains quoted passages, different subtitles and short intersections",()=>{
    expect(pair("甲“"+body+"”","乙“"+body+"”")).toHaveLength(2);
    expect(pair(body,body,title+"续")).toHaveLength(2);
    expect(pair(body,body.slice(0,420)+"另".repeat(210))).toHaveLength(2);
    expect(pair(body+"甲".repeat(720),body)).toHaveLength(2);
  });
});

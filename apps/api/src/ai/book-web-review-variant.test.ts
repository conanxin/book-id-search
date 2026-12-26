import { describe, expect, it } from "vitest";
import { distinctReviewIds, independentReviewPair } from "./book-web-review-duplicates.js";

describe("cross-site review variants", () => {
  const body = Array.from({length:900},(_,i)=>String.fromCodePoint(0x5600+i)).join("");
  const check = (title:string, other:string, x:string, y:string, merge:boolean) => {
    const a={id:"W1",title,excerpt:title+" 甲站。"+x,url:"https://a.test/a"};
    const b={id:"W2",title:other,excerpt:other+" 乙站。"+y,url:"https://b.test/b"};
    for (const [one,two] of [[a,b],[b,a]]) {
      const ids=[one.id,two.id];
      expect(distinctReviewIds(ids,[a,b])).toEqual(merge ? [one.id] : ids);
      if (merge) expect(independentReviewPair(one,two)).toBe(false);
    }
  };

  it("requires sustained script shifts and matching prose even for a short essay",()=>{
    const t="走在山川之中的少年——《风声》读后感", u="走在山川之中的少年——《風声》讀後感";
    const x=body.slice(0,330).replace(/.{4}/gu,"$&学"), y=x.replaceAll("学","學");
    check(t,u,x+"本文为我原创,未经授权禁止转载",y,true);
    check(t,u,x,y.slice(0,-20)+"另一篇结尾".repeat(4),false);
    check(t,u,x,x,false);
    check(t,u,"甲评“"+x+"”","乙评“"+y+"”",false);
    check(t,u.replace("少年","老人"),x,y,false);
  });

  it("requires a delimited column in the excerpt and identical prose",()=>{
    const title="《春水》:迟暮之后再回故乡的旅人", other="书中人物"+title;
    const a={id:"W1",title,excerpt:title+" 甲站。"+body,url:"https://a.test/a"};
    const b={id:"W2",title:other,excerpt:"书中人物|"+title+" 乙站。"+body,url:"https://b.test/b"};
    expect(distinctReviewIds(["W2","W1"],[a,b])).toEqual(["W2"]);
    expect(independentReviewPair(a,b)).toBe(false);
    expect(distinctReviewIds(["W1","W2"],[a,{...b,excerpt:b.excerpt+"新结论"}])).toEqual(["W1","W2"]);
    check(title,other,body,body,false);
  });

  it("requires a repeated document heading and the same introduction beyond the abstract",()=>{
    const t="试论《春水》中的城市与乡村", u=t+".docx";
    const x="摘要:"+body.slice(0,90)+"关键词:乡村 引言"+body.slice(90,470);
    check(t,u,x,t+x+body.slice(470),true);
    check(t,u,x,t+x.slice(0,200)+body.slice(560),false);
    check(t,u,body,t+body,false);
  });

  it("matches ordered edits across a newspaper cut only with edition and work metadata",()=>{
    const t="从回忆深处走来的故人", u=t+"——《春水》(插图版)书评";
    const seam=body.slice(400,660), lead=t+"《春水》"+body.slice(0,400);
    const x=lead+seam, y=seam.slice(0,60)+"补入的文字"+seam.slice(60)+body.slice(660);
    check(t,u,x,y,true);
    check(t,u,x.replace("春水","秋水"),y,false);
    check(t,u,x,y.slice(0,40)+body.slice(10,190)+y.slice(220),false);
    check(t,u,lead+"“"+seam+"”","“"+seam+"”"+body.slice(660),false);
  });
});

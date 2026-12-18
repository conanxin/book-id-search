import { describe, expect, it } from "vitest";
import { distinctReviewIds, independentReviewPair, reviewCopies } from "./book-web-review-duplicates.js";

describe("aligned reprints", () => {
  const text = Array.from({length:900},(_,i) => String.fromCodePoint(0x6000+i)).join("");
  const card = (n: number, title: string, body: string) => ({
    id:"W"+n, url:"https://site"+n+".test/article", title,
    excerpt:title+(n===1 ? " 甲网。" : " 乙日报。")+body,
  });
  const check = (a: ReturnType<typeof card>, b: ReturnType<typeof card>, same: boolean) => {
    const cards = [a,b], before = structuredClone(cards);
    for (const [sourceId,copyId] of [["W1","W2"],["W2","W1"]]) {
      expect(distinctReviewIds([sourceId,copyId],cards)).toEqual(same ? [sourceId] : [sourceId,copyId]);
      expect(reviewCopies([sourceId],cards)).toEqual(same ? [{sourceId,copyId}] : []);
    }
    if (same) expect(independentReviewPair(a,b)).toBe(false);
    expect(cards).toEqual(before);
  };
  it("allows a repeated headline and source credit across scripts", () => {
    const heading = "评《北方日记》：在白雪覆盖的河谷记录生活";
    const part = text.slice(0,600).replace(/.{6}/gu,"$&記錄");
    const simplified = part.replaceAll("記錄","记录");
    const one = card(1,"評《北方日記》：在白雪覆盖的河谷記錄生活",part+"（來源：北方日報）");
    check(one,card(2,heading,heading+simplified),true);
    check(one,card(2,heading,simplified.slice(0,-72)+"另一段文字".repeat(15)),false);
    check(one,card(2,heading.replace("河谷","山地"),simplified),false);
    check({...one,excerpt:"“"+part+"”"},card(2,heading,"“"+simplified+"”"),false);
  });
  it("requires the original headline, work and complete prose for a reading suffix", () => {
    const one = card(1,"长河落日，岁月如歌","《远行》"+text);
    const title = "长河落日 岁月如歌--《远行》读后感";
    check(one,card(2,title,"《远行》"+text+"（记者 张明）"),true);
    check(one,card(2,title,"《远行》"+text+"新的结尾"),false);
    check(one,card(2,title.replace("远行","故乡"),"《远行》"+text),false);
    check(card(1,one.title,"《远行》“"+text+"”甲评"),card(2,title,"《远行》“"+text+"”乙评"),false);
  });
  it("requires the same signed title and continuity beyond a shared quotation", () => {
    const title = "重读《北方日记》：回忆“山河岁月”的写作历程 作者 周林";
    const start = text.slice(0,260)+"一是故事曲折别致：“";
    const end = "”三是语言朴实清新：“"+text.slice(600)+"”";
    const middle = text.slice(260,420)+"”二是风格幽默诙谐：“"+text.slice(420,600);
    const one = card(1,title,start+middle);
    check(one,card(2,title,middle+end),true);
    check(one,card(2,title.replace("周林","吴芳"),middle+end),false);
    const quote = "“"+text.slice(260,600)+"”";
    check(card(1,title,text.slice(0,260)+quote),card(2,title,quote+text.slice(600)),false);
  });
  it("keeps different installments even if they repeat an introduction", () => {
    check(card(1,"品读《北方日记》②：在白雪覆盖的河谷记录生活",text+"第二期"),
      card(2,"品读《北方日记》④：在白雪覆盖的河谷记录生活",text+"第四期"),false);
  });
});

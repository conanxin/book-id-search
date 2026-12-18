import { describe, expect, it } from "vitest";
import { scopedReview } from "./book-web-review-titles.js";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";

const long = "我在两个季节里反复比较开篇与末段。那些偶然遇见的陌生人，各自知道了什么，又相互隐瞒了什么？开始时我觉得这样的安排近乎刻意，等到一路看完，才明白为何迟迟不让他们相见。".repeat(4);
const oscar={ text:"奥斯卡·王尔德", country:"英", fromMetadata:false };
const james={ text:"詹姆斯·巴里", country:"英国", fromMetadata:false };
const lu={ text:"鲁迅",fromMetadata:false };
const h="喜剧的两面——王尔德的社会讽刺喜剧《理想丈夫》";
const drama="而王尔德塑造的人物各自怀有秘密。全剧用对话制造悬念，结局充满反讽。"+long;
const dual="An Ideal Husband 理想丈夫";
const play="本剧的作者王尔德，是一位剧作家。王尔德的《理想丈夫》在这里避开了答案。王尔德在本剧中刻画了充满矛盾的人物，情节也让观众意外。"+long;
const p="游戏的代价";
const short="——读詹姆斯·巴里《彼得·潘》。小飞侠彼得·潘是个矛盾的人物。詹姆斯·巴里笔下的孤岛是自由的隐喻。"+long;
const full="——读《小飞侠彼得·潘》有感。《小飞侠彼得·潘》是詹姆斯·巴里写的。我认为他塑造的人物最有趣。"+long;
const works="作品《黄昏》和《夜雨》的笔调不同，讽刺的锋芒却同样深刻。"+long;
const chapter="第二节：且介亭杂文与鲁迅的艺术";
const section="《且介亭杂文》共三集，由鲁迅亲自编定其中两集。"+works;
const d=(head:string,body:string)=>scopedReview("理想丈夫",[oscar],head,body);
const a=(head:string,body:string)=>scopedReview("小飞侠",[james],head,body);
const z=(head:string,body:string)=>scopedReview("且介亭杂文",[lu],head,body);

describe("play text and performance",()=>{
  it("links a literary byline to the playwright's craft",()=>{
    expect(d(h,drama)).toBe("full");
    expect(d(dual,play)).toBe("full");
  });
  it.each(["詹姆斯·王尔德","译者王尔德","评论家王尔德","王尔德译","其他人"])("rejects the competing byline %s",name=>{
    expect(d(h.replace("王尔德",name),drama)).toBeUndefined();
  });
  it.each(["导演谈这部戏","这场演出","演员名单","独家剧照","购票","观后感","影评","同名作品","首演纪实","转载自报纸","评分 9","剧评","作者是旁人","新编电视剧"])("rejects %s",cue=>{
    expect(d(h,drama+cue)).toBeUndefined();
  });
  it("does not count a surname, translated phrase or closed quotation alone",()=>{
    expect(d(h,long)).toBeUndefined();
    expect(d(dual,play.replace("本剧的作者","译者"))).toBeUndefined();
    expect(d(dual,play.replace("王尔德的《理想丈夫》","别人的《理想丈夫》"))).toBeUndefined();
    expect(d(dual.replace("Ideal","Other"),play)).toBeUndefined();
    expect(d(h,"参考文献 "+drama)).toBeUndefined();
    expect(d(h,"“"+drama+"”")).toBeUndefined();
  });
});

describe("expanded title and related character",()=>{
  it.each([short,full])("requires both the book and the writer",b=>{
    expect(a(p,b)).toBe("alias");
    expect(a(p,b.replaceAll("詹姆斯","约翰"))).toBeUndefined();
    expect(a(p,b.replaceAll("彼得·潘","彼得·潘续集"))).toBeUndefined();
  });
  it.each(["篇十二","读后感(三)","好文精选","通用30篇读后感","儿童改编","动画片","译者","电影","百度百科","出版社","书籍介绍","ISBN","附集"])("rejects %s",cue=>{
    expect(a(p,short+cue)).toBeUndefined();
  });
  it("rejects the wrong writer, ambiguous credit and another catalog target",()=>{
    for (const credit of [{...james,text:"约翰·巴里"},{...james,country:"美"},{...james,fromMetadata:true}]) {
      expect(scopedReview("小飞侠",[credit],p,short)).toBeUndefined();
    }
    expect(scopedReview("小飞侠",[oscar,james],p,short)).toBeUndefined();
    expect(scopedReview("小飞侠续集",[james],p,short)).toBeUndefined();
    expect(a(p,short.replace("小飞侠",""))).toBeUndefined();
    expect(a("《另一部书》",full)).toBeUndefined();
  });
});
describe("criticism of a named set",()=>{
  it("links chapters, close readings and a section in a survey",()=>{
    expect(z(chapter,section)).toBe("full");
    expect(z("鲁迅晚年杂文欣赏","三本《且介亭杂文》即鲁迅晚年杂文的代表。"+works)).toBe("full");
    expect(z("评鲁迅的杂文","鲁迅的杂文就有三集《且介亭杂文》。"+works.replaceAll("《","〈").replaceAll("》","〉"))).toBe("full");
  });
  it.each(["末编","附集","选编","二集","续集"])("does not infer the collection from %s",suffix=>{
    expect(z(chapter,section.replace("杂文》","杂文"+suffix+"》"))).toBeUndefined();
    expect(z("读《且介亭杂文"+suffix+"》",section)).toBeUndefined();
  });
  it("requires multiple essays, the author and a critical assessment",()=>{
    expect(z(chapter,section.replace("《夜雨》","《黄昏》"))).toBeUndefined();
    expect(z(chapter,section.replace("鲁迅","别人"))).toBeUndefined();
    expect(z(chapter,section.replace("笔调","题目"))).toBeUndefined();
    expect(z(chapter,section.replace("作品","参考文献"))).toBeUndefined();
    expect(z("鲁迅杂文目录",section)).toBeUndefined();
    expect(z(chapter,"《且介亭杂文》"+works)).toBeUndefined();
  });
  it("works after comparison folding without changing the visible fields",()=>{
    const book={title:"且介亭杂文",author:"鲁迅著",isbn:""};
    const card=Object.freeze({title:"第二節：且介亭雜文與魯迅的藝術",excerpt:"《且介亭雜文》共三集，由魯迅親自編定其中兩集。"+works});
    expect(assess(card,book)).toMatchObject({eligible:true,linkedReading:true,work:{titleForm:"full"}});
    expect(assess(card,book,{excerpt:true}).eligible).toBe(false);
    expect(assess(card,book,{title:true}).eligible).toBe(false);
    expect(card.title).toContain("雜文");
  });
});

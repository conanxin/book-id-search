import {describe, expect, it} from "vitest";
import {linkedReading} from "./book-web-review-concordance.js";
import {assessBookReviewCandidate as assess} from "./book-web-review-candidate.js";
import {distinctReviewIds} from "./book-web-review-duplicates.js";

const writer = {text:"罗伯特·路易斯·史蒂文森", country:"英国", fromMetadata:false};
const title = "《化身博士》读后感";
const discussion = "我认为小说里人性的两面远比单纯的善恶对立复杂，叙事视角的转换让我重新思考那些看似确凿的证词。".repeat(4);
const credit = "《化身博士》是19世纪英国作家罗伯特.路易斯.史蒂文森写的小说。";
const check = (sentence:string, cut=false, h=title) => linkedReading("化身博士",[writer],h,sentence+discussion,cut);
describe("authorship in one clause",()=>{
  it.each([credit, "英国作家罗伯特路易斯史蒂文森所著的科幻小说《化身博士》让我难忘。"])("reads %s",sentence=>{
    expect(check(sentence)).toBe("full");
  });
  it("uses catalog names for a work outside the concordance",()=>{
    expect(linkedReading("雪中行者",[{...writer,text:"亨利·林登"}],"《雪中行者》读后感",
      "英国作家亨利.林登创作的短篇小说《雪中行者》让我难忘。"+discussion,false)).toBe("full");
  });
  it("compares traditional forms without rewriting the source",()=>{
    const card={title:"化身博士的讀後感",excerpt:"英國作家羅伯特路易斯史蒂文森所著的科幻小說《化身博士》讓我思考。"+discussion};
    expect(assess(card,{title:"化身博士",author:"（英国）罗伯特·路易斯·史蒂文森著；张文译",isbn:""}).eligible).toBe(true);
    expect(card.title).toBe("化身博士的讀後感");
  });
  it.each(["不是"+credit,credit.replace("英国","美国"),credit.replace("罗伯特.",""),credit.replace("路易斯","约翰"),
    credit.replace("写的","翻译的"),credit.replace("写的","评论的"),credit.replace("作家","译者"),credit.replace("作家","作家。"),
    credit.replace("化身博士","金银岛"),"参考文献："+credit,"书单："+credit,"内容简介："+credit,"电影版"+credit,
    "并非英国作家罗伯特路易斯史蒂文森所著的小说《化身博士》。",credit+"原作者另有其人。"])("rejects %s",sentence=>{
    expect(check(sentence)).toBeUndefined();
  });
  it("rejects truncation, aggregated reviews and uncertain responsibility",()=>{
    expect(check(credit,true)).toBeUndefined();
    expect(check(credit,false,title+"五篇")).toBeUndefined();
    expect(check(credit,false,title+"与《金银岛》")).toBeUndefined();
    for (const credits of [[{...writer,fromMetadata:true}],[writer,writer],[{...writer,country:"美"}]])
      expect(linkedReading("化身博士",credits,title,credit+discussion,false)).toBeUndefined();
  });
});

const english="I read this Gothic novella as a study of the narrator's fear and his moral blindness. The recurring imagery of locked doors makes the final discovery feel inevitable.";
const chapter="Horror Book Review 4: The Strange Case of Dr Jekyll and Mr Hyde by Robert Louis Stevenson (1886)";
const serial=(h:string,b=english)=>linkedReading("化身博士",[writer],h,b,false);
describe("specific translations and complete bylines",()=>{
  it("accepts a numbered column with interpretation",()=>expect(serial(chapter)).toBe("alias"));
  it.each([chapter.replace("Horror","Film"),chapter.replace("Louis ",""),chapter.replace(" by "," translated by "),
    chapter+" trailer",chapter.replace("1886","edition"),chapter.replace("Hyde","Hyde II")])("rejects %s",h=>{
    expect(serial(h)).toBeUndefined();
  });
  it.each(["Plot summary","Study questions","Translated by Jane Doe","Goodreads"])("rejects %s",s=>{
    expect(serial(chapter,s+". "+english)).toBeUndefined();
  });
  it("does not promote a single poem or a namesake",()=>{
    const heading="莎翁《十四行诗》译法";
    const essay="莎士比亚第18首两种译本的对照。"+discussion;
    expect(linkedReading("莎士比亚十四行诗",[{...writer,text:"威廉·莎士比亚"}],heading,essay,false)).toBeUndefined();
    expect(linkedReading("莎士比亚十四行诗",[writer],heading,"莎翁《十四行诗》的诗章。"+essay,false)).toBeUndefined();
  });
  it("distinguishes the work from a stage review",()=>{
    const choose=(h:string,b:string)=>linkedReading("道林·格雷的画像",[{...writer,text:"奥斯卡·王尔德"}],h,b,false);
    const h="Review: The Picture of Dorian Gray – Oscar Wilde";
    expect(choose(h,"I remember a stage production. "+english)).toBe("alias");
    expect(choose(h,"A stage production directed by Jones. "+english)).toBeUndefined();
    expect(choose(h.replace("Oscar ",""),english)).toBeUndefined();
    expect(choose("王尔德《道连·葛雷的画像》:道连的天真去了哪里?","道连眼里的画像象征自欺。"+discussion)).toBe("alias");
  });
});

const headline="张林《冬岸》：北方城镇的叙事空间与虚构时间";
const first={id:"W1",title:headline,url:"https://example.org/a/123456.html",excerpt:"甲"};
const second={id:"W2",title:headline+"（2）",url:"https://example.org/a/123456_2.html",excerpt:"乙"};
describe("pagination is supported by both URL and headline",()=>{
  it("preserves model order including later pages without page one",()=>{
    const third={...second,id:"W3",title:headline+"(3)",url:"https://example.org/a/123456_3.html"};
    expect(distinctReviewIds(["W3","W2","W1"],[first,second,third])).toEqual(["W3"]);
    expect(distinctReviewIds(["W2","W3"],[second,third])).toEqual(["W2"]);
  });
  it.each(["other.org/a/123456_2.html","example.org/b/123456_2.html","example.org/a/123457_2.html",
    "example.org/a/123456_3.html","example.org/a/123456_2.html?q=1","example.org/a/123456_2.htm"])("separates %s",path=>{
    expect(distinctReviewIds(["W1","W2"],[first,{...second,url:"https://"+path}])).toHaveLength(2);
  });
  it.each([["《冬岸》","《冬岸》(2)"],[headline,headline],[headline,headline+"续篇(2)"],[headline,headline+"(12)"]])("keeps %s and %s", (a,b)=>{
    expect(distinctReviewIds(["W2","W1"],[{...first,title:a},{...second,title:b}])).toHaveLength(2);
  });
});

import { describe, it, expect } from "vitest";
import { assessBookReviewCandidate as assess, reviewSearchAuthor } from "./book-web-review-candidate.js";
import { alignedWorkTitle } from "./book-web-review-forms.js";

const work = { title:"简爱", author:"（英）夏洛蒂·勃朗特著；张三译", isbn:"" };
const source = { title:"《简·爱》书评", excerpt:"夏洛蒂·勃朗特笔下的简·爱有着独特的魅力。" };
describe("middle dots in translated titles", () => {
  it.each(["·","•","・"," · "])("permits a complete quoted variant with %s", dot => {
    const x = {...source,title:"《简"+dot+"爱》书评"};
    const copy = structuredClone(x);
    expect(assess(x, work).eligible).toBe(true);
    expect(assess({...source,title:"读《简爱》"}, {...work,title:"简"+dot.trim()+"爱"}).eligible).toBe(true);
    expect(x).toEqual(copy);
    expect(reviewSearchAuthor(work.author)).toBe("夏洛蒂·勃朗特");
  });
  it.each(["简·爱 书评","《简·爱续篇》书评","《简·爱》《山谷》书评","《简-爱》书评","《简.爱》书评","《简··爱》书评","《简·爱》电影解说"])("rejects %s", title=>{
    expect(assess({...source,title},work).eligible).toBe(false);
  });
  it("does not collapse two distinct dotted forms or edit prose",()=>{
    expect(alignedWorkTitle("《王子·小》《王·子小》 王子小", "王·子小")).toBe("《王子·小》《王·子小》 王子小");
    expect(assess(source,work,{title:true}).eligible).toBe(false);
    expect(assess(source,{...work,author:"夏洛蒂·勃朗特著"}).eligible).toBe(false);
    expect(assess(source,{...work,author:"（英）夏洛蒂·勃朗特著；王海著"}).eligible).toBe(false);
    expect(assess({...source,excerpt:"艾米莉·勃朗特笔下的故事。"},work).eligible).toBe(false);
    expect(assess({...source,excerpt:"译者：夏洛蒂·勃朗特。"},work).eligible).toBe(false);
  });
  it.each(["我品读了夏洛蒂·勃朗特的《简·爱》。","这是著名作家之一的夏洛蒂•勃朗特所著。"])("accepts a complete name %s", excerpt=>{
    expect(assess({...source,excerpt},work).eligible).toBe(true);
  });
});

const book = {title:"雪原",author:"王海著",isbn:""};
const title = "王海《雪原》里的沉默与回声";
const claim = "叙述者并非简单地描写自然景色，而是把风声写成了失语者内心的回响。";
describe("literary interpretation and attribution",()=>{
  it.each([claim, "作家从旁观者的视角，阐释了主人公在乡村与都市之间的双重困境。",
    "初读王海的《雪原》，能感受到细腻独特的语言功力与克制的节奏。",
    "作者极力铺陈人物的生平经历，削弱了全书的叙事张力和情节的可信度。"])("allows %s",excerpt=>{
    expect(assess({title,excerpt},book).eligible).toBe(true);
  });
  it.each([claim.slice(0,-1),"“"+claim+"”","教学目标。"+claim,"参考文献："+claim,
    "本文拟从人物的视角，阐释小说独有的艺术追求和内在结构。","《秋原》"+claim,
    "《秋原》是一部好小说。"+claim,"这里是一篇小说。人物的动作描写。阐释了社会背景与自然环境对人的影响。",
    "关于语言。这个故事非常动人，许多地方给我留下了深刻的印象。"])("excludes %s",excerpt=>{
    expect(assess({title,excerpt},book).eligible).toBe(false);
  });
  it.each(["张帆的《雪原》书评","读张帆所著《雪原》","小说家张帆《雪原》书评","《雪原》作者：张帆 书评",
    "《雪原》电影解析与书评","《雪原》剧评与书评","《雪原》电影解说 书评","《雪原》话剧版书评"])("rejects misleading cue %s",heading=>{
    expect(assess({title:heading,excerpt:"王海曾经向我们推荐这本书。"+claim},book).eligible).toBe(false);
  });
  it.each(["馆藏状态：可借","索书号：I23","评分及书评 4.6","给这本书评了 5.0","立即下单","图书定价：38元"])("excludes panels %s",panel=>{
    expect(assess({title:"《雪原》书评",excerpt:"王海。"+panel+"。"+claim},book).eligible).toBe(false);
  });
  it("keeps the credited writer even with a leading reading verb",()=>{
    expect(assess({title:"重读王海的《雪原》书评",excerpt:claim},book).eligible).toBe(true);
  });
});

describe("independent criticism with surrounding context",()=>{
  it("recognizes an author action without mistaking it for a conflicting name",()=>{
    expect(assess({title:"《雪原》书评",excerpt:"王海。作者通过《雪原》讲述奋斗故事。"},book).eligible).toBe(true);
  });
  it("tolerates a separate screen reference but rejects claims about the screen version",()=>{
    expect(assess({title,excerpt:claim+"之后又有电视剧问世。"},book).eligible).toBe(true);
    expect(assess({title,excerpt:"导演以镜头切换的视角，阐释了小说人物背后的人生经验和社会意义。"},book).eligible).toBe(false);
  });
  it("does not use claims contained within a long quotation",()=>{
    expect(assess({title,excerpt:"“片头。"+claim+"尾声。”"},book).eligible).toBe(false);
  });
  it("ignores a reprinted opinion introduced without quotation marks",()=>{
    expect(assess({title,excerpt:"有记者在该期副刊表示：这本书很受欢迎！"+claim},book).eligible).toBe(false);
  });
  it("does not infer new criticism from an anniversary retrospective",()=>{
    expect(assess({title:"王海《雪原》出版三十周年",excerpt:claim},book).eligible).toBe(false);
  });
  it("ignores automatic summaries",()=>{
    expect(assess({title,excerpt:"全文概述。"+claim},book).eligible).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";
import { distinctReviewIds, independentReviewPair } from "./book-web-review-duplicates.js";
import { createBookWebResearchService } from "./book-web-research.js";

const book = { title:"冬岸", author:"王林著", isbn:"" };
const evidence = (title:string, excerpt:string) => assess({title, excerpt},book);
const test = (heading:string, body:string) => evidence(heading,body).genre.nonReviewTextSeen;
describe("compound page types",()=>{
  it.each(["暂无库存","库存状态","售罄","无货","库存不足"])("checks separate specifications with %s",status=>{
    expect(test("《冬岸》书评",status+" 开本：32 装帧：平装 王林的《冬岸》")).toBe(true);
  });
  it.each(["开本:32","装帧：精装","关注年龄：7岁","推荐级别:中"])("keeps one specification %s",spec=>{
    expect(test("读《冬岸》",spec+" 暂无库存。")).toBe(false);
  });
  it("does not count repeated fields",()=>expect(test("读《冬岸》","开本:32，开本:32 暂无库存。")).toBe(false));
  it("preserves a bookstore essay",()=>expect(test("读《冬岸》","莎士比亚书店里这本书已经售罄了。")).toBe(false));
  it.each(["喜马拉雅","蜻蜓FM","懒人听书","荔枝播客"])("recognizes %s with producer",site=>{
    expect(test("王林《冬岸》 山河出品",site+"。王林的《冬岸》书评。")).toBe(true);
  });
  it.each([["读《冬岸》","喜马拉雅。"],["王林《冬岸》 山河出品","书评。"],["《冬岸》书评 读书周刊出品","喜马拉雅。"]])("keeps %s",(h,b)=>expect(test(h,b)).toBe(false));
  it.each(["百度百科","搜狗百科","互动百科"])("requires a directory on %s",site=>{
    expect(test("冬岸",site+" 作品影响。图书目录。")).toBe(true);
    expect(test("评《冬岸》",site+"的介绍没有说到关键。")).toBe(false);
  });
  it("excludes even matching analysis from both strict and recovery paths",async()=>{
    const body="暂无库存 开本:32 装帧:平装。王林的《冬岸》是部杰作。王林在《冬岸》中通过视角变化揭示了人物命运。".repeat(5);
    const catalog={...book,id:"10000001_000000000001",year:2011,publisher:"甲",pages:150};
    let calls=0;
    const service=createBookWebResearchService({isEnabled:()=>true,getCatalogDocument:async()=>catalog,
      search:async()=>({ok:true,queries:["冬岸"],searchCalls:1,results:[{url:"https://example.org/a",title:"读《冬岸》",excerpt:body,pageAge:null}]}),
      provider:async()=>{calls++;return {ok:true,model:"mock",content:'{"sourceIds":["W1"],"insufficientEvidence":false}'};}});
    const result=await service.research(catalog.id,{scope:"direct_book_review",question:"寻找书评"});
    expect(calls).toBe(0);
    expect(result.sources.map(s=>s.id)).toEqual(["W1"]);
    expect(result.citedSourceIds).toEqual([]);
  });
});

describe("author, analogy and identity",()=>{
  const src={title:"血腥与悲歌——读莫言《檀香刑》有感",excerpt:"鲁迅笔下的看客悲剧，在这部小说中被放大了。"};
  it.each(["鲁迅著","鲁迅著；张三译"])("does not promote %s from an analogy",author=>{
    expect(assess(src,{...book,title:"檀香刑",author}).eligible).toBe(false);
  });
  it("keeps the credited writer",()=>expect(assess(src,{...book,title:"檀香刑",author:"莫言著"}).eligible).toBe(true));
  it("preserves separate evidence with no conflicting byline",()=>{
    const own={title:"读《药》有感",excerpt:src.excerpt+"鲁迅的《药》是一部杰作。"};
    expect(assess(own,{...book,title:"药",author:"鲁迅著"}).eligible).toBe(true);
  });
});

describe("memoir with chapter references",()=>{
  const memoir={...book,title:"流动的盛宴",author:"（美）欧内斯特·海明威著"};
  const text="叙述的距离使人看清了时间的变化。读者眼中的城市也因此有了两副面孔。".repeat(6);
  const h="《流动的盛宴》：重读巴黎";
  const claim="《流动的盛宴》既是海明威对巴黎的回忆，亦是对城市的重建。";
  const en="人生是流动的盛宴 —— 读 A Moveable Feast";
  const both="海明威的 A Moveable Feast 是回忆录。书名的意境很美。中文译名《流动的盛宴》也贴切。";
  function accept(title:string,excerpt:string,author=memoir.author,cut=false) {
    return assess({title,excerpt:text+excerpt},{...memoir,author},{excerpt:cut}).eligible;
  }
  it("resumes at attribution after a chapter",()=>expect(accept(h,"他在《一个虚假的春季》中写过。"+claim)).toBe(true));
  it("permits a repeated title",()=>expect(accept("书评巴黎时的海明威,流动的盛宴","《流动的盛宴》是海明威记录自己生活的作品，不过《流动的盛宴》的写作另有原因。")).toBe(true));
  it("links bilingual title and evaluation",()=>expect(accept(en,both)).toBe(true));
  it.each(["海明威著","（英）欧内斯特·海明威著","海明威译","（美）约翰·海明威著","（美）厄内斯特·海明威著；李明著"])("rejects ambiguous credits %s",a=>expect(accept(en,both,a)).toBe(false));
  it.each(["译者","并非","书评人","不是","编者"])("rejects %s",word=>expect(accept(h,word+claim)).toBe(false));
  it.each(["线上共读会","读书会","书单","文章摘录"])("excludes mixed context %s",p=>expect(accept(p+h,claim)).toBe(false));
  it("requires the translation link",()=>expect(accept(en,both.replace("中文译名","另一部作品"))).toBe(false));
  it("does not borrow a claim about another work",()=>expect(accept(h,"《流动的盛宴》是海明威记录自己的书，不过《别的书》是对城市的重建。")).toBe(false));
  it("does not complete cut passages",()=>expect(accept(h,claim,memoir.author,true)).toBe(false));
});

describe("cross-script essays",()=>{
  const head="莫言《檀香刑》：對中國近代史的民間審視",other="《檀香刑》:对中国近代史的民间审视";
  const prose=Array.from({length:600},(_,i)=>String.fromCodePoint(0x6000+i)+(i%4===0?"審視歷史":"")).join("");
  const plain=prose.replaceAll("審視歷史","审视历史");
  const cards=(h=other,x=prose,y=plain)=>[{id:"W1",url:"https://a.test/a",title:head,excerpt:x},
    {id:"W2",url:"https://b.test/b",title:h,excerpt:y}];
  it.each([["W1","W2"],["W2","W1"]])("keeps first %s",(a,b)=>{
    const sources=cards(), copy=structuredClone(sources);
    expect(distinctReviewIds([a,b],sources)).toEqual([a]);
    expect(independentReviewPair(sources[0],sources[1])).toBe(false);
    expect(sources).toEqual(copy);
  });
  it.each(["张三"+other,other.replace("民间","个人"),other.replace("檀香刑","红高粱"),"《檀香刑》：书评"])("keeps differing credit or title %s",h=>{
    expect(distinctReviewIds(["W1","W2"],cards(h))).toHaveLength(2);
  });
  it("preserves a distinct ending",()=>expect(distinctReviewIds(["W1","W2"],cards(other,prose,plain.slice(0,-170)+"改".repeat(170)))).toHaveLength(2));
  it("does not collapse shared long quotations",()=>expect(distinctReviewIds(["W1","W2"],cards(other,"“"+prose+"”","“"+plain+"”"))).toHaveLength(2));
  it("requires enough distinct text",()=>expect(distinctReviewIds(["W1","W2"],cards(other,"審視".repeat(400),"审视".repeat(400)))).toHaveLength(2));
  it("recognizes a labeled column only with sustained overlap",()=>{
    const t="平行的矛盾与双重的抵达——评简·奥斯汀《理智与情感》";
    const pair=cards(t,plain,plain);
    pair[0].title="【共赏百本好书】周航"+t;
    expect(distinctReviewIds(["W1","W2"],pair)).toEqual(["W1"]);
    pair[0].title="周航"+t;
    expect(distinctReviewIds(["W1","W2"],pair)).toHaveLength(2);
  });
});

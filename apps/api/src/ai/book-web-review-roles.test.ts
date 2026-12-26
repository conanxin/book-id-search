import {describe,expect,it} from "vitest";
import {assessBookReviewCandidate as assess, singleReviewWriter} from "./book-web-review-candidate.js";
import {recoverReviewIds} from "./book-web-review-recovery.js";
import {createBookWebResearchService} from "./book-web-research.js";
import {publicationPanel} from "./book-web-review-foreign.js";

const book={id:"10000001_000000000001",title:"山乡",author:"刘震云著",publisher:"甲",year:2024,pages:88,isbn:""};
const text="叙事的结构并非简单的倒叙，主人公的回忆揭示了人物命运的变化，反复出现的钟声令人想到最初被遗忘的场景。".repeat(4);
const heading="小镇的方向——评刘震云《山乡》";
const panel="搜狗百科。词条摘要。基本介绍。书名：山乡。作者：刘震云。出版社：甲。页数：88。";

describe("distinguish a credited writer from a namesake or a comparison",()=>{
  it.each(["比作现在的鲁迅。","比为“当代的鲁迅”。","比成鲁迅先生。"])("keeps the subject in %s",phrase=>{
    const card={id:"W1",title:heading,excerpt:"书评。有人把刘震云"+phrase+text};
    const swapped={...book,author:"鲁迅著"};
    expect(assess(card,book).eligible).toBe(true);
    expect(assess(card,swapped).eligible).toBe(false);
    expect(singleReviewWriter(swapped,card)).toBeUndefined();
    expect(recoverReviewIds([card],swapped)).toEqual([]);
  });
  it("keeps a separate writer credit and a complete byline",()=>{
    const card={title:"读鲁迅《山乡》有感",excerpt:"大家把别人比作鲁迅。鲁迅的《山乡》借此揭示了人物的命运。"};
    expect(assess(card,{...book,author:"鲁迅著"}).eligible).toBe(true);
    const camus={...book,title:"西西弗神话",author:"（法）安东·加缪著"};
    const source={title:"书评——读加缪《西西弗神话》",excerpt:"加缪的《西西弗神话》"+text};
    expect(assess(source,camus).eligible).toBe(false);
    expect(singleReviewWriter(camus,source)).toBeUndefined();
    expect(assess(source,{...camus,author:"（法国）阿尔贝·加缪著"}).eligible).toBe(true);
    expect(assess({...source,excerpt:"安东·"+source.excerpt},camus).eligible).toBe(true);
  });
  it("blocks bibliographic panels even when a review is embedded",async()=>{
    expect(publicationPanel("谈谈百科","搜狗百科里的词条摘要有缺陷。")).toBe(false);
    const results=["",panel].map((s,i)=>({url:"https://article"+i+".example/a",pageAge:null,title:heading,excerpt:s+"书评。刘震云的《山乡》。"+text}));
    const calls:string[][]=[];
    const r=await createBookWebResearchService({isEnabled:()=>true,getCatalogDocument:async()=>book,
      search:async()=>({ok:true,queries:["山乡"],searchCalls:1,results}),
      provider:async m=>{calls.push(JSON.parse(m[1].content).candidateIds);return {ok:true,model:"fixture",content:'{"sourceIds":["W1"],"insufficientEvidence":false}'};}
    }).research(book.id,{question:"找书评",scope:"direct_book_review"});
    expect(calls).toEqual([["W1"]]);
    expect(r.reviewAlternativeIds).toBeUndefined();
    expect(r.reviewCopies).toBeUndefined();
  });
});

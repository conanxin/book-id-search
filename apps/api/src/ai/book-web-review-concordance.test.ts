import {describe, expect, it} from "vitest";
import {assessBookReviewCandidate as assess} from "./book-web-review-candidate.js";
import {distinctReviewIds} from "./book-web-review-duplicates.js";

const woolf={title:"奥兰多",author:"（英）弗吉尼亚·伍尔夫著；任一鸣译",isbn:""};
const essay="The novel challenges the conventions of biography by changing the relationship between the subject and the narrator. The time scale draws attention to the artificial conventions of history. ";
const heading="Book Review: Orlando by Virginia Woolf";
const argument="我认为人物的变化并非偶然。叙事视角的变化使读者重新思考她的选择，也揭示了时代对个人成长的限制。这一点在结尾体现得尤其明显。".repeat(3);
const jane={...woolf,title:"诺桑觉寺",author:"（英）简·奥斯丁著"};
const title="《诺桑觉寺》中的女性觉醒";
const excerpt="奥斯汀试图告诉读者，成长意味着独立思考。"+argument;
describe("work and writer bound to the same reading",()=>{
  it.each([
    [woolf.title,woolf.author,heading],
    ["诺桑觉寺","简·奥斯丁","Review: Northanger Abbey by Jane Austen"],
    ["金银岛","（英）罗伯特·路易斯·斯蒂文森著","Analysis of Robert Louis Stevenson’s Treasure Island"],
    ["罗密欧与朱丽叶","威廉·莎士比亚","BOOK REVIEW : Romeo and Juliet By William Shakespeare"],
    ["小红马","（美）约翰·斯坦贝克著","Book review of The Red Pony by John Steinbeck"],
    ["远大前程","查尔斯·狄更斯","Review of Great Expectations by Charles Dickens"],
  ])("links %s only with full credit",(work,author,h)=>{
    const result=assess({title:h,excerpt:essay},{title:work,author,isbn:""});
    expect(result.eligible).toBe(true);
    expect(result.work.titleForm).toBe("alias");
    expect(result.edition.isbnText).toBe("unavailable");
  });
  it.each(["简·奥斯汀著","（美）弗吉尼亚·伍尔夫著","弗吉尼亚·伍尔夫译","弗吉尼亚·伍尔夫著；张三著","伍尔夫","约翰·伍尔夫","弗吉尼亚·伍尔夫编"])("rejects %s",author=>{
    expect(assess({title:heading,excerpt:essay},{...woolf,author}).eligible).toBe(false);
  });
  it.each(["Book Review: Orlando by Virginia Woolfson","Orlando by Virginia Woolf: a film review","Book Review: Orlando by Leonard Woolf","Review: Orlando translated by Virginia Woolf","Book Review: Orlando","Orlando, Florida","Book Review: Orlando by Virginia Woolf Jr.","Review: The Other Orlando by Virginia Woolf"])("rejects %s",h=>{
    expect(assess({title:h,excerpt:essay},woolf).eligible).toBe(false);
  });
  it("does not use a cut byline",()=>expect(assess({title:heading,excerpt:essay},woolf,{title:true}).eligible).toBe(false));
  it.each(["Rating: 4 out of 5. ",""])("allows an individual critic's score %s",prefix=>{
    expect(assess({title:heading,excerpt:prefix+" "+essay},woolf).eligible).toBe(true);
  });
  it.each(["712 ratings","Add to cart","The book is not written by Virginia Woolf.","Reviewed by Virginia Woolf."])("rejects %s",prefix=>{
    expect(assess({title:heading,excerpt:prefix+" "+essay},woolf).eligible).toBe(false);
  });
  it("binds the variant next to a literary argument",()=>expect(assess({title,excerpt},jane).eligible).toBe(true));
  it.each(["译者奥斯汀试图告诉读者。","书评人奥斯汀试图告诉读者。","威廉·奥斯汀试图告诉读者。","这本书的作者是张三。奥斯汀试图告诉读者。","《另一部书》中，奥斯汀试图告诉读者。","奥斯汀。","用户推荐指数。奥斯汀试图告诉读者。","奥斯汀的姓名经常被提及。","本书并非奥斯汀所著。"])("rejects %s",prefix=>{
    expect(assess({title,excerpt:prefix+argument},jane).eligible).toBe(false);
  });
  it.each(["斯蒂文森","斯蒂文生","史蒂文森","罗伯特.路易斯.史蒂文森"])("accepts a named author %s",name=>{
    expect(assess({title:"读《金银岛》有感",excerpt:"这本书的作者是英国作家"+name+"。"+argument},
      {...woolf,title:"金银岛",author:"（英）罗伯特·路易斯·斯蒂文森著"}).eligible).toBe(true);
  });
  it("keeps traditional spelling local",()=>{
    const src={title:"《羅密歐與朱麗葉》的悲劇",excerpt:"《羅密歐與朱麗葉》是莎士比亞的悲劇。"+argument};
    expect(assess(src,{...woolf,title:"罗密欧与朱丽叶",author:"（英）威廉·莎士比亚著"}).eligible).toBe(true);
    expect(src.title).toContain("羅密歐");
  });
});
describe("primary candidate hygiene",()=>{
  const book={title:"皮囊",author:"蔡崇达著",isbn:""};
  const mixed=(h:string,e:string)=>assess({title:h,excerpt:"蔡崇达的《皮囊》。"+e+argument},book).genre.nonReviewTextSeen;
  it("rejects two numbered contributions",()=>expect(mixed("《皮囊》","书评1：文字。书评2：其他。")).toBe(true));
  it("keeps one installment",()=>expect(mixed("读《皮囊》","书评2：文字。书评2：文字。")).toBe(false));
  it("filters a launch report",()=>expect(mixed("蔡崇达推散文集《皮囊》 新书获赞","记者/李明")).toBe(true));
  it("retains an independent newspaper column",()=>expect(mixed("《皮囊》，依然是一本新书","记者/李明")).toBe(false));
  const overlap=Array.from({length:94},(_,i)=>String.fromCodePoint(0x4e00+i)).join("");
  const h="不能忽视的叙事转折——读雨果《九三年》";
  const compare=(a:string,b:string,other=h)=>distinctReviewIds(["W2","W1"],[
    {id:"W1",title:h,url:"https://a.example/1",excerpt:"第一篇".repeat(180)+a},
    {id:"W2",title:other,url:"https://b.example/2",excerpt:"网站。"+b+"第二篇".repeat(180)}]);
  it("keeps model order on staggered excerpts",()=>expect(compare(overlap,overlap)).toEqual(["W2"]));
  it("never merges on title alone",()=>expect(compare(overlap,"不同")).toEqual(["W2","W1"]));
  it("protects shared quotations",()=>expect(compare("“"+overlap+"”","“"+overlap+"”")).toEqual(["W2","W1"]));
  it("protects different headlines",()=>expect(compare(overlap,overlap,"另一篇《九三年》")).toEqual(["W2","W1"]));
});

// A fallback-only reading previously disappeared when the new byline arrived.
it("preserves existing recovery when an English byline appears", async()=>{
  const {createBookWebResearchService}=await import("./book-web-research.js");
  const book={...woolf,id:"10000001_000000000001",publisher:"甲",year:2022,pages:220};
  const text="在《奥兰多》中，伍尔夫着力塑造了一个拒绝向女儿讲述战争记忆的船长，这个形象最令人动容的地方是他的沉默。小说的叙述有意把战争的全貌留在画面之外，凸显了记忆无法与亲人分享的困境。作品每次出现水面，叙述者的位置都会改变，暗示父亲并没有真正放下往事。最后一章让我们以女儿的目光重读父亲的航海笔记，日常的对话因此多出一层反讽。置身于现实与回忆之间的人物在此才终于学会辨认自己的处境。";
  const first={title:"《奥兰多》中的回忆与时间",excerpt:text};
  expect(assess(first,book).eligible).toBe(false);
  const calls:string[][]=[];
  const svc=createBookWebResearchService({isEnabled:()=>true,getCatalogDocument:async()=>book,
    search:async()=>({ok:true,searchCalls:1,queries:["奥兰多"],results:[first,{title:heading,excerpt:essay}].map((row,i)=>({...row,url:"https://example.org/"+i,pageAge:null}))}),
    provider:async m=>{calls.push(JSON.parse(m[1].content).candidateIds);
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:["W2","W1"],insufficientEvidence:false})};}});
  const result=await svc.research(book.id,{question:"查找书评",scope:"direct_book_review"});
  expect(calls).toEqual([["W1","W2"]]);
  expect(result.citedSourceIds).toEqual(["W2","W1"]);
  expect(result.sources[1].title).toEqual(heading);
});

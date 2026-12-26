import {describe, expect, it} from "vitest";
import {assessBookReviewCandidate as assess} from "./book-web-review-candidate.js";
import {createBookWebResearchService} from "./book-web-research.js";

const novel = {title:"董贝父子",author:"（英）查尔斯·狄更斯著；蒋晓雯译",isbn:""};
const paragraph = "Whenever I return to this novel, I wonder how I missed the irony of the opening scene. The narrator's changing perspective makes the neglected daughter visible, even in the scenes about her father.";
const review = "Book Review: Dombey and Son, by Charles Dickens";
const column = "Adrian’s Bookshelves: Dombey and Son by Charles Dickens";
const foreign = (title:string, excerpt=paragraph) => assess({title,excerpt},novel).eligible;

describe("complete English credits",()=>{
  it.each([review, column, "Reading Notes: Dombey and Son, by Charles Dickens",
    "Analysis of Dombey and Son, by Charles Dickens","The Reader's Bookshelf: Dombey and Son by Charles Dickens"])("reads %s",title=>{
    expect(foreign(title)).toBe(true);
  });
  it("handles another closed work and writer pair",()=>{
    expect(assess({title:"Review: The Red Pony, by John Steinbeck",excerpt:paragraph},
      {title:"小红马",author:"（美）约翰·斯坦贝克著",isbn:""}).eligible).toBe(true);
  });
  it.each(["Dombey and Son, by Charles Dickens","Book Review: Dombey and Son, by Dickens",
    "Review: Dombey and Son, by Charles Dickens Jr.","My Favourites: Dombey and Son by Charles Dickens",
    "Book Review: Dombey and Son, translated by Charles Dickens","Review: Dombey and Son, by John Dickens",
    "Reading Notes: Dombey and Son by Charles Dickens and others","Film Review: Dombey and Son, by Charles Dickens",
    "Bookshelf: Dombey and Son, by Charles Dickens (illustrator)","Book Review: Great Expectations, by Charles Dickens",
    "Review: Dombey and Son, by Charles Dickens: the film"])("rejects %s",title=>{
    expect(foreign(title)).toBe(false);
  });
  it.each(["Goodreads","34 ratings","Publisher's description","Reviewed by Charles Dickens","Book club pick",
    "Reading guide","Study questions","Plot summary","The book was not written by Charles Dickens."])("keeps %s out of the column path",prefix=>{
    expect(foreign(column,prefix+". "+paragraph)).toBe(false);
  });
  it("requires interpretation in a column",()=>{
    expect(foreign(column,"I read this on a train. ".repeat(11))).toBe(false);
    expect(foreign(column,"The narrator describes a station. ".repeat(8))).toBe(false);
  });
  it("does not accept a truncated credit",()=>{
    expect(assess({title:review,excerpt:paragraph},novel,{title:true}).eligible).toBe(false);
  });
});

const book = {title:"冬岸",author:"王林著",isbn:""};
const story = "王林写北方一个小镇上的日常。河岸边有一排白杨。每天清晨，母亲带着小女孩去河边等船。几个月过去，她们没有等到父亲的来信。".repeat(4);
const title = "论《冬岸》的时间";
const claim = "与传统的战争文学对战事的再现不同，《冬岸》只是借用了战争背景。";
const test = (t:string,e:string) => assess({title:t,excerpt:e},book);
describe("literary argument in the article",()=>{
  it.each([[title, claim],["《冬岸》的修辞叙事","由此，《冬岸》完成了新的构想，在这样的叙事进程下勾勒出另一种时间。"],
    ["《冬岸》里的春与秋","对《冬岸》作互文性的观照，人物的沉默才有了新的含义。"],
    ["王林《冬岸》赏析","中篇小说《冬岸》讲了一场离别。作者采取开放式的叙事，也就意味着悲剧还会在下一辈重演。"]
  ])("recognises %s",(h,e)=>{
    expect(test(h,story+e).eligible).toBe(true);
  });
  it.each(["参考文献","参考书目","推荐语","编辑推荐","读者思考题","教学目标","考点","百科","课件","图书目录","原文摘录"])("does not promote %s",prefix=>{
    expect(test(title,story+prefix+"。"+claim).eligible).toBe(false);
  });
  it.each(["征文","试题","片段","论文题目","摘要","目录","书单"])("does not promote a %s heading",type=>{
    expect(test(type+" "+title,story+claim).eligible).toBe(false);
  });
  it.each(["《另一部书》中的叙事勾勒出人们在离别之时的生活。",
    "文中提到《冬岸》。另一章对不同作家的叙事结构作了互文性的观照。",
    "他写道：“"+claim+"”","小说写到《冬岸》的叙事视角、结构与意象三个方面。",
    "与传统的战争文学对战事的再现不同，《冬岸》只是借用了战争背景"
  ])("requires a direct, complete argument (%s)",e=>{
    expect(test(title,story+e).eligible).toBe(false);
  });
  it("keeps the writer and title requirements",()=>{
    expect(test(title,story.replaceAll("王林","张敏")+claim).eligible).toBe(false);
    expect(test("论《夏日》的时间",story+claim).eligible).toBe(false);
  });
  it("rejects clipped sources",()=>{
    for(const cut of [{title:true},{excerpt:true}]) expect(assess({title,excerpt:story+claim},book,cut).eligible).toBe(false);
  });
  it("requires a full title in the lead and an interpretation before any competing work",()=>{
    const h="冬岸：青年王林的代表之作";
    const lead="《冬岸》讲了一个怎样的故事？";
    const argument="小说打乱了以往的线性叙事结构，开头就是结尾。";
    const judgment="初读此书，我惊讶于作家对人物的细致观察。";
    expect(test(h,lead+argument+judgment+story).eligible).toBe(true);
    for(const txt of [lead+argument,lead+judgment,argument+judgment,lead+"再说《春水》。"+argument+judgment])
      expect(test(h,txt+story).eligible).toBe(false);
  });
  it("needs a second explanation beyond a symbolic label",()=>{
    const h="《冬岸》：村庄的另一面";
    const value="《冬岸》仍是王林最具象征性的作品。";
    expect(test(h,value+story).eligible).toBe(false);
    expect(test(h,value+"情节并不曲折。然而，它的魅力在于，我们同小女孩一道体验到不确定的等待。"+story).eligible).toBe(true);
  });
});

describe("bare encyclopedia masthead",()=>{
  it.each(["百度百科","求真百科","搜狗百科","互动百科"])("detects %s without excluding a quoted source",site=>{
    const page="冬岸 "+site+"。王林的《冬岸》是一部杰作。";
    for(const block of ["目录 题记 序言 第一章","推荐指数：⭐⭐⭐⭐"]) {
      expect(test("冬岸",page+block).genre.nonReviewTextSeen).toBe(true);
      expect(test("读《冬岸》",page+block).genre.nonReviewTextSeen).toBe(false);
    }
    expect(test("冬岸",story+site+"。目录 题记").genre.nonReviewTextSeen).toBe(false);
  });
});

it("keeps the article numbers while excluding a ratings page from the actual selector",async()=>{
  const calls:string[][]=[];
  const data=[{title:"冬岸",excerpt:"冬岸 百度百科。王林的《冬岸》。推荐指数：⭐⭐⭐⭐。"},
    {title,excerpt:story+claim}];
  const service=createBookWebResearchService({
    isEnabled:()=>true, getCatalogDocument:async()=>({...book,id:"10000001_000000000001",year:2001,publisher:"甲",pages:220}),
    search:async()=>({ok:true,searchCalls:1,queries:["冬岸"],results:data.map((s,i)=>({...s,url:"https://example.org/"+i,pageAge:null}))}),
    provider:async m=>{calls.push(JSON.parse(m[1].content).candidateIds);
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:["W2"],insufficientEvidence:false})};}
  });
  const result=await service.research("10000001_000000000001",{scope:"direct_book_review",question:"查找书评"});
  expect(calls).toEqual([["W2"]]);
  expect(result.sources.map(s=>s.id)).toEqual(["W1","W2"]);
  expect(result.citedSourceIds).toEqual(["W2"]);
});

import { describe, expect, it, vi } from "vitest";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";
import { createBookWebResearchService } from "./book-web-research.js";

const book = { id:"10000001_000000000001", title:"河谷", author:"王海著", isbn:"9787208171336",
  publisher:"样书出版社", year:2020, pages:300 };
const title = "《河谷》读后感";
const start = "读过王海的作品，我才意识到这里的时间有两种尺度。河流越来越慢，人群却越来越快。这样的叙述让人物之间的错过显得格外自然。";
const first = start + "写到渡口时，作者又转向了另一段回忆。直到结尾，我们仍不知道他有没有回来。";
const collection = {title, excerpt:first+" 第25篇：《河谷》读后感 我最喜欢的是王海笔下的小河。"};

describe("review compilations and rating panels", () => {
  it.each([
    collection.excerpt, first+" 第十二篇：《河谷》的读书心得 新的开始。",
    first+" 第 ３ 篇:《河谷》讀後感 我也喜欢王海。", "第1篇：《河谷》读后感 王海。 第2篇：《河谷》读后感 读完之后。",
    "王海 评分 4.8 128个评分 默认 最新 最热 甲评论 乙评论",
    "王海 书籍评分：9.2 67条短评 按热度排序",
  ])("rejects a visible collection boundary or score list %#",excerpt=>{
    expect(assess({title,excerpt},book)).toMatchObject({genre:{nonReviewTextSeen:true},eligible:false});
  });
  it.each([
    ["第25篇：《河谷》读后感","第25篇：《河谷》读后感 "+first],
    [title,first+" 第五篇：《别的书》读后感 是另一份稿子的标题。"],
    [title,first+" 小说第25篇：《河谷》中的主人公有了新的经历。"],
    [title,first+" 我曾写过第25篇：《河谷》读后感，今天想重新评价。"],
    [title,first+" 第五篇：《河谷》的尾声，我反复读过。"],
    [title,first+" 即使评分 4.8，128个评分也很难概括这本书。"],
    [title,first+" 他给自己的书评打了一个很低的评分。"],
  ])("keeps a single essay or a discussion of scores %#",(title,excerpt)=>{
    expect(assess({title,excerpt},book).eligible).toBe(true);
  });
  it("skips the selector for the sole compilation but keeps the original reader card", async()=>{
    const provider = vi.fn();
    const source = {...collection,url:"https://reader.test/post",pageAge:null};
    const service = createBookWebResearchService({
      getCatalogDocument:async()=>book,isEnabled:()=>true,provider,
      search:async()=>({ok:true,results:[source],queries:["河谷 王海"],searchCalls:1}),
      issueSourceReadToken:()=>"fixture",
    });
    const result=await service.research(book.id,{scope:"direct_book_review",question:"本书书评"});
    expect(provider).not.toHaveBeenCalled();
    expect(result).toMatchObject({source:"insufficient_sources", citedSourceIds:[],
      sources:[{...source,id:"W1",readToken:"fixture"}]});
  });
});

describe("author attribution across named works", () => {
  const review = (excerpt:string,author="王海著",heading=title) =>
    assess({title:heading,excerpt},{...book,author});
  it.each([
    "像王海的《故乡》一样。而陈山的《河谷》更侧重人物。",
    "陈山的《河谷》与王海的《故乡》采用了两种不同的叙述方式。",
    "王海的《故乡》与陈山的《河谷》各有其时代特色。",
    "王海所著《故乡》与陈山的长篇小说《河谷》形成对照。",
    "对比王海的小说《故乡》、王海的《小城》。陈山的《河谷》却有新意。ISBN 9787208171336。",
  ])("does not borrow the only credit from a different book %#",excerpt=>{
    expect(review(excerpt)).toMatchObject({work:{authorTextSeen:true},eligible:false});
    expect(review(excerpt,"陈山著").eligible).toBe(true);
  });
  it.each([
    "王海的《故乡》和王海的《河谷》相映成趣。",
    "王海的《故乡》。我心中的《河谷》却有另一种样子。",
    "王海的《故乡》。难忘的《河谷》始终在我心里。",
    "王海写出了动人的地方史。王海的《故乡》和陈山的《山林》同样精彩。",
    "王海的《故乡》。读者推荐的《河谷》也是如此。",
    "王海的《故乡》。陈山的《河谷》只是这个译本的简称，作者王海在书中另有说明。",
  ])("preserves direct attribution or an ambiguous comparison %#",excerpt=>{
    expect(review(excerpt).eligible).toBe(true);
  });
});

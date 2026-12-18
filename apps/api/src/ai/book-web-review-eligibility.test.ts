import { describe, expect, it, vi } from "vitest";
import { assessBookReviewCandidate as assess, reviewSearchAuthor } from "./book-web-review-candidate.js";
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

describe("country names in catalog responsibilities", () => {
  it.each([
    ["苏联","高尔基"], ["蘇聯","高尔基"], ["俄国","托尔斯泰"], ["俄羅斯","托尔斯泰"],
    ["法国","莫泊桑"], ["德國","歌德"], ["日本","川端康成"], ["奧地利","茨威格"],
    ["意大利","卡尔维诺"], ["西班牙","塞万提斯"], ["荷兰","王海"],
    ["瑞士","杜伦马特"], ["加拿大","门罗"], ["澳大利亚","怀特"], ["苏联","尼·奥斯特洛夫斯基"],
  ])("only normalizes %s for comparison with %s", (tag,name)=>{
    const author = "（"+tag+"）"+name+"著；吴平译";
    expect(reviewSearchAuthor(author)).toBe("("+tag+")"+name);
    expect(assess({title,excerpt:name+"的《河谷》令人深思。"},{...book,author})).toMatchObject({
      work:{authorTextSeen:true},eligible:true,
    });
  });
  it("keeps explicit original-author attribution separate from an adapter",()=>{
    const catalog={...book,author:"〔俄罗斯〕托尔斯泰原著；陈云改写"};
    expect(assess({title,excerpt:"托尔斯泰的《河谷》令人深思。"},catalog).eligible).toBe(true);
    expect(assess({title,excerpt:"陈云的《河谷》令人深思。"},catalog).eligible).toBe(false);
  });
  it.each([
    ["（某国）王海著","王海的《河谷》"],["（法国）王海编著","王海的《河谷》"],
    ["（苏联）王海译","王海的《河谷》"],["（日本）王海著","译者：王海的文章。"],
    ["（苏联）王海著","张王海的《河谷》"],["（苏联）王海著","王海东的《河谷》"],
    ["（法国）王海著；陈山译","陈山的《河谷》"],["（日本）陈山著","《河谷》书评人：陈山"],
  ])("does not invent a writer for %s / %s",(author,excerpt)=>{
    expect(assess({title,excerpt},{...book,author}).eligible).toBe(false);
  });
  it("does not use a country-tagged name cut off at the excerpt boundary",()=>{
    expect(assess({title,excerpt:"作者王海"},{...book,author:"（日本）王海著"},{excerpt:true}).eligible).toBe(false);
  });
});

describe("quoted speaker and credited writer",()=>{
  const origin="《河谷》是陈山先生在北方写成的小说。";
  const comment="王海感叹，“他写出了真正的北方。”";
  it.each([
    origin+comment,origin+"王海曾评价道：「写得好。」",origin+comment+comment,
    "《河谷》是陈山的长篇小说，王海说：“结尾有力。” ISBN 9787208171336。",
    "《河谷》由陈山创作。王海评论道：\"读到结尾才明白。\"",
    "《河谷》是陈山的作品。王海認為：「作品有力量。」",
  ])("rejects a speaker-only credit even with an ISBN %#",excerpt=>{
    expect(assess({title,excerpt},book)).toMatchObject({work:{authorTextSeen:true},eligible:false});
    expect(assess({title,excerpt},{...book,author:"陈山著"}).eligible).toBe(true);
  });
  it.each([
    comment, "作者王海说：“写作是一场旅行。”", origin+"王海在书中写道：“风来了。”",
    "《河谷》是王海的作品。"+comment, origin+comment+"王海的《河谷》另有深意。",
    origin+"王海认为这一段值得反复阅读。", "陈山谈到自己的故乡。"+comment,
    "《河谷》由作者创作。"+comment, "《河谷》是一部优秀的作品。"+comment,
    "《河谷》是陈山的故乡，也是童年的回忆。"+comment,
  ])("preserves author evidence and ambiguous speech %#",excerpt=>{
    expect(assess({title,excerpt},book).eligible).toBe(true);
  });
  it("keeps a direct heading credit even if the excerpt quotes that writer",()=>{
    expect(assess({title:"读王海的《河谷》",excerpt:origin+comment},book).eligible).toBe(true);
  });
  const input={scope:"direct_book_review" as const,question:"本书书评"};
  it("keeps an excluded speaker's card without requesting a selection",async()=>{
    const provider=vi.fn();
    const source={title,excerpt:origin+comment,url:"https://reader.test/echo",pageAge:null};
    const service=createBookWebResearchService({
      getCatalogDocument:async()=>book,isEnabled:()=>true,provider,
      search:async()=>({ok:true,results:[source],queries:["河谷 王海"],searchCalls:1}),
      issueSourceReadToken:()=>"fixture",
    });
    expect(await service.research(book.id,input)).toMatchObject({source:"insufficient_sources",
      citedSourceIds:[],sources:[{...source,id:"W1",readToken:"fixture"}]});
    expect(provider).not.toHaveBeenCalled();
  });
  it("propagates a search failure once instead of reporting no eligible reviews",async()=>{
    const provider=vi.fn(),search=vi.fn(async()=>({ok:false as const,status:400,error:"SEARCH_FAILED"}));
    const service=createBookWebResearchService({getCatalogDocument:async()=>book,isEnabled:()=>true,provider,search});
    await expect(service.research(book.id,input)).rejects.toMatchObject({code:"BOOK_RESEARCH_SEARCH_REJECTED",status:502});
    expect(search).toHaveBeenCalledTimes(1);
    expect(provider).not.toHaveBeenCalled();
  });
});

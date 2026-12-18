import { expect, it, vi } from "vitest";
import { discoveryHint, otherSelection } from "./book-web-review-discovery.js";
import { createBookWebResearchService } from "./book-web-research.js";
import { distinctReviewIds, reviewAlternatives, reviewCopies } from "./book-web-review-duplicates.js";

const id = "10000001_000000000001";
const book = { id, title:"寻欢作乐", author:"（英）威廉·萨默塞特·毛姆著；叶尊译", year:2013, pages:251, publisher:"译林", isbn:"9787544728645" };
const direct = { scope:"direct_book_review" as const, question:"查找本书书评" };

it("anchors only the intended author and work, without changing the record or general search", async () => {
  const search = vi.fn().mockResolvedValue({ ok:true, queries:["甲"], searchCalls:1, results:[] });
  const api = createBookWebResearchService({ getCatalogDocument:async()=>book, isEnabled:()=>true, search });
  await api.research(id,direct);
  await api.research(id,{question:direct.question});
  expect(search.mock.calls[0][0][0].content).toContain("Cakes and Ale");
  expect(JSON.parse(search.mock.calls[0][0][1].content).book).toEqual({title:book.title, author:"威廉·萨默塞特·毛姆"});
  expect(search.mock.calls[1][0][0].content).not.toContain("Cakes and Ale");
  expect(discoveryHint("寻欢作乐","毛姆")).toBe("");
  expect(discoveryHint("刀锋","威廉·萨默塞特·毛姆")).toBe("");
  expect(discoveryHint("王尔德童话全集","奥斯卡·王尔德")).toContain("书评");
  expect(discoveryHint("王尔德童话全集","奥斯卡·王尔德译")).toBe("");
});
it("distinguishes provider rejection from no results and does not retry",async()=>{
  const search=vi.fn().mockResolvedValue({ok:false,status:400,error:"sensitive upstream details"});
  const provider=vi.fn();
  const service=createBookWebResearchService({isEnabled:()=>true, getCatalogDocument:async()=>book,search,provider});
  await expect(service.research(id,direct)).rejects.toMatchObject({code:"BOOK_RESEARCH_SEARCH_REJECTED",status:502});
  expect(search).toHaveBeenCalledOnce();
  expect(provider).not.toHaveBeenCalled();
  await expect(service.research(id,{question:direct.question})).rejects.toMatchObject({code:"BOOK_RESEARCH_SEARCH_FAILED"});
});
it("keeps different selections for comparison only, including traditional spellings",async()=>{
  const title="马克·吐温短篇小说选";
  const headings=["夸张与惊喜：《马克·吐温短篇小说精选》书评","《馬克吐溫中短篇小說選》讀後感","马克.吐温的短篇小说选集"];
  const results=headings.map((h,i)=>({title:h,url:"https://example.test/"+i,excerpt:h+" 马克·吐温的讽刺艺术。",pageAge:null}));
  const provider=vi.fn();
  const service=createBookWebResearchService({isEnabled:()=>true, getCatalogDocument:async()=>({...book,title,author:"（美）马克·吐温著"}),
    search:async()=>({ok:true,queries:["书评"],searchCalls:1,results}),provider});
  const r=await service.research(id,direct);
  expect(r.otherSelectionIds).toEqual(["W1","W2","W3"]);
  expect(r.sources.map(s=>s.title)).toEqual(headings);
  expect(r.citedSourceIds).toEqual([]);
  expect(provider).not.toHaveBeenCalled();
  expect(otherSelection(title,"马克·吐温","读《马克·吐温短篇小说选》")).toBe(false);
  expect(otherSelection(title,"马克·吐温","《马克·吐温短篇小说选》与《马克·吐温短篇小说精选》对读")).toBe(false);
  expect(otherSelection(title,"他人",headings[0])).toBe(false);
});
const short="人性战胜兽性的艰难历程";
const long=short+"——评莫言的《红蝗》";
const prose=(off:number)=>"莫言笔下《红蝗》的冲突，体现莫言的独特叙事。"+Array.from({length:460},(_,i)=>String.fromCodePoint(0x5100+off+i)).join("");
const primary={id:"W1", title:long, excerpt:long+" 书库。"+prose(0),url:"http://first.example:8082/a"};
const copy={id:"W2",title:short,excerpt:short+" 阅读网。"+long+" "+prose(600),url:"https://other.example/b"};
it("restores a distinctive subtitle inside the second headline without counting two reviews",()=>{
  const all=[primary,copy];
  expect(reviewCopies(["W1"],all)).toEqual([{sourceId:"W1",copyId:"W2"}]);
  expect(reviewCopies(["W2"],all)).toEqual([{sourceId:"W2",copyId:"W1"}]);
  expect(distinctReviewIds(["W1","W2"],all)).toEqual(["W1"]);
  expect(reviewAlternatives(all,["W1"],all)).toEqual([]);
});
it.each([short+prose(0),short+" 目录。"+long+"作品列表"+prose(0),short+long.replace("红蝗","红树林")+prose(0),
  short+long+prose(0).replaceAll("莫言","鲁迅"),short+long+prose(0).replace("《红蝗》","《红树林》"),
  short+" 推荐文章中另有一篇"+long+prose(0),short+long+"短文"])("rejects weak or conflicting subtitle evidence %#",excerpt=>{
  expect(reviewCopies(["W1"],[primary,{...copy,excerpt}])).toEqual([]);
});

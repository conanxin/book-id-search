import {describe,it,expect} from "vitest";
import {createBookWebResearchService} from "./book-web-research.js";

const book={id:"10000001_000000000001",title:"冬岸",author:"（英）卡尔·诺里森著；李江译",publisher:"甲",year:2022,pages:220,isbn:""};
const first={url:"https://ice.example/a",title:"读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部杰作。",pageAge:null};
const second={url:"https://snow.example/b",title:"我读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部值得重读的作品，最动人的是故乡的风雪。",pageAge:null};
const reading={url:"https://wave.example/c",title:"《冬岸》中的回忆与时间",pageAge:null,
  excerpt:"在《冬岸》中，诺里森塑造了一个拒绝向女儿讲述战争记忆的船长，这个形象最令人动容的地方是他的沉默。小说的叙述有意把战争的全貌留在画面之外，凸显了记忆无法与亲人分享的困境。作品每次出现水面，叙述者的位置都会改变，暗示父亲并没有真正放下往事。最后一章让我们以女儿的目光重读父亲的航海笔记，日常的对话因此多出一层反讽。置身于现实与回忆之间的人物在此才终于学会辨认自己的处境。"};

async function run(cards=[first,second,reading],ids=["W1","W2"],general=false) {
  const calls:string[][]=[];
  const response=await createBookWebResearchService({
    isEnabled:()=>true,getCatalogDocument:async()=>book,search:async()=>({ok:true,queries:["冬岸"],searchCalls:1,results:cards}),
    provider:async m=>{
      const pick=calls.length?[]:ids;
      calls.push(JSON.parse(m[1].content).candidateIds??[]);
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:pick,insufficientEvidence:pick.length===0})};
    }
  }).research(book.id,{question:"有哪些评论？",...(!general&&{scope:"direct_book_review"})});
  expect(response.sources.map(s=>s.url)).toEqual(cards.map(s=>s.url));
  return {calls,response};
}
describe("recovery articles for manual reading only",()=>{
  it("preserves both citations and the original prompt",async()=>{
    const {response,calls}=await run();
    expect(calls).toEqual([["W1","W2"]]);
    expect(response.reviewAlternativeIds).toEqual(["W3"]);
    expect(response.citedSourceIds).toEqual(["W1","W2"]);
    expect(response.draft.content).not.toContain("W3");
  });
  it("orders options with the original search, ignoring IDs outside the selector",async()=>{
    const {response,calls}=await run([reading,first,second],["W2","W1"]);
    expect(calls).toEqual([["W2","W3"]]);
    expect(response.reviewAlternativeIds).toEqual(["W1","W3"]);
    expect(response.citedSourceIds).toEqual(["W2"]);
  });
  it("keeps a declined single supplement out of options",async()=>{
    const {response,calls}=await run([first,reading],["W1"]);
    expect(calls).toEqual([["W1"],["W2"]]);
    expect(response.reviewAlternativeIds).toBeUndefined();
  });
  it("does not alter general research",async()=>expect((await run(undefined,["W1"],true)).response.reviewAlternativeIds).toBeUndefined());
  it("does not list anything if the selector abstained",async()=>expect((await run(undefined,[])).response.reviewAlternativeIds).toBeUndefined());
  it.each(["书评汇编","电子书","电影版","内容简介","译者","访谈","原著改编","读后感汇总","库存信息","百度百科"])("rejects %s",async prefix=>{
    expect((await run([first,second,{...reading,excerpt:prefix+reading.excerpt}])).response.reviewAlternativeIds).toBeUndefined();
  });
  it("compares options against all recommendations",async()=>{
    expect((await run([first,second,{...reading,url:"https://www.snow.example/d"}])).response.reviewAlternativeIds).toBeUndefined();
  });
  it("does not elevate a truncated article",async()=>{
    expect((await run([first,second,{...reading,excerpt:reading.excerpt.repeat(30)}])).response.reviewAlternativeIds).toBeUndefined();
  });
});

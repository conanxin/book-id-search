import { describe, expect, it } from "vitest";
import { createBookWebResearchService } from "./book-web-research.js";
import { reviewAlternatives } from "./book-web-review-duplicates.js";

const book = { id: "10000001_000000000001", title: "冬岸", author: "（英）卡尔·诺里森著", publisher: "甲", year: 2022, pages: 220, isbn: "" };
const first = {url:"https://first.example/a",title:"读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部杰作。",pageAge:null};
const second = {url:"https://second.example/b",title:"我读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部值得重读的作品，最动人的是故乡的风雪。",pageAge:null};
const news = {url:"https://third.example/c",title:"《冬岸》演出报道",excerpt:"导演介绍了这部作品的改编。",pageAge:null};

async function search(ids: string[], general = false, alternate = second) {
  const inputs: string[][] = [];
  const result = await createBookWebResearchService({
    isEnabled:()=>true, getCatalogDocument:async()=>book,
    search:async()=>({ok:true, queries:["冬岸"],searchCalls:1,results:[first, news, alternate]}),
    issueSourceReadToken:(_, s)=>"token-"+s.id,
    provider:async messages=>{
      inputs.push(JSON.parse(messages[1].content).candidateIds ?? []);
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:ids,insufficientEvidence:!ids.length})};
    }
  }).research(book.id,{question:"读哪一篇？", ...(!general && {scope:"direct_book_review"})});
  return {result,inputs};
}

describe("explicit alternatives within the review selection pool",()=>{
  it("returns source IDs separately, without extra calls or citations",async()=>{
    const {result,inputs}=await search(["W1"]);
    expect(inputs).toEqual([["W1","W3"]]);
    expect(result.reviewAlternativeIds).toEqual(["W3"]);
    expect(result.citedSourceIds).toEqual(["W1"]);
    expect(result.draft.content).not.toContain("W3");
    expect(result.sources.map(s=>s.readToken)).toEqual(["token-W1","token-W2","token-W3"]);
  });
  it.each([[],["W2"],["W1","W3"]].map(ids=>({ids})))("no options for $ids",async({ids})=>{
    expect((await search(ids)).result.reviewAlternativeIds).toBeUndefined();
  });
  it("excludes general searches", async()=>expect((await search(["W1"],true)).result.reviewAlternativeIds).toBeUndefined());
  it("rejects same-site alternatives", async()=>expect((await search(["W1"],false,{...second,url:"https://m.first.example/another"})).result.reviewAlternativeIds).toBeUndefined());
  const cards=[first,news,second].map((s,i)=>({...s,id:"W"+(i+1)}));
  it("compares every citation and keeps the original order",()=>{
    expect(reviewAlternatives(cards,["W2"],cards)).toEqual(["W1","W3"]);
    const duplicate={...cards[2],url:"https://www.third.example/new"};
    expect(reviewAlternatives([duplicate],["W1","W2"],[cards[0],cards[1],duplicate])).toEqual([]);
  });
  it.each([[],["W4"],["W1","W4"]].map(ids=>({ids})))("fails closed on missing citations $ids",({ids})=>{
    expect(reviewAlternatives(cards,ids,cards)).toEqual([]);
  });
});

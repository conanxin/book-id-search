import { describe, expect, it } from "vitest";
import { assessBookReviewCandidate } from "./book-web-review-candidate.js";
import { recoverReviewIds } from "./book-web-review-recovery.js";
import { createBookWebResearchService, BOOK_WEB_RESEARCH_LIMITS } from "./book-web-research.js";

const book = {id:"10000001_000000000001",title:"冬岸",author:"（英）卡尔·诺里森著；李江译",publisher:"甲",year:2022,pages:220,isbn:""};
const intro = "在《冬岸》中，诺里森塑造了一个拒绝向女儿讲述战争记忆的船长，这个形象最令人动容的地方是他的沉默。";
const analysis = "小说的叙述有意把战争的全貌留在画面之外，凸显了记忆无法与亲人分享的困境。作品每次出现水面，叙述者的位置都会改变，暗示父亲并没有真正放下往事。最后一章让我们以女儿的目光重读父亲的航海笔记，日常的对话因此多出一层反讽。置身于现实与回忆之间的人物在此才终于学会辨认自己的处境。";
const article = {id:"W2",title:"《冬岸》中的回忆与时间",excerpt:intro+analysis};
const listing = {id:"W1",title:"《冬岸》",excerpt:"数字馆藏。"+article.excerpt};
const strictCard = {id:"W3",title:"读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部杰作。"};
const scope = "direct_book_review";
async function simulate(cards:typeof article[], ids:string[], general=false) {
  let calls=0, searches=0;
  let input:any;
  const service=createBookWebResearchService({
    isEnabled:()=>true, getCatalogDocument:async()=>book,
    search:async()=>{
      searches++;
      return {ok:true,queries:["冬岸"],searchCalls:1,results:cards.map(({title,excerpt},i)=>({url:"https://test.example/"+i,title,excerpt,pageAge:null}))};
    },
    provider:async messages=>{
      calls++;input=JSON.parse(messages[1].content);
      return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:ids,insufficientEvidence:!ids.length})};
    }
  });
  const response=await service.research(book.id,{question:"寻找书评",...(!general?{scope}: {})});
  expect(searches).toBe(1);
  expect(response.sources.map(c=>[c.title,c.excerpt])).toEqual(cards.map(c=>[c.title.slice(0,BOOK_WEB_RESEARCH_LIMITS.SOURCE_TITLE_CHARS),c.excerpt]));
  return {input,calls,final:response.citedSourceIds,status:response.source};
}
describe("second pass for an empty strict batch",()=>{
  it("requires an actual empty first pass",()=>{
    expect(assessBookReviewCandidate(article,book).eligible).toBe(false);
    expect(assessBookReviewCandidate(strictCard,book).eligible).toBe(true);
    expect(recoverReviewIds([article],book)).toEqual(["W2"]);
  });
  it("exposes original IDs only and filters proposals for excluded sources",async()=>{
    const x=await simulate([listing,article],["W1","W2"]);
    expect(x.input.candidateIds).toEqual(["W2"]);
    expect(x.input.sources.map((s:any)=>s.id)).toEqual(["W2"]);
    expect(x.calls).toBe(1);
    expect(x.final).toEqual(["W2"]);
  });
  it("keeps a late strict candidate even if the model declines it",async()=>{
    const x=await simulate([listing,article,strictCard],[]);
    expect(x.input.candidateIds).toEqual(["W3"]);
    expect(x.calls).toBe(1);expect(x.final).toEqual([]);
  });
  it("never retries an abstention",async()=>{
    const x=await simulate([listing,article],[]);
    expect(x.calls).toBe(1);expect(x.status).toBe("insufficient_sources");
  });
  it("leaves the general selector alone",async()=>{
    const x=await simulate([listing,article],["W1"],true);
    expect(x.input.candidateIds).toBeUndefined();
    expect(x.input.sources).toHaveLength(2);expect(x.final).toEqual(["W1"]);
  });
  it("will not borrow evidence across cards or from a clipped headline",async()=>{
    const a={...article,excerpt:intro},b={...article,excerpt:analysis};
    const x=await simulate([a,b,{...article,title:article.title+"段".repeat(450)}],[]);
    expect(x.calls).toBe(0);
  });
  it("rejects a different book as the origin of an otherwise identical argument",()=>{
    expect(recoverReviewIds([{...article,excerpt:"《秋日》里。"+article.excerpt}],book)).toEqual([]);
    expect(recoverReviewIds([{...article,title:"《冬岸》与《秋日》"}],book)).toEqual([]);
  });
  it.each(["译者","评论家","撰文：","书评人：","引用","导演","不是","并非"])("does not promote a borrowed name after %s",role=>{
    expect(recoverReviewIds([{...article,excerpt:article.excerpt.replace("诺里森",role+"诺里森")}],book)).toEqual([]);
  });
  it.each(["作家郑明所著《冬岸》。","诺里森译。","作者是郑明。","《冬岸》为另一个人所著。","故事摘要","电子书","评分：4.9","ISBN 9787208171336","内容简介","电影版","英剧改编自","给这本书评了 5 分","访谈","教学课件","购物车"])("blocks conflicting and listing signals %s",line=>{
    expect(recoverReviewIds([{...article,excerpt:line+article.excerpt}],book)).toEqual([]);
  });
  it.each(["李江译","（美）彼得·莫里森著","（英）卡尔·诺里森编","（英）卡尔·诺里森著；吴海著",""])("respects a different catalog responsibility %s",author=>{
    expect(recoverReviewIds([article],{...book,author})).toEqual([]);
  });
  it("does not take evidence from an unfinished sentence",()=>{
    expect(recoverReviewIds([{...article,excerpt:("这段只是原文，").repeat(40)+intro.slice(0,-1)}],book)).toEqual([]);
  });
  it("does not remove 的 from arbitrary titles",()=>{
    expect(recoverReviewIds([article],{...book,title:"冬的岸"})).toEqual([]);
  });
  it("keeps independent cards in order and caps the second pass at four",()=>{
    const cards=Array.from({length:6},(_,i)=>({...article,id:"W"+(i+1),excerpt:article.excerpt+"段落"+i+"。"}));
    expect(recoverReviewIds(cards,book)).toEqual(["W1","W2","W3","W4"]);
  });
  it("requires a substantial repeated section before suppressing a card",()=>{
    const a={...article,excerpt:article.excerpt+analysis.repeat(3)};
    expect(recoverReviewIds([a,{...a,id:"W4"}],book)).toEqual(["W2"]);
    expect(recoverReviewIds([a,{...a,id:"W4",excerpt:a.excerpt+"不同的评论。"}],book)).toEqual(["W2","W4"]);
  });
});

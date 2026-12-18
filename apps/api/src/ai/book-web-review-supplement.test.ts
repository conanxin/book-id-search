import {assessBookReviewCandidate, reviewSearchAuthor} from "./book-web-review-candidate.js";
import {describe, expect, it, vi} from "vitest";
import {independentReviewPair} from "./book-web-review-duplicates.js";
import {createBookWebResearchService} from "./book-web-research.js";

const book = {id:"10000001_000000000001",title:"冬岸",author:"（英）卡尔·诺里森著；李江译",publisher:"甲",year:2022,pages:220,isbn:""};
const first = {url:"https://one.example/p",title:"读《冬岸》有感",excerpt:"卡尔·诺里森的《冬岸》是一部杰作。",pageAge:null};
const second = {url:"https://two.example/q",title:"《冬岸》中的回忆与时间",pageAge:null,
  excerpt:"在《冬岸》中，诺里森塑造了一个拒绝向女儿讲述战争记忆的船长，这个形象最令人动容的地方是他的沉默。小说的叙述有意把战争的全貌留在画面之外，凸显了记忆无法与亲人分享的困境。作品每次出现水面，叙述者的位置都会改变，暗示父亲并没有真正放下往事。最后一章让我们以女儿的目光重读父亲的航海笔记，日常的对话因此多出一层反讽。置身于现实与回忆之间的人物在此才终于学会辨认自己的处境。"};
const third = {...second,url:"https://three.example/r",title:"《冬岸》里的船长"};
const reply = (...ids:string[])=>JSON.stringify({sourceIds:ids,insufficientEvidence:!ids.length});

async function simulate(cards=[first,second], replies=[reply("W1"),reply("W2")], general=false, abort=0) {
  const controller=new AbortController();
  const calls:any[]=[];
  let searches=0;
  const api=createBookWebResearchService({
    getCatalogDocument:async()=>book, isEnabled:()=>true, issueSourceReadToken:(_,s)=>"token-"+s.id,
    search:async()=>{searches++;return {ok:true,queries:["冬岸"],searchCalls:1,results:cards};},
    provider:async (messages,opts)=>{
      const text=replies[calls.length];
      calls.push({...JSON.parse(messages[1].content),timeout:opts?.timeoutMs});
      if (abort===calls.length) controller.abort();
      if (text==="throw") throw Error("provider failed");
      if (text==="fail") return {ok:false,status:503,error:"unavailable"};
      return {ok:true,content:text,model:"fixture"};
    }
  });
  const result = await api.research(book.id,{question:"查找本书的评论",...(!general && {scope:"direct_book_review"})},{signal:controller.signal});
  expect(searches).toBe(1);
  expect(result.sources.map(s=>s.readToken)).toEqual(cards.map((_,i)=>"token-W"+(i+1)));
  return {result,calls};
}
describe("optional second review",()=>{
  it("preserves a late strict choice and sends exactly one other card",async()=>{
    const {result,calls}=await simulate([second,first,third],[reply("W2"),reply("W1")]);
    expect(result.citedSourceIds).toEqual(["W2","W1"]);
    expect(calls.map(c=>c.candidateIds)).toEqual([["W2"],["W1"]]);
    expect(calls.map(c=>c.sources.map((s:any)=>s.id))).toEqual([["W2"],["W1"]]);
    expect(calls[1].timeout).toBeGreaterThan(0);
    expect(calls[1].timeout).toBeLessThanOrEqual(60000);
    expect(JSON.stringify(calls)).not.toContain("token-W");
  });
  it.each(["throw","fail","{",reply(),reply("W1"),reply("W3"),reply("W1","W2"),reply("W2","W2"),
    '{"sourceIds":["W2"],"insufficientEvidence":true}'])("keeps the first after %s",async text=>{
    const {result,calls}=await simulate(undefined,[reply("W1"),text]);
    expect(calls).toHaveLength(2);
    expect(result.citedSourceIds).toEqual(["W1"]);
    expect(result.source).toBe("web_research");
  });
  it.each(["throw","fail","{",reply(),reply("W2")])("never retries an empty or failed first call %s",async text=>{
    const {result,calls}=await simulate(undefined,[text]);
    expect(result.citedSourceIds).toEqual([]);
    expect(calls).toHaveLength(1);
  });
  it.each([1,2])("propagates cancellation in call %d",async n=>{
    await expect(simulate(undefined,undefined,false,n)).rejects.toMatchObject({name:"AbortError"});
  });
  it("uses the same selection budget",async()=>{
    const clock=vi.spyOn(Date,"now").mockReturnValueOnce(0).mockReturnValue(60001);
    try {expect((await simulate()).calls).toHaveLength(1);}finally{clock.mockRestore();}
  });
  it("does not extend a recovered singleton",async()=>{
    expect((await simulate([second])).calls).toHaveLength(1);
  });
  it("leaves a multi-hit batch alone",async()=>{
    const {calls}=await simulate([first,{...first,url:"https://other.test/a"},second]);
    expect(calls.map(c=>c.candidateIds)).toEqual([["W1","W2"]]);
  });
  it("does not alter general mode",async()=>{
    const {calls}=await simulate(undefined,undefined,true);
    expect(calls).toHaveLength(1);
    expect(calls[0].candidateIds).toBeUndefined();
  });
  it("skips a mirror to reach another independent card",async()=>{
    const {result,calls}=await simulate([first,{...second,url:"https://m.one.example/r"},third],[reply("W1"),reply("W3")]);
    expect(result.citedSourceIds).toEqual(["W1","W3"]);
    expect(calls).toHaveLength(2);
  });
  it.each(["one.example","www.one.example","m.one.example","mobile.one.example","wap.one.example"])("skips the same site %s",async host=>{
    expect((await simulate([first,{...second,url:"https://"+host+"/s"}])).calls).toHaveLength(1);
  });
  it.each(["书评2:","读后感（二）：","读书心得精选","评分 4.8","ISBN 9780000123456","读后感范文","故事摘要","导演","本书作者是：赵一。","原著作者为 : 赵一。","本书作者 是 赵一。","原作者：孙乙。","作者为：陈丙。"])("excludes a mixed source %s",async mark=>{
    expect((await simulate([first,{...second,excerpt:mark+"。"+second.excerpt}])).calls).toHaveLength(1);
  });
  it("does not use a new headline to mask a syndicated passage",()=>{
    expect(independentReviewPair({...second,id:"W2"},{...third,id:"W3",excerpt:"另一站。"+third.excerpt.slice(30)+"补记"})).toBe(false);
  });
  it("ignores differences in headline typography",()=>{
    expect(independentReviewPair({...first,id:"W1",title:"读《冬岸》——沉默"},{...second,id:"W2",title:"读《冬岸》 ―― 沉默"})).toBe(false);
  });
  it("can share a quotation and still have different criticism",()=>{
    const quote="“"+second.excerpt+"”";
    expect(independentReviewPair({...first,id:"W1",excerpt:first.excerpt+quote},{...third,id:"W2",excerpt:quote+"对于记忆的另一种解读。"})).toBe(true);
  });
});


describe("only one visible credit in a mixed catalog byline",()=>{
  const mixed={title:"白痴",author:"鲁迅著；吴冠中图",isbn:""};
  const critic={title:"阅读《白痴》之后的一点感受",excerpt:"前人的主张遭到了鲁迅的批判。"};
  it("does not turn criticism into authorship even with an illustration credit",()=>{
    expect(assessBookReviewCandidate(critic,mixed).eligible).toBe(false);
    expect(reviewSearchAuthor(mixed.author)).toBe("鲁迅；吴冠中图");
  });
  it("preserves an explicit writer next to the illustration credit",()=>{
    expect(assessBookReviewCandidate({...critic,excerpt:"鲁迅的《白痴》是一部杰作。"+critic.excerpt},mixed).eligible).toBe(true);
  });
  it("keeps a second writer even when the name ends with 图",()=>{
    expect(assessBookReviewCandidate({...critic,excerpt:"司空图的《白痴》是一部杰作。"+critic.excerpt},
      {...mixed,author:"鲁迅著；司空图著"}).eligible).toBe(true);
  });
});

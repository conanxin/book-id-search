import {describe,expect,it} from "vitest";
import {foreignReading,publicationPanel} from "./book-web-review-foreign.js";
import {assessBookReviewCandidate} from "./book-web-review-candidate.js";
import {createBookWebResearchService} from "./book-web-research.js";
import {reviewCopies,distinctReviewIds,independentReviewPair} from "./book-web-review-duplicates.js";

const camus={text:"阿尔贝·加缪",country:"法",fromMetadata:false};
const more={text:"甲乙，丁戊，陈李",fromMetadata:false};
const prose="主人公总想沿着街道找回童年时的同伴，小说的叙述却始终没有越过那扇门。读者第一次发现河水倒流的时候，还以为时间终于为失去朋友的人开了一条路。"+
  "然而书中现实与回忆的交错使得人物每一次归来都带有无法挽回的遗憾，故事的终点仍然是那个小小的渡口。作家把自己关于生活的隐秘理解藏在各个章节里，试图说明为什么付出努力的人却永远不能到达对岸。"+
  "最后一节里，年老的船夫放下木桨，河岸旁的钟声停止，黑夜里的人们一个接一个举起灯笼。这个意象在不同的章节一再重现，时间与命运的矛盾因而变得清晰。语言的力量体现在对细微的生活场景的耐心记录之中。"+
  "再读开头的告别，才懂得那只远去的船所象征的既是希望，也是作者对既定生活的反思。";
const text="加缪的叙述从日常生活出发，却在结尾揭示了反抗的意义。"+prose;
const heading="读加缪《西西弗神话》";
const score=(excerpt=text,h=heading,credits=[camus,more])=>foreignReading("西西弗神话",credits,h,excerpt);

describe("bounded foreign work evidence",()=>{
  it("retains a distinct signed discussion despite grouped secondary names",()=>{
    expect(score()).toBe("full");
    expect(score(text,"读加缪散文《西西弗的神话》")).toBe("alias");
  });
  it.each(["评论家加缪","引自加缪","引用加缪","加缪译","评论者:加缪","另一人·加缪","作者王五的《西西弗神话》","电影版","译本","甲乙","主编","定价","推荐理由","同名小说","百科","这部小说并非加缪所著"])("does not infer authorship from %s",bad=>{
    expect(score(bad+"。"+text)).toBeUndefined();
  });
  it("rejects ambiguous speakers and coauthors",()=>{
    expect(score(text,heading,[{...camus,text:"让·加缪"}])).toBeUndefined();
    expect(score(text,heading,[{...camus,country:"英"}])).toBeUndefined();
    expect(score(text,heading,[camus,{...more,text:"王五"}])).toBeUndefined();
    expect(score(text,heading,[camus,more,more])).toBeUndefined();
    expect(score("“"+text+"”")).toBeUndefined();
    expect(score(text,"读加缪《西西弗神话》与《另一本书》")).toBeUndefined();
  });
  it("requires a work relation, not a passing parenthetical",()=>{
    expect(score(text,"思考《西西弗神话》")).toBeUndefined();
    expect(score("加缪写了一本书。")).toBeUndefined();
  });
  it("requires full local credit for unlisted writers",()=>{
    const credit={...camus,text:"阿兰·杜松"};
    const read=(s:string)=>foreignReading("冬岸",[credit],"读杜松《冬岸》",s+prose);
    expect(read("阿兰·杜松在《冬岸》中塑造了一个独特的形象。")).toBe("full");
    expect(read("杜松在《冬岸》中塑造了一个独特的形象。")).toBeUndefined();
    expect(read("引用阿兰·杜松在《冬岸》中写下的话。")).toBeUndefined();
  });
  it("requires initials and identifiable close reading for one-character titles",()=>{
    const law={...camus,text:"戴维·劳伦斯",country:"英"};
    const f=(name:string)=>foreignReading("虹",[law],"《虹》人物思想剖析","共同探讨劳伦斯的思想。在《虹》的结尾处，"+name+"描写人物的命运。"+prose);
    expect(f("D·H·劳伦斯")).toBe("full");
    expect(f("劳伦斯")).toBeUndefined();
    expect(f("A·B·劳伦斯")).toBeUndefined();
  });
  it("leaves public fields and clipped prose alone",()=>{
    const book={title:"西西弗神话",author:"（法）阿尔贝·加缪著；甲乙，丁戊，陈李著",isbn:""};
    const card={title:heading,excerpt:text};
    const before=structuredClone([book,card]);
    expect(assessBookReviewCandidate(card,book).eligible).toBe(true);
    expect(assessBookReviewCandidate(card,book,{excerpt:true}).eligible).toBe(false);
    expect([book,card]).toEqual(before);
  });
});

describe("catalog panels never become reserve reviews",()=>{
  const panels=["百度百科。出版信息 播报 编辑","图书来源：某图书馆，配送范围：全国","U书快借 可借数量：2","百科词条 参考资料","图书馆配书 预约借书"];
  it.each(panels)("excludes %s",s=>expect(publicationPanel("冬岸",s)).toBe(true));
  it.each(["今天的百科全书里仍有这位作家的名字。","作者在图书馆工作过。","在出版信息之外，谈谈小说的语言。"])("keeps %s",s=>expect(publicationPanel("冬岸",s)).toBe(false));
  it("keeps every card, only offering a review for selection and no copies of panels",async()=>{
    const book={id:"10000001_000000000001",title:"冬岸",author:"江明著",publisher:"甲",year:2023,pages:88,isbn:""};
    const results=["",...panels].map((s,i)=>({title:"读《冬岸》有感",url:"https://h"+i+".example/a",pageAge:null,excerpt:s+"。江明的《冬岸》是一部杰作。"+prose}));
    const calls:string[][]=[];
    const r=await createBookWebResearchService({isEnabled:()=>true,getCatalogDocument:async()=>book,
      search:async()=>({ok:true,queries:["冬岸"],searchCalls:1,results}),
      provider:async m=>{calls.push(JSON.parse(m[1].content).candidateIds);return {ok:true,model:"fixture",content:'{"sourceIds":["W1"],"insufficientEvidence":false}'};}
    }).research(book.id,{question:"找书评",scope:"direct_book_review"});
    expect(r.sources).toHaveLength(results.length);
    expect(calls).toEqual([["W1"]]);
    expect(r.reviewAlternativeIds).toBeUndefined();
    expect(r.reviewCopies).toBeUndefined();
  });
});

describe("alternate copies stay separate from independent options",()=>{
  const body=Array.from({length:680},(_,n)=>String.fromCodePoint(0x5600+n)).join("");
  const a={id:"W1",title:"从雨夜说到黄昏的那封信",excerpt:body,url:"https://a.test/p"};
  const b={...a,id:"W2",title:"文学评论:从雨夜说到黄昏的那封信",url:"https://b.test/b"};
  it("requires a different host and a selected original",()=>{
    expect(reviewCopies([], [a,b])).toEqual([]);
    expect(reviewCopies(["W1"], [a,{...b,url:"https://m.a.test/b"}])).toEqual([]);
    expect(reviewCopies(["W1","W2"], [a,b])).toEqual([]);
    expect(reviewCopies(["W1"], [a,b])).toEqual([{sourceId:"W1",copyId:"W2"}]);
    expect(distinctReviewIds(["W1","W2"],[a,b])).toEqual(["W1"]);
    expect(independentReviewPair(a,b)).toBe(false);
  });
});

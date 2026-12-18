import {describe, expect, it} from "vitest";
import {assessBookReviewCandidate as assess} from "./book-web-review-candidate.js";
import {distinctReviewIds as distinct, independentReviewPair} from "./book-web-review-duplicates.js";
import {createBookWebResearchService} from "./book-web-research.js";

const book={title:"冬岸", author:"王林著", isbn:""};
const title="读王林《冬岸》有感";
const criticism="王林的《冬岸》写的是一个家庭。小说通过不同时间的倒叙，揭示了记忆与事实的冲突。";
const store="推荐理由：很有意思。 外观颜值：精装封面。 读后感：";
const entry="出版社 远方 出版时间 2018 ISBN 9787559428226 评分 ★★★★★ 标签 文学 内容简介 ";
const blocked=(excerpt:string)=>assess({title,excerpt:excerpt+criticism},book).genre.nonReviewTextSeen;
describe("recognize layout rather than isolated words",()=>{
  it.each([store,store.replace("外观颜值","装帧设计"),store.replace("外观颜值","外观展示"),
    "推薦理由：文字很美。 使用體驗：翻看了紙張。",entry,entry.replace("★★★★★","8.0"),
    entry.replace("评分 ★★★★★","★★★★★"),entry.replace("9787559428226","978-7-5594-2822-6")])("excludes %s",text=>{
    expect(blocked(text)).toBe(true);
  });
  it.each(["推荐理由：这是一部好作品。","装帧设计：一幅画。","纸张印刷和人物命运都让人感叹。",
    "推荐理由：创作背景。 装帧设计：意象的重现。",store.replace("推荐理由：",""),
    store.replace("外观颜值：",""),entry.replace("内容简介",""),entry.replace("ISBN",""),
    entry.replace("评分 ★★★★★",""),entry.replace("出版社 远方 出版时间",""),criticism.repeat(15)+entry])("preserves %s",text=>{
    expect(blocked(text)).toBe(false);
  });
  it("keeps cards visible but never offers listings to the model, including a fallback",async()=>{
    for (const texts of [[store,entry],[entry,store,""]]) {
      const requests:string[][]=[];
      const results=texts.map((s,i)=>({title,url:"https://example.org/"+i,excerpt:s+criticism,pageAge:null}));
      const service=createBookWebResearchService({isEnabled:()=>true,
        getCatalogDocument:async()=>({...book,id:"12345678_123456789012",year:2019,publisher:"远方",pages:100}),
        search:async()=>({ok:true,queries:["冬岸"],searchCalls:1,results}),
        provider:async messages=>{
          requests.push(JSON.parse(messages[1].content).candidateIds);
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:["W1","W3"],insufficientEvidence:false})};
        }});
      const response=await service.research("12345678_123456789012",{question:"书评",scope:"direct_book_review"});
      expect(requests).toEqual(texts.length===2?[]:[["W3"]]);
      expect(response.sources.map(s=>s.excerpt)).toEqual(results.map(r=>r.excerpt));
      expect(response.citedSourceIds).toEqual(texts.length===2?[]:["W3"]);
    }
  });
});

const first="北方沿河每一座避风的木屋里都保存着祖辈外出寻找走失亲人的旧照片从中可以看出冬天从未离开这个偏远的小村庄";
const last="城市里所有故事最终都回到那一片从未融化的冰面上";
const paper={id:"W1",url:"https://journal.example.org/p",title:"“静默的渡口”——《冬岸》的叙述结构",
  excerpt:"文学研究学报（人文版）。摘要："+first+"灯下的白纸".repeat(24)+last+" Abstract: The river remains frozen."};
const essay={id:"W2",url:"https://review.example.org/p",title:"重读《冬岸》：“静默的渡口”",
  excerpt:"文艺评论。四、结语 "+first+"回归故乡".repeat(84)+last};
const choose=(a=paper,b=essay)=>distinct([a.id,b.id],[a,b]);
describe("article and journal abstract",()=>{
  it("only prefers the article when the model proposed both",()=>{
    expect(choose()).toEqual(["W2"]);
    expect(choose(essay,paper)).toEqual(["W2"]);
    expect(distinct(["W1"],[essay,paper])).toEqual(["W1"]);
    expect(independentReviewPair(essay,paper)).toBe(false);
    expect(independentReviewPair(paper,essay)).toBe(false);
  });
  it.each([paper.title.replace("冬岸","秋雨"),paper.title.replace("静默","夏日"),"论《冬岸》"])
    ("keeps another title %s",heading=>expect(choose({...paper,title:heading})).toHaveLength(2));
  it.each([paper.excerpt.replace(last,""),paper.excerpt.replace(first,""),paper.excerpt.replace("学报",""),
    paper.excerpt.replace("Abstract:",""),paper.excerpt.replace(first,"“"+first+"”")])
    ("keeps a separate study %#",excerpt=>expect(choose({...paper,excerpt})).toHaveLength(2));
  it("requires a section in the article",()=>{
    expect(choose(paper,{...essay,excerpt:essay.excerpt.replace("四、结语","")})).toHaveLength(2);
  });
});

describe("retitled critical essays",()=>{
  const varied=Array.from({length:860},(_,i)=>String.fromCharCode(0x4e00+i)).join("");
  const a={...paper,title:"张林：《冬岸》",excerpt:"短评栏目。"+varied};
  const b={...essay,title:"陈杉：张林的时间观——重读《冬岸》〔评论〕",excerpt:"学术笔记。"+varied};
  it("keeps model order for matching essays",()=>{
    expect(choose(a,b)).toEqual(["W1"]);
    expect(choose(b,a)).toEqual(["W2"]);
  });
  it("never infers a match from a common quotation or lead",()=>{
    expect(choose({...a,excerpt:"“"+varied+"”"},{...b,excerpt:"“"+varied+"”"})).toHaveLength(2);
    expect(choose(a,{...b,excerpt:b.excerpt+"故事仍然继续。".repeat(35)})).toHaveLength(2);
    expect(choose(a,{...b,title:b.title.replace("张林","王林")})).toHaveLength(2);
    expect(choose(a,{...b,title:"读《秋雨》"})).toHaveLength(2);
    expect(choose(a,{...b,title:"《冬岸》与《秋雨》"})).toHaveLength(2);
  });
});

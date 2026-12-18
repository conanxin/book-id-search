import { describe, expect, it } from "vitest";
import { ambiguousByline, publicationPanel } from "./book-web-review-foreign.js";
import { assessBookReviewCandidate, singleReviewWriter } from "./book-web-review-candidate.js";
import { recoverReviewIds } from "./book-web-review-recovery.js";
import { createBookWebResearchService } from "./book-web-research.js";

const prose="我认为叙事结构的关键在于视角的变化，反复出现的夜色与开头的潮水呼应，揭示了人物与故乡之间的矛盾。".repeat(4);

describe("surname-only work attribution",()=>{
  it.each([
    ["德","赫尔曼·黑塞","荒原狼"],["德","赫尔曼·黑塞","悉达多"],
    ["英","戴维·劳伦斯","恋爱中的女人"],["英","戴维·赫伯特·劳伦斯","白孔雀"],
    ["英","萨默塞特·毛姆","人性的枷锁"],["法","阿尔贝·加缪","鼠疫"],["美","马克·吐温","密西西比河上"],
  ])("keeps the catalog spelling and rejects a substitute for %s %s", (country,name,title)=>{
    const family=name.split("·").at(-1)!;
    const h="读"+family+"《"+title+"》有感";
    const card={id:"W1",title:h,excerpt:family+"的《"+title+"》书评。"+prose};
    const known={text:name,country,fromMetadata:false};
    expect(ambiguousByline([known],h,card.excerpt)).toBe(false);
    expect(ambiguousByline([{...known,text:"安东·"+family}],h,card.excerpt)).toBe(true);
    for(const suffix of ["","；刘明译"]){
      const book={title,author:"（"+country+"）安东·"+family+"著"+suffix,isbn:""};
      expect(singleReviewWriter(book,card)).toBeUndefined();
      expect(assessBookReviewCandidate(card,book).eligible).toBe(false);
      expect(recoverReviewIds([card],book)).toEqual([]);
    }
  });
  it.each(["译者：安东·黑塞","安东·黑塞译","引用安东·黑塞","托马斯·安东·黑塞","编者 安东·黑塞"])("does not accept secondary credit %s",line=>{
    expect(ambiguousByline([{text:"安东·黑塞",country:"德",fromMetadata:false}],"读黑塞《潮汐》",line)).toBe(true);
  });
  it.each([
    ["法","维克多·雨果"],["法","亚历山大·大仲马"],["法","亚历山大·小仲马"],["法","格斯塔夫·福楼拜"],
    ["法","居伊·德·莫泊桑"],["法","奥诺雷·德·巴尔扎克"],["爱尔兰","奥斯卡·王尔德"],
    ["俄","安·契诃夫"],["俄","费·陀思妥耶夫斯基"],["苏联","米哈依尔·肖洛霍夫"],
    ["英","阿·约·克罗宁"],["英","弗吉尼亚·伍尔夫"],["德","弗里德里希·尼采"],
    ["美","西奥多·德莱塞"],["美","约翰·斯坦贝克"],
  ])("checks both family and given names for %s %s", (country,text)=>{
    const family=text.split("·").at(-1)!;
    const h="重读"+family+"《潮汐》";
    const credit={country,text,fromMetadata:false};
    expect(ambiguousByline([credit],h,prose)).toBe(false);
    expect(ambiguousByline([{...credit,country:"意大利"}],h,prose)).toBe(true);
    const other={...credit,text:"卡洛·"+family};
    expect(ambiguousByline([other],h,prose)).toBe(true);
    expect(ambiguousByline([other],"读"+other.text+"的《潮汐》",prose)).toBe(false);
  });
  it("preserves a different author's full byline and unrelated surnames",()=>{
    const other={text:"托马斯·劳伦斯",country:"英",fromMetadata:false};
    expect(ambiguousByline([other],"重读托马斯·劳伦斯的《智慧七柱》",prose)).toBe(false);
    expect(ambiguousByline([{...other,text:"乔治·艾略特"}],"读艾略特的《米德尔马契》",prose)).toBe(false);
  });
});

describe("used-book marketing embedded in literary prose",()=>{
  const pitch="那是一本值得收藏的旧书。书页自然旧，内页完好，32开本。";
  it.each([pitch,"二手书，品相：八成新，库存两本","淘宝百科：旧书，无划线"])("recognizes sale and condition evidence %s",body=>{
    expect(publicationPanel("重读《潮汐》",prose+body)).toBe(true);
  });
  it.each(["在旧书店发现了这本书。","读到这本旧书时，内页干净。","书虽为32开本，叙事格局不小。","买了本二手书，至今不忍转卖。"])("keeps ordinary references to editions %s",body=>{
    expect(publicationPanel("重读《潮汐》",prose+body)).toBe(false);
  });
  it("keeps raw cards and excludes an embedded offer from selection, copies and alternatives",async()=>{
    const book={id:"10000001_000000000001",title:"潮汐",author:"江明著",publisher:"甲",year:2024,pages:88,isbn:""};
    const results=["",pitch].map((body,i)=>({title:"读《潮汐》有感",url:"https://h"+i+".example/a",pageAge:null,excerpt:"江明的《潮汐》书评。"+prose+body}));
    const calls:string[][]=[];
    const res=await createBookWebResearchService({isEnabled:()=>true,getCatalogDocument:async()=>book,
      search:async()=>({ok:true,queries:["潮汐"],searchCalls:1,results}),
      provider:async m=>{calls.push(JSON.parse(m[1].content).candidateIds);return {ok:true,model:"fixture",content:'{"sourceIds":["W1"],"insufficientEvidence":false}'};}
    }).research(book.id,{question:"找书评",scope:"direct_book_review"});
    expect(res.sources).toHaveLength(2);
    expect(calls).toEqual([["W1"]]);
    expect(res.reviewAlternativeIds).toBeUndefined();
    expect(res.reviewCopies).toBeUndefined();
  });
});

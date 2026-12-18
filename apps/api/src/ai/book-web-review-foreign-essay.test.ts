import {describe,expect,it} from "vitest";
import {foreignEssay} from "./book-web-review-foreign-essay.js";

const prose="作者让失去记忆的主人公一次次经过家门，破旧的屋檐和崭新的雨伞在暮色里形成鲜明的对比。"+
  "叙述者在回忆和现实之间反复转换，这种创作技巧揭示了时间对日常生活的侵蚀。"+
  "童年的友谊被投射到邻居遗落的照片上，而陌生人平静的问候反倒使他手足无措。"+
  "破败的街巷、泥泞的广场和象征希望的钟声构成一道独特的风景。"+
  "小说在结尾处没有让两人重逢，反而把视角转向了一旁始终沉默的男孩。"+
  "前几章中几乎不曾出现的人物此刻占据了舞台中央，读者终于得知是谁藏起了那张纸条。"+
  "在我看来，最令人感动的并非答案本身，而是他为了维护朋友最后的体面，直到生命的最后一刻仍然没有说破秘密。";
const author="（美）马克·吐温著；陈林译";
const notes="读《秋江》札记";
const credit="偶读马克·吐温的《秋江(Autumn River)》。马克·吐温从旅途的细节开始。";
const novel="《秋江》是一本带着毛姆自传色彩的小说。毛姆笔下的人物有自己的选择。";
const maugham="（英）威廉·萨姆赛特·毛姆著";
const lawrence="（英）戴维·赫伯特·劳伦斯著；王林，胡杰译";
const study="劳伦斯的精神追求与《秋江》的创作";
const link="劳伦斯重视童年的经验。《秋江》折射了劳伦斯对故乡的感情。";
describe("foreign essay evidence",()=>{
  it("permits a bounded original title inside an exact work credit",()=>{
    expect(foreignEssay("秋江",author,notes,credit+prose)).toBe("full");
    expect(foreignEssay("秋江",author,notes,credit.replace("秋江(","秋江续集(")+prose)).toBeUndefined();
    expect(foreignEssay("秋江",author,notes,credit+"《另一部》"+prose)).toBeUndefined();
    expect(foreignEssay("秋江",author,notes,"“"+credit+"”"+prose)).toBeUndefined();
  });
  it("accepts sustained interpretation before the references",()=>{
    expect(foreignEssay("秋江",lawrence,study,link+prose+"参考文献：王林《秋天》")).toBe("full");
    expect(foreignEssay("秋江",lawrence,study,prose+"参考文献："+link)).toBeUndefined();
    expect(foreignEssay("秋江","（英）安东·劳伦斯著",study,link+prose)).toBeUndefined();
    expect(foreignEssay("秋江",lawrence,study,link)).toBeUndefined();
  });
  it("requires the right author for an autobiographical novel",()=>{
    expect(foreignEssay("秋江",maugham,"读《秋江》有感",novel+prose)).toBe("full");
    expect(foreignEssay("秋江","（英）安东·毛姆著","读《秋江》有感",novel+prose)).toBeUndefined();
    expect(foreignEssay("秋江",maugham,"读《秋江》有感",novel.replace("毛姆","安东·毛姆")+prose)).toBeUndefined();
    expect(foreignEssay("秋江",maugham+"；李林著","读《秋江》有感",novel+prose)).toBeUndefined();
  });
  it.each(["作者简介","摘要：","购买","推荐理由","同名","读后感合集","采访","教学","译者","主编","评分","商品"])("excludes %s",marker=>{
    expect(foreignEssay("秋江",author,notes,marker+"。"+credit+prose)).toBeUndefined();
  });
});

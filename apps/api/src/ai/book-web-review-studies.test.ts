import { describe,expect,it } from "vitest";
import { attributedStudy } from "./book-web-review-studies.js";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";

const camus={text:"阿尔贝·加缪",country:"法",fromMetadata:false};
const lu={text:"鲁迅",fromMetadata:false};
const twain={text:"马克·吐温",country:"美",fromMetadata:false};
const detail="小说中的主人公摒弃了以前的价值判断，他的沉默暗示原有的语言已失去了意义。叙述的次序却把后果提前，反映出人物在命运和选择之间的矛盾。".repeat(6);
const critique="加缪在《鼠疫》里就组织了不同叙事线索。加缪让读者重新理解牺牲的意义。"+detail;
const travel="书名“Following the Equator”。作者资料 马克·吐温。文章从文化、旅行文学和讽刺手法入手，对《赤道环游记》的寓意作出批判性反思。"+detail;
const study="《南腔北调集》《准风月谈》:两部杂文的艺术 《南腔北调集》,鲁迅著,同文书店。《准风月谈》,鲁迅著,另一书局。《南腔北调集》的书名体现出鲁迅杂文的风格。《南腔北调集》当属其中的创作巅峰。"+detail;
const read=(text:string,writer=camus)=>attributedStudy("鼠疫",[writer],"重读《鼠疫》",text);

describe("criticism and attribution must refer to the target work",()=>{
  it("retains the original excerpt and book data",()=>{
    const card=Object.freeze({title:"重读《鼠疫》",excerpt:critique});
    const book=Object.freeze({title:"鼠疫",author:"（法）阿尔贝·加缪著",isbn:""});
    expect(assess(card,book)).toMatchObject({eligible:true,work:{authorTextSeen:true}});
    expect(assess(card,book,{excerpt:true}).eligible).toBe(false);
    expect(assess(card,book,{title:true}).eligible).toBe(false);
    expect(card.excerpt).toBe(critique);
  });
  it.each(["商品","内容简介","评分","导演改编","试读","书评人","人物访谈","观后感","词条","电影解说","摘要","编译","附集","购买","同名小说","甲君×乙君×丙君:"])("excludes %s",prefix=>{
    expect(read(prefix+"。"+critique)).toBeUndefined();
  });
  it.each([{...camus,country:"英"},{...camus,text:"路易·加缪"},{...camus,fromMetadata:true},lu])("does not accept another catalog credit %j",credit=>{
    expect(read(critique,credit)).toBeUndefined();
  });
  it.each(["被加缪称为“局外人”。加缪是评论者。","加缪在《鼠疫续篇》里刻画了角色。加缪在评论中指出。","戴维·加缪在《鼠疫》里塑造了形象。加缪的看法是对的。","加缪谈话。加缪说。"])("does not infer a role from a mention %s",s=>{
    expect(read(s+detail)).toBeUndefined();
  });
  it("supports a formal discussion without the word review",()=>{
    expect(attributedStudy("海岸",[lu],"论鲁迅小说《海岸》的结构",detail)).toBe("full");
    expect(attributedStudy("海岸",[lu],"论鲁迅小说《海岸》的结构","《别的书》"+detail)).toBeUndefined();
    expect(attributedStudy("海岸",[lu],"论鲁迅小说《海岸》的结构","“"+detail+"”")).toBeUndefined();
    expect(attributedStudy("海岸",[lu],"论鲁迅小说《海岸》与《海浪》",detail)).toBeUndefined();
  });
  it("requires repeated writer evidence with an unambiguous family name",()=>{
    const writer={text:"卡尔·诺里森",country:"英",fromMetadata:false};
    const trial=(prefix:string)=>attributedStudy("海岸",[writer],"读诺里森《海岸》",prefix+detail);
    expect(trial("诺里森在《海岸》中塑造了人物。")).toBe("full");
    expect(trial("亚历山大·诺里森在《海岸》中塑造了人物。")).toBeUndefined();
    expect(trial("《海岸》写人。")).toBeUndefined();
  });
  it("requires both credits for a paired essay",()=>{
    const check=(body:string)=>attributedStudy("南腔北调集",[lu],"两部杂文的艺术",body);
    expect(check(study)).toBe("full");
    expect(check(study.replace("《准风月谈》,鲁迅著","《准风月谈》,他人著"))).toBeUndefined();
    expect(check(study.replaceAll("南腔北调集","南腔北调"))).toBeUndefined();
    expect(check(study.replace("《南腔北调集》的书名","书名"))).toBeUndefined();
  });
  it("needs the original title, authorship and interpretation of the travel book",()=>{
    const check=(body:string)=>attributedStudy("赤道环游记",[twain],"赤道之旅 - 马克·吐温",body);
    expect(check(travel)).toBe("alias");
    for(const part of ["马克·吐温","Following the Equator","的寓意","批判性反思"]) expect(check(travel.replaceAll(part,""))).toBeUndefined();
    expect(check("摘要 "+travel)).toBeUndefined();
  });
});

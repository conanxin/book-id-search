import { describe, expect, it } from "vitest";
import { relatedReview } from "./book-web-review-relation.js";
import { assessBookReviewCandidate as assess } from "./book-web-review-candidate.js";

const reading = "读者看到的叙述视角不断转换。我认为这样的结构把童年的自由与成人的计算并列，恰恰表达了主人公面对现实的矛盾。".repeat(4);
const prince = { title:"小王子",author:"（法）安东尼·圣·埃克苏佩里著；何明译",isbn:"" };
const h="漫游与想象——我读《小王子》 甲乙";
const echo="《小王子》舍弃了时代的刻度。时间和年龄都被圣埃克苏佩里舍弃了。";
const ref="纪念碑属于安托万·德·圣·埃克苏佩里，其碑文说他是飞行员。早年的写作使得他的《小王子》等作品行文简洁。";
const fr={text:"安东尼·圣·埃克苏佩里",country:"法",fromMetadata:false};
const german={text:"弗里德里希·尼采",country:"德",fromMetadata:false};
const collection={text:"奥斯卡·王尔德",country:"英",fromMetadata:false};
const serial="《大树》和《河流》是这些童话的代表。每个故事都用不同的笔法，王尔德童话的叙事揭示了人物的矛盾。"+reading.repeat(2);
describe("attribution cues require local evidence",()=>{
  it.each([echo, ref])("retains the original passage %s", passage=>{
    const card={title:h,excerpt:passage+reading};
    expect(assess(Object.freeze(card),prince)).toMatchObject({eligible:true,linkedReading:true,edition:{isbnText:"unavailable"}});
    expect(card.excerpt).toBe(passage+reading);
  });
  it.each([echo.replace("舍弃了。","看到了。"),echo.replace("被圣","被老圣"),echo.replace("被圣","被译者圣"),
    echo.replace("小王子","大王子"),echo.replace("《小王子》","《小王子》与《大王子》"),
    ref.replace("他的","他喜欢的"),ref.replace("安托万","小林"),ref.replace("其碑文","另一位作家的碑文"),
    ref.replace("其碑文","《回忆》的题字"),ref.replace("其碑文","新任译者的碑文"),ref.replace("属于","并非属于"),
    ref.replace("其碑文","徒友·林的碑文"),ref.replace("其碑文","等".repeat(130)),
    "参考文献："+echo,"文中写道：“"+echo+"”","书评作者：圣埃克苏佩里。"+echo,"本书作者是另一人。"+echo,
    "电影与舞台剧。"+echo,"推荐语。"+echo])("rejects %s",passage=>{
    expect(relatedReview("小王子",[fr],h,passage+reading,false)).toBeUndefined();
  });
  it.each([[fr,fr],[{...fr,text:"另一个·圣·埃克苏佩里"}],[{...fr,country:"英"}],[{...fr,fromMetadata:true}]])("does not infer from ambiguous credits %j",(...credits)=>{
    expect(relatedReview("小王子",credits,h,echo+reading,false)).toBeUndefined();
  });
  it("does not promote a cut review, another title or a brief mention",()=>{
    const card={title:h,excerpt:echo+reading};
    expect(assess(card,prince,{title:true}).eligible).toBe(false);
    expect(assess(card,prince,{excerpt:true}).eligible).toBe(false);
    expect(assess({...card,title:h+"与《夜航》"},prince).eligible).toBe(false);
    expect(assess({...card,excerpt:echo},prince).eligible).toBe(false);
  });
  const d="哲学之路", review="《哲学之路》书评", body="我认为这本书不易读。作者尼采以格言展开论证。尼采反复追问。"+reading;
  it("uses a declared writer and the reviewed work",()=>{
    expect(relatedReview(d,[german],review,body,false)).toBe("full");
  });
  it.each(["译者尼采","书评作者尼采","作者小尼采","作者汉斯·尼采","作者尼采译","作者尼采评","作者并非尼采","《他书》的作者尼采"])("rejects %s",s=>{
    expect(relatedReview(d,[german],review,body.replace("作者尼采",s),false)).toBeUndefined();
  });
  it("requires a compatible author, not a shared last word",()=>{
    expect(relatedReview(d,[{...german,text:"汉斯·尼采"}],review,body,false)).toBeUndefined();
  });
  const surname={text:"亨利·林登",country:"英",fromMetadata:false};
  const by="我读了一本由英国著名作家——亨利林登创作的《雪中行者》。";
  it("binds a full joined name across the dash",()=>{
    expect(relatedReview("雪中行者",[surname],"读《雪中行者》有感",by+reading,false)).toBe("full");
  });
  it.each(["美国著名作家——亨利林登","英国作家——林登","英国作家——小亨利林登","英国译者——亨利林登","英国作家。亨利林登","英国作家——亨利林登翻译"])
    ("checks role and origin %s",s=>{
      expect(relatedReview("雪中行者",[surname],"读《雪中行者》有感",by.replace("英国著名作家——亨利林登",s)+reading,false)).toBeUndefined();
    });
});
describe("collections and attributed criticism",()=>{
  const title="奥斯卡·王尔德的童话艺术";
  const test=(head:string,body:string)=>relatedReview("王尔德童话",[collection],head,body,true);
  it("accepts sustained analysis across multiple tales",()=>{
    expect(test(title,serial)).toBe("alias");
    expect(test("童话与想象","王尔德写作了九篇童话。《青鸟》和《白云》。他的童话体现了艺术的力量。《青鸟:王尔德童话全集》(英)奥斯卡·王尔德 著 "+serial)).toBe("alias");
  });
  it.each(["《快乐王子》赏析","读〈快乐王子〉","作家简介","奥斯卡·王尔德的生平与童话","奥斯卡·王尔德的童话评分"])("excludes %s",head=>{
    expect(test(head,serial)).toBeUndefined();
  });
  it("allows mention of other critics without changing the writer's role",()=>{
    expect(test(title,"作家与评论家长期关注它的风格。"+serial)).toBe("alias");
    expect(test(title,"评论家奥斯卡·王尔德读了这些作品。"+serial)).toBeUndefined();
    expect(test(title,"这些故事由王尔德翻译。"+serial)).toBeUndefined();
  });
  it("does not count a repeated example twice",()=>{
    expect(test(title,serial.replace("河流","大树"))).toBeUndefined();
  });
  it("keeps bibliographic panels out even with reader comments",()=>{
    const card={title:"《小王子》书评",excerpt:"出版社 甲 ISBN 9781234567890 评分 ★★★★★ 书籍介绍 "+echo+reading};
    expect(assess(card,prince).genre.nonReviewTextSeen).toBe(true);
    expect(assess({...card,excerpt:card.excerpt.replace("书籍介绍","书中的介绍")},prince).genre.nonReviewTextSeen).toBe(false);
  });
  const cn={text:"甲乙",fromMetadata:false};
  it("checks identity for a study of versions",()=>{
    const essay="甲乙在《旧影》中选择内聚焦的叙述者。"+reading.repeat(2);
    expect(relatedReview("旧影",[cn],"论《旧影》的版本变迁",essay,true)).toBe("full");
    expect(relatedReview("旧影",[cn],"论《旧影》的版本变迁",essay,false)).toBeUndefined();
  });
  it("links the work explicitly to its writer's oeuvre",()=>{
    expect(relatedReview("旧影",[cn],"《旧影》的风格","在甲乙的长篇小说中，《旧影》是我最喜欢的一部。"+reading.repeat(2),true)).toBe("full");
  });
});

describe("full-name reading beyond named examples",()=>{
  const author={text:"莫里·艾文",country:"英",fromMetadata:false};
  const sentence="《北方的鸟》写出了迁徙者的困境。莫里艾文通过两个主人公的选择，揭示了自由的另一面。";
  const headline="莫里·艾文《北方的鸟》：归途";
  const check=(text:string)=>relatedReview("北方的鸟",[author],headline,text+reading.repeat(2),false);
  it("links a joined complete name to a single work",()=>{
    expect(check(sentence)).toBe("full");
  });
  it.each(["艾文","小莫里艾文","评论者莫里艾文","译者莫里艾文","莫里·艾文的评论者","并非莫里艾文"])("rejects weak or conflicting name %s",credit=>{
    expect(check(sentence.replace("莫里艾文",credit))).toBeUndefined();
  });
  it("does not borrow the verb from discussion of another book",()=>{
    expect(check(sentence.replace("困境","困境。《岸边》则走向另一端"))).toBeUndefined();
  });
});

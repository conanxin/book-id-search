import { describe, expect, it } from "vitest";
import { periodicalReading } from "./book-web-review-periodical.js";

const title="秋灯集", author="李川著";
const oldHeading="《秋灯集》〔批评与介绍〕";
const issue="原署:林晓。原载:1938年9月15日《晨报》(渝)。评介图书:李川著,云岸书局出版。";
const serial="李川的创作轨迹(三):灯下看人生——《秋灯集》的……";
const opening="试谈《秋灯集》的反讽修辞。且看《秋灯集》中常被遗忘的《回乡》一篇,看李川如何借雨声写离愁。";
const prose="读了这些杂文,我以为李川有意让叙述者退到角落,借灯芯忽明忽暗的变化来写人物的迟疑,与前文的急切形成鲜明对照。" +
  "《秋灯集》在描摹家乡风俗的时候也揭示了人们心中的隔膜,那些热络的询问恰是一种讽刺。最妙的是老人吹熄灯火时那一句再见,读者明白他早已无意挽留客人。" +
  "城市的喧闹与客厅的寂静互相照应,远处传来童年的歌谣,那是主人公唯一愿意停下脚步凝神倾听的声音。" +
  "相比早年的直白,这本《秋灯集》的叙事极为克制,只让读者从零星的对白里揣度每个人的心事。对于收尾的处理,我觉得这样的笔法更有余味。";
const close=prose.replaceAll("《秋灯集》","这本书");
const match=(h:string,b:string,a=author)=>periodicalReading(title,a,h,b);

describe("collection readings in periodicals",()=>{
  it("separates reviewer and author, tolerating a repeated headline",()=>{
    expect(match(oldHeading,oldHeading+" 图书馆。"+issue+prose)).toBe(true);
    expect(match(oldHeading,issue+prose,"林晓著")).toBe(false);
    expect(match(oldHeading,issue.replace("李川著","王河著")+prose)).toBe(false);
    expect(match(oldHeading,issue.replace("李川著","李川编著")+prose)).toBe(false);
  });
  it("requires a local critical argument after the issue record",()=>{
    expect(match(oldHeading,issue+"“"+prose+"”")).toBe(false);
    expect(match(oldHeading,issue+prose.replace("揭示","呈现").replace("讽刺","交流"))).toBe(false);
    expect(match(oldHeading,issue+prose.replaceAll("《秋灯集》","《夏夜集》"))).toBe(false);
  });
  it("links one named piece and its interpretation to the work",()=>{
    expect(match(serial,opening+close)).toBe(true);
    expect(match(serial,opening.replace("李川如何","陈岩如何")+close)).toBe(false);
    expect(match(serial,opening.replace("《回乡》","回乡")+close)).toBe(false);
    expect(match(serial,opening+"“"+close+"”")).toBe(false);
    expect(match("《秋灯集》事件与文学论争",opening+close)).toBe(false);
  });
  it.each(["李川编著","李川著；王霞著","李川等著","王霞著","李川主编"])("rejects %s",a=>{
    expect(match(serial,opening+close,a)).toBe(false);
    expect(match(oldHeading,issue+prose,a)).toBe(false);
  });
  it.each(["目录","书讯","书摘","内容简介","百科","购书","访谈"])("rejects %s wrappers",prefix=>{
    expect(match(serial,prefix+"。"+opening+close)).toBe(false);
    expect(match(oldHeading,prefix+"。"+issue+prose)).toBe(false);
  });
});

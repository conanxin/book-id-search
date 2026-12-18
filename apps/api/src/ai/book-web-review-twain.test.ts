import { describe, expect, it } from "vitest";
import { twainReading } from "./book-web-review-twain.js";

const novel = "哈克贝利·费恩历险记";
const author = "（美）马克·吐温著；王文译";
const variant = "哈克贝里·芬历险记";
const heading = "重读《" + variant + "》";
const credit = "马克·吐温的《" + variant + "》";
const reading = [
  "哈克的叙述看似毫无章法，却恰恰把河上的所见所闻连成了一部成长史。",
  "这部小说的价值在于让一个少年以他自己的话表达对成人世界的怀疑。",
  "岸上的人始终相信他们口中的法律，但哈克每次上岸看到的景象却让这些话变得可疑。",
  "在岸边小镇之间来回游移的木筏，给这两个本来无处容身的旅伴留出了一点独处的时间。",
  "我最喜欢的是两个人在木筏上争论的那些段落，有时候他们谈论的甚至只是星星的来历。",
  "哈克本以为自己能随便捉弄伙伴，直到看到他脸上的神情，才发觉这个玩笑有多么残酷。",
  "正是这些无关紧要的细节，使他最后撕掉那封信时的决定显得格外可信，也让我记住了他。"
].join("");
const check = (text: string, h = heading) => twainReading(novel, author, h, text);

describe("reading Huckleberry Finn across Chinese editions", () => {
  it.each(["哈克贝利·芬恩历险记", "哈克贝里·费恩历险记", "哈克貝利‧費恩曆險記", "哈克貝利費恩歷險記"])("recognizes %s only as a complete title", name => {
    const h = "重溫馬克‧吐溫的《" + name + "》";
    const body = h + "。馬克‧吐溫的《" + name.replace("‧", "**‧**") + "》" + reading;
    expect(check(body, h)).toBe(true);
    expect(check(body.replaceAll("》", "续集》"), h)).toBe(false);
  });
  it("requires both explicit work credits for a thematic heading", () => {
    const h = "南方文学的河流";
    const first = "《" + variant + "》是马克·吐温的代表作。";
    const second = "马克·吐温在《" + variant + "》中描写了河上生活。";
    expect(check(first + second + reading, h)).toBe(true);
    expect(check(second + reading, h)).toBe(false);
    expect(check(first + reading, h)).toBe(false);
  });
  it.each(["（英）马克·吐温著", "马克·吐温编", "马克·吐温译", "罗伯特·吐温著", "吐温著", "王某著；马克·吐温译"])("rejects catalog credit %s", name => {
    expect(twainReading(novel, name, heading, credit + reading)).toBe(false);
  });
  it.each(["引用马克·吐温的", "罗伯特·吐温的", "编者马克·吐温的", "同名小说，马克·吐温的", "不是马克·吐温的", "马克·吐温的《王子与贫儿》与"])("rejects unrelated attribution %s", prefix => {
    expect(check(prefix + "《" + variant + "》" + reading)).toBe(false);
  });
  it("requires independent analysis of this work outside quotations", () => {
    expect(check(credit + reading)).toBe(true);
    expect(check("他写道：“" + credit + reading + "”")).toBe(false);
    expect(check(credit + "。“" + reading + "”")).toBe(false);
    expect(check(credit + "只是题外话。《汤姆·索亚历险记》" + reading)).toBe(false);
    expect(check(credit + "哈克和吉姆沿河漂流。".repeat(40))).toBe(false);
    expect(twainReading("汤姆·索亚历险记", author, heading, credit + reading)).toBe(false);
  });
});

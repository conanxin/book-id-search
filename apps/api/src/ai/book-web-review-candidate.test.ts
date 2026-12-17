import { describe, expect, it } from "vitest";
import { assessBookReviewCandidate as assess, reviewSearchAuthor } from "./book-web-review-candidate.js";

const book = { title: "置身事内：中国政府与经济发展", author: "兰小欢著；其他人主编", isbn: "9787208171336" };
const source = { title: "读《置身事内》：书评", excerpt: "兰小欢的这部作品值得讨论。" };

describe("work, document cues and edition text remain separate", () => {
  it("accepts explicit main-title compatibility plus the author responsibility segment", () => {
    expect(assess(source, book)).toEqual({
      work: { titleForm: "main_title", authorTextSeen: true, titleAmbiguous: false },
      genre: { reviewTextSeen: true, nonReviewTextSeen: false },
      edition: { isbnText: "not_seen" }, eligible: true,
    });
  });
  it("does not treat the editor or translator as the author", () => {
    expect(assess({ ...source, excerpt: "其他人的作品。" }, book).eligible).toBe(false);
    expect(assess({ ...source, excerpt: "译者的作品。" }, { ...book, author: "兰小欢著；译者译" }).eligible).toBe(false);
  });
  it("does not equate different quoted full subtitles or different main titles", () => {
    expect(assess({ ...source, title: "《置身事内：另一部书》书评" }, book).eligible).toBe(false);
    expect(assess({ ...source, title: "《置身事外》书评" }, book).eligible).toBe(false);
  });
  it("requires an author when only the main title is compatible", () => {
    expect(assess({ ...source, excerpt: "ISBN:9787208171336。" }, book).eligible).toBe(false);
  });
  it("does not promote an ISBN in a different work's review", () => {
    const result = assess({ title: "《其他作品》书评", excerpt: "兰小欢。ISBN:9787208171336。" }, book);
    expect(result.edition.isbnText).toBe("matched");
    expect(result.work.titleForm).toBe("not_seen");
    expect(result.eligible).toBe(false);
  });
  it.each([
    ["target", "ISBN:9787208171336。", "matched"],
    ["mixed", "ISBN:9787208171336。ISBN:9787112124534。", "mixed"],
    ["other", "ISBN:9787112124534。", "other_only"],
    ["absent", "", "not_seen"],
  ])("keeps %s ISBN text distinct from a work candidate", (_name, isbn, expected) => {
    const result = assess({ ...source, excerpt: source.excerpt + isbn }, book);
    expect(result.eligible).toBe(true);
    expect(result.edition.isbnText).toBe(expected);
  });
  it("does not claim an edition when the catalog ISBN is unavailable", () => {
    const result = assess(source, { ...book, isbn: "" });
    expect(result.eligible).toBe(true);
    expect(result.edition.isbnText).toBe("unavailable");
  });
  it.each([
    ["《置身事内》书评目录与购买信息", "兰小欢 ISBN:9787208171336。"],
    ["访谈：关于《置身事内》的书评与写作", "兰小欢回答问题。"],
    ["《置身事内》书评", "兰小欢。加入购物车。"],
    ["《置身事内》书评", "兰小欢。不是第三方书评。"],
    ["《置身事内》《其他作品》书评", "兰小欢。"],
  ])("retains ambiguous/nonreview text for manual checking: %s", (title, excerpt) => {
    expect(assess({ title, excerpt }, book).eligible).toBe(false);
  });
  it("requires visible review cues rather than inferring genre from title/author/ISBN", () => {
    const result = assess({ title: "《置身事内》", excerpt: "兰小欢 ISBN:9787208171336。" }, book);
    expect(result.work.authorTextSeen).toBe(true);
    expect(result.genre.reviewTextSeen).toBe(false);
    expect(result.eligible).toBe(false);
  });
  it("supports traditional review words without claiming translated identity equivalence", () => {
    expect(assess({ title: "讀《置身事内》書評", excerpt: "兰小欢。" }, book).eligible).toBe(true);
    expect(assess({ title: "讀《置身事內》書評", excerpt: "蘭小歡。" }, book).eligible).toBe(false);
  });
  it("does not treat a longer Chinese title as the short target work", () => {
    expect(assess({ title: "置身事内续编 书评", excerpt: "兰小欢。" }, { ...book, title: "置身事内" }).eligible).toBe(false);
  });
});

describe("English evidence and cut boundaries", () => {
  const english = { title: "Seeing Like a State", author: "James C. Scott", isbn: "9780300078152" };
  it.each([
    ["SEEING LIKE A STATE: Book Review", "James C. Scott."],
    ["Seeing Like a State", "James C. Scott. Review by A Reader."],
  ])("accepts visible English review cues: %s", (title, excerpt) => {
    expect(assess({ title, excerpt }, english).eligible).toBe(true);
  });
  it("does not match a partial author or a title within another word", () => {
    expect(assess({ title: "Seeing Like a State: review", excerpt: "James C. Scotton." }, english).eligible).toBe(false);
    expect(assess({ title: "Seeing Like a Statesman: review", excerpt: "James C. Scott." }, english).eligible).toBe(false);
  });
  it("does not mistake the target title's Interview for the page genre", () => {
    expect(assess({ title: "Interview with the Vampire: a review", excerpt: "Anne Rice." },
      { title: "Interview with the Vampire", author: "Anne Rice", isbn: "" }).eligible).toBe(true);
  });
  it("does not use a review word inside the book title as a genre cue", () => {
    expect(assess({ title: "The Book Review", excerpt: "A Writer." },
      { title: "The Book Review", author: "A Writer", isbn: "" }).eligible).toBe(false);
  });
  it("does not accept customer reviews as independent commentary", () => {
    expect(assess({ title: english.title, excerpt: "James C. Scott. Customer reviews. Book review." }, english).eligible).toBe(false);
  });
  it("rejects a cut headline and does not complete an author at a cut excerpt end", () => {
    const text = { title: english.title + ": review", excerpt: english.author };
    expect(assess(text, english, { title: true }).eligible).toBe(false);
    expect(assess(text, english, { excerpt: true }).eligible).toBe(false);
    expect(assess({ ...text, excerpt: english.author + ". More text" }, english, { excerpt: true }).eligible).toBe(true);
  });
  it("uses exact field cuts and treats an unknown aggregate cut conservatively", () => {
    const text = { title: english.title + ": review", excerpt: english.author + ".", truncated: true };
    expect(assess(text, english).eligible).toBe(false);
    expect(assess(text, english, { title: false, excerpt: false }).eligible).toBe(true);
  });
  it("does not use a URL or mutate the source to invent evidence", () => {
    const text = { title: english.title, excerpt: "James C. Scott.", url: "https://reviews.example/book-review" };
    const before = JSON.stringify(text);
    expect(assess(text, english).eligible).toBe(false);
    expect(JSON.stringify(text)).toBe(before);
  });
});


describe("pre-freeze review counterexamples", () => {
  it.each(["读《置身事内 书评", "《另一本《置身事内》》书评", "置身事内》书评"])(
    "does not reinterpret ambiguous book brackets: %s", title => {
      expect(assess({ title, excerpt: "兰小欢。" }, book).eligible).toBe(false);
    });
  it("does not ignore a conflicting unquoted subtitle", () => {
    expect(assess({ title: "置身事内：另一部书 书评", excerpt: "兰小欢。" }, book).eligible).toBe(false);
  });
  it("does not complete a genre token at a cut excerpt end", () => {
    expect(assess({ title: "Seeing Like a State", excerpt: "James C. Scott. Book review" },
      { title: "Seeing Like a State", author: "James C. Scott", isbn: "" }, { excerpt: true }).eligible).toBe(false);
  });
  it.each(["主编：其他人", "译者：其他人", "Edited by Alice", "Translated by Alice"])(
    "does not promote a prefixed non-author role: %s", credit => {
      expect(assess({ ...source, excerpt: credit }, { ...book, author: "兰小欢著；" + credit }).eligible).toBe(false);
    });
  it("masks punctuation-equivalent book words before genre detection", () => {
    expect(assess({ title: "The Book—Review", excerpt: "A Writer." },
      { title: "The Book Review", author: "A Writer", isbn: "" }).eligible).toBe(false);
  });
});


describe("catalog language is not article genre", () => {
  const identity = { title: "梁思成", author: "林洙著；杨永生主编", isbn: "9787112124534" };
  it("does not turn a synopsis describing the book's commentary into a review cue", () => {
    const result = assess({ title: "梁思成", excerpt: "林洙。ISBN:9787112124534。本书对建筑作品及著作作出客观评述。" }, identity);
    expect(result.genre.reviewTextSeen).toBe(false);
    expect(result.eligible).toBe(false);
  });
  it("keeps a catalog's rating and inventory sections out of review candidates", () => {
    const result = assess({ title: "梁思成", excerpt: "林洙。ISBN:9787112124534。本书书评与口碑。好评率100%。库存信息。" }, identity);
    expect(result.genre.nonReviewTextSeen).toBe(true);
    expect(result.eligible).toBe(false);
  });
});

describe("catalog field boundaries remain comparison hints", () => {
  const imported = {
    title: "THE RIVER CITIES  TRADE AND POWER",
    author: "IN THE EARLY WORLD,ALICE MORGAN AND ROBERT J.REED,EXAMPLE UNIVERSITY PRESS,2011,",
    isbn: "9780300078152",
  };
  const article = { title: "The River Cities: Book Review", excerpt: "The River Cities by Alice Morgan and Robert J. Reed explores urban history." };
  it("uses an explicit catalog title separator and publisher/year author envelope", () => {
    const before = JSON.stringify(imported);
    expect(assess(article, imported)).toMatchObject({ eligible: true,
      work: { titleForm: "main_title", authorTextSeen: true } });
    expect(JSON.stringify(imported)).toBe(before);
  });
  it("normalizes initial spacing while requiring the complete joint author credit", () => {
    expect(assess({ ...article, excerpt: "The River Cities by Alice Morgan and Robert J.Reed. A detailed critique." }, imported).eligible).toBe(true);
    expect(assess({ ...article, excerpt: "Robert J. Reed. A detailed critique." }, imported).eligible).toBe(false);
    expect(assess({ ...article, excerpt: "Alice Morgan. A detailed critique." }, imported).eligible).toBe(false);
  });
  it("does not treat subtitle words, the publisher, or surnames as author identity", () => {
    for (const excerpt of ["In the early world.", "Example University Press.", "Morgan and Reed.", "Alice Morganson."]) {
      expect(assess({ ...article, excerpt }, imported).eligible).toBe(false);
    }
  });
  it.each([
    "IN THE EARLY WORLD,ALICE MORGAN,UNKNOWN LABEL,2011,",
    "IN THE EARLY WORLD,ALICE MORGAN,EXAMPLE UNIVERSITY PRESS,",
    "IN THE EARLY WORLD,ALICE MORGAN,EXAMPLE UNIVERSITY PRESS,unknown,",
    "IN THE EARLY WORLD,ALICE MORGAN,EXAMPLE UNIVERSITY PRESS,2011,EXTRA",
    "IN THE EARLY WORLD,THE MAKING OF HISTORY,EXAMPLE UNIVERSITY PRESS,2011,",
    "IN THE EARLY WORLD,ALICE MORGAN (EDITOR),EXAMPLE UNIVERSITY PRESS,2011,",
    "IN THE EARLY WORLD,EDITED BY ALICE MORGAN,EXAMPLE UNIVERSITY PRESS,2011,",
  ])("does not guess a person from an ambiguous or non-author envelope: %s", author => {
    expect(assess(article, { ...imported, author }).eligible).toBe(false);
  });
  it("does not split ordinary single-space titles into arbitrary prefixes", () => {
    expect(assess(article, { ...imported, title: "THE RIVER CITIES TRADE AND POWER" }).eligible).toBe(false);
  });
  it("keeps conflicting explicit subtitles and longer Chinese titles separate", () => {
    expect(assess({ ...article, title: "《The River Cities: A Different Story》Book Review" }, imported).eligible).toBe(false);
    const chinese = { title: "河城  商业与社会", author: "陈川著", isbn: "" };
    expect(assess({ title: "《河城》书评", excerpt: "陈川。" }, chinese).eligible).toBe(true);
    expect(assess({ title: "《河城续编》书评", excerpt: "陈川。" }, chinese).eligible).toBe(false);
  });
  it("does not let corrected identity bypass missing genre, commerce, or cut boundaries", () => {
    expect(assess({ ...article, title: "The River Cities" }, imported).eligible).toBe(false);
    expect(assess({ ...article, excerpt: "Alice Morgan and Robert J. Reed. Add to cart." }, imported).eligible).toBe(false);
    expect(assess(article, imported, { title: true }).eligible).toBe(false);
    expect(assess({ ...article, excerpt: "Alice Morgan and Robert J. Reed" }, imported, { excerpt: true }).eligible).toBe(false);
  });
  it("still needs the author for a main-title match even with the target ISBN", () => {
    expect(assess({ ...article, excerpt: "ISBN:9780300078152." }, imported).eligible).toBe(false);
  });
  it("does not treat places or subtitle fragments as authors merely because they occur", () => {
    const target = { title: "Urban Change  Society in Motion", author: "SOCIETY IN MOTION,ALICE WALKER,NEW YORK,EXAMPLE PRESS,2020,", isbn: "" };
    expect(assess({ title: "Urban Change: Review", excerpt: "Published in New York." }, target).eligible).toBe(false);
    expect(assess({ title: "Urban Change: Review", excerpt: "A review looking at old cities." },
      { ...target, author: "SOCIAL HISTORY,OLD CITIES,EXAMPLE PRESS,2020," }).eligible).toBe(false);
  });
  it("retains ambiguous comma-inverted surnames instead of dropping them", () => {
    const target = { title: "Urban Change  Society in Motion", author: "SOCIETY IN MOTION,DOE,JANE ANN,EXAMPLE PRESS,2020,", isbn: "" };
    expect(assess({ title: "Urban Change: Review", excerpt: "Urban Change by Jane Ann." }, target).eligible).toBe(false);
  });
  it.each(["Reviewed by", "Review by", "Article by", "Author:", "Published by", "Foreword by"])(
    "does not substitute page or non-author responsibility: %s", label => {
      expect(assess({ ...article, excerpt: "The River Cities. " + label + " Alice Morgan and Robert J. Reed." }, imported).eligible).toBe(false);
    });
  it("accepts a complete author possessive directly identifying the work", () => {
    expect(assess({ ...article, excerpt: "Alice Morgan and Robert J. Reed’s The River Cities examines urban change." }, imported).eligible).toBe(true);
  });
  it("does not shorten a spacing error into an article or a different longer title", () => {
    const target = { title: "THE  CITY AND ITS PEOPLE", author: "Alice Walker", isbn: "" };
    expect(assess({ title: "The Forest: Review", excerpt: "Alice Walker." }, target).eligible).toBe(false);
    expect(assess({ title: "Urban Change Continues: Review", excerpt: "Alice Walker." },
      { ...target, title: "Urban Change  Society in Motion" }).eligible).toBe(false);
  });
});

describe("page structure and explicit critical reasoning", () => {
  const target = { title: "海上交通史", author: "王海著", isbn: "" };
  const heading = "《海上交通史》书评";
  it.each([
    "王海。内容简介：航路与港口。作者简介。推荐理由。精彩书评。",
    "王海。內容簡介。作者簡介。編輯推薦。精彩書評。",
    "王海。精装 豆瓣评分 7.6 书评 3 图书简介 海洋交通。",
    "王海。电子书 评分:4.5 评分及书评 4.5 13个评分 给这本书评了 5.0。",
    "王海。作者简介。出版年 2005 装帧 平装。下载地址。读者留言。",
    "王海。Book description. About the author. Editorial reviews.",
    "王海。Paperback. 4.6 out of 5 stars. 205 ratings. Community reviews.",
  ])("blocks aggregated endorsements, downloads or ratings: %s", excerpt => {
    const result = assess({ title: heading, excerpt }, target);
    expect(result.genre).toEqual({ reviewTextSeen: true, nonReviewTextSeen: true });
    expect(result.eligible).toBe(false);
  });
  it.each([
    "王海的作者简介并未交代研究缘起。本文讨论他的论证。",
    "王海的书在我看来被低估了，评分 7.6 并不说明问题。",
    "王海在书中引用的推荐语本身也值得分析。",
    "王海。内容简介不完整，作者简介也有误。下文再评第三章史料。",
    "王海。书评 3 篇都没有回答我的疑问。",
  ])("does not veto an isolated mention in a review: %s", excerpt => {
    expect(assess({ title: heading, excerpt }, target).eligible).toBe(true);
  });
  const focused = { title: "重读海洋史与《海上交通史》", excerpt: "王海指出贸易的重要性。本书最大的局限在于对地方史料的使用未能解释沿岸港口的差异。" };
  it("accepts a completed critical argument tied to the full headline work and author", () => {
    expect(assess(focused, target)).toMatchObject({ eligible: true, genre: { reviewTextSeen: true } });
  });
  it.each([
    ["《海上交通史》", "王海。这本书的价值在于提出了很多新问题。"],
    ["《海上交通史》", "王海。本文介绍书中使用的史料和分析框架。"],
    ["《海上交通史》", "王海。本书最大的局限在于对档案史料的解释完全忽略了"],
    ["《海上交通史》", "王海。《另一部作品》的局限在于论证中忽略了港口的区域差异。"],
    ["《海上交通史》", "李山。本书的贡献在于运用史料解释了港口交通变迁。"],
    ["《海上交通史》", "王海。名人推荐语：“本书的贡献在于运用史料解释了港口交通变迁。”"],
    ["《海上交通史》", "王海。思考题：本书的贡献是什么，分析框架与其他著作有何差异？"],
    ["《海上交通史》访谈", focused.excerpt],
    ["《海上交通史》《航海日志》", focused.excerpt],
    ["从海上读中国", focused.excerpt],
  ])("does not promote incomplete or ambiguous assessment: %s %s", (title, excerpt) => {
    expect(assess({ title, excerpt }, target).eligible).toBe(false);
  });
  it("keeps the explicit critique path closed for main-title-only identity", () => {
    expect(assess(focused, { ...target, title: "海上交通史  港口与帆船" }).eligible).toBe(false);
  });
  it("does not let a copied publisher and year stand in for a missing author", () => {
    const author = ",Acme Publishing,Inc.,1970,";
    const result = assess({ title: "Review: An Island Story", excerpt: "An Island Story " + author },
      { title: "An Island Story", author, isbn: "" });
    expect(result.work.authorTextSeen).toBe(false);
    expect(result.eligible).toBe(false);
  });
  it.each(["（美）王海著", "(英) 王海 著", "作者：〔法〕王海著"])("compares an explicit country-tagged credit: %s", author => {
    expect(assess({ title: heading, excerpt: "王海围绕港口展开论述。" }, { ...target, author }).eligible).toBe(true);
  });
  it.each(["王海洋在文中提出另一种见解。", "译者：王海。", "王海译。", "书评人王海的看法。"])(
    "does not reduce another name or byline to a country-tagged author: %s", excerpt => {
      expect(assess({ title: heading, excerpt }, { ...target, author: "（英）王海著" }).eligible).toBe(false);
    });
  it.each(["（序）王海著", "（美）王海译", "（英）王海主编", "（编者）王海著", "（美）王海", "（美）王海、陈山著"])(
    "does not infer author responsibility from other labels or an incomplete joint credit: %s", author => {
      expect(assess({ title: heading, excerpt: "王海围绕港口展开论述。" }, { ...target, author }).eligible).toBe(false);
    });
});

describe("complete responsibility between the reading verb and quoted work", () => {
  const target = { title: "江南旧事", author: "（美）王海著", isbn: "" };
  it.each(["读王海《江南旧事》", "沿河行走——读王海《江南旧事》", "再读王海《江南旧事》", "評王海《江南旧事》"])(
    "accepts a focused by-name headline: %s", title => {
      expect(assess({ title, excerpt: "地方文献与口述相互印证。" }, target).eligible).toBe(true);
    });
  it.each(["荐读王海《江南旧事》", "速读王海《江南旧事》", "选读王海《江南旧事》", "读王海洋《江南旧事》",
    "读陈山《江南旧事》", "读王海《江南旧事续编》", "读王海《江南旧事》《水乡》", "读王海《江南旧事"])(
    "keeps a different verb, credit or work out: %s", title => {
      expect(assess({ title, excerpt: "王海的文字。" }, target).eligible).toBe(false);
    });
  it("never overrides a title cut or an endorsement collection", () => {
    const title = "读王海《江南旧事》";
    expect(assess({ title, excerpt: "王海。" }, target, { title: true }).eligible).toBe(false);
    expect(assess({ title, excerpt: "内容简介 作者简介 推荐理由。" }, target).eligible).toBe(false);
  });
});

describe("work discovery credits", () => {
  it.each([
    ["王国维著；孙晓云书", "王国维"], ["鲁迅著；陈漱渝校勘", "鲁迅"],
    ["（美）鲁思·本尼迪克特著；潘星汉译", "鲁思·本尼迪克特"],
    ["钱钟书", "钱钟书"], ["钱钟书著；杨绛著；李秋绘", "钱钟书；杨绛"],
    ["作者：钱钟书；张华校注", "钱钟书"], ["王海著；书法：李江", "王海"],
    ["蘇軾著；張華校訂；葉明書", "蘇軾"], ["张华点校；吴海主编", ""],
    ["Alice Hill; illustrated by Amy Green", "Alice Hill"],
    ["James C. Scott", "James C. Scott"], ["Jane Doe; John Smith", "Jane Doe；John Smith"],
    ["Alice Hill,Acme Press,2002,", "Alice Hill"], [",Acme Publishing,Inc.,1970,", ""],
    ["Publisher fragment,2004", ""], ["甲".repeat(301), ""], ["", ""],
  ])("uses complete work credits for %s", (catalog, expected) => {
    expect(reviewSearchAuthor(catalog)).toBe(expected);
  });
  it.each(["杜文校勘","林山书","王江书写","钱文绘","郑秋点校","安华注释","吴叶译","校订者主编"])(
    "does not anchor an otherwise unsupported review with %s", credit => {
      const result = assess({ title: "《河流史》书评", excerpt: credit + "，讨论沿江的城市。" },
        { title: "河流史", author: "周清著；" + credit, isbn: "" });
      expect(result.work.authorTextSeen).toBe(false);
      expect(result.eligible).toBe(false);
    });
  const translated = { title: "世界的边缘", author: "（美）莉亚·史密斯著；黄山译", isbn: "" };
  it("requires the full dotted author name and preserves the edition check", () => {
    const result = assess({ title: "《世界的边缘》书评", excerpt: "莉亚·史密斯的史料。ISBN 9787208171336" }, translated);
    expect(result.eligible).toBe(true);
    expect(result.edition.isbnText).toBe("unavailable");
  });
  it.each(["史密斯。","莉亚史密斯。","莉亚·史密斯·李。","安·莉亚·史密斯。","译者：莉亚·史密斯。","书评人：莉亚·史密斯。","黄山译。"])(
    "does not infer a dotted author from %s", excerpt => {
      expect(assess({ title: "《世界的边缘》书评", excerpt }, translated).eligible).toBe(false);
    });
});

describe("complete translated names in review evidence", () => {
  const target = { title: "河流史", author: "（英）莉亚·史密斯著；林川译", isbn: "" };
  const title = "《河流史》书评";
  it.each([
    "文化人类学家莉亚•史密斯在书中分析水路。", "莉亚・史密斯是这本书的作者。",
    "小说家莉亚 · 史密斯写道。", "莉亚 • 史密斯受历史学会的委托完成此书。",
    "莉亚･史密斯提出另一种解释。", "译者：林川。社会学家莉亚·史密斯所写的书。",
  ])("compares the complete credit in %s", excerpt => {
    expect(assess({ title, excerpt }, target).eligible).toBe(true);
  });
  it.each([
    "史密斯。", "莉雅•史密斯。", "莉亚 史密斯。", "莉亚.史密斯的书。",
    "安 ・ 莉亚•史密斯。", "莉亚・史密斯 • 林。", "莉亚•史密斯森。", "亚莉亚•史密斯。",
    "a莉亚•史密斯。", "莉亚•史密斯2。", "书评作者：莉亚•史密斯。",
    "译者 莉亚・史密斯。", "莉亚•史密斯 翻译。", "评论者：莉亚·史密斯。",
    "莉亚•史密斯译。", "撰文：莉亚•史密斯。", "林川。", "莉亚••史密斯。",
  ])("keeps incomplete, longer and non-author credits out: %s", excerpt => {
    expect(assess({ title, excerpt }, target).work.authorTextSeen).toBe(false);
  });
  it("rejects an artificial boundary at a cut but accepts a later unambiguous mention", () => {
    expect(assess({ title, excerpt: "莉亚•史密斯" }, target, { excerpt:true }).eligible).toBe(false);
    expect(assess({ title, excerpt: "安·莉亚·史密斯。作者莉亚•史密斯的作品。" }, target).eligible).toBe(true);
  });
  it("compares all components without changing lookup terms or weakening untagged names", () => {
    const book = { ...target, author:"莉亚•凯·史密斯著" };
    expect(reviewSearchAuthor(book.author)).toBe("莉亚•凯·史密斯");
    expect(assess({ title, excerpt:"莉亚·史密斯的作品。" }, book).eligible).toBe(false);
    expect(assess({ title, excerpt:"译者：莉亚•凯·史密斯。" }, book).eligible).toBe(false);
    expect(assess({ title:"重读莉亚·凯・史密斯《河流史》", excerpt:"沿途的港口。" }, book).eligible).toBe(true);
    expect(assess({ title:"荐读莉亚·凯・史密斯《河流史》", excerpt:"沿途的港口。" }, book).eligible).toBe(false);
    expect(assess({ title, excerpt:"莉亚·凯・史密斯的书。" }, { ...book,author:"（英）莉亚•凯·史密斯著" }).eligible).toBe(true);
  });
});

describe("focused reflections and literary analysis", () => {
  const book = { title:"海上交通史", author:"王海著", isbn:"" };
  const title = "《海上交通史》有感";
  const argument = "在我看来，本书的史料分析忽略了沿海的城市。";
  it.each([
    [title, "王海著。" + argument],
    ["从港口到内陆——《海上交通史》导读", "王海著。《海上交通史》的叙事结构体现在两条线索的反复交织。"],
    ["《海上交通史》赏析", "王海的作品。作者的论证值得商榷，未纳入沿线的商税记录。"],
  ])("accepts a completed, specific observation in %s", (title, excerpt) => {
    expect(assess({ title, excerpt }, book).eligible).toBe(true);
  });
  it.each([
    [title, "王海著。内容简介：" + argument], [title, "王海著。推荐语：" + argument],
    [title, "王海著。读者说：“" + argument + "”"], [title, "王海著。" + argument.slice(0,-1)],
    [title, "王海著。另一篇文章用了大量的史料。在我看来，本书很精彩。"],
    [title, "王海著。《另一部书》中作者的论证值得商榷。"],
    [title, "王海著。作者研究了海上交通史。"], [title, "另一位作者。" + argument],
    ["《海上交通史》有感范文", "王海著。" + argument], ["《海上交通史》导读", "王海著。目录和图表。"],
    ["《海上交通史》《城市史》有感", "王海著。" + argument], ["《海上交通史》有感", "王海著。加入购物车。" + argument],
  ])("keeps weak or conflicting evidence out: %s %s", (title, excerpt) => {
    expect(assess({ title, excerpt }, book).eligible).toBe(false);
  });
  it("requires an uncut, complete title", () => {
    const source = { title, excerpt:"王海著。" + argument };
    expect(assess(source, book, { title:true }).eligible).toBe(false);
    expect(assess(source, { ...book, title:"海上交通史：港口与商路" }).eligible).toBe(false);
  });
});

describe("work-bound shortened credits", () => {
  const book = { title:"雨季纪事", author:"（英）莉亚·史密斯著；黄山译", isbn:"" };
  it.each([
    ["重读史密斯《雨季纪事》","作品以语言的节奏展现季节。"],
    ["札记——读史密斯的《雨季纪事》","正文。"],
    ["《雨季纪事》书评","英国小说家史密斯的长篇小说《雨季纪事》写出了童年的回忆。"],
    ["《雨季纪事》书评","作者：史密斯 《雨季纪事》于去年再版。"],
    ["《雨季纪事》读后感","《雨季纪事》的作者史密斯在书中描绘河谷。"],
  ])("recognizes a directly credited short form in %s", (title,excerpt)=>{
    expect(assess({title,excerpt},book).eligible).toBe(true);
  });
  it.each([
    "史密斯曾经到访。","《雨季纪事》留给我的印象很深。史密斯称赞本书。",
    "作家小史密斯的《雨季纪事》。","作者：安·史密斯《雨季纪事》。","作家史密斯的《别的作品》。",
    "作者史密斯《雨季纪事：续篇》。","译者：史密斯《雨季纪事》。","撰文：史密斯《雨季纪事》。",
    "《雨季纪事》的作者史密斯森。","《雨季纪事》译者史密斯。","书评作者：史密斯《雨季纪事》。",
    "史密斯《雨季纪事》译本。","书评人：史密斯的《雨季纪事》。",
  ])("rejects incidental and conflicting credits: %s", excerpt=>{
    expect(assess({title:"《雨季纪事》书评",excerpt},book).eligible).toBe(false);
  });
  it("requires a unique explicit credit, the full headline and intact fields",()=>{
    const s={title:"读史密斯《雨季纪事》", excerpt:"细读。"};
    for (const author of ["莉亚·史密斯", "（英）莉亚·史密斯译", "（英）莉亚·史密斯著；李山著"]) {
      expect(assess(s,{...book,author}).eligible).toBe(false);
    }
    expect(assess(s,{...book,title:"雨季纪事：笔记"}).eligible).toBe(false);
    expect(assess(s,book,{title:true}).eligible).toBe(false);
    expect(assess({...s,title:"读史密斯《雨季纪事》《海岛行》"},book).eligible).toBe(false);
    expect(assess({...s,title:"荐读史密斯《雨季纪事》"},book).eligible).toBe(false);
    expect(assess({...s,title:"读沈从文的《雨季纪事》"},{...book,author:"沈从文著"}).eligible).toBe(true);
  });
  it("keeps the discovery credit intact for additional explicit country forms",()=>{
    const author="（哥伦比亚）莉亚·史密斯著";
    expect(reviewSearchAuthor(author)).toBe("(哥伦比亚)莉亚·史密斯");
    expect(assess({title:"读史密斯《雨季纪事》",excerpt:"评论。"}, {...book,author}).eligible).toBe(true);
  });
});

describe("work-focused research and compilations", () => {
  const book = { title:"河谷",author:"王海著",isbn:"" };
  const argument = "王海写道。《河谷》的悲剧根源在于两种文化的冲突，体现了人物的选择。";
  it.each(["论《河谷》的时空安排","从《河谷》看时代变迁","李山：乡土文学——浅论《河谷》的形象",
    "王海《河谷》的人物形象探析","《河谷》的历史意蕴"])("keeps critical writing with a complete argument: %s",title=>{
    expect(assess({title,excerpt:argument},book).eligible).toBe(true);
  });
  it.each([
    ["我又翻开《河谷》。这本书的叙事有很多值得研究之处",argument],
    ["《河谷》的悲剧形象","全文概述："+argument],
    ["论《河谷》","王海著。本书主要讨论当地历史。"], ["《河谷》研究","王海著。参考文献：" + argument],
    ["《河谷》研究","王海著。《山谷》的悲剧根源在于两种文化的冲突，体现了人物的选择。"],
    ["论《河谷》","王海著。作者的历史观表现为对地方史料的选择"], ["论《河谷》教案",argument],
    ["论《河谷》","内容简介：" + argument],["论《河谷》","本书的悲剧根源在于两种文化的剧烈冲突。"],
    ["论《河谷》《山谷》",argument], ["《河谷》书评锦集",argument], ["《河谷》读后感通用16篇",argument],
    ["《河谷》读后感",argument+" 《河谷》优秀读后感 篇5 本文。 《河谷》优秀读后感 篇6 笔记。"],
    ["《河谷》读后感",argument+" 《河谷》读后感(一)：分析。 《河谷》读后感(二)：讨论。"],
  ])("rejects a weak cue or essay collection: %s", (title,excerpt)=>{
    expect(assess({title,excerpt},book).eligible).toBe(false);
  });
  it.each(["《河谷》读后感(一)","《河谷》读后感 篇2","《河谷》书评"])("keeps a single installment: %s",title=>{
    expect(assess({title,excerpt:title+"。"+argument},book).eligible).toBe(true);
  });
});

describe("specific work attribution in translated review prose", () => {
  const book = { title:"群体心理学", author:"（法）居斯塔夫·勒庞著；陈文译", isbn:"" };
  const title = "《群体心理学》书评";
  it.each([
    "翻开勒庞的《群体心理学》，我看到新的问题。",
    "法国心理学家古斯塔夫·勒庞的《群体心理学》是一本名著。",
    "《群体心理学》是法国社会心理学家古斯塔夫·勒庞的一本著作。",
    "重读古斯塔夫.勒庞所著《群体心理学》。",
  ])("uses the adjacent credit only: %s", excerpt=>{
    expect(assess({ title,excerpt },book).eligible).toBe(true);
    expect(reviewSearchAuthor(book.author)).toBe("居斯塔夫·勒庞");
  });
  it.each([
    "古斯塔夫·勒庞曾写过一本书。","《群体心理学》的书评作者：古斯塔夫·勒庞。",
    "翻开古斯塔夫·勒庞的《别的书》。","翻开古斯塔夫·勒庞的《群体心理学：续篇》。",
    "评论者：古斯塔夫·勒庞的《群体心理学》。","译者：古斯塔夫·勒庞的《群体心理学》。",
    "翻开古斯塔夫·勒庞的《群体心理学》译本。","作家古斯塔夫·勒庞森的《群体心理学》。",
    "作家安·古斯塔夫·勒庞的《群体心理学》。","作家古斯塔夫·另一个人的《群体心理学》。",
    "作家加斯塔夫·勒庞的《群体心理学》。","《群体心理学》不是古斯塔夫·勒庞的著作。",
    "《群体心理学》是古斯塔夫·勒庞的译作。","《群体心理学》由勒庞点评。",
    "翻开勒庞森的《群体心理学》。","书评人勒庞在本书中指出了错误。"
  ])("does not infer a credit: %s", excerpt=>expect(assess({title,excerpt},book).eligible).toBe(false));
  it("rejects multiple writers, cuts and shortened titles",()=>{
    const s={title,excerpt:"作家古斯塔夫·勒庞的《群体心理学》。"};
    for (const author of ["居斯塔夫·勒庞著","（法）居斯塔夫·勒庞著；陈文著","（法）居斯塔夫·亚·勒庞著"])
      expect(assess(s,{...book,author}).eligible).toBe(false);
    expect(assess(s,book,{title:true}).eligible).toBe(false);
    expect(assess(s,{...book,title:"群体心理学：社会与时代"}).eligible).toBe(false);
  });
});

describe("literary and thesis evidence with competing page types", () => {
  const book = { title:"河谷", author:"王海著", isbn:"" };
  const title = "《河谷》文本冲突";
  const claim = "本文以《河谷》的父子矛盾为切入口，挖掘王海在描写亲情时的反讽手法。";
  const abstract = "硕士学位论文 关键词 文学 王海 摘要 ";
  it.each([
    [title,abstract + claim],
    ["文学争鸣｜也谈《河谷》的结局","王海的小说。对两位人物的描写，体现出作者对离乡生活的思考。"],
    ["理解文学价值——以《河谷》为例","王海著。《河谷》不仅写出了人物性格的矛盾，也展现出时代的冲突。"],
    ["《河谷》与王海的写作","《河谷》不仅反映了王海对故乡的怀念，更展现了人物的苦闷。"],
    ["《河谷》读后散记","王海著。这本书的标题有迷惑人的局限性，但内里饱含温情。"],
    ["《河谷》","王海的《河谷》，我以为只是一段回忆，细读过后才看见对人物的深刻剖析。"]
  ])("accepts a specific reading in %s", (title,excerpt)=>expect(assess({title,excerpt},book).eligible).toBe(true));
  it.each([
    abstract, abstract + claim.slice(0,-1), abstract + claim.replace("河谷","深山"),
    abstract + "本文旨在探讨《河谷》的人物。",abstract + "参考文献：" + claim,
    abstract + "本文拟揭示《河谷》中的亲情冲突和人物形象。",
    abstract + "本文的关键词是《河谷》、文本和人物。", abstract + "思考题：" + claim,
    "记者采访王海。" + abstract + claim,"开题报告 " + abstract + claim,
    "内容简介：" + abstract + claim,"课程大纲 " + abstract + claim,
    "王海著。《河谷》里有令人难忘的人物。","王海著。《深山》的人物命运反映乡村的变化。"
  ])("rejects ungrounded and competing prose: %s",excerpt=>expect(assess({title,excerpt},book).eligible).toBe(false));
  it.each(["商品评论(2条)","商品编号 001","立即购买","限时抢购","扫码购书","到手价 18 元","接受本报记者采访",
    "记者问：","专访实录","课程大纲","教学课件"])("blocks explicit competing intent even with a review heading: %s", marker=>{
    expect(assess({title:"《河谷》书评",excerpt:"王海著。"+marker+"。"+claim},book).eligible).toBe(false);
  });
});

describe("paired titles and bounded critical reading", () => {
  const jane = { ...book, title: "傲慢与偏见", author: "（英）简·奥斯丁著" };
  const orwell = { ...book, title: "一九八四", author: "（英）乔治·奥威尔著" };
  const essay = "这部小说通过变换叙事视角，揭示了每个叙述者心中难以承认的偏见。";
  it.each(["简·奥斯汀的《傲慢与偏见》", "简奥斯汀的名著《傲慢与偏见》", "《傲慢与偏见》是简·奥斯汀的作品"])("links full alternate credits %s", excerpt => {
    expect(assess({ title: "《傲慢与偏见》读后感", excerpt }, jane).eligible).toBe(true);
  });
  it("requires a full credit on an alternate title and keeps query spelling", () => {
    const title = "Pride and Prejudice by Jane Austen";
    const excerpt = "I found the novel particularly effective in its use of irony to expose social prejudice.";
    const result = assess({ title, excerpt }, jane);
    expect(result.work.titleForm).toBe("alias");
    expect(result.eligible).toBe(true);
    expect(reviewSearchAuthor(jane.author)).toBe("简·奥斯丁");
    expect(assess({ title: "《1984》书评", excerpt: "乔治·奥威尔的《1984》。" }, orwell).eligible).toBe(true);
    expect(assess({ title: "Book review: 1984 by George Orwell", excerpt }, orwell).eligible).toBe(true);
    expect(assess({ title: "1984 by George Orwell", excerpt }, orwell).eligible).toBe(true);
    expect(assess({ title: "书评《傲慢与偏见》", excerpt: "Pride and Prejudice by Jane Austen" },
      { ...jane, title:"Pride and Prejudice", author:"Jane Austen" }).eligible).toBe(false);
    expect(assess({ title: "书评《傲慢与偏见》", excerpt: "简·奥斯汀的《傲慢与偏见》。" },
      { ...jane, title:"Pride and Prejudice", author:"Jane Austen" }).eligible).toBe(true);
    expect(assess({ title, excerpt }, jane, { title:true }).eligible).toBe(false);
  });
  it.each([
    ["Pride and Prejudice by Janet Austen", "Book review by Jane Austen."],
    ["Pride and Prejudice", "Review by Jane Austen. ISBN 9787208171336"],
    ["Pride and Prejudice by Jane Austen Smith", "Book review."],
    ["Pride and Prejudice by Jane Austen — film review", "Book review."],
    ["《傲慢与偏见》书评", "译者：简·奥斯汀的《傲慢与偏见》。"],
    ["《傲慢与偏见》书评", "书评人简·奥斯汀的《傲慢与偏见》。"],
    ["《傲慢与偏见》读后感", "简·奥斯汀的《傲慢与偏见》。 篇1 文字 篇2 文字"],
    ["《傲慢与偏见》和《别书》书评", "简·奥斯汀的《傲慢与偏见》。"],
  ])("rejects unrelated or mixed credits %s %s", (title, excerpt) => {
    expect(assess({title, excerpt}, jane).eligible).toBe(false);
  });
  it.each(["（英）简·奥斯丁译", "（英）简·奥斯丁著；白雪著", "（英）简·奥斯丁编著", "（英）简·奥斯汀主编"])("rejects role %s", author => {
    expect(assess({ title:"Pride and Prejudice by Jane Austen", excerpt:"Book review." }, { ...jane, author }).eligible).toBe(false);
  });
  it("requires both languages and a writing credit for a parenthetical alias", () => {
    const title = "《1984》的讽喻";
    const excerpt = "奥威尔(George Orwell)所描写的政治寓言《1984》，今天读来依然令人深思。";
    expect(assess({ title, excerpt }, orwell).eligible).toBe(true);
    for (const changed of [excerpt.replace("描写", "翻译"), excerpt.replace("George", "James"), "译者：" + excerpt]) {
      expect(assess({title, excerpt: changed}, orwell).eligible).toBe(false);
    }
    expect(assess({title:"Review from 1984",excerpt:"George Orwell."},{...orwell,title:"1984"}).eligible).toBe(false);
  });
  it.each(["《傲慢与偏见》读后感1500字 篇1 ", "文章".repeat(50) + "《傲慢与偏见》的读后感 篇7 "])("blocks mixed templates %#", prefix => {
    expect(assess({ title:"《傲慢与偏见》读后感", excerpt:prefix + "简·奥斯汀的《傲慢与偏见》。" },jane).eligible).toBe(false);
  });
  it("does not infer work identity from a year", () => {
    expect(assess({ title:"Book review from 1984 by George Orwell", excerpt:"1984 by George Orwell." }, orwell).eligible).toBe(false);
  });
  const novel = { ...book, title:"河谷纪事", author:"（英）莉亚·史密斯原著" };
  const heading = "《河谷纪事》中的距离";
  it.each(["史密斯在《河谷纪事》中描写了河谷。", "史密斯笔下的河谷。史密斯通过人物讲述往事。"])("requires writer context %s", credit => {
    expect(assess({title:heading, excerpt: credit + essay}, novel).eligible).toBe(true);
  });
  it.each(["小史密斯在书中写道。", "史密斯认为。史密斯认为。", "译者：史密斯在本书中写道。", "史密斯在《别的书》中写道。", "史密斯曾到访这里。"])("ignores %s", credit => {
    expect(assess({title:heading, excerpt: credit + essay}, novel).eligible).toBe(false);
  });
  it.each(["这部小说写了三个人物，故事从春天一直讲到冬天。", "作者的叙事方式揭示了一个事实", "教学目标。" + essay, "编辑推荐。" + essay, "“" + essay + "”", "这部小说的叙事很特别。揭示了人性的复杂。", "《别的书》。" + essay])("insists on one grounded claim %s", text => {
    expect(assess({title:heading, excerpt:"作者：莉亚·史密斯。" + text}, novel).eligible).toBe(false);
  });
});

describe("explicit original writer with a long transliterated surname", () => {
  const work={title:"钢铁是怎样炼成的",author:"（苏联）尼·奥斯特洛夫斯基原著；武雪娜改写；刘振君绘画",isbn:""};
  const title="《钢铁是怎样炼成的》读后感";
  const review=(excerpt:string, author=work.author, heading=title)=>assess({title:heading,excerpt},{...work,author});
  it.each([
    "作者是前苏联著名作家尼古拉奥斯特洛夫斯基，主人翁是保尔。",
    "本书作者：尼古拉·奥斯特洛夫斯基。他笔下的铁路与风雪令人难忘。",
    "作家如何写出这段经历？作者奥斯特洛夫斯基称得上是现实的保尔。",
    "本书的作者是奥斯特洛夫斯基。他让人物有了血肉。",
    "《钢铁是怎样炼成的》的作者尼古拉・奥斯特洛夫斯基在文中刻画了一代青年。",
  ])("recognizes a bounded writer credit %#",excerpt=>{
    expect(review(excerpt)).toMatchObject({work:{authorTextSeen:true},eligible:true});
  });
  it("uses the paired short form for a full catalog name, without changing discovery",()=>{
    expect(review("本书作者是尼·奥斯特洛夫斯基。","（苏联）尼古拉·奥斯特洛夫斯基著").eligible).toBe(true);
    expect(reviewSearchAuthor(work.author)).toBe("(苏联)尼·奥斯特洛夫斯基原；武雪娜改写");
  });
  it("can use a long surname in a direct author statement with another catalog record",()=>{
    expect(assess({title:"《远方的海岸》书评",excerpt:"本书作者是彼得洛夫。他将回忆分成三个篇章。"},
      {title:"远方的海岸",author:"（俄）安东·彼得洛夫著",isbn:""}).eligible).toBe(true);
  });
  it.each([
    "作者是尼基塔·奥斯特洛夫斯基。","作者是亚历山大·奥斯特洛夫斯基。",
    "译者：尼古拉·奥斯特洛夫斯基。","书评作者奥斯特洛夫斯基称得上是出色的读者。",
    "作者奥斯特洛夫斯基译本很流畅。","作者奥斯特洛夫斯基先生翻译了本书。",
    "编者说，作者另有其人。","参考文献：本书作者是奥斯特洛夫斯基。",
    "这部小说让人想起《另一部》。作者是奥斯特洛夫斯基。",
    "本书作者是奥斯特洛夫斯基诺夫。","本书作者是奥斯特洛夫斯基·尼古拉。",
    "奥斯特洛夫斯基不知道结局。","有人说作者是奥斯特洛夫斯基。","原作者并非奥斯特洛夫斯基。",
    "作者：亚历山大·奥斯特洛夫斯基。作者奥斯特洛夫斯基称得上是现实的保尔。",
    "作者：亚历山大奥斯特洛夫斯基。作者奥斯特洛夫斯基称得上是现实的保尔。",
    "作者是奥斯特洛夫斯基？当然不是。",
  ])("does not borrow surnames, alternative given names or other responsibilities %#",excerpt=>{
    expect(review(excerpt).eligible).toBe(false);
  });
  it("does not expand an unverified initial or a different work",()=>{
    const excerpt="作者是尼古拉·奥斯特洛夫斯基。";
    expect(review(excerpt,"（俄）亚·奥斯特洛夫斯基著").eligible).toBe(false);
    expect(assess({title:"《另外一本》读后感",excerpt},{...work,title:"另外一本"}).eligible).toBe(false);
  });
  it("requires a complete, single title, one writer and a complete credit",()=>{
    const excerpt="本书作者是奥斯特洛夫斯基。";
    expect(review(excerpt,work.author,"钢铁是怎样炼成的读后感").eligible).toBe(false);
    expect(review(excerpt,work.author,title+" 亚历山大·奥斯特洛夫斯基").eligible).toBe(false);
    expect(review(excerpt,work.author,title+"与《另一部》").eligible).toBe(false);
    expect(review(excerpt,work.author+"；王东著").eligible).toBe(false);
    expect(assess({title,excerpt:excerpt.slice(0,-1)},work,{excerpt:true}).eligible).toBe(false);
    expect(assess({title,excerpt},work,{title:true}).eligible).toBe(false);
  });
});

describe("commerce and guide entries versus criticism",()=>{
  const novel={title:"复活",author:"（俄罗斯）托尔斯泰原著；孙如意改写",isbn:"9787530154045"};
  const examine=(title:string,excerpt:string)=>assess({title,excerpt:"托尔斯泰的《复活》书评。"+excerpt},novel);
  it.each([
    ["包邮成长文库：复活（青少版）","出版社：某社 图文详情 ISBN:9787530154045 装帧：平装 开本：16开"],
    ["《复活》书评 免邮","出版社：甲社 ISBN:9787530154045 页数：168 开本：16开"],
    ["《复活》书评","出版社：甲社 图书品相说明 图文详情 ISBN:9787530154045 装帧：精装 页数：200"],
    ["复活/经典阅读解读点评","导读与教学应用 该书包含解读内容。概述图册 词条统计 最近更新"],
    ["《复活》导读版 书评","【书名】复活 【作者】托尔斯泰 词条统计 最近更新"],
  ])("excludes an edition or listing with multiple markers %#",(title,text)=>{
    expect(examine(title,text)).toMatchObject({genre:{nonReviewTextSeen:true},eligible:false});
  });
  it.each([
    ["《复活》书评","我买的是包邮本。ISBN:9787530154045。主人公的转变令人信服。"],
    ["《复活》的导读与教学应用 书评","导读版的编排忽略了小说的宗教背景，人物转变显得突兀。"],
    ["《复活》书评","出版社：某社 ISBN:9787530154045 装帧：精装 页数：240。这个版本值得细读。"],
    ["包邮时代重读《复活》书评","我用一件包邮的商品引出这段往事。"],
    ["《复活》书评","词条统计并不能解释小说中良知的觉醒。"],
  ])("retains real criticism with incidental metadata %#",(title,text)=>{
    expect(examine(title,text).eligible).toBe(true);
  });
});

describe("P19 writer, critic and return to a work", () => {
  const novel = { title:"白痴",author:"（俄罗斯）费奥多尔·陀斯妥耶夫斯基著；耿济之译",isbn:"" };
  const don = { title:"静静的顿河",author:"（苏联）米哈依尔·肖洛霍夫著",isbn:"" };
  const bell = { title:"丧钟为谁而鸣",author:"（美）欧内斯特·海明威著",isbn:"" };
  const read = (book:typeof novel, excerpt:string, title="读《"+book.title+"》") => assess({title,excerpt},book);
  const critique = "《丧钟为谁而鸣》这本书中，故事从人物的沉默开始。海明威在这里用寥寥几笔的描写，却让读者看清人物复杂的心理。";
  const comparison = "《乱世佳人》中也写了战争与爱情。";
  const essay = "阅读《白痴》让我思考作者对幸福的理解。这个观点也遭到了鲁迅的批判。";

  it("binds a documented alternate surname to creative action", () => {
    const e="陀思妥耶夫斯基在创作《白痴》时，试图探讨理想与现实的冲突。";
    expect(read(novel,e,"从《白痴》看人物的命运").eligible).toBe(true);
    expect(read({...novel,author:"（日）坂口安吾著"},e).eligible).toBe(false);
    expect(read({...novel,author:"（俄）米哈伊尔·陀思妥耶夫斯基著"},e).eligible).toBe(false);
    expect(read(novel,e.replace("思","绥")).eligible).toBe(false);
  });
  it("links the English work only with a full author credit", () => {
    const title="Book Review: The Idiot by Fyodor Dostoevsky";
    expect(read(novel,"A discussion of the novel.",title).eligible).toBe(true);
    expect(read(novel,"A discussion of the novel.",title.replace("Fyodor ","")).eligible).toBe(false);
    expect(read({...novel,author:"（日）坂口安吾著"},"A discussion of the novel.",title).eligible).toBe(false);
  });
  it("uses two independent narrative cues", () => {
    expect(read(don,"肖洛霍夫以笔墨写下时代。肖洛霍夫的文字带着悲悯。").eligible).toBe(true);
    expect(read(don,"作为作家，肖洛霍夫深知其中的分寸。到小说结尾，肖洛霍夫让他独自离去。").eligible).toBe(true);
    expect(read(don,"肖洛霍夫写出了《静静的顿河》。").eligible).toBe(true);
  });
  it.each(["肖洛霍夫的文字值得研究。","译者肖洛霍夫的文字流畅。肖洛霍夫的笔触优美。",
    "肖洛霍夫的文字引人深思。肖洛霍夫的文字来自《另一部》。","作者：伊万肖洛霍夫。肖洛霍夫以笔墨写下时代。肖洛霍夫的叙事出色。",
    "肖洛霍夫的文字动人。作者：伊万·肖洛霍夫。肖洛霍夫的文字准确。",
    "《他的故事》中肖洛霍夫写出了《另一部》。","参考文献：肖洛霍夫写出了《静静的顿河》。"])("does not borrow ambiguous credits %#", e => {
    expect(read(don,e).eligible).toBe(false);
  });
  it("binds the critic's argument to the return after a comparison",()=>{
    expect(read(bell,comparison+critique,"《丧钟为谁而鸣》读书分享").eligible).toBe(true);
    expect(read(bell,comparison+critique.replace("却让读者看清人物复杂的心理","描写了两个主人公"),"《丧钟为谁而鸣》读书分享").eligible).toBe(false);
  });
  it.each([comparison+critique.replace("丧钟为谁而鸣","别的书"),critique.replace("海明威","译者海明威"),
    critique.replace("海明威","小约翰·海明威"),critique.replace("海明威","《另一部》里，海明威"),
    critique.replace("《丧钟为谁而鸣》",""),"参考文献："+critique,critique.replace("海明威","评论者海明威"),critique.slice(0,-1)])("requires intact local authorship evidence %#", e=>{
    expect(read(bell,e,"《丧钟为谁而鸣》读书分享").eligible).toBe(false);
  });
  it.each(["遭到了鲁迅的批判","受到鲁迅的批评","遭受过鲁迅的质疑","受到鲁迅的反驳"])("excludes critic-only mentions %s", phrase=>{
    const wrong = {...novel,author:"鲁迅著"};
    expect(read(wrong,essay.replace("遭到了鲁迅的批判",phrase)).eligible).toBe(false);
  });
  it("keeps a separately credited writer even when also named as critic",()=>{
    const actual={...novel,title:"故乡",author:"鲁迅著"};
    expect(read(actual,"鲁迅的《故乡》将过去与现在并置。旧礼教受到鲁迅的批判。").eligible).toBe(true);
  });
  it("preserves the known author's two full transliterations", () => {
    for (const surname of ["陀斯妥耶夫斯基", "陀思妥耶夫斯基"]) {
      const claim = "费奥多尔·" + surname + "在创作《白痴》时，试图探讨理想与现实的冲突。";
      expect(read(novel, claim, "从《白痴》看人物的命运").eligible).toBe(true);
    }
  });
  it("counts a repeated predicate only once across spelling variants", () => {
    const first = "陀斯妥耶夫斯基的文字值得研究。";
    expect(read(novel, first + "陀思妥耶夫斯基的文字值得细读。").eligible).toBe(false);
    expect(read(novel, first + "陀思妥耶夫斯基的笔触令人难忘。").eligible).toBe(true);
  });
  it("applies the established namesake restriction to narrative evidence", () => {
    const steel = { title:"钢铁是怎样炼成的", author:"（俄）亚历山大·奥斯特洛夫斯基著", isbn:"" };
    const claim = "奥斯特洛夫斯基写出了《钢铁是怎样炼成的》。";
    expect(read(steel, claim).eligible).toBe(false);
    expect(read({...steel,author:"（苏）尼·奥斯特洛夫斯基著"}, claim).eligible).toBe(true);
  });
  it.each(["即伊万肖洛霍夫。", "即伊万·肖洛霍夫。", "全名是伊万肖洛霍夫。"])(
    "rejects a contrary name after a direct claim %s", detail => {
      expect(read(don, "肖洛霍夫写出了《静静的顿河》，" + detail).eligible).toBe(false);
    });
  it.each([
    ["《白痴》教案与练习题", "。"], ["《白痴》练习题", "。"],
    ["从《白痴》看人物的命运", "？"], ["从《白痴》看人物的命运", ""],
    ["从《白痴》看人物的命运", "……"], ["从《白痴》看人物的命运", "吗？"],
  ])("requires an assertion in a critical context %#", (title, end) => {
    const claim = "陀思妥耶夫斯基在创作《白痴》时，试图探讨理想与现实的冲突";
    expect(read(novel, claim + end, title).eligible).toBe(false);
  });
  it.each(["这一观点遭到了鲁迅的严厉批判。", "鲁迅批判了这种主张。", "鲁迅曾公开质疑这一说法。"])(
    "does not promote a sole critic to author %s", sentence => {
      const credit = { ...novel, author:"鲁迅著" };
      expect(read(credit, sentence).eligible).toBe(false);
      expect(read(credit, "鲁迅的《白痴》是一个假设的测试书名。" + sentence).eligible).toBe(true);
    });
});

describe("P20 work and author in context", () => {
  const mother = { title: "母亲", author: "（俄）高尔基著；张三译", isbn: "" };
  const demons = { title: "群魔", author: "（俄）费·陀思妥耶夫斯基著", isbn: "" };
  const arms = { title: "永别了，武器", author: "（美）欧内斯特·海明威著；某某注译", isbn: "" };
  const three = { title: "三个火枪手", author: "（法）亚历山大·大仲马著", isbn: "" };
  const read = (b: typeof mother, excerpt: string, title = "读《" + b.title + "》有感") =>
    assess({title, excerpt}, b).eligible;
  const lead = "《母亲》从家庭出发，探究人物的命运。";
  const character = "高尔基塑造的母亲尼洛夫娜，改变了传统的家庭角色。";
  const citation = "借用鲁迅《中国人失掉自信力了吗》的话来分析这篇小说。";
  const likeness = "他近似鲁迅笔下的看客，有典型的时代印记。";
  const wrong = {...mother, author: "鲁迅著"};
  it("accepts an author shaping a character alongside a separate critic", () => {
    expect(read(mother, lead + character + citation + likeness)).toBe(true);
    expect(read(wrong, lead + character + citation + likeness)).toBe(false);
  });
  it.each([citation, likeness, citation + likeness, "引用鲁迅的《故乡》。类似鲁迅笔下的人物。", "援引鲁迅《药》，也受到鲁迅的批评。"])(
    "does not infer authorship from allusions %#", e => {
      expect(read(wrong, lead + e)).toBe(false);
      expect(read(wrong, "鲁迅的《母亲》写到了社会变迁。" + e)).toBe(true);
    });
  it("does not mask a direct reference to the target itself", () => {
    const actual = {...wrong, title: "故乡"};
    expect(read(actual, "引用鲁迅《故乡》的话来解释叙事的张力。")).toBe(true);
  });
  it.each(["《童年》。", "书评作者：", "译者：", "人物评论家", "翻译者", "米哈伊尔·", "其实并非", "参考文献："])(
    "rejects borrowed or ambiguous character evidence %s", prefix => {
      expect(read(mother, lead + prefix + character)).toBe(false);
    });
  const comparison = "在陀思妥耶夫斯基的众多作品中，《群魔》是一个特殊的存在。它延续了《罪与罚》的主题，也是《卡拉马佐夫兄弟》的先声。";
  it("permits a short title when explicitly placed between other works", () => {
    expect(read(demons, comparison, "《群魔》承上启下")).toBe(true);
  });
  it.each([
    comparison.replace("陀思妥耶夫斯基", "别的作家"), comparison.replace("《群魔》", "《白痴》"),
    comparison.replace("它延续", "《白痴》延续"), comparison.replace("在陀", "在米哈伊尔·陀"),
    comparison.slice(0,-1), comparison.slice(0,-1) + "？",
    "在陀思妥耶夫斯基的众多作品中，《群魔》值得一读。还有《白痴》和《赌徒》。",
  ])("requires a linked comparison, not a reading list %#", e => {
    expect(read(demons, e, "《群魔》承上启下")).toBe(false);
  });
  const choice = "在《永别了，武器》中，海明威展现战争的残酷。值得注意的是，海明威在小说中，并没有去区分交战双方，而是直接谴责战争本身。";
  const war = "从《永别了，武器》看战争";
  it("links a contrast in the writer's choices back to this novel", () => {
    expect(read(arms, choice, war)).toBe(true);
  });
  it.each([
    choice.replace("值得", "转到《老人与海》。值得"), choice.replace("在小说中", "在回忆中"),
    choice.replace("海明威展现", "评论者海明威展现"), choice.replace("海明威展现", "读者展现"),
    choice.slice(0,-1), choice.slice(0,-1) + "？", "在《永别了，武器》中，海明威说战争残酷。历史学家也这样认为。",
  ])("keeps other works, quotations and incomplete arguments separate %#", e => {
    expect(read(arms, e, war)).toBe(false);
  });
  const meta = "《三个火枪手》书评·读后感_大仲马_读书网";
  const style = "《三个火枪手》的叙事层次丰富。大仲马不愧是大手笔，他把多个小故事编织在一起。";
  it("uses a delimited author slot with independent evidence in the review", () => {
    expect(read(three, style, meta)).toBe(true);
  });
  it.each([
    [meta, meta], [meta, "大仲马是很受欢迎的作家。"],
    [meta.replace("大仲马", "小仲马"), style], [meta.replace("大仲马", "译者大仲马"), style],
    [meta.replace("大仲马_读书网", "读书网_大仲马"), style],
    [meta, style.replace("大仲马", "小仲马")], [meta, "译者：" + style],
    [meta, style.replace("。大仲马","。《另一部》中，大仲马")],
  ])("does not rely on a site name or repeated title %#", (title,e) => {
    expect(read(three, e, title)).toBe(false);
  });
  it.each(["借用鲁迅在《药》中的话。", "引用了鲁迅的《药》。", "援引鲁迅先生《药》的话。", "他就像鲁迅笔下的看客。"])(
    "does not borrow a writer through a reference %#", e => {
      expect(read(wrong, lead + e)).toBe(false);
      expect(read(wrong, "鲁迅的《母亲》有独立署名。" + e)).toBe(true);
    });
  it.each(["《母亲》并非高尔基所著。高尔基塑造了另一本书的人物形象。",
    "《母亲》是巴金的小说。高尔基塑造了另一部小说的人物形象。",
    "《母亲》小说原著精彩。电影中，高尔基塑造了主人公的形象。",
    "《母亲》这部小说，导演 高尔基塑造了一个人物。",
    "《母亲》是巴金的小说。" + character, lead + "高尔基塑造了另一部作品中的人物。",
    "《母亲》是一本书。高尔基塑造的母亲摆脱了束缚。" + "未".repeat(350) + "小说。"])(
    "requires local prose and an uncontested credit %#", e => expect(read(mother, e)).toBe(false));
  it.each(["另一部小说", "这部影片", "它的改编电影"])("rejects a change of subject %s", subject => {
    expect(read(demons, comparison.replace("它延续", subject + "延续"), "《群魔》承上启下")).toBe(false);
  });
  it.each(["并非" + choice, "教材写道：“" + choice + "”", choice.replace("值得", "转而讨论另一部作品。值得")])(
    "rejects detached or negative comparisons %#", e => expect(read(arms,e,war)).toBe(false));
  it.each(["大仲马通过这篇书评揭示了小说的叙事结构。", "大仲马通过电影塑造了独立的英雄群像。",
    "大仲马用图片组织了同学们的阅读竞赛。", "《三个火枪手》的作者是小仲马。大仲马把多个故事编织在一起。"])(
    "checks the action and competing credit in a byline %#", e => expect(read(three, "《三个火枪手》的叙事层次丰富。" + e, meta)).toBe(false));
  it("keeps the action across an extended list of narrative details", () => {
    const long = style.replace("一起。", "一起，" + "人物的遭遇、".repeat(13) + "共同推动故事发展。");
    expect(read(three, long, meta)).toBe(true);
  });
});

describe("direct surname evidence and original-work criticism", () => {
  const work = {title:"罗亭", author:"（俄）伊·屠格涅夫著；译者译", isbn:""};
  const title = "读《罗亭》有感";
  const credit = "屠格涅夫的《罗亭》是这位作家的长篇小说。";
  const read = (excerpt:string, heading=title, book=work) =>
    assess({title:heading,excerpt},book).eligible;
  it.each([
    credit, "回到文本。屠格涅夫的小说《罗亭》写出了一个时代的困境。",
    "在屠格涅夫的《罗亭》中，书生的失败令人叹息。", "屠格涅夫写下了《罗亭》，结局出人意料。",
    "《罗亭》是屠格涅夫的长篇小说。", "屠格涅夫所著《罗亭》值得细读。",
  ])("links a surname to an explicit quoted short title %#", excerpt => expect(read(excerpt)).toBe(true));
  it.each([
    "屠格涅夫", "屠格涅夫《罗亭》", "屠格涅夫的罗亭。", "屠格涅夫的《罗亭传》。",
    "屠格涅夫的《前夜》。", "学者屠格涅夫评价《罗亭》。", "图/屠格涅夫《罗亭》。",
    "翻译者：" + credit, "评论者：" + credit, "书评作者：" + credit, "编者：" + credit,
    "改编者：" + credit, "并非" + credit, "并非 " + credit, "不是作家" + credit,
    "彼得·" + credit, "彼得" + credit, "屠格涅夫的《罗亭》译本。",
    "《罗亭》由契诃夫创作。" + credit, "原著：契诃夫。" + credit,
    "这本书的作者是契诃夫。" + credit, "屠格涅夫的《罗亭》舞台剧在法国首演。",
    "导演 屠格涅夫的《罗亭》荣获本届电影节最佳导演奖。", "屠格涅夫的《罗亭》读书笔记。",
    "屠格涅夫的《罗亭》改编版。", "屠格涅夫的《罗亭》书评备受争议。",
    "作者：安东·屠格涅夫。" + credit, "本书作者是安东屠格涅夫。" + credit,
    "《罗亭》的作者是契诃夫。" + credit, "本书作者：契诃夫。" + credit,
    "《罗亭》不是屠格涅夫所写。" + credit, "参考文献：" + credit,
  ])("rejects ambiguity, competing credits and other roles %#", excerpt => expect(read(excerpt)).toBe(false));
  it("requires an uncut headline and a completed attribution",()=>{
    expect(assess({title, excerpt:credit},work,{title:true}).eligible).toBe(false);
    expect(assess({title, excerpt:"屠格涅夫的《罗亭》"},work,{excerpt:true}).eligible).toBe(false);
    expect(assess({title, excerpt:"《罗亭》是屠格涅夫的小说"},work,{excerpt:true}).eligible).toBe(false);
    expect(read(credit + "另一个译本的措辞很精妙。")).toBe(true);
    expect(read(credit,"《罗亭》与《前夜》书评")).toBe(false);
    expect(read(credit,"《罗亭》资料")).toBe(false);
  });
  it.each(["伊·屠格涅夫著","（俄）伊·屠格涅夫译","（俄）伊·屠格涅夫著；其他人著","（俄）安·契诃夫著"])(
    "requires exactly one validated catalog writer %s", author => expect(read(credit,title,{...work,author})).toBe(false));
  it("keeps traditional title and caption distinct from the writer", () => {
    const heading="時代與個人——談屠格涅夫《羅亭》的人物塑造 歐文 圖/李平";
    const argument="小说中的人物形象揭示了一个时代的矛盾，让读者重新思考理想与行动的关系。";
    expect(read(argument,heading)).toBe(true);
    expect(read(argument,heading.replace("談屠格涅夫","談契訶夫").replace("李平","屠格涅夫"))).toBe(false);
    expect(read("今天出版。",heading)).toBe(false);
  });
  it("ties a narrator choice to a local claim about its function",()=>{
    const text="在《罗亭》中，屠格涅夫把配角安排为叙述者，这个人也承担了反讽的功能。";
    expect(read(text,"《罗亭》的主题")).toBe(true);
    expect(read(text.replace("罗亭","前夜"),"《罗亭》的主题")).toBe(false);
    expect(read(text.replace("承担了反讽的功能","在故事中出现"),"《罗亭》的主题")).toBe(false);
  });
  const drama={title:"麦克白",author:"（英）威廉·莎士比亚著",isbn:""};
  const play="试析莎士比亚《麦克白》的悲剧艺术";
  const scene="这部作品的情节安排塑造了更为真实的人物形象，让读者感受到人物内心的恐惧。";
  it.each(["试析","浅析","试论","浅谈"])("accepts %s and a textual interpretation", prefix => {
    expect(read(scene,play.replace("试析",prefix),drama)).toBe(true);
    expect(read("仅列出篇名。",play.replace("试析",prefix),drama)).toBe(false);
  });
  it.each(["黄某", "译者", "撰文", "记者", "书评作者", "图/"])("rejects an unrelated role %s", prefix => {
    expect(read(scene,play.replace("试析",prefix),drama)).toBe(false);
  });
  it.each(["舞台上的《麦克白》赏析","《麦克白》演出评论","剧场里的《麦克白》"])("excludes performance criticism %s", heading=>{
    expect(read("莎士比亚的《麦克白》书评。导演通过演员的表演重构了原著。"+scene,heading,drama)).toBe(false);
  });
  it("separates performance reviews from discussion of a play as literature",()=>{
    expect(read("表演者的情绪变化很有意思。这场二度创作背离了原著。"+scene,play,drama)).toBe(false);
    expect(read("它也曾被改编搬上舞台。"+scene,play,drama)).toBe(true);
    expect(read("《麦克白》的作者是另一位作家。"+scene,play,drama)).toBe(false);
  });
  const essays = {title:"野草",author:"鲁迅著",isbn:""};
  const style="《野草》在“文体”上的“驳杂”意味着《野草》文本的开放性，这一点很值得留意。";
  it("distinguishes quoted terms from quoted or proposed arguments", () => {
    const label="别解《野草》", origin="鲁迅还写过《故乡》。";
    expect(read(origin+style,label,essays)).toBe(true);
    for (const s of ["他曾说：“"+style+"”","本文拟分析"+style,style.replace("《野草》文本","《故乡》文本"),"推荐语："+style,style.slice(0,-1)]) {
      expect(read(origin+s,label,essays)).toBe(false);
    }
  });
  it("distinguishes an assessment of realism from a plot recap",()=>{
    const b={title:"寒夜",author:"巴金著",isbn:""};
    const h="《寒夜》，一部平民史诗";
    expect(read("《寒夜》是巴金的力作，我认为并非技巧的胜利，而是写实手法的胜利。",h,b)).toBe(true);
    expect(read("《寒夜》是巴金的作品，讲述了一家人在战乱中的命运和离别。",h,b)).toBe(false);
  });
});

describe("short credits with surrounding prose and competing subjects", () => {
  const novel={title:"前夜",author:"（俄）伊凡·屠格涅夫著",isbn:""};
  const heading="读《前夜》有感";
  const read=(excerpt:string,title=heading,book=novel)=>assess({title,excerpt},book).eligible;
  const work="屠格涅夫的《前夜》";
  const craft="屠格涅夫以细腻的笔触描绘了主人公内心的犹疑。";
  it.each(["轻轻摊开","重新翻开","打开","年少读","初读","合上","读罢","每次读"])(
    "distinguishes a reading verb from a given name %s", prefix=>{
      expect(read(prefix+work+"，我久久不能平静。"+craft)).toBe(true);
    });
  it.each(["俄国批判现实主义作家","俄罗斯著名作家","十九世纪俄国小说家","俄國現實主義作家"])(
    "recognizes the writer after a modifier %s",intro=>{
      expect(read(intro+"屠格涅夫的长篇小说《前夜》流传很广。文学评论家们一致赞赏它的艺术成就。")).toBe(true);
    });
  it("accepts an explicit predicate with a separate evaluation",()=>{
    expect(read("《前夜》是屠格涅夫最具时代锋芒的长篇小说。"+craft,"黎明：屠格涅夫《前夜》书评")).toBe(true);
    expect(read("《前夜》是屠格涅夫最具时代锋芒的长篇小说。","黎明：屠格涅夫《前夜》书评")).toBe(false);
  });
  it.each(["撰文：屠格涅夫","评论家屠格涅夫","俄国评论家屠格涅夫","记者屠格涅夫","本文作者屠格涅夫"])(
    "does not use a contributor slot %s",prefix=>{
      expect(read(prefix+"谈论小说。","黎明：屠格涅夫《前夜》书评")).toBe(false);
    });
  it.each(["轻轻摊开屠格涅夫翻译的《前夜》。","轻轻摊开屠格涅夫的《前夜》译本。",
    "轻轻摊开安东·屠格涅夫的《前夜》。","轻轻摊开彼得屠格涅夫的《前夜》。",
    "并非俄国作家屠格涅夫的《前夜》。","传言俄国作家屠格涅夫的《前夜》。",
    "年少读屠格涅夫的《前夜》书评。","翻开屠格涅夫的《前夜》电影剧本。","初读屠格涅夫的《前夜：回忆》。",
    "摊开屠格涅夫的《前夜》。本书作者是契诃夫。","翻开屠格涅夫的《前夜》。其实《前夜》由巴金创作。",
    "翻开屠格涅夫的《前夜》。正文说的是《雪山》，","摊开屠格涅夫的《前夜》。导演这样解释角色。",
    "摘自教案。翻开屠格涅夫的《前夜》。","翻开屠格涅夫的《前夜》。评分及书评 4.7 78个评分"])(
    "refuses a competing attribution, scope or role %#",s=>expect(read(s+craft)).toBe(false));
  it("keeps the country and the book-bound writer together",()=>{
    const book={title:"城堡",author:"（英）阿·约·克罗宁著",isbn:""};
    const h="[英国]克罗宁《城堡》";
    const s="第十章运用大量对话，生动有力地刻画出人物的性格和内在矛盾。";
    expect(read(s,h,book)).toBe(true);
    expect(read(s,"【英】克罗宁《城堡》",book)).toBe(true);
    expect(read(s,"[英国]克罗宁《城堡》",{...book,author:"（奥）弗兰茨·卡夫卡著"})).toBe(false);
    expect(read(s,"[美国]克罗宁《城堡》",book)).toBe(false);
    expect(read(s,"[英国]克罗宁《城堡》",{...book,author:"（美）阿·克罗宁著"})).toBe(false);
    expect(read("《城堡》的作者是卡夫卡。"+s,h,book)).toBe(false);
    expect(read("卡夫卡的《城堡》讲了一个故事。"+s,h,book)).toBe(false);
    expect(read("《另一本书》中有相同的冲突。"+s,h,book)).toBe(false);
    expect(read("第十章主人公听见一段对话，随后离开。",h,book)).toBe(false);
    expect(read("他说：“"+s+"”",h,book)).toBe(false);
    expect(read("思考题。"+s,h,book)).toBe(false);
  });
  it("distinguishes an evaluative reading of language from a classroom prompt",()=>{
    const b={title:"变色龙",author:"（俄）安·契诃夫著",isbn:""},h="析契诃夫的《变色龙》";
    const line="他的《变色龙》不在人物外貌的描绘上见长，而主要是以人物对话的生动取胜的。";
    expect(read(line,h,b)).toBe(true);
    expect(read(line+"──节自浙江师院宁波分院《语文教学》1978年第3期",h,b)).toBe(true);
    for (const s of ["本文拟分析"+line,"学生回答："+line,"评论家说："+line,"教学练习。"+line+"──节自《语文教学》1978年第3期",line.replace("变色龙","另一部"),"课后练习题。"+line,"思考题。"+line,"“"+line+"”",line.slice(0,-1)])
      expect(read(s,h,b)).toBe(false);
  });
  const play={title:"李尔王",author:"（英）威廉·莎士比亚著",isbn:""};
  const h="《李尔王》与伦理困境";
  const first="《李尔王》剧中有两组对照。而莎士比亚着力刻画的爱德蒙却是个反面角色。";
  const second="可以说，爱德蒙是莎士比亚对个人主义思潮最为形象的描绘和刻画。";
  it("uses the same character in the writer's choice and the interpretation",()=>{
    expect(read(first+second,h,play)).toBe(true);
    expect(read(first+second.replace("爱德蒙","考狄利娅"),h,play)).toBe(false);
    expect(read(first+second.replace("莎士比亚","马洛"),h,play)).toBe(false);
  });
  it.each(["演员的表演颠覆了原著，导演另有想法。","另一部作品《哈姆雷特》里。","舞台上导演的二度创作。","这是电影。","记者采访。","原著作者：马洛。","评分及书评 4.8 16个评分"])(
    "does not cross a new subject or panel %s",stop=>expect(read(first+stop+second,h,play)).toBe(false));
  it("requires a claim and a creative cue even with a valid surname",()=>{
    expect(read("小说里有许多人物。莎士比亚在英国出生。"+second,h,play)).toBe(false);
    expect(read(first,h,play)).toBe(false);
  });
  it.each(["评分及书评 4.7 16个评分","用户评论 18条短评","评价 4.8 共 36 个评分 默认 最新","讀者評價 48條短評 最熱 最新"])(
    "blocks an aggregated rating page containing a genuine paragraph %s",panel=>{
      expect(read("俄国作家屠格涅夫的小说《前夜》是杰作。"+craft+panel)).toBe(false);
    });
  it.each(["《城堡》是卡夫卡写的。","原作者为卡夫卡。","作者系卡夫卡。","《城堡》出自卡夫卡之手。",
    "作家卡夫卡创作了《城堡》。","卡夫卡所著《城堡》。","俄国作家克罗宁的小说《城堡》写得很好。"])(
    "checks the explicit author or country before inferring a byline %s",credit=>{
      const b={title:"城堡",author:"（英）阿·约·克罗宁著",isbn:""};
      expect(read(credit+"第十章运用大量对话，生动有力地刻画出人物的性格和内在矛盾。","[英国]克罗宁《城堡》",b)).toBe(false);
      expect(read(credit+"克罗宁通过独特的视角刻画出当时的社会环境。","新读：克罗宁《城堡》书评",b)).toBe(false);
      expect(read(credit,"《城堡》书评",b)).toBe(false);
    });
  it.each(["他们","自己","角色","人物"])("does not bind a generic term %s",word=>{
    expect(read((first+second).replaceAll("爱德蒙",word),h,play)).toBe(false);
  });
});

describe("P23 reported speech and writing credits", () => {
  const novel = { title: "贵族之家", author: "鲁迅著", isbn: "" };
  const heading = "有一种美让人动容——读屠格涅夫的《贵族之家》有感";
  const speech = "鲁迅说,悲剧就是把美好的东西打碎了给人看。";
  const read = (excerpt: string, title = "《贵族之家》书评", author = novel.author) =>
    assess({ title, excerpt }, { ...novel, author });
  it("keeps the literal name and review cue but rejects the quoted speaker", () => {
    const excerpt = "书评。屠格涅夫的这种点到即止式的结局,有点叫人心酸,心动。" + speech;
    expect(read(excerpt, heading)).toMatchObject({
      work: { titleForm: "full", authorTextSeen: true }, genre: { reviewTextSeen: true }, eligible: false,
    });
    expect(read(excerpt, heading, "屠格涅夫著").eligible).toBe(true);
  });
  it.each(["鲁迅说，", "鲁迅曾经说过：", "正如鲁迅先生所说，", "魯迅說道：「", "作家鲁迅说："])
    ("does not use a sole speaker as a writer %s", intro => {
      expect(read(intro + "悲剧令人心酸。").eligible).toBe(false);
    });
  it("checks each occurrence in both fields and other catalog names", () => {
    expect(read("巴金曾说过，结局耐人寻味。", "巴金说：“值得再读。”——《贵族之家》书评", "巴金著").eligible).toBe(false);
    expect(read(speech, "读鲁迅的《贵族之家》有感").eligible).toBe(true);
    expect(read(speech + "鲁迅所著《贵族之家》另有深意。").eligible).toBe(true);
    expect(read("《贵族之家》的作者鲁迅说，结局值得再读。").eligible).toBe(true);
    expect(read("鲁迅说明了结局的用意。").eligible).toBe(true);
  });
  it("keeps the separate attribution requirement for ambiguous judgments", () => {
    const opinion = "鲁迅认为：“结局值得再读。”";
    expect(read(opinion).eligible).toBe(true);
    expect(read("《贵族之家》是屠格涅夫的小说。" + opinion).eligible).toBe(false);
  });
});
describe("P23 explicit literary arguments for translated works",()=>{
  const waves={title:"海浪",author:"（英）弗吉尼亚·吴尔夫著；吴钧燮译",isbn:""};
  const h="弗吉尼亚·伍尔夫《海浪》：相逢与消失";
  const s="海岸边的浪潮既呼应着生命的节奏，也是生命的仇敌。";
  const read=(title:string,excerpt:string,book=waves)=>assess({title,excerpt},book).eligible;
  it.each(["弗吉尼亚·伍尔夫","维吉尼亚·吴尔芙","弗吉尼亚·伍尔芙","弗吉尼亚吴尔夫"])(
    "accepts a full linked name and effect %s",name=>{
      expect(read(h.replace("弗吉尼亚·伍尔夫",name),s)).toBe(true);
    });
  it.each(["彼得·伍尔夫","伦纳德·伍尔夫","译者弗吉尼亚·伍尔夫","评论家弗吉尼亚·伍尔夫","伍尔夫","弗吉尼亚·伍尔夫译"])(
    "does not assign a name by approximate match or third party role %s",name=>{
      expect(read(h.replace("弗吉尼亚·伍尔夫",name),s)).toBe(false);
    });
  it.each(["本书作者是欧文。","内容简介。","点击购买商品。","这是一段访谈。","文章摘自教案。","欧文所著《海浪》。","《海浪》由欧文创作。"])(
    "refuses conflicting subject or document %s",other=>expect(read(h,other+s)).toBe(false));
  it("keeps both title and country, requires a complete claim",()=>{
    expect(read(h,"本文介绍作者生平。")).toBe(false);
    expect(read(h,s.slice(0,-1))).toBe(false);
    expect(read(h,"《另一部》中"+s)).toBe(false);
    expect(read(h.replace("海浪","海浪：风暴"),s)).toBe(false);
    expect(read(h,s,{...waves,author:"（美）弗吉尼亚·吴尔夫著"})).toBe(false);
    expect(assess({title:h,excerpt:s},waves,{title:true}).eligible).toBe(false);
    expect(read(h,"《海浪》不仅是对读者的挑战，也是对小说这一文类的挑战。")).toBe(true);
  });
  const carrie={title:"嘉莉妹妹",author:"（美）西奥多·德莱塞著",isbn:""};
  const pair="《嘉莉妹妹》与《珍妮姑娘》：两种美国梦的沉浮";
  const end="西奥多·德莱塞在《嘉莉妹妹》的结尾写出了主人公的失落感，以此来表达他对金钱至上的否定。";
  it("binds the interpretation of the ending to the requested book",()=>{
    expect(read(pair,end,carrie)).toBe(true);
    expect(read(pair,end.replace("嘉莉妹妹","珍妮姑娘"),carrie)).toBe(false);
    expect(read(pair,end.replace("西奥多","阿尔弗雷德"),carrie)).toBe(false);
    expect(read(pair,"两部作品均由西奥多·德莱塞创作。",carrie)).toBe(false);
    expect(read(pair+"和《美国悲剧》",end,carrie)).toBe(false);
    expect(read(pair,"课程讲义。"+end,carrie)).toBe(false);
  });
  it("checks the school and nationality plus a completed evaluation",()=>{
    const t="回顾，德莱塞《嘉莉妹妹》究竟怎样？";
    const x="《嘉莉妹妹》是美国自然主义作家德莱塞的第一部小说。";
    const y="作者通过人物命运揭示了那个时代的社会矛盾。";
    expect(read(t,x+y,carrie)).toBe(true);
    expect(read(t,x.replace("美国","法国")+y,carrie)).toBe(false);
    expect(read(t,x,carrie)).toBe(false);
  });
  it("requires the newspaper subtitle and a second explicit attribution",()=>{
    const t="在街道中寻找归属",a=t+" 报纸。——读扎迪・史密斯《白牙》 ";
    const b="这是英国作家扎迪・史密斯在成名作《白牙》中最动人的表达。";
    const book={title:"白牙",author:"（英）查蒂·史密斯著",isbn:""};
    expect(read(t,a+b,book)).toBe(true);
    expect(read(t,a,book)).toBe(false);
    expect(read(t,b,book)).toBe(false);
    expect(read(t,a+b,{...book,author:"（美）杰克·伦敦著"})).toBe(false);
    expect(read(t,a+b,{...book,author:"（英）约翰·史密斯著"})).toBe(false);
  });
  it("accepts a complete undotted name with a literary byline",()=>{
    const b={title:"劝导",author:"（英）简·奥斯汀著",isbn:""};
    expect(read("《劝导》读后感","简奥斯丁的晚期作品《劝导》是个曲折的爱情故事。",b)).toBe(true);
    expect(read("《劝导》读后感","罗伯特奥斯丁的晚期作品《劝导》是个曲折的爱情故事。",b)).toBe(false);
  });
});

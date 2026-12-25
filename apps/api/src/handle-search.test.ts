import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { handleSearch } from "./index.js";
import { normalizeQuery, fullWidthToAsciiDigits } from "./search/normalize.js";
import { classifyHit, isExactMatchType } from "./search/match.js";
import { rerank } from "./search/rerank.js";
import { cleanNaturalLanguageQuery } from "./search/query-cleanup.js";
import { detectIntentProfile } from "./search/intent-profile.js";

// index.ts calls app.listen at import time. Use real Express apps, but no sockets.
vi.mock("express", async (importOriginal) => {
  const actual = await importOriginal<typeof import("express")>();
  const createApp = Object.assign(() => {
    const app = actual.default();
    app.listen = vi.fn() as typeof app.listen;
    return app;
  }, actual.default);
  return { ...actual, default: createApp };
});

// ---------------------------------------------------------------------------
// Test fixtures and helpers
// ---------------------------------------------------------------------------

function mockReq(q: string): Request {
  return { query: { q } } as unknown as Request;
}

function mockRes() {
  const res: {
    statusCode: number;
    body: unknown;
    status: (s: number) => typeof res;
    json: (b: unknown) => typeof res;
  } = {
    statusCode: 200,
    body: null,
    status(s: number) {
      this.statusCode = s;
      return this;
    },
    json(b: unknown) {
      this.body = b;
      return this;
    },
  };
  return res as unknown as Response;
}

function mockMeili() {
  // Simulate an index with NO sortable attributes configured (the S16B
  // --sortable-profile minimal configuration). Any call to search with
  // sort:["year:desc"] would throw a Meilisearch 500.
  const search = vi.fn(async () => {
    throw new Error("Attribute `year` is not sortable. This index does not have configured sortable attributes.");
  });
  return { search };
}

const isExactLikeImpl = (q: string) => /^[0-9X]{7,20}$/.test(q);
const exactSearchImpl = vi.fn(async () => [] as any[]);

// ---------------------------------------------------------------------------
// normalizeQuery — S19-3
// ---------------------------------------------------------------------------

describe("normalizeQuery", () => {
  it("trims outer whitespace but preserves inner content", () => {
    const r = normalizeQuery("   时尚秋冬披肩   ");
    expect(r.original).toBe("   时尚秋冬披肩   ");
    expect(r.normalized).toBe("时尚秋冬披肩");
    expect(r.detectedType).toBe("text");
  });

  it("collapses internal whitespace runs", () => {
    const r = normalizeQuery("时尚  秋冬   披肩");
    expect(r.normalized).toBe("时尚 秋冬 披肩");
    expect(r.detectedType).toBe("text");
  });

  it("strips ISBN hyphens (978-7-5384-5525-0 -> 9787538455250)", () => {
    const r = normalizeQuery("978-7-5384-5525-0");
    expect(r.normalized).toBe("9787538455250");
    expect(r.detectedType).toBe("isbn");
  });

  it("strips ISBN spaces", () => {
    const r = normalizeQuery("978 7538 4552 50");
    expect(r.normalized).toBe("9787538455250");
    expect(r.detectedType).toBe("isbn");
  });

  it("converts full-width digits to half-width", () => {
    expect(fullWidthToAsciiDigits("１３００００００")).toBe("13000000");
    const r = normalizeQuery("１３００００００");
    expect(r.normalized).toBe("13000000");
    expect(r.detectedType).toBe("ssid");
  });

  it("preserves DXID leading zeros (000008232537 -> 000008232537)", () => {
    const r = normalizeQuery("000008232537");
    expect(r.normalized).toBe("000008232537");
    expect(r.detectedType).toBe("dxid");
    // Sanity: not coerced to number; still a string with leading zeros.
    expect(typeof r.normalized).toBe("string");
    expect(r.normalized.length).toBe(12);
    expect(r.normalized.startsWith("0")).toBe(true);
  });

  it("detects SSID (13000000) and DXID (000008232537) independently", () => {
    expect(normalizeQuery("13000000").detectedType).toBe("ssid");
    expect(normalizeQuery("000008232537").detectedType).toBe("dxid");
  });

  it("returns empty type for empty input", () => {
    expect(normalizeQuery("").detectedType).toBe("empty");
    expect(normalizeQuery("   ").detectedType).toBe("empty");
  });

  it("treats CJK queries as text type", () => {
    expect(normalizeQuery("时尚秋冬披肩").detectedType).toBe("text");
    expect(normalizeQuery("陈瑶译").detectedType).toBe("text");
  });
});

// ---------------------------------------------------------------------------
// classifyHit (matchReason) — S19-2
// ---------------------------------------------------------------------------

describe("classifyHit", () => {
  it("detects exact ISBN match (ISBN-13)", () => {
    const info = classifyHit(
      { isbn: "9787538455250", ssid: "13000000", dxid: "000008232537", title: "时尚秋冬披肩" },
      "9787538455250",
      "9787538455250",
      "isbn"
    );
    expect(info.type).toBe("exact_isbn");
    expect(info.label).toBe("ISBN 精确匹配");
    expect(info.score).toBe(1);
    expect(info.fields).toEqual(["isbn"]);
    expect(isExactMatchType(info)).toBe(true);
  });

  it("detects exact ISBN match even with hyphenated query", () => {
    const info = classifyHit(
      { isbn: "9787538455250", ssid: "13000000", dxid: "000008232537", title: "时尚秋冬披肩" },
      "978-7-5384-5525-0",
      "9787538455250",
      "isbn"
    );
    expect(info.type).toBe("exact_isbn");
    expect(info.label).toBe("ISBN 精确匹配");
  });

  it("detects exact SSID match (8 digits)", () => {
    const info = classifyHit(
      { isbn: "9787538455250", ssid: "13000000", dxid: "000008232537", title: "时尚秋冬披肩" },
      "13000000",
      "13000000",
      "ssid"
    );
    expect(info.type).toBe("exact_ssid");
    expect(info.label).toBe("SSID 精确匹配");
    expect(info.score).toBe(1);
    expect(info.fields).toEqual(["ssid"]);
    expect(isExactMatchType(info)).toBe(true);
  });

  it("detects exact DXID match (12 digits with leading zeros)", () => {
    const info = classifyHit(
      { isbn: "9787538455250", ssid: "13000000", dxid: "000008232537", title: "时尚秋冬披肩" },
      "000008232537",
      "000008232537",
      "dxid"
    );
    expect(info.type).toBe("exact_dxid");
    expect(info.label).toBe("DXID 精确匹配");
    expect(info.score).toBe(1);
    expect(info.fields).toEqual(["dxid"]);
    expect(isExactMatchType(info)).toBe(true);
  });

  it("detects exact title match", () => {
    const info = classifyHit(
      { title: "时尚秋冬披肩、吊带", author: "陈瑶译" },
      "时尚秋冬披肩、吊带",
      "时尚秋冬披肩、吊带",
      "text"
    );
    expect(info.type).toBe("exact_title");
    expect(info.label).toBe("书名完全匹配");
    expect(isExactMatchType(info)).toBe(true);
  });

  it("detects partial title hit", () => {
    const info = classifyHit(
      { title: "时尚秋冬毛衣编织  精选款", author: "张蕾编" },
      "时尚秋冬",
      "时尚秋冬",
      "text"
    );
    expect(info.type).toBe("title");
    expect(info.label).toBe("书名命中");
    expect(info.fields).toEqual(["title"]);
  });

  it("detects author-only hit", () => {
    const info = classifyHit(
      { title: "Some title", author: "陈瑶译", publisher: "出版社" },
      "陈瑶译",
      "陈瑶译",
      "text"
    );
    expect(info.type).toBe("author");
    expect(info.label).toBe("作者命中");
    expect(info.fields).toEqual(["author"]);
  });

  it("detects publisher-only hit", () => {
    const info = classifyHit(
      { title: "Some title", author: "Some author", publisher: "吉林科学技术出版社" },
      "吉林科学技术出版社",
      "吉林科学技术出版社",
      "text"
    );
    expect(info.type).toBe("publisher");
    expect(info.label).toBe("出版社命中");
    expect(info.fields).toEqual(["publisher"]);
  });

  it("returns mixed when multiple fields match", () => {
    // Query "陈瑶" is a substring of BOTH the book title and the author.
    // The classifier should detect both, surface "mixed", and list both
    // contributing fields.
    const info = classifyHit(
      { title: "陈瑶翻译作品集", author: "陈瑶译", publisher: "出版社" },
      "陈瑶",
      "陈瑶",
      "text"
    );
    expect(info.type).toBe("mixed");
    expect(info.label).toBe("综合匹配");
    expect(info.fields.sort()).toEqual(["author", "title"]);
  });

  it("does not over-match when only the title contains the query (author differs)", () => {
    // Sanity: a query that hits only one field should NOT be reported as mixed.
    const info = classifyHit(
      { title: "时尚秋冬毛衣", author: "完全无关", publisher: "出版社" },
      "时尚秋冬",
      "时尚秋冬",
      "text"
    );
    expect(info.type).toBe("title");
    expect(info.fields).toEqual(["title"]);
  });

  it("returns unknown for an identifier query with no exact match", () => {
    const info = classifyHit(
      { isbn: "1111111111111", ssid: "13000001", dxid: "000008232538" },
      "9999999999999",
      "9999999999999",
      "isbn"
    );
    expect(info.type).toBe("unknown");
    expect(info.label).toBe("未知匹配");
    expect(isExactMatchType(info)).toBe(false);
  });

  it("does not leak internal config (no keys/secrets in fields)", () => {
    const info = classifyHit(
      { isbn: "9787538455250" },
      "9787538455250",
      "9787538455250",
      "isbn"
    );
    const json = JSON.stringify(info);
    expect(json).not.toMatch(/meili/i);
    expect(json).not.toMatch(/key/i);
    expect(json).not.toMatch(/secret/i);
    expect(json).not.toMatch(/host/i);
  });
});

// ---------------------------------------------------------------------------
// rerank — S19-4
// ---------------------------------------------------------------------------

describe("rerank", () => {
  // Loose fixture helper: tests describe intent, not literal MatchType values.
  const hit = (overrides: { id: string; matchType: string; score?: number; parseStatus?: string; rankingScore?: number }) => ({
    id: overrides.id,
    match: { type: overrides.matchType, label: overrides.matchType, score: overrides.score ?? 0.8, fields: [overrides.matchType] },
    parseStatus: overrides.parseStatus ?? "ok",
    ...(overrides.rankingScore !== undefined ? { _rankingScore: overrides.rankingScore } : {}),
  });

  it("puts exact ISBN/SSID/DXID before fuzzy title hits", () => {
    const hits = [
      hit({ id: "a", matchType: "title" }),
      hit({ id: "b", matchType: "exact_isbn" }),
      hit({ id: "c", matchType: "author" }),
    ];
    rerank(hits as any);
    expect(hits[0].id).toBe("b");
  });

  it("orders title > author > publisher for partial hits", () => {
    const hits = [
      hit({ id: "p", matchType: "publisher", score: 0.5 }),
      hit({ id: "a", matchType: "author", score: 0.7 }),
      hit({ id: "t", matchType: "title", score: 0.8 }),
    ];
    rerank(hits as any);
    expect(hits.map((h) => h.id)).toEqual(["t", "a", "p"]);
  });

  it("ranks ok > weak > failed when scores are close", () => {
    const hits = [
      hit({ id: "w", matchType: "title", parseStatus: "weak" }),
      hit({ id: "f", matchType: "title", parseStatus: "failed" }),
      hit({ id: "o", matchType: "title", parseStatus: "ok" }),
    ];
    rerank(hits as any);
    expect(hits.map((h) => h.id)).toEqual(["o", "w", "f"]);
  });

  it("keeps Meili order as tiebreaker when local scores match", () => {
    const hits = [
      hit({ id: "first", matchType: "title", rankingScore: 0.9 }),
      hit({ id: "second", matchType: "title", rankingScore: 0.85 }),
      hit({ id: "third", matchType: "title", rankingScore: 0.8 }),
    ];
    rerank(hits as any);
    expect(hits.map((h) => h.id)).toEqual(["first", "second", "third"]);
  });

  it("does not mutate the original array's identity (returns same ref)", () => {
    const hits = [hit({ id: "a", matchType: "title" })];
    const out = rerank(hits as any);
    expect(out).toBe(hits);
  });

  it("handles empty input without throwing", () => {
    const out = rerank([]);
    expect(out).toEqual([]);
  });

  it("tolerates missing match (no throw, sorts to bottom)", () => {
    const hits = [
      { id: "ok", match: { type: "title", label: "书名命中", score: 0.8, fields: ["title"] }, parseStatus: "ok" },
      { id: "broken", match: null, parseStatus: "ok" },
    ];
    rerank(hits as any);
    expect(hits[0].id).toBe("ok");
    expect(hits[1].id).toBe("broken");
  });
});

// ---------------------------------------------------------------------------
// handleSearch — empty query
// ---------------------------------------------------------------------------

describe("handleSearch — empty query", () => {
  it("returns 200 with empty payload, never calls meili.search", async () => {
    const meili = mockMeili();
    const req = mockReq("");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(res.statusCode).toBe(200);
    expect(meili.search).not.toHaveBeenCalled();
    expect(res.body).toEqual({
      query: "",
      queryInfo: expect.objectContaining({
        original: "",
        normalized: "",
        cleaned: "",
        detectedType: "empty",
        cleanupApplied: false,
        removedPhrases: [],
        intentType: "general",
      }),
      page: 1,
      limit: 20,
      total: 0,
      items: []
    });
  });

  it("trims whitespace before treating as empty", async () => {
    const meili = mockMeili();
    const req = mockReq("   ");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(meili.search).not.toHaveBeenCalled();
    expect((res.body as any).total).toBe(0);
    expect((res.body as any).queryInfo.detectedType).toBe("empty");
  });
});

// ---------------------------------------------------------------------------
// handleSearch — non-empty query
// ---------------------------------------------------------------------------

describe("handleSearch — non-empty query", () => {
  it("ISBN search delegates to meili.search with over-fetched limit and returns hits", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 1,
        hits: [{ id: "13000000_000008232537", title: "时尚秋冬披肩、吊带", isbn: "9787538455250", parseStatus: "ok" }],
      })),
    };
    const req = mockReq("9787538455250");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    // The S24-3 over-fetch uses limit * 5 (capped at 120) — for default limit=20 that's 100.
    expect(meili.search).toHaveBeenCalledWith("9787538455250", { limit: 100, offset: 0 });
    expect((res.body as any).total).toBe(1);
    expect((res.body as any).items[0].title).toBe("时尚秋冬披肩、吊带");
    expect((res.body as any).queryInfo.detectedType).toBe("isbn");
    expect((res.body as any).items[0].match.type).toBe("exact_isbn");
    expect((res.body as any).items[0].match.label).toBe("ISBN 精确匹配");
  });

  it("hyphenated ISBN query resolves to canonical ISBN exact match", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 1,
        hits: [{ id: "x", title: "时尚秋冬披肩", isbn: "9787538455250", parseStatus: "ok" }],
      })),
    };
    const req = mockReq("978-7-5384-5525-0");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect((res.body as any).queryInfo.normalized).toBe("9787538455250");
    expect((res.body as any).queryInfo.detectedType).toBe("isbn");
    expect((res.body as any).items[0].match.type).toBe("exact_isbn");
    expect((res.body as any).items[0].match.label).toBe("ISBN 精确匹配");
  });

  it("title search returns correct total and items, plus match labels", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 2955,
        hits: [
          { id: "x1", title: "时尚秋冬毛衣编织  精选款", parseStatus: "ok" },
          { id: "x2", title: "时尚秋冬女装", parseStatus: "ok" },
        ],
      })),
    };
    const req = mockReq("时尚秋冬");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(meili.search).toHaveBeenCalledWith("时尚秋冬", { limit: 100, offset: 0 });
    expect((res.body as any).total).toBe(2955);
    expect((res.body as any).items).toHaveLength(2);
    expect((res.body as any).items[0].match.label).toBe("书名命中");
    expect((res.body as any).items[0].match.type).toBe("title");
    expect((res.body as any).queryInfo.detectedType).toBe("text");
  });

  it("author-only hit gets 作者命中 label", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 5,
        hits: [{ id: "x", title: "时尚秋冬毛衣", author: "陈瑶译", parseStatus: "ok" }],
      })),
    };
    const req = mockReq("陈瑶译");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect((res.body as any).items[0].match.label).toBe("作者命中");
  });

  it("does NOT depend on year being sortable", async () => {
    const meili = {
      search: vi.fn(async () => ({ estimatedTotalHits: 0, hits: [] })),
    };
    const req = mockReq("时尚秋冬");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    const callArgs = meili.search.mock.calls[0][1];
    expect(callArgs).not.toHaveProperty("sort");
  });

  it("returns 500 with friendly message on meili error", async () => {
    const meili = mockMeili();
    const req = mockReq("hello");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(res.statusCode).toBe(500);
    expect((res.body as any).error.message).toMatch(/搜索失败/);
  });

  it("keeps a promoted exact match unique across pages and returns every catalog ID", async () => {
    const catalog = Array.from({ length: 55 }, (_, i) => ({
      id: `page-row-${i}`,
      // This row is promoted from inside both of the old overlapping windows.
      title: i === 10 ? "时尚秋冬" : `时尚秋冬图录 ${i}`,
      author: "测试作者",
      publisher: "测试出版社",
      parseStatus: "ok",
    }));
    const meili = {
      search: vi.fn(async (_q: string, opts: { limit: number; offset: number }) => ({
        estimatedTotalHits: catalog.length,
        hits: catalog.slice(opts.offset, opts.offset + opts.limit),
      })),
    };
    const seen = new Set<string>();
    for (let page = 1; page <= Math.ceil(catalog.length / 4); page++) {
      const req = { query: { q: "时尚秋冬", page: String(page), limit: "4" } } as unknown as Request;
      const res = mockRes();
      await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
      const items = (res.body as any).items;
      expect(items).toHaveLength(Math.min(4, catalog.length - (page - 1) * 4));
      if (page === 1) expect(items[0].id).toBe("page-row-10");
      for (const item of items) {
        expect([...seen]).not.toContain(item.id);
        seen.add(item.id);
      }
    }
    expect([...seen].sort()).toEqual(catalog.map((item) => item.id).sort());
  });

  it("fills a page spanning the 120-document candidate window boundary", async () => {
    const catalog = Array.from({ length: 250 }, (_, i) => ({
      id: `cross-window-${i}`,
      title: `时尚秋冬图录 ${i}`,
      author: "测试作者",
      publisher: "测试出版社",
      parseStatus: "ok",
    }));
    const meili = {
      search: vi.fn(async (_q: string, opts: { limit: number; offset: number }) => ({
        estimatedTotalHits: catalog.length,
        hits: catalog.slice(opts.offset, opts.offset + opts.limit),
      })),
    };
    const getPage = async (page: number) => {
      const req = { query: { q: "时尚秋冬", page: String(page), limit: "25" } } as unknown as Request;
      const res = mockRes();
      await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
      return (res.body as any).items as Array<{ id: string }>;
    };
    const page4 = await getPage(4);
    const previousCalls = meili.search.mock.calls.length;
    const page5 = await getPage(5);
    expect(page4).toHaveLength(25);
    expect(page5).toHaveLength(25);
    expect(new Set([...page4, ...page5].map(x => x.id)).size).toBe(50);
    expect(meili.search.mock.calls.slice(previousCalls).map(([,opts]) => opts.offset)).toEqual([0, 120]);
  });

  it("page/limit works with the rerank path", async () => {
    const meili = {
      search: vi.fn(async (q: string, opts: any) => ({
        estimatedTotalHits: 100,
        hits: Array.from({ length: opts.limit }, (_, i) => ({
          id: `book-${i}`,
          title: `时尚秋冬${i}`,
          author: "x",
          publisher: "y",
          parseStatus: "ok",
        })),
      })),
    };
    const req = { query: { q: "时尚秋冬", page: "2", limit: "5" } } as unknown as Request;
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    // Page 2 uses the same aligned over-fetch window as page 1.
    expect(meili.search).toHaveBeenCalledWith("时尚秋冬", { limit: 25, offset: 0 });
    expect((res.body as any).page).toBe(2);
    expect((res.body as any).limit).toBe(5);
    expect((res.body as any).items.length).toBeLessThanOrEqual(5);
  });
});

// ---------------------------------------------------------------------------
// handleSearch — exact-identifier branch
// ---------------------------------------------------------------------------

describe("handleSearch — exact-identifier path", () => {
  it("uses exactSearchImpl when isExactLikeImpl accepts the normalized query", async () => {
    const meili = {
      search: vi.fn(async () => ({ estimatedTotalHits: 0, hits: [] })),
    };
    const exactImpl = vi.fn(async () => [
      { id: "13000000_000008232537", title: "时尚秋冬披肩", isbn: "9787538455250", parseStatus: "ok" },
    ]);
    const req = mockReq("9787538455250");
    const res = mockRes();
    await handleSearch(req, res, meili, exactImpl, isExactLikeImpl);
    expect(exactImpl).toHaveBeenCalled();
    expect(meili.search).not.toHaveBeenCalled();
    expect((res.body as any).items[0].match.type).toBe("exact_isbn");
    expect((res.body as any).items[0].match.label).toBe("ISBN 精确匹配");
  });
});

// ---------------------------------------------------------------------------
// S24 search quality framework — integration tests
// ---------------------------------------------------------------------------

describe("handleSearch — S24 cleanup + intent + rerank", () => {
  it("'查一下北京旅游的书' cleans to '北京旅游' and detects travel_guide intent", async () => {
    const meili = {
      search: vi.fn(async (_q: string, _opts: any) => ({
        estimatedTotalHits: 5,
        hits: [
          { id: "1", title: "查斯特菲尔德伯爵家训", author: "查斯特", parseStatus: "ok" },
          { id: "2", title: "北京旅游完全指南", author: "李华", parseStatus: "ok" },
          { id: "3", title: "北京旅游发展研究报告", author: "社科院", parseStatus: "ok" },
          { id: "4", title: "北京自助游攻略", author: "王明", parseStatus: "ok" },
          { id: "5", title: "上海小吃地图", author: "陈志", parseStatus: "ok" },
        ],
      })),
    };
    const req = mockReq("查一下北京旅游的书");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(res.statusCode).toBe(200);
    const qi = (res.body as any).queryInfo;
    expect(qi.cleaned).toBe("北京旅游");
    expect(qi.cleanupApplied).toBe(true);
    expect(qi.removedPhrases).toContain("查一下");
    expect(qi.removedPhrases).toContain("的书");
    expect(qi.intentType).toBe("travel_guide");
    expect(qi.intentLabel).toBe("旅行指南");
    // The travel-guide row should outrank the "查斯特菲尔德" row
    // even though the latter is lexically "closer" to the original.
    const items = (res.body as any).items;
    expect(items[0].title).toBe("北京旅游完全指南");
    // 查斯特菲尔德 must be ranked AFTER all real travel titles.
    const chesterfieldIdx = items.findIndex((i: any) => i.title === "查斯特菲尔德伯爵家训");
    const firstTravelIdx = items.findIndex((i: any) => i.title.includes("北京旅游"));
    expect(firstTravelIdx).toBe(0);
    expect(chesterfieldIdx).toBeGreaterThanOrEqual(firstTravelIdx + 1);
    // Meili should be searched with the CLEANED query, not the raw one.
    expect(meili.search).toHaveBeenCalledWith("北京旅游", expect.objectContaining({ limit: expect.any(Number) }));
  });

  it("identifier queries (ISBN) skip cleanup and keep raw query", async () => {
    const meili = {
      search: vi.fn(async () => ({ estimatedTotalHits: 0, hits: [] })),
    };
    const exactImpl = vi.fn(async () => [
      { id: "13000000_000008232537", title: "时尚秋冬披肩、吊带", isbn: "9787538455250", parseStatus: "ok" },
    ]);
    const req = mockReq("9787538455250");
    const res = mockRes();
    await handleSearch(req, res, meili, exactImpl, isExactLikeImpl);
    expect(res.statusCode).toBe(200);
    const qi = (res.body as any).queryInfo;
    expect(qi.cleanupApplied).toBe(false);
    expect(qi.removedPhrases).toEqual([]);
    expect(qi.intentType).toBe("general");
    expect(qi.detectedType).toBe("isbn");
  });

  it("empty query returns 200 with items=[]", async () => {
    const meili = {
      search: vi.fn(async () => ({ estimatedTotalHits: 0, hits: [] })),
    };
    const req = mockReq("");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    expect(res.statusCode).toBe(200);
    expect((res.body as any).items).toEqual([]);
    expect((res.body as any).queryInfo.intentType).toBe("general");
    expect((res.body as any).queryInfo.cleaned).toBe("");
  });

  it("every item has a ranking block with score + evidence", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 3,
        hits: [
          { id: "1", title: "北京旅游完全指南", parseStatus: "ok" },
          { id: "2", title: "北京旅游手册", parseStatus: "ok" },
          { id: "3", title: "上海旅游", parseStatus: "ok" },
        ],
      })),
    };
    const req = mockReq("北京旅游");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    const items = (res.body as any).items;
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      expect(it.ranking).toBeDefined();
      expect(typeof it.ranking.score).toBe("number");
      expect(Array.isArray(it.ranking.fieldHits)).toBe(true);
      expect(Array.isArray(it.ranking.evidence)).toBe(true);
    }
  });

  it("'北京旅游发展研究' cleans to '北京旅游发展研究' and detects academic_research", async () => {
    const meili = {
      search: vi.fn(async () => ({
        estimatedTotalHits: 3,
        hits: [
          { id: "1", title: "北京旅游发展研究报告", parseStatus: "ok" },
          { id: "2", title: "北京旅游完全指南", parseStatus: "ok" },
        ],
      })),
    };
    const req = mockReq("北京旅游发展研究");
    const res = mockRes();
    await handleSearch(req, res, meili, exactSearchImpl, isExactLikeImpl);
    const qi = (res.body as any).queryInfo;
    // Cleanup keeps "研究" since it's not in our operation list.
    expect(qi.cleaned).toContain("研究");
    expect(qi.intentType).toBe("academic_research");
  });
});

// S31-B2: real handler/parser/cleanup/ranking, with injected search backends.
describe("handleSearch — S31-B2 query interpretation", () => {
  function backend(hits: any[] = []) {
    return { search: vi.fn(async (_q: string, _opts: any) => ({
      estimatedTotalHits: hits.length, hits,
    })) };
  }

  async function lookup(q: string, pagination: Record<string, string> = {}, hits: any[] = []) {
    const meili = backend(hits);
    const exact = vi.fn(async () => [] as any[]);
    const res = mockRes();
    const req = { query: { q, ...pagination } } as unknown as Request;
    await handleSearch(req, res, meili, exact, isExactLikeImpl);
    return { meili, exact, res, body: (res as any).body };
  }

  it("S31_B2_known_item_reaches_backend_without_second_cleanup", async () => {
    const query = "帮我找钱钟书的《围城》";
    const book = { id: "s31-b2-work", title: "围城", author: "钱钟书", parseStatus: "ok" };
    const { meili, exact, res, body } = await lookup(query, {}, [book]);
    expect(meili.search).toHaveBeenCalledExactlyOnceWith("围城 钱钟书", { limit: 100, offset: 0 });
    expect(exact).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(200);
    expect(body.query).toBe(query);
    expect(body.queryInfo).toMatchObject({
      original: query, normalized: query, cleaned: "围城 钱钟书",
      cleanupApplied: false, removedPhrases: [], cleanupConfidence: "none",
      interpretation: {
        status: "parsed", task: "known_item_lookup", originalQuery: query,
        workTitle: "围城", author: "钱钟书", searchQuery: "围城 钱钟书",
      },
    });
    expect(body.items).toHaveLength(1);
    expect(body.items[0].id).toBe(book.id);
    expect(Number.isFinite(body.items[0].ranking.score)).toBe(true);
    expect(Array.isArray(body.items[0].ranking.evidence)).toBe(true);
  });

  it.each([
    ["找鲁迅的《呐喊》", "呐喊", "鲁迅"],
    ["帮我找老舍写的《骆驼祥子》", "骆驼祥子", "老舍"],
    ["想找沈从文的《边城》", "边城", "沈从文"],
    ["请帮我找梁思成所著的《中国建筑史》", "中国建筑史", "梁思成"],
    ["找一本《汉语大词典》", "汉语大词典", null],
    ["《围城》", "围城", null],
    ["帮我找赵青禾写的《未入书库的纸船》", "未入书库的纸船", "赵青禾"],
    ["找余华写的《围城》", "围城", "余华"],
  ] as Array<[string, string, string | null]>)("uses structured query for %s", async (query, title, author) => {
    const { meili, body } = await lookup(query);
    const searchQuery = author === null ? title : `${title} ${author}`;
    expect(meili.search).toHaveBeenCalledExactlyOnceWith(searchQuery, { limit: 100, offset: 0 });
    expect(body.queryInfo.interpretation).toMatchObject({ workTitle: title, author, searchQuery });
    expect(body.queryInfo.cleaned).toBe(searchQuery);
  });

  it("preserves raw quoted title text, including spaces and full-width digits", async () => {
    const title = "  关于\u3000资料和推荐的书 １９８４  ";
    const query = `  请帮我找一本《${title}》？  `;
    const { meili, body } = await lookup(query);
    expect(meili.search).toHaveBeenCalledExactlyOnceWith(title, { limit: 100, offset: 0 });
    expect(body.query).toBe(query);
    expect(body.queryInfo.normalized).toBe(normalizeQuery(query).normalized);
    expect(body.queryInfo.cleaned).toBe(title);
    expect(body.queryInfo.interpretation.workTitle).toBe(title);
    expect(body.queryInfo.cleanupApplied).toBe(false);
  });

  it.each([
    "北京旅游", "查一下北京旅游的书", "围城 钱钟书",
    "找《史记》不要学生版", "找《围城》1997年漓江出版社版",
    "找《围城》和《边城》", "找梁思成《中国建筑史》",
    "小时候看过一本蓝色封面的苏联航天书", "找关于鲁迅的《呐喊》",
    "找列夫·托尔斯泰写的《战争与和平》",
  ])("keeps the legacy path for %s", async (query) => {
    const n = normalizeQuery(query);
    const c = cleanNaturalLanguageQuery(n.normalized, n.detectedType);
    const expected = c.cleaned.trim() || n.normalized;
    const intent = detectIntentProfile(expected);
    const { meili, body } = await lookup(query);
    expect(meili.search).toHaveBeenCalledExactlyOnceWith(expected, { limit: 100, offset: 0 });
    expect(body.queryInfo).toEqual({
      original: n.original, normalized: n.normalized, cleaned: c.cleaned,
      detectedType: n.detectedType, cleanupApplied: c.changed,
      removedPhrases: c.removedPhrases, cleanupConfidence: c.cleanupConfidence,
      intentType: intent.type, intentLabel: intent.label,
    });
  });

  it.each([
    "978-7-5384-5525-0", "ISBN 是 978-7-5384-5525-0 的书",
    "SSID: 13000000", "DXID: 000008232537", "000008232537",
    "ISBN ０８０４４２９５７X", "ISBN: 9787538455250 《围城》",
  ])("prioritizes the exact identifier route for %s", async (query) => {
    const n = normalizeQuery(query);
    expect(["isbn", "ssid", "dxid"]).toContain(n.detectedType);
    const meili = backend();
    const exact = vi.fn(async () => [{
      id: "s31-b2-id", title: "标识符目标", parseStatus: "ok", [n.detectedType]: n.normalized,
    }]);
    const res = mockRes();
    await handleSearch(mockReq(query), res, meili, exact, isExactLikeImpl);
    const body = (res as any).body;
    expect(exact).toHaveBeenCalledExactlyOnceWith(n.normalized, 20);
    expect(meili.search).not.toHaveBeenCalled();
    expect(body.query).toBe(query);
    expect(body.queryInfo.normalized).toBe(n.normalized);
    expect(body.queryInfo.cleaned).toBe(n.normalized);
    expect(body.queryInfo.cleanupApplied).toBe(false);
    expect(body.queryInfo).not.toHaveProperty("interpretation");
    expect(body.items[0].match.type).toBe(`exact_${n.detectedType}`);
  });

  it("keeps identifier miss fallback on the normalized identifier", async () => {
    const { exact, meili, body } = await lookup("DXID: 000008232537");
    expect(exact).toHaveBeenCalledExactlyOnceWith("000008232537", 20);
    expect(meili.search).toHaveBeenCalledExactlyOnceWith("000008232537", { limit: 100, offset: 0 });
    expect(body.queryInfo).not.toHaveProperty("interpretation");
  });

  it.each(["", "   "])("keeps the empty-query response for %s", async (query) => {
    const { meili, exact, body } = await lookup(query);
    expect(meili.search).not.toHaveBeenCalled();
    expect(exact).not.toHaveBeenCalled();
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
    expect(body.queryInfo).not.toHaveProperty("interpretation");
  });

  it("retains pagination and over-fetch size on parsed queries", async () => {
    const hits = Array.from({ length: 25 }, (_, i) => ({
      id: `s31-b2-page-${i}`, title: "围城", author: "钱钟书", parseStatus: "ok",
    }));
    const { meili, body } = await lookup("找钱钟书的《围城》", { page: "2", limit: "5" }, hits);
    expect(meili.search).toHaveBeenCalledExactlyOnceWith("围城 钱钟书", { limit: 25, offset: 0 });
    expect(body.page).toBe(2);
    expect(body.limit).toBe(5);
    expect(body.items).toHaveLength(5);
  });

  it("returns empty parsed results without an extra raw-query search", async () => {
    const { meili, body } = await lookup("找赵青禾的《未入书库的纸船》");
    expect(meili.search).toHaveBeenCalledTimes(1);
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
    expect(body.queryInfo.interpretation.status).toBe("parsed");
  });

  it("keeps the existing friendly error response on parsed queries", async () => {
    const meili = { search: vi.fn(async () => { throw new Error("synthetic search failure"); }) };
    const exact = vi.fn(async () => []);
    const res = mockRes();
    await handleSearch(mockReq("找钱钟书的《围城》"), res, meili, exact, isExactLikeImpl);
    expect(res.statusCode).toBe(500);
    expect((res as any).body.error.message).toContain("搜索失败");
    expect(meili.search).toHaveBeenCalledTimes(1);
    expect(exact).not.toHaveBeenCalled();
  });

  it("does not leak interpretation metadata between requests", async () => {
    expect((await lookup("《围城》")).body.queryInfo.interpretation.status).toBe("parsed");
    expect((await lookup("北京旅游")).body.queryInfo).not.toHaveProperty("interpretation");
  });
});

// ---------------------------------------------------------------------------
// ISBN-10 <-> ISBN-13 equivalence (2026-12-19 trial miss, 圆神《Y先生的結局》)
// ---------------------------------------------------------------------------

describe("ISBN-10/13 equivalent lookup", () => {
  const yuanshen = {
    id: "12698066_000007635142",
    ssid: "12698066",
    dxid: "000007635142",
    title: "Y先生的結局",
    isbn: "9861333037",
    parseStatus: "ok",
  };
  const shanghai = {
    id: "12815424_000008137402",
    ssid: "12815424",
    dxid: "000008137402",
    title: "Y先生的结局",
    isbn: "9787208098480",
    parseStatus: "ok",
  };
  // Seven near-miss records like the ones the 13-digit query returned live.
  const noise = Array.from({ length: 7 }, (_, i) => ({
    id: `noise-${i}`,
    ssid: `1000000${i}`,
    dxid: `00000000000${i}`,
    title: `近似记录 ${i}`,
    isbn: `97898613330${i}${i}`,
    parseStatus: "ok",
  }));

  function fakeIndex(rows: any[]) {
    const search = vi.fn(async (q: string) => ({
      hits: rows.filter((r) => [r.ssid, r.dxid, r.isbn].some((v) => String(v).includes(q.slice(0, 6)))),
    }));
    return { search };
  }

  it("exactSearchWith: 13-digit query finds the row stored as ISBN-10", async () => {
    const { exactSearchWith } = await import("./index.js");
    const idx = fakeIndex([yuanshen, shanghai, ...noise]);
    const hits = await exactSearchWith(idx, "9789861333038", 15);
    expect(hits.map((h: any) => h.id)).toEqual(["12698066_000007635142"]);
    expect(idx.search).toHaveBeenCalledTimes(2);
  });

  it("exactSearchWith: 10-digit query still finds it (unchanged path)", async () => {
    const { exactSearchWith } = await import("./index.js");
    const hits = await exactSearchWith(fakeIndex([yuanshen, shanghai]), "9861333037", 3);
    expect(hits.map((h: any) => h.id)).toEqual(["12698066_000007635142"]);
  });

  it("exactSearchWith: 上海版 13-digit query does not pull in 圆神版", async () => {
    const { exactSearchWith } = await import("./index.js");
    const hits = await exactSearchWith(fakeIndex([yuanshen, shanghai]), "9787208098480", 15);
    expect(hits.map((h: any) => h.id)).toEqual(["12815424_000008137402"]);
  });

  it("exactSearchWith: a row stored in both forms is returned once", async () => {
    const { exactSearchWith } = await import("./index.js");
    const twin = { ...yuanshen, isbn: "9789861333038" };
    const hits = await exactSearchWith(fakeIndex([twin]), "9789861333038", 15);
    expect(hits).toHaveLength(1);
  });

  it("exactSearchWith: wrong check digit does not convert", async () => {
    const { exactSearchWith } = await import("./index.js");
    const idx = fakeIndex([yuanshen]);
    const hits = await exactSearchWith(idx, "9789861333039", 15);
    expect(hits).toEqual([]);
    expect(idx.search).toHaveBeenCalledTimes(1);
  });

  it("classifyHit: 13-digit query vs ISBN-10 row is exact_isbn", () => {
    const info = classifyHit(yuanshen, "9789861333038", "9789861333038", "isbn");
    expect(info.type).toBe("exact_isbn");
  });

  it("classifyHit: hyphenated 13-digit query vs ISBN-10 row is exact_isbn", () => {
    const info = classifyHit(yuanshen, "978-986-133-303-8", "9789861333038", "isbn");
    expect(info.type).toBe("exact_isbn");
  });

  it("classifyHit: a non-isbn query never uses the equivalent", () => {
    const info = classifyHit(yuanshen, "9789861333038", "9789861333038", "numeric");
    expect(info.type).not.toBe("exact_isbn");
  });

  it("handleSearch: 13-digit query returns the 圆神 row first with the exact badge", async () => {
    const req = mockReq("9789861333038");
    const res = mockRes();
    const meili = mockMeili();
    const exact = vi.fn(async () => [yuanshen]);
    await handleSearch(req, res, meili, exact, isExactLikeImpl);
    const body = res.body as any;
    expect(body.queryInfo.detectedType).toBe("isbn");
    expect(body.total).toBe(1);
    expect(body.items[0].id).toBe("12698066_000007635142");
    expect(body.items[0].match.type).toBe("exact_isbn");
  });
});

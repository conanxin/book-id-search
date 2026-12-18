// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { __resetWebAuthStoreForTests, __setWebAuthSnapshotForTests, getWebAuthAuthGeneration } from "../auth/session";
import { BookWebResearch } from "./BookWebResearch";
import { BOOK_WEB_RESEARCH_EXCERPTS_NOTICE, generateBookWebResearch, type BookWebResearchResponse } from "./bookWebResearch";
import { BookWebSourceReadError, readBookWebSource } from "./bookWebSourceReader";
import { ReviewChoices, ReviewOptions } from "./BookWebReviewOptions";

vi.mock("./bookWebResearch", async original => ({ ...await original<typeof import("./bookWebResearch")>(), generateBookWebResearch: vi.fn() }));
vi.mock("./bookWebSourceReader", async original => ({ ...await original<typeof import("./bookWebSourceReader")>(), readBookWebSource: vi.fn() }));

const bookId = "10000001_100000000001";
const excerpt = "作者把时钟放在每次离别的场景中，借钟声写出主人公的心境变化。直到最后车站的钟停了下来，读者才看到开篇那场雨里隐藏的告别。";
const time = "2026-12-18T12:00:00Z";
const failed = new BookWebSourceReadError(504, "timeout", "BOOK_SOURCE_TIMEOUT");
const pair = { sourceId: "W1", copyId: "W3" };
const copies = (id = "W1") => screen.queryByLabelText("同稿换页 " + id);
const alternatives = () => screen.queryByLabelText("换读其他来源 W1");
async function click(name: string) {
  await act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
}

function result(): BookWebResearchResponse {
  return {
    bookId, question: "书评", mode: "source_excerpts", scope: "direct_book_review", source: "web_research",
    draft: { title: "查到的相关资料", content: BOOK_WEB_RESEARCH_EXCERPTS_NOTICE + "\n\n建议先查看：[W1] [W2]" },
    sources: ["原稿", "另一篇", "转载页", "独立候选", "另一篇转载"].map((title, i) => ({
      id: "W" + (i + 1), kind: "web", title, url: "https://review.example.test/" + i,
      excerpt, pageAge: null, truncated: false, readToken: String(i).repeat(32),
    })),
    citedSourceIds: ["W1", "W2"], reviewCopies: [pair, { sourceId: "W2", copyId: "W5" }],
    search: { performed: true, queries: ["书评"], calls: 1 }, generatedAt: time,
  };
}

async function search(response: BookWebResearchResponse) {
  vi.mocked(generateBookWebResearch).mockImplementation(async (_, input) => ({ ...response, question: input.question }));
  render(<BookWebResearch bookId={bookId} generation={getWebAuthAuthGeneration()} />);
  await click("本书书评");
  await click("联网查资料");
}

beforeEach(() => {
  __setWebAuthSnapshotForTests({ status: "authenticated", user: { email: "reader@example.test", name: null }, csrfToken: "test", error: null });
  vi.mocked(readBookWebSource).mockImplementation(async (id, source) => ({
    bookId: id, sourceId: source.id, requestedUrl: source.url, finalUrl: source.url, title: source.title,
    contentType: "text/html", extraction: "html_readable_text", text: excerpt, truncated: false, fetchedAt: time,
  }));
});
afterEach(() => { cleanup(); __resetWebAuthStoreForTests(); vi.resetAllMocks(); });

describe("同稿换页", () => {
  it("separates copies from independent candidates and only navigates until explicitly read", async () => {
    const response = result();
    response.reviewAlternativeIds = ["W4"];
    await search(response);
    expect(copies()).toBeNull();
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1");
    expect(copies()!.textContent).toContain("不计作第二篇");
    expect(within(copies()!).getByRole("button").textContent).toContain("未读 [W3]");
    expect(within(alternatives()!).getByRole("button").textContent).toContain("[W4]");
    await click("未读 [W3] 转载页");
    expect(document.activeElement?.getAttribute("data-web-source-id")).toBe("W3");
    expect(readBookWebSource).toHaveBeenCalledTimes(1);
    await click("读取网页正文 W3");
    await click("已读 · 节选匹配 [W3] 转载页");
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
    expect(generateBookWebResearch).toHaveBeenCalledOnce();
    expect(response.citedSourceIds).toEqual(["W1", "W2"]);
    await click("复制结果与来源");
    const copied = (screen.getByLabelText("可复制的研究结果") as HTMLTextAreaElement).value;
    expect(copied).toContain("[W1]");
    expect(copied).not.toContain("转载页");
    await click("联网查资料");
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1");
    expect(copies()!.textContent).toContain("未读 [W3]");
  });

  it("works without alternatives, hides a failed copy and clears the offer on recovery", async () => {
    await search(result());
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed).mockRejectedValueOnce(failed).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1");
    await click("读取网页正文 W2");
    expect(alternatives()).toBeNull();
    expect(within(copies("W2")!).getByRole("button").textContent).toContain("[W5]");
    await click("未读 [W3] 转载页");
    await click("读取网页正文 W3");
    expect(copies()).toBeNull();
    expect(copies("W2")).toBeTruthy();
    await click("读取网页正文 W2");
    expect(copies("W2")).toBeNull();
  });

  it.each([
    { hints: null }, { hints: {} }, { hints: [null, "W3"] }, { hints: [pair, pair] },
    { hints: [pair, { sourceId: "W2", copyId: "W3" }] },
    { hints: [{ ...pair, url: "https://other.example.test/" }] },
    { hints: [{ ...pair, sourceId: "W4" }] }, { hints: [{ ...pair, sourceId: "W2" }] },
    { hints: [{ ...pair, copyId: "W2" }] }, { hints: [{ ...pair, copyId: "W99" }] },
    { hints: [{ ...pair, copyId: "W4" }] }, { hints: [{ ...pair, copyId: "W5" }] },
  ])("ignores invalid or unrelated hints $hints without losing the valid alternative", ({ hints }) => {
    const response = result();
    response.reviewCopies = hints as BookWebResearchResponse["reviewCopies"];
    response.reviewAlternativeIds = ["W4"];
    delete response.sources[4].readToken;
    render(<ReviewOptions response={response} showSource={vi.fn()}><ReviewChoices id="W1" /></ReviewOptions>);
    expect(copies()).toBeNull();
    expect(alternatives()!.textContent).toContain("[W4]");
  });
});

it("offers a readable copy for a cited nonstandard port without fetching the blocked URL", async () => {
  const response = result();
  delete response.sources[0].readToken;
  response.sources[0].url = "http://example.test:8082/a";
  response.reviewAlternativeIds = ["W4"];
  await search(response);
  expect(screen.queryByText(/此链接的端口/)).not.toBeNull();
  expect(screen.queryByRole("button",{name:"读取网页正文 W1"})).toBeNull();
  expect(alternatives()!.textContent).toContain("[W4]");
  await click("未读 [W3] 转载页");
  expect(readBookWebSource).not.toHaveBeenCalled();
  await click("读取网页正文 W3");
  expect(readBookWebSource).toHaveBeenCalledOnce();
  expect(vi.mocked(readBookWebSource).mock.calls[0][1].id).toBe("W3");
});

it("retains the excerpt when neither a grant nor an eligible copy exists",async()=>{
  const response = result();
  delete response.sources[0].readToken;
  delete response.sources[2].readToken;
  response.sources[0].url = "http://example.test:8082/a";
  response.otherSelectionIds = ["W4"];
  await search(response);
  expect(copies()).toBeNull();
  expect(screen.queryByText(/选本题名不同/)).not.toBeNull();
  expect(readBookWebSource).not.toHaveBeenCalled();
});

it("opens the original card after rejected selection and leaves reading manual", async()=>{
  const r=result();
  r.source="unselected_sources";
  r.citedSourceIds=[];
  delete r.reviewCopies;
  r.manualReviewIds=["W3"];
  r.draft={title:"待核对的网页资料",content:"已完成网页搜索，但本次自动挑选未完成。下方保留搜索返回的资料，可以打开原链接核对或读取网页正文。"};
  const {assertBookWebResearchResponse}=await import("./bookWebResearch");
  assertBookWebResearchResponse(r,bookId,r.question,"direct_book_review");
  for(const manualReviewIds of [[],["W2","W2"],["W7"],[42]]) {
    expect(()=>assertBookWebResearchResponse({...r,manualReviewIds},bookId,r.question,"direct_book_review")).toThrow();
  }
  expect(()=>assertBookWebResearchResponse({...result(),manualReviewIds:["W3"]},bookId,r.question,"direct_book_review")).toThrow();
  await search(r);
  await click("核读候选 W3 · 转载页");
  expect(document.activeElement?.getAttribute("data-web-source-id")).toBe("W3");
  expect(screen.queryByText("已选中")).toBeNull();
  expect(readBookWebSource).not.toHaveBeenCalled();
});

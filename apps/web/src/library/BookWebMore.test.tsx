// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { __resetWebAuthStoreForTests, __setWebAuthSnapshotForTests, getWebAuthAuthGeneration } from "../auth/session";
import { BookWebResearch } from "./BookWebResearch";
import { BOOK_WEB_RESEARCH_EXCERPTS_NOTICE, generateBookWebResearch, type BookWebResearchResponse } from "./bookWebResearch";
import { BookWebSourceReadError, readBookWebSource } from "./bookWebSourceReader";
import { ReviewOptions, useReviewReadState } from "./BookWebReviewOptions";

vi.mock("./bookWebResearch", async original => ({ ...await original<typeof import("./bookWebResearch")>(), generateBookWebResearch: vi.fn() }));
vi.mock("./bookWebSourceReader", async original => ({ ...await original<typeof import("./bookWebSourceReader")>(), readBookWebSource: vi.fn() }));

const bookId = "10000001_100000000001";
const excerpt = "作者把时钟放在每次离别的场景中，借钟声写出主人公的心境变化。直到最后车站的钟停了下来，读者才看到开篇那场雨里隐藏的告别。";
const time = "2026-12-18T12:00:00Z";
const failed = new BookWebSourceReadError(504, "timeout", "BOOK_SOURCE_TIMEOUT");
const pair = { sourceId: "W1", copyId: "W3" };
const more = () => screen.queryByLabelText("其他候选（未引用） W1") as HTMLDetailsElement | null;
const alternatives = () => screen.queryByLabelText("换读其他来源 W1");
async function click(name: string) {
  await act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
}

function result(): BookWebResearchResponse {
  return {
    bookId, question: "书评", mode: "source_excerpts", scope: "direct_book_review", source: "web_research",
    draft: { title: "查到的相关资料", content: BOOK_WEB_RESEARCH_EXCERPTS_NOTICE + "\n\n建议先查看：[W1]" },
    sources: ["原稿", "另一篇", "转载页", "独立候选", "另一篇转载"].map((title, i) => ({
      id: "W" + (i + 1), kind: "web", title, url: "https://review.example.test/" + i,
      excerpt, pageAge: null, truncated: false, readToken: String(i).repeat(32),
    })),
    citedSourceIds: ["W1"], reviewCopies: [pair], reviewAlternativeIds: ["W4"],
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

function Match({ state = "matched" }: { state?: Parameters<typeof useReviewReadState>[1] }) {
  useReviewReadState("W1", state);
  return null;
}

describe("单篇匹配后的其他候选", () => {
  it("keeps candidates collapsed and only navigates until the reader requests a page", async () => {
    const response = result();
    await search(response);
    expect(more()).toBeNull();
    await click("读取网页正文 W1");
    expect(more()?.open).toBe(false);
    expect(alternatives()).toBeNull();
    expect(screen.queryByLabelText("同稿换页 W1")).toBeNull();
    fireEvent.click(within(more()!).getByText("其他候选（未引用）"));
    expect(more()?.open).toBe(true);
    expect(within(more()!).getAllByRole("button")).toHaveLength(1);
    await click("未读 [W4] 独立候选");
    expect(document.activeElement?.getAttribute("data-web-source-id")).toBe("W4");
    expect(readBookWebSource).toHaveBeenCalledOnce();
    await click("读取网页正文 W4");
    expect(more()!.textContent).toContain("已读 · 节选匹配 [W4]");
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
    expect(generateBookWebResearch).toHaveBeenCalledOnce();
    expect(response.citedSourceIds).toEqual(["W1"]);
    await click("复制结果与来源");
    const copied = (screen.getByLabelText("可复制的研究结果") as HTMLTextAreaElement).value;
    expect(copied).toContain("[W1]");
    expect(copied).not.toContain(response.sources[3].url);
    await click("联网查资料");
    expect(more()).toBeNull();
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
  });

  it("retains failure options until recovery and hides an unavailable candidate", async () => {
    await search(result());
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1");
    expect(more()).toBeNull();
    expect(alternatives()).toBeTruthy();
    expect(screen.queryByLabelText("同稿换页 W1")).toBeTruthy();
    await click("读取网页正文 W1");
    expect(alternatives()).toBeNull();
    expect(more()).toBeTruthy();
    fireEvent.click(within(more()!).getByText("其他候选（未引用）"));
    await click("未读 [W4] 独立候选");
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W4");
    expect(more()).toBeNull();
    expect(readBookWebSource).toHaveBeenCalledTimes(3);
  });

  it.each(["busy", "checked", "unread", "failed"] as const)("keeps %s distinct from a match", state => {
    render(<ReviewOptions response={result()} showSource={vi.fn()}><Match state={state} /></ReviewOptions>);
    expect(more()).toBeNull();
  });

  it.each(["multiple", "copy", "no token", "invalid id", "duplicate", "missing"])("ignores %s", variant => {
    const r = result();
    if (variant === "multiple") r.citedSourceIds.push("W2");
    if (variant === "copy") r.reviewAlternativeIds = ["W3"];
    if (variant === "no token") delete r.sources[3].readToken;
    if (variant === "invalid id") r.reviewAlternativeIds = ["W44"];
    if (variant === "duplicate") r.reviewAlternativeIds = ["W4", "W4"];
    if (variant === "missing") delete r.reviewAlternativeIds;
    render(<ReviewOptions response={r} showSource={vi.fn()}><Match /></ReviewOptions>);
    expect(more()).toBeNull();
  });
});

it("prioritizes unread alternatives from another site only after a failure", async () => {
  const r = result();
  r.reviewAlternativeIds = ["W2", "W4"];
  r.sources[1].url = "https://m.review.example.test/2";
  r.sources[3].url = "https://magazine.example.test/4";
  vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
  await search(r);
  await click("读取网页正文 W1");
  const panel = within(alternatives()!);
  expect(panel.getAllByRole("button").map(b => b.textContent)).toEqual(["未读 [W4] 独立候选", "未读 [W2] 另一篇"]);
  await click("未读 [W4] 独立候选");
  expect(document.activeElement?.getAttribute("data-web-source-id")).toBe("W4");
  expect(readBookWebSource).toHaveBeenCalledTimes(1);
  expect(r.reviewAlternativeIds).toEqual(["W2","W4"]);
});

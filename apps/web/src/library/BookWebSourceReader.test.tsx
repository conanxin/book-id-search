// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { excerptCheck } from "./bookWebSourceOverlap";
import { BookAiAssistant } from "./BookAiAssistant";
import { __resetWebAuthStoreForTests, __setWebAuthSnapshotForTests } from "../auth/session";
import { createBookNote, getBookWorkspace, saveBookWorkspace } from "./api";
import { generateBookAi } from "./bookAi";
import { BOOK_WEB_RESEARCH_EXCERPTS_NOTICE, bookWebResearchContent, generateBookWebResearch, type BookWebResearchResponse, type BookWebResearchSource } from "./bookWebResearch";
import { BookWebSourceReadError, bookWebSourceContent, readBookWebSource, type BookWebSourceReadResponse } from "./bookWebSourceReader";

vi.mock("../auth/session", async original => ({ ...await original<typeof import("../auth/session")>(), ensureAuthSessionLoaded: vi.fn(async () => {}) }));
vi.mock("./api", async original => ({ ...await original<typeof import("./api")>(), getBookWorkspace: vi.fn(), saveBookWorkspace: vi.fn(), createBookNote: vi.fn() }));
vi.mock("./bookAi", async original => ({ ...await original<typeof import("./bookAi")>(), generateBookAi: vi.fn() }));
vi.mock("./bookWebResearch", async original => ({ ...await original<typeof import("./bookWebResearch")>(), generateBookWebResearch: vi.fn() }));
vi.mock("./bookWebSourceReader", async original => ({ ...await original<typeof import("./bookWebSourceReader")>(), readBookWebSource: vi.fn() }));

const A = "10000001_100000000001", B = "10000002_100000000002", QUESTION = "这本书有哪些相关研究？";
const auth = (csrf = "csrf-a") => ({ status: "authenticated" as const, user: { email: "owner@example.test", name: "Owner" }, csrfToken: csrf, error: null });
const writeClipboard = vi.fn<(text: string) => Promise<void>>();
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
function answer(bookId = A, question = QUESTION): BookWebResearchResponse {
  return {
    bookId, question, mode: "source_excerpts", source: "web_research", generatedAt: "2026-11-12T12:00:00.000Z",
    draft: { title: "查到的相关资料", content: `${BOOK_WEB_RESEARCH_EXCERPTS_NOTICE}\n\n建议先查看：[W1]` },
    sources: [
      { id: "W1", kind: "web", title: "旅行史目录", url: "https://catalog.example.test/books/1", excerpt: "原始搜索节选，保持搜索时的文字。", pageAge: null, truncated: false, readToken: "A".repeat(32) },
      { id: "W2", kind: "web", title: "其他线索", url: "https://journal.example.test/research/2", excerpt: "另一条搜索节选。", pageAge: null, truncated: false, readToken: "B".repeat(32) },
    ],
    citedSourceIds: ["W1"], search: { performed: true, queries: ["旅行史 相关研究"], calls: 1 },
  };
}
function extracted(bookId = A, source: BookWebResearchSource = answer().sources[0]): BookWebSourceReadResponse {
  return {
    bookId, sourceId: source.id, requestedUrl: source.url, finalUrl: `${source.url}/readable`, title: `${source.title}正文`,
    text: "从网页取得的可读文字。\n\n<script>literal source text</script>\n**来源中的原符号**",
    contentType: "text/html", extraction: "html_readable_text", truncated: true, fetchedAt: "2026-11-12T12:01:00.000Z",
  };
}
const view = (bookId = A) => <MemoryRouter><BookAiAssistant bookId={bookId} /></MemoryRouter>;
const click = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole("button", { name, exact: true })); }); };
const question = () => screen.getByLabelText("联网研究问题") as HTMLTextAreaElement;
const reader = (id = "W1") => screen.getByRole("region", { name: `网页可读文字 ${id}`, exact: true });
async function search() {
  fireEvent.change(question(), { target: { value: QUESTION } }); await click("联网查资料");
}
async function mount() {
  const rendered = render(view()); await click("联网研究"); await search(); return rendered;
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason: unknown) => void;
  return { promise: new Promise<T>((yes, no) => { resolve = yes; reject = no; }), resolve, reject };
}

beforeEach(() => {
  vi.clearAllMocks(); __resetWebAuthStoreForTests(); __setWebAuthSnapshotForTests(auth());
  vi.mocked(generateBookWebResearch).mockReset().mockImplementation(async (bookId, input) => answer(bookId, input.question.trim()));
  vi.mocked(readBookWebSource).mockReset().mockImplementation(async (bookId, source) => extracted(bookId, source));
  writeClipboard.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: writeClipboard } });
});
afterEach(() => {
  cleanup(); __resetWebAuthStoreForTests();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
  for (const method of [getBookWorkspace, saveBookWorkspace, createBookNote, generateBookAi]) expect(method).not.toHaveBeenCalled();
});

describe("read-only webpage text in the research sidebar", () => {
  it("checks selected and unselected excerpts locally only after reading in review mode", async () => {
    vi.mocked(generateBookWebResearch).mockImplementationOnce(async (id, input) => ({
      ...answer(id, input.question), scope:"direct_book_review",
    }));
    vi.mocked(readBookWebSource).mockImplementation(async (id, s) => ({...extracted(id, s), text:s.id === "W1" ? "正在加载资源，请稍候" : "当前位置：首页 >> 正文 TOP"}));
    render(view());
    await click("联网研究"); await click("本书书评"); await click("联网查资料");
    expect(readBookWebSource).not.toHaveBeenCalled();
    await click("查看网页依据 W1");
    for (const id of ["W1","W2"]) {
      expect(screen.queryByLabelText("节选核对 " + id)).toBeNull();
      await click("读取网页正文 " + id);
      expect(within(reader(id)).getByLabelText("节选核对 " + id).textContent).toContain(id === "W1" ? "加载或跳转提示" : "导航或栏目名称");
      expect(within(reader(id)).getByText("未确认正文")).toBeTruthy();
    }
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
    expect(generateBookWebResearch).toHaveBeenCalledOnce();
  });

  it("reads only on explicit action and offers one reader per selected or unselected source", async () => {
    await mount();
    expect(readBookWebSource).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
    await click("查看网页依据 W1");
    expect(screen.getAllByRole("button", { name: "读取网页正文 W1", exact: true })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "读取网页正文 W2", exact: true })).toHaveLength(1);
    await click("读取网页正文 W2");
    expect(readBookWebSource).toHaveBeenCalledWith(A, answer().sources[1], expect.any(AbortSignal));
    expect(reader("W2").textContent).toContain("已提取网页文字");
    expect(screen.queryByLabelText("节选核对 W2")).toBeNull();
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
  });

  it("keeps old search sources without tokens usable as excerpts", async () => {
    const old = answer(); old.sources.forEach(source => { delete source.readToken; });
    vi.mocked(generateBookWebResearch).mockResolvedValue(old);
    await mount();
    expect(screen.queryByRole("button", { name: /读取网页正文/ })).toBeNull();
    expect(screen.getByRole("region", { name: "联网研究结果" }).textContent).toContain(old.sources[0].excerpt);
    await click("复制结果与来源");
    expect(writeClipboard).toHaveBeenCalledWith(bookWebResearchContent(old));
  });

  it("shows literal extracted text, preserves the search snapshot and copies each separately", async () => {
    render(<><textarea aria-label="我的手工介绍" defaultValue="我的介绍原文" /><textarea aria-label="我的手工笔记" defaultValue="我的笔记原文" />{view()}</>);
    await click("联网研究"); await search(); await click("读取网页正文 W1");
    const body = reader();
    expect(body.querySelector("blockquote")?.textContent).toBe(extracted().text);
    expect(body.querySelector("script")).toBeNull(); expect(body.querySelector("strong")).toBeNull();
    expect(body.textContent).toContain("网页可读文字（自动提取）");
    expect(body.textContent).toContain("本次提取已截短");
    expect(body.querySelector("time")?.dateTime).toBe(extracted().fetchedAt);
    expect(within(body).getByRole("link", { name: "查看已读取网页 W1" }).getAttribute("href")).toBe(extracted().finalUrl);
    await click("展开网页文字 W1");
    expect(screen.getByRole("button", { name: "收起网页文字 W1" }).getAttribute("aria-expanded")).toBe("true");
    await click("复制网页文字与来源 W1");
    expect(writeClipboard).toHaveBeenLastCalledWith(bookWebSourceContent(extracted(), answer().sources[0]));
    await click("复制结果与来源");
    expect(writeClipboard).toHaveBeenLastCalledWith(bookWebResearchContent(answer()));
    expect(writeClipboard.mock.calls[1][0]).not.toContain(extracted().text);
    expect(document.querySelector('[data-web-excerpt-source-id="W1"] > blockquote')?.textContent).toBe(answer().sources[0].excerpt);
    expect((screen.getByLabelText("我的手工介绍") as HTMLTextAreaElement).value).toBe("我的介绍原文");
    expect((screen.getByLabelText("我的手工笔记") as HTMLTextAreaElement).value).toBe("我的笔记原文");
    expect(screen.queryByRole("button", { name: /保存为书籍介绍|保存为新笔记/ })).toBeNull();
  });

  it("keeps the excerpt on read failure and retries only when requested", async () => {
    vi.mocked(readBookWebSource).mockRejectedValueOnce(new BookWebSourceReadError(415, "暂不支持读取这类链接，请打开原网页查看。", "BOOK_SOURCE_UNSUPPORTED"));
    await mount(); await click("读取网页正文 W1");
    expect(screen.getByRole("alert").textContent).toContain("暂不支持读取这类链接");
    expect(document.querySelector('[data-web-excerpt-source-id="W1"] > blockquote')?.textContent).toBe(answer().sources[0].excerpt);
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
    expect(readBookWebSource).toHaveBeenCalledOnce();
    await click("读取网页正文 W1");
    expect(readBookWebSource).toHaveBeenCalledTimes(2); expect(reader()).toBeTruthy();
  });

  it("rechecks source identity before rendering even if a read client returns the wrong source", async () => {
    vi.mocked(readBookWebSource).mockResolvedValue({ ...extracted(), sourceId: "W2" });
    await mount(); await click("读取网页正文 W1");
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
  });

  it.each(["cancel", "clear", "question", "scope", "book", "session", "logout", "research"])("cancels and discards a late read after %s", async next => {
    const pending = deferred<BookWebSourceReadResponse>(); vi.mocked(readBookWebSource).mockReturnValueOnce(pending.promise);
    const rendered = await mount(); await click("读取网页正文 W1");
    const signal = vi.mocked(readBookWebSource).mock.calls[0][2]!;
    if (next === "cancel") await click("取消读取网页 W1");
    else if (next === "clear") await click("清除结果");
    else if (next === "question") fireEvent.change(question(), { target: { value: "换个问题" } });
    else if (next === "scope") { await click("本书资料"); await click("联网研究"); }
    else if (next === "book") rendered.rerender(view(B));
    else if (next === "session") act(() => __setWebAuthSnapshotForTests(auth("csrf-b")));
    else if (next === "logout") act(() => __setWebAuthSnapshotForTests({ status: "unauthenticated", user: null, csrfToken: null, error: null }));
    else await click("联网查资料");
    expect(signal.aborted).toBe(true);
    await act(async () => pending.resolve(extracted()));
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
    expect(screen.queryByText("已复制网页文字、来源与读取时间。")).toBeNull();
  });

  it("does not reuse an already extracted W1 when the same search is repeated", async () => {
    await mount(); await click("读取网页正文 W1"); expect(reader()).toBeTruthy();
    await click("联网查资料");
    expect(screen.queryByRole("region", { name: "网页可读文字 W1" })).toBeNull();
    expect(screen.getByRole("button", { name: "读取网页正文 W1" })).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledOnce();
  });

  it("does not let a cancelled read replace a later successful read", async () => {
    const pending = deferred<BookWebSourceReadResponse>(); vi.mocked(readBookWebSource).mockReturnValueOnce(pending.promise);
    await mount(); await click("读取网页正文 W1"); await click("取消读取网页 W1"); await click("读取网页正文 W1");
    await act(async () => pending.resolve({ ...extracted(), text: "旧请求的文字" }));
    expect(reader().querySelector("blockquote")?.textContent).toBe(extracted().text);
  });

  it("retains extracted text through mobile close and reopen without another read", async () => {
    await mount(); await click("打开 AI 助手"); await click("读取网页正文 W1");
    await click("关闭 AI 助手"); await click("打开 AI 助手");
    expect(reader()).toBeTruthy(); expect(readBookWebSource).toHaveBeenCalledOnce();
  });

  it.each(["missing", "denied"])("offers a read-only copy fallback when the clipboard is %s", async mode => {
    if (mode === "missing") Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    else writeClipboard.mockRejectedValue(new DOMException("Denied", "NotAllowedError"));
    await mount(); await click("读取网页正文 W1"); await click("复制网页文字与来源 W1");
    const fallback = screen.getByLabelText("可复制的网页文字 W1") as HTMLTextAreaElement;
    expect(fallback.readOnly).toBe(true);
    expect(fallback.value).toBe(bookWebSourceContent(extracted(), answer().sources[0]));
  });

  it("leaves manual-editor focus in place when a read or clipboard denial arrives late", async () => {
    const pendingRead = deferred<BookWebSourceReadResponse>(), pendingCopy = deferred<void>();
    vi.mocked(readBookWebSource).mockReturnValueOnce(pendingRead.promise); writeClipboard.mockReturnValueOnce(pendingCopy.promise);
    render(<><textarea aria-label="我的手工编辑" defaultValue="正在写笔记" />{view()}</>);
    await click("联网研究"); await search();
    act(() => screen.getByRole("button", { name: "读取网页正文 W1" }).focus()); await click("读取网页正文 W1");
    const editor = screen.getByLabelText("我的手工编辑") as HTMLTextAreaElement; act(() => editor.focus());
    await act(async () => pendingRead.resolve(extracted()));
    expect(document.activeElement).toBe(editor);
    act(() => screen.getByRole("button", { name: "复制网页文字与来源 W1" }).focus()); await click("复制网页文字与来源 W1");
    act(() => editor.focus()); await act(async () => pendingCopy.reject(new DOMException("Denied", "NotAllowedError")));
    expect((screen.getByLabelText("可复制的网页文字 W1") as HTMLTextAreaElement).readOnly).toBe(true);
    expect(document.activeElement).toBe(editor); expect(editor.value).toBe("正在写笔记");
  });

  it.each(["clear", "question", "scope", "research"])("discards a late clipboard failure after %s", async next => {
    const pending = deferred<void>(); writeClipboard.mockReturnValueOnce(pending.promise);
    await mount(); await click("读取网页正文 W1"); await click("复制网页文字与来源 W1");
    if (next === "clear") await click("清除结果");
    else if (next === "question") fireEvent.change(question(), { target: { value: "新问题" } });
    else if (next === "scope") { await click("本书资料"); await click("联网研究"); }
    else await click("联网查资料");
    await act(async () => pending.reject(new DOMException("Denied", "NotAllowedError")));
    expect(screen.queryByLabelText("可复制的网页文字 W1")).toBeNull();
  });
});

describe("intro-only pages",()=>{
  const intro="【导语】：\n《春》是巴金写的一篇很经典的小说，不同的人读完之后有不同的感受，小编来给大家介绍《春》的读后感分享，来了解一下吧。";
  const source={title:"读《春》",excerpt:intro};
  it("does not turn repeated teaser text into a confirmed match",()=>{
    expect(excerptCheck(source,{text:intro,truncated:false})).toBe("intro");
    expect(excerptCheck(source,{text:"导语：内容节选，点击阅读全文。",truncated:false})).toBe("intro");
    expect(excerptCheck(source,{text:"导语：点击阅读全文。",truncated:true})).toBe("partial");
  });
  it.each([intro+"\n\n这里是正文。", "我读到的导语："+intro, "导语：这段文字介绍了一个普通人的生活。", "小编带大家来了解一下吧。"])("preserves other short text %#",text=>{
    expect(excerptCheck(source,{text,truncated:false})).not.toBe("intro");
  });
  it("shows a separate message on explicit read without refetching",async()=>{
    vi.mocked(generateBookWebResearch).mockImplementationOnce(async(id,input)=>({...answer(id,input.question),scope:"direct_book_review"}));
    vi.mocked(readBookWebSource).mockImplementationOnce(async(id,s)=>({...extracted(id,s),text:intro,truncated:false}));
    render(view());
    await click("联网研究"); await click("本书书评"); await click("联网查资料");
    await click("查看网页依据 W1");
    expect(readBookWebSource).not.toHaveBeenCalled();
    await click("读取网页正文 W1");
    expect(within(reader("W1")).getByLabelText("节选核对 W1").textContent).toContain("可能只读到导语");
    expect(within(reader("W1")).getByText("未确认正文")).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledOnce();
  });
});

describe("article feeds and unrelated cards",()=>{
  const body="人物在离开家乡多年之后重新回到童年生活的地方，看到熟悉又陌生的街道，才明白作者如何通过叙事视角的转换来写出时间流逝带来的失落。";
  const source={title:"重读《海底两万里》",excerpt:body};
  const feed=["新闻甲","推荐","2026-10-11 14:35","新闻乙","推荐","2026-10-11 15:35","点击加载更多","友情链接"].join("\n\n");
  const card="另一个新闻标题\n媒体名称\n2568跟贴\nAPP专享";
  it.each([feed,card,card.replace("跟贴","跟帖")])("flags only unmatched page furniture %#", text=>{
    expect(excerptCheck(source,{text,truncated:false})).toBe("feed");
    expect(excerptCheck(source,{text,truncated:true})).toBe("partial");
    expect(excerptCheck({...source,excerpt:"短节选"},{text,truncated:false})).toBe("short");
  });
  it.each([feed.replace("友情链接",""),feed.replace("点击加载更多",""),card.replace("跟贴","评论"),
    "海底两万里\n"+card, "APP专享", "正文\n推荐\n2026-10-11 14:35\n点击加载更多\n友情链接"])("keeps inconclusive pages unresolved %#",text=>{
    expect(excerptCheck(source,{text,truncated:false})).toBe("absent");
  });
  it("prefers positive correspondence before considering a feed",()=>{
    expect(excerptCheck(source,{text:body+"\n"+feed,truncated:false})).toBe("match");
  });
  it("displays the page warning only after a reader requests the text",async()=>{
    vi.mocked(generateBookWebResearch).mockImplementationOnce(async (id,input)=>{
      const result=answer(id,input.question);
      Object.assign(result.sources[0],source);
      return {...result,scope:"direct_book_review"};
    });
    vi.mocked(readBookWebSource).mockImplementationOnce(async(id,s)=>({...extracted(id,s),text:card,truncated:false}));
    render(view());
    await click("联网研究"); await click("本书书评"); await click("联网查资料");
    await click("查看网页依据 W1");
    expect(readBookWebSource).not.toHaveBeenCalled();
    await click("读取网页正文 W1");
    expect(within(reader("W1")).getByLabelText("节选核对 W1").textContent).toContain("推荐列表");
    expect(within(reader("W1")).getByText("未确认正文")).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledOnce();
  });
});

describe("locked spaces",()=>{
  const notice="首页\n登录\n本空间已被管理员（或客服）锁定。\n本空间现无法正常访问，也无法进行任何操作。\n如需解锁，请联系当地管理员处理。";
  const source={title:"阅读笔记",excerpt:notice};
  const status=(text:string,truncated=false)=>excerptCheck(source,{text,truncated});
  it("rejects even a matching access notice",()=>{
    expect(status(notice)).toBe("locked");
    expect(status(notice.replaceAll("本空间","当前机构空间").replace("当前机构空间现","目前机构空间").replace("锁定","封锁"))).toBe("locked");
  });
  it.each(["登录","本空间已被管理员锁定。","《冬岸》讲述了下列事件。"+notice,notice+"这是小说里的一个情节。",
    notice.replace("管理员","作者"),notice.replace("任何操作","评论"),notice.replace("如需解锁","其他信息")])
    ("does not infer an inaccessible page %#",text=>expect(status(text)).not.toBe("locked"));
  it("does not guess from a truncated page",()=>expect(status(notice,true)).not.toBe("locked"));
  it("does not use a locked page as evidence, and restores the reader after an explicit retry",async()=>{
    vi.mocked(generateBookWebResearch).mockImplementationOnce(async(id,input)=>({...answer(id,input.question),scope:"direct_book_review"}));
    vi.mocked(readBookWebSource).mockImplementationOnce(async(id,s)=>({...extracted(id,s),text:notice,snapshotToken:"A".repeat(32),truncated:false}));
    render(view());
    await click("联网研究");await click("本书书评");await click("联网查资料");
    await click("查看网页依据 W1");await click("读取网页正文 W1");
    expect(within(reader()).getByText("空间已锁定")).toBeTruthy();
    expect(within(reader()).getByLabelText("节选核对 W1").textContent).toContain("未取得文章正文");
    expect(within(reader()).queryByLabelText("查找原文依据 W1")).toBeNull();
    expect(within(reader()).getByLabelText("查看已读取网页 W1")).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledOnce();
    vi.mocked(readBookWebSource).mockImplementationOnce(async(id,s)=>({...extracted(id,s),snapshotToken:"B".repeat(32)}));
    await click("重新读取网页正文 W1");
    expect(within(reader()).queryByText("空间已锁定")).toBeNull();
    expect(within(reader()).getByLabelText("查找原文依据 W1")).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
  });
});

describe("review alternatives within one result",()=>{
  const prose = "对作品里反复出现的时钟意象，作者在不同章节采用多种叙述方法，它既是日常生活的度量，也暗示了人类对离别不可挽回的惆怅。".repeat(3);
  const failed = new BookWebSourceReadError(504,"timeout","BOOK_SOURCE_TIMEOUT");
  function fixture(ids:string[]=["W2","W3"]) {
    vi.mocked(generateBookWebResearch).mockImplementation(async (id, input) => {
      const result=answer(id,input.question);
      result.sources.push({...result.sources[1],id:"W3",title:"第三条",url:"https://more.example.test/3",readToken:"C".repeat(32)});
      result.sources.forEach(s=>s.excerpt=prose);
      return {...result,scope:"direct_book_review",reviewAlternativeIds:ids};
    });
  }
  const options=()=>screen.queryByLabelText("换读其他来源 W1");
  async function setup(ids?:string[]) {
    fixture(ids);
    render(view()); await click("联网研究"); await click("本书书评"); await click("联网查资料");
  }
  it("navigates without prefetching, prioritizes an existing match, and preserves copies and resets", async()=>{
    await setup();
    expect(options()).toBeNull();
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed)
      .mockImplementationOnce(async(id,s)=>({...extracted(id,s),text:prose}));
    await click("读取网页正文 W1");
    expect(within(options()!).getAllByRole("button")[0].textContent).toContain("W2");
    await click("未读 [W3] 第三条");
    expect(document.activeElement?.getAttribute("data-web-source-id")).toBe("W3");
    expect(readBookWebSource).toHaveBeenCalledTimes(1);
    await click("读取网页正文 W3");
    expect(within(options()!).getAllByRole("button")[0].textContent).toContain("已读 · 节选匹配 [W3]");
    await click("已读 · 节选匹配 [W3] 第三条");
    expect(readBookWebSource).toHaveBeenCalledTimes(2);
    await click("复制结果与来源");
    expect(writeClipboard.mock.calls[0][0]).not.toContain("W3");
    await click("联网查资料");
    expect(options()).toBeNull();
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1");
    expect(within(options()!).getAllByRole("button")[0].textContent).toContain("未读 [W2]");
  });
  it("hides failed options and restores a successful primary",async()=>{
    await setup();
    vi.mocked(readBookWebSource).mockRejectedValueOnce(failed).mockRejectedValueOnce(failed)
      .mockImplementationOnce(async(id,s)=>({...extracted(id,s),text:prose}));
    await click("读取网页正文 W1"); await click("未读 [W2] 其他线索"); await click("读取网页正文 W2");
    expect(options()!.textContent).not.toContain("W2");
    expect(options()!.textContent).toContain("W3");
    await click("读取网页正文 W1"); expect(options()).toBeNull();
  });
  it.each([["W1"],["W42"],["W2","W2"]].map(ids=>({ids})))("ignores invalid optional IDs $ids",async({ids})=>{
    await setup(ids); vi.mocked(readBookWebSource).mockRejectedValueOnce(failed);
    await click("读取网页正文 W1"); expect(options()).toBeNull();
  });
  it.each([401,403,410,429])("does not treat %i as a failed page",async code=>{
    await setup();
    vi.mocked(readBookWebSource).mockRejectedValueOnce(new BookWebSourceReadError(code,"try later","BOOK_SOURCE_UNAVAILABLE"));
    await click("读取网页正文 W1"); expect(options()).toBeNull();
  });
  it.each(["正在加载资源，请稍候","当前位置：首页 >> 正文 TOP","首页\n登录\n本空间已被管理员（或客服）锁定。\n本空间现无法正常访问，也无法进行任何操作。\n如需解锁，请联系当地管理员处理。"])("offers options for unusable text %s",async text=>{
    await setup();
    vi.mocked(readBookWebSource).mockImplementationOnce(async(id,s)=>({...extracted(id,s),text,truncated:false}));
    await click("读取网页正文 W1"); expect(options()).toBeTruthy();
    expect(readBookWebSource).toHaveBeenCalledTimes(1);
  });
});

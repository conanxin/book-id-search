import { bookWebReviewGuide, REVIEW_GUIDE_NOTICE } from "./bookWebReviewGuide";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Copy, ExternalLink, Globe } from "lucide-react";
import { useLibraryScope } from "./useLibraryScope";
import { ReviewOptions } from "./BookWebReviewOptions";
import { BookWebSourceReader } from "./BookWebSourceReader";
import { bookWebReviewQuestions, type BookWebReviewQuestions, type BookWebReviewTarget } from "./bookWebReviewQuestions";
import { BookWebSourceComparison } from "./BookWebSourceComparison";
import { BookWebSourceComparisonProvider } from "./BookWebSourceComparisonScope";
import {
  assertBookWebResearchResponse, BOOK_WEB_RESEARCH_EXCERPTS_NOTICE, BOOK_WEB_RESEARCH_LIMITED_NOTICE,
  BOOK_WEB_RESEARCH_BOOK_CLUES_NOTICE, BOOK_WEB_RESEARCH_SELECTED_ISBN_NOTICE,
  bookWebReviewGuideContent, bookWebResearchContent, bookWebResearchErrorMessage, bookWebResearchNeedsIsbnReview, bookWebSourceCluesText,
  generateBookWebResearch, isBookWebResearchAbort, bookWebSourceTextContexts, bookWebTextContextHeading,
  BOOK_WEB_DIRECT_REVIEW_NOTICE, BOOK_WEB_TEXT_CONTEXTS_UNAVAILABLE, BOOK_WEB_TEXT_CONTEXTS_EMPTY, BOOK_WEB_TEXT_CONTEXTS_LIMITED,
  type BookWebResearchResponse, type BookWebResearchSource,
} from "./bookWebResearch";

const EXAMPLES = [
  { label: "内容与背景", scope: "general" as const, question: "查找关于这本书内容、作者背景与出版信息的网页资料。" },
  { label: "本书书评", scope: "direct_book_review" as const, question: "查找直接评论这本书的书评或研究，并提供可核对的网页来源。" },
  { label: "相关研究", scope: "general" as const, question: "查找与这本书主题有关的研究文章和书评资料。" },
  { label: "延伸阅读", scope: "general" as const, question: "查找介绍相关图书或延伸阅读书目的网页资料。" },
];

function SourceBookClues({ source }: { source: BookWebResearchSource }) {
  return <p className="library-meta" aria-label={`本书书目线索 ${source.id}`}>{bookWebSourceCluesText(source)}</p>;
}

function SourceTextContexts({ source }: { source: BookWebResearchSource }) {
  const contexts = bookWebSourceTextContexts(source);
  return <section aria-label={"书目文字上下文 " + source.id}
    data-source-text-contexts={!contexts ? "unavailable" : contexts.items.length > 0 ? "available" : "empty"}>
    {!contexts ? <p className="library-meta">{BOOK_WEB_TEXT_CONTEXTS_UNAVAILABLE}</p>
      : contexts.items.length === 0 ? <p className="library-meta">{BOOK_WEB_TEXT_CONTEXTS_EMPTY}</p>
        : <details className="book-ai-scope">
          <summary>查看书目文字上下文 {source.id}</summary>
          <ol>
            {contexts.items.map(item => <li key={item.field + ":" + item.matchStart + ":" + item.matchEnd + ":" + item.kind}
              data-text-context-id={source.id + ":" + item.field + ":" + item.matchStart + ":" + item.matchEnd + ":" + item.kind}
              data-text-context-kind={item.kind}>
              <p className="library-meta">{bookWebTextContextHeading(item)}</p>
              <blockquote className="book-web-excerpt is-expanded">{item.text}</blockquote>
            </li>)}
          </ol>
        </details>}
    {contexts?.limited && <p className="library-meta">{BOOK_WEB_TEXT_CONTEXTS_LIMITED}</p>}
  </section>;
}

function SelectedSourceExcerpt({ checkExcerpt, source, bookId, generation, researchQuestion, reviewQuestions }: { checkExcerpt: boolean; source: BookWebResearchSource; bookId: string; generation: number; researchQuestion: string; reviewQuestions: BookWebReviewQuestions | null }) {
  const [expanded, setExpanded] = useState(false);
  const excerptId = useId();
  return <li className="book-ai-source book-web-selected-source" data-web-excerpt-source-id={source.id}
    data-book-clues={source.bookClues?.isbn ?? "legacy"}>
    <div className="book-ai-source-heading">
      <a href={source.url} target="_blank" rel="noopener noreferrer" aria-label={`打开所选网页 [${source.id}] ${source.title}`}>
        [{source.id}] {source.title} <ExternalLink size={12} aria-hidden="true" />
      </a>
    </div>
    <p className="book-web-source-url">{source.url}</p>
    {source.pageAge && <p className="library-meta">页面时间：{source.pageAge}</p>}
    <SourceBookClues source={source} />
    <p className="book-web-excerpt-label">搜索结果节选</p>
    <blockquote id={excerptId} className={expanded ? "book-web-excerpt is-expanded" : "book-web-excerpt"}>{source.excerpt}</blockquote>
    <button type="button" className="library-text-button book-web-excerpt-toggle" aria-expanded={expanded} aria-controls={excerptId}
      onClick={() => setExpanded(value => !value)}>{expanded ? "收起搜索节选" : "展开完整搜索节选"}</button>
    {source.truncated && <p className="library-meta">本条搜索节选已截短，可打开网页进一步核对。</p>}
    <SourceTextContexts source={source} />
    <BookWebSourceReader checkExcerpt={checkExcerpt} bookId={bookId} generation={generation} source={source} researchQuestion={researchQuestion} reviewQuestions={reviewQuestions} />
  </li>;
}

/** A read-only research task, unmounted when its book, session or sidebar scope changes. */
export function BookWebResearch({ bookId, generation, reviewBook }: { bookId: string; generation: number; reviewBook?: BookWebReviewTarget }) {
  const { run, current } = useLibraryScope(generation);
  const [question, setQuestion] = useState("");
  const [researchScope, setResearchScope] = useState<"general" | "direct_book_review">("general");
  const [response, setResponse] = useState<BookWebResearchResponse | null>(null);
  const [reviewQuestions, setReviewQuestions] = useState<BookWebReviewQuestions | null>(null);
  const [resultRevision, setResultRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [activeSource, setActiveSource] = useState<string | null>(null);
  const questionId = useId();
  const sequence = useRef(0);
  const active = useRef<AbortController | null>(null);
  const taskRoot = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const questionField = useRef<HTMLTextAreaElement>(null);
  const sourceElements = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => () => { sequence.current += 1; active.current?.abort(); }, []);
  useEffect(() => {
    if (response && taskRoot.current?.contains(document.activeElement)) resultHeading.current?.focus({ preventScroll: true });
  }, [response]);
  useEffect(() => {
    if (copyFallback && taskRoot.current?.contains(document.activeElement)) {
      copyField.current?.focus(); copyField.current?.select();
    }
  }, [copyFallback]);
  useEffect(() => {
    if (sourcesOpen && activeSource) sourceElements.current[activeSource]?.focus();
  }, [sourcesOpen, activeSource]);

  function clearResult() {
    setResultRevision(value => value + 1);
    setResponse(null); setReviewQuestions(null); setCopying(false); setCopyFallback(null); setMessage("");
    setSourcesOpen(false); setActiveSource(null);
  }
  function cancel() {
    sequence.current += 1; active.current?.abort(); active.current = null; setLoading(false);
  }
  function clear() { cancel(); clearResult(); setError(null); }
  function changeQuestion(value: string) { clear(); setQuestion(value); setResearchScope("general"); }
  async function research(event: FormEvent) {
    event.preventDefault();
    if (active.current) return;
    const asked = question.trim();
    if (!asked || asked.length > 1000) { setError("请填写想研究的问题，最多 1,000 字符。"); return; }
    clearResult(); setError(null); setLoading(true);
    // Capture only this request's public target; later prop changes cannot relabel its results.
    const nextReviewQuestions = researchScope === "direct_book_review" ? bookWebReviewQuestions(reviewBook) : null;
    const request = ++sequence.current, controller = new AbortController();
    active.current = controller;
    try {
      const value = await run(signal => {
        const abort = () => controller.abort();
        signal.addEventListener("abort", abort, { once: true });
        return generateBookWebResearch(bookId, { question: asked,
          ...(researchScope === "direct_book_review" ? { scope: researchScope } : {}) }, controller.signal)
          .finally(() => signal.removeEventListener("abort", abort));
      });
      if (request !== sequence.current || controller.signal.aborted || !current()) return;
      assertBookWebResearchResponse(value, bookId, asked,
        researchScope === "direct_book_review" ? researchScope : undefined);
      setResponse(value); setReviewQuestions(nextReviewQuestions);
    } catch (e) {
      if (request === sequence.current && current() && !controller.signal.aborted && !isBookWebResearchAbort(e)) setError(bookWebResearchErrorMessage(e));
    } finally {
      if (request === sequence.current && current()) { active.current = null; setLoading(false); }
    }
  }
  async function copyResult(guideOnly = false) {
    if (!response || response.sources.length === 0 || copying || !current()) return;
    let content: string;
    try { content = guideOnly ? bookWebReviewGuideContent(response) : bookWebResearchContent(response); }
    catch (e) { setError(bookWebResearchErrorMessage(e)); return; }
    const request = sequence.current;
    const stillCurrent = () => request === sequence.current && current();
    setCopying(true); setCopyFallback(null); setMessage("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(content);
      if (stillCurrent()) setMessage(guideOnly ? "已复制待核对片段与出处。" : response.source === "unselected_sources"
        ? "已复制待核对的网页资料与出处。" : response.source === "insufficient_sources"
          ? "已复制现有网页来源与资料不足说明。" : "已复制所选节选与网页来源。");
    } catch {
      if (stillCurrent()) {
        setCopyFallback(content); setMessage("无法自动复制，请在下方选择文字并手动复制。");
      }
    } finally { if (stillCurrent()) setCopying(false); }
  }
  function showSource(id: string) {
    setSourcesOpen(true); setActiveSource(id);
    if (sourcesOpen) sourceElements.current[id]?.focus();
  }

  const groups = useMemo(() => response ? bookWebReviewGuide(response) : [], [response]);
  const reviewGuide = groups.length > 0 && <section className="book-web-review-guide" aria-label="待核对的书评线索">
    <h4>待核对的书评线索（{groups.length} 组）</h4>
    <p className="library-meta">{REVIEW_GUIDE_NOTICE}</p>
    <ol>
      {groups.map(group => <li key={group[0].source.id}>
        <span className="library-tag">{group[0].label}</span>
        <blockquote>{group[0].text}</blockquote>
        {group.length > 1 && <p className="library-meta">以下 {group.length} 条节选高度重合，展示 {group[0].source.id} 的片段。</p>}
        {group.map(({ source }) => <button key={source.id} type="button" className="library-text-button"
          onClick={() => showSource(source.id)}>核对 {source.id} · {source.title}</button>)}
      </li>)}
    </ol>
    <button type="button" className="library-text-button" disabled={copying}
      onClick={() => void copyResult(true)}>复制待核对片段与出处</button>
  </section>;

  const allSourceCards = response ? <ol className="book-ai-source-list">
    {response.sources.map(source => <li key={source.id} className="book-ai-source" data-web-source-id={source.id}
      data-book-clues={source.bookClues?.isbn ?? "legacy"} tabIndex={-1} ref={element => { sourceElements.current[source.id] = element; }}>
      <div className="book-ai-source-heading">
        <a href={source.url} target="_blank" rel="noopener noreferrer">[{source.id}] {source.title} <ExternalLink size={12} aria-hidden="true" /></a>
        {response.citedSourceIds.includes(source.id) && <span className="library-tag">已选中</span>}
      </div>
      <p className="book-web-source-url">{source.url}</p>
      {source.pageAge && <p className="library-meta">页面时间：{source.pageAge}</p>}
      {response.scope === "direct_book_review" && Array.isArray(response.otherSelectionIds)
        && response.otherSelectionIds.includes(source.id) && !response.citedSourceIds.includes(source.id)
        && <p className="library-meta">选本题名不同，收录篇目待核对。此条仅供对照。</p>}
      <SourceBookClues source={source} />
      <p className="book-web-excerpt-label">搜索结果节选</p>
      <blockquote>{source.excerpt}</blockquote>
      {source.truncated && <p className="library-meta">本条搜索节选已截短，可打开网页进一步核对。</p>}
      <SourceTextContexts source={source} />
      {!response.citedSourceIds.includes(source.id) && <BookWebSourceReader checkExcerpt={response.scope === "direct_book_review"} bookId={bookId} generation={generation} source={source} researchQuestion={response.question} reviewQuestions={reviewQuestions} />}
    </li>)}
  </ol> : null;

  return <div ref={taskRoot} className="book-ai-task book-web-research" aria-busy={loading}>
    <p className="book-ai-mode-description">真实搜索网页，由 AI 挑选相关资料。先看搜索节选，再按需读取网页文字。</p>
    <details className="book-ai-scope">
      <summary>联网研究会使用哪些资料？</summary>
      <div className="book-ai-limits" aria-label="联网研究资料范围">
        使用公开的书目信息和你输入的问题搜索网页，AI 从搜索结果中挑选相关资料，页面直接展示来源节选。不会读取你的补充介绍、笔记或微信读书记录。
        <br />搜索节选不等于网页全文。点击“读取网页正文”后，会单独获取该公开网页并自动提取可读文字；提取可能不完整，也不代表已读过电子书。原文中的事实和版本信息仍需打开来源核对。
      </div>
    </details>
    <form aria-label="联网查资料" onSubmit={event => void research(event)}>
      <label className="library-field" htmlFor={questionId}><span>联网研究问题</span>
        <textarea ref={questionField} id={questionId} rows={4} value={question} required maxLength={1000}
          onChange={event => changeQuestion(event.target.value)} placeholder="例如：这本书有哪些相关研究？哪些图书适合对照阅读？" />
      </label>
      <div className="book-web-examples" role="group" aria-label="研究问题示例">
        {EXAMPLES.map(example => <button key={example.label} type="button" className="library-text-button"
          onClick={() => { changeQuestion(example.question); setResearchScope(example.scope); questionField.current?.focus(); }}>{example.label}</button>)}
      </div>
      {researchScope === "direct_book_review" && <p className="library-field-hint" role="status">{BOOK_WEB_DIRECT_REVIEW_NOTICE}</p>}
      <div className="library-actions">
        <button type="submit" className="library-button library-button--primary" disabled={loading}>
          <Globe size={16} aria-hidden="true" />{loading ? "正在搜索与挑选…" : "联网查资料"}
        </button>
        {loading && <button type="button" className="library-button library-button--quiet" onClick={cancel}>取消研究</button>}
      </div>
      <p className="library-field-hint">每次围绕当前问题重新搜索。结果仅在当前页面保留。</p>
    </form>
    {loading && <p className="library-status" role="status">正在查找网页并挑选相关资料，请稍候。</p>}
    {error && <p className="library-error" role="alert">{error}</p>}
    {response && <BookWebSourceComparisonProvider key={resultRevision} bookId={bookId} sources={response.sources}>
      <ReviewOptions response={response} showSource={showSource}>
      <div className="book-ai-result">
      <div className="book-ai-result-heading">
        <h3 ref={resultHeading} tabIndex={-1}>{response.source === "insufficient_sources" ? "本次搜索资料不足" : response.draft.title}</h3>
        <span className="library-tag">{response.source === "unselected_sources" ? "未自动挑选" : response.source === "web_research" ? "请核对网页来源" : "资料不足"}</span>
      </div>
      <p className="book-ai-question-note">本次问题：{response.question}</p>
      {response.scope === "direct_book_review" && <p className="book-web-selection-notice">{BOOK_WEB_DIRECT_REVIEW_NOTICE}</p>}
      <p className="book-web-selection-notice" aria-label="书目线索核对范围">{BOOK_WEB_RESEARCH_BOOK_CLUES_NOTICE}</p>
      {bookWebResearchNeedsIsbnReview(response) && <p className="library-status" role="status">{BOOK_WEB_RESEARCH_SELECTED_ISBN_NOTICE}</p>}
      {response.search.limited === true && <p className="library-status" role="status">{BOOK_WEB_RESEARCH_LIMITED_NOTICE}</p>}
      <details className="book-ai-sources book-web-queries">
        <summary>本次实际搜索词（{response.search.queries.length}）</summary>
        <ul aria-label="本次实际搜索词">{response.search.queries.map((query, index) => <li key={`${index}:${query}`}>{query}</li>)}</ul>
      </details>
      <BookWebSourceComparison bookId={bookId} generation={generation} initialQuestion={response.question} />
      {response.source === "unselected_sources" ? <section aria-label="待核对的网页资料">
        <p className="book-web-selection-notice">{response.draft.content}</p>
        {response.manualReviewIds?.length ? <div role="group" aria-label="手动核读候选">
          <p>筛选服务未接受本次请求。以下候选可手动核读，未计入推荐。</p>
          {response.manualReviewIds.map(id => <button key={id} type="button" className="library-text-button"
            onClick={() => showSource(id)}>核读候选 {id} · {response.sources.find(s => s.id === id)?.title}</button>)}
        </div> : null}
        {reviewGuide}
        {allSourceCards}
      </section> : response.source === "insufficient_sources" ? <div className="library-empty">{response.draft.content}</div> : <>
        <div role="region" aria-label="联网研究结果">
          <p className="book-web-selection-notice">{BOOK_WEB_RESEARCH_EXCERPTS_NOTICE}</p>
          <ol className="book-ai-source-list">
            {response.citedSourceIds.map(id => <SelectedSourceExcerpt checkExcerpt={response.scope === "direct_book_review"} key={id} bookId={bookId} generation={generation} researchQuestion={response.question} reviewQuestions={reviewQuestions} source={response.sources.find(source => source.id === id)!} />)}
          </ol>
        </div>
        <div className="book-ai-citations" aria-label="AI 选中的网页资料">
          {response.citedSourceIds.map(id => <button key={id} type="button" className="library-text-button" onClick={() => showSource(id)}>查看网页依据 {id}</button>)}
        </div>
      </>}
      {response.source !== "unselected_sources" && reviewGuide}
      <div className="library-actions">
        {response.sources.length > 0 && <button type="button" className="library-button" disabled={copying} onClick={() => void copyResult()}>
          <Copy size={16} aria-hidden="true" />{response.source === "insufficient_sources" ? "复制现有来源" : "复制结果与来源"}
        </button>}
        <button type="button" className="library-button library-button--quiet" onClick={clear}>清除结果</button>
      </div>
      {copyFallback !== null && <label className="library-field"><span>可复制的研究结果</span>
        <textarea ref={copyField} rows={8} value={copyFallback} readOnly onFocus={event => event.currentTarget.select()} />
      </label>}
      <p className="library-status" role="status" aria-live="polite">{message}</p>
      {response.source !== "unselected_sources" && response.sources.length > 0 && <details className="book-ai-sources" open={sourcesOpen} onToggle={event => setSourcesOpen(event.currentTarget.open)}>
        <summary>查看本次网页来源（{response.sources.length}）</summary>
        {allSourceCards}
      </details>}
      </div>
      </ReviewOptions>
    </BookWebSourceComparisonProvider>}
  </div>;
}

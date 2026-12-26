import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { isBookWebResearchAbort, type BookWebResearchSource } from "./bookWebResearch";
import {
  assertBookWebSourceReadResponse, bookWebSourceContent, bookWebSourceReadErrorMessage, readBookWebSource,
  type BookWebSourceReadResponse,
} from "./bookWebSourceReader";
import { BookWebSourceEvidence } from "./BookWebSourceEvidence";
import { useBookWebSourceComparisonRegistration } from "./BookWebSourceComparisonScope";
import type { BookWebSourcePassage } from "./bookWebSourceEvidence";
import type { BookWebReviewQuestions } from "./bookWebReviewQuestions";
import { useLibraryScope } from "./useLibraryScope";

import { ReviewChoices, sourceFailure, useReviewReadState } from "./BookWebReviewOptions";
import { excerptCheck, excerptMessages } from "./bookWebSourceOverlap";

interface Props { checkExcerpt?: boolean; bookId: string; generation: number; source: BookWebResearchSource; researchQuestion?: string; reviewQuestions?: BookWebReviewQuestions | null }

/** Each source belongs to one search result; older responses without a read token remain excerpt-only. */
export function BookWebSourceReader(props: Props) {
  if (!props.source.readToken) {
    if (!props.checkExcerpt) return null;
    // Only a nonstandard port establishes this limitation. Old results can
    // lack a token for unrelated reasons. Never infer a new URL or grant.
    try {
      const url = new URL(props.source.url);
      if (!/^https?:$/.test(url.protocol) || !url.port || ["80", "443"].includes(url.port)) return null;
    } catch { return null; }
    return <>
      <p className="library-meta">此链接的端口不支持站内读取。可点击原链接自行核对。</p>
      <ReviewChoices id={props.source.id} />
    </>;
  }
  return <SourceReader key={JSON.stringify([props.bookId, props.generation, props.source.id, props.source.url, props.source.readToken])} {...props} />;
}

function SourceReader({ checkExcerpt, bookId, generation, source, researchQuestion = "", reviewQuestions }: Props) {
  const { run, current } = useLibraryScope(generation);
  const [response, setResponse] = useState<BookWebSourceReadResponse | null>(null);
  const correspondence = useMemo(() => checkExcerpt && response ? excerptCheck(source, response) : null,
    [checkExcerpt, response, source]);
  const locked = correspondence === "locked";
  const [loading, setLoading] = useState(false);
  const [readRevision, setReadRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const unmatched = correspondence && correspondence !== "match" && correspondence !== "short" && correspondence !== "partial";
  const offer = !loading && (response ? !!unmatched : unavailable);
  useReviewReadState(source.id, loading ? "busy" : correspondence === "match" ? "matched"
    : offer ? "failed" : response ? "checked" : "unread");
  const [expanded, setExpanded] = useState(false);
  const [highlight, setHighlight] = useState<BookWebSourcePassage | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const bodyId = useId();
  const sequence = useRef(0);
  const active = useRef<AbortController | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const resultHeading = useRef<HTMLParagraphElement>(null);
  const highlightedText = useRef<HTMLElement>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const invalidateComparison = useBookWebSourceComparisonRegistration(source, locked ? null : response, loading);

  useEffect(() => () => { sequence.current += 1; active.current?.abort(); }, []);
  useEffect(() => {
    if (response && root.current?.contains(document.activeElement)) resultHeading.current?.focus({ preventScroll: true });
  }, [response]);
  useEffect(() => {
    if (highlight && root.current?.contains(document.activeElement)) {
      highlightedText.current?.focus({ preventScroll: true });
      highlightedText.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [highlight]);
  useEffect(() => {
    if (copyFallback && root.current?.contains(document.activeElement)) {
      copyField.current?.focus(); copyField.current?.select();
    }
  }, [copyFallback]);

  function cancel() {
    sequence.current += 1; active.current?.abort(); active.current = null; setLoading(false);
  }
  function clear() {
    invalidateComparison(); cancel(); setUnavailable(false); setResponse(null); setError(null); setExpanded(false); setHighlight(null);
    setCopying(false); setCopyFallback(null); setMessage("");
  }
  async function read() {
    if (active.current || !current()) return;
    invalidateComparison();
    setReadRevision(value => value + 1);
    setUnavailable(false); setError(null); setLoading(true); setExpanded(false); setHighlight(null);
    setCopying(false); setCopyFallback(null); setMessage("");
    const request = ++sequence.current, controller = new AbortController();
    active.current = controller;
    try {
      const value = await run(signal => {
        const abort = () => controller.abort();
        signal.addEventListener("abort", abort, { once: true });
        return readBookWebSource(bookId, source, controller.signal)
          .finally(() => signal.removeEventListener("abort", abort));
      });
      if (request !== sequence.current || controller.signal.aborted || !current()) return;
      assertBookWebSourceReadResponse(value, bookId, source);
      setResponse(value);
    } catch (e) {
      if (request === sequence.current && current() && !controller.signal.aborted && !isBookWebResearchAbort(e)) {
        setUnavailable(sourceFailure(e));
        setError(bookWebSourceReadErrorMessage(e));
      }
    } finally {
      if (request === sequence.current && current()) { active.current = null; setLoading(false); }
    }
  }
  async function copyText() {
    if (!response || copying || !current()) return;
    let content: string;
    try { content = bookWebSourceContent(response, source); }
    catch (e) { setError(bookWebSourceReadErrorMessage(e)); return; }
    const request = sequence.current;
    const stillCurrent = () => request === sequence.current && current();
    setCopying(true); setCopyFallback(null); setMessage("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(content);
      if (stillCurrent()) setMessage("已复制网页文字、来源与读取时间。");
    } catch {
      if (stillCurrent()) {
        setCopyFallback(content); setMessage("无法自动复制，请在下方选择文字并手动复制。");
      }
    } finally { if (stillCurrent()) setCopying(false); }
  }
  function locate(passage: BookWebSourcePassage | null) {
    setHighlight(passage ? { ...passage } : null);
    if (passage) setExpanded(true);
  }

  return <div ref={root} className="book-web-source-reader" data-web-reader-source-id={source.id} aria-busy={loading}>
    {!response && <>
      <p className="library-meta">{error ? "未提取网页文字，搜索节选仍保留。" : "当前仅有搜索节选，可按需读取公开网页文字。"}</p>
      <div className="library-actions">
        <button type="button" className="library-button library-button--quiet" disabled={loading}
          aria-label={`读取网页正文 ${source.id}`} onClick={() => void read()}>
          {loading ? "正在读取网页…" : error ? "重试读取网页正文" : "读取网页正文"}
        </button>
      </div>
    </>}
    {loading && <div>
      <p className="library-status" role="status">正在提取这个网页的可读文字。</p>
      <button type="button" className="library-text-button" aria-label={"取消读取网页 " + source.id} onClick={cancel}>取消读取</button>
    </div>}
    {error && <p className="library-error" role="alert">{error}</p>}
    {!response && offer && <ReviewChoices id={source.id} />}
    {response && <section aria-label={`网页可读文字 ${source.id}`}>
      <div className="book-ai-source-heading">
        <p ref={resultHeading} tabIndex={-1} className="book-web-excerpt-label">网页可读文字（自动提取）</p>
        <span className="library-tag">{locked ? "空间已锁定" : correspondence === "navigation" || correspondence === "placeholder" || correspondence === "intro" || correspondence === "feed"
          ? "未确认正文" : "已提取网页文字"}</span>
      </div>
      {correspondence && <p className="library-meta" aria-label={"节选核对 " + source.id}>
        <strong>节选核对</strong>　{excerptMessages[correspondence]}
      </p>}
      {offer && <ReviewChoices id={source.id} />}
      <p className="library-meta">{response.title}</p>
      <a className="library-text-button" href={response.finalUrl} target="_blank" rel="noopener noreferrer"
        aria-label={`查看已读取网页 ${source.id}`}>查看网页 <ExternalLink size={12} aria-hidden="true" /></a>
      <p className="book-web-source-url">{response.finalUrl}</p>
      {response.finalUrl !== response.requestedUrl && <p className="library-meta">此链接已跳转；搜索时的原链接仍保留在上方。</p>}
      <p className="library-meta">读取时间：<time dateTime={response.fetchedAt}>{response.fetchedAt}</time></p>
      <p className="library-meta">自动提取的网页文字可能不完整，不代表已读取原书。</p>
      {response.truncated && <p className="library-meta">本次提取已截短，可打开网页查看余下内容。</p>}
      {error && <p className="library-meta">重新读取未完成，仍保留上次成功读取的网页文字。</p>}
      <blockquote id={bodyId} className={"book-web-page-text book-web-readable-text" + (expanded ? " is-expanded" : "")}>
        {highlight ? <>{response.text.slice(0, highlight.start)}<mark ref={highlightedText} tabIndex={-1}
          data-web-source-highlight={highlight.id} aria-label={"原文片段 " + highlight.id + " " + source.id}>{highlight.text}</mark>{response.text.slice(highlight.end)}</> : response.text}
      </blockquote>
      <button type="button" className="library-text-button book-web-excerpt-toggle" aria-expanded={expanded} aria-controls={bodyId}
        aria-label={`${expanded ? "收起" : "展开"}网页文字 ${source.id}`} onClick={() => setExpanded(value => !value)}>
        {expanded ? "收起网页文字" : "展开已提取文字"}
      </button>
      <div className="library-actions">
        <button type="button" className="library-button" disabled={copying} aria-label={`复制网页文字与来源 ${source.id}`} onClick={() => void copyText()}>
          <Copy size={16} aria-hidden="true" />复制文字与来源
        </button>
        <button type="button" className="library-text-button" disabled={loading} aria-label={"重新读取网页正文 " + source.id}
          onClick={() => void read()}>重新读取网页正文</button>
        <button type="button" className="library-text-button" aria-label={"清除网页正文 " + source.id} onClick={clear}>清除已读文字</button>
      </div>
      {!loading && !locked && <BookWebSourceEvidence key={readRevision} snapshot={response} source={source} generation={generation}
        initialQuestion={reviewQuestions?.initialQuestion ?? researchQuestion} questionPresets={reviewQuestions?.presets} onLocate={locate} />}
    </section>}
    {copyFallback !== null && <label className="library-field"><span>可复制的网页文字 {source.id}</span>
      <textarea ref={copyField} rows={8} value={copyFallback} readOnly onFocus={event => event.currentTarget.select()} />
    </label>}
    <p className="library-status" role="status" aria-live="polite">{message}</p>
  </div>;
}

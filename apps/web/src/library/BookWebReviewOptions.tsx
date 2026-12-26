import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { BookWebResearchResponse, BookWebResearchSource } from "./bookWebResearch";
import { BookWebSourceReadError } from "./bookWebSourceReader";

type State = "unread" | "busy" | "matched" | "failed" | "checked";
type Options = {
  failedSites: Set<string>;
  selected: string[];
  choices: BookWebResearchSource[];
  copies: Map<string, BookWebResearchSource[]>;
  states: Record<string, State>;
  report: (id: string, state: State) => void;
  showSource: (id: string) => void;
};
const Context = createContext<Options | null>(null);

export function sourceFailure(error: unknown) {
  return error instanceof BookWebSourceReadError && ![401, 403, 410, 429].includes(error.status)
    && /^BOOK_SOURCE_(?:BLOCKED|UNREADABLE|UNAVAILABLE|TIMEOUT|TOO_LARGE|UNSUPPORTED)$/.test(error.code ?? "");
}

// Invalid optional hints must not invalidate the source cards or introduce new URLs.
export function optionsFor(response: BookWebResearchResponse) {
  const { reviewAlternativeIds: ids, sources, citedSourceIds } = response;
  if (response.scope !== "direct_book_review" || response.source !== "web_research"
    || !Array.isArray(ids) || !ids.length || ids.length > sources.length) return [];
  const cards = sources.filter(s => ids.includes(s.id) && !citedSourceIds.includes(s.id));
  return cards.length === ids.length ? cards.filter(s => s.readToken) : [];
}

// A copy can belong to only one selected card. Never treat it as independent evidence.
function copiesFor(response: BookWebResearchResponse) {
  const { reviewCopies, sources, citedSourceIds, reviewAlternativeIds } = response;
  const copies = new Map<string, BookWebResearchSource[]>();
  if (response.scope !== "direct_book_review" || response.source !== "web_research"
    || !Array.isArray(reviewCopies) || reviewCopies.length > sources.length) return copies;
  const readable = new Map(sources.filter(s => s.readToken).map(s => [s.id, s]));
  for (const pair of reviewCopies) {
    if (!pair || typeof pair !== "object" || Array.isArray(pair) || Object.keys(pair).length !== 2) continue;
    const { sourceId, copyId } = pair;
    const card = readable.get(copyId);
    if (!card || !sources.some(s => s.id === sourceId) || !citedSourceIds.includes(sourceId) || citedSourceIds.includes(copyId)
      || (Array.isArray(reviewAlternativeIds) && reviewAlternativeIds.includes(copyId))
      || reviewCopies.filter(other => other?.copyId === copyId).length !== 1) continue;
    copies.set(sourceId, [...(copies.get(sourceId) ?? []), card]);
  }
  return copies;
}

function site(card: BookWebResearchSource) {
  try { return new URL(card.url).hostname.replace(/^(?:www|m|mobile|wap)\./iu, ""); }
  catch { return ""; }
}

// Mounted inside the keyed search result. No page text, tokens or cross-search history are stored.
export function ReviewOptions({ response, showSource, children }: {
  response: BookWebResearchResponse; showSource: Options["showSource"]; children: ReactNode;
}) {
  const [states, setStates] = useState<Record<string, State>>({});
  const report = useCallback((id: string, state: State) => {
    setStates(old => (old[id] ?? "unread") === state ? old : { ...old, [id]: state });
  }, []);
  const choices = optionsFor(response);
  const copies = copiesFor(response);
  const selected = response.citedSourceIds;
  const failedSites = new Set(response.sources.filter(s => states[s.id] === "failed").map(site).filter(Boolean));
  const options = choices.length || copies.size ? { failedSites, selected, choices, copies, states, showSource, report } : null;
  // A successful single citation can invite further reading. Never present
  // an ambiguous copy hint as a second article, even on a malformed response.
  const more = selected.length === 1 && states[selected[0]] === "matched";
  return <Context.Provider value={options}>
    {children}
    {options && more && <ChoiceList id={selected[0]} options={options} mode="more"
      choices={choices.filter(s => !Array.isArray(response.reviewCopies)
        || !response.reviewCopies.some(pair => pair?.copyId === s.id))} />}
  </Context.Provider>;
}

export function useReviewReadState(id: string, state: State) {
  const report = useContext(Context)?.report;
  useEffect(() => { report?.(id, state); }, [id, state, report]);
}

export function ReviewChoices({ id }: { id: string }) {
  const ctx = useContext(Context);
  if (!ctx || !ctx.selected.includes(id)) return null;
  return <>
    <ChoiceList id={id} options={ctx} choices={ctx.copies.get(id) ?? []} mode="copy" />
    <ChoiceList id={id} options={ctx} choices={ctx.choices} mode="failure" />
  </>;
}

function ChoiceList({ id, options, choices, mode }: {
  id: string; options: Options; choices: BookWebResearchSource[]; mode: "copy" | "failure" | "more";
}) {
  const { states, showSource } = options;
  const matched = choices.filter(s => states[s.id] === "matched");
  const unread = choices.filter(s => !states[s.id] || states[s.id] === "unread");
  if (!matched.length && !unread.length) return null;
  // No additional requests or stored host reputation. Prefer a different
  // site after a failure, preserving rank within each group.
  const failedHere = (card: BookWebResearchSource) => options.failedSites.has(site(card));
  const other = unread.filter(card => !failedHere(card));
  const same = unread.filter(failedHere);
  const buttons = matched.concat(other, same).map(s => <div key={s.id}>
    <button type="button" className="library-text-button" onClick={() => showSource(s.id)}>
      {states[s.id] === "matched" ? "已读 · 节选匹配" : "未读"} [{s.id}] {s.title}
    </button>
  </div>);
  if (mode === "more") return <details className="book-ai-sources" aria-label={"其他候选（未引用） " + id}>
    <summary>其他候选（未引用）</summary>
    <p className="library-meta">这些候选来自本次搜索，未加入推荐或复制结果。点击标题定位到来源卡片，网页正文需手动读取。</p>
    {buttons}
  </details>;
  const sameReview = mode === "copy";
  return <section className="book-ai-scope" aria-label={(sameReview ? "同稿换页 " : "换读其他来源 ") + id}>
    <strong>{sameReview ? "疑似同稿，换个页面看看" : "换个来源看看"}</strong>
    <p className="library-meta">{sameReview
      ? "本次搜索中的这些页面可能是同一篇书评，不计作第二篇，原引用不变。点击定位到来源卡片，未读页面需手动读取。"
      : "以下是同次搜索的其他候选。点击可查看原卡片，未读的网页需另行点击读取。"}</p>
    {same.length > 0 && other.length > 0 && <p className="library-meta">本次读取失败的网站已排在其他未读来源之后。</p>}
    {buttons}
  </section>;
}

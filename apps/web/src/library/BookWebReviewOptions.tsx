import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { BookWebResearchResponse, BookWebResearchSource } from "./bookWebResearch";
import { BookWebSourceReadError } from "./bookWebSourceReader";

type State = "unread" | "busy" | "matched" | "failed" | "checked";
type Options = {
  selected: string[];
  choices: BookWebResearchSource[];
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

// Mounted inside the keyed search result. No page text, tokens or cross-search history are stored.
export function ReviewOptions({ response, showSource, children }: {
  response: BookWebResearchResponse; showSource: Options["showSource"]; children: ReactNode;
}) {
  const [states, setStates] = useState<Record<string, State>>({});
  const report = useCallback((id: string, state: State) => {
    setStates(old => (old[id] ?? "unread") === state ? old : { ...old, [id]: state });
  }, []);
  const choices = optionsFor(response);
  return <Context.Provider value={choices.length ? {
    selected: response.citedSourceIds, choices, states, showSource, report,
  } : null}>{children}</Context.Provider>;
}

export function useReviewReadState(id: string, state: State) {
  const report = useContext(Context)?.report;
  useEffect(() => { report?.(id, state); }, [id, state, report]);
}

export function ReviewChoices({ id }: { id: string }) {
  const ctx = useContext(Context);
  if (!ctx || !ctx.selected.includes(id)) return null;
  const { states, choices, showSource } = ctx;
  const matched = choices.filter(s => states[s.id] === "matched");
  const unread = choices.filter(s => !states[s.id] || states[s.id] === "unread");
  if (!matched.length && !unread.length) return null;
  return <section className="book-ai-scope" aria-label={"换读其他来源 " + id}>
    <strong>换个来源看看</strong>
    <p className="library-meta">以下是同次搜索的其他候选。点击可查看原卡片，未读的网页需另行点击读取。</p>
    {matched.concat(unread).map(s => <div key={s.id}>
      <button type="button" className="library-text-button" onClick={() => showSource(s.id)}>
        {states[s.id] === "matched" ? "已读 · 节选匹配" : "未读"} [{s.id}] {s.title}
      </button>
    </div>)}
  </section>;
}

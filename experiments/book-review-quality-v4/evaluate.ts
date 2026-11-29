/** Replay two pure guards over the same captured selector output; no network. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { assessBookReviewCandidate as candidate } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { assessBookReviewCandidate as baseline } from "./baseline-p4.js";
import { summarize } from "../book-review-quality-v1/evaluate.js";

const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
function clean(value: string) {
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd").trim();
}
function urlKey(value: string) { const url = new URL(value); url.hash = ""; return url.toString(); }
const manifest = JSON.parse(readFileSync(process.argv[2], "utf8"));
const groups: Record<string, any[]> = {};
const tasks = manifest.tasks.map((task: any) => {
  const bytes = readFileSync(task.receipt), capture = JSON.parse(bytes.toString());
  const selected: string[] = capture.trace?.selector_result?.ok
    ? JSON.parse(capture.trace.selector_result.content).sourceIds ?? [] : [];
  const labels = task.labels ?? [];
  const rows = (capture.response?.sources ?? []).map((source: any) => {
    const raw = capture.trace.search_client_result.results.find((item: any) => urlKey(item.url) === source.url);
    if (!raw) throw Error("CAPTURE_SOURCE_NOT_FOUND");
    const title = clean(raw.title).replace(/\s+/g, " "), excerpt = clean(raw.excerpt);
    if (!title.startsWith(source.title) || !excerpt.startsWith(source.excerpt)) throw Error("CAPTURE_PREFIX_MISMATCH");
    const cut = { title: source.title.length < title.length, excerpt: source.excerpt.length < excerpt.length };
    const prior = baseline(source, capture.catalog, cut), next = candidate(source, capture.catalog, cut);
    const annotation = labels.find((row: any) => (row.sourceId ?? row.id) === source.id);
    const label = annotation?.snippetCandidate ?? annotation?.label ?? "uncertain";
    if (!["yes", "no", "uncertain"].includes(label)) throw Error("INVALID_LABEL");
    return { task: task.task, id: source.id, url: source.url, title: source.title,
      input_sha256: hash(JSON.stringify({ title: source.title, excerpt: source.excerpt })), cut,
      label, annotation_present: !!annotation, annotation_reason: annotation?.reason ?? null,
      model_selected: selected.includes(source.id),
      baseline: { eligible: prior.eligible, retained: selected.includes(source.id) && prior.eligible, evidence: prior },
      candidate: { eligible: next.eligible, retained: selected.includes(source.id) && next.eligible, evidence: next } };
  });
  const actualPolicy = task.actual_policy === "baseline" ? "baseline" : "candidate";
  const replay = selected.filter(id => rows.some((row: any) => row.id === id && row[actualPolicy].eligible));
  if (JSON.stringify(replay) !== JSON.stringify(capture.response?.citedSourceIds ?? [])) throw Error("ACTUAL_PIPELINE_REPLAY_MISMATCH");
  (groups[task.group] ??= []).push(...rows);
  return { task: task.task, group: task.group, capture_sha256: hash(bytes),
    capture_commit: capture.git?.head ?? null, catalog: capture.catalog, status: capture.status,
    counts: capture.counts, client_sources: capture.trace?.search_client_result?.results?.length ?? 0,
    search_calls: capture.response?.search?.calls?.length ?? 0,
    selected_ids: selected, actual_retained_ids: capture.response?.citedSourceIds ?? [],
    baseline_retained_ids: selected.filter(id => rows.some((row: any) => row.id === id && row.baseline.eligible)),
    candidate_retained_ids: selected.filter(id => rows.some((row: any) => row.id === id && row.candidate.eligible)),
    exact_replay_matches: true, read_summary: capture.read_summary, rows };
});
const summaries = Object.fromEntries(Object.entries(groups).map(([group, rows]) => [group,
  { count: rows.length, labelled: rows.filter(row => row.annotation_present).length,
    baseline_guard: summarize(rows.map(row => ({ label: row.label, admitted: row.baseline.eligible }))),
    candidate_guard: summarize(rows.map(row => ({ label: row.label, admitted: row.candidate.eligible }))),
    baseline_final: summarize(rows.map(row => ({ label: row.label, admitted: row.baseline.retained }))),
    candidate_final: summarize(rows.map(row => ({ label: row.label, admitted: row.candidate.retained }))) }]));
const output = { task_id: "BOOK_REVIEW_EVIDENCE_P5", annotation_status: "assistant-provisional / human-review-pending",
  comparison: "same captured sources and model IDs; pure guard replay; not an independent baseline provider run",
  runtime_sha256: hash(readFileSync("apps/api/src/ai/book-web-review-candidate.ts")), summaries, tasks };
writeFileSync(process.argv[3], JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ summaries, tasks: tasks.map((task: any) => ({ task: task.task,
  baseline: task.baseline_retained_ids, candidate: task.candidate_retained_ids, exact_replay_matches: task.exact_replay_matches })) }));

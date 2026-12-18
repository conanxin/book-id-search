/** Replay two pure guards over the same captured selector output; no network. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { assessBookReviewCandidate as candidate } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { assessBookReviewCandidate as baseline } from "./baseline-p5.js";
import { summarize } from "../book-review-quality-v1/evaluate.js";

const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
function clean(value: string) {
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd").trim();
}
function urlKey(value: string) { const url = new URL(value); url.hash = ""; return url.toString(); }
const manifest = JSON.parse(readFileSync(process.argv[2], "utf8"));
const groups: Record<string, any[]> = {};
const historical = JSON.parse(readFileSync("experiments/book-review-quality-v4/pipeline-results.json", "utf8"));
const frozen = JSON.parse(readFileSync("experiments/book-review-quality-v5/protocol.json", "utf8"));
for (const [path, digest] of Object.entries(frozen.frozen_source_hashes)) {
  if (hash(readFileSync(path)) !== digest) throw Error("RUNTIME_OR_EVALUATOR_DRIFT");
}
const seenTasks = new Set<string>();
const tasks = manifest.tasks.map((task: any) => {
  if (seenTasks.has(task.task)) throw Error("DUPLICATE_TASK");
  seenTasks.add(task.task);
  const known = historical.tasks.find((t: any) => t.task === task.task);
  const trial = frozen.tasks.find((t: any) => t.task === task.task);
  if (!known && !trial) throw Error("UNPLANNED_TASK");
  if (task.group !== (known ? task.task.slice(0, 2) + "_development" : "P6_fresh")) throw Error("MIXED_GROUPS");
  const bytes = readFileSync(task.receipt), capture = JSON.parse(bytes.toString());
  if (known && hash(bytes) !== known.capture_sha256) throw Error("HISTORICAL_RECEIPT_MISMATCH");
  if (trial && hash(bytes) !== task.receipt_sha256) throw Error("FRESH_RECEIPT_MISMATCH");
  if (trial && capture.catalog && Object.keys(trial.expected_catalog).some(k => trial.expected_catalog[k] !== capture.catalog[k])) throw Error("CATALOG_DRIFT");
  const selected: string[] = capture.trace?.selector_result?.ok
    ? JSON.parse(capture.trace.selector_result.content).sourceIds ?? [] : [];
  const labels = known ? known.rows : task.labels;
  if (!Array.isArray(labels) || labels.length !== (capture.response?.sources ?? []).length) throw Error("INCOMPLETE_LABELS");
  const rows = (capture.response?.sources ?? []).map((source: any) => {
    const raw = capture.trace.search_client_result.results.find((item: any) => urlKey(item.url) === source.url);
    if (!raw) throw Error("CAPTURE_SOURCE_NOT_FOUND");
    const title = clean(raw.title).replace(/\s+/g, " "), excerpt = clean(raw.excerpt);
    if (!title.startsWith(source.title) || !excerpt.startsWith(source.excerpt)) throw Error("CAPTURE_PREFIX_MISMATCH");
    const cut = { title: source.title.length < title.length, excerpt: source.excerpt.length < excerpt.length };
    const prior = baseline(source, capture.catalog, cut), next = candidate(source, capture.catalog, cut);
    const annotation = labels.find((row: any) => (row.sourceId ?? row.id) === source.id);
    if (!annotation) throw Error("LABEL_MISSING");
    if (known && (annotation.candidate.eligible !== prior.eligible || annotation.model_selected !== selected.includes(source.id))) throw Error("P5_BASELINE_REPLAY_MISMATCH");
    const label = annotation.label;
    if (!["yes", "no", "uncertain"].includes(label)) throw Error("INVALID_LABEL");
    return { task: task.task, id: source.id, url: source.url, title: source.title,
      input_sha256: hash(JSON.stringify({ title: source.title, excerpt: source.excerpt })), cut,
      label, annotation_present: !!annotation, annotation_reason: annotation.reason ?? annotation.annotation_reason ?? null,
      model_selected: selected.includes(source.id),
      baseline: { eligible: prior.eligible, retained: selected.includes(source.id) && prior.eligible, evidence: prior },
      candidate: { eligible: next.eligible, retained: selected.includes(source.id) && next.eligible, evidence: next } };
  });
  const replay = known ? known.actual_retained_ids : selected.filter(id => rows.some((row: any) => row.id === id && row.candidate.eligible));
  if (JSON.stringify(replay) !== JSON.stringify(capture.response?.citedSourceIds ?? [])) throw Error("ACTUAL_PIPELINE_REPLAY_MISMATCH");
  (groups[task.group] ??= []).push(...rows);
  return { task: task.task, group: task.group, capture_sha256: hash(bytes),
    capture_commit: capture.git?.head ?? null, catalog: capture.catalog, status: capture.status,
    counts: capture.counts, client_sources: capture.trace?.search_client_result?.results?.length ?? 0,
    search_calls: capture.response?.search?.calls ?? 0,
    selected_ids: selected, actual_retained_ids: capture.response?.citedSourceIds ?? [],
    baseline_retained_ids: selected.filter(id => rows.some((row: any) => row.id === id && row.baseline.eligible)),
    candidate_retained_ids: selected.filter(id => rows.some((row: any) => row.id === id && row.candidate.eligible)),
    replay_check: known ? "original receipt hash, original IDs and P5 guard compared to published results" : "P6 guard compared to actual selected IDs", read_summary: capture.read_summary, rows };
});
if (manifest.require_complete && [...historical.tasks,...frozen.tasks].some(t => !seenTasks.has(t.task))) throw Error("MISSING_TASK");
const summaries = Object.fromEntries(Object.entries(groups).map(([group, rows]) => [group,
  { count: rows.length, labelled: rows.filter(row => row.annotation_present).length,
    baseline_guard: summarize(rows.map(row => ({ label: row.label, admitted: row.baseline.eligible }))),
    candidate_guard: summarize(rows.map(row => ({ label: row.label, admitted: row.candidate.eligible }))),
    baseline_final: summarize(rows.map(row => ({ label: row.label, admitted: row.baseline.retained }))),
    candidate_final: summarize(rows.map(row => ({ label: row.label, admitted: row.candidate.retained }))) }]));
const output = { task_id: "BOOK_REVIEW_EVIDENCE_P6", annotation_status: "assistant-provisional / human-review-pending",
  comparison: "same captured sources and model IDs; pure guard replay; not an independent baseline provider run",
  runtime_sha256: hash(readFileSync("apps/api/src/ai/book-web-review-candidate.ts")), summaries, tasks };
writeFileSync(process.argv[3], JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ summaries, tasks: tasks.map((task: any) => ({ task: task.task,
  baseline: task.baseline_retained_ids, candidate: task.candidate_retained_ids, check: task.replay_check })) }));

/** Offline confirmation. Read the first freeze from Git, not from an edited copy. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assessBookReviewCandidate as candidate } from "../../apps/api/src/ai/book-web-review-candidate.js";
import { summarize } from "../book-review-quality-v1/evaluate.js";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const dir = "experiments/book-review-quality-v5/", out = "progress/review-evidence-p6b/";
const first = read(dir + "pipeline-results.json"), plan = read(dir + "confirmation-protocol.json");
function clean(value: string) {
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd").trim();
}
function urlKey(value: string) { const url = new URL(value); url.hash = ""; return url.toString(); }
async function main() {
  const commit = process.argv[2] || plan.first_freeze_commit;
  if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("INVALID_FREEZE");
  const src = execFileSync("git", ["show", commit + ":apps/api/src/ai/book-web-review-candidate.ts"], { encoding: "utf8" });
  if (hash(src) !== first.runtime_sha256) throw Error("FIRST_RULE_MISMATCH");
  const temp = resolve(out + "frozen-comparator.ts");
  writeFileSync(temp, src.replace('"./book-web-source-clues.js"', '"../../apps/api/src/ai/book-web-source-clues.js"'));
  const { assessBookReviewCandidate: prior } = await import(pathToFileURL(temp).href);
  for (const [file, digest] of Object.entries(plan.frozen_source_hashes)) {
    if (hash(readFileSync(file)) !== digest) throw Error("FROZEN_SOURCE_CHANGED");
  }
  const known = read("progress/review-evidence-p6/final-manifest.json").tasks;
  const fresh = process.argv[3] === "known" ? [] : read(dir + "confirmation-labels-frozen.json").tasks;
  if (fresh.length && (fresh.length !== plan.tasks.length || !plan.tasks.every((t: any) => fresh.some((s: any) => s.task === t.task)))) throw Error("MISSING_CONFIRMATION");
  const runs = fresh.length ? read(out + "live/launcher-receipt.json").runs : [];
  const tasks = [...first.tasks, ...fresh].map((task: any) => {
    const previous = first.tasks.find((t: any) => t.task === task.task);
    const record = previous ? known.find((t: any) => t.task === task.task) : runs.find((r: any) => r.task === task.task);
    const bytes = readFileSync(record.receipt), c = JSON.parse(bytes.toString());
    if (hash(bytes) !== (previous?.capture_sha256 ?? record.receipt_sha256)) throw Error("RECEIPT_DRIFT");
    const selected: string[] = c.trace?.selector_result?.ok ? JSON.parse(c.trace.selector_result.content).sourceIds ?? [] : [];
    const labels = previous?.rows ?? task.labels;
    if (labels.length !== c.response.sources.length) throw Error("MISSING_LABELS");
    const rows = c.response.sources.map((source: any) => {
      const raw = c.trace.search_client_result.results.find((item: any) => urlKey(item.url) === source.url);
      const title = clean(raw.title).replace(/\s+/g, " "), excerpt = clean(raw.excerpt);
      if (!title.startsWith(source.title) || !excerpt.startsWith(source.excerpt)) throw Error("PREFIX_MISMATCH");
      const cut = { title: title.length > source.title.length, excerpt: excerpt.length > source.excerpt.length };
      const a = prior(source,c.catalog,cut), b = candidate(source,c.catalog,cut);
      const label = labels.find((l: any) => l.id === source.id), chose = selected.includes(source.id);
      if (!label || !["yes","no","uncertain"].includes(label.label)) throw Error("LABEL_MISMATCH");
      if (previous && (label.candidate.eligible !== a.eligible || label.model_selected !== chose)) throw Error("BASELINE_DRIFT");
      return { id: source.id, label: label.label, selected: chose, before: a.eligible, after: b.eligible,
        ...(!previous ? { title: source.title, url: source.url, cut, input_sha256: hash(JSON.stringify({ title: source.title, excerpt: source.excerpt })), evidence: b } : {}) };
    });
    const retained = (key: "before" | "after") => selected.filter(id => rows.some((r: any) => r.id === id && r[key]));
    if (!previous && JSON.stringify(retained("after")) !== JSON.stringify(c.response.citedSourceIds)) throw Error("ACTUAL_ID_MISMATCH");
    return { task: task.task, group: previous ? "development" : "confirmation", capture_sha256: hash(bytes),
      selected, before: retained("before"), after: retained("after"), rows };
  });
  const summaries = ["development","confirmation"].map(group => {
    const rows = tasks.filter(t => t.group === group).flatMap(t => t.rows);
    const score = (key: "before" | "after", final: boolean) => summarize(rows.map(r => ({label:r.label, admitted:r[key] && (!final || r.selected)})));
    return { group, before_guard: score("before",false), after_guard: score("after",false),
      before_final: score("before",true), after_final: score("after",true) };
  });
  const output = { task_id: plan.task_id, comparison:"frozen P6 vs named reading rule, same sources and same selector IDs", summaries, tasks };
  writeFileSync(fresh.length ? dir + "confirmation-results.json" : out + "known-results.json", JSON.stringify(output,null,2) + "\n");
  console.log(JSON.stringify({summaries, changes:tasks.map(t=>[t.task,t.before,t.after,t.rows.filter((s:any)=>s.before!==s.after).map((s:any)=>s.id)])}));
}
main().catch(e => { console.error(e); process.exitCode = 1; });

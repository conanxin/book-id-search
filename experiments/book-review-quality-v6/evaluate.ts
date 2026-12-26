/** Re-run the real service and the Web guide on identical, local provider traces. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { deepStrictEqual, ok } from "node:assert";
import { createBookWebResearchService } from "../../apps/api/src/ai/book-web-research.js";
import { bookWebReviewGuide } from "../../apps/web/src/library/bookWebReviewGuide.js";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const hash = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const dir = "experiments/book-review-quality-v6/", out = "progress/review-evidence-p7/";
const prior = read("experiments/book-review-quality-v5/confirmation-results.json");
const plan = read(dir + "protocol.json");

async function main() {
  const ref = process.argv[2] || plan.parent_commit;
  ok(/^[a-f0-9]{40}$/.test(ref));
  for (const [file, expected] of Object.entries(plan.frozen_source_hashes)) {
    deepStrictEqual(hash(readFileSync(file)), expected, file);
  }
  const code = execFileSync("git", ["show", ref + ":apps/api/src/ai/book-web-research.ts"], { encoding: "utf8" });
  deepStrictEqual(hash(code), plan.prior_service_sha256);
  const path = resolve(out, "prior-service.ts");
  writeFileSync(path, code.replaceAll('from "./', 'from "../../apps/api/src/ai/').replaceAll('from "../s32/', 'from "../../apps/api/src/s32/'));
  const baseline = (await import(pathToFileURL(path).href)).createBookWebResearchService;
  const known = read(out + "known.json").tasks;
  const fresh = process.argv[3] === "known" ? [] : read(dir + "labels-frozen.json").tasks;
  if (fresh.length) deepStrictEqual(fresh.map((t: any) => t.task), plan.tasks.map((t: any) => t.task));
  const runs = fresh.length ? read(out + "live/launcher-receipt.json").runs : [];
  const tasks = [];
  for (const record of [...prior.tasks, ...fresh]) {
    const old = prior.tasks.includes(record);
    const run = (old ? known : runs).find((t: any) => t.task === record.task);
    const bytes = readFileSync(run.receipt), capture = JSON.parse(bytes.toString());
    deepStrictEqual(hash(bytes), record.capture_sha256);
    if (!old) {
      deepStrictEqual(hash(bytes), run.receipt_sha256);
      deepStrictEqual(capture.catalog, plan.tasks.find((t:any) => t.task === record.task).expected_catalog);
    }
    const deps = { getCatalogDocument: async () => capture.catalog, isEnabled: () => true,
      search: async () => capture.trace.search_client_result, provider: async () => capture.trace.selector_result,
      now: () => new Date(0) };
    const input = { scope: "direct_book_review", question: capture.question };
    const prev = await baseline(deps).research(capture.book_id, input);
    const next = await createBookWebResearchService(deps).research(capture.book_id, input);
    deepStrictEqual({ ...next, sources: next.sources.map(({ reviewPassage: _, ...source }) => source) }, prev);
    if (old) deepStrictEqual(next.citedSourceIds, record.after);
    else deepStrictEqual({ ...next, generatedAt: capture.response.generatedAt }, capture.response);
    const selected = capture.trace.selector_result?.ok ? JSON.parse(capture.trace.selector_result.content).sourceIds : [];
    const labels = old ? record.rows : record.labels;
    deepStrictEqual(labels.map((row: any) => row.id), next.sources.map(s => s.id));
    const guide = bookWebReviewGuide(next);
    const groups = guide.map(group => group.map(item => item.source.id));
    const rows = next.sources.map(({id, title, url, excerpt, reviewPassage}, index) => {
      const label = labels[index].label;
      ok(["yes","no","uncertain"].includes(label));
      const bucket = next.citedSourceIds.includes(id) ? "selected" : groups.flat().includes(id) ? "guide" : "other";
      if (bucket === "guide") ok(reviewPassage);
      if (process.argv[3] === "known" && bucket === "guide") console.log(record.task, id, label, excerpt.slice(reviewPassage!.start, reviewPassage!.end));
      return { id, label, bucket, model_selected: selected.includes(id),
        ...(bucket === "guide" ? { passage: reviewPassage, passage_sha256: hash(excerpt.slice(reviewPassage!.start, reviewPassage!.end)) } : {}),
        ...(!old ? { title, url, input_sha256: hash(JSON.stringify({title, excerpt})) } : {}) };
    });
    tasks.push({ task: record.task, sample: old ? "development" : "fresh", capture_sha256: hash(bytes),
      search_calls: next.search.calls, selected_before: prev.citedSourceIds, selected_after: next.citedSourceIds, groups, rows });
  }
  const summaries = [...new Set(tasks.map(t => t.sample))].map(sample => {
    const subset = tasks.filter(t => t.sample === sample), rows = subset.flatMap(t => t.rows);
    const counts = (bucket: string) => Object.fromEntries(["yes","no","uncertain"].map(label =>
      [label, rows.filter(row => row.bucket === bucket && row.label === label).length]));
    return { sample, sources: rows.length, groups: subset.reduce((n,t)=>n+t.groups.length,0),
      selected: counts("selected"), guide: counts("guide"), other: counts("other") };
  });
  console.log(JSON.stringify(summaries));
  writeFileSync(fresh.length ? dir + "results.json" : out + "known-results.json",
    JSON.stringify({ task_id: plan.task_id, summaries, tasks }, null, 2) + "\n");
}
main().catch(error => { console.error(error); process.exitCode = 1; });

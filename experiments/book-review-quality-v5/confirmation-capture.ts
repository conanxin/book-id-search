/** One frozen public-catalog task; raw captures stay under ignored progress/. */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { captureBookWebResearchTrial } from "../../scripts/book-web-research-live-trial.js";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";
import { searchMiniMaxWeb } from "../../apps/api/src/ai/minimax-web-search.js";

async function main() {
  const planPath = new URL("./confirmation-protocol.json", import.meta.url);
  const plan = JSON.parse(readFileSync(planPath, "utf8"));
  const task = plan.tasks.find((item: { task: string }) => item.task === process.argv[2]);
  if (!task) throw Error("UNKNOWN_FROZEN_TASK");
  const config = resolveMiniMaxConfig();
  if (!config || !isAiEnabled() || config.wireApi !== "anthropic") throw Error("PROVIDER_CONFIGURATION_UNAVAILABLE");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { encoding: "utf8" }).trim()) throw Error("CANDIDATE_NOT_COMMITTED");
  for (const [path, expected] of Object.entries(plan.frozen_source_hashes)) {
    if (createHash("sha256").update(readFileSync(path)).digest("hex") !== expected) throw Error("FROZEN_SOURCE_CHANGED");
  }
  const capture = await captureBookWebResearchTrial({ bookId: task.book_id, query: task.query,
    question: plan.question, scope: "direct_book_review", readFirst: plan.read_first, outDir: "unused" }, {
    getCatalogDocument: async id => {
      const url = new URL("https://books.conanxin.com/api/search");
      url.searchParams.set("q", task.query); url.searchParams.set("page", "1"); url.searchParams.set("limit", "20");
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw Error("PUBLIC_CATALOG_UNAVAILABLE");
      const data = await response.json() as { items?: Record<string, unknown>[] };
      const book = data.items?.find(item => item.id === id);
      if (!book) throw Error("PUBLIC_CATALOG_EXACT_ID_NOT_FOUND");
      for (const [field, value] of Object.entries(task.expected_catalog)) {
        if (book[field] !== value) throw Error("FROZEN_CATALOG_DRIFT");
      }
      return book;
    },
    search: (messages, options) => searchMiniMaxWeb(messages, { ...options, config }),
    provider: (messages, options) => chatCompletion(messages, { ...options, config }),
  });
  const out = resolve("progress/review-evidence-p6b/live", task.task);
  mkdirSync(out, { recursive: true });
  const receipt = { task_id: plan.task_id, sample_task: task.task, format_version: 1,
    git: { head, dirty: false }, configuration: { model: config.model, wire_api: config.wireApi }, ...capture };
  const path = resolve(out, "receipt.json");
  writeFileSync(path, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
  console.log(JSON.stringify({ task: task.task, status: capture.status, receipt: path,
    counts: capture.counts, sources: capture.response?.sources.length ?? 0,
    read_summary: capture.read_summary, error_code: capture.error_code }));
}
main().catch(() => { console.error("FROZEN_CAPTURE_FAILED_NO_RETRY"); process.exitCode = 1; });

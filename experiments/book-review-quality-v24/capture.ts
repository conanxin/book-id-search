/** One search per title. Reuse an identical selector request, never retry. Page audit runs separately. */
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { deepStrictEqual, ok } from "node:assert";
import type { MiniMaxWebSearchResponse } from "../../apps/api/src/ai/minimax-web-search.js";

type Policy = "P24" | "P25";
type Stage = "init" | "catalog" | "research" | "search" | "selector" | "finish";
const counts = { catalog: 0, search: 0, selector: 0 };
const progress = { task: "", stage: "init" as Stage, status: "running", counts, policy: null as Policy | null };
let stagePath = "", successLine = "";

// Publish only complete JSON. The first publication must also refuse an existing trial.
function publish(path: string, body: string, first = false) {
  const temp = path + "." + process.pid + ".tmp";
  writeFileSync(temp, body + "\n", { flag: "wx", mode: 0o600 });
  if (!first) return renameSync(temp, path);
  try { linkSync(temp, path); } finally { unlinkSync(temp); }
}

function mark(stage: Stage, status = "running") {
  progress.stage = stage;
  progress.status = status;
  publish(stagePath, JSON.stringify(progress));
}

// A pending Promise alone does not keep Node running. Even process.exit(0)
// must fail without the fully saved pair. All exit work is synchronous.
process.once("exit", (code) => {
  if (!code && successLine) {
    try {
      mark("finish", "complete");
      const line = Buffer.from(successLine + "\n");
      if (writeSync(1, line) === line.length) return;
    } catch { /* fail closed on a lost receipt or output pipe */ }
  }
  process.exitCode = code || 1;
  try { if (stagePath) mark(progress.stage, "failed"); } catch { /* retain last checkpoint */ }
  try { writeSync(2, "PAIRED_TRIAL_FAILED_NO_RETRY\n"); } catch { /* no stderr */ }
});
process.once("uncaughtException", () => process.exit(1));
process.once("unhandledRejection", () => process.exit(1));
process.once("SIGINT", () => process.exit(130));
process.once("SIGTERM", () => process.exit(143));
process.once("SIGHUP", () => process.exit(129));

async function main() {
  const { hash, out, plan, services } = await import("./baseline.js");
  const task = plan.tasks.find((item: any) => item.task === process.argv[2]);
  ok(task && typeof task.task === "string");
  const dir = resolve(out, "live", task.task);
  mkdirSync(dir, { recursive: true });
  const path = resolve(dir, "receipt.json");
  ok(!existsSync(path));
  progress.task = task.task;
  const checkpoint = resolve(dir, "stage.json");
  publish(checkpoint, JSON.stringify(progress), true);
  stagePath = checkpoint;
  deepStrictEqual([...task.order].sort(), ["P24", "P25"]);

  const { BookWebResearchError } = await import("../../apps/api/src/ai/book-web-research.js");
  const { chatCompletion, isAiEnabled, resolveMiniMaxConfig } = await import("../../apps/api/src/ai/minimax.js");
  const { searchMiniMaxWeb } = await import("../../apps/api/src/ai/minimax-web-search.js");
  const config = resolveMiniMaxConfig();
  ok(config && isAiEnabled() && config.wireApi === "anthropic");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding:"utf8" }).trim();
  ok(!execFileSync("git", ["status","--porcelain","--untracked-files=no"], {encoding:"utf8"}).trim());
  const service = await services(process.argv[3]);
  const receipt = { task: task.task, head, model: config.model, catalog: task.expected_catalog,
    protocol_sha256: hash(readFileSync(new URL("./protocol.json", import.meta.url))),
    counts, selectors:{} as Record<string,any>, searchClient:undefined as MiniMaxWebSearchResponse | undefined, searchHash:"" };
  const save = (first = false) => {
    const body = JSON.stringify(receipt, null, 2);
    ok(!body.includes(JSON.stringify(config.apiKey).slice(1, -1)));
    publish(path, body, first);
  };
  save(true);
  const url = new URL("https://books.conanxin.com/api/search");
  url.searchParams.set("q", task.query); url.searchParams.set("page","1"); url.searchParams.set("limit","20");
  counts.catalog++;
  mark("catalog");
  const response = await fetch(url,{signal:AbortSignal.timeout(20_000)});
  ok(response.ok);
  const data = await response.json() as { items: Record<string,unknown>[] };
  const catalog = data.items.find(b=>b.id===task.book_id);
  ok(catalog);
  for (const [key,value] of Object.entries(task.expected_catalog)) deepStrictEqual(catalog[key],value);
  const cache = new Map<string, any>();
  for (const policy of task.order as Policy[]) {
    progress.policy = policy;
    mark("research");
    const trace: any = {};
    // The service maps provider exceptions to an ordinary unselected response.
    // Track completion independently so this cannot mask a failed call.
    let providerFinished = true;
    receipt.selectors[policy] = trace;
    const research = service[policy]({
      getCatalogDocument: async () => catalog, isEnabled: () => true,
      search: async (messages, options) => {
        const digest = hash(JSON.stringify(messages));
        if (receipt.searchClient) {
          mark("search");
          deepStrictEqual(digest, receipt.searchHash);
          mark("research");
          return structuredClone(receipt.searchClient);
        }
        ok(counts.search === 0);
        counts.search++;
        mark("search");
        receipt.searchHash = digest;
        const result = await searchMiniMaxWeb(messages, { ...options, config });
        receipt.searchClient = result.ok ? structuredClone(result) : { ok:false, status:result.status, error:"SEARCH_FAILED" };
        save();
        if (result.ok) mark("research");
        return result;
      },
      provider: async (messages, options) => {
        providerFinished = false;
        const supplement = !!trace.input;
        if (supplement) ok(policy==="P25" && !trace.extra);
        const call = supplement ? (trace.extra={}) : trace;
        call.input = JSON.parse(messages[1].content);
        call.digest = hash(JSON.stringify(messages));
        if (supplement) ok(call.digest!==trace.digest && !cache.has(call.digest));
        call.reused = cache.has(call.digest);
        if (!call.reused) {
          ok(counts.selector < 2);
          counts.selector++;
          mark("selector");
          try {
            const result = await chatCompletion(messages, { ...options, config });
            cache.set(call.digest, result.ok ? {ok:true,content:result.content} : {ok:false,status:result.status});
          } catch { cache.set(call.digest, {ok:false,status:502}); }
        }
        call.result = cache.get(call.digest);
        if (call.result.ok) {
          mark("research");
          providerFinished = true;
        }
        return call.result;
      },
    });
    try {
      trace.response = await research.research(task.book_id,{scope:plan.scope,question:plan.question});
    } catch (e) {
      // The baseline is loaded from another module instance, so instanceof
      // alone cannot distinguish a typed application error there.
      trace.error = (e instanceof BookWebResearchError || (e instanceof Error && "code" in e))
        && typeof e.code === "string" && /^BOOK_RESEARCH_[A-Z_]+$/.test(e.code)
        ? e.code : "REQUEST_FAILED";
    }
    save();
    ok(receipt.searchClient?.ok && trace.response && !trace.error && providerFinished);
  }
  progress.policy = null;
  mark("finish");
  return JSON.stringify({task:task.task,receipt:path,counts});
}
main().then(line => { successLine = line; }).catch(() => process.exit(1));

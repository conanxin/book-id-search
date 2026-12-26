/** One search per title. Reuse an identical selector request, never retry. Page audit runs separately. */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { deepStrictEqual, ok } from "node:assert";
import { BookWebResearchError } from "../../apps/api/src/ai/book-web-research.js";
import { hash, out, plan, services } from "./baseline.js";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";
import { searchMiniMaxWeb, type MiniMaxWebSearchResponse } from "../../apps/api/src/ai/minimax-web-search.js";

async function main() {
  const task = plan.tasks.find((item: any) => item.task === process.argv[2]);
  const config = resolveMiniMaxConfig();
  ok(task && config && isAiEnabled() && config.wireApi === "anthropic");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding:"utf8" }).trim();
  ok(!execFileSync("git", ["status","--porcelain","--untracked-files=no"], {encoding:"utf8"}).trim());
  const service = await services(process.argv[3]);
  const dir = resolve(out, "live", task.task);
  mkdirSync(dir, { recursive: true });
  const path = resolve(dir, "receipt.json");
  const receipt = { task: task.task, head, model: config.model, catalog: task.expected_catalog,
    protocol_sha256: hash(readFileSync(new URL("./protocol.json", import.meta.url))),
    counts: { catalog:0, search:0, selector:0 }, selectors:{} as Record<string,any>, searchClient:undefined as MiniMaxWebSearchResponse | undefined, searchHash:"" };
  writeFileSync(path, JSON.stringify(receipt), { flag:"wx", mode:0o600 });
  const save = () => writeFileSync(path, JSON.stringify(receipt,null,2) + "\n", {mode:0o600});
  const url = new URL("https://books.conanxin.com/api/search");
  url.searchParams.set("q", task.query); url.searchParams.set("page","1"); url.searchParams.set("limit","20");
  receipt.counts.catalog++;
  const response = await fetch(url,{signal:AbortSignal.timeout(20_000)});
  ok(response.ok);
  const data = await response.json() as { items: Record<string,unknown>[] };
  const catalog = data.items.find(b=>b.id===task.book_id);
  ok(catalog);
  for (const [key,value] of Object.entries(task.expected_catalog)) deepStrictEqual(catalog[key],value);
  const cache = new Map<string, any>();
  for (const policy of task.order as ("P17" | "P18")[]) {
    const trace: any = {};
    receipt.selectors[policy] = trace;
    const research = service[policy]({
      getCatalogDocument: async () => catalog, isEnabled: () => true,
      search: async (messages, options) => {
        const digest = hash(JSON.stringify(messages));
        if (receipt.searchClient) {
          deepStrictEqual(digest, receipt.searchHash);
          return structuredClone(receipt.searchClient);
        }
        ok(++receipt.counts.search === 1);
        receipt.searchHash = digest;
        const result = await searchMiniMaxWeb(messages, { ...options, config });
        receipt.searchClient = result.ok ? structuredClone(result) : { ok:false, status:result.status, error:"SEARCH_FAILED" };
        save();
        return result;
      },
      provider: async (messages, options) => {
        ok(!trace.input);
        trace.input = JSON.parse(messages[1].content);
        trace.digest = hash(JSON.stringify(messages));
        trace.reused = cache.has(trace.digest);
        if (!trace.reused) {
          ok(++receipt.counts.selector <= 2);
          try {
            const result = await chatCompletion(messages, { ...options, config });
            cache.set(trace.digest, result.ok ? {ok:true,content:result.content} : {ok:false,status:result.status});
          } catch { cache.set(trace.digest, {ok:false,status:502}); }
        }
        trace.result = cache.get(trace.digest);
        return trace.result;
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
    if (!receipt.searchClient?.ok || trace.error) break;
  }
  console.log(JSON.stringify({task:task.task,receipt:path,counts:receipt.counts}));
}
main().catch(()=>{console.error("PAIRED_TRIAL_FAILED_NO_RETRY");process.exitCode=1;});

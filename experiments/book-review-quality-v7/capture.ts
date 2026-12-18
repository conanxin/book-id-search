/** Paired discovery with both selectors on each frozen response. No page reads. */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { deepStrictEqual, ok } from "node:assert";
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
    counts: { catalog:0, search:0, selector:0 }, arms:[] as any[] };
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
  for (const discovery of task.order as ("P7"|"P8")[]) {
    const arm: any = { discovery, selectors:{}, started:new Date().toISOString() };
    receipt.arms.push(arm);
    let searchResult: MiniMaxWebSearchResponse | undefined;
    const alternate = discovery==="P7" ? "P8" : "P7";
    for (const policy of [discovery,alternate] as const) {
      const trace: any = {};
      arm.selectors[policy]=trace;
      const research = service[policy]({
        getCatalogDocument: async () => catalog, isEnabled:()=>true,
        search: async (messages,options) => {
          if (policy !== discovery) {
            ok(searchResult?.ok);
            return structuredClone(searchResult);
          }
          ok(++receipt.counts.search<=2 && !searchResult);
          arm.searchBook=JSON.parse(messages[1].content).book;
          const result=await searchMiniMaxWeb(messages,{...options,config});
          searchResult=result.ok ? structuredClone(result) : {ok:false,status:result.status,error:"SEARCH_FAILED"};
          arm.searchClient=searchResult;
          save();
          return result;
        },
        provider: async(messages,options)=>{
          ok(++receipt.counts.selector<=4 && !trace.input);
          trace.input=JSON.parse(messages[1].content);
          const result=await chatCompletion(messages,{...options,config});
          trace.result=result.ok ? {ok:true,content:result.content} : {ok:false,status:result.status};
          return result;
        },
      });
      try {
        trace.response=await research.research(task.book_id,{scope:plan.scope,question:plan.question});
      } catch { trace.error="REQUEST_FAILED"; }
      save();
      if (!searchResult?.ok) break;
    }
    arm.finished=new Date().toISOString();
    save();
  }
  console.log(JSON.stringify({task:task.task,receipt:path,counts:receipt.counts}));
}
main().catch(()=>{console.error("PAIRED_TRIAL_FAILED_NO_RETRY");process.exitCode=1;});

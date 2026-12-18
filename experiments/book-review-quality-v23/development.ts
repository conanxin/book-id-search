/** Four archived zero-candidate batches, original P23 searches. Never pool these with the independent trial.
 * Only the explicit collect mode calls a provider. Default is offline verification. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";
import { createBookWebSourceReader, BookWebSourceError } from "../../apps/api/src/ai/book-web-source.js";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { dir, out, hash, read, services, plan } from "./baseline.js";

async function main() {
  const collect = process.argv[2] === "collect";
  const api = await services();
  const root = out + "development/";
  const previous = "experiments/book-review-quality-v22/";
  const original = read(previous + "results.json").tasks;
  const prior = read(out + "history.json").p23;
  const runs = read(out + "live/launcher-receipt.json").runs;
  eq(runs.length, plan.tasks.length);
  // Charge an absent receipt at the maximum possible cost.
  const used = runs.reduce((sum: number, r: any) => sum + (r.receipt ? read(r.receipt).counts.selector : 2), 0);
  if (collect) mkdirSync(root);
  const config = collect ? resolveMiniMaxConfig() : undefined;
  if (collect) ok(config && isAiEnabled());
  const reader = createBookWebSourceReader();
  const rows = [];
  let calls = 0, pages = 0;
  for (const task of plan.development_tasks as string[]) {
    const history = original.find((r:any) => r.task === task);
    const bytes = readFileSync(prior[task]);
    eq(hash(bytes), history.capture_sha256);
    const raw = JSON.parse(bytes.toString());
    const path = root + task + ".json";
    let candidates:string[] = [];
    let model:string[]|null = null;
    let status = "no_candidates";
    const response = await api.P24({
      isEnabled: () => true, getCatalogDocument: async () => raw.catalog,
      search: async messages => {
        eq(hash(JSON.stringify(messages)),raw.searchHash);
        return structuredClone(raw.searchClient);
      },
      provider: async (messages, options) => {
        const digest = hash(JSON.stringify(messages));
        candidates = JSON.parse(messages[1].content).candidateIds;
        if (calls + used >= plan.budgets.selection_requests_max) {
          status = "budget"; return {ok:false,status:502};
        }
        calls++;
        if (collect && config) {
          eq(raw.model, config.model);
          let result;
          try {
            const r = await chatCompletion(messages,{...options,config});
            result = r.ok ? {ok:true,content:r.content} : {ok:false,status:r.status};
          } catch {result = {ok:false,status:502};}
          writeFileSync(path,JSON.stringify({digest,result}),{mode:0o600,flag:"wx"});
        }
        const receipt=read(path);
        eq(receipt.digest,digest);
        status = "selection_failed";
        if (receipt.result.ok) {
          try {
            const ids=JSON.parse(receipt.result.content).sourceIds;
            if (Array.isArray(ids) && ids.every(x=>/^W[0-9]+$/.test(x))) model=ids;
          } catch { /* The application evaluates invalid responses. */ }
        }
        return receipt.result;
      },
    }).research(raw.catalog.id,{scope:plan.scope,question:plan.question});
    eq(response.sources.map(s=>s.url), raw.selectors.P23.response.sources.map((s:any)=>s.url));
    const expected=read(dir+"replay.json").changed.find((r:any)=>r.task===task);
    eq(history.P23.candidates,[]);
    eq(candidates,expected?.P24.candidates??[]);
    const selected=response.citedSourceIds;
    ok(selected.every(id=>candidates.includes(id)));
    if (model && response.source !== "unselected_sources") status = selected.length ? "selected" : "none_selected";
    const audit = [];
    for (const id of selected) {
      const source = response.sources.find(s=>s.id===id)!;
      const file = root+task+"-"+id+".json";
      ok(++pages<=16);
      if (collect) {
        const sourceToken = reader.issueToken(raw.catalog.id,source);
        ok(sourceToken);
        let data;
        try {
          const {snapshotToken:_,...page} = await reader.read(raw.catalog.id,{sourceToken});
          data={page};
        } catch(e) {
          data={error:e instanceof BookWebSourceError?e.code:"NO_READABLE_SOURCE"};
        }
        writeFileSync(file,JSON.stringify(data),{mode:0o600,flag:"wx"});
      }
      const bytes=readFileSync(file);
      const {page,error}=JSON.parse(bytes.toString());
      if (page) eq([page.sourceId,page.requestedUrl],[source.id,source.url]);
      audit.push({id, url:source.url, selected:selected.includes(id), receipt_sha256:hash(bytes),
        ...(page ? {correspondence:excerptCheck(source,page),chars:page.text.length,
          truncated:page.truncated,text_sha256:hash(page.text)} : {error})});
    }
    rows.push({task,original:history.capture_sha256,previous:history.P23.final,
      candidates,model,status,selected,audit});
  }
  const report = {task_id:plan.task_id, calls,pages,rows};
  if (collect) writeFileSync(dir+"development.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  else eq(report,read(dir+"development.json"));
  console.log("Development selections and pages verified", calls,pages);
}
main().catch(()=>{console.error("DEVELOPMENT_CHECK_INCOMPLETE");process.exitCode=1;});

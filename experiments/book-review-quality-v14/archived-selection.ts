/** Separate diagnostic. No new searches. Never mix with the eight blind titles. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, read, plan, services } from "./baseline.js";
import { chatCompletion, isAiEnabled, resolveMiniMaxConfig } from "../../apps/api/src/ai/minimax.js";

async function main() {
  const config = resolveMiniMaxConfig();
  const live = process.argv[3] === "live";
  if (live) ok(config && isAiEnabled() && config.wireApi === "anthropic");
  const api = await services(process.argv[2]);
  const paths = read(out+"history.json").p14;
  const results = read(dir+"replay.json").tasks;
  const report = [];
  for (const task of plan.diagnostic.tasks) {
    const t = results.find((x:any)=>x.task===task);
    const bytes = readFileSync(paths[task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const input = JSON.parse(bytes.toString());
    ok(t.P15.candidates.length);
    deepStrictEqual(t.P14.candidates,t.P15.candidates);
    const file = out + task + "-selection.json";
    if (live) writeFileSync(file, "{}", { flag:"wx", mode:0o600 });
    let called = false;
    const r = await api.P15({
      isEnabled:()=>true, getCatalogDocument:async()=>input.catalog,
      search:async messages=>{
        deepStrictEqual(hash(JSON.stringify(messages)),input.searchHash);
        return structuredClone(input.searchClient);
      },
      provider:async (messages,options)=>{
        ok(!called);
        called = true;
        deepStrictEqual(JSON.parse(messages[1].content).candidateIds,t.P15.candidates);
        deepStrictEqual(JSON.parse(messages[1].content).sources.map((s:any)=>s.id),t.P15.candidates);
        const digest = hash(JSON.stringify(messages));
        if (live) {
          ok(config);
          const response = await chatCompletion(messages,{ ...options, config });
          const result = response.ok ? {ok:true,content:response.content} : {ok:false,status:response.status};
          writeFileSync(file,JSON.stringify({digest,result}),{mode:0o600});
        }
        const saved = read(file);
        deepStrictEqual(saved.digest,digest);
        return saved.result;
      },
    }).research(input.catalog.id,{scope:plan.scope,question:plan.question});
    const saved = read(file);
    ok(called && saved.result?.ok && r.source!=="unselected_sources");
    ok(r.citedSourceIds.every(id=>t.P15.candidates.includes(id)));
    const proposed = JSON.parse(saved.result.content).sourceIds;
    report.push({task,previous:t.P14.model,previous_final:t.P14.final,proposed,
      outside:proposed.filter((id:string)=>!t.P15.candidates.includes(id)),search_capture_sha256:t.capture_sha256,selector_input_sha256:saved.digest,
      response_sha256:hash(JSON.stringify(saved.result)),candidates:t.P15.candidates,
      selected:r.citedSourceIds.map(id=>({id,label:t.rows.find((x:any)=>x.id===id).label}))});
  }
  if (!live) writeFileSync(dir+"archived-selection.json", JSON.stringify(report,null,2)+"\n");
  console.log(live ? "ARCHIVE_DIAGNOSTIC_COMPLETE" : JSON.stringify(report));
}
main().catch(e=>{console.error(process.argv[3] === "live" ? "ARCHIVE_DIAGNOSTIC_FAILED" : e);process.exitCode=1;});

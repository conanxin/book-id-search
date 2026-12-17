/** Paired replay. Reuse each recorded reply under both policies. No external
 * calls or new selections. This does not estimate repeat-call variance. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { dir, hash, out, plan, read, services } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const summary = [];
  for (const t of read(dir+"results.json").tasks) {
    const bytes = readFileSync(out+"live/"+t.task+"/receipt.json");
    eq(hash(bytes),t.capture_sha256);
    const c = JSON.parse(bytes.toString());
    const responses = [];
    const omitted = [];
    for (const version of ["P14","P15"] as const) {
      const trace = c.selectors[version];
      if (!trace.input) continue;
      const {candidateIds,...rest} = trace.input;
      eq(candidateIds,t[version].candidates);
      omitted.push({...rest,sources:rest.sources.filter((s:any)=>candidateIds.includes(s.id))});
      if (version==="P15") eq(rest.sources.map((s:any)=>s.id),candidateIds);
      const proposed = t[version].model;
      ok(Array.isArray(proposed) && trace.result.ok);
      const outside = proposed.filter((id:string)=>!candidateIds.includes(id));
      const replay:Record<string,string[]> = {};
      for (const policy of ["P14","P15"] as const) {
        let called = false;
        const r = await api[policy]({
          isEnabled:()=>true,
          getCatalogDocument:async()=>c.catalog,
          search:async messages=>{
            eq(hash(JSON.stringify(messages)),c.searchHash);
            return structuredClone(c.searchClient);
          },
          provider:async messages=>{
            called = true;
            eq(hash(JSON.stringify(messages)),c.selectors[policy].digest);
            return structuredClone(trace.result);
          },
        }).research(c.catalog.id,{scope:plan.scope,question:plan.question});
        eq(called,!!t[policy].candidates.length);
        ok(r.source!=="unselected_sources");
        if (policy===version) eq(r.citedSourceIds,t[version].final);
        replay[policy]=r.citedSourceIds;
      }
      eq(replay.P14,replay.P15);
      responses.push({version,proposed,outside,replay});
    }
    if (omitted.length===2) eq(omitted[0],omitted[1]);
    summary.push({task:t.task,responses});
  }
  writeFileSync(dir+"selection-replay.json",JSON.stringify(summary,null,2)+"\n");
  console.log("Completed offline cross-check for",summary.length,"titles");
}
main().catch(error=>{console.error(error);process.exitCode=1;});

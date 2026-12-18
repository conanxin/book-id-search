/** Supplemental, offline only. Check the amended service against the archived
 * P18 candidates and decisions, with the exact search and selector receipts.
 * Deliberately independent of the frozen trial runner and its source hashes. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync } from "node:fs";
import { createBookWebResearchService } from "../../apps/api/src/ai/book-web-research.js";
import { hash, out, plan, read } from "./baseline.js";

const data = (v: number, file: string) => read("experiments/book-review-quality-v" + v + "/" + file + ".json");
const decisions = new Map<string, any>();
for (const row of [...data(14, "replay").tasks, ...data(14, "results").tasks]) {
  decisions.set(row.task, row.P15);
}
for (let v = 15; v <= 17; ++v) {
  for (const row of [...data(v, "replay").changed, ...data(v, "results").tasks]) {
    decisions.set(row.task, row["P" + (v + 1)]);
  }
}

async function main() {
  const paths = read(out + "history.json");
  let positions = 0, batches = 0, fresh = 0, candidates = 0, selected = 0;
  const swaps: string[][] = [];
  let swappedPositions = 0;
  const seen = new Set<string>();
  async function check(key: string, r: any, search: any, result: any, trace?: any) {
    ok(!seen.has(key));
    seen.add(key);
    const expected = decisions.get(key);
    ok(expected, key);
    let ids: string[] = [];
    const response = await createBookWebResearchService({
      isEnabled: () => true, getCatalogDocument: async () => r.catalog,
      search: async messages => {
        if (trace) eq(hash(JSON.stringify(messages)), r.searchHash);
        return structuredClone(search);
      },
      provider: async messages => {
        if (trace) eq(hash(JSON.stringify(messages)), trace.digest, key);
        ids = JSON.parse(messages[1].content).candidateIds;
        return result ?? {ok:false,status:502};
      },
    }).research(r.catalog.id, {scope:plan.scope,question:r.trace ? r.question : plan.question});
    eq(ids, expected.candidates, key);
    eq(response.citedSourceIds, expected.final, key);
    if (trace) {
      eq({...response,generatedAt:trace.response.generatedAt},trace.response,key);
      fresh++;
      for (const other of plan.tasks) {
        if (other.task === key) continue;
        const book = { ...r.catalog, author: other.expected_catalog.author, isbn: "" };
        await createBookWebResearchService({
          isEnabled: () => true, getCatalogDocument: async () => book,
          search: async () => structuredClone(search),
          provider: async messages => {
            for (const id of JSON.parse(messages[1].content).candidateIds) swaps.push([key, other.task, id]);
            return { ok: true, model: "fixture", content: '{"sourceIds":[],"insufficientEvidence":true}' };
          },
        }).research(book.id, {scope:plan.scope,question:plan.question});
        swappedPositions += response.sources.length;
      }
    }
    batches++;
    positions += response.sources.length;
    candidates += ids.length;
    selected += response.citedSourceIds.length;
  }
  const groups = [paths.old,paths.recent,paths.last,paths.latest];
  for (let v = 6; v <= 17; v++) {
    for (const task of data(v, "results").tasks) {
      const group = groups[v-6] ?? paths["p"+(v+1)];
      const file = v===17 ? out+"live/"+task.task+"/receipt.json" : group[task.task];
      const bytes = readFileSync(file);
      eq(hash(bytes),task.capture_sha256);
      const r = JSON.parse(bytes.toString());
      if (v===6) await check(task.task,r,r.trace.search_client_result,r.trace.selector_result);
      else if (v===7) {
        for (const arm of r.arms) await check(task.task+"-"+arm.discovery,r,arm.searchClient,arm.selectors.P8.result);
      } else {
        const trace = r.selectors["P"+(v+1)];
        await check(task.task,r,r.searchClient,trace.result,v===17 ? trace : undefined);
      }
    }
  }
  eq(seen.size, decisions.size);
  eq([batches,positions,fresh],[90,1072,8]);
  eq(swappedPositions,672);
  console.log({batches,positions,fresh,candidates,selected,swappedPositions,swaps});
}
main().catch(error=>{console.error(error);process.exitCode=1;});

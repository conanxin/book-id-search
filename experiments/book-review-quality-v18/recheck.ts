/** Supplemental, offline only. Check the amended service against the archived
 * P19 candidates and decisions, with the exact search and selector receipts.
 * Deliberately independent of the frozen trial runner and its source hashes. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync } from "node:fs";
import { createBookWebResearchService } from "../../apps/api/src/ai/book-web-research.js";
import { dir, hash, out, plan, read } from "./baseline.js";

const data = (v: number, file: string) => read("experiments/book-review-quality-v" + v + "/" + file + ".json");
const decisions = new Map<string, any>();
for (const row of [...data(14, "replay").tasks, ...data(14, "results").tasks]) {
  decisions.set(row.task, row.P15);
}
for (let v = 15; v <= 18; ++v) {
  for (const row of [...data(v, "replay").changed, ...data(v, "results").tasks]) {
    decisions.set(row.task, row["P" + (v + 1)]);
  }
}

async function main() {
  const paths = read(out + "history.json");
  const controls = read(dir + "challenge.json");
  eq(controls.map((c:any) => c.id), plan.controls);
  for (const c of controls) {
    const bytes = readFileSync(paths.p18[c.task]);
    eq(hash(bytes), c.capture_sha256);
    const raw = JSON.parse(bytes.toString());
    const book = c.author ? {...raw.catalog, author:c.author, isbn:""} : raw.catalog;
    let candidates: string[] = [];
    const response = await createBookWebResearchService({
      isEnabled: () => true, getCatalogDocument: async () => book,
      search: async () => structuredClone(raw.searchClient),
      provider: async messages => {
        candidates = JSON.parse(messages[1].content).candidateIds;
        return {ok:true, model:"fixture", content:JSON.stringify({sourceIds:c.reply, insufficientEvidence:false})};
      }
    }).research(book.id, {scope:plan.scope, question:plan.question});
    eq({candidates, final:response.citedSourceIds}, c.P19, c.id);
  }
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
  for (let v = 6; v <= 18; v++) {
    for (const task of data(v, "results").tasks) {
      const group = groups[v-6] ?? paths["p"+(v+1)];
      const file = v===18 ? out+"live/"+task.task+"/receipt.json" : group[task.task];
      const bytes = readFileSync(file);
      eq(hash(bytes),task.capture_sha256);
      const r = JSON.parse(bytes.toString());
      if (v===6) await check(task.task,r,r.trace.search_client_result,r.trace.selector_result);
      else if (v===7) {
        for (const arm of r.arms) await check(task.task+"-"+arm.discovery,r,arm.searchClient,arm.selectors.P8.result);
      } else {
        const trace = r.selectors["P"+(v+1)];
        await check(task.task,r,r.searchClient,trace.result,v===18 ? trace : undefined);
      }
    }
  }
  eq(seen.size, decisions.size);
  eq([batches,positions,fresh],[98,1168,8]);
  eq(swappedPositions,672);
  eq(swaps, [["P19-B6", "P19-B7", "W8"]]);
  // These are observed P19 failures for the next iteration, not new trial successes.
  const next = read(dir + "next-cases.json");
  for (const c of next) {
    const observed = c.author_from
      ? swaps.some(([book,author,id]) => book === c.task && author === c.author_from && id === c.id)
      : decisions.get(c.task).candidates.includes(c.id);
    eq(observed, !c.expected, c.task + " " + c.id);
    if (!c.author_from) {
      const task = data(18, "results").tasks.find((r:any) => r.task === c.task);
      eq(task.rows.find((r:any) => r.id === c.id).label, "yes");
    }
  }
  console.log({knownGaps:next.length,controls:controls.length,batches,positions,fresh,candidates,selected,swappedPositions,swaps});
}
main().catch(error=>{console.error(error);process.exitCode=1;});

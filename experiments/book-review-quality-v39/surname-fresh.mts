/** Offline sensitivity after the locked trial. Does not modify the paired results.
 * Every synthetic record retains the title and original cards, with ISBN removed. */
import { deepStrictEqual as eq, ok } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { dir, out, plan, services, hash, read } from "./baseline.js";

const service = await services();
const trials = [];
for (const t of read(dir+"results.json").tasks) {
  const data = readFileSync(out+"live/"+t.task+"/receipt.json");
  eq(hash(data), t.capture_sha256);
  const r = JSON.parse(data.toString());
  const match = /^(（[^）]+）)(.+·)([^；;]+?)著(.*)$/u.exec(r.catalog.author);
  if (!match) continue;
  const [, country, , family, others] = match;
  const name = ["彼得", "卡洛", "阿诺", "安东"].find(n => !JSON.stringify([r.catalog, r.searchClient]).includes(n));
  ok(name);
  for (const tail of new Set(["", others])) {
    const author = country + name + "·" + family + "著" + tail;
    const collect = async (policy: keyof typeof service) => {
      const candidates: string[] = [];
      await service[policy]({
        isEnabled: () => true,
        getCatalogDocument: async () => ({...r.catalog, author, isbn:""}),
        search: async () => structuredClone(r.searchClient),
        provider: async messages => {
          candidates.push(...JSON.parse(messages[1].content).candidateIds);
          return {ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}'};
        }
      }).research(r.catalog.id, {scope:plan.scope, question:plan.question});
      return candidates;
    };
    trials.push({task:t.task, author, retained:!!tail, positions:t.rows.length,
      P39:await collect("P39"), P40:await collect("P40")});
  }
}
const file = dir+"surname-fresh.json";
const result = {task_id:plan.task_id, purpose:"Exploratory offline surname swap after paired scoring", trials};
if (process.argv.includes("--record")) writeFileSync(file, JSON.stringify(result, null, 2)+"\n", {flag:"wx"});
else eq(result,read(file));
console.log(trials.map(r=>[r.task,r.retained,r.P39,r.P40]));

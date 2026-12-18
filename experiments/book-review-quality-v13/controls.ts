/** Post-trial sensitivity checks. Synthetic responses and mismatches are
 * separate from the real selector and the predeclared fresh-title screen. */
import { deepStrictEqual as eq } from "node:assert";
import { services, plan, out, read } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out + "history.json");
  let batches = 0, positions = 0, swapped = 0, leaks = 0;
  async function compare(book: any, question: string, search: any) {
    const payloads = [];
    for (const version of ["P13", "P14"] as const) {
      const result = await api[version]({
        isEnabled: () => true, getCatalogDocument: async () => book,
        search: async () => structuredClone(search), now: () => new Date(0),
        issueSourceReadToken: (_, source) => "fixture-" + source.id,
        provider: async () => ({ ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}' }),
      }).research(book.id, { scope:plan.scope, question });
      payloads.push(result);
    }
    eq(payloads[0], payloads[1]);
    batches++;
    positions += payloads[0].sources.length;
  }
  for (const path of Object.values<string>(paths.old)) {
    const r = read(path);
    await compare(r.catalog, r.question, r.trace.search_client_result);
  }
  for (const path of Object.values<string>(paths.recent)) {
    const r = read(path);
    for (const arm of r.arms) await compare(r.catalog, plan.question, arm.searchClient);
  }
  for (const group of [paths.last, paths.latest, paths.p11, paths.p12, paths.p13]) {
    for (const path of Object.values<string>(group)) {
      const r = read(path);
      await compare(r.catalog, plan.question, r.searchClient);
    }
  }
  for (const task of plan.tasks) {
    const r = read(out + "live/" + task.task + "/receipt.json");
    await compare(r.catalog, plan.question, r.searchClient);
    for (const other of plan.tasks) {
      if (task.task === other.task) continue;
      // Hold title and results constant, swap only the author, remove ISBN.
      const book = { ...r.catalog, author:other.expected_catalog.author, isbn:"" };
      const response = await api.P14({
        isEnabled: () => true, getCatalogDocument: async () => book,
        search: async () => structuredClone(r.searchClient),
        provider: async messages => {
          leaks += JSON.parse(messages[1].content).candidateIds.length;
          return { ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}' };
        },
      }).research(book.id, { scope:plan.scope, question:plan.question });
      eq(response.sources.map(s => s.id), r.selectors.P14.response.sources.map((s:any) => s.id));
      swapped += response.sources.length;
    }
  }
  console.log({ batches, positions, swapped, leaks });
  const capture = read(paths.p11["P11-B6"]);
  for (const pair of [["W3","W5"], ["W5","W3"]]) {
    const results = [];
    for (const version of ["P13", "P14"] as const) {
      const response = await api[version]({
        isEnabled: () => true, getCatalogDocument: async () => capture.catalog,
        search: async () => structuredClone(capture.searchClient),
        provider: async () => ({ ok:true, model:"fixture", content:JSON.stringify({sourceIds:pair, insufficientEvidence:false}) }),
      }).research(capture.catalog.id, { scope:plan.scope, question:plan.question });
      results.push(response.citedSourceIds);
      eq(response.sources.map(s => s.id), capture.selectors.P11.response.sources.map((s:any) => s.id));
    }
    eq(results, [[pair[0]], [pair[0]]]);
    console.log("Synthetic selection", results);
  }
}
main().catch(e => { console.error(e); process.exitCode=1; });

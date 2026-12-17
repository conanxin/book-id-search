/** Post-trial sensitivity checks. Synthetic responses and mismatches are
 * separate from the real selector and the predeclared fresh-title screen. */
import { deepStrictEqual as eq } from "node:assert";
import { services, plan, out, read } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out + "history.json");
  let before = 0, after = 0;
  let batches = 0, positions = 0;
  const swaps = {P22:0,P23:0}, leaks = {P22:0,P23:0};
  async function compare(book: any, question: string, search: any) {
    const payloads = [];
    for (const version of ["P22", "P23"] as const) {
      const result = await api[version]({
        isEnabled: () => true, getCatalogDocument: async () => book,
        search: async () => structuredClone(search), now: () => new Date(0),
        issueSourceReadToken: (_, source) => "fixture-" + source.id,
        provider: async messages => {
          const {sources,candidateIds} = JSON.parse(messages[1].content);
          if (version === "P23") {
            eq(sources.map((s:any) => s.id), candidateIds);
            after += sources.length;
          } else before += sources.length;
          return { ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}' };
        },
      }).research(book.id, { scope:plan.scope, question });
      payloads.push({...result,sources:result.sources.map(({reviewPassage:_,...card})=>card)});
    }
    eq(payloads[0], payloads[1]);
    // In general mode even the provider messages must remain byte-identical.
    const messages:string[] = [];
    for (const version of ["P22","P23"] as const) {
      await api[version]({
        isEnabled:()=>true, getCatalogDocument:async()=>book,
        search:async m=>{messages.push(JSON.stringify(m));return structuredClone(search);},
        provider:async m=>{
          messages.push(JSON.stringify(m));
          return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
        },
      }).research(book.id,{question});
    }
    eq(messages.slice(0,2),messages.slice(2));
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
  for (const group of [paths.last, paths.latest, paths.p11, paths.p12, paths.p13, paths.p14, paths.p15, paths.p16, paths.p17, paths.p18, paths.p19, paths.p20, paths.p21, paths.p22]) {
    for (const path of Object.values<string>(group)) {
      const r = read(path);
      await compare(r.catalog, plan.question, r.searchClient);
    }
  }
  const failed=read("experiments/book-review-quality-v22/results.json").failed;
  for (const task of plan.tasks.filter((t:any)=>!failed.some((f:any)=>t.task===f.task))) {
    const r = read(out + "live/" + task.task + "/receipt.json");
    await compare(r.catalog, plan.question, r.searchClient);
    for (const other of plan.tasks) {
      if (task.task === other.task) continue;
      // Hold title and results constant, swap only the author, remove ISBN.
      const book = { ...r.catalog, author:other.expected_catalog.author, isbn:"" };
      for (const version of ["P22","P23"] as const) {
        const response = await api[version]({
          isEnabled: () => true, getCatalogDocument: async () => book,
          search: async () => structuredClone(r.searchClient),
          provider: async messages => {
            const ids=JSON.parse(messages[1].content).candidateIds;
            leaks[version] += ids.length;
            if (ids.length) console.log("Author mismatch",version,task.task,book.author,ids);
            return { ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}' };
          },
        }).research(book.id, { scope:plan.scope, question:plan.question });
        eq(response.sources.map(s => s.id), r.selectors.P23.response.sources.map((s:any) => s.id));
        swaps[version] += response.sources.length;
      }
    }
  }
  console.log({ batches, positions, before, after, swaps, leaks });

}
main().catch(e => { console.error(e); process.exitCode=1; });

/** Post-trial sensitivity checks. Synthetic responses and mismatches are
 * separate from the real selector and the predeclared fresh-title screen. */
import { deepStrictEqual as eq } from "node:assert";
import { writeFileSync } from "node:fs";
import { dir, services, plan, out, read } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out + "history.json");
  let before = 0, after = 0;
  let batches = 0, positions = 0;
  const swaps = {P39:0,P40:0}, leaks = {P39:0,P40:0};
  async function compare(book: any, question: string, search: any) {
    const payloads = [];
    for (const version of ["P39", "P40"] as const) {
      const result = await api[version]({
        isEnabled: () => true, getCatalogDocument: async () => book,
        search: async () => structuredClone(search), now: () => new Date(0),
        issueSourceReadToken: (_, source) => "fixture-" + source.id,
        provider: async messages => {
          const {sources,candidateIds} = JSON.parse(messages[1].content);
          if (version === "P40") {
            eq(sources.map((s:any) => s.id), candidateIds);
            after += sources.length;
          } else before += sources.length;
          return { ok:true, model:"fixture", content:'{"sourceIds":[],"insufficientEvidence":true}' };
        },
      }).research(book.id, { scope:plan.scope, question });
      payloads.push(result.sources.map(({reviewPassage,...card})=>card));
    }
    eq(payloads[0], payloads[1]);
    // In general mode even the provider messages must remain byte-identical.
    const messages:string[] = [];
    for (const version of ["P39","P40"] as const) {
      const general = await api[version]({
        isEnabled:()=>true, getCatalogDocument:async()=>book,
        search:async m=>{messages.push(JSON.stringify(m));return structuredClone(search);},
        provider:async m=>{
          messages.push(JSON.stringify(m));
          return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
        },
      }).research(book.id,{question});
      messages.push(JSON.stringify({...general,generatedAt:null}));
    }
    eq(messages.slice(0,messages.length/2),messages.slice(messages.length/2));
    batches++;
    positions += payloads[0].length;
  }
  for (const path of Object.values<string>(paths.old)) {
    const r = read(path);
    await compare(r.catalog, r.question, r.trace.search_client_result);
  }
  for (const path of Object.values<string>(paths.recent)) {
    const r = read(path);
    for (const arm of r.arms) await compare(r.catalog, plan.question, arm.searchClient);
  }
  for (const group of [paths.last, paths.latest, paths.p11, paths.p12, paths.p13, paths.p14, paths.p15, paths.p16, paths.p17, paths.p18, paths.p19, paths.p20, paths.p21, paths.p22, paths.p23, paths.p24, paths.p25, paths.p26, paths.p27, paths.p28, paths.p29, paths.p30, paths.p31, paths.p32, paths.p33, paths.p34, paths.p35, paths.p36, paths.p37, paths.p38, paths.p39]) {
    for (const path of Object.values<string>(group)) {
      const r = read(path);
      await compare(r.catalog, plan.question, r.searchClient);
    }
  }
  const failed=read("experiments/book-review-quality-v39/results.json").failed;
  for (const task of plan.tasks.filter((t:any)=>!failed.some((f:any)=>t.task===f.task))) {
    const r = read(out + "live/" + task.task + "/receipt.json");
    await compare(r.catalog, plan.question, r.searchClient);
    for (const other of plan.tasks) {
      if (task.task === other.task) continue;
      // Hold title and results constant, swap only the author, remove ISBN.
      const book = { ...r.catalog, author:other.expected_catalog.author, isbn:"" };
      for (const version of ["P39","P40"] as const) {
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
        eq(response.sources.map(s => s.id), r.selectors.P40.response.sources.map((s:any) => s.id));
        swaps[version] += response.sources.length;
      }
    }
  }
  const stats={ batches, positions, before, after, swaps, leaks };
  console.log(stats);
  writeFileSync(dir+"additional-controls.json",JSON.stringify(stats,null,2)+"\n");

}
main().catch(e => { console.error(e); process.exitCode=1; });

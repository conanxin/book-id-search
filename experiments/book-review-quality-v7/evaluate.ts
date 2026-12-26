/** Offline only. Compare P7 and P8 on the saved model IDs and cross-check all paired results. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

const save = (name: string, data: unknown) => writeFileSync(dir + name + ".json", JSON.stringify(data,null,2)+"\n");
const inputHash = (s: any) => hash(JSON.stringify([s.title,s.excerpt]));
const view = (r: any) => r.sources.map(({reviewPassage: _, ...s}: any) => s);
const counts = (rows: any[]) => Object.fromEntries(["yes","no","uncertain"].map(label=>[label,rows.filter(x=>x.label===label).length]));

async function main() {
  const api = await services(process.argv[2]);
  const policies = ["P7","P8"] as const;
  async function replay(policy: "P7"|"P8", catalog: any, question: string, search: any, result: any) {
    let input: any, book: any;
    const response = await api[policy]({
      isEnabled:()=>true, getCatalogDocument:async()=>catalog,
      search:async messages=>{ book=JSON.parse(messages[1].content).book;return search; },
      provider:async messages=>{ input=JSON.parse(messages[1].content);return result; },
      now:()=>new Date(0),
    }).research(catalog.id,{scope:plan.scope,question});
    return {input,book,response};
  }
  const records=read(out+"known.json"), previous=read("experiments/book-review-quality-v6/results.json");
  const known=[];
  for (const t of previous.tasks) {
    const data=readFileSync(records[t.task]);
    deepStrictEqual(hash(data),t.capture_sha256);
    const c=JSON.parse(data.toString());
    const [old,next]=await Promise.all(policies.map(p=>replay(p,c.catalog,c.question,c.trace.search_client_result,c.trace.selector_result)));
    deepStrictEqual(old.response.citedSourceIds,t.selected_after);
    deepStrictEqual(view(old.response),view(next.response));
    const candidates=next.input.candidateIds as string[];
    const rows=t.rows.map((x:any,i:number)=>{
      deepStrictEqual(x.id,next.response.sources[i].id);
      return { id:x.id, label:x.label, model:x.model_selected, eligible:candidates.includes(x.id),
        old:old.response.citedSourceIds.includes(x.id), next:next.response.citedSourceIds.includes(x.id) };
    });
    known.push({task:t.task,capture_sha256:t.capture_sha256,candidates,before:t.selected_after,after:next.response.citedSourceIds,rows});
  }
  const all=known.flatMap(t=>t.rows);
  const replaySummary={sources:all.length,before:counts(all.filter(r=>r.old)),after:counts(all.filter(r=>r.next)),
    offered:counts(all.filter(r=>r.eligible)),not_selected_but_eligible:counts(all.filter(r=>r.eligible&&!r.model)),
    changes:known.filter(t=>JSON.stringify(t.before)!==JSON.stringify(t.after)).map(t=>t.task)};
  console.log(JSON.stringify(replaySummary));
  save("replay",{task_id:plan.task_id,summary:replaySummary,tasks:known});
  if (process.argv[3]==="known") return;

  const labels=read(dir+"labels-frozen.json");
  const byHash=new Map<string,any>(labels.items.map((x:any)=>[x.input_sha256,x]));
  deepStrictEqual(byHash.size,labels.items.length);
  const used=new Set(),tasks=[];
  const launcher=read(out+"live/launcher-receipt.json");
  deepStrictEqual(launcher.protocol_sha256,hash(readFileSync(dir+"protocol.json")));
  for(const t of plan.tasks) {
    const record=launcher.runs.find((r:any)=>r.task===t.task);
    const bytes=readFileSync(record.receipt),r=JSON.parse(bytes.toString());
    deepStrictEqual(hash(bytes),record.receipt_sha256);
    deepStrictEqual(hash(bytes),labels.receipts[t.task]);
    deepStrictEqual(r.catalog,t.expected_catalog);
    deepStrictEqual(r.head,launcher.capture_commit);
    deepStrictEqual(r.arms.map((a:any)=>a.discovery),t.order);
    const arms=[];
    for(const arm of r.arms) {
      const common=arm.selectors[arm.discovery].response;
      ok(arm.searchClient?.ok && common);
      const rows=common.sources.map((s:any)=>{
        const key=inputHash(s), label=byHash.get(key)?.label;
        ok(["yes","no","uncertain"].includes(label));
        used.add(key);
        return {id:s.id,title:s.title.slice(0,80),url:s.url,input_sha256:key,label};
      });
      const decisions:Record<string, any>={};
      for(const policy of policies) {
        const trace=arm.selectors[policy];
        const result=trace.result?.ok ? trace.result : {ok:false,status:502};
        const check=await replay(policy,r.catalog,plan.question,arm.searchClient,result);
        if(policy===arm.discovery) deepStrictEqual(check.book,arm.searchBook);
        deepStrictEqual(check.input,trace.input);
        deepStrictEqual(view(check.response),view(common));
        deepStrictEqual({...check.response,generatedAt:trace.response.generatedAt},trace.response);
        const final=check.response.citedSourceIds;
        const valid=check.response.source!=="unselected_sources" && (!rows.length||trace.result?.ok===true);
        const model=valid && trace.result ? JSON.parse(trace.result.content).sourceIds : null;
        decisions[policy]={valid,model,final,selected:counts(rows.filter((x:any)=>final.includes(x.id)))};
      }
      arms.push({discovery:arm.discovery,searchBook:arm.searchBook,queries:common.search.queries,calls:common.search.calls,
        returned:counts(rows),candidates:arm.selectors.P8.input?.candidateIds??[],decisions,rows});
    }
    tasks.push({task:t.task,sample:t.sample,counts:r.counts,capture_sha256:hash(bytes),arms});
  }
  deepStrictEqual(used.size,byHash.size);
  const summary=[];
  for(const sample of ["development","fresh"]) for(const discovery of policies) {
    const arms=tasks.filter(t=>t.sample===sample).flatMap(t=>t.arms).filter(a=>a.discovery===discovery);
    const rows=arms.flatMap(a=>a.rows);
    const selected=(policy:string)=>counts(arms.flatMap(a=>a.rows.filter((x:any)=>a.decisions[policy].final.includes(x.id))));
    summary.push({sample,discovery,sources:rows.length,returned:counts(rows),P7:selected("P7"),P8:selected("P8"),
      invalid:arms.flatMap(a=>Object.values(a.decisions)).filter((d:any)=>!d.valid).length});
  }
  console.log(JSON.stringify(summary));
  save("results",{task_id:plan.task_id,unique_inputs:used.size,summary,tasks});
}
main().catch(e=>{console.error(e);process.exitCode=1;});

/** Recovery analysis for an incomplete trial. Keep the original protocol and
 * all eight receipts. The full-trial screen stays false on any missing pair.
 * Regenerate the historical comparison with evaluate.ts <parent> known. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

const policies = ["P15","P16"] as const;
type Policy = typeof policies[number];
const save = (name:string, data:unknown) => writeFileSync(dir + name + ".json", JSON.stringify(data,null,2)+"\n");
const key = (s:any) => hash(JSON.stringify([s.title,s.excerpt]));
const counts = (rows:any[]) => Object.fromEntries(["yes","no","uncertain"].map(k=>[k,rows.filter(x=>x.label===k).length]));
const summary = (tasks:any[]) => {
  const rows = tasks.flatMap(t=>t.rows);
  const by = (policy:Policy) => ({
    proposed_outside:tasks.reduce((n,t)=>n+(t[policy].model??[]).filter((id:string)=>!t[policy].candidates.includes(id)).length,0),
    selected:counts(rows.filter(x=>x[policy].selected)),
    eligible:counts(rows.filter(x=>x[policy].eligible)),
    requests:tasks.filter(t=>t[policy].requested).length,
    invalid:tasks.filter(t=>t[policy].valid===false).length,
    unavailable_replay:tasks.filter(t=>t[policy].valid===null).length,
    duplicate_positions:tasks.reduce((n,t)=>n+t[policy].duplicates.length,0),
  });
  return { batches:tasks.length, sources:rows.length, returned:counts(rows), P15:by("P15"), P16:by("P16"),
    newly_eligible:counts(rows.filter(x=>!x.P15.eligible && x.P16.eligible)),
    lost_eligible:counts(rows.filter(x=>x.P15.eligible && !x.P16.eligible)),
    newly_selected:counts(rows.filter(x=>!x.P15.selected && x.P16.selected)),
    lost_selected:counts(rows.filter(x=>x.P15.selected && !x.P16.selected)) };
};

async function main() {
  const api = await services(process.argv[2]);
  async function compare(task:string, digest:string, catalog:any, question:string, search:any,
    traces:any, labels:(s:any,i:number)=>string, live?:any) {
    const runs:any = {};
    for (const policy of policies) {
      const trace = traces[policy];
      let input:any, requestHash:string|undefined, searchHash = "";
      const response = await api[policy]({
        isEnabled:()=>true, getCatalogDocument:async()=>catalog, now:()=>new Date(0),
        search:async messages=>{ searchHash=hash(JSON.stringify(messages)); return structuredClone(search); },
        provider:async messages=>{
          input=JSON.parse(messages[1].content);
          requestHash=hash(JSON.stringify(messages));
          return trace.result ?? {ok:false,status:502};
        },
      }).research(catalog.id,{scope:plan.scope,question});
      if (live) {
        deepStrictEqual(searchHash,live.searchHash);
        deepStrictEqual(input,trace.input);
        deepStrictEqual(requestHash,trace.digest);
        deepStrictEqual({...response,generatedAt:trace.response.generatedAt},trace.response);
      }
      const final=response.citedSourceIds, candidates=input?.candidateIds ?? [];
      const missing = !!input && !trace.result && !live;
      const valid = missing ? null : response.source!=="unselected_sources" && (!input || trace.result?.ok===true);
      const model=valid && input ? JSON.parse(trace.result.content).sourceIds : null;
      if (policy==="P16") {
        deepStrictEqual(!!input,candidates.length>0);
        if (!input) deepStrictEqual(response.source,"insufficient_sources");
      }
      ok(final.every(id=>candidates.includes(id) && model.includes(id)));
      const duplicates:string[]=(model??[]).filter((id:string)=>candidates.includes(id) && !final.includes(id));
      runs[policy]={response,input,searchHash,decision:{candidates,model,final,duplicates,requested:!!input,valid}};
    }
    const {P15:a,P16:b}=runs;
    deepStrictEqual(a.searchHash,b.searchHash);
    const raw = (r:any)=>r.response.sources.map(({reviewPassage:_,...s}:any)=>s);
    deepStrictEqual(raw(a),raw(b));
    for (const run of [a,b]) {
      const ids=run.decision.candidates;
      deepStrictEqual(run.input?.sources.map((s:any)=>s.id) ?? [],ids);
    }
    const ids=b.decision.candidates;
    ok(ids.every((id:string)=>a.decision.candidates.includes(id)));
    if (b.input) deepStrictEqual(b.input, {...a.input,candidateIds:ids,sources:a.input.sources.filter((s:any)=>ids.includes(s.id))});
    const rows=a.response.sources.map((s:any,i:number)=>{
      const label=labels(s,i);
      ok(["yes","no","uncertain"].includes(label));
      const row=(r:any)=>({eligible:r.decision.candidates.includes(s.id),selected:r.decision.final.includes(s.id)});
      return {id:s.id,label, input_sha256:key(s), ...(live ? {title:s.title.slice(0,80),url:s.url}:{}),
        P15:row(a),P16:row(b)};
    });
    return {task,capture_sha256:digest,P15:a.decision,P16:b.decision,rows};
  }
  const frozen=read(dir+"labels-frozen.json");
  const labels=new Map<string,string>(frozen.items.map((x:any)=>[x.input_sha256,x.label]));
  deepStrictEqual(labels.size,frozen.items.length);
  const live=read(out+"live/launcher-receipt.json"), used=new Set<string>(), tasks=[];
  deepStrictEqual(hash(readFileSync(dir+"protocol.json")),live.protocol_sha256);
  const failed = [];
  for (const t of plan.tasks) {
    const record=live.runs.find((x:any)=>x.task===t.task);
    const bytes=readFileSync(record.receipt), r=JSON.parse(bytes.toString());
    deepStrictEqual(hash(bytes),record.receipt_sha256);
    deepStrictEqual(hash(bytes),frozen.receipts[t.task]);
    deepStrictEqual(r.head,live.capture_commit);
    deepStrictEqual(r.protocol_sha256,live.protocol_sha256);
    deepStrictEqual(r.catalog,t.expected_catalog);
    deepStrictEqual(r.counts.search,1);
    if (r.searchClient?.ok===false) {
      deepStrictEqual(r.counts.selector,0);
      deepStrictEqual(Object.keys(r.selectors),[t.order[0]]);
      deepStrictEqual(r.selectors[t.order[0]],{error:"REQUEST_FAILED"});
      failed.push({task:t.task,capture_sha256:hash(bytes),counts:r.counts,stage:"search",status:r.searchClient.status});
      continue;
    }
    deepStrictEqual(Object.keys(r.selectors),t.order);
    ok(r.searchClient?.ok);
    const cache=new Map();
    for (const policy of t.order) {
      const x=r.selectors[policy];
      if (!x.digest) continue;
      deepStrictEqual(cache.has(x.digest),x.reused);
      if (x.reused) deepStrictEqual(cache.get(x.digest),x.result);
      cache.set(x.digest,x.result);
    }
    deepStrictEqual(cache.size,r.counts.selector);
    const run=await compare(t.task,hash(bytes),r.catalog,plan.question,r.searchClient,r.selectors,
      s=>{used.add(key(s));return labels.get(key(s))!;},r);
    tasks.push({...run,counts:r.counts,queries:r.searchClient.queries,search_calls:r.searchClient.searchCalls});
  }
  deepStrictEqual(used.size,labels.size);
  deepStrictEqual(tasks.length+failed.length,plan.tasks.length);
  deepStrictEqual(failed.map(t=>[t.task,t.status]),[["P16-B7",400]]);
  const result={task_id:plan.task_id,unique_inputs:used.size,summary:summary(tasks),failed,tasks};
  console.log(JSON.stringify(result.summary));
  save("results",result);
  // For this incomplete trial use observed-summary.mjs to aggregate the page audit.
}
main().catch(e=>{console.error(e);process.exitCode=1;});

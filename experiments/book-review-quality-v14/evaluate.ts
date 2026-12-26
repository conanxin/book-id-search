/** Offline verification of both service paths. Reads only frozen local captures. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

const policies = ["P14","P15"] as const;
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
  return { batches:tasks.length, sources:rows.length, returned:counts(rows), P14:by("P14"), P15:by("P15"),
    newly_eligible:counts(rows.filter(x=>!x.P14.eligible && x.P15.eligible)),
    lost_eligible:counts(rows.filter(x=>x.P14.eligible && !x.P15.eligible)),
    newly_selected:counts(rows.filter(x=>!x.P14.selected && x.P15.selected)),
    lost_selected:counts(rows.filter(x=>x.P14.selected && !x.P15.selected)) };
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
      if (policy==="P15") {
        deepStrictEqual(!!input,candidates.length>0);
        if (!input) deepStrictEqual(response.source,"insufficient_sources");
      }
      ok(final.every(id=>candidates.includes(id) && model.includes(id)));
      const duplicates:string[]=(model??[]).filter((id:string)=>candidates.includes(id) && !final.includes(id));
      runs[policy]={response,input,searchHash,decision:{candidates,model,final,duplicates,requested:!!input,valid}};
    }
    const {P14:a,P15:b}=runs;
    deepStrictEqual(a.searchHash,b.searchHash);
    deepStrictEqual(a.response.sources,b.response.sources);
    deepStrictEqual(a.decision.candidates,b.decision.candidates);
    if (a.input) {
      const ids = a.decision.candidates;
      deepStrictEqual(a.input.sources.map((s:any)=>s.id),a.response.sources.map((s:any)=>s.id));
      deepStrictEqual(b.input, {...a.input, sources:a.input.sources.filter((s:any)=>ids.includes(s.id))});
      deepStrictEqual(b.input.sources.map((s:any)=>s.id),ids);
    }
    if (!live) deepStrictEqual(a.decision,b.decision);
    const rows=a.response.sources.map((s:any,i:number)=>{
      const label=labels(s,i);
      ok(["yes","no","uncertain"].includes(label));
      const row=(r:any)=>({eligible:r.decision.candidates.includes(s.id),selected:r.decision.final.includes(s.id)});
      return {id:s.id,label, input_sha256:key(s), ...(live ? {title:s.title.slice(0,80),url:s.url}:{}),
        P14:row(a),P15:row(b)};
    });
    return {task,capture_sha256:digest,P14:a.decision,P15:b.decision,rows};
  }
  const paths=read(out+"history.json"), known=[];
  const snapshots=read("experiments/book-review-quality-v13/replay.json").tasks;
  function verifyPrevious(run:any) {
    const prior=snapshots.find((t:any)=>t.task===run.task);
    deepStrictEqual(run.P14.final, prior.P14.final);
    deepStrictEqual(run.P14.candidates, prior.P14.candidates);
  }
  for (const t of read("experiments/book-review-quality-v6/results.json").tasks) {
    const bytes=readFileSync(paths.old[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace={result:c.trace.selector_result};
    const run=await compare(t.task,t.capture_sha256,c.catalog,c.question,c.trace.search_client_result,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(s.id,t.rows[i].id);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  const first=summary(known);
  for (const t of read("experiments/book-review-quality-v7/results.json").tasks) {
    const bytes=readFileSync(paths.recent[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString());
    for (const a of t.arms) {
      const raw=c.arms.find((arm:any)=>arm.discovery===a.discovery);
      const trace=raw.selectors.P8;
      const run=await compare(t.task+"-"+a.discovery,t.capture_sha256,c.catalog,plan.question,raw.searchClient,
        {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),a.rows[i].input_sha256);return a.rows[i].label;});
      verifyPrevious(run);
      known.push(run);
    }
  }
  for (const t of read("experiments/book-review-quality-v8/results.json").tasks) {
    const bytes=readFileSync(paths.last[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P9;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v9/results.json").tasks) {
    const bytes=readFileSync(paths.latest[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P10;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v10/results.json").tasks) {
    const bytes=readFileSync(paths.p11[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P11;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v11/results.json").tasks) {
    const bytes=readFileSync(paths.p12[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P12;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v12/results.json").tasks) {
    const bytes=readFileSync(paths.p13[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P13;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v13/results.json").tasks) {
    const bytes=readFileSync(paths.p14[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace=c.selectors.P14;
    const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
      {P14:trace,P15:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
    deepStrictEqual(run.P14.final,t.P14.final);
    deepStrictEqual(run.P14.candidates,t.P14.candidates);
    known.push(run);
  }
  const historical={task_id:plan.task_id,original:first,summary:summary(known),tasks:known};
  console.log(JSON.stringify(historical.summary));
  save("replay",historical);
  if(process.argv[3]==="known") return;

  const frozen=read(dir+"labels-frozen.json");
  const labels=new Map<string,string>(frozen.items.map((x:any)=>[x.input_sha256,x.label]));
  deepStrictEqual(labels.size,frozen.items.length);
  const live=read(out+"live/launcher-receipt.json"), used=new Set<string>(), tasks=[];
  deepStrictEqual(hash(readFileSync(dir+"protocol.json")),live.protocol_sha256);
  for (const t of plan.tasks) {
    const record=live.runs.find((x:any)=>x.task===t.task);
    const bytes=readFileSync(record.receipt), r=JSON.parse(bytes.toString());
    deepStrictEqual(hash(bytes),record.receipt_sha256);
    deepStrictEqual(hash(bytes),frozen.receipts[t.task]);
    deepStrictEqual(r.head,live.capture_commit);
    deepStrictEqual(r.protocol_sha256,live.protocol_sha256);
    deepStrictEqual(r.catalog,t.expected_catalog);
    deepStrictEqual(r.counts.search,1);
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
  const result={task_id:plan.task_id,unique_inputs:used.size,summary:summary(tasks),tasks};
  console.log(JSON.stringify(result.summary));
  save("results",result);
  const s = result.summary;
  const pass = s.batches === plan.tasks.length && !s.P14.invalid && !s.P15.invalid
    && !s.P15.proposed_outside && s.P15.selected.yes > s.P14.selected.yes && s.P15.selected.no <= s.P14.selected.no
    && s.P15.selected.uncertain <= s.P14.selected.uncertain
    && tasks.every(t=>t.rows.filter((r:any)=>r.P15.selected && r.label==="yes").length
      >= t.rows.filter((r:any)=>r.P14.selected && r.label==="yes").length);
  console.log(JSON.stringify({screen:pass}));
}
main().catch(e=>{console.error(e);process.exitCode=1;});

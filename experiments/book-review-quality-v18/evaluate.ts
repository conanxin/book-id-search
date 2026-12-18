/** Replay archived or paired fresh captures without provider access. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

const policies = ["P18","P19"] as const;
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
  return { batches:tasks.length, sources:rows.length, returned:counts(rows), P18:by("P18"), P19:by("P19"),
    newly_eligible:counts(rows.filter(x=>!x.P18.eligible && x.P19.eligible)),
    lost_eligible:counts(rows.filter(x=>x.P18.eligible && !x.P19.eligible)),
    newly_selected:counts(rows.filter(x=>!x.P18.selected && x.P19.selected)),
    lost_selected:counts(rows.filter(x=>x.P18.selected && !x.P19.selected)) };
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
      if (policy==="P19") {
        deepStrictEqual(!!input,candidates.length>0);
        if (!input) deepStrictEqual(response.source,"insufficient_sources");
      }
      ok(final.every(id=>candidates.includes(id) && model.includes(id)));
      const duplicates:string[]=(model??[]).filter((id:string)=>candidates.includes(id) && !final.includes(id));
      runs[policy]={response,input,searchHash,decision:{candidates,model,final,duplicates,requested:!!input,valid}};
    }
    const {P18:a,P19:b}=runs;
    deepStrictEqual(a.searchHash,b.searchHash);
    const raw = (r:any)=>r.response.sources.map(({reviewPassage:_,...s}:any)=>s);
    deepStrictEqual(raw(a),raw(b));
    for (const run of [a,b]) {
      const ids=run.decision.candidates;
      deepStrictEqual(run.input?.sources.map((s:any)=>s.id) ?? [],ids);
    }
    if (b.input && a.input) {
      const common=(s:any)=>s.sources.filter((r:any)=>a.decision.candidates.includes(r.id)&&b.decision.candidates.includes(r.id));
      deepStrictEqual(common(a.input),common(b.input));
    }
    const rows=a.response.sources.map((s:any,i:number)=>{
      const label=labels(s,i);
      ok(["yes","no","uncertain"].includes(label));
      const row=(r:any)=>({eligible:r.decision.candidates.includes(s.id),selected:r.decision.final.includes(s.id)});
      return {id:s.id,label, input_sha256:key(s), ...(live ? {title:s.title.slice(0,80),url:s.url}:{}),
        P18:row(a),P19:row(b)};
    });
    return {task,capture_sha256:digest,P18:a.decision,P19:b.decision,rows};
  }
  const paths=read(out+"history.json"), known=[];
  const older=read("experiments/book-review-quality-v14/replay.json").tasks.concat(
    read("experiments/book-review-quality-v14/results.json").tasks);
  const u16=read("experiments/book-review-quality-v15/replay.json").changed.concat(
    read("experiments/book-review-quality-v15/results.json").tasks);
  const u17=read("experiments/book-review-quality-v16/replay.json").changed.concat(
    read("experiments/book-review-quality-v16/results.json").tasks);
  const updates=read("experiments/book-review-quality-v17/replay.json").changed;
  function verifyPrevious(run:any) {
    const previous=updates.find((t:any)=>t.task===run.task)?.P18
      ?? u17.find((t:any)=>t.task===run.task)?.P17
      ?? u16.find((t:any)=>t.task===run.task)?.P16 ?? older.find((t:any)=>t.task===run.task).P15;
    deepStrictEqual(run.P18.final,previous.final);
    deepStrictEqual(run.P18.candidates,previous.candidates);
  }
  for (const t of read("experiments/book-review-quality-v6/results.json").tasks) {
    const bytes=readFileSync(paths.old[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace={result:c.trace.selector_result};
    const run=await compare(t.task,t.capture_sha256,c.catalog,c.question,c.trace.search_client_result,
      {P18:trace,P19:trace},(s,i)=>{deepStrictEqual(s.id,t.rows[i].id);return t.rows[i].label;});
    verifyPrevious(run);
    known.push(run);
  }
  for (const t of read("experiments/book-review-quality-v7/results.json").tasks) {
    const bytes=readFileSync(paths.recent[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString());
    for (const a of t.arms) {
      const raw=c.arms.find((arm:any)=>arm.discovery===a.discovery);
      const trace=raw.selectors.P8;
      const run=await compare(t.task+"-"+a.discovery,t.capture_sha256,c.catalog,plan.question,raw.searchClient,
        {P18:trace,P19:trace},(s,i)=>{deepStrictEqual(key(s),a.rows[i].input_sha256);return a.rows[i].label;});
      verifyPrevious(run);
      known.push(run);
    }
  }
  for (let v=8;v<=17;v++) {
    const group=v===8?paths.last:v===9?paths.latest:paths["p"+(v+1)];
    for (const t of read("experiments/book-review-quality-v"+v+"/results.json").tasks) {
      const bytes=readFileSync(group[t.task]);
      deepStrictEqual(hash(bytes),t.capture_sha256);
      const c=JSON.parse(bytes.toString()), trace=c.selectors["P"+(v+1)];
      const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
        {P18:trace,P19:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
      if(v<17) verifyPrevious(run);
      else {
        deepStrictEqual(run.P18.final,t.P18.final);
        deepStrictEqual(run.P18.candidates,t.P18.candidates);
      }
      known.push(run);
    }
  }
  const changed=known.filter(t=>JSON.stringify(t.P18)!==JSON.stringify(t.P19));
  save("replay",{task_id:plan.task_id,summary:summary(known),changed});
  console.log("Archived",JSON.stringify(summary(known)),changed.map(t=>t.task));
  if(process.argv[3]==="known") return;

  const frozen=read(dir+"labels-frozen.json");
  const labels=new Map<string,string>(frozen.items.map((x:any)=>[x.input_sha256,x.label]));
  deepStrictEqual(labels.size,frozen.items.length);
  const live=read(out+"live/launcher-receipt.json"), used=new Set<string>(), tasks=[];
  deepStrictEqual(hash(readFileSync(dir+"protocol.json")),live.protocol_sha256);
  const failed = [];
  for (const t of plan.tasks) {
    const record=live.runs.find((x:any)=>x.task===t.task);
    if (!record.receipt) {
      failed.push({task:t.task,stage:"capture",code:record.error_code});
      continue;
    }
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
      ok(r.selectors[t.order[0]].error);
      failed.push({task:t.task,capture_sha256:hash(bytes),counts:r.counts,stage:"search",status:r.searchClient.status,code:r.selectors[t.order[0]].error});
      continue;
    }
    if (Object.values(r.selectors).some((x:any)=>x.error)) {
      failed.push({task:t.task,capture_sha256:hash(bytes),counts:r.counts,stage:"research"});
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
    const outcome=(d:any)=>!run.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained";
    const outcomes={P18:outcome(run.P18),P19:outcome(run.P19)};
    tasks.push({...run,outcomes,counts:r.counts,queries:r.searchClient.queries,search_calls:r.searchClient.searchCalls});
  }
  deepStrictEqual(used.size,labels.size);
  deepStrictEqual(tasks.length+failed.length,plan.tasks.length);
  const result={task_id:plan.task_id,unique_inputs:used.size,summary:summary(tasks),failed,tasks};
  console.log(JSON.stringify(result.summary));
  save("results",result);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

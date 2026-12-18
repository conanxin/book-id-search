/** Replay archived or paired fresh captures without provider access. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual, ok } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

const policies = ["P38","P39"] as const;
type Policy = typeof policies[number];
const save = (name:string, data:unknown) => writeFileSync(dir + name + ".json", JSON.stringify(data,null,2)+"\n");
const key = (s:any) => hash(JSON.stringify([s.title,s.excerpt]));
const counts = (rows:any[]) => Object.fromEntries(["yes","no","uncertain"].map(k=>[k,rows.filter(x=>x.label===k).length]));
const summary = (tasks:any[]) => {
  const rows = tasks.flatMap(t=>t.rows);
  const by = (policy:Policy) => ({
    proposed_outside:tasks.reduce((n,t)=>n+(t[policy].outside??[]).length,0),
    supplemental_calls:tasks.filter(t=>t[policy].extra).length,
    selected:counts(rows.filter(x=>x[policy].selected)),
    eligible:counts(rows.filter(x=>x[policy].eligible)),
    requests:tasks.filter(t=>t[policy].requested).length,
    invalid:tasks.filter(t=>t[policy].valid===false).length,
    unavailable_replay:tasks.filter(t=>t[policy].valid===null).length,
    duplicate_positions:tasks.reduce((n,t)=>n+t[policy].duplicates.length,0),
  });
  return { batches:tasks.length, sources:rows.length, returned:counts(rows), P38:by("P38"), P39:by("P39"),
    newly_eligible:counts(rows.filter(x=>!x.P38.eligible && x.P39.eligible)),
    lost_eligible:counts(rows.filter(x=>x.P38.eligible && !x.P39.eligible)),
    newly_selected:counts(rows.filter(x=>!x.P38.selected && x.P39.selected)),
    lost_selected:counts(rows.filter(x=>x.P38.selected && !x.P39.selected)) };
};

async function main() {
  const api = await services(process.argv[2]);
  async function compare(task:string, digest:string, catalog:any, question:string, search:any,
    traces:any, labels:(s:any,i:number)=>string, live?:any) {
    const runs:any = {};
    for (const policy of policies) {
      const trace = !live && previous.get(task)?.valid===null ? {} : traces[policy];
      const calls:any[]=[];
      let searchHash="";
      const response = await api[policy]({
        isEnabled:()=>true, getCatalogDocument:async()=>catalog, now:()=>new Date(0),
        search:async messages=>{searchHash=hash(JSON.stringify(messages));return structuredClone(search);},
        provider:async messages=>{
          const proposed = calls.length ? trace.extra : trace;
          // Use P38's legacy replay only when the reconstructed requests match. A different
          // candidate set has no known decision, even when all old IDs remain.
          const recorded = !live && (policy==="P39" || calls.length)
            && (calls.length ? proposed?.digest : runs.P38?.first?.digest)!==hash(JSON.stringify(messages)) ? undefined : proposed;
          calls.push({input:JSON.parse(messages[1].content),digest:hash(JSON.stringify(messages)),result:recorded?.result});
          return recorded?.result ?? {ok:false,status:502};
        },
      }).research(catalog.id,{scope:plan.scope,question});
      const [primary,additional]=calls;
      ok(calls.length<=2);
      if(live) {
        deepStrictEqual(searchHash,live.searchHash);
        deepStrictEqual(!!primary,!!trace.input);
        deepStrictEqual(!!additional,!!trace.extra);
        for(const [i,c] of calls.entries()) {
          const delivered=i?trace.extra:trace;
          deepStrictEqual([c.input,c.digest],[delivered.input,delivered.digest]);
        }
        deepStrictEqual({...response,generatedAt:trace.response.generatedAt},trace.response);
      }
      const asCall = (c:any) => {
        const candidates:string[]=c.input.candidateIds;
        deepStrictEqual(c.input.sources.map((s:any)=>s.id),candidates);
        let model:string[]|null=null;
        let valid:boolean|null=c.result?false:null;
        if(c.result?.ok) {
          try {
            const m=JSON.parse(c.result.content);
            if(Array.isArray(m.sourceIds)&&m.sourceIds.every((x:any)=>typeof x==="string")) {
              model=m.sourceIds;
              valid=typeof m.insufficientEvidence==="boolean" && m.insufficientEvidence===!m.sourceIds.length
                && Object.keys(m).length===2 && new Set(m.sourceIds).size===m.sourceIds.length;
            }
          } catch { /* Invalid selectors remain observable. */ }
        }
        const outside=(model??[]).filter(id=>!candidates.includes(id));
        return {digest:c.digest,candidates,model,valid,outside};
      };
      const first=primary?asCall(primary):null,extra=additional?asCall(additional):null;
      const final=response.citedSourceIds;
      const candidates=response.sources.filter(s=>calls.some(c=>c.input.candidateIds.includes(s.id))).map(s=>s.id);
      const valid=primary&&!primary.result?null:response.source!=="unselected_sources" && (!primary || !!primary.result?.ok);
      const model=valid&&first ? [...(first.model??[]),...(extra?.model??[])] : null;
      const outside=[...(first?.outside??[]),...(extra?.outside??[])];
      const duplicates:string[]=(first?.model??[]).filter((id:string)=>first!.candidates.includes(id)&&!final.includes(id));
      if(extra) {
        ok(first && first.candidates.length===1 && extra.candidates.length===1);
        ok(!first.candidates.includes(extra.candidates[0]));
        if(!live && !trace.extra) deepStrictEqual(extra.valid,null);
      }
      ok(final.every(id=>candidates.includes(id) && model?.includes(id)));
      runs[policy]={response,searchHash,first,decision:{candidates,model,final,duplicates,requested:!!primary,valid,
        outside,...(extra||live ? {first,extra}: {})}};
    }
    const {P38:a,P39:b}=runs;
    deepStrictEqual(a.searchHash !== b.searchHash, !live && plan.changed_search_tasks.includes(task), task);
    const cards=(r:any)=>r.response.sources.map(({reviewPassage,...s}:any)=>s);
    deepStrictEqual(cards(a),cards(b));
    if (live && a.first?.digest===b.first?.digest) deepStrictEqual(a.first,b.first);
    const rows=a.response.sources.map((s:any,i:number)=>{
      const label=labels(s,i);
      ok(["yes","no","uncertain"].includes(label));
      const row=(r:any)=>({eligible:r.decision.candidates.includes(s.id),selected:r.decision.final.includes(s.id)});
      return {id:s.id,label, input_sha256:key(s), ...(live ? {title:s.title.slice(0,80),url:s.url}:{}),
        P38:row(a),P39:row(b)};
    });
    return {task,capture_sha256:digest,P38:a.decision,P39:b.decision,rows,...(live?{options:b.response.reviewAlternativeIds??[],copies:b.response.reviewCopies??[]}: {})};
  }
  const paths=read(out+"history.json"), known=[];
  const previous = new Map<string, any>();
  const data = (v: number, file: string) => read("experiments/book-review-quality-v"+v+"/"+file+".json");
  for (let v=14;v<=37;v++) {
    const history=data(v, "replay");
    for (const row of [...(v===14 ? history.tasks : history.changed), ...data(v,"results").tasks]) {
      previous.set(row.task, row["P"+(v+1)]);
    }
  }
  function verifyPrevious(run:any) {
    const baseline=previous.get(run.task);
    ok(baseline, run.task);
    for (const k of ["model","final","valid","requested","duplicates"]) deepStrictEqual(run.P38[k],baseline[k],run.task+" "+k);
    deepStrictEqual(run.P38.candidates,baseline.candidates);
  }
  for (const t of read("experiments/book-review-quality-v6/results.json").tasks) {
    const bytes=readFileSync(paths.old[t.task]);
    deepStrictEqual(hash(bytes),t.capture_sha256);
    const c=JSON.parse(bytes.toString()), trace={result:c.trace.selector_result};
    const run=await compare(t.task,t.capture_sha256,c.catalog,c.question,c.trace.search_client_result,
      {P38:trace,P39:trace},(s,i)=>{deepStrictEqual(s.id,t.rows[i].id);return t.rows[i].label;});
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
        {P38:trace,P39:trace},(s,i)=>{deepStrictEqual(key(s),a.rows[i].input_sha256);return a.rows[i].label;});
      verifyPrevious(run);
      known.push(run);
    }
  }
  for (let v=8;v<=37;v++) {
    const group=v===8?paths.last:v===9?paths.latest:paths["p"+(v+1)];
    for (const t of read("experiments/book-review-quality-v"+v+"/results.json").tasks) {
      const bytes=readFileSync(group[t.task]);
      deepStrictEqual(hash(bytes),t.capture_sha256);
      const c=JSON.parse(bytes.toString()), trace=c.selectors["P"+(v+1)];
      const run=await compare(t.task,t.capture_sha256,c.catalog,plan.question,c.searchClient,
        {P38:trace,P39:trace},(s,i)=>{deepStrictEqual(key(s),t.rows[i].input_sha256);return t.rows[i].label;});
      verifyPrevious(run);
      known.push(run);
    }
  }
  const changed=known.filter(t=>JSON.stringify(t.P38)!==JSON.stringify(t.P39));
  save("replay",{task_id:plan.task_id,summary:summary(known),changed});
  console.log("Archived",JSON.stringify(summary(known)),changed.map(t=>t.task));
  if(process.argv[3]==="known") return;

  const frozen=read(dir+"labels-frozen.json");
  const labels=new Map<string,string>(frozen.items.map((x:any)=>[x.input_sha256,x.label]));
  deepStrictEqual(labels.size,frozen.items.length);
  const live=read(out+"live/launcher-receipt.json"), used=new Set<string>(), tasks=[];
  deepStrictEqual(hash(readFileSync(dir+"protocol.json")),live.protocol_sha256);
  const stages=live.runs.map((r:any)=>({
    task:r.task,accepted:!!r.receipt,stage:r.checkpoint?.stage??"startup",status:r.checkpoint?.status??"unavailable",
    counts:r.checkpoint?.counts??null,policy:r.checkpoint?.policy??null,exit_code:r.exit_code??null,code:r.error_code??null
  }));
  save("capture-status",stages);
  const failed = [];
  for (const t of plan.tasks) {
    const record=live.runs.find((x:any)=>x.task===t.task);
    if (!record.receipt) {
      failed.push({task:t.task,stage:record.checkpoint?.stage??"startup",code:record.error_code,counts:record.checkpoint?.counts??null});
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
      for (const x of [r.selectors[policy],r.selectors[policy].extra].filter(Boolean)) {
      if (!x.digest) continue;
      deepStrictEqual(cache.has(x.digest),x.reused);
      if (x.reused) deepStrictEqual(cache.get(x.digest),x.result);
      cache.set(x.digest,x.result);
      }
    }
    deepStrictEqual(cache.size,r.counts.selector);
    const run=await compare(t.task,hash(bytes),r.catalog,plan.question,r.searchClient,r.selectors,
      s=>{used.add(key(s));return labels.get(key(s))!;},r);
    const outcome=(d:any)=>!run.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained";
    const outcomes={P38:outcome(run.P38),P39:outcome(run.P39)};
    tasks.push({...run,outcomes,counts:r.counts,queries:r.searchClient.queries,search_calls:r.searchClient.searchCalls});
  }
  deepStrictEqual(used.size,labels.size);
  deepStrictEqual(tasks.length+failed.length,plan.tasks.length);
  const result={task_id:plan.task_id,unique_inputs:used.size,summary:summary(tasks),failed,tasks};
  console.log(JSON.stringify(result.summary));
  save("results",result);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

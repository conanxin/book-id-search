// Repository-only check. No downloads, raw responses or credentials needed.
import { readFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";

const read = path => readFileSync(new URL(path, import.meta.url));
const load = name => JSON.parse(read("./"+name+".json"));
const plan = load("protocol"), fresh = load("results"), replay = load("replay");
import { verifySummary } from "./page-summary.mjs";
const previous=[...JSON.parse(read("../book-review-quality-v14/replay.json")).tasks,
  ...JSON.parse(read("../book-review-quality-v14/results.json")).tasks];
const updates=new Map(JSON.parse(read("../book-review-quality-v15/replay.json")).changed.map(t=>[t.task,t]));
const all16=previous.map(t=>updates.get(t.task)??{...t,P16:t.P15,rows:t.rows.map(r=>({...r,P16:r.P15}))})
  .concat(JSON.parse(read("../book-review-quality-v15/results.json")).tasks);
const up17=new Map(JSON.parse(read("../book-review-quality-v16/replay.json")).changed.map(t=>[t.task,t]));
const all17=all16.map(t=>up17.get(t.task)??{...t,P17:t.P16,rows:t.rows.map(r=>({...r,P17:r.P16}))})
  .concat(JSON.parse(read("../book-review-quality-v16/results.json")).tasks);
const up18=new Map(JSON.parse(read("../book-review-quality-v17/replay.json")).changed.map(t=>[t.task,t]));
const prior=all17.map(t=>up18.get(t.task)??{...t,P18:t.P17,rows:t.rows.map(r=>({...r,P18:r.P17}))})
  .concat(JSON.parse(read("../book-review-quality-v17/results.json")).tasks);
const changes = new Map(replay.changed.map(t=>[t.task,t]));
eq(changes.size,replay.changed.length);
replay.tasks=prior.map(t=>changes.get(t.task) ?? {...t,P19:t.P18,rows:t.rows.map(r=>({...r,P19:r.P18}))});
eq(replay.tasks.filter(t=>changes.has(t.task)).length,changes.size);
eq(prior.length,90);
eq(prior.flatMap(t=>t.rows).length,1072);
const labels = load("labels-frozen"), pages = load("page-audit");
const index = new Map(labels.items.map(x=>[x.input_sha256,x.label]));
for (const [path, digest] of Object.entries(plan.frozen_source_hashes)) {
  eq(createHash("sha256").update(read("../../"+path)).digest("hex"),digest,path);
}
const count = rows => Object.fromEntries(["yes","no","uncertain"].map(k=>[k,rows.filter(r=>r.label===k).length]));
for (const d of [replay,fresh]) {
  const rows=d.tasks.flatMap(t=>t.rows);
  eq(d.task_id,plan.task_id);
  eq(d.summary.sources,rows.length);
  eq(d.summary.batches,d.tasks.length);
  eq(d.summary.returned,count(rows));
  for (const p of ["P18","P19"]) {
    eq(d.summary[p].proposed_outside,d.tasks.flatMap(t=>(t[p].model??[]).filter(id=>!t[p].candidates.includes(id))).length);
    eq(d.summary[p].eligible,count(rows.filter(x=>x[p].eligible)));
    eq(d.summary[p].selected,count(rows.filter(x=>x[p].selected)));
    for (const t of d.tasks) {
      eq(t[p].candidates,t.rows.filter(x=>x[p].eligible).map(x=>x.id));
      eq([...t[p].final].sort(),t.rows.filter(x=>x[p].selected).map(x=>x.id).sort());
      ok(t[p].final.every(id=>t[p].candidates.includes(id) && t[p].model.includes(id)));
    }
  }
}
eq(fresh.tasks.length+fresh.failed.length,plan.tasks.length);
for (const f of fresh.failed) {
  ok(plan.tasks.some(t=>t.task===f.task));
  if (f.stage==="search") eq([f.counts.search,f.counts.selector],[1,0]);
}
for (const t of fresh.failed) eq(t.capture_sha256,labels.receipts[t.task]);
eq(fresh.tasks.map(t=>t.task),plan.tasks.map(t=>t.task).filter(k=>!fresh.failed.some(f=>f.task===k)));
eq(index.size,fresh.unique_inputs);
eq(index.size,new Set(fresh.tasks.flatMap(t=>t.rows.map(x=>x.input_sha256))).size);
const selected=(t,p)=>count(t.rows.filter(x=>x[p].selected));
for (const t of fresh.tasks) {
  eq(labels.receipts[t.task],t.capture_sha256);
  for (const x of t.rows) eq(index.get(x.input_sha256),x.label);
  console.log(t.task,selected(t,"P18"),selected(t,"P19"));
}
const {screen,safe,P18,P19}=verifySummary();
if (fresh.failed.length) eq(safe,false);
for (const t of fresh.tasks) {
  eq(t.counts.search,1);
  ok(t.counts.selector<=2);
  for (const v of ["P18","P19"]) {
    const d=t[v];
    eq(d.requested,d.candidates.length>0);
    eq(t.outcomes[v],!t.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained");
  }
  for (const row of t.rows.filter(r=>r.P19.selected||r.P18.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
const checks=load("selection-replay");
eq(checks.map(t=>t.task),fresh.tasks.map(t=>t.task));
for (const [i,check] of checks.entries()) {
  const t=fresh.tasks[i];
  eq(check.responses.map(r=>r.version),["P18","P19"].filter(v=>t[v].requested && t[v].valid));
  for (const r of check.responses) {
    const run=t[r.version];
    eq(r.proposed,run.model);
    eq(r.outside,r.proposed.filter(id=>!run.candidates.includes(id)));
    eq(r.replay[r.version],run.final);
    for (const v of ["P18","P19"]) ok(r.replay[v].every(id=>r.proposed.includes(id) && t[v].candidates.includes(id)));
  }
}
const controls=load("challenge");
eq(controls.map(r=>r.id),plan.controls);
for (const c of controls) {
  eq(c.P19.final,c.expected);
  eq(c.P18.final,c.before);
  eq(c.capture_sha256,prior.find(t=>t.task===c.task).capture_sha256);
}
eq(labels.items.length,index.size);
eq(pages.filter(p=>p.reason==="contrast").length,fresh.tasks.filter(t=>t.rows.some(r=>!r.P18.selected&&!r.P19.selected)).length);
for (const page of pages) {
  const row=fresh.tasks.find(t=>t.task===page.task).rows.find(r=>r.id===page.id);
  eq(page.url,row.url);
}
const feeds = load("reader-checks");
eq(feeds.map(x=>[x.task,x.id,x.before,x.after]), [["P18-B5","W10","absent","feed"],["P18-B6","W7","absent","feed"]]);
const old=prior;
for (const [i,t] of replay.tasks.entries()) {
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P18.candidates,old[i].P18.candidates);
  eq(t.P18.final,old[i].P18.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  const row=t.rows.find(x=>x.id===page.id);
  eq([page.label,page.url],[row.label,row.url]);
  eq(page.reason,row.P19.selected?(row.P18.selected?"shared":"new"):(row.P18.selected?"lost":"contrast"));
  if (page.reason==="lost") ok(t.P18.final.includes(page.id)&&!t.P19.final.includes(page.id));
  if (page.reason==="new") ok(t.P19.final.includes(page.id)&&!t.P18.final.includes(page.id));
  if (page.reason==="shared") ok(t.P19.final.includes(page.id)&&t.P18.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,safe,P18,P19,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  reportedInternalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});

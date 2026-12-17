// Repository-only check. No downloads, raw responses or credentials needed.
import { readFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";

const read = path => readFileSync(new URL(path, import.meta.url));
const load = name => JSON.parse(read("./"+name+".json"));
const plan = load("protocol"), fresh = load("results"), replay = load("replay");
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
  for (const p of ["P14","P15"]) {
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
eq(fresh.tasks.map(t=>t.task),plan.tasks.map(t=>t.task));
eq(index.size,fresh.unique_inputs);
eq(index.size,new Set(fresh.tasks.flatMap(t=>t.rows.map(x=>x.input_sha256))).size);
const selected=(t,p)=>count(t.rows.filter(x=>x[p].selected));
for (const t of fresh.tasks) {
  eq(labels.receipts[t.task],t.capture_sha256);
  for (const x of t.rows) eq(index.get(x.input_sha256),x.label);
  console.log(t.task,selected(t,"P14"),selected(t,"P15"));
}
const {P14:a,P15:b}=fresh.summary;
const screen = !b.proposed_outside && b.selected.yes>a.selected.yes && b.selected.no<=a.selected.no
  && b.selected.uncertain<=a.selected.uncertain
  && fresh.tasks.every(t=>t.P14.valid && t.P15.valid && selected(t,"P15").yes>=selected(t,"P14").yes);
for (const t of fresh.tasks) {
  eq(t.P14.candidates,t.P15.candidates);
  for (const row of t.rows.filter(r=>r.P15.selected||r.P14.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
const checks=load("selection-replay");
eq(checks.map(t=>t.task),plan.tasks.map(t=>t.task));
for (const [i,check] of checks.entries()) {
  const t=fresh.tasks[i];
  eq(check.responses.map(r=>r.version),["P14","P15"].filter(v=>t[v].requested));
  for (const r of check.responses) {
    const run=t[r.version];
    eq(r.proposed,run.model);
    eq(r.outside,r.proposed.filter(id=>!run.candidates.includes(id)));
    eq(r.replay.P14,run.final);
    eq(r.replay.P15,run.final);
  }
}
const diag=load("archived-selection");
eq(diag.map(d=>d.task),plan.diagnostic.tasks);
for (const d of diag) {
  const t=replay.tasks.find(t=>t.task===d.task);
  eq(d.search_capture_sha256,t.capture_sha256);
  eq(d.previous,t.P14.model);
  eq(d.previous_final,t.P14.final);
  eq(d.candidates,t.P14.candidates);
  eq(d.outside,d.proposed.filter(id=>!d.candidates.includes(id)));
  for (const s of d.selected) {
    ok(d.candidates.includes(s.id) && d.proposed.includes(s.id));
    eq(s.label,t.rows.find(x=>x.id===s.id).label);
    if (!d.previous_final.includes(s.id)) ok(pages.some(p=>p.task===d.task && p.id===s.id));
  }
}
eq(labels.items.length,index.size);
eq(fresh.tasks.map(t=>t.task),plan.tasks.map(t=>t.task));
const old=[...JSON.parse(read("../book-review-quality-v13/replay.json")).tasks,
  ...JSON.parse(read("../book-review-quality-v13/results.json")).tasks];
eq(replay.tasks.length,old.length);
for (const [i,t] of replay.tasks.entries()) {
  eq(t.P14,t.P15);
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P14.candidates,old[i].P14.candidates);
  eq(t.P14.final,old[i].P14.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  eq(page.label,t.rows.find(x=>x.id===page.id).label);
  if (page.reason==="lost") ok(t.P14.final.includes(page.id)&&!t.P15.final.includes(page.id));
  if (page.reason==="new") ok(t.P15.final.includes(page.id)&&!t.P14.final.includes(page.id));
  if (page.reason==="shared") ok(t.P15.final.includes(page.id)&&t.P14.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  internalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});

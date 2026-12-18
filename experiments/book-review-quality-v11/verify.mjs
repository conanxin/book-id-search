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
  for (const p of ["P11","P12"]) {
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
  console.log(t.task,selected(t,"P11"),selected(t,"P12"));
}
const {P11:a,P12:b}=fresh.summary;
const screen = b.selected.yes>a.selected.yes && b.selected.no<=a.selected.no
  && b.selected.uncertain<=a.selected.uncertain
  && fresh.tasks.every(t=>t.P11.valid && t.P12.valid && selected(t,"P12").yes>=selected(t,"P11").yes);
const probes=load("archived-selection");
eq(probes.map(t=>t.task),plan.diagnostic.tasks);
for (const p of probes) {
  const t=replay.tasks.find(x=>x.task===p.task);
  eq(p.search_capture_sha256,t.capture_sha256);
  eq(p.candidates,t.P12.candidates);
  ok(t.P12.candidates.length && JSON.stringify(t.P11.candidates) !== JSON.stringify(t.P12.candidates));
  for (const row of p.selected) {
    ok(p.candidates.includes(row.id));
    eq(row.label,t.rows.find(x=>x.id===row.id).label);
  }
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  internalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});

// Repository-only check. No downloads, raw responses or credentials needed.
import { readFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";

const read = path => readFileSync(new URL(path, import.meta.url));
const load = name => JSON.parse(read("./"+name+".json"));
const plan = load("protocol"), fresh = load("results"), replay = load("replay");
import { verifySummary } from "./observed-summary.mjs";
// The frozen script produces -0 pairs for a book with no matches. Check that
// the recovery copy has only the empty/singleton pair-count correction.
eq(read("./observed-summary.mjs").toString(),read("./page-summary.mjs").toString()
  .replace("rows.length*(rows.length-1)/2", "rows.length<2 ? 0 : rows.length*(rows.length-1)/2"));
const prior = [...JSON.parse(read("../book-review-quality-v14/replay.json")).tasks,
  ...JSON.parse(read("../book-review-quality-v14/results.json")).tasks];
const changes = new Map(replay.changed.map(t=>[t.task,t]));
eq(changes.size,replay.changed.length);
replay.tasks=prior.map(t=>changes.get(t.task) ?? {...t,P16:t.P15,rows:t.rows.map(r=>({...r,P16:r.P15}))});
eq(replay.tasks.filter(t=>changes.has(t.task)).length,changes.size);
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
  for (const p of ["P15","P16"]) {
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
eq(fresh.failed.map(t=>[t.task,t.stage,t.status,t.counts.search,t.counts.selector]),[["P16-B7","search",400,1,0]]);
for (const t of fresh.failed) eq(t.capture_sha256,labels.receipts[t.task]);
eq(fresh.tasks.map(t=>t.task),plan.tasks.map(t=>t.task).filter(k=>!fresh.failed.some(f=>f.task===k)));
eq(index.size,fresh.unique_inputs);
eq(index.size,new Set(fresh.tasks.flatMap(t=>t.rows.map(x=>x.input_sha256))).size);
const selected=(t,p)=>count(t.rows.filter(x=>x[p].selected));
for (const t of fresh.tasks) {
  eq(labels.receipts[t.task],t.capture_sha256);
  for (const x of t.rows) eq(index.get(x.input_sha256),x.label);
  console.log(t.task,selected(t,"P15"),selected(t,"P16"));
}
const {screen,safe,P15,P16}=verifySummary();
eq(screen,false);
eq(safe,false);
for (const t of fresh.tasks) {
  eq(t.P16.candidates,t.P15.candidates);
  eq(t.P16.final,t.P15.final);
  eq(t.P16.model,t.P15.model);
  eq(t.counts.search,1);
  eq(t.counts.selector,Number(t.P16.requested));
  eq(t.P16.valid && t.P15.valid,true);
  eq(pages.filter(p=>p.task===t.task && p.reason==="contrast").length,1);
  for (const row of t.rows.filter(r=>r.P16.selected||r.P15.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
const checks=load("selection-replay");
eq(checks.map(t=>t.task),fresh.tasks.map(t=>t.task));
for (const [i,check] of checks.entries()) {
  const t=fresh.tasks[i];
  eq(check.responses.map(r=>r.version),["P15","P16"].filter(v=>t[v].requested));
  for (const r of check.responses) {
    const run=t[r.version];
    eq(r.proposed,run.model);
    eq(r.outside,r.proposed.filter(id=>!run.candidates.includes(id)));
    eq(r.replay[r.version],run.final);
    for (const v of ["P15","P16"]) ok(r.replay[v].every(id=>r.proposed.includes(id) && t[v].candidates.includes(id)));
  }
}
const controls=load("challenge");
eq(controls.map(r=>r.id),plan.controls);
for (const c of controls) {
  eq(c.P16.final,c.expected);
  eq(c.P15.final,c.reply);
  eq(c.capture_sha256,prior.find(t=>t.task===c.task).capture_sha256);
}
eq(labels.items.length,index.size);
const old=prior;
for (const [i,t] of replay.tasks.entries()) {
  ok(t.P16.candidates.every(id=>t.P15.candidates.includes(id)));
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P15.candidates,old[i].P15.candidates);
  eq(t.P15.final,old[i].P15.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  const row=t.rows.find(x=>x.id===page.id);
  eq([page.label,page.url],[row.label,row.url]);
  eq(page.reason,row.P16.selected?"shared":"contrast");
  if (page.reason==="lost") ok(t.P15.final.includes(page.id)&&!t.P16.final.includes(page.id));
  if (page.reason==="new") ok(t.P16.final.includes(page.id)&&!t.P15.final.includes(page.id));
  if (page.reason==="shared") ok(t.P16.final.includes(page.id)&&t.P15.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,safe,P15,P16,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  reportedInternalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});

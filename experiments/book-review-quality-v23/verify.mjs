// Repository-only check. No downloads, raw responses or credentials needed.
import { readFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";

const read = path => readFileSync(new URL(path, import.meta.url));
const load = name => JSON.parse(read("./"+name+".json"));
const plan = load("protocol"), fresh = load("results"), replay = load("replay");
import { verifySummary } from "./page-summary.mjs";
const data = (v, file) => JSON.parse(read("../book-review-quality-v"+v+"/"+file+".json"));
let prior = [...data(14,"replay").tasks, ...data(14,"results").tasks];
for (let v=15; v<=22; ++v) {
  const updates = new Map(data(v,"replay").changed.map(t=>[t.task,t]));
  const prev="P"+v, next="P"+(v+1);
  prior = prior.map(t=>updates.get(t.task) ?? {
    ...t, [next]:t[prev], rows:t.rows.map(r=>({...r,[next]:r[prev]}))
  }).concat(data(v,"results").tasks);
}
const changes = new Map(replay.changed.map(t=>[t.task,t]));
eq(changes.size,replay.changed.length);
replay.tasks=prior.map(t=>changes.get(t.task) ?? {...t,P24:t.P23,rows:t.rows.map(r=>({...r,P24:r.P23}))});
eq(replay.tasks.filter(t=>changes.has(t.task)).length,changes.size);
eq(prior.length,129);
eq(prior.flatMap(t=>t.rows).length,1537);
const labels = load("labels-frozen"), pages = load("page-audit");
let disagreements = 0;
for (const item of labels.items) {
  const [first, second] = item.votes;
  eq(item.votes.length, 2);
  for (const vote of item.votes) ok(["yes","no","uncertain"].includes(vote));
  eq(item.label,first === second ? first : "uncertain");
  if (first !== second) disagreements++;
}
eq(labels.disagreements,disagreements);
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
  for (const p of ["P23","P24"]) {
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
  console.log(t.task,selected(t,"P23"),selected(t,"P24"));
}
const {screen,safe,P23,P24}=verifySummary();
if (fresh.failed.length) eq(safe,false);
for (const t of fresh.tasks) {
  eq(t.counts.search,1);
  ok(t.counts.selector<=2);
  for (const v of ["P23","P24"]) {
    const d=t[v];
    eq(d.requested,d.candidates.length>0);
    eq(t.outcomes[v],!t.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained");
  }
  for (const row of t.rows.filter(r=>r.P24.selected||r.P23.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
const checks=load("selection-replay");
eq(checks.map(t=>t.task),fresh.tasks.map(t=>t.task));
for (const [i,check] of checks.entries()) {
  const t=fresh.tasks[i];
  eq(check.responses.map(r=>r.version),["P23","P24"].filter(v=>t[v].requested && t[v].valid));
  for (const r of check.responses) {
    const run=t[r.version];
    eq(r.proposed,run.model);
    eq(r.outside,r.proposed.filter(id=>!run.candidates.includes(id)));
    eq(r.replay[r.version],run.final);
    for (const v of ["P23","P24"]) ok(r.replay[v].every(id=>r.proposed.includes(id) && t[v].candidates.includes(id)));
  }
}
const controls=load("challenge");
eq(controls.map(r=>r.id),plan.controls);
for (const c of controls) {
  const base=prior.find(t=>t.task===c.task);
  eq(c.P23.candidates,base.P23.candidates);
  eq(c.P24.candidates,replay.tasks.find(t=>t.task===c.task).P24.candidates);
  eq(c.P23.final,[]);
  eq(c.P24.final,!c.P23.candidates.length && c.expected ? [c.source] : []);
  eq(c.alone,c.expected ? ["W1"] : []);
  eq(c.capture_sha256,base.capture_sha256);
}
eq(labels.items.length,index.size);
eq(pages.filter(p=>p.reason==="contrast").length,fresh.tasks.filter(t=>t.rows.some(r=>!r.P23.selected&&!r.P24.selected)).length);
for (const page of pages) {
  const row=fresh.tasks.find(t=>t.task===page.task).rows.find(r=>r.id===page.id);
  eq(page.url,row.url);
}
const expected=JSON.parse(read("../book-review-quality-v22/next-cases.json"));
eq(controls.map(c=>[c.task,c.source,c.expected]),
   expected.map(c=>[c.task,c.id,c.expected]));
const old=prior;
for (const [i,t] of replay.tasks.entries()) {
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P23.candidates,old[i].P23.candidates);
  eq(t.P23.final,old[i].P23.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  const row=t.rows.find(x=>x.id===page.id);
  eq([page.label,page.url],[row.label,row.url]);
  eq(page.reason,row.P24.selected?(row.P23.selected?"shared":"new"):(row.P23.selected?"lost":"contrast"));
  if (page.reason==="lost") ok(t.P23.final.includes(page.id)&&!t.P24.final.includes(page.id));
  if (page.reason==="new") ok(t.P24.final.includes(page.id)&&!t.P23.final.includes(page.id));
  if (page.reason==="shared") ok(t.P24.final.includes(page.id)&&t.P23.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,safe,P23,P24,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  reportedInternalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});
const dev = load("development");
eq(dev.task_id,plan.task_id);
eq(dev.rows.map(t=>t.task), plan.development_tasks);
eq(dev.pages,dev.rows.flatMap(t=>t.audit).length);
ok(dev.pages<=16 && dev.pages+pages.length<=plan.budgets.page_read_attempts_max);
ok(dev.calls<=4 && dev.calls+fresh.tasks.reduce((n,t)=>n+t.counts.selector,0)<=plan.budgets.selection_requests_max);
for (const r of dev.rows) {
  const base=data(22,"results").tasks.find(t=>t.task===r.task);
  eq(r.original,base.capture_sha256);
  eq(r.previous,base.P23.final);
  eq(r.candidates,replay.tasks.find(t=>t.task===r.task).P24.candidates);
  eq(r.selected,r.audit.map(x=>x.id));
  ok(r.selected.every(id=>r.candidates.includes(id)&&r.model.includes(id)));
  for (const a of r.audit) {
    eq(a.url,base.rows.find(x=>x.id===a.id).url);
    eq(a.selected,r.selected.includes(a.id));
  }
}

const stages=load("capture-status");
eq(stages.map(t=>t.task),plan.tasks.map(t=>t.task));
for (const t of stages) {
  const paired=fresh.tasks.find(r=>r.task===t.task);
  eq(t.accepted,!!paired);
  if (paired) {
    eq([t.status,t.stage,t.exit_code,t.policy],["complete","finish",0,null]);
    eq(t.counts,paired.counts);
  } else {
    const f=fresh.failed.find(r=>r.task===t.task);
    eq([f.code,f.stage],[t.code,t.stage]);
    ok(t.code);
  }
}

for (const t of [...replay.tasks,...fresh.tasks]) {
  if (t.P23.candidates.length) eq(t.P23,t.P24);
  else if (t.P24.candidates.length) {
    ok(t.P24.candidates.length<=4);
    if (!t.counts) {eq(t.P24.valid,null);eq(t.P24.final,[]);}
  }
}
for (const t of fresh.tasks) eq(t.counts.selector,Number(t.P24.requested));
const stress=load("stress");
eq(stress.swaps,[]);
eq(stress.totals,{yes:275,no:91,uncertain:86});
for(const r of stress.rows) {
  const t=replay.tasks.find(x=>x.task===r.task);
  eq(r.strict,t.P23.candidates);
  eq(t.P24.candidates,r.strict.length?r.strict:r.eligible.map(x=>x.id));
  for(const {id,label} of r.eligible) {
    eq(t.rows.find(x=>x.id===id).label,label);
    eq(label,"yes");
  }
}
eq(stress.rows.length,47);
for(const {task,id,label} of stress.isolated) {
  const r=replay.tasks.find(x=>x.task===task).rows.find(x=>x.id===id);
  eq([r.label,r.P23.eligible,label],["yes",false,"yes"]);
}
console.log("Single-card counterfactuals",stress.isolated.length,"author swaps",stress.checks);

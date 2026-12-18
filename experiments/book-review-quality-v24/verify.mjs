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
for (let v=15; v<=23; ++v) {
  const updates = new Map(data(v,"replay").changed.map(t=>[t.task,t]));
  const prev="P"+v, next="P"+(v+1);
  prior = prior.map(t=>updates.get(t.task) ?? {
    ...t, [next]:t[prev], rows:t.rows.map(r=>({...r,[next]:r[prev]}))
  }).concat(data(v,"results").tasks);
}
const changes = new Map(replay.changed.map(t=>[t.task,t]));
eq(changes.size,replay.changed.length);
replay.tasks=prior.map(t=>changes.get(t.task) ?? {...t,P25:t.P24,rows:t.rows.map(r=>({...r,P25:r.P24}))});
eq(replay.tasks.filter(t=>changes.has(t.task)).length,changes.size);
eq(prior.length,137);
eq(prior.flatMap(t=>t.rows).length,1633);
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
  for (const p of ["P24","P25"]) {
    eq(d.summary[p].proposed_outside,d.tasks.flatMap(t=>t[p].outside??(t[p].model??[]).filter(id=>!t[p].candidates.includes(id))).length);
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
  console.log(t.task,selected(t,"P24"),selected(t,"P25"));
}
const {screen,safe,P24,P25}=verifySummary();
if (fresh.failed.length) eq(safe,false);
for (const t of fresh.tasks) {
  eq(t.counts.search,1);
  ok(t.counts.selector<=2);
  for (const v of ["P24","P25"]) {
    const d=t[v];
    eq(d.requested,d.candidates.length>0);
    eq(t.outcomes[v],!t.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained");
  }
  for (const row of t.rows.filter(r=>r.P25.selected||r.P24.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
eq(labels.items.length,index.size);
eq(pages.filter(p=>p.reason==="contrast").length,fresh.tasks.filter(t=>t.rows.some(r=>!r.P24.selected&&!r.P25.selected)).length);
for (const page of pages) {
  const row=fresh.tasks.find(t=>t.task===page.task).rows.find(r=>r.id===page.id);
  eq(page.url,row.url);
}
const expected=JSON.parse(read("../book-review-quality-v23/next-cases.json"));
const old=prior;
for (const [i,t] of replay.tasks.entries()) {
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P24.candidates,old[i].P24.candidates);
  eq(t.P24.final,old[i].P24.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  const row=t.rows.find(x=>x.id===page.id);
  eq([page.label,page.url],[row.label,row.url]);
  eq(page.reason,row.P25.selected?(row.P24.selected?"shared":"new"):(row.P24.selected?"lost":"contrast"));
  if (page.reason==="lost") ok(t.P24.final.includes(page.id)&&!t.P25.final.includes(page.id));
  if (page.reason==="new") ok(t.P25.final.includes(page.id)&&!t.P24.final.includes(page.id));
  if (page.reason==="shared") ok(t.P25.final.includes(page.id)&&t.P24.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,safe,P24,P25,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  reportedInternalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});
const dev = load("development");
eq(dev.task_id,plan.task_id);
eq(dev.rows.map(t=>t.task), plan.development_tasks);
eq(dev.pages,dev.rows.flatMap(t=>t.audit).length);
ok(dev.pages<=10 && dev.pages+pages.length<=plan.budgets.page_read_attempts_max);
ok(dev.calls<=10 && dev.calls+fresh.tasks.reduce((n,t)=>n+t.counts.selector,0)<=plan.budgets.selection_requests_max);
for (const r of dev.rows) {
  const base=data(Number(r.task.slice(1,3))-1,"results").tasks.find(t=>t.task===r.task);
  eq(r.original,base.capture_sha256);
  eq(r.previous,r.selected.slice(0,r.previous.length));
  eq(r.model.flatMap(x=>x.ids),r.candidates);
  eq(r.selected,r.audit.map(x=>x.id));
  ok(r.model.length>=1&&r.model.length<=2);
  if(r.model.length===2) eq(r.previous,r.model[0].ids);
  ok(r.selected.every((id,i)=>r.model[i].ids.includes(id)&&r.model[i].proposed.includes(id)));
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

eq(dev.calls,dev.rows.reduce((n,r)=>n+r.model.length,0));
for (const t of [...replay.tasks,...fresh.tasks]) {
  const a=t.P24,b=t.P25;
  eq(b.final.slice(0,a.final.length),a.final);
  if(!b.extra) eq(b,a);
  else {
    eq(a.final,a.candidates);
    eq(a.final.length,1);
    eq(b.candidates.length,2);
    eq(b.extra.candidates,b.candidates.filter(id=>!a.candidates.includes(id)));
    if(!fresh.tasks.includes(t)) {eq(b.extra.valid,null);eq(b.final,a.final);}
    else {
      const x=b.extra;
      eq(x.outside,(x.model??[]).filter(id=>!x.candidates.includes(id)));
      eq(b.final,x.valid&&x.model.length&&!x.outside.length?[...a.final,...x.candidates]:a.final);
    }
  }
  if(fresh.tasks.includes(t)) {
    eq(a.first,b.first);
    eq(a.first?.candidates??[],a.candidates);
    eq(a.outside,(a.model??[]).filter(id=>!a.candidates.includes(id)));
    eq(b.outside,[...a.outside,...(b.extra?.outside??[])]);
    eq(t.counts.selector,Number(!!a.requested)+Number(!!b.extra));
  }
}
const probe=load("probe");
eq(probe.batches.length,55);
eq(probe.controls.map(({added,...row})=>row).sort((a,b)=>a.contrast.localeCompare(b.contrast)),expected.sort((a,b)=>a.contrast.localeCompare(b.contrast)));
eq(probe.newErrors,[]);
eq(probe.existing,[]);
eq(probe.swaps,4515);
eq(probe.batches.filter(t=>t.extra).map(t=>t.task),plan.development_tasks);
for(const r of probe.batches.filter(t=>t.extra)) {
  const t=prior.find(t=>t.task===r.task);
  eq(t.P24.candidates,r.strict);
  eq(r.strict.length,1);
  eq([r.label,t.rows.find(x=>x.id===r.extra).label],["yes","yes"]);
}
console.log("Paired check completed",probe.swaps,"swapped positions",dev.calls,"development decisions");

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
for (let v=15; v<=36; ++v) {
  const updates = new Map(data(v,"replay").changed.map(t=>[t.task,t]));
  const prev="P"+v, next="P"+(v+1);
  prior = prior.map(t=>updates.get(t.task) ?? {
    ...t, [next]:t[prev], rows:t.rows.map(r=>({...r,[next]:r[prev]}))
  }).concat(data(v,"results").tasks);
}
const changes = new Map(replay.changed.map(t=>[t.task,t]));
eq(changes.size,replay.changed.length);
replay.tasks=prior.map(t=>changes.get(t.task) ?? {...t,P38:t.P37,rows:t.rows.map(r=>({...r,P38:r.P37}))});
eq(replay.tasks.filter(t=>changes.has(t.task)).length,changes.size);
eq(prior.length,239);
eq(prior.flatMap(t=>t.rows).length,2848);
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
eq(labels.second.map(x=>x.task),fresh.tasks.map(x=>x.task));
for(const r of labels.second){
  const t=fresh.tasks.find(x=>x.task===r.task);
  eq([...r.keys].sort(),[...new Set(t.rows.map(x=>x.input_sha256))].sort());
  if(r.status!=="complete") ok(labels.items.filter(x=>r.keys.includes(x.input_sha256)).every(x=>x.votes[1]==="uncertain"));
}
const rediscovery=load("rediscovery").rows;
eq(rediscovery.map(r=>r.task),["P37-B1","P37-B2","P37-B4"]);
for(const r of rediscovery){
  eq(r.searches,1);
  ok(r.request!==r.prior_request && r.selectors<=2);
  eq(r.prior,data(36,"search-status").runs.find(x=>x.task===r.task).digest);
  if(r.source) {
    eq(r.pages.map(p=>p.id),r.selected);
    ok(r.selected.every(id=>r.model_inputs.flat().includes(id)));
    ok(r.different_selections.every(id=>!r.model_inputs.flat().includes(id)));
  }
}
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
  for (const p of ["P37","P38"]) {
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
  console.log(t.task,selected(t,"P37"),selected(t,"P38"));
}
const {screen,safe,P37,P38}=verifySummary();
if (fresh.failed.length) eq(safe,false);
for (const t of fresh.tasks) {
  eq(t.counts.search,1);
  ok(t.counts.selector<=4);
  for (const v of ["P37","P38"]) {
    const d=t[v];
    eq(d.requested,d.candidates.length>0);
    eq(t.outcomes[v],!t.rows.length?"no_sources":!d.requested?"no_candidates":!d.valid?"selection_failed":
      d.final.length?"selected":d.model.length?"filtered_all":"abstained");
  }
  for (const row of t.rows.filter(r=>r.P38.selected||r.P37.selected)) {
    ok(pages.some(p=>p.url===row.url),t.task+" "+row.id+" missing page audit");
  }
}
eq(labels.items.length,index.size);
eq(pages.filter(p=>p.reason==="contrast").length,fresh.tasks.filter(t=>t.rows.some(r=>!r.P37.selected&&!r.P38.selected)).length);
for (const page of pages) {
  const row=fresh.tasks.find(t=>t.task===page.task).rows.find(r=>r.id===page.id);
  eq(page.url,row.url);
}
const expected=JSON.parse(read("../book-review-quality-v36/next-cases.json"));
const old=prior;
for (const [i,t] of replay.tasks.entries()) {
  eq(t.task,old[i].task);
  eq(t.capture_sha256,old[i].capture_sha256);
  eq(t.P37.candidates,old[i].P37.candidates);
  eq(t.P37.final,old[i].P37.final);
  eq(t.rows.map(x=>[x.id,x.input_sha256,x.label]),old[i].rows.map(x=>[x.id,x.input_sha256,x.label]));
}
for (const page of pages) {
  const t=[...fresh.tasks,...replay.tasks].find(t=>t.task===page.task);
  const row=t.rows.find(x=>x.id===page.id);
  eq([page.label,page.url],[row.label,row.url]);
  eq(page.reason,row.P38.selected?(row.P37.selected?"shared":"new"):(row.P37.selected?"lost":"contrast"));
  if (page.reason==="lost") ok(t.P37.final.includes(page.id)&&!t.P38.final.includes(page.id));
  if (page.reason==="new") ok(t.P38.final.includes(page.id)&&!t.P37.final.includes(page.id));
  if (page.reason==="shared") ok(t.P38.final.includes(page.id)&&t.P37.final.includes(page.id));
}
ok(pages.length<=plan.budgets.page_read_attempts_max);
eq(pages.length,new Set(pages.map(x=>x.url)).size);
console.log({screen,safe,P37,P38,attempted:pages.length,extracted:pages.filter(x=>x.chars).length,
  reportedInternalSearches:fresh.tasks.reduce((v,t)=>v+t.search_calls,0),
  freshSelections:fresh.tasks.reduce((v,t)=>v+t.counts.selector,0)});
const dev = load("development");
eq(dev.task_id,plan.task_id);
eq(dev.rows.map(t=>t.task), plan.development_tasks);
eq(dev.pages,dev.rows.flatMap(t=>t.audit).filter(p=>!p.reused).length);
ok(dev.pages<=32 && dev.pages+pages.length<=plan.budgets.page_read_attempts_max);
ok(dev.calls<=16 && dev.calls+fresh.tasks.reduce((n,t)=>n+t.counts.selector,0)<=plan.budgets.selection_requests_max);
for (const r of dev.rows) {
  const base=data(Number(r.task.slice(1,3))-1,"results").tasks.find(t=>t.task===r.task);
  eq(r.original,base.capture_sha256);
  eq(r.alternatives, [...new Set(r.alternatives)]);
  ok(r.alternatives.every(id=>base.rows.some(x=>x.id===id) && !r.selected.includes(id)));
  eq(r.previous,base.P37.final);
  eq(r.model.flatMap(x=>x.ids),r.candidates);
  eq([...new Set([...r.previous,...r.selected])],r.audit.map(x=>x.id));
  ok(r.model.length<=2);
  if(r.model.length===2) eq(r.model[0].ids,[r.selected[0]]);
  ok(r.selected.every(id=>r.model.some(m=>m.ids.includes(id)&&m.proposed?.includes(id))));
  for (const a of r.audit) {
    eq(a.url,base.rows.find(x=>x.id===a.id).url);
    eq(a.label,base.rows.find(x=>x.id===a.id).label);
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

eq(dev.calls,dev.rows.reduce((n,r)=>n+r.model.filter(x=>!x.reused).length,0));
for (const t of fresh.tasks) {
  const calls=new Map();
  for(const d of [t.P37,t.P38]){
    const local=[d.first,d.extra].filter(Boolean);
    eq(d.candidates,t.rows.filter(x=>local.some(c=>c.candidates.includes(x.id))).map(x=>x.id));
    eq(d.outside,local.flatMap(c=>c.outside));
    if(d.extra){
      eq(d.first.candidates,[d.final[0]]);
      eq(d.extra.candidates.length,1);
      ok(!d.first.candidates.includes(d.extra.candidates[0]));
    }
    for(const c of local){
      eq(c.outside,(c.model??[]).filter(id=>!c.candidates.includes(id)));
      if(calls.has(c.digest)) eq(calls.get(c.digest),c);
      calls.set(c.digest,c);
    }
    ok(d.final.every(id=>local.some(c=>c.valid&&c.candidates.includes(id)&&c.model.includes(id))));
  }
  eq(t.counts.selector,calls.size);
}
const probe=load("probe");
eq(probe.batches.length,157);
eq(probe.controls.map(({before,after,...row})=>row),expected);
eq(probe.newErrors,[]);
eq(probe.existing,[]);
eq(probe.corrected,[]);
eq(probe.swaps,12855);
for(const c of probe.controls){
  const b=probe.batches.find(t=>t.task===c.task);
  eq([c.before,c.after],[b.before.includes(c.id),b.after.includes(c.id)]);
  if(c.label==="no") eq(c.after,false);
}
for (const group of [fresh,replay]) {
  const rows=group.tasks.flatMap(t=>t.rows);
  eq(group.summary.newly_eligible,count(rows.filter(r=>!r.P37.eligible&&r.P38.eligible)));
  eq(group.summary.lost_eligible,count(rows.filter(r=>r.P37.eligible&&!r.P38.eligible)));
}
console.log("Paired check completed",probe.swaps,"swapped positions",dev.calls,"development decisions");

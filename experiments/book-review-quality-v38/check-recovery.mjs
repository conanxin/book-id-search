import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=s=>JSON.parse(readFileSync(new URL(s+".json",import.meta.url)));
const {rejection,recovery,task_id}=read("recovery"),prior="../book-review-quality-v37/";
const plan=read("protocol"),diagnosis=read("reproduced");
eq(task_id,plan.task_id);
eq([diagnosis.prior,diagnosis.status,diagnosis.calls],[400,400,1]);
eq(rejection.manual,diagnosis.ids);
eq(rejection.selected,[]);
eq(rejection.offline_calls,1);
const base=read(prior+"rediscovery").rows.find(x=>x.task===recovery.task);
eq(recovery.archive,base.digest);
eq(recovery.prior,base.selected);
const eligible=read(prior+"manual-leads").rows.filter(r=>r.task===recovery.task && r.state==="match");
eq(recovery.matched,eligible.map(({id,card,digest,chars})=>({id,card,digest,chars})));
eq(recovery.requests[0].ids,eligible.map(x=>x.id));
ok(recovery.requests.length<=plan.budgets.recovery_selection_max);
ok(recovery.selected.every(x=>eligible.some(e=>e.id===x)));
const surname=read("surname-history"),totals=surname.totals;
eq(totals.books,surname.rows.length);
eq(totals.positions,surname.rows.reduce((a,r)=>a+r.positions,0));
for(const key of ["P38","P39","shared","real","keepOthers"])eq(totals[key],surname.rows.flatMap(r=>r[key]).length);
eq(totals.new,surname.rows.flatMap(r=>r.P39.filter(id=>!r.P38.includes(id))).length);
console.log("Surname substitutions",totals.P38,totals.P39,"recovered",recovery.selected,"manual",rejection.manual);
// Account for every consensus-positive URL, without applying the
// development follow-up to either arm's primary score.
const results=read("results"), supplement=read("positive-pages"), cases=read("next-cases");
const all=new Map();
for(const row of read("page-audit"))all.set(row.url,row.correspondence??row.error);
for(const row of read("alternatives").rows)for(const p of row.pages)if(!p.reused){
  ok(!all.has(p.url));all.set(p.url,p.state);
}
for(const p of read("manual-leads").rows){
  ok(!all.has(p.url));
  const t=results.tasks.find(t=>t.task===p.task),x=t.rows.find(r=>r.id===p.id);
  eq([x.url,x.input_sha256,x.label,x.P39.selected],[p.url,p.card,"yes",false]);
  all.set(p.url,p.state);
}
eq(supplement.tasks.map(t=>t.task),results.tasks.map(t=>t.task));
for(const t of results.tasks){
  const positive=t.rows.filter(r=>r.label==="yes");
  const s=supplement.tasks.find(x=>x.task===t.task);
  const stage=r=>r.P39.selected?"selected":r.P39.eligible?"unselected":"excluded";
  eq(s.rows,positive.map(r=>({id:r.id,stage:stage(r),state:all.get(r.url)})));
  ok(positive.every(r=>all.has(r.url)));
  const matches=s.rows.filter(r=>r.state==="match");
  eq(matches.length,s.matched);
  eq(s.groups.flat().sort(),matches.map(r=>r.id).sort());
  for(const r of positive.filter(r=>!r.P39.eligible))ok(cases.some(c=>c.task===t.task&&c.id===r.id));
}
eq(new Set(cases.map(r=>r.task+"-"+r.id)).size,cases.length);
for(const c of cases)eq(c.label,results.tasks.find(t=>t.task===c.task).rows.find(r=>r.id===c.id).label);
const positives=supplement.tasks.flatMap(t=>t.rows);
for(const stage of ["selected","unselected","excluded"]){
  const subset=positives.filter(r=>r.stage===stage);
  console.log(stage,subset.length,"matched",subset.filter(x=>x.state==="match").length);
}

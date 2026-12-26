/** Post-hoc accounting only. The original full-cohort check is inapplicable
 * after one failed capture. Preserve the failure and the negative screen. */
import { readFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
const read = name => JSON.parse(readFileSync(new URL(name+".json", import.meta.url)));
const results = read("results"), summary = read("page-summary");
eq(results.failed, [{task:"P22-B6",stage:"capture",code:"NATIVE_CAPTURE_RECEIPT_MISSING"}]);
eq([summary.safe,summary.screen],[false,false]);
eq(results.tasks.length,7);
const rows = new Map();
for (const t of results.tasks) {
  eq(t.P21.candidates,t.P22.candidates);
  eq(t.P21.final,t.P22.final);
  for (const r of t.rows) rows.set(t.task+"/"+r.id,r);
}
eq(rows.size,84);
eq(summary.P21,summary.P22);
eq(summary.P22,{matched:6,distinct:5,books:3,duplicates:0});
const cases = read("next-cases");
eq(new Set(cases.map(c=>c.task+"/"+c.id)).size,8);
for (const c of cases) {
  const r = rows.get(c.task+"/"+c.id);
  eq(r.label,c.expected?"yes":"no");
  eq(r.P22.eligible,false);
}
const probe = read("name-probe");
eq(probe.attribution,{task:"P22-B1",id:"W4",actual:true,swapped:true,swapped_masked:false,actual_masked:true});
for (const s of probe.shifts) {
  const r = rows.get(s.task+"/"+s.id);
  eq([s.label,s.eligible[0]],[r.label,r.P22.eligible]);
  ok(s.eligible[0] || !s.eligible[1]);
}
const reasons = {};
for (const t of read("diagnostics").tasks) {
  const missed = [];
  for (const [flags,ids] of Object.entries(t.missed)) {
    for (const f of flags.split("+")) reasons[f]=(reasons[f]??0)+ids.length;
    missed.push(...ids);
  }
  const target=results.tasks.find(x=>x.task===t.task);
  eq(missed.sort(),target.rows.filter(r=>r.label==="yes" && !r.P22.eligible).map(r=>r.id).sort());
}
console.log("7 completed, 1 failed, 8 next cases verified. Overlapping exclusions",reasons);

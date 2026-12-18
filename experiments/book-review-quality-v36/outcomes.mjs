// Post-trial comparison. Each row compares a fresh batch with its own
// contemporary baseline. Never pool scores across page/audit revisions.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=(phase,file)=>JSON.parse(readFileSync(new URL("../book-review-quality-v"+(phase-1)+"/"+file+".json",import.meta.url)));
const seen=new Set(), rows=[];
for(let n=18;n<=37;n++){
  const plan=read(n,"protocol"),r=read(n,"results"),p=read(n,"page-summary");
  const before="P"+(n-1),after="P"+n;
  eq(plan.tasks.length,8);
  eq([...r.tasks,...r.failed].map(t=>t.task).sort(),plan.tasks.map(t=>t.task).sort());
  for(const {query} of plan.tasks){
    ok(query && !seen.has(query),query);
    seen.add(query);
  }
  const changed=field=>r.tasks.filter(t=>String(t[before][field])!==String(t[after][field])).map(t=>t.task);
  const verified=key=>p[key].distinct;
  const coverage=key=>p.tasks.filter(t=>t[key].independent.length).length;
  rows.push({phase:n,complete:r.tasks.length,failed:r.failed.map(t=>t.task),
    candidatesChanged:changed("candidates"),selectionsChanged:changed("final"),
    distinct:[verified(before),verified(after)],books:[coverage(before),coverage(after)],screen:p.screen});
}
console.table(rows.map(r=>({...r,failed:r.failed.join(),candidatesChanged:r.candidatesChanged.length,selectionsChanged:r.selectionsChanged.length,distinct:r.distinct.join(" → "),books:r.books.join(" → ")})));
console.log("Total planned:",seen.size,"paired:",rows.reduce((s,r)=>s+r.complete,0));

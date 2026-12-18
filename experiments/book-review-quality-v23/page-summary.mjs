// Primary measure: distinct provisional positives with matching visible text.
// A returned loading screen is never counted. Compare within a book only.
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq, ok } from "node:assert";
import { createHash } from "node:crypto";
const url = name => new URL(name,import.meta.url);
const load = name => JSON.parse(readFileSync(url(name+".json")));
const sha = text => createHash("sha256").update(text).digest("hex");
const plan=load("protocol"), fresh=load("results"), pages=load("page-audit");
const source=new Map(pages.map(p=>[p.url,p]));

function comparePages() {
  const pairs=[];
  for (const t of fresh.tasks) {
    const compared=[];
    for (const r of t.rows.filter(r=>r.P23.selected || r.P24.selected)) {
      const p=source.get(r.url);
      if (p.correspondence!=="match") continue;
      const bytes=readFileSync(url("../../progress/review-evidence-p24/pages/"+p.task+"-"+p.id+".json"));
      eq(sha(bytes),p.receipt_sha256);
      const text=JSON.parse(bytes).page.text;
      eq(sha(text),p.text_sha256);
      const letters=[...text.replace(/[^\p{L}\p{N}]/gu,"")], grams=new Set();
      for(let i=0;i+24<=letters.length;i++) grams.add(letters.slice(i,i+24).join(""));
      for (const prev of compared) {
        const left=prev.grams.size,right=grams.size;
        const common=[...grams].filter(g=>prev.grams.has(g)).length;
        pairs.push({task:t.task,a:prev.id,b:r.id,left,right,common});
      }
      compared.push({id:r.id,grams});
    }
  }
  return pairs;
}
function summarize(pairs) {
  const tasks=[];
  for (const t of fresh.tasks) {
    const rows=t.rows.filter(r=>(r.P23.selected || r.P24.selected) && source.get(r.url).correspondence==="match");
    const comparisons=pairs.filter(p=>p.task===t.task);
    eq(comparisons.length,rows.length<2 ? 0 : rows.length*(rows.length-1)/2);
    let at=0;
    for(const [i,r] of rows.entries()) for(const prev of rows.slice(0,i)) {
      const p=comparisons[at++];
      eq([p.a,p.b],[prev.id,r.id]);
      ok([p.left,p.right,p.common].every(n=>Number.isSafeInteger(n)&&n>=0));
      ok(p.common<=Math.min(p.left,p.right));
    }
    const same=comparisons.filter(p=>p.common>=300 && p.common>=0.8*Math.min(p.left,p.right));
    const group = version => {
      const matched=rows.filter(r=>r[version].selected).map(r=>r.id);
      const eligible=new Set(rows.filter(r=>r[version].selected && r.label==="yes").map(r=>r.id));
      const independent=[];
      // Keep one per connected group, ordered by selection. Edges outside
      // this version cannot make two selected articles collapse together.
      for(const id of t[version].final) {
        if (!eligible.delete(id)) continue;
        const cluster=new Set([id]);
        for (const x of cluster) for (const p of same) {
          const other=x===p.a?p.b:x===p.b?p.a:null;
          if(other && eligible.delete(other)) cluster.add(other);
        }
        independent.push([...cluster]);
      }
      return {matched,independent};
    };
    tasks.push({task:t.task,P23:group("P23"),P24:group("P24")});
  }
  const totals = v => ({
    matched:tasks.flatMap(t=>t[v].matched).length,
    distinct:tasks.flatMap(t=>t[v].independent).length,
    books:tasks.filter(t=>t[v].independent.length).length,
    duplicates:tasks.flatMap(t=>t[v].independent).reduce((n,g)=>n+g.length-1,0),
  });
  const P23=totals("P23"),P24=totals("P24");
  const {P23:a,P24:b}=fresh.summary;
  const safe=fresh.tasks.length===plan.tasks.length && fresh.tasks.every(t=>t.P23.valid && t.P24.valid)
    && !b.proposed_outside && b.selected.no<=a.selected.no && b.selected.uncertain<=a.selected.uncertain
    && tasks.every(t=>t.P24.independent.length>=t.P23.independent.length);
  const screen=safe && (P24.distinct>P23.distinct || b.selected.no<a.selected.no
    || b.selected.uncertain<a.selected.uncertain || P24.duplicates<P23.duplicates);
  return {task_id:plan.task_id,screen,safe,P23,P24,tasks,pairs};
}

export function verifySummary() {
  const report=load("page-summary");
  eq(report,summarize(report.pairs));
  return report;
}
if (process.argv[2]==="--receipts") {
  const report=summarize(comparePages());
  writeFileSync(url("page-summary.json"),JSON.stringify(report,null,2)+"\n");
  console.log(report.P23,report.P24,{screen:report.screen});
}

/** Additional overlap diagnostic on the development reads. No new page requests. */
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {deepStrictEqual as eq,ok} from "node:assert";
const read = path => readFileSync(new URL(path,import.meta.url));
const load = path => JSON.parse(read(path+".json"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const dev=load("development");
const fromLocal=process.argv[2]==="--receipts";
const report=fromLocal ? [] : load("development-overlap");
let matched=0, positive=0, distinct=0;
for (const row of dev.rows) {
  const t=load("../book-review-quality-v"+(Number(row.task.slice(1,3))-1)+"/results").tasks.find(t=>t.task===row.task);
  const pages=row.audit.filter(a=>a.correspondence==="match");
  matched+=pages.length;
  const ids=pages.filter(p=>t.rows.find(x=>x.id===p.id).label==="yes").map(p=>p.id);
  positive+=ids.length;
  if (fromLocal) {
    const sets=new Map(), pairs=[];
    for (const a of pages) {
      const bytes=read("../../progress/review-evidence-p26/development/"+row.task+"-"+a.id+".json");
      eq(sha(bytes),a.receipt_sha256);
      const text=JSON.parse(bytes).page.text;
      eq(sha(text),a.text_sha256);
      const letters=[...text.replace(/[^\p{L}\p{N}]/gu,"")], grams=new Set();
      for (let i=0;i+24<=letters.length;i++) grams.add(letters.slice(i,i+24).join(""));
      for (const [b,prev] of sets) pairs.push({a:b,b:a.id,left:prev.size,right:grams.size,
        common:[...prev].filter(x=>grams.has(x)).length});
      sets.set(a.id,grams);
    }
    report.push({task:row.task,matched:pages.map(p=>p.id),ids,pairs});
  }
  const r=report.find(x=>x.task===row.task);
  eq([r.matched,r.ids],[pages.map(p=>p.id),ids]);
  const expected=pages.flatMap((p,i)=>pages.slice(0,i).map(q=>[q.id,p.id]));
  eq(r.pairs.map(p=>[p.a,p.b]),expected);
  const groups=new Map(ids.map(id=>[id,id]));
  for (const {a,b,left,right,common} of r.pairs) {
    ok([left,right,common].every(x=>Number.isSafeInteger(x)&&x>=0));
    ok(common<=Math.min(left,right));
    if(common<300 || common<0.8*Math.min(left,right) || !groups.has(a) || !groups.has(b)) continue;
    const target=groups.get(b);
    for (const [id,group] of groups) if(group===target) groups.set(id,groups.get(a));
  }
  const count=new Set(groups.values()).size;
  if(fromLocal) r.distinct=count;
  eq(r.distinct,count);
  distinct+=count;
}
eq(report.map(x=>x.task),dev.rows.map(x=>x.task));
if(fromLocal) console.log(JSON.stringify(report,null,2));
else console.log({attempted:dev.pages,matched,positive,distinct});

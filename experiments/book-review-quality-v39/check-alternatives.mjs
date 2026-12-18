// Reproduce the conditional option counts using just the archived audit metadata.
import {readFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=name=>JSON.parse(readFileSync(new URL(name+".json",import.meta.url)));
const report=read("alternatives"), plan=read("protocol");
eq(report.task_id,plan.task_id);
const groups=[
  ["P39","development","../book-review-quality-v38/results","development-overlap","P40"],
  ["P40",null,"results","page-summary","P40"]
];
function distinct(ids,row){
  const pending=new Set(row.pages.filter(p=>ids.includes(p.id)&&p.label==="yes"&&p.state==="match").map(p=>p.id));
  let total=0;
  while(pending.size){
    const seed=pending.values().next().value;
    const cluster=new Set([seed]);
    pending.delete(seed);total++;
    for(const id of cluster) for(const p of row.pairs){
      const other=p.a===id?p.b:p.b===id?p.a:null;
      if(other && p.common>=300 && p.common>=0.8*Math.min(p.left,p.right) && pending.delete(other)) cluster.add(other);
    }
  }
  return total;
}
let attempts=0;
const seen=[];
for(const [name,devFile,sourceFile,scoreFile,policy] of groups){
  const dev=devFile?read(devFile).rows:[];
  const tasks=read(sourceFile).tasks;
  const score=read(scoreFile);
  const rows=report.rows.filter(r=>r.task.startsWith(name+"-"));
  eq(rows.map(r=>r.task),tasks.map(t=>t.task));
  const total={failedBooks:0,optionBooks:0,options:0,reads:0,initial:0,first:0,all:0,covered:[0,0,0]};
  for(const [i,r] of rows.entries()){
    const t=tasks[i], prior=dev[i];
    seen.push(r.task);
    eq(r.selected,prior?prior.selected:t.P40.final);
    eq(r.pool,prior?prior.model[0]?.ids??[]:t.P40.first?.candidates??[]);
    eq(r.broken,r.pages.filter(p=>r.selected.includes(p.id) && ["locked","intro","absent","placeholder","feed","navigation",
      "BOOK_SOURCE_TIMEOUT","BOOK_SOURCE_UNAVAILABLE","BOOK_SOURCE_UNREADABLE","BOOK_SOURCE_UNSUPPORTED",
      "BOOK_SOURCE_TOO_LARGE","BOOK_SOURCE_BLOCKED","NO_READABLE_SOURCE"].includes(p.state)).map(p=>p.id));
    if(!r.broken.length)eq(r.options,[]);
    if(prior?.alternatives&&r.broken.length)eq(r.options,prior.alternatives);
    eq(r.copies,prior?prior.copies:t.copies);
    eq(r.mirrors,r.copies.filter(x=>r.broken.includes(x.sourceId)));
    for(const {sourceId,copyId} of r.copies) {
      ok(r.selected.includes(sourceId) && t.rows.some(c=>c.id===copyId));
      ok(!r.selected.includes(copyId) && !r.choices.includes(copyId));
    }
    const mirrors=r.mirrors.map(x=>x.copyId);
    eq(r.pages.map(p=>p.id),[...r.selected,...r.options,...mirrors]);
    eq(new Set(r.pages.map(p=>p.id)).size,r.pages.length);
    eq(r.options,r.broken.length?r.choices:[]);
    eq(r.manual,r.choices.filter(id=>!r.pool.includes(id)));
    ok(r.choices.every(id=>t.rows.some(x=>x.id===id) && !r.selected.includes(id)));
    if(!prior)eq(r.choices,t.options);
    else eq(r.choices,prior.alternatives);
    for(const p of r.pages){
      const card=t.rows.find(c=>c.id===p.id);
      eq([p.label,p.url],[card.label,card.url]);
      if(!p.reused){ok(r.options.includes(p.id)||mirrors.includes(p.id));attempts++;total.reads++;}
    }
    const eligible=r.pages.filter(p=>p.label==="yes" && p.state==="match").map(p=>p.id);
    const expected=eligible.flatMap(a=>eligible.filter(b=>a<b).map(b=>[a,b]));
    eq(r.pairs.map(p=>[p.a,p.b]),expected);
    for(const p of r.pairs)ok([p.left,p.right,p.common].every(x=>Number.isInteger(x)&&x>=0)&&p.common<=Math.min(p.left,p.right));
    const counts=[[],r.options.slice(0,1),r.options].map(ids=>distinct([...r.selected,...ids],r));
    const ref=devFile?score.rows[i][policy]:score.tasks[i][policy].independent;
    eq(counts[0],ref.length);
    if(r.broken.length)total.failedBooks++;
    if(r.options.length)total.optionBooks++;
    total.options+=r.options.length;
    total.initial+=counts[0];total.first+=counts[1];total.all+=counts[2];
    counts.forEach((n,i)=>{if(n)total.covered[i]++;});
    if(r.mirrors.length)console.log(t.task,"copies",r.mirrors,r.pages.filter(p=>mirrors.includes(p.id)).map(p=>[p.id,p.label,p.state]));
    if(r.options.length)console.log(t.task,r.options,counts);
  }
  console.log(name,JSON.stringify(total));
}
eq(seen,report.rows.map(r=>r.task));
eq(attempts,report.requested);
ok(attempts<=24 && attempts+read("page-audit").length+read("development").pages<=plan.budgets.page_read_attempts_max);

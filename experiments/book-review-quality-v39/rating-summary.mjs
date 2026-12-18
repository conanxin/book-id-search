import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
const read=name=>JSON.parse(readFileSync(new URL(name+".json",import.meta.url)));
const labels=read("labels-frozen"),fresh=read("results");
const index=new Map(labels.items.map(x=>[x.input_sha256,x]));
const kinds=["yes","no","uncertain"];
const matrix=kinds.map(()=>[0,0,0]);
const rows=[];
for(const block of labels.second){
  const t=fresh.tasks.find(x=>x.task===block.task);
  eq([...block.keys].sort(),[...new Set(t.rows.map(x=>x.input_sha256))].sort());
  const row={task:t.task,counts:block.keys.length,paired:0,agree:0,unavailable:0,disagreements:[]};
  for(const k of block.keys){
    const {votes:[a,b],label}=index.get(k);
    if(block.status!=="complete"){eq(b,"uncertain");eq(label,"uncertain");row.unavailable++;continue;}
    row.paired++;
    matrix[kinds.indexOf(a)][kinds.indexOf(b)]++;
    if(a===b)row.agree++;
    else {eq(label,"uncertain");row.disagreements.push(t.rows.find(x=>x.input_sha256===k).id);}
  }
  rows.push(row);
}
const sum=k=>rows.reduce((n,r)=>n+r[k],0);
const paired=sum('paired'),agree=sum("agree"),unavailable=sum("unavailable");
const chance=matrix.reduce((s,r,i)=>s+r.reduce((m,n)=>m+n,0)*matrix.reduce((m,x)=>m+x[i],0),0);
const kappa=paired**2===chance?null:(agree*paired-chance)/(paired**2-chance);
const result={task_id:labels.task_id,kinds,matrix,paired,agree,unavailable,kappa,rows};
eq(paired+unavailable,sum('counts'));
ok(agree<=paired);
if(process.argv.includes("--record"))writeFileSync(new URL("ratings.json",import.meta.url),JSON.stringify(result,null,2)+"\n");
else eq(read("ratings"),result);
console.log({paired,agree,unavailable,kappa,matrix});

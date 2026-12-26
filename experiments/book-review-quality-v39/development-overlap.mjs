// Recalculate original-page overlap from local receipts, or verify archived counts.
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
const path=name=>new URL(name,import.meta.url);
const read=name=>JSON.parse(readFileSync(path(name)));
const local=process.argv[2]==="--receipts";
const paths=local?read("../../progress/review-evidence-p40/history.json").p39:null;
const saved=local?null:read("development-overlap.json");
const report={P39:0,P40:0,rows:[]};
for(const r of read("development.json").rows){
  const sets=new Map(),pairs=[],links=[];
  for (const a of r.audit.filter(x=>x.label==="yes"&&x.correspondence==="match")){
    if(local){
      const name=r.task+"-"+a.id+".json";
      const bytes=readFileSync(a.reused?resolve(paths[r.task],"../../..",a.priorFolder,name):path("../../progress/review-evidence-p40/development/"+name));
      eq(createHash("sha256").update(bytes).digest("hex"),a.receipt_sha256);
      const text=JSON.parse(bytes).page.text;
      eq(createHash("sha256").update(text).digest("hex"),a.text_sha256);
      const folded=execFileSync("python3",["-c","import sys,opencc;sys.stdout.write(opencc.OpenCC('t2s').convert(sys.stdin.read()))"],{input:text,encoding:"utf8"});
      const letters=[...folded.replace(/[^\p{L}\p{N}]/gu,"")],grams=new Set();
      for(let i=0;i+24<=letters.length;i++) grams.add(letters.slice(i,i+24).join(""));
      sets.set(a.id,grams);
    } else sets.set(a.id,null);
    for(const [b,y] of sets) {
      if(b===a.id)continue;
      const x=sets.get(a.id);
      const pair=local?{a:b,b:a.id,left:y.size,right:x.size,common:[...y].filter(g=>x.has(g)).length}
        :saved.rows[report.rows.length].pairs[pairs.length];
      eq([pair.a,pair.b],[b,a.id]);
      ok([pair.common,pair.left,pair.right].every(n=>Number.isSafeInteger(n)&&n>=0));
      ok(pair.common<=Math.min(pair.left,pair.right));
      if(pair.common>=300&&pair.common>=0.8*Math.min(pair.left,pair.right)) links.push(pair);
      pairs.push(pair);
    }
  }
  function groups(ids){
    const remaining=new Set(ids.filter(i=>sets.has(i)));
    const list=[];
    for (const key of remaining){
      const cluster=new Set([key]);
      remaining.delete(key);
      for(const id of cluster) for(const p of links){
        const other=p.a===id?p.b:p.b===id?p.a:null;
        if(other&&remaining.delete(other))cluster.add(other);
      }
      list.push([...cluster]);
    }
    return list;
  }
  const P39=groups(r.previous),P40=groups(r.selected);
  report.P39+=P39.length;report.P40+=P40.length;
  report.rows.push({task:r.task,P39,P40,pairs});
}
if(local)writeFileSync(path("development-overlap.json"),JSON.stringify(report,null,2)+"\n");
else eq(report,saved);
console.log(report.P39,report.P40);

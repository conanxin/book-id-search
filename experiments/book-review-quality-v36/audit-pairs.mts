/** Compare public outcomes on all available within-book card pairs, including
 * cards the model never saw. Do not feed the labels into either detector. */
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,out,plan,read,hash,services} from "./baseline.js";
import * as current from "../../apps/api/src/ai/book-web-review-duplicates.js";

await services();
const file="../../"+out+"baseline/book-web-review-duplicates.ts";
const previous:typeof current=await import(file);
const paths=read(out+"history.json");
const fresh=process.argv.includes("--fresh");
const report={task_id:plan.task_id,batches:0,pairs:0,changed:[] as unknown[]};
for(let n=fresh?37:18;n<=(fresh?37:36);n++){
  const source=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
  for(const task of source.tasks){
    const bytes=readFileSync(fresh?out+"live/"+task.task+"/receipt.json":paths["p"+n][task.task]);
    eq(hash(bytes),task.capture_sha256);
    const cards=JSON.parse(bytes.toString()).selectors["P"+n].response.sources;
    report.batches++;
    for(const [i,a] of cards.entries()) for(const b of cards.slice(i+1)){
      const compare=(policy:typeof current)=>{
        const order=(left:typeof a,right:typeof b)=>({
          kept:policy.distinctReviewIds([left.id,right.id],[left,right]),
          mirrors:policy.reviewCopies([left.id],[left,right].filter(c=>!c.truncated)).map(c=>c.copyId)
        });
        return [order(a,b),order(b,a)];
      };
      const P36=compare(previous),P37=compare(current);
      report.pairs++;
      if(JSON.stringify(P36)===JSON.stringify(P37)) continue;
      report.changed.push({task:task.task,pair:[a.id,b.id],P36,P37});
      console.log(task.task,a.id,b.id,P36[0].kept.length,P37[0].kept.length,P37.map(x=>x.mirrors.length));
    }
  }
}
const name=dir+(fresh?"fresh":"history")+"-pairs.json";
if(process.argv.includes("--record"))writeFileSync(name,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(name),report);
console.log(report.batches,report.pairs,report.changed.length);

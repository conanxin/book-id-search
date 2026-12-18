/** Diagnostic only: inspect P34 reprints in both orders, independent of model decisions. */
import {deepStrictEqual as eq,ok} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,plan,out,services,read,hash} from "./baseline.js";
import {distinctReviewIds,reviewCopies,independentReviewPair} from "../../apps/api/src/ai/book-web-review-duplicates.js";
await services();
const file="../../"+out+"baseline/book-web-review-duplicates.ts",before=await import(file);
const source=read("experiments/book-review-quality-v33/results.json");
const history=read(out+"history.json").p34;
const pairs=[];
for (const [n,i,j,same] of [[1,1,4,true],[1,5,7,true],[4,9,11,true],[5,11,12,true],
    [1,1,5,false],[1,4,7,false],[2,3,8,false],[5,3,9,false]] as const) {
  const task="P34-B"+n;
  const bytes=readFileSync(history[task]);
  eq(hash(bytes),source.tasks[n-1].capture_sha256);
  const cards=JSON.parse(bytes.toString()).selectors.P34.response.sources;
  for(const [left,right] of [[i,j],[j,i]]){
    const a=cards[left-1],b=cards[right-1];
    const ids=[a.id,b.id];
    const prior=before.distinctReviewIds(ids,cards),kept=distinctReviewIds(ids,cards);
    const hints=reviewCopies([a.id],cards.filter((c:any)=>!c.truncated)).filter(c=>c.copyId===b.id);
    eq(kept,same?[a.id]:ids);
    if (same) eq(independentReviewPair(a,b),false);
    if (!same) eq(hints,[]);
    for (const c of hints) ok(c.sourceId===a.id);
    pairs.push({task,ids,prior,kept,hints});
  }
}
const report={task_id:plan.task_id,pairs};
if(process.argv[2]==="--record")writeFileSync(dir+"copy-controls.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(dir+"copy-controls.json"),report);
for(const p of pairs.filter((_,i)=>i%2===0)) console.log(p.task,p.ids.join("/"),p.prior.join("/"),p.kept.join("/"),p.hints.length);

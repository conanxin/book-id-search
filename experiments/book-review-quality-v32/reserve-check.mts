/** Diagnostic only. Choose each possible first response in isolation
 * and decline an offered second card. Never use labels in selection. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {services,plan,hash,dir,out,read} from "./baseline.js";
import {independentReviewPair,reviewAlternatives} from "../../apps/api/src/ai/book-web-review-duplicates.js";

const api=await services(),paths=read(out+"history.json");
const additional=new Map<string,any>();
let inputs=0,scenarios=0,offered=0;
for(let n=18;n<=32;n++){
  const data=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
  for(const t of data.tasks){
    const bytes=readFileSync(paths["p"+n][t.task]);
    eq(hash(bytes),t.capture_sha256);
    const r=JSON.parse(bytes.toString()),book=r.catalog;
    inputs++;
    const run=async(id?:string)=>{
      const calls:string[][]=[];
      const res=await api.P33({
        isEnabled:()=>true,getCatalogDocument:async()=>book,
        search:async()=>structuredClone(r.searchClient),
        provider:async messages=>{
          const choice=id&&!calls.length?[id]:[];
          calls.push(JSON.parse(messages[1].content).candidateIds);
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:choice,insufficientEvidence:!choice.length})};
        },
      }).research(book.id,{question:plan.question,scope:plan.scope});
      eq(res.citedSourceIds,id?[id]:[]);
      ok(calls.length<=2);
      return {calls,choices:res.reviewAlternativeIds??[],cards:res.sources};
    };
    const baseline=await run();
    eq(baseline.choices,[]);
    const pool=baseline.calls[0]??[];
    for(const first of pool){
      scenarios++;
      const {calls,choices,cards}=await run(first);
      eq(calls[0],pool);
      if(calls[1]){offered++;ok(!choices.includes(calls[1][0]));}
      const original=reviewAlternatives(cards.filter(s=>pool.includes(s.id)),[first],cards);
      for(const id of choices){
        const src=cards.find(s=>s.id===id)!;
        ok(independentReviewPair(cards.find(s=>s.id===first)!,src));
        if(pool.includes(id))continue;
        ok(!src.truncated);
        const key=t.task+"-"+id;
        if(!additional.has(key))additional.set(key,{task:t.task,id,label:t.rows.find((s:any)=>s.id===id).label,for:[]});
        additional.get(key).for.push({first,original,choices});
      }
    }
  }
}
const rows=[...additional.values()];
const report={task_id:plan.task_id,inputs,scenarios,offered,rows};
if(process.argv[2]==="--record")writeFileSync(dir+"reserve-check.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(dir+"reserve-check.json"),report);
console.log(inputs,scenarios,offered,rows.length,rows.map(r=>r.task+"-"+r.id+" "+r.label));

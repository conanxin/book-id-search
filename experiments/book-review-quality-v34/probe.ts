/** Offline counterfactual: select the only offered ID. This is not a model judgment. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {services,plan,hash,dir,out,read} from "./baseline.js";
import {distinctReviewIds,independentReviewPair} from "../../apps/api/src/ai/book-web-review-duplicates.js";
import {assessBookReviewCandidate} from "../../apps/api/src/ai/book-web-review-candidate.js";

async function main(){
  const api=await services(),paths=read(out+"history.json");
  const cases=read("experiments/book-review-quality-v33/next-cases.json");
  const controls=[],batches=[];
  let swaps=0;
  const corrected=[];
  const existing=[],newErrors=[];
  for(let n=18;n<=34;n++){
    const data=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
    const group=paths["p"+n];
    for(const t of data.tasks){
      const bytes=readFileSync(group[t.task]);
      eq(hash(bytes),t.capture_sha256);
      const r=JSON.parse(bytes.toString()),book=r.catalog;
      const cards=r.selectors["P"+n].response.sources;
      const run=async(policy:"P34"|"P35",catalog=book)=>{
        const inputs:any[]=[];
        const res=await api[policy]({
          isEnabled:()=>true,getCatalogDocument:async()=>catalog,
          search:async()=>structuredClone(r.searchClient),
          provider:async messages=>{
            const payload=JSON.parse(messages[1].content),ids=payload.candidateIds;
            const choice=ids.length===1?ids:[];
            inputs.push({ids,digest:hash(JSON.stringify(messages))});
            return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:choice,insufficientEvidence:!choice.length})};
          },
        }).research(catalog.id,{question:plan.question,scope:plan.scope});
        return {inputs,selected:res.citedSourceIds};
      };
      const a=await run("P34"),b=await run("P35");
      const before=a.inputs.flatMap(x=>x.ids), after=b.inputs.flatMap(x=>x.ids);
      const extra=b.inputs[1]?.ids[0];
      const label=(id:string)=>t.rows.find((x:any)=>x.id===id).label;
      const card=(id:string)=>cards.find((c:any)=>c.id===id);
      if(t.task==="P29-B5") {
        eq(distinctReviewIds(["W11","W5","W7"],cards),["W5","W7"]);
        eq(distinctReviewIds(["W5","W11"],cards),["W5"]);
        eq(distinctReviewIds(["W11"],cards),["W11"]);
        eq(independentReviewPair(card("W5"),card("W11")),false);
      }
      if(t.task==="P29-B8") {
        eq(distinctReviewIds(["W8","W2","W9","W5"],cards),["W8","W5"]);
        eq(distinctReviewIds(["W9","W2","W8"],cards),["W9"]);
      }
      if(t.task==="P28-B6") {
        const choices=["W2","W1","W7","W4","W11","W8"];
        eq(distinctReviewIds(choices,cards),["W2","W11"]);
        eq(distinctReviewIds(choices.reverse(),cards),["W8","W4"]);
      }
      if(extra){
        eq(b.selected,[...b.inputs[0].ids,extra]);
        ok(independentReviewPair(card(b.selected[0]),card(extra)));
      }
      const strict=cards.filter((c:any)=>{
        const raw=r.searchClient.results.find((s:any)=>s.url===c.url);
        const cut={title:raw.title.trim().replace(/\s+/g," ").length>c.title.length,excerpt:raw.excerpt.trim().length>c.excerpt.length};
        return assessBookReviewCandidate(c,book,cut).eligible;
      }).map((x:any)=>x.id);
      if(extra) eq(strict,b.inputs[0].ids);
      if(t.task==="P19-B3") eq(independentReviewPair(card("W3"),card("W8")),false);
      for(const item of cases.filter((x:any)=>x.task===t.task)){
        eq(label(item.id),item.label);
        if(item.label==="no") ok(!after.includes(item.id));
        controls.push({...item,before:before.includes(item.id),after:after.includes(item.id)});
      }
      batches.push({task:t.task,before,after,strict,extra:extra??null});
      for(const other of data.tasks){
        if(other===t) continue;
        const swapped={...book,author:read(group[other.task]).catalog.author,isbn:""};
        const mismatch=await run("P35",swapped);
        if(!mismatch.inputs.length && n===34) {
          const prior=await run("P34",swapped);
          if(prior.inputs.length) corrected.push({task:t.task,other:other.task,ids:prior.inputs.flatMap(c=>c.ids)});
        }
        if(mismatch.inputs.length){
          const prior=await run("P34",swapped);
          const item={task:t.task,other:other.task,ids:mismatch.inputs.flatMap(c=>c.ids)};
          if(JSON.stringify(prior.inputs)===JSON.stringify(mismatch.inputs)) existing.push(item);
          else newErrors.push(item);
        }
        swaps+=cards.length;
      }
    }
  }
  eq(controls.length,cases.length);
  eq(batches.length,134);
  const index=(c:any)=>cases.findIndex((r:any)=>r.task===c.task && r.id===c.id);
  controls.sort((a,b)=>index(a)-index(b));
  const report={swaps,existing,newErrors,corrected,controls,batches};
  writeFileSync(dir+"probe.json",JSON.stringify(report,null,2)+"\n");
  console.log(existing,newErrors);
  eq(newErrors,[]);
  eq(corrected,[{task:"P34-B8",other:"P34-B5",ids:["W9"]}]);
  console.log(swaps,batches.filter(t=>String(t.before)!==String(t.after)).length,controls.length);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

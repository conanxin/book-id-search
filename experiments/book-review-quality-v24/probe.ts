/** Offline counterfactual: select the only offered ID. This is not a model judgment. */
import {readFileSync,writeFileSync} from "node:fs";
import {deepStrictEqual as eq,ok} from "node:assert";
import {services,plan,hash,dir,out,read} from "./baseline.js";
import {independentReviewPair} from "../../apps/api/src/ai/book-web-review-duplicates.js";
import {assessBookReviewCandidate} from "../../apps/api/src/ai/book-web-review-candidate.js";

async function main(){
  const api=await services(),paths=read(out+"history.json");
  const cases=read("experiments/book-review-quality-v23/next-cases.json");
  const controls=[],batches=[];
  let swaps=0;
  const existing=[],newErrors=[];
  for(let n=18;n<=24;n++){
    const data=read("experiments/book-review-quality-v"+(n-1)+"/results.json");
    const group=paths["p"+n];
    for(const t of data.tasks){
      const bytes=readFileSync(group[t.task]);
      eq(hash(bytes),t.capture_sha256);
      const r=JSON.parse(bytes.toString()),book=r.catalog;
      const cards=r.selectors["P"+n].response.sources;
      const run=async(policy:"P24"|"P25",catalog=book)=>{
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
      const a=await run("P24"),b=await run("P25");
      eq(a.inputs[0],b.inputs[0]);
      eq(b.selected.slice(0,a.selected.length),a.selected);
      const extra=b.inputs[1]?.ids[0];
      const label=(id:string)=>t.rows.find((x:any)=>x.id===id).label;
      const card=(id:string)=>cards.find((c:any)=>c.id===id);
      if(extra){
        eq(a.selected.length,1);
        eq(b.selected,[...a.selected,extra]);
        ok(independentReviewPair(card(a.selected[0]),card(extra)));
      } else eq(a.selected,b.selected);
      const strict=cards.filter((c:any)=>{
        const raw=r.searchClient.results.find((s:any)=>s.url===c.url);
        const cut={title:raw.title.trim().replace(/\s+/g," ").length>c.title.length,excerpt:raw.excerpt.trim().length>c.excerpt.length};
        return assessBookReviewCandidate(c,book,cut).eligible;
      }).map((x:any)=>x.id);
      if(extra) eq(strict,a.selected);
      if(t.task==="P19-B3") eq(independentReviewPair(card("W3"),card("W8")),false);
      for(const item of cases.filter((x:any)=>x.task===t.task)){
        eq(label(item.id),item.expected?"yes":"no");
        const added=item.id===extra;
        if(!item.expected) ok(!added);
        controls.push({...item,added});
      }
      batches.push({task:t.task,strict,extra:extra??null,label:extra?label(extra):null});
      for(const other of data.tasks){
        if(other===t) continue;
        const swapped={...book,author:read(group[other.task]).catalog.author,isbn:""};
        const mismatch=await run("P25",swapped);
        if(mismatch.inputs.length){
          const prior=await run("P24",swapped);
          const item={task:t.task,other:other.task,ids:mismatch.inputs.flatMap(c=>c.ids)};
          if(JSON.stringify(prior.inputs)===JSON.stringify(mismatch.inputs)) existing.push(item);
          else newErrors.push(item);
        }
        swaps+=cards.length;
      }
    }
  }
  eq(controls.length,cases.length);
  eq(batches.length,55);
  const report={swaps,existing,newErrors,controls,batches};
  writeFileSync(dir+"probe.json",JSON.stringify(report,null,2)+"\n");
  console.log(existing,newErrors);
  eq(newErrors,[]);
  console.log(swaps,batches.filter(t=>t.extra),controls.filter(t=>t.added).length);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

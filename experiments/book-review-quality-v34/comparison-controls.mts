/** Sensitivity to a literary comparison. No real selection or page requests. */
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,plan,out,services,read,hash} from "./baseline.js";
const api=await services(),task="P34-B8";
const bytes=readFileSync(read(out+"history.json").p34[task]);
eq(hash(bytes),read("experiments/book-review-quality-v33/results.json").tasks.find((t:any)=>t.task===task).capture_sha256);
const r=JSON.parse(bytes.toString());
const card=r.selectors.P34.response.sources.find((s:any)=>s.id==="W9");
const cases=[];
for(const version of ["P34","P35"] as const){
  for(const author of [r.catalog.author,"鲁迅著"]) for(const mask of [false,true]){
    const raw=structuredClone(r.searchClient);
    const item=raw.results.find((x:any)=>x.url===card.url);
    eq(item.excerpt.split("鲁迅").length,2);
    if(mask) item.excerpt=item.excerpt.replace("鲁迅","某人");
    const ids:string[]=[];
    await api[version]({isEnabled:()=>true,getCatalogDocument:async()=>({...r.catalog,author,isbn:""}),
      search:async()=>raw,provider:async m=>{
        ids.push(...JSON.parse(m[1].content).candidateIds);
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};
      }}).research(r.catalog.id,{scope:plan.scope,question:plan.question});
    eq(ids.includes("W9"),author===r.catalog.author||(version==="P34"&&!mask));
    cases.push({version,author,mask,ids});
  }
}
const report={task_id:plan.task_id,task,id:"W9",cases};
if(process.argv[2]==="--record")writeFileSync(dir+"comparison-controls.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(dir+"comparison-controls.json"),report);
console.log(cases);

/** Additional offline probes. Use only past public cards and synthetic author fields. */
import {deepStrictEqual as eq} from "node:assert";
import {readFileSync,writeFileSync} from "node:fs";
import {dir,plan,out,services,read,hash} from "./baseline.js";
const api=await services();
const phase=+(process.argv.find(x=>/^33$|^34$|^35$|^36$/.test(x))??33);
const source=read("experiments/book-review-quality-v"+(phase-1)+"/results.json");
const file=dir+(phase===33?"":"p"+phase+"-")+"identity-controls.json";
const history=read(out+"history.json")["p"+phase];
const cases=[];
for(const t of source.tasks.filter((t:any)=>/^P\d+-B[1-4]$/.test(t.task))){
  const bytes=readFileSync(phase===36?out+"live/"+t.task+"/receipt.json":history[t.task]);
  eq(hash(bytes),t.capture_sha256);
  const r=JSON.parse(bytes.toString());
  const first=r.catalog.author.split("；")[0];
  const country=first.slice(0,first.indexOf("）")+1);
  const family=first.split("·").at(-1);
  for (const [control,author] of [
    ["same_surname",country+"安东·"+family],
    ["same_surname_keep_other_credits",country+"安东·"+family+r.catalog.author.slice(first.length)],
    ["first_credit_only",first],
    ["reviewed_writer_credited_only_as_translator","（德）安东·科勒著；"+first.slice(country.length,-1)+"译"],
    ["reviewed_writer_credited_only_as_editor","（德）安东·科勒著；"+first.slice(country.length,-1)+"主编"],
    ["catalog",r.catalog.author]]){
    const ids:{P35:string[];P36:string[]}={P35:[],P36:[]};
    for(const policy of ["P35","P36"] as const){
      const book={...r.catalog,author,isbn:""};
      await api[policy]({isEnabled:()=>true,getCatalogDocument:async()=>book,search:async()=>structuredClone(r.searchClient),
        provider:async m=>{ids[policy].push(...JSON.parse(m[1].content).candidateIds);
        return {ok:true,model:"fixture",content:'{"sourceIds":[],"insufficientEvidence":true}'};}
      }).research(book.id,{scope:plan.scope,question:plan.question});
    }
    cases.push({task:t.task,control,author,positions:t.rows.length,...ids});
    console.log(t.task,control,ids.P35.join("/"),ids.P36.join("/"));
  }
}
const report={task_id:plan.task_id,isbn:"",cases};
if(process.argv[2]==="--record")writeFileSync(file,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
else eq(read(file),report);

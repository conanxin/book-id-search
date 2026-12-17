/** Replay three development failures separately from the eight new books. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { dir, out, read, plan, hash, services } from "./baseline.js";

async function main() {
  const api=await services(process.argv[2]);
  const paths=read(out+"history.json");
  const previous=read("experiments/book-review-quality-v14/archived-selection.json")
    .find((t:any)=>t.task==="P14-B2");
  const cases=[
    {id:"sole-compilation", task:"P14-B2", reply:previous.proposed, expected:[]},
    {id:"wrong-credit", task:"P15-B7", reply:["W5"], expected:[]},
    {id:"actual-credit", task:"P15-B7", reply:["W5"], expected:["W5"]},
    {id:"reprint-a", task:"P15-B7", reply:["W4","W6"], expected:["W4"]},
    {id:"reprint-b", task:"P15-B7", reply:["W6","W4"], expected:["W6"]},
  ];
  const checks=[];
  for (const c of cases) {
    const file=c.task==="P14-B2" ? paths.p14[c.task] : paths.p15[c.task];
    const bytes=readFileSync(file), raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,c.task==="P14-B2" ? previous.search_capture_sha256 :
      read("experiments/book-review-quality-v14/results.json").tasks.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog=c.id==="wrong-credit" ? {...raw.catalog,author:"余华著",isbn:""} : raw.catalog;
    const decisions:any={};
    for (const version of ["P15","P16"] as const) {
      let candidates:string[]=[];
      const response=await api[version]({
        getCatalogDocument:async()=>catalog,isEnabled:()=>true,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P14.response.sources.map((s:any)=>s.url));
      decisions[version]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P15.final,c.reply);
    eq(decisions.P16.final,c.expected);
    if(c.id==="sole-compilation") eq(decisions.P16.candidates,[]);
    checks.push({...c,capture_sha256,...decisions});
  }
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"development cases");
}
main().catch(error=>{console.error(error);process.exitCode=1;});

/** Known regressions. Synthetic proposals here never count as new recommendations. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { dir, out, read, plan, hash, services } from "./baseline.js";

async function main() {
  const api=await services(process.argv[2]);
  const paths=read(out+"history.json");
  const prior=read("experiments/book-review-quality-v15/results.json").tasks;
  const cases=[
    {id:"long-country",task:"P16-B2",reply:["W3"],before:[],expected:["W3"]},
    {id:"short-country",task:"P16-B2",reply:["W3"],before:["W3"],expected:["W3"]},
    {id:"quoted-speaker",task:"P16-B8",reply:["W11"],before:["W11"],expected:[]},
    {id:"author",task:"P16-B8",reply:["W11"],before:["W11"],expected:["W11"]},
  ];
  const checks=[];
  for (const c of cases) {
    const bytes=readFileSync(paths.p16[c.task]),raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,prior.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog={...raw.catalog};
    if(c.id==="quoted-speaker") Object.assign(catalog,{author:"余华著",isbn:""});
    if(c.id==="short-country") catalog.author=catalog.author.replace("苏联","苏");
    const decisions:any={};
    for (const version of ["P16","P17"] as const) {
      let candidates:string[]=[];
      const response=await api[version]({
        getCatalogDocument:async()=>catalog,isEnabled:()=>true,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P16.response.sources.map((s:any)=>s.url));
      decisions[version]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P16.final,c.before);
    eq(decisions.P17.final,c.expected);
    if(c.id==="long-country") eq(decisions.P17.candidates,["W3","W7","W8","W9","W10"]);
    checks.push({...c,capture_sha256,...decisions});
  }
  eq(checks[0].P17.candidates,checks[1].P17.candidates);
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"development cases");
}
main().catch(error=>{console.error(error);process.exitCode=1;});

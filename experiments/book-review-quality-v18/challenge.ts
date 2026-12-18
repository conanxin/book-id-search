/** Previously observed cases. Proposals are fixtures, never live recommendations. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { excerptCheck } from "../../apps/web/src/library/bookWebSourceOverlap.js";
import { dir, out, hash, plan, read, services } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out+"history.json").p18;
  const previous = "experiments/book-review-quality-v17/";
  const trials = read(previous+"results.json").tasks;
  const cases = [
    {id:"alternate",task:"P18-B1",reply:["W5"],before:[],expected:["W5"]},
    {id:"technique",task:"P18-B1",reply:["W8"],before:[],expected:["W8"]},
    {id:"english",task:"P18-B1",reply:["W12"],before:[],expected:["W12"]},
    {id:"prose",task:"P18-B2",reply:["W1"],before:[],expected:["W1"]},
    {id:"ending",task:"P18-B2",reply:["W7"],before:[],expected:["W7"]},
    {id:"comparison",task:"P18-B3",reply:["W4"],before:[],expected:["W4"]},
    {id:"critic",task:"P18-B1",author:"鲁迅著",reply:["W9"],before:["W9"],expected:[]},
    {id:"other",task:"P18-B1",author:"（日）坂口安吾著",reply:["W5"],before:[],expected:[]},
    {id:"namesake",task:"P18-B1",author:"（俄）米哈伊尔·陀思妥耶夫斯基著",reply:["W5"],before:[],expected:[]},
    {id:"film",task:"P18-B2",reply:["W2"],before:[],expected:[]},
    {id:"edition",task:"P18-B3",reply:["W2"],before:[],expected:[]},
  ];
  const checks=[];
  for(const c of cases) {
    const bytes=readFileSync(paths[c.task]),raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,trials.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog=c.author?{...raw.catalog,author:c.author,isbn:""}:raw.catalog;
    const decisions:any={};
    for(const v of ["P18","P19"] as const) {
      let candidates:string[]=[];
      const response=await api[v]({
        isEnabled:()=>true,getCatalogDocument:async()=>catalog,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P18.response.sources.map((s:any)=>s.url));
      decisions[v]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P18.final,c.before,c.id);
    eq(decisions.P19.final,c.expected,c.id);
    eq(decisions.P19.candidates.includes(c.reply[0]),!!c.expected.length,c.id);
    if(c.author) eq(decisions.P19.candidates,[],c.id);
    checks.push({...c,capture_sha256,...decisions});
  }
  const pages=[];
  for(const row of read(previous+"page-audit.json")) {
    if (!row.chars) continue;
    const bytes=readFileSync(paths[row.task].split("/live/")[0]+"/pages/"+row.task+"-"+row.id+".json");
    eq(hash(bytes),row.receipt_sha256);
    const {page}=JSON.parse(bytes.toString());
    const source=read(paths[row.task]).selectors.P18.response.sources.find((s:any)=>s.id===row.id);
    eq(source.url,page.requestedUrl);
    const after=excerptCheck(source,page);
    if(after!==row.correspondence) pages.push({task:row.task,id:row.id,before:row.correspondence,after,receipt_sha256:row.receipt_sha256});
  }
  eq(pages.map(p=>[p.task,p.id,p.before,p.after]),[["P18-B5","W10","absent","feed"],["P18-B6","W7","absent","feed"]]);
  eq(checks.map(x=>x.id),plan.controls);
  for(const [key,value] of Object.entries({"challenge":checks,"reader-checks":pages}))
    writeFileSync(dir+key+".json",JSON.stringify(value,null,2)+"\n");
  console.log("Verified",checks.length,"candidate cases and",pages.length,"changed page classifications");
}
main().catch(e=>{console.error(e);process.exitCode=1;});

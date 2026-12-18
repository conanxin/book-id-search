/** Previously observed cases. Proposals are fixtures, never live recommendations. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out+"history.json").p20;
  const previous = "experiments/book-review-quality-v19/";
  const trials = read(previous+"results.json").tasks;
  const cases=read(previous+"next-cases.json").map((c:any, i:number)=>({
    id:plan.controls[i], task:c.task, reply:[c.id], author_from:c.author_from,
    author:c.author_from ? read(paths[c.author_from]).catalog.author : undefined,
    before:trials.find((t:any)=>t.task===c.task).P20.candidates.filter((id:string)=>id===c.id), expected:c.expected ? [c.id] : []
  }));
  const checks=[];
  for(const c of cases) {
    const bytes=readFileSync(paths[c.task]),raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,trials.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog=c.author?{...raw.catalog,author:c.author,isbn:""}:raw.catalog;
    const decisions:any={};
    for(const v of ["P20","P21"] as const) {
      let candidates:string[]=[];
      const response=await api[v]({
        isEnabled:()=>true,getCatalogDocument:async()=>catalog,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P20.response.sources.map((s:any)=>s.url));
      decisions[v]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P20.final,c.before,c.id);
    eq(decisions.P21.final,c.expected,c.id);
    eq(decisions.P21.candidates.includes(c.reply[0]),!!c.expected.length,c.id);
    if(c.author) eq(decisions.P21.candidates,[],c.id);
    checks.push({...c,capture_sha256,...decisions});
  }
  eq(checks.map(x=>x.id),plan.controls);
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"development cases");
}
main().catch(e=>{console.error(e);process.exitCode=1;});

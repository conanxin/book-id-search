/** Previously observed cases. Proposals are fixtures, never live recommendations. */
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as eq } from "node:assert";
import { dir, out, hash, plan, read, services } from "./baseline.js";

async function main() {
  const api = await services(process.argv[2]);
  const paths = read(out+"history.json").p22;
  const previous = "experiments/book-review-quality-v21/";
  const trials = read(previous+"results.json").tasks;
  const cases=read(previous+"next-cases.json").map((c:any, i:number)=>({
    id:plan.controls[i], task:c.task, reply:[c.id], author_from:c.author_from,
    author:c.author_from ? read(paths[c.author_from]).catalog.author : undefined,
    before:trials.find((t:any)=>t.task===c.task).P22.candidates.filter((id:string)=>id===c.id), expected:c.expected ? [c.id] : []
  }));
  cases.push({id:"reported-speech", task:"P22-B1",reply:["W4"],author_from:"P22-B7",
    author:read(paths["P22-B7"]).catalog.author, before:["W4"], expected:[]});
  const checks=[];
  for(const c of cases) {
    const bytes=readFileSync(paths[c.task]),raw=JSON.parse(bytes.toString());
    const capture_sha256=hash(bytes);
    eq(capture_sha256,trials.find((t:any)=>t.task===c.task).capture_sha256);
    const catalog=c.author?{...raw.catalog,author:c.author,isbn:""}:raw.catalog;
    const decisions:any={};
    for(const v of ["P22","P23"] as const) {
      let candidates:string[]=[];
      const response=await api[v]({
        isEnabled:()=>true,getCatalogDocument:async()=>catalog,
        search:async()=>structuredClone(raw.searchClient),
        provider:async messages=>{
          candidates=JSON.parse(messages[1].content).candidateIds;
          return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:c.reply,insufficientEvidence:false})};
        },
      }).research(catalog.id,{scope:plan.scope,question:plan.question});
      eq(response.sources.map(s=>s.url),raw.selectors.P22.response.sources.map((s:any)=>s.url));
      decisions[v]={candidates,final:response.citedSourceIds};
    }
    eq(decisions.P22.final,c.before,c.id);
    eq(decisions.P23.final,c.expected,c.id);
    eq(decisions.P23.candidates.includes(c.reply[0]),!!c.expected.length,c.id);
    if(c.author) eq(decisions.P23.candidates.includes("W4"),false,c.id);
    checks.push({...c,capture_sha256,...decisions});
  }
  eq(checks.map(x=>x.id),plan.controls);
  const bytes=readFileSync(paths["P22-B5"]), raw=JSON.parse(bytes.toString());
  eq(hash(bytes),trials.find((t:any)=>t.task==="P22-B5").capture_sha256);
  const copies=[];
  for (const reply of [["W4","W8"],["W8","W4"]]) {
    const response=await api.P23({
      isEnabled:()=>true,getCatalogDocument:async()=>raw.catalog,
      search:async()=>structuredClone(raw.searchClient),
      provider:async messages=>{
        const ids=JSON.parse(messages[1].content).candidateIds;
        eq(reply.every(id=>ids.includes(id)),true);
        return {ok:true,model:"fixture",content:JSON.stringify({sourceIds:reply,insufficientEvidence:false})};
      },
    }).research(raw.catalog.id,{scope:plan.scope,question:plan.question});
    eq(response.citedSourceIds,reply.slice(0,1));
    eq(response.sources.map(s=>s.url),raw.selectors.P22.response.sources.map((s:any)=>s.url));
    copies.push({digest:hash(bytes), reply, final:response.citedSourceIds});
  }
  writeFileSync(dir+"parallel-essay.json",JSON.stringify(copies,null,2)+"\n");
  writeFileSync(dir+"challenge.json",JSON.stringify(checks,null,2)+"\n");
  console.log("Verified",checks.length,"development cases");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
